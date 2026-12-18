// Implements: P-MUST-08, P-MUST-13, P-MUST-18
'use strict';

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { cleanTargets } = require('../lib/provenance-clean.js');
const { LIMITS, serializeReport } = require('../lib/provenance-audit.js');
const transaction = require('../lib/provenance-transaction.js');

const IN_PLACE = { apply: true, inPlace: true, confirmInPlace: true };
const TIMESTAMP = '20260817T123456000Z';
const ROOT = path.join(__dirname, '..');
const MARKER = '.scriveno-provenance-transaction.json';

function childOptions(root) {
  return { cwd: ROOT, timeout: 10000, encoding: 'utf8', env: { PATH: process.env.PATH, HOME: root } };
}

function batch(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'scriveno-clean-recovery-')));
  t.after(() => fs.rmSync(root, { recursive: true }));
  const targets = ['a', 'b'].map((name) => {
    const directory = path.join(root, name);
    fs.mkdirSync(directory);
    return path.join(directory, 'draft.txt');
  });
  fs.writeFileSync(targets[0], 'A\u2060B');
  fs.writeFileSync(targets[1], 'C\u2060D');
  return { root, targets };
}

function interruptBatch(root, targets, { rollback = false } = {}) {
  const result = spawnSync(process.execPath, ['-e', `
    const fs = require('node:fs');
    const { cleanTargets } = require('./lib/provenance-clean.js');
    const [mode, ...targets] = process.argv.slice(1);
    const rename = fs.renameSync;
    let firstRenames = 0;
    fs.renameSync = (from, to) => {
      if (mode === 'rollback' && to === targets[1]) throw new Error('injected second publication failure');
      rename(from, to);
      if (to === targets[0] && ++firstRenames === (mode === 'rollback' ? 2 : 1)) process.exit(93);
    };
    cleanTargets(targets, {
      apply: true, inPlace: true, confirmInPlace: true,
      now: () => new Date('2026-08-17T12:34:56.000Z'),
    }).then(() => process.exit(94));
  `, rollback ? 'rollback' : 'publication', ...targets], childOptions(root));
  assert.ifError(result.error);
  assert.equal(result.status, 93, result.stderr);
}

test('a later clean reports both sides of an interrupted in-place batch across directories', async (t) => {
  const { root, targets } = batch(t);
  interruptBatch(root, targets);
  assert.deepEqual(targets.map((name) => fs.readFileSync(name, 'utf8')), ['AB', 'C\u2060D']);
  const backups = targets.map((name) => `${name}.${TIMESTAMP}.bak`);
  assert.deepEqual(backups.map((name) => fs.readFileSync(name, 'utf8')), ['A\u2060B', 'C\u2060D']);

  const report = await cleanTargets(targets, IN_PLACE);
  assert.equal(report.recommendedExitCode, 70);
  assert.deepEqual(report.outputs, []);
  assert.ok(report.errors.some((error) => error.code === 'unfinished_transaction'));
  assert.deepEqual(report.recoveryPaths.map(({ target, backup, state }) => ({ target, backup, state })), [
    { target: targets[0], backup: backups[0], state: 'published' },
    { target: targets[1], backup: backups[1], state: 'original' },
  ]);
  assert.deepEqual(targets.map((name) => fs.readFileSync(name, 'utf8')), ['AB', 'C\u2060D']);
  assert.deepEqual(backups.map((name) => fs.readFileSync(name, 'utf8')), ['A\u2060B', 'C\u2060D']);
});

