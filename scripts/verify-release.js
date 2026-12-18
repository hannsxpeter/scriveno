#!/usr/bin/env node
'use strict';

const { createHash } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { runBoundedSync } = require('./check-pack-reproducibility');

const PACKAGE_NAME = '@hxp-tools/scriveno';
const COMMIT_ID = /^[a-f0-9]{40}$/;
const VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)*)?$/;
const SSH_SIGNATURE = '-----BEGIN SSH SIGNATURE-----';
const GIT_ENV = {
  ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_'))),
  GIT_CONFIG_GLOBAL: os.devNull,
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_ATTR_NOSYSTEM: '1',
  GIT_NO_REPLACE_OBJECTS: '1',
  GIT_NO_LAZY_FETCH: '1',
  GIT_OPTIONAL_LOCKS: '0',
};

function git(cwd, args, { env = GIT_ENV, label = 'git' } = {}) {
  return runBoundedSync('git', ['-c', 'core.fsmonitor=false', ...args], {
    cwd, env, label, encoding: 'utf8',
  }).stdout.trimEnd();
}

function sha256(filename) {
  const fd = fs.openSync(filename, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    if (!fs.fstatSync(fd).isFile()) throw new Error('The release tarball must be a regular file.');
    const digest = createHash('sha256');
    const buffer = Buffer.alloc(64 * 1024);
    let bytes;
    while ((bytes = fs.readSync(fd, buffer)) > 0) {
      digest.update(buffer.subarray(0, bytes));
    }
    return digest.digest('hex');
  } finally {
    fs.closeSync(fd);
  }
}

function verifyCommit(readObject, verifySignature, commit) {
  const headers = readObject(['cat-file', 'commit', commit]).split('\n\n', 1)[0];
  const signatures = headers.split('\n').filter((line) => line.startsWith('gpgsig '));
  if (signatures.length !== 1 || signatures[0] !== `gpgsig ${SSH_SIGNATURE}`) {
    throw new Error('The reviewed commit signature must be an SSH signature.');
  }
  verifySignature(['verify-commit', commit], { label: 'Trusted commit signature verification' });
}

function verifyTag(readObject, verifySignature, tagObject, commit, tag) {
  const tagData = readObject(['cat-file', 'tag', tagObject]);
  const bodyStart = tagData.indexOf('\n\n');
  const headers = bodyStart < 0 ? tagData : tagData.slice(0, bodyStart);
  const body = bodyStart < 0 ? '' : tagData.slice(bodyStart + 2);
  const [objectLine, typeLine, tagLine] = headers.split('\n');
  if (objectLine !== `object ${commit}` || typeLine !== 'type commit') {
    throw new Error('The tag does not point directly to the reviewed commit.');
  }
  if (tagLine !== `tag ${tag}`) throw new Error('The tag does not name the package version.');
  const [digestLine, signatureStart] = body.split('\n', 2);
  if (!body.includes(`\n${SSH_SIGNATURE}\n`)) {
    throw new Error('An SSH-signed tag is required.');
  }
  const checksum = /^SHA256: ([a-f0-9]{64})$/.exec(digestLine);
  if (!checksum || signatureStart !== SSH_SIGNATURE) {
    throw new Error('The signed tag message must contain exactly one SHA-256 line.');
  }
  verifySignature(['verify-tag', tagObject], { label: 'Trusted tag signature verification' });
  return checksum[1];
}

function assertCheckout(root, commit) {
  if (git(root, ['rev-parse', '--verify', 'HEAD']) !== commit) {
    throw new Error('HEAD does not match the reviewed commit.');
  }
  const indexEntries = git(root, ['ls-files', '--cached', '-v', '-z']).split('\0');
  if (indexEntries.some((entry) => /^[a-zS] /.test(entry))) {
    throw new Error('Use a full checkout without assume-unchanged or skip-worktree index entries.');
  }
  if (git(root, ['status', '--porcelain=v1', '--untracked-files=all', '--ignore-submodules=none'])) {
    throw new Error('The checkout is dirty. Use a clean release checkout.');
  }
}

