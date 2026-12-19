'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { createHash, randomUUID } = require('node:crypto');
const { isDeepStrictEqual } = require('node:util');
const { isShellSafeSlug, sanitizeTrackSlug } = require('./track-safety');
const { sanitizeSlug } = require('./slug');

const MAX_FILE = 2 * 1024 * 1024;
const MAX_ROWS = 2000;
const UNIT_INVENTORY_LIMIT = 20_000;
const UNIT_ORDER = new Intl.Collator('en', { numeric: true });
const BODY_DRAFTS = 'drafts/body';
const HEX = /^[a-f0-9]{64}$/;
const SLUG = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/;
const DECISIONS = 'director/DECISIONS.md';
const PREFERENCES = 'director/PREFERENCES.md';
const DISPOSITIONS = ['accept', 'reject', 'defer', 'protect', 'reopen'];
const SCOPES = ['writer', 'series', 'book', 'character', 'chapter', 'scene'];
const LESS_NARROW = {
  writer: [], series: ['writer'], book: ['writer', 'series'],
  character: ['writer', 'series', 'book'], chapter: ['writer', 'series', 'book'],
  scene: ['writer', 'series', 'book', 'chapter'],
};

function digest(value) {
  return createHash('sha256').update(value).digest('hex');
}

function text(value, limit = 1000) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= limit;
}

function rootFor(manuscriptDir) {
  if (typeof manuscriptDir !== 'string' || !path.isAbsolute(manuscriptDir)) throw new Error('Expected an absolute manuscript path.');
  const root = path.normalize(manuscriptDir);
  if (path.basename(root) !== '.manuscript' || !fs.lstatSync(root).isDirectory()
      || fs.realpathSync(root) !== path.join(fs.realpathSync(path.dirname(root)), '.manuscript')) {
    throw new Error('Select a real .manuscript directory.');
  }
  return fs.realpathSync(root);
}

function selectPath(root, relative) {
  if (!text(relative, 500) || /[\\\u0000-\u001f]/.test(relative)
      || relative.split('/').some(part => !part || part === '.' || part === '..')) {
    throw new Error('Invalid manuscript-relative path.');
  }
  let selected = root;
  const parts = relative.split('/');
  for (const [index, part] of parts.entries()) {
    selected = path.join(selected, part);
    const stat = fs.lstatSync(selected, { throwIfNoEntry: false });
    if (!stat) return null;
    if (stat.isSymbolicLink() || (index < parts.length - 1 && !stat.isDirectory())) {
      throw new Error('Unsafe manuscript path.');
    }
  }
  return selected;
}

function readSourceBytes(root, relative, maxBytes, allowPrefix = false) {
  const selected = selectPath(root, relative);
  if (!selected) return null;
  const fd = fs.openSync(selected, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    const before = fs.fstatSync(fd);
    const current = fs.lstatSync(selected);
    if (fs.realpathSync(selected) !== selected || current.ino !== before.ino || current.dev !== before.dev) {
      throw new Error('Manuscript source path changed during inspection.');
    }
    const truncated = before.size > maxBytes;
    if (!before.isFile() || (truncated && !allowPrefix)) {
      throw new Error('Manuscript source exceeds the supported file budget or is not a regular file.');
    }
    const expected = truncated ? maxBytes : before.size;
    const buffer = Buffer.alloc(truncated ? expected : expected + 1);
    let size = 0;
    while (size < buffer.length) {
      const read = fs.readSync(fd, buffer, size, buffer.length - size, null);
      if (!read) break;
      size += read;
    }
    const after = fs.fstatSync(fd);
    if (size !== expected || before.size !== after.size || before.mtimeMs !== after.mtimeMs || before.ctimeMs !== after.ctimeMs) {
      throw new Error('Source changed during inspection.');
    }
    return { bytes: buffer.subarray(0, size), mtime: before.mtimeMs, truncated };
  } finally {
    fs.closeSync(fd);
  }
}

function readSource(root, relative, { maxBytes = MAX_FILE } = {}) {
  const data = readSourceBytes(root, relative, maxBytes);
  if (!data) return null;
  const { bytes, mtime } = data;
  return { source: relative, text: bytes.toString('utf8'), digest: digest(bytes), mtime };
}