test('directory and CLI retries preserve writer edits, backups, stages, and markers', async (t) => {
  const { root, targets } = batch(t);
  interruptBatch(root, targets);
  fs.writeFileSync(targets[0], 'XY');
  const report = await cleanTargets([root]);
  assert.equal(report.recommendedExitCode, 70);
  assert.equal(report.recoveryPaths[0].state, 'unverified');
  assert.equal(report.recoveryPaths[0].backupState, 'verified');
  assert.equal(report.recoveryPaths[0].temporaryState, 'missing');
  assert.equal(report.recoveryPaths[1].temporaryState, 'verified');
  const stage = report.recoveryPaths[1].temporary;

  const result = spawnSync(process.execPath, [
    'bin/install.js', 'provenance-clean', ...targets,
    '--apply', '--in-place', '--confirm-in-place', '--format', 'json',
    '--output', report.recoveryPaths[0].backup,
  ], childOptions(root));
  assert.ifError(result.error);
  assert.equal(result.status, 70, result.stderr);
  const cliReport = JSON.parse(result.stdout);
  assert.deepEqual(cliReport.recoveryPaths, report.recoveryPaths);
  assert.equal(fs.readFileSync(targets[0], 'utf8'), 'XY');
  assert.equal(fs.readFileSync(report.recoveryPaths[0].backup, 'utf8'), 'A\u2060B');
  assert.equal(fs.readFileSync(stage, 'utf8'), 'CD');
});

test('an escaping journal name blocks cleanup without emitting recovery paths for that marker', async (t) => {
  const { root, targets } = batch(t);
  interruptBatch(root, targets);
  const marker = path.join(path.dirname(targets[0]), MARKER);
  const tampered = JSON.parse(fs.readFileSync(marker, 'utf8'));
  tampered.records[0].target = '../b/draft.txt';
  fs.writeFileSync(marker, JSON.stringify(tampered));

  const report = await cleanTargets([targets[0]], IN_PLACE);
  assert.equal(report.recommendedExitCode, 70);
  assert.equal(report.errors[0].code, 'unfinished_transaction');
  assert.ok(report.errors[0].message.includes(marker));
  assert.deepEqual(report.recoveryPaths, []);
  assert.deepEqual(targets.map((name) => fs.readFileSync(name, 'utf8')), ['AB', 'C\u2060D']);
});

test('a live in-place batch excludes a competing process and releases its markers on completion', async (t) => {
  const { root, targets } = batch(t);
  const rename = fs.renameSync;
  let contender;
  fs.renameSync = (from, to) => {
    rename(from, to);
    if (to === targets[0]) {
      contender = spawnSync(process.execPath, [
        'bin/install.js', 'provenance-clean', targets[1],
        '--apply', '--in-place', '--confirm-in-place', '--format', 'json',
      ], childOptions(root));
    }
  };
  try {
    const report = await cleanTargets(targets, IN_PLACE);
    assert.equal(report.recommendedExitCode, 0);
    assert.ifError(contender.error);
    assert.equal(contender.status, 70, contender.stderr);
    assert.equal(JSON.parse(contender.stdout).errors[0].code, 'unfinished_transaction');
    for (const output of report.outputs) {
      assert.deepEqual(fs.readdirSync(path.dirname(output.path)).sort(), [
        path.basename(output.path), path.basename(output.backup),
      ].sort());
    }
    assert.deepEqual(targets.map((name) => fs.readFileSync(name, 'utf8')), ['AB', 'CD']);
    assert.deepEqual(report.outputs.map(({ backup }) => fs.readFileSync(backup, 'utf8')), ['A\u2060B', 'C\u2060D']);
  } finally {
    fs.renameSync = rename;
  }
});

test('synchronous rollback keeps a source edited after publication and retains recovery evidence', async (t) => {
  const { targets } = batch(t);
  const rename = fs.renameSync;
  fs.renameSync = (from, to) => {
    if (to === targets[1]) {
      fs.writeFileSync(targets[0], 'XY');
      throw new Error('injected publication error');
    }
    rename(from, to);
  };
  try {
    const report = await cleanTargets(targets, IN_PLACE);
    assert.equal(report.recommendedExitCode, 70);
    assert.ok(report.errors.some(({ code }) => code === 'rollback_failed'));
    assert.deepEqual(targets.map((name) => fs.readFileSync(name, 'utf8')), ['XY', 'C\u2060D']);
    assert.deepEqual(report.recoveryPaths.map(({ backup }) => fs.readFileSync(backup, 'utf8')), ['A\u2060B', 'C\u2060D']);
    assert.equal((await cleanTargets(targets)).errors[0].code, 'unfinished_transaction');
  } finally {
    fs.renameSync = rename;
  }
});

