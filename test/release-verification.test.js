'use strict';

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

const verifier = path.join(__dirname, '..', 'scripts', 'verify-release.js');
const filename = 'hxp-tools-scriveno-1.2.3.tgz';
const tag = 'v1.2.3';

function run(command, args, fixture, fail = false) {
  const result = spawnSync(command, args, {
    cwd: fixture.repo,
    env: fixture.env,
    encoding: 'utf8',
    timeout: 30_000,
    killSignal: 'SIGKILL',
  });
  assert.ifError(result.error);
  assert.equal(result.signal, null);
  assert.equal(result.status, fail ? 1 : 0, result.stderr);
  return fail ? result.stderr : result.stdout.trim();
}

function setup(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'scriveno-release-test-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const fixture = {
    repo: path.join(root, 'repo'),
    tarball: path.join(root, filename),
    signer: path.join(root, 'release-key'),
    allowedSigners: path.join(root, 'allowed-signers'),
    env: {
      PATH: process.env.PATH,
      HOME: root,
      GIT_CONFIG_NOSYSTEM: '1',
      npm_config_cache: path.join(root, 'cache'),
      npm_config_offline: 'true',
      npm_config_update_notifier: 'false',
    },
  };
  fs.mkdirSync(fixture.repo);
  run('ssh-keygen', ['-q', '-t', 'ed25519', '-N', '', '-f', fixture.signer], fixture);
  fixture.git = (...args) => run('git', args, fixture);
  fixture.git('init', '--quiet', '--template=', '--object-format=sha1');
  fixture.git('config', 'user.name', 'Release Fixture');
  fixture.git('config', 'user.email', 'release@example.invalid');
  fixture.git('config', 'gpg.format', 'ssh');
  fixture.git('config', 'user.signingkey', fixture.signer);
  fs.writeFileSync(fixture.allowedSigners,
    `release@example.invalid ${fs.readFileSync(`${fixture.signer}.pub`, 'utf8')}`);
  fixture.write = (name, contents) => fs.writeFileSync(path.join(fixture.repo, name), contents);
  fixture.write('package.json', JSON.stringify({
    name: '@hxp-tools/scriveno',
    version: '1.2.3',
    license: 'MIT',
    files: ['content/'],
  }));
  fs.mkdirSync(path.join(fixture.repo, 'content'));
  fixture.write('content/book.md', '# Reviewed content\n');
  fixture.write('.gitignore', '*.local\n');
  fixture.git('add', '.');
  fixture.git('commit', '--quiet', '-S', '-m', 'Reviewed release');
  fixture.commit = fixture.git('rev-parse', 'HEAD');
  fixture.pack = () => {
    run('npm', ['pack', '--ignore-scripts', '--silent', '--pack-destination', root], fixture);
    fixture.digest = createHash('sha256').update(fs.readFileSync(fixture.tarball)).digest('hex');
  };
  fixture.signTag = (message = `SHA256: ${fixture.digest}`, name = tag, commit = fixture.commit) => {
    fixture.git('tag', '-s', '-m', message, name, commit);
  };
  fixture.verify = (fail = false, ...args) => run(process.execPath, [
    verifier,
    ...(args.length ? args : [fixture.commit, fixture.allowedSigners, fixture.tarball]),
  ], fixture, fail);
  fixture.pack();
  return fixture;
}

test('verifies an SSH-signed commit, annotated tag, and independent pack', (t) => {
  const fixture = setup(t);
  fixture.signTag();
  const tagObject = fixture.git('rev-parse', `refs/tags/${tag}`);
  assert.deepEqual(JSON.parse(fixture.verify()), {
    commit: fixture.commit,
    tag,
    tagObject,
    filename,
    sha256: fixture.digest,
  });
});

test('refuses tampered bytes and a signed digest for ignored package content', (t) => {
  const fixture = setup(t);
  fixture.signTag();
  fs.appendFileSync(fixture.tarball, 'tampered');
  assert.match(fixture.verify(true), /tarball SHA-256 does not match the signed tag/);
  fixture.git('tag', '-d', tag);
  fixture.write('content/injected.local', 'ignored by Git but included by npm');
  assert.equal(fixture.git('status', '--porcelain'), '');
  fixture.pack();
  fixture.signTag();
  assert.match(fixture.verify(true), /tarball differs from an independent pack/);
});