function packReviewedCommit(temporaryRoot, readObject, commit, filename) {
  const archive = path.join(temporaryRoot, 'source.tar');
  const destination = path.join(temporaryRoot, 'pack');
  fs.mkdirSync(destination);
  readObject([
    '-c', 'tar.umask=0022', '-c', `core.attributesFile=${os.devNull}`,
    'archive', '--format=tar', '--prefix=source/', '--output', archive, commit,
  ]);
  runBoundedSync('tar', ['-xf', archive, '-C', temporaryRoot], { label: 'Extract reviewed commit' });
  const npmEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^npm_config_/i.test(key)));
  runBoundedSync('npm', [
    'pack', '--ignore-scripts', '--offline', '--no-update-notifier', '--no-audit', '--no-fund',
    '--pack-destination', destination, '--cache', path.join(temporaryRoot, 'npm-cache'),
    '--userconfig', os.devNull, '--globalconfig', path.join(temporaryRoot, 'npm-global-config'),
  ], {
    cwd: path.join(temporaryRoot, 'source'), env: npmEnv, label: 'Independent npm pack',
  });
  return sha256(path.join(destination, filename));
}

function main(args) {
  const [commit, allowedSigners, tarball] = args;
  if (args.length !== 3 || !COMMIT_ID.test(commit)) {
    throw new Error('Usage: node scripts/verify-release.js <full reviewed commit ID> <absolute allowed signers file> <absolute tarball>');
  }
  if (!path.isAbsolute(allowedSigners) || !path.isAbsolute(tarball)) {
    throw new Error('Use absolute paths for the allowed signers file and release tarball.');
  }
  const root = git(process.cwd(), ['rev-parse', '--show-toplevel']);
  assertCheckout(root, commit);
  const signersSource = fs.realpathSync(allowedSigners);
  const relativeSigners = path.relative(fs.realpathSync(root), signersSource);
  if (!relativeSigners.startsWith(`..${path.sep}`) && !path.isAbsolute(relativeSigners)) {
    throw new Error('Use an independently trusted allowed signers file outside the checkout.');
  }
  if (!fs.statSync(signersSource).isFile()) throw new Error('The allowed signers file must be a regular file.');

  const temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'scriveno-release-verify-'));
  try {
    const objectDirectory = git(root, ['rev-parse', '--path-format=absolute', '--git-path', 'objects']);
    const isolatedGit = path.join(temporaryRoot, 'repository.git');
    git(temporaryRoot, ['init', '--quiet', '--bare', '--template=', '--object-format=sha1', isolatedGit]);
    // Use the checkout only as an object store. Local config, info/attributes and refs stay out of verification.
    const env = { ...GIT_ENV, GIT_OBJECT_DIRECTORY: objectDirectory };
    const readObject = (command, options) => git(isolatedGit, command, { ...options, env });
    const signers = path.join(temporaryRoot, 'allowed-signers');
    fs.copyFileSync(signersSource, signers);
    const verifySignature = (command, options) => readObject([
      '-c', 'gpg.format=ssh', '-c', 'gpg.minTrustLevel=fully',
      '-c', `gpg.ssh.allowedSignersFile=${signers}`, ...command,
    ], options);
    verifyCommit(readObject, verifySignature, commit);

    const pkg = JSON.parse(readObject(['cat-file', 'blob', `${commit}:package.json`]));
    if (pkg.name !== PACKAGE_NAME || typeof pkg.version !== 'string' || !VERSION.test(pkg.version)) {
      throw new Error('The reviewed commit must specify the Scriveno package and a release version.');
    }
    const tag = `v${pkg.version}`;
    const filename = `hxp-tools-scriveno-${pkg.version}.tgz`;
    if (path.basename(tarball) !== filename) throw new Error(`The release tarball must be named ${filename}.`);

    const tagRef = `refs/tags/${tag}^{tag}`;
    const tagObject = git(root, ['rev-parse', '--verify', tagRef], { label: 'Find annotated release tag' });
    const expectedDigest = verifyTag(readObject, verifySignature, tagObject, commit, tag);
    if (sha256(tarball) !== expectedDigest) throw new Error('The tarball SHA-256 does not match the signed tag.');
    if (packReviewedCommit(temporaryRoot, readObject, commit, filename) !== expectedDigest) {
      throw new Error('The tarball differs from an independent pack of the reviewed commit.');
    }
    assertCheckout(root, commit);
    if (git(root, ['rev-parse', '--verify', tagRef]) !== tagObject || sha256(tarball) !== expectedDigest) {
      throw new Error('The tag or tarball changed during verification.');
    }
    return { commit, tag, tagObject, filename, sha256: expectedDigest };
  } finally {
    fs.rmSync(temporaryRoot, { recursive: true, force: true });
  }
}

try {
  const verified = main(process.argv.slice(2));
  process.stdout.write(`${JSON.stringify(verified)}\n`);
} catch (error) {
  process.stderr.write(`Release verification failed: ${error.message}\n`);
  process.exitCode = 1;
}