test('unsupported directory fsync keeps process-interruption protection available', { skip: process.platform === 'win32' }, async (t) => {
  const { targets } = batch(t);
  const fsync = fs.fsyncSync;
  fs.fsyncSync = (descriptor) => {
    if (fs.fstatSync(descriptor).isDirectory()) {
      throw Object.assign(new Error('filesystem cannot sync a directory'), { code: 'EINVAL' });
    }
    fsync(descriptor);
  };
  try {
    const report = await cleanTargets(targets, IN_PLACE);
    assert.equal(report.recommendedExitCode, 0);
    assert.deepEqual(targets.map((name) => fs.readFileSync(name, 'utf8')), ['AB', 'CD']);
    assert.deepEqual(report.outputs.map(({ backup }) => fs.readFileSync(backup, 'utf8')), ['A\u2060B', 'C\u2060D']);
    assert.deepEqual(targets.map((name) => transaction.markerAt(path.dirname(name))), [null, null]);
  } finally {
    fs.fsyncSync = fsync;
  }
});

test('a directory sync I/O error before publication leaves no in-place lock or partial backup', { skip: process.platform === 'win32' }, async (t) => {
  const { targets } = batch(t);
  const fsync = fs.fsyncSync;
  fs.fsyncSync = (descriptor) => {
    if (fs.fstatSync(descriptor).isDirectory()) {
      throw Object.assign(new Error('injected directory I/O error'), { code: 'EIO' });
    }
    fsync(descriptor);
  };
  try {
    const report = await cleanTargets(targets, IN_PLACE);
    assert.equal(report.recommendedExitCode, 70);
    assert.match(report.errors[0].message, /injected directory I\/O error/);
    for (const target of targets) {
      assert.deepEqual(fs.readdirSync(path.dirname(target)), [path.basename(target)]);
    }
    assert.deepEqual(targets.map((name) => fs.readFileSync(name, 'utf8')), ['A\u2060B', 'C\u2060D']);
  } finally {
    fs.fsyncSync = fsync;
  }
});

test('target errors and file limits do not hide reachable transaction markers', async (t) => {
  const { root, targets } = batch(t);
  interruptBatch(root, targets);
  const extra = path.join(root, '00-otherwise-valid.txt');
  fs.writeFileSync(extra, 'unmarked');
  const missing = path.join(root, 'missing.txt');
  const output = path.join(path.dirname(targets[0]), 'report.json');
  const result = spawnSync(process.execPath, [
    'bin/install.js', 'provenance-clean', missing, ...targets,
    '--format', 'json', '--output', output,
  ], childOptions(root));
  assert.ifError(result.error);
  assert.equal(result.status, 70, result.stderr);
  const cliReport = JSON.parse(result.stdout);
  assert.equal(cliReport.errors[0].code, 'unfinished_transaction');
  assert.deepEqual(cliReport.recoveryPaths.map(({ target, state }) => [target, state]), [
    [targets[0], 'published'], [targets[1], 'original'],
  ]);
  assert.equal(fs.existsSync(output), false);

  const bounded = await cleanTargets([root], { limits: { maxFiles: 0 } });
  assert.deepEqual(bounded.recoveryPaths, cliReport.recoveryPaths);
  const reportOnly = spawnSync(process.execPath, [
    'bin/install.js', 'provenance-clean', missing, '--format', 'json', '--output', output,
  ], childOptions(root));
  assert.ifError(reportOnly.error);
  assert.equal(reportOnly.status, 70, reportOnly.stderr);
  assert.deepEqual(JSON.parse(reportOnly.stdout).recoveryPaths, cliReport.recoveryPaths.slice(0, 1));
  assert.equal(fs.existsSync(output), false);
});