function readSourcePrefix(root, relative, maxBytes = MAX_FILE) {
  const data = readSourceBytes(root, relative, maxBytes, true);
  if (!data) return null;
  const { bytes, mtime, truncated } = data;
  return { text: bytes.toString('utf8'), mtime, truncated };
}

function readNames(root, relative = '', { maxEntries = MAX_ROWS } = {}) {
  const selected = relative === '' ? root : selectPath(root, relative);
  if (!selected) return [];
  if (!fs.lstatSync(selected).isDirectory()) throw new Error('Expected a manuscript directory.');
  const names = [];
  const dir = fs.opendirSync(selected);
  try {
    let entry;
    while ((entry = dir.readSync())) {
      if (names.length >= maxEntries) throw new Error('Directory exceeds the supported evidence budget.');
      names.push(entry.name);
    }
    return names.sort();
  } finally {
    dir.closeSync();
  }
}

function unitFiles(root, directory, suffix) {
  const units = new Map();
  const pattern = new RegExp(`^(\\d+)(.*)[-_.]${suffix}\\.md$`, 'i');
  for (const name of readNames(root, directory, { maxEntries: UNIT_INVENTORY_LIMIT })) {
    const match = name.match(pattern);
    if (!match) continue;
    const [, number, stem] = match;
    const unit = Number(number);
    const file = directory ? directory + '/' + name : name;
    if (!Number.isSafeInteger(unit) || unit < 1 || (suffix === 'CONTEXT' && stem)) continue;
    const type = fs.lstatSync(path.join(root, file));
    if (type.isSymbolicLink()) throw new Error('Unsafe unit evidence path.');
    if (!type.isFile()) continue;
    const id = stem.replace(/^[-_.]/, '').toLowerCase();
    const atomic = /^(?:[a-z]|\d+)$/.test(id);
    if (!units.has(unit)) units.set(unit, []);
    units.get(unit).push({ file, id, atomic });
  }
  return units;
}

function unitPlans(root) {
  const plans = unitFiles(root, 'plans', 'PLAN');
  for (const [unit, files] of unitFiles(root, '', 'PLAN')) {
    if (!plans.has(unit)) plans.set(unit, files);
  }
  return plans;
}

function orderUnitFiles(entries, number) {
  const ids = entries.map(({ id }) => id.replace(/^0+(?=\d)/, ''));
  if (new Set(ids).size !== ids.length) throw new Error(`Duplicate plan or draft ID in unit ${number}.`);
  return entries.slice().sort((a, b) => UNIT_ORDER.compare(a.id, b.id));
}

function selectDrafts(number, plans, drafts) {
  const byId = new Map(drafts.map(({ id, file }) => [id, file]));
  const whole = byId.get('');
  if (!plans.length) {
    return whole
      ? { drafts: [whole], legacyShadowDrafts: drafts.filter(({ id }) => id).map(({ file }) => file) }
      : { drafts: [...byId.values()] };
  }
  const plannedIds = new Set(plans.map(({ id }) => id));
  if (whole && drafts.length === 1) return { drafts: [whole] };
  if (whole && drafts.some(({ id }) => id && plannedIds.has(id))) {
    throw new Error(`Consolidated draft ${whole} coexists with planned scene drafts in unit ${number}.`);
  }
  const extras = drafts.filter(({ id }) => !plannedIds.has(id)).map(({ file }) => file);
  const missing = plans.filter(({ id }) => !byId.has(id)).map(({ file }) => file);
  if (plans.length === 1 && !plans[0].atomic && drafts.length === 1 && missing.length) {
    return { drafts: [drafts[0].file], legacyPlanMatch: { plan: plans[0].file, draft: drafts[0].file } };
  }
  if (extras.length) throw new Error(`Unexpected draft outside the plan set: ${extras.join(', ')}.`);
  if (missing.length) throw new Error(`Missing draft for ${missing.join(', ')}.`);
  return { drafts: plans.map(({ id }) => byId.get(id)) };
}

