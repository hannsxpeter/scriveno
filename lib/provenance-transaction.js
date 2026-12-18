// Implements: P-MUST-08, P-MUST-13, P-MUST-18
'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const MARKER = '.scriveno-provenance-transaction.json';
const VERSION = 1;
const MAX_MARKER_BYTES = 8 * 1024 * 1024;
const MAX_RECORDS = 1000;
const MAX_RECOVERY_BYTES = 128 * 1024 * 1024;
const HASH = /^[a-f0-9]{64}$/;
const UNSUPPORTED_DIRECTORY_SYNC = new Set(['EINVAL', 'ENOTSUP', 'EOPNOTSUPP', 'EBADF']);

function markerAt(directory) {
  const marker = path.join(directory, MARKER);
  try {
    fs.lstatSync(marker);
    return marker;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return null;
  }
}

function isMarkerPath(filename) {
  return path.resolve(filename).split(path.sep).some((component) => component.toLowerCase() === MARKER);
}

function sameFile(current, saved) {
  return current.dev === saved.dev && current.ino === saved.ino;
}

function assertMarker(lock) {
  const current = fs.lstatSync(lock.marker);
  if (!current.isFile() || current.nlink !== 1 || !sameFile(current, lock.identity)) {
    throw new Error(`In-place transaction marker changed at ${lock.marker}.`);
  }
}

function claim(directory) {
  const marker = path.join(directory, MARKER);
  const descriptor = fs.openSync(marker, 'wx', 0o600);
  try {
    return { marker, directory, identity: fs.fstatSync(descriptor) };
  } finally {
    fs.closeSync(descriptor);
  }
}

function syncDirectory(directory) {
  // Windows does not support opening a directory for fsync through Node.
  if (process.platform === 'win32') return;
  const descriptor = fs.openSync(directory, 'r');
  try {
    fs.fsyncSync(descriptor);
  } catch (error) {
    if (!UNSUPPORTED_DIRECTORY_SYNC.has(error.code)) throw error;
  } finally {
    fs.closeSync(descriptor);
  }
}

function writeMarker(lock, id, records) {
  if (records.length > MAX_RECORDS) throw new Error('In-place transaction exceeds the recovery inventory limit.');
  const bytes = Buffer.from(JSON.stringify({ version: VERSION, id, records }));
  if (bytes.length > MAX_MARKER_BYTES) {
    throw new Error('In-place transaction exceeds the recovery inventory limit.');
  }
  const descriptor = fs.openSync(lock.marker, fs.constants.O_WRONLY | (fs.constants.O_NOFOLLOW || 0));
  try {
    const current = fs.fstatSync(descriptor);
    if (current.nlink !== 1 || !sameFile(current, lock.identity) || current.size !== 0) {
      throw new Error(`In-place transaction marker changed at ${lock.marker}.`);
    }
    fs.writeFileSync(descriptor, bytes);
    fs.fsyncSync(descriptor);
  } finally {
    fs.closeSync(descriptor);
  }
}

function finish(lockValues, { publicationStarted = true } = {}) {
  const locks = [...lockValues];
  if (publicationStarted) {
    for (const lock of locks) syncDirectory(lock.directory);
  }
  for (const lock of locks) {
    assertMarker(lock);
    fs.unlinkSync(lock.marker);
    if (publicationStarted) syncDirectory(lock.directory);
  }
}

function localName(value) {
  return typeof value === 'string' && value.length > 0 && value !== '.' && value !== '..'
    && !/[/\0]/.test(value) && !isMarkerPath(value)
    && (process.platform !== 'win32' || !/[:\\]|[ .]$/.test(value));
}

function validFingerprint(value) {
  return value && ['dev', 'ino', 'size', 'mode'].every((key) => Number.isInteger(value[key]) && value[key] >= 0)
    && typeof value.hash === 'string' && HASH.test(value.hash);
}

function validRecord(record) {
  if (!record || !localName(record.target) || !localName(record.backup) || !localName(record.temporary)) return false;
  const extension = path.extname(record.target);
  const prefix = `.${path.basename(record.target, extension)}.`;
  const temporary = record.temporary.slice(prefix.length);
  return record.backup.startsWith(`${record.target}.`)
    && /^(?:\d{4}|\+?\d{6})\d{4}T\d{9}Z\.bak$/.test(record.backup.slice(record.target.length + 1))
    && record.temporary.startsWith(prefix) && temporary.endsWith(`.tmp${extension}`)
    && /^\d+\.[a-f0-9]{24}$/.test(temporary.slice(0, -`.tmp${extension}`.length))
    && [record.original, record.published, record.saved].every(validFingerprint)
    && record.saved.hash === record.original.hash;
}