test('recovery inventory distinguishes matching original content on a replacement inode', async (t) => {
  const { root, targets } = batch(t);
  const descriptor = fs.openSync(targets[0], 'r');
  try {
    interruptBatch(root, targets, { rollback: true });
    assert.notEqual(fs.statSync(targets[0]).ino, fs.fstatSync(descriptor).ino);
  } finally {
    fs.closeSync(descriptor);
  }
  assert.equal(fs.readFileSync(targets[0], 'utf8'), 'A\u2060B');
  const report = await cleanTargets(targets);
  assert.equal(report.recoveryPaths[0].state, 'original-content-match');
  assert.equal(report.recoveryPaths[1].state, 'original');
  assert.equal(report.recoveryPaths[0].backupState, 'verified');
  const markdown = serializeReport(report, 'markdown');
  for (const value of [
    'Source state original-content-match. Backup state verified.',
    report.recoveryPaths[0].originalSha256,
    report.recoveryPaths[0].cleanedSha256,
    report.recoveryPaths[0].transaction,
  ]) assert.ok(markdown.includes(value), value);
  assert.match(markdown, /Temporary file .*\(missing\)\./);
});

test('a failed backup fsync removes the owned file even after writing changes its size', async (t) => {
  const { targets } = batch(t);
  const fsync = fs.fsyncSync;
  let failedBackup;
  fs.fsyncSync = (descriptor) => {
    const directory = path.dirname(targets[0]);
    const backup = fs.readdirSync(directory).find((filename) => filename.endsWith('.bak'));
    if (backup && fs.fstatSync(descriptor).ino === fs.statSync(path.join(directory, backup)).ino) {
      failedBackup = path.join(directory, backup);
      assert.equal(fs.readFileSync(failedBackup, 'utf8'), 'A\u2060B');
      throw Object.assign(new Error('injected backup I/O error'), { code: 'EIO' });
    }
    fsync(descriptor);
  };
  try {
    const report = await cleanTargets(targets, IN_PLACE);
    assert.equal(report.recommendedExitCode, 70);
    assert.match(report.errors[0].message, /injected backup I\/O error/);
    assert.equal(fs.existsSync(failedBackup), false);
    for (const target of targets) assert.deepEqual(fs.readdirSync(path.dirname(target)), [path.basename(target)]);
    assert.deepEqual(targets.map((name) => fs.readFileSync(name, 'utf8')), ['A\u2060B', 'C\u2060D']);
  } finally {
    fs.fsyncSync = fsync;
  }
});

test('both provenance report entry points protect the reserved marker path', (t) => {
  const { root, targets } = batch(t);
  const reserved = path.join(root, MARKER);
  for (const command of ['provenance-check', 'provenance-clean']) {
    const result = spawnSync(process.execPath, [
      'bin/install.js', command, targets[0], '--format', 'json', '--output', reserved,
      ...(command === 'provenance-clean' ? ['--apply'] : []),
    ], childOptions(root));
    assert.ifError(result.error);
    assert.equal(result.status, 64, result.stderr);
    assert.match(result.stdout + result.stderr, /reserved for in-place cleanup recovery/);
    assert.deepEqual(fs.readdirSync(root).sort(), ['a', 'b']);
    assert.deepEqual(fs.readdirSync(path.dirname(targets[0])), ['draft.txt']);
  }
});

test('provenance-check refuses report output beside a live or interrupted transaction', (t) => {
  const { root, targets } = batch(t);
  interruptBatch(root, targets);
  const destination = path.join(path.dirname(targets[0]), 'report.json');
  fs.writeFileSync(destination, 'previous report');
  const result = spawnSync(process.execPath, [
    'bin/install.js', 'provenance-check', targets[1], '--format', 'json', '--output', destination,
  ], childOptions(root));
  assert.ifError(result.error);
  assert.equal(result.status, 70, result.stderr);
  assert.match(result.stderr, /In-place transaction active or unfinished/);
  assert.equal(fs.readFileSync(destination, 'utf8'), 'previous report');
});

test('oversized marker bytes and record counts leave valid sibling recovery entries visible', async (t) => {
  const { root, targets } = batch(t);
  interruptBatch(root, targets);
  const [firstMarker] = targets.map((target) => path.join(path.dirname(target), MARKER));
  const manifest = JSON.parse(fs.readFileSync(firstMarker, 'utf8'));
  const expected = (await cleanTargets([targets[1]])).recoveryPaths;
  assert.equal(expected[0].temporaryState, 'verified');

  fs.writeFileSync(firstMarker, JSON.stringify(manifest) + ' '.repeat(8 * 1024 * 1024));
  let report = await cleanTargets(targets);
  assert.equal(report.errors[0].code, 'unfinished_transaction');
  assert.deepEqual(report.recoveryPaths, expected);

  const record = manifest.records[0];
  fs.writeFileSync(firstMarker, JSON.stringify({
    ...manifest,
    records: Array.from({ length: 1001 }, (_, index) => ({
      ...record,
      target: `draft-${index}.txt`,
      backup: `draft-${index}.txt.${TIMESTAMP}.bak`,
      temporary: `.draft-${index}.1.${'0'.repeat(24)}.tmp.txt`,
    })),
  }));
  report = await cleanTargets(targets);
  assert.equal(report.errors[0].code, 'unfinished_transaction');
  assert.deepEqual(report.recoveryPaths, expected);
});