function resolveDraftScope(root, scope = 'all') {
  if (scope !== 'all' && (!Number.isSafeInteger(scope) || scope < 1)) throw new Error('Expected a unit number or all.');
  const draftInventory = unitFiles(root, BODY_DRAFTS, 'DRAFT');
  const planInventory = unitPlans(root);
  const selected = scope === 'all' ? [...draftInventory.keys()].sort((a, b) => a - b) : [scope];
  const units = selected.map(number => {
    const plans = orderUnitFiles(planInventory.get(number) ?? [], number);
    const drafts = orderUnitFiles(draftInventory.get(number) ?? [], number);
    return { number, plans: plans.map(({ file }) => file), ...selectDrafts(number, plans, drafts) };
  });
  const descriptive = [];
  if (scope === 'all') {
    const knownPaths = new Set([...draftInventory.values()].flat().map(({ file }) => file));
    for (const name of readNames(root, BODY_DRAFTS, { maxEntries: UNIT_INVENTORY_LIMIT })) {
      const file = `${BODY_DRAFTS}/${name}`;
      if (name.startsWith('.') || knownPaths.has(file) || !/[-_.]DRAFT\.md$/i.test(name)) continue;
      if (!fs.lstatSync(path.join(root, file)).isFile()) throw new Error(`Unsafe body draft path: ${file}.`);
      descriptive.push(file);
    }
  }
  return { units, descriptive };
}

function jsonSource(root, relative) {
  const source = readSource(root, relative);
  if (!source) return null;
  try {
    return JSON.parse(source.text);
  } catch {
    throw new Error('Invalid JSON in ' + relative + '.');
  }
}

function findTrack(root) {
  const project = path.dirname(root);
  if (!fs.lstatSync(path.join(project, '.git'), { throwIfNoEntry: false })) return 'canon';
  let head = '';
  try {
    head = execFileSync('git', ['-C', project, 'symbolic-ref', '--quiet', '--short', 'HEAD'], {
      encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 2000, maxBuffer: 1024,
    }).trim();
  } catch (error) {
    if (error.status === 1) throw new Error('Select a named revision track before using editorial memory.');
    throw error;
  }
  return head.startsWith('track/') ? head.slice(6) : 'canon';
}

function identity(root, track = findTrack(root)) {
  if (!isShellSafeSlug(track)) throw new Error('Invalid editorial track.');
  const config = jsonSource(root, 'config.json') || {};
  return { work: sanitizeSlug(config.slug || config.title || path.basename(path.dirname(root))), track, config };
}

function locate(source, anchor) {
  if (!source || !text(anchor)) return null;
  const first = source.text.indexOf(anchor);
  if (first < 0 || source.text.indexOf(anchor, first + 1) !== -1) return null;
  return {
    source: source.source,
    anchor,
    line: source.text.slice(0, first).split('\n').length,
    digest: digest(anchor),
  };
}

function evidenceDigest(references) {
  return digest(JSON.stringify(references.map(item => item.digest).sort()));
}

function versionedRows(root, file, heading, validate) {
  return parseRows(readSource(root, file)?.text, file, heading, validate);
}

function parseRows(contents, file, heading, validate) {
  if (contents === undefined || contents === null) return [];
  if (typeof contents !== 'string' || Buffer.byteLength(contents) > MAX_FILE) throw new Error('Invalid ' + file + '.');
  const prefix = '# ' + heading + '\n\nVersion 1\n\n```jsonl\n';
  if (!contents.startsWith(prefix) || !contents.endsWith('\n```\n')) throw new Error('Invalid ' + file + '.');
  const lines = contents.slice(prefix.length, -5).split('\n');
  if (lines.length > MAX_ROWS) throw new Error('Editorial history exceeds the supported ledger budget.');
  const rows = lines.map(line => {
    const row = JSON.parse(line);
    if (!validate(row)) throw new Error('Invalid record in ' + file + '.');
    return row;
  });
  if (new Set(rows.map(row => row.id)).size !== rows.length) throw new Error('Duplicate record ID in ' + file + '.');
  return rows;
}

function formatRows(heading, rows) {
  return '# ' + heading + '\n\nVersion 1\n\n```jsonl\n' + rows.map(row => JSON.stringify(row)).join('\n') + '\n```\n';
}