test('refuses a dirty index, worktree, and untracked source', (t) => {
  const fixture = setup(t);
  fixture.signTag();
  fixture.write('content/book.md', '# Changed worktree\n');
  assert.match(fixture.verify(true), /checkout is dirty/);
  fixture.git('add', 'content/book.md');
  assert.match(fixture.verify(true), /checkout is dirty/);
  fixture.git('reset', '--hard', fixture.commit);
  fixture.write('extra.md', '# Untracked\n');
  assert.match(fixture.verify(true), /checkout is dirty/);
});

test('refuses index flags that can hide dirty source files', (t) => {
  const fixture = setup(t);
  fixture.signTag();
  fixture.git('update-index', '--assume-unchanged', 'content/book.md');
  assert.match(fixture.verify(true), /assume-unchanged or skip-worktree/);
  fixture.git('update-index', '--no-assume-unchanged', 'content/book.md');
  fixture.git('update-index', '--skip-worktree', 'content/book.md');
  assert.match(fixture.verify(true), /assume-unchanged or skip-worktree/);
});

test('refuses abbreviated and wrong reviewed commits and mismatched tag identities', (t) => {
  const fixture = setup(t);
  fixture.signTag(undefined, 'v1.2.4');
  fixture.git('update-ref', `refs/tags/${tag}`, `refs/tags/v1.2.4`);
  assert.match(fixture.verify(true), /tag does not name the package version/);
  assert.match(fixture.verify(true, fixture.commit.slice(0, 7), fixture.allowedSigners, fixture.tarball),
    /full reviewed commit ID/);
  const firstCommit = fixture.commit;
  fixture.git('commit', '--quiet', '--allow-empty', '-S', '-m', 'Different commit');
  fixture.commit = fixture.git('rev-parse', 'HEAD');
  assert.match(fixture.verify(true, firstCommit, fixture.allowedSigners, fixture.tarball),
    /HEAD does not match the reviewed commit/);
  fixture.git('tag', '-d', tag);
  fixture.signTag(undefined, tag, firstCommit);
  assert.match(fixture.verify(true), /tag does not point directly to the reviewed commit/);
});

test('refuses lightweight tags, unsigned tags, and unsigned release commits', (t) => {
  const fixture = setup(t);
  fixture.git('tag', tag);
  assert.match(fixture.verify(true), /annotated release tag/);
  fixture.git('tag', '-d', tag);
  fixture.git('tag', '-a', '-m', `SHA256: ${fixture.digest}`, tag);
  assert.match(fixture.verify(true), /SSH-signed tag/);
  fixture.git('tag', '-d', tag);
  fixture.git('commit', '--quiet', '--no-gpg-sign', '--allow-empty', '-m', 'Unsigned commit');
  fixture.commit = fixture.git('rev-parse', 'HEAD');
  fixture.signTag();
  assert.match(fixture.verify(true), /commit signature/);
});

test('refuses untrusted commit and tag signing keys', (t) => {
  const fixture = setup(t);
  fixture.signTag();
  const foreignSigner = `${fixture.signer}-foreign`;
  run('ssh-keygen', ['-q', '-t', 'ed25519', '-N', '', '-f', foreignSigner], fixture);
  const foreignTrust = `${fixture.allowedSigners}-foreign`;
  fs.writeFileSync(foreignTrust, `other@example.invalid ${fs.readFileSync(`${foreignSigner}.pub`, 'utf8')}`);
  assert.match(fixture.verify(true, fixture.commit, foreignTrust, fixture.tarball), /commit signature/);
  fixture.git('tag', '-d', tag);
  fixture.git('config', 'user.signingkey', foreignSigner);
  fixture.signTag();
  assert.match(fixture.verify(true), /tag signature/);
});

test('refuses ambiguous checksum messages and tarballs with the wrong filename', (t) => {
  const fixture = setup(t);
  fixture.signTag(`SHA256: ${fixture.digest}\nSHA256: ${'0'.repeat(64)}`);
  assert.match(fixture.verify(true), /exactly one SHA-256/);
  fixture.git('tag', '-d', tag);
  fixture.signTag();
  assert.match(fixture.verify(true, fixture.commit, fixture.allowedSigners, `${fixture.tarball}.unexpected`),
    /tarball must be named/);
});

test('ignores repository-local archive attributes and signature configuration', (t) => {
  const fixture = setup(t);
  fixture.signTag();
  fixture.git('config', 'gpg.ssh.allowedSignersFile', '/missing');
  fixture.git('config', 'gpg.ssh.program', '/missing');
  fs.mkdirSync(path.join(fixture.repo, '.git', 'info'), { recursive: true });
  fs.writeFileSync(path.join(fixture.repo, '.git', 'info', 'attributes'), 'content/book.md export-ignore\n');
  assert.equal(JSON.parse(fixture.verify()).sha256, fixture.digest);
});