test('content beyond the recovery read budget is unverified without hiding smaller entries', async (t) => {
  const { root, targets } = batch(t);
  interruptBatch(root, targets);
  const marker = path.join(path.dirname(targets[0]), MARKER);
  const manifest = JSON.parse(fs.readFileSync(marker, 'utf8'));
  const previous = (await cleanTargets(targets)).recoveryPaths;
  const oversized = 128 * 1024 * 1024 + 1;
  fs.truncateSync(targets[0], oversized);
  const block = Buffer.alloc(1024 * 1024);
  const hash = createHash('sha256').update('AB');
  for (let index = 0; index < 127; index++) hash.update(block);
  const cleanedSha256 = hash.update(block.subarray(1)).digest('hex');
  manifest.records[0].published.size = oversized;
  manifest.records[0].published.hash = cleanedSha256;
  fs.writeFileSync(marker, JSON.stringify(manifest));

  const report = await cleanTargets(targets);
  assert.deepEqual(report.recoveryPaths, [
    { ...previous[0], state: 'unverified', cleanedSha256 }, previous[1],
  ]);
});

test('the marker writer refuses excess records and encoded bytes before modifying its lock', (t) => {
  const { root } = batch(t);
  const lock = transaction.claim(root);
  const id = '0'.repeat(32);
  assert.throws(() => transaction.writeMarker(lock, id, Array.from({ length: 1001 }, () => ({}))), /inventory limit/);
  assert.equal(fs.readFileSync(lock.marker, 'utf8'), '');
  assert.throws(() => transaction.writeMarker(lock, id, [{ target: 'x'.repeat(8 * 1024 * 1024) }]), /inventory limit/);
  assert.equal(fs.readFileSync(lock.marker, 'utf8'), '');
  transaction.finish([lock], { publicationStarted: false });
  assert.deepEqual(fs.readdirSync(root).sort(), ['a', 'b']);
});

test('a marker appearing during report publication sends the recovery error to stdout', (t) => {
  const { root, targets } = batch(t);
  const destination = path.join(root, 'report.json');
  const marker = path.join(root, MARKER);
  const child = spawnSync(process.execPath, ['-e', `
    const fs = require('node:fs');
    const { parseArgs, runProvenanceClean } = require('./bin/install.js');
    const [target, destination, marker] = process.argv.slice(1);
    const open = fs.openSync;
    fs.openSync = (filename, ...args) => {
      if (typeof filename === 'string' && filename.startsWith(destination + '.tmp.')) {
        fs.writeFileSync(marker, '', { flag: 'wx' });
      }
      return open(filename, ...args);
    };
    runProvenanceClean(parseArgs(['provenance-clean', target, '--format', 'json', '--output', destination]))
      .catch((error) => {
        console.error(error.message);
        process.exitCode = 79;
      });
  `, targets[0], destination, marker], childOptions(root));
  assert.ifError(child.error);
  assert.equal(child.status, 70, child.stderr);
  assert.equal(JSON.parse(child.stdout).errors[0].code, 'unfinished_transaction');
  assert.deepEqual(fs.readdirSync(root).sort(), [MARKER, 'a', 'b']);
});