function atomicWrite(directory, basename, contents, beforeCommit) {
  if (Buffer.byteLength(contents) > MAX_FILE) throw new Error('Output exceeds the supported file budget.');
  const destination = path.join(directory, basename);
  const originalDirectory = fs.lstatSync(directory);
  if (!originalDirectory.isDirectory() || fs.realpathSync(directory) !== directory) throw new Error('Unsafe output directory.');
  const temporary = path.join(directory, '.write-' + randomUUID());
  const fd = fs.openSync(temporary, 'wx', 0o600);
  try {
    try {
      fs.writeFileSync(fd, contents);
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    beforeCommit?.();
    const currentDirectory = fs.lstatSync(directory);
    const existing = fs.lstatSync(destination, { throwIfNoEntry: false });
    if (!currentDirectory.isDirectory() || currentDirectory.ino !== originalDirectory.ino
        || currentDirectory.dev !== originalDirectory.dev || (existing && !existing.isFile())) {
      throw new Error('Editorial output path changed or is unsafe.');
    }
    fs.renameSync(temporary, destination);
  } finally {
    fs.rmSync(temporary, { force: true });
  }
}

function withDirectorLock(root, action) {
  const directory = path.join(root, 'director');
  try {
    fs.mkdirSync(directory, { mode: 0o700 });
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
  }
  if (!fs.lstatSync(directory).isDirectory() || fs.realpathSync(directory) !== directory) throw new Error('Unsafe Director directory.');
  const lock = path.join(directory, '.lock');
  try {
    fs.mkdirSync(lock, { mode: 0o700 });
  } catch (error) {
    if (error.code === 'EEXIST') throw new Error('A Director write is in progress. Retry after it finishes.');
    throw error;
  }
  try {
    return action(directory);
  } finally {
    fs.rmdirSync(lock);
  }
}

function rowIdentity(row) {
  return row && row.version === 1 && SLUG.test(row.id) && isShellSafeSlug(row.work)
    && isShellSafeSlug(row.track) && typeof row.timestamp === 'string' && Number.isFinite(Date.parse(row.timestamp));
}

function decisionValid(row) {
  return rowIdentity(row) && typeof row.findingId === 'string' && SLUG.test(row.findingId)
    && typeof row.digest === 'string' && HEX.test(row.digest)
    && ['discuss', 'editor-review'].includes(row.command) && DISPOSITIONS.includes(row.disposition)
    && text(row.source, 500) && text(row.anchor)
    && (row.unit === null || (Number.isSafeInteger(row.unit) && row.unit > 0))
    && (row.reason === null || text(row.reason))
    && (row.revisit === null ? row.disposition !== 'defer' : text(row.revisit))
    && (row.supersedes === null || (typeof row.supersedes === 'string' && SLUG.test(row.supersedes)))
    && (row.evidenceDigest === null || (typeof row.evidenceDigest === 'string' && HEX.test(row.evidenceDigest)));
}

function belongs(row, scope) {
  return row.work === scope.work && row.track === scope.track;
}

function allDecisions(root) {
  return validateDecisionChains(versionedRows(root, DECISIONS, 'Writer decisions', decisionValid));
}

function validateDecisionChains(rows) {
  const latest = new Map();
  for (const row of rows) {
    const key = [row.work, row.track, row.findingId].join('/');
    if (row.supersedes !== (latest.get(key)?.id ?? null)) throw new Error('Invalid decision supersession chain.');
    latest.set(key, row);
  }
  return rows;
}

function mergeDecisionLedgers(base, canon, incoming) {
  const [ancestor, left, right] = [base, canon, incoming].map(contents =>
    validateDecisionChains(parseRows(contents, DECISIONS, 'Writer decisions', decisionValid)));
  if (!ancestor.every((row, index) => isDeepStrictEqual(row, left[index]) && isDeepStrictEqual(row, right[index]))) {
    throw new Error('Decision ledger branches must extend the common history.');
  }
  const byId = new Map(left.map(row => [row.id, row]));
  const merged = [...left];
  for (const row of right.slice(ancestor.length)) {
    if (byId.has(row.id)) {
      if (!isDeepStrictEqual(byId.get(row.id), row)) throw new Error('Conflicting decision records share an ID.');
    } else {
      merged.push(row);
    }
  }
  if (merged.length > MAX_ROWS) throw new Error('Merged decision ledger exceeds the supported record budget.');
  const contents = formatRows('Writer decisions', validateDecisionChains(merged));
  if (Buffer.byteLength(contents) > MAX_FILE) throw new Error('Merged decision ledger exceeds the supported file budget.');
  return merged.length ? contents : null;
}

function readDecisions(manuscriptDir, options = {}) {
  const root = rootFor(manuscriptDir);
  const scope = identity(root, options.track);
  return allDecisions(root).filter(row => belongs(row, scope));
}

function resolveCollaborationDecision(manuscriptDir, ref) {
  if (!isShellSafeSlug(ref?.proposal) || sanitizeTrackSlug(ref.proposal) !== ref.proposal || !text(ref?.passage)) {
    throw new Error('Invalid collaboration decision reference.');
  }
  const root = rootFor(manuscriptDir);
  const contents = jsonSource(root, 'proposals/' + ref.proposal + '-decisions.json');
  const matching = contents?.proposal === ref.proposal && Array.isArray(contents.decisions)
    ? contents.decisions.filter(row => row.passage === ref.passage && ['accept', 'reject', 'modify', 'note'].includes(row.action)) : [];
  return matching.length === 1 ? matching[0] : null;
}

function recordDecision(manuscriptDir, input, options = {}) {
  if (options.authorized !== true) throw new Error('Writer authorization is required.');
  const root = rootFor(manuscriptDir);
  const scope = identity(root, options.track);
  const row = {
    version: 1, id: randomUUID(), work: scope.work, track: scope.track,
    timestamp: new Date().toISOString(), command: input.command, findingId: input.findingId,
    disposition: input.disposition, digest: input.digest, evidenceDigest: input.evidenceDigest ?? null,
    source: input.source, anchor: input.anchor, unit: input.unit ?? null,
    reason: input.reason ?? null, revisit: input.revisit ?? null, supersedes: input.supersedes ?? null,
    collaboration: input.collaboration ?? null,
  };
  if (!decisionValid(row)) throw new Error('Invalid writer decision.');
  function verifyEvidence() {
    if (row.collaboration && !resolveCollaborationDecision(root, row.collaboration)) {
      throw new Error('Collaboration decision is unavailable.');
    }
    const reference = locate(readSource(root, row.source), row.anchor);
    if (reference?.digest !== row.digest) throw new Error('Decision evidence is missing, ambiguous or changed.');
    if (row.evidenceDigest) {
      const valid = Array.isArray(input.references) && input.references.length > 1 && input.references.length <= 20;
      const references = valid ? input.references.map(ref => locate(readSource(root, ref.source), ref.anchor)) : [];
      if (references.length < 2 || references.some(ref => !ref) || row.evidenceDigest !== evidenceDigest(references)) {
        throw new Error('Related decision evidence changed.');
      }
    }
    if (!belongs(row, identity(root, options.track))) throw new Error('Editorial work or track changed.');
  }
  verifyEvidence();
  return withDirectorLock(root, directory => {
    const original = readSource(root, DECISIONS)?.digest;
    const rows = allDecisions(root);
    const prior = rows.findLast(item => item.findingId === row.findingId && belongs(item, scope));
    if (row.supersedes !== (prior?.id ?? null)) throw new Error('Identify the latest decision to supersede.');
    atomicWrite(directory, 'DECISIONS.md', formatRows('Writer decisions', [...rows, row]), () => {
      options.beforePublish?.();
      verifyEvidence();
      if (readSource(root, DECISIONS)?.digest !== original) throw new Error('Writer decision ledger changed during confirmation.');
    });
    return row;
  });
}

function resolveDecision(rows, finding) {
  const decision = rows.findLast(row => row.findingId === (finding.findingId ?? finding.id));
  if (!decision) return { state: 'open', decision: null };
  if (decision.digest !== (finding.passageDigest ?? finding.digest)
      || (decision.evidenceDigest && decision.evidenceDigest !== finding.evidenceDigest)) {
    return { state: 'changed-evidence', decision };
  }
  return { state: decision.disposition === 'reopen' ? 'open' : decision.disposition, decision };
}

function scopeValid(scope) {
  return scope && SCOPES.includes(scope.kind) && (text(scope.key, 120)
    || (['chapter', 'scene'].includes(scope.kind) && Number.isSafeInteger(scope.key) && scope.key > 0));
}

function preferenceValid(row) {
  return rowIdentity(row) && row.command === 'director' && typeof row.rule === 'string' && SLUG.test(row.rule)
    && scopeValid(row.scope) && ['approve', 'reject', 'pause', 'forget', 'restore'].includes(row.action)
    && ((row.action === 'approve' && text(row.preference)) || (row.action !== 'approve' && row.preference === null))
    && (row.supersedes === null || (typeof row.supersedes === 'string' && SLUG.test(row.supersedes)));
}

function scopeKey(row) {
  return JSON.stringify([row.rule, row.scope.kind, String(row.scope.key)]);
}

function proposalExample(root, item) {
  if (!item || item.origin !== 'writer' || item.discovery !== 'checkpoint-comparison' || !['support', 'contrary'].includes(item.stance)
      || !text(item.before?.anchor) || !text(item.after?.anchor) || item.formatOnly === true
      || item.before.anchor.replace(/\s+/g, '') === item.after.anchor.replace(/\s+/g, '')
      || digest(item.before.anchor) !== item.before.digest || digest(item.after.anchor) !== item.after.digest) return null;
  const after = locate(readSource(root, item.after.source), item.after.anchor);
  if (after?.digest !== item.after.digest) return null;
  return { id: item.id, before: item.before, after, stance: item.stance };
}

function proposeLessons(manuscriptDir, examples, options) {
  if (!scopeValid(options?.scope) || !Array.isArray(examples) || examples.length > MAX_ROWS) throw new Error('Invalid learning evidence scope.');
  const root = rootFor(manuscriptDir);
  const proposals = new Map();
  for (const item of examples) {
    if (!item || typeof item.id !== 'string' || !SLUG.test(item.id) || typeof item.rule !== 'string'
        || !SLUG.test(item.rule) || !text(item.preference)) continue;
    const example = proposalExample(root, item);
    if (!example) continue;
    const key = JSON.stringify([item.rule, item.preference]);
    if (!proposals.has(key)) proposals.set(key, {
      rule: item.rule, preference: item.preference, scope: options.scope, support: [], contrary: [],
    });
    const list = proposals.get(key)[item.stance];
    if (!list.some(row => row.after.source === example.after.source && row.after.digest === example.after.digest)) list.push(example);
  }
  return [...proposals.values()].filter(row => row.support.length >= 2).map(row => ({
    ...row, count: row.support.length, confidence: row.contrary.length || row.support.length < 3 ? 'tentative' : 'moderate',
  }));
}

function allPreferences(root) {
  const rows = versionedRows(root, PREFERENCES, 'Editorial preferences', preferenceValid);
  const latest = new Map();
  for (const row of rows) {
    const key = JSON.stringify([row.work, row.track, scopeKey(row)]);
    if (row.supersedes !== (latest.get(key) ?? null)) throw new Error('Invalid preference supersession chain.');
    latest.set(key, row.id);
  }
  return rows;
}

function recordPreference(manuscriptDir, input, options = {}) {
  if (options.authorized !== true) throw new Error('Writer authorization is required.');
  const root = rootFor(manuscriptDir);
  const scope = identity(root, options.track);
  const row = {
    version: 1, id: randomUUID(), work: scope.work, track: scope.track,
    timestamp: new Date().toISOString(), command: 'director', rule: input.rule, scope: input.scope,
    action: input.action, preference: input.action === 'approve' ? input.preference : null, supersedes: null,
  };
  if (!preferenceValid(row)) throw new Error('Invalid editorial preference.');
  return withDirectorLock(root, directory => {
    const original = readSource(root, PREFERENCES)?.digest;
    const rows = allPreferences(root);
    const lineage = rows.filter(item => belongs(item, scope) && scopeKey(item) === scopeKey(row));
    const previous = lineage.at(-1);
    if (['pause', 'forget', 'restore'].includes(row.action) && !lineage.some(item => item.action === 'approve')) {
      throw new Error('No approved preference can be changed.');
    }
    row.supersedes = previous?.id ?? null;
    atomicWrite(directory, 'PREFERENCES.md', formatRows('Editorial preferences', [...rows, row]), () => {
      if (row.action === 'approve' && Array.isArray(input.support)) {
        if (input.support.length < 2 || input.support.length > MAX_ROWS
            || new Set(input.support.map(ref => ref?.after?.source + '\n' + ref?.after?.digest)).size < 2) {
          throw new Error('A learning proposal needs distinct examples.');
        }
        for (const item of input.support) {
          if (!proposalExample(root, { ...item, origin: 'writer', discovery: 'checkpoint-comparison' })) {
            throw new Error('Learning evidence changed.');
          }
        }
      }
      if (!belongs(row, identity(root, options.track))) throw new Error('Editorial work or track changed.');
      if (readSource(root, PREFERENCES)?.digest !== original) throw new Error('Preference ledger changed during confirmation.');
    });
    return row;
  });
}

function effectivePreferences(manuscriptDir, selected, current = {}, options = {}) {
  const root = rootFor(manuscriptDir);
  const scope = identity(root, options.track);
  if (selected.book !== scope.work) return { values: {}, conflicts: [] };
  const candidates = new Map();
  for (const row of allPreferences(root).filter(item => belongs(item, scope))) {
    if (String(selected[row.scope.kind]) !== String(row.scope.key)) continue;
    const key = scopeKey(row);
    const state = candidates.get(key) || { approved: null, active: false };
    if (row.action === 'approve') state.approved = row;
    state.active = ['approve', 'restore'].includes(row.action);
    candidates.set(key, state);
  }
  const grouped = groupActive(candidates);
  const values = new Map();
  const conflicts = [];
  for (const [rule, members] of grouped) {
    if (Object.hasOwn(current, rule)) continue;
    const applicable = members.filter(item => !members.some(other =>
      LESS_NARROW[other.approved.scope.kind].includes(item.approved.scope.kind)));
    const preferences = new Set(applicable.map(item => item.approved.preference));
    if (preferences.size === 1) values.set(rule, applicable[0].approved.preference);
    else conflicts.push({ rule, choices: applicable.map(item => item.approved) });
  }
  return { values: { ...Object.fromEntries(values), ...current }, conflicts };
}

function groupActive(candidates) {
  const grouped = new Map();
  for (const item of candidates.values()) {
    if (!item.active || !item.approved) continue;
    const rule = item.approved.rule;
    if (!grouped.has(rule)) grouped.set(rule, []);
    grouped.get(rule).push(item);
  }
  return grouped;
}

function runCli(actions) {
  try {
    const action = actions.get(process.argv[2]);
    if (!action) throw new Error('Unknown editorial memory operation.');
    const fd = 0;
    const buffer = Buffer.alloc(MAX_FILE + 1);
    let size = 0;
    while (size < buffer.length) {
      const read = fs.readSync(fd, buffer, size, buffer.length - size, null);
      if (!read) break;
      size += read;
    }
    if (size > MAX_FILE) throw new Error('Request exceeds the input budget.');
    const input = size ? JSON.parse(buffer.toString('utf8', 0, size)) : {};
    console.log(JSON.stringify(action(path.resolve('.manuscript'), input)));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = {
  digest, text, rootFor, readSource, readSourcePrefix, readNames, jsonSource, identity, locate, evidenceDigest, atomicWrite, withDirectorLock,
  unitFiles, unitPlans, resolveDraftScope, recordDecision, readDecisions, resolveDecision, resolveCollaborationDecision, mergeDecisionLedgers,
  recordPreference, effectivePreferences, proposeLessons, runCli,
};

if (require.main === module) {
  runCli(new Map([
    ['merge-decisions', (_root, input) => ({ ledger: mergeDecisionLedgers(input.base, input.canon, input.incoming) })],
    ['read-decisions', (root, input) => readDecisions(root, input)],
    ['record-decision', (root, input) => recordDecision(root, input.decision, input.options)],
    ['propose-lessons', (root, input) => proposeLessons(root, input.examples, input.options)],
    ['record-preference', (root, input) => recordPreference(root, input.preference, input.options)],
    ['effective-preferences', (root, input) => effectivePreferences(root, input.scope, input.current, input.options)],
  ]));
}