function readKnownFile(filename, identity, budget) {
  const descriptor = fs.openSync(filename, fs.constants.O_RDONLY
    | (fs.constants.O_NOFOLLOW || 0) | (fs.constants.O_NONBLOCK || 0));
  try {
    const current = fs.fstatSync(descriptor);
    if (!current.isFile() || current.nlink !== 1 || !sameFile(current, identity)
      || current.mode !== identity.mode || current.size !== identity.size || current.size > budget.remaining) return null;
    budget.remaining -= current.size;
    const result = Buffer.alloc(current.size);
    let position = 0;
    while (position < result.length) {
      const count = fs.readSync(descriptor, result, position, result.length - position, position);
      if (count === 0) return null;
      position += count;
    }
    const after = fs.fstatSync(descriptor);
    return after.size === current.size && after.mtimeMs === current.mtimeMs
      && after.ctimeMs === current.ctimeMs && after.nlink === 1 ? result : null;
  } finally {
    fs.closeSync(descriptor);
  }
}

function observedState(filename, candidates, budget) {
  try {
    const current = fs.lstatSync(filename);
    if (!current.isFile() || current.nlink !== 1) return 'unverified';
    const eligible = candidates.filter(([, identity, compareContent]) =>
      current.size === identity.size && current.mode === identity.mode
        && (sameFile(current, identity) || compareContent));
    if (eligible.length === 0) return 'unverified';
    const bytes = readKnownFile(filename, current, budget);
    if (!bytes) return 'unverified';
    const hash = crypto.createHash('sha256').update(bytes).digest('hex');
    return eligible.find(([, identity]) => identity.hash === hash)?.[0] || 'unverified';
  } catch (error) {
    return error.code === 'ENOENT' ? 'missing' : 'unverified';
  }
}

function inspectMarkers(markers) {
  const recoveryPaths = [];
  const markerBudget = { remaining: MAX_MARKER_BYTES };
  const contentBudget = { remaining: MAX_RECOVERY_BYTES };
  for (const marker of markers) {
    try {
      const identity = fs.lstatSync(marker);
      if (!identity.isFile() || identity.nlink !== 1 || identity.size > markerBudget.remaining) continue;
      const bytes = readKnownFile(marker, identity, markerBudget);
      const manifest = bytes && JSON.parse(bytes.toString('utf8'));
      if (manifest?.version !== VERSION || typeof manifest.id !== 'string' || !/^[a-f0-9]{32}$/.test(manifest.id)
        || !Array.isArray(manifest.records) || manifest.records.length + recoveryPaths.length > MAX_RECORDS
        || !manifest.records.every(validRecord)) continue;
      const names = manifest.records.flatMap(({ target, backup, temporary }) => [target, backup, temporary]);
      if (new Set(names).size !== names.length) continue;
      for (const record of manifest.records) {
        // The marker's directory is selected by the caller. Its untrusted local
        // names are confined to that directory and used for read-only evidence.
        const directory = path.dirname(marker);
        const target = path.join(directory, record.target);
        const backup = path.join(directory, record.backup);
        const temporary = path.join(directory, record.temporary);
        recoveryPaths.push({
          target,
          backup,
          temporary,
          transaction: manifest.id,
          originalSha256: record.original.hash,
          cleanedSha256: record.published.hash,
          state: observedState(target, [
            ['original', record.original],
            ['published', record.published],
            ['original-content-match', record.original, true],
          ], contentBudget),
          backupState: observedState(backup, [['verified', record.saved]], contentBudget),
          temporaryState: observedState(temporary, [['verified', record.published]], contentBudget),
        });
      }
    } catch {
      // Any marker, including an unreadable or incomplete one, blocks cleaning.
    }
  }
  return recoveryPaths.sort((left, right) => left.target.localeCompare(right.target));
}

module.exports = { assertMarker, claim, finish, inspectMarkers, isMarkerPath, markerAt, syncDirectory, writeMarker };