test('a report marker disappearing during preflight still blocks apply and reports the refusal', (t) => {
  const { root, targets } = batch(t);
  const destination = path.join(root, 'report.json');
  const marker = path.join(root, MARKER);
  fs.writeFileSync(marker, '', { flag: 'wx' });
  const child = spawnSync(process.execPath, ['-e', `
    const fs = require('node:fs');
    const { parseArgs, runProvenanceClean } = require('./bin/install.js');
    const [target, destination, marker] = process.argv.slice(1);
    const lstat = fs.lstatSync;
    fs.lstatSync = (filename, ...args) => {
      const stat = lstat(filename, ...args);
      if (filename === marker) fs.unlinkSync(marker);
      return stat;
    };
    runProvenanceClean(parseArgs(['provenance-clean', target, '--apply', '--format', 'json', '--output', destination]))
      .catch((error) => {
        console.error(error.message);
        process.exitCode = 79;
      });
  `, targets[0], destination, marker], childOptions(root));
  assert.ifError(child.error);
  assert.equal(child.status, 70, child.stderr);
  const report = JSON.parse(child.stdout);
  assert.equal(report.errors[0].code, 'unfinished_transaction');
  assert.deepEqual(report.outputs, []);
  assert.deepEqual(fs.readdirSync(root).sort(), ['a', 'b']);
  assert.deepEqual(fs.readdirSync(path.dirname(targets[0])), ['draft.txt']);
});

test('clean report output below a file is refused as unsafe before any apply', (t) => {
  const { root, targets } = batch(t);
  const destination = path.join(targets[1], 'report.json');
  const child = spawnSync(process.execPath, [
    'bin/install.js', 'provenance-clean', targets[0], '--apply', '--format', 'json', '--output', destination,
  ], childOptions(root));
  assert.ifError(child.error);
  assert.equal(child.status, 64, child.stderr);
  const report = JSON.parse(child.stdout);
  assert.equal(report.errors[0].code, 'unsafe_output');
  assert.match(report.errors[0].message, /parent is not a directory/i);
  assert.deepEqual(fs.readdirSync(path.dirname(targets[0])), ['draft.txt']);
});

test('marker discovery stops reading directory entries after bounded work even after a file limit error', async (t) => {
  const { targets } = batch(t);
  const large = path.dirname(targets[1]);
  const entry = fs.readdirSync(large, { withFileTypes: true })[0];
  const openDirectory = fs.opendirSync;
  let reads = 0;
  let closed = false;
  fs.opendirSync = (directory, ...args) => {
    if (directory !== large) return openDirectory(directory, ...args);
    return {
      readSync() {
        assert.ok(++reads <= LIMITS.maxDirectories + LIMITS.maxFiles, 'directory discovery exceeded its entry budget');
        return entry;
      },
      closeSync() { closed = true; },
    };
  };
  try {
    const report = await cleanTargets([path.dirname(targets[0]), large], { limits: { maxFiles: 0 } });
    assert.equal(report.errors[0].code, 'file_count_limit');
    assert.equal(reads, LIMITS.maxDirectories + LIMITS.maxFiles);
    assert.equal(closed, true);
    assert.deepEqual(report.outputs, []);
  } finally {
    fs.opendirSync = openDirectory;
  }
});

test('exceeding the directory entry budget refuses apply before writing an output', async (t) => {
  const { targets } = batch(t);
  const source = targets[0];
  const directory = path.dirname(source);
  const entry = fs.readdirSync(directory, { withFileTypes: true })[0];
  const entryLimit = LIMITS.maxDirectories + LIMITS.maxFiles;
  const openDirectory = fs.opendirSync;
  let reads = 0;
  let closed = false;
  fs.opendirSync = (filename, ...args) => {
    if (filename !== directory) return openDirectory(filename, ...args);
    return {
      readSync() { return ++reads <= entryLimit + 1 ? entry : null; },
      closeSync() { closed = true; },
    };
  };
  try {
    const report = await cleanTargets([directory], { apply: true });
    assert.equal(report.recommendedExitCode, 64);
    assert.deepEqual(report.errors.map(({ code }) => code), ['directory_entry_limit']);
    assert.deepEqual(report.outputs, []);
    assert.equal(reads, entryLimit + 1);
    assert.equal(closed, true);
    assert.deepEqual(fs.readdirSync(directory), [path.basename(source)]);
    assert.equal(fs.readFileSync(source, 'utf8'), 'A\u2060B');
  } finally {
    fs.opendirSync = openDirectory;
  }
});
