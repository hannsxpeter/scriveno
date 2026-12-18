'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
const { isDeepStrictEqual } = require('node:util');
const { identity: editorialIdentity, readDecisions } = require('./editorial-memory');
const { isShellSafeSlug } = require('./track-safety');

const ROLES = ['critic', 'advocate', 'editor'];
const SEVERITIES = ['high', 'medium', 'low'];
const HEX = /^[a-f0-9]{64}$/;
const RUN_ID = /^[a-f0-9]{32}$/;
const DRAFT = /^(\d+)(?:-[^/\\]+)?-DRAFT\.md$/;
const MAX_ENTRIES = 10000;
const MAX_UNITS = 10000;
const MAX_FILE = 8 * 1024 * 1024;
const MAX_MANIFEST = 24 * 1024 * 1024;
const MAX_SNAPSHOT = 32 * 1024 * 1024;
const MAX_NOTE = 8000;
const DECISION_LOG = 'director/DECISIONS.md';
const PRIVATE_CHECKPOINT = '.first-readings.json';
const CONTEXT = [
  'STYLE-GUIDE.md', 'BRIEF.md', 'WORK.md', 'OUTLINE.md', 'RECORD.md', 'WRITING-RULES.md',
  'CHARACTERS.md', 'PLACES.md', 'GEOGRAPHY.md', 'THEMES.md', 'RELATIONSHIPS.md', 'WORLD.md',
  'PEOPLES.md', 'PEOPLE-DYNAMICS.md', 'CONFLICTS.md', 'config.json', DECISION_LOG,
];
const isObject = (value) => value && typeof value === 'object' && !Array.isArray(value);
const sha = (value) => createHash('sha256').update(value).digest('hex');
const ordered = (a, b) => a.localeCompare(b, 'en', { numeric: true }) || (a < b ? -1 : Number(a > b));

function check(condition, message) {
  if (!condition) throw new Error(message);
}

function text(value, name, limit = MAX_NOTE) {
  check(typeof value === 'string' && value.trim().length && value.length <= limit, `Invalid Council ${name}.`);
  return value;
}

function scopeBounds(scope) {
  if (scope === 'book') return [1, MAX_UNITS];
  const match = /^([1-9]\d*)(?:-([1-9]\d*))?$/.exec(scope);
  check(match && typeof scope === 'string', 'Council scope must be book, a unit, or an inclusive range.');
  const start = Number(match[1]);
  const end = Number(match[2] || match[1]);
  check(start <= end && end <= MAX_UNITS, 'Invalid Council scope range.');
  return [start, end];
}

function manuscriptRoot(dir) {
  check(typeof dir === 'string' && path.basename(path.resolve(dir)) === '.manuscript', 'Select a .manuscript directory.');
  check(fs.lstatSync(dir).isDirectory(), 'Expected a real .manuscript directory.');
  return fs.realpathSync(dir);
}

function inspect(file) {
  return fs.lstatSync(file, { throwIfNoEntry: false });
}

function local(root, relative, kind, mkdir = false) {
  check(typeof relative === 'string' && !/[\\:\u0000-\u001f\u007f]/.test(relative), 'Invalid Council path.');
  const parts = relative.split('/');
  check(parts.every((part) => part && part !== '..' && part !== '.'), 'Council path must stay within the manuscript.');
  check(fs.realpathSync(root) === root, 'Council manuscript directory changed.');
  let candidate = root;
  for (const [index, part] of parts.entries()) {
    candidate = path.join(candidate, part);
    let stat = inspect(candidate);
    const expected = index < parts.length - 1 ? 'directory' : kind;
    if (!stat && mkdir && expected === 'directory') {
      try {
        fs.mkdirSync(candidate, { mode: 0o700 });
      } catch (error) {
        if (error.code !== 'EEXIST') throw error;
      }
      stat = inspect(candidate);
    }
    if (!stat) return null;
    check(!stat.isSymbolicLink(), 'Council paths cannot use symbolic links.');
    check(expected === 'directory' ? stat.isDirectory() : stat.isFile(), 'Invalid Council file or directory.');
  }
  return candidate;
}

function readBytes(root, relative, limit = MAX_FILE) {
  const file = local(root, relative, 'file');
  if (!file) return null;
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  try {
    const stat = fs.fstatSync(fd);
    check(stat.isFile() && stat.size <= limit, 'Council input exceeds the file budget.');
    const bytes = readBounded(fd, stat.size);
    check(local(root, relative, 'file') === file, 'Council input path changed while reading.');
    const current = fs.statSync(file);
    check(current.ino === stat.ino && current.dev === stat.dev && current.size === stat.size
      && current.mtimeMs === stat.mtimeMs && current.ctimeMs === stat.ctimeMs,
      'Council input changed while reading.');
    return { bytes, size: stat.size };
  } finally {
    fs.closeSync(fd);
  }
}

function readBounded(fd, size) {
  const bytes = Buffer.alloc(size);
  let offset = 0;
  while (offset < size) {
    const count = fs.readSync(fd, bytes, offset, size - offset, offset);
    check(count > 0, 'Council input changed while reading.');
    offset += count;
  }
  return bytes;
}

function names(root, relative) {
  const directory = local(root, relative, 'directory');
  if (!directory) return [];
  const entries = [];
  const handle = fs.opendirSync(directory);
  try {
    let entry;
    while ((entry = handle.readSync())) {
      check(entries.length < MAX_ENTRIES, 'Council directory exceeds the entry budget.');
      entries.push(entry.name);
    }
    return entries.sort(ordered);
  } finally {
    handle.closeSync();
  }
}

function draftUnit(relative) {
  const match = DRAFT.exec(path.posix.basename(relative));
  const unit = match && Number(match[1]);
  return unit >= 1 && unit <= MAX_UNITS ? unit : null;
}

function draftFiles(root, scope) {
  const [start, end] = scopeBounds(scope);
  const files = [];
  let total = 0;
  for (const name of names(root, 'drafts/body')) {
    const unit = draftUnit(name);
    if (unit === null || unit < start || unit > end) continue;
    const source = `drafts/body/${name}`;
    const data = readBytes(root, source);
    check(data, 'Council draft disappeared.');
    total += data.size;
    check(total <= MAX_SNAPSHOT, 'Council draft exceeds the snapshot budget. Select a narrower scope.');
    if (!data.bytes.toString('utf8').trim()) continue;
    files.push({ path: source, digest: sha(data.bytes), size: data.size, unit });
  }
  check(files.length, 'Council scope has no drafted units. Draft a unit or select a different scope.');
  return files.sort((a, b) => a.unit - b.unit || ordered(a.path, b.path));
}

function outlineUnits(outline) {
  const units = new Set();
  let inUnitTable = false;
  for (const line of outline.split('\n')) {
    if (/^\s*\|\s*(?:Chapter|Scene|Unit|Act|Part|Section|Procedure|Surah|Episode|Entry)\s*\|/i.test(line)) {
      inUnitTable = true;
      continue;
    }
    if (!/^\s*\|/.test(line)) inUnitTable = false;
    const row = inUnitTable && /^\s*\|\s*(\d+)\s*\|/.exec(line);
    const heading = /^#{1,6}\s+(?:(?:Chapter|Scene|Unit|Act|Part|Section|Procedure|Surah|Episode|Entry)\s+)?(\d+)\b/i.exec(line);
    const unit = Number((row || heading)?.[1]);
    if (unit >= 1 && unit <= MAX_UNITS) units.add(unit);
  }
  return [...units];
}

function optionsFor(options) {
  check(isObject(options), 'Expected Council options.');
  const {
    scope = 'book', track = 'canon', focus = '', debate = false, final = false,
    model = 'unknown', isolation, budget = 96000, inputs = [],
  } = options;
  scopeBounds(scope);
  check(isShellSafeSlug(trackLabel(track)), 'Invalid Council track.');
  check(typeof focus === 'string' && focus.length <= 120 && !/[\r\n]/.test(focus), 'Invalid Council focus.');
  check(typeof debate === 'boolean' && typeof final === 'boolean', 'Invalid Council mode.');
  check(['fresh-context', 'isolated-sequential'].includes(isolation), 'Council requires isolated fresh contexts.');
  text(model, 'model identity', 160);
  check(Number.isInteger(budget) && budget >= 1 && budget <= MAX_FILE, 'Invalid Council chunk budget.');
  check(Array.isArray(inputs) && inputs.length <= 128 && inputs.every((input) =>
    typeof input === 'string' && /^(?:[A-Z][A-Z0-9-]*\.md|plans\/[^/]+\.md)$/.test(input)),
  'Council additional inputs must be manuscript references or plan files.');
  return { scope, track, focus, debate, final, model, isolation, budget, inputs: [...new Set(inputs)].sort(ordered) };
}

function trackLabel(track) {
  return typeof track === 'string' && track.startsWith('track/') ? track.slice(6) : track;
}

function activeTrack(root, supplied) {
  const { track } = editorialIdentity(root);
  check(supplied === undefined || trackLabel(supplied) === track, 'Council track does not match the active track.');
  return track;
}

function chunkDrafts(files, budget) {
  const chunks = [];
  let current;
  let used = 0;
  for (const file of files) {
    check(file.size <= budget, `Council passage exceeds the chunk budget in unit ${file.unit}. Use a context that can read this scene.`);
    if (!current || used + file.size > budget) {
      const tail = current?.sources.at(-1);
      current = { id: chunks.length + 1, sources: [], overlap: tail ?? null };
      chunks.push(current);
      used = 0;
    }
    current.sources.push(file.path);
    used += file.size;
  }
  return chunks;
}

function snapshot(root, options) {
  check(isObject(options), 'Expected Council options.');
  const settings = optionsFor({ ...options, track: activeTrack(root, options.track) });
  const { scope } = settings;
  const files = draftFiles(root, scope);
  const [start, end] = scopeBounds(scope);
  const selectedUnits = new Set(files.map(({ unit }) => unit));
  const outline = readBytes(root, 'OUTLINE.md')?.bytes.toString('utf8') || '';
  const planned = scope === 'book' ? outlineUnits(outline) : Array.from({ length: end - start + 1 }, (_, i) => start + i);
  const gaps = planned.filter((unit) => !selectedUnits.has(unit)).sort((a, b) => a - b);
  const plans = names(root, 'plans').filter((name) => {
    const unit = Number(/^(\d+)(?:-|\.)/.exec(name)?.[1]);
    return selectedUnits.has(unit) && name.endsWith('-PLAN.md');
  }).map((name) => `plans/${name}`);
  const inputPaths = new Set([...CONTEXT, ...plans, ...settings.inputs]);
  const context = [];
  let contextBytes = 0;
  for (const source of inputPaths) {
    const data = readBytes(root, source);
    if (!data) {
      check(!settings.inputs.includes(source), 'A Council context input is missing.');
      continue;
    }
    contextBytes += data.size;
    check(contextBytes <= MAX_SNAPSHOT, 'Council context exceeds the snapshot budget. Select a narrower scope.');
    context.push({ path: source, digest: sha(data.bytes) });
  }
  const sources = files.map(({ path: source, digest }) => ({ path: source, digest }));
  const chunks = chunkDrafts(files, settings.budget);
  const identity = { settings, sources, context, gaps, chunks };
  return { ...identity, revision: snapshotDigest(identity) };
}

function snapshotDigest({ settings, sources, context, gaps, chunks }) {
  return sha(JSON.stringify({ settings, sources, context, gaps, chunks }));
}

function runFolder(run) {
  scopeBounds(run.scope);
  check(typeof run.revision === 'string' && HEX.test(run.revision), 'Invalid Council revision.');
  check(typeof run.run === 'string' && RUN_ID.test(run.run), 'Invalid Council run ID.');
  return `reviews/council/${run.scope}/${run.revision}/${run.run}`;
}

function sourceRef(ref) {
  return isObject(ref) && typeof ref.path === 'string' && typeof ref.digest === 'string' && HEX.test(ref.digest);
}

function initialRun(frozen) {
  return {
    version: 1, scope: frozen.settings.scope, ...frozen, run: randomUUID().replace(/-/g, ''),
    command: 'council', created: new Date().toISOString(), status: 'partial',
    reviewers: [], findings: [], chunksByRole: Object.fromEntries(ROLES.map((role) => [role, []])),
    readings: {}, debate: null,
  };
}

function readManifest(root, selector) {
  const relative = runFolder(selector);
  const data = readBytes(root, `${relative}/manifest.json`, MAX_MANIFEST);
  check(data, 'Council manifest is missing.');
  const manifest = JSON.parse(data.bytes.toString('utf8'));
  const published = manifest?.reviewers?.length === ROLES.length;
  const checkpoint = published ? null : readBytes(root, `${relative}/${PRIVATE_CHECKPOINT}`, MAX_MANIFEST);
  const run = checkpoint ? JSON.parse(checkpoint.bytes.toString('utf8')) : manifest;
  check(isObject(run) && run.version === 1 && runFolder(run) === relative
    && run.settings?.scope === run.scope && isDeepStrictEqual(optionsFor(run.settings), run.settings)
    && Array.isArray(run.sources) && run.sources.length && run.sources.every((ref) => sourceRef(ref)
      && ref.path.startsWith('drafts/body/') && path.posix.dirname(ref.path) === 'drafts/body' && draftUnit(ref.path))
    && Array.isArray(run.context) && run.context.every(sourceRef)
    && Array.isArray(run.chunks) && run.chunks.length && Array.isArray(run.gaps)
    && isObject(run.readings) && isObject(run.chunksByRole) && Array.isArray(run.findings)
    && run.command === 'council' && Number.isFinite(Date.parse(run.created)),
  'Invalid Council manifest.');
  check(snapshotDigest(run) === run.revision, 'Council manifest snapshot is inconsistent.');
  const paths = run.sources.map((source) => source.path);
  check(run.chunks.every((chunk, i) => isObject(chunk) && chunk.id === i + 1
    && Array.isArray(chunk.sources) && chunk.sources.length
    && chunk.overlap === (i ? run.chunks[i - 1].sources.at(-1) : null))
    && isDeepStrictEqual(run.chunks.flatMap((chunk) => chunk.sources), paths),
  'Invalid Council chunk layout.');
  check(Object.keys(run.chunksByRole).length === ROLES.length
    && Object.keys(run.readings).every((role) => ROLES.includes(role)), 'Invalid Council roles.');
  for (const role of ROLES) {
    const records = run.chunksByRole[role];
    check(Array.isArray(records) && records.length <= run.chunks.length, 'Invalid Council chunk records.');
    for (const [index, record] of records.entries()) validateChunk(run.chunks[index], record, Boolean(checkpoint));
    if (Object.hasOwn(run.readings, role)) {
      validateReading(run, run.readings[role]);
      check(records.length === run.chunks.length, 'Invalid Council reading coverage.');
    }
  }
  if (run.debate !== null) validateDebate(run, run.debate);
  const reviewers = ROLES.filter((role) => Object.hasOwn(run.readings, role));
  const complete = reviewers.length === ROLES.length && (!run.settings.debate || run.debate !== null);
  check(isDeepStrictEqual(run.reviewers, reviewers) && run.status === (complete ? 'complete' : 'partial')
    && isDeepStrictEqual(run.findings, publicFindings(run).map(({ id, digest }) => ({ id, digest }))),
  'Council status or finding references are inconsistent.');
  return run;
}

function assertFresh(root, run) {
  const current = snapshot(root, run.settings);
  const settings = { ...current.settings, track: run.settings.track };
  check(snapshotDigest({ ...current, settings }) === run.revision, 'Council inputs changed. Start a review of the current snapshot.');
}

function needAuthorization(options) {
  check(options?.authorized === true, 'Council write requires an explicitly authorized review.');
}

function withLock(root, scope, action, { create = false } = {}) {
  scopeBounds(scope);
  const folder = local(root, `reviews/council/${scope}`, 'directory', create);
  check(folder, 'Council scope directory does not exist.');
  const lock = path.join(folder, '.lock');
  try {
    fs.mkdirSync(lock, { mode: 0o700 });
  } catch (error) {
    if (error.code === 'EEXIST') throw new Error('Council scope is locked. Retry when the current writer finishes.');
    throw error;
  }
  try {
    return action();
  } finally {
    fs.rmdirSync(lock);
  }
}

function atomicWrite(root, relative, contents) {
  const folder = local(root, path.posix.dirname(relative), 'directory');
  check(folder, 'Council run directory is missing.');
  const finalPath = path.join(folder, path.posix.basename(relative));
  local(root, relative, 'file');
  const temporary = path.join(folder, `.${randomUUID()}.tmp`);
  const handle = fs.openSync(temporary, 'wx', 0o600);
  try {
    try {
      fs.writeFileSync(handle, contents);
      fs.fsyncSync(handle);
    } finally {
      fs.closeSync(handle);
    }
    check(local(root, path.posix.dirname(relative), 'directory') === folder, 'Council output directory changed.');
    local(root, relative, 'file');
    fs.renameSync(temporary, finalPath);
  } finally {
    if (inspect(temporary)) fs.unlinkSync(temporary);
  }
}

function openRun(manuscriptDir, settings, authorization) {
  needAuthorization(authorization);
  const root = manuscriptRoot(manuscriptDir);
  const frozen = snapshot(root, settings);
  const scope = frozen.settings.scope;
  return withLock(root, scope, () => {
    assertFresh(root, frozen);
    const existing = names(root, `reviews/council/${scope}/${frozen.revision}`).filter((run) => RUN_ID.test(run));
    if (existing.length) {
      check(existing.length === 1, 'Multiple Council runs share this identity. Inspect the run records.');
      return readManifest(root, { scope, revision: frozen.revision, run: existing[0] });
    }
    const run = initialRun(frozen);
    const folder = runFolder(run);
    const relative = path.posix.dirname(folder);
    const parent = local(root, relative, 'directory', true);
    const temporary = `${relative}/.${run.run}.staging`;
    const staging = path.join(parent, path.posix.basename(temporary));
    fs.mkdirSync(staging, { mode: 0o700 });
    try {
      commit(root, run, temporary);
      check(local(root, relative, 'directory') === parent && local(root, temporary, 'directory') === staging,
        'Council staging directory changed.');
      fs.renameSync(staging, path.join(parent, run.run));
    } finally {
      if (local(root, temporary, 'directory') === staging) {
        for (const name of ['manifest.json', 'synthesis.md', PRIVATE_CHECKPOINT]) {
          const file = local(root, `${temporary}/${name}`, 'file');
          if (file) fs.unlinkSync(file);
        }
        fs.rmdirSync(staging);
      }
    }
    return run;
  }, { create: true });
}

function readRun(manuscriptDir, selector) {
  const root = manuscriptRoot(manuscriptDir);
  const run = readManifest(root, selector);
  activeTrack(root, run.settings.track);
  return run;
}

function requireRole(role) {
  check(ROLES.includes(role), 'Invalid Council reviewer role.');
}

function readerInput(manuscriptDir, selector, role) {
  requireRole(role);
  const root = manuscriptRoot(manuscriptDir);
  const run = readManifest(root, selector);
  assertFresh(root, run);
  const { revision, settings, sources, context, chunks, gaps } = run;
  const protectedPassages = protectionsFor(root, run);
  return { revision, settings, sources, context: context.filter(({ path: source }) => source !== DECISION_LOG),
    chunks, gaps, protectedPassages };
}

function protectionsFor(root, run) {
  const log = run.context.find(({ path: source }) => source === DECISION_LOG);
  if (!log) return [];
  const latest = new Map(readDecisions(root, { track: activeTrack(root, run.settings.track) })
    .map((decision) => [decision.findingId, decision]));
  check(sha(readBytes(root, DECISION_LOG)?.bytes ?? '') === log.digest, 'Council decision evidence changed.');
  const selected = new Set(run.sources.map(({ path: source }) => source));
  const protectedPassages = new Map();
  for (const decision of latest.values()) {
    const { source, anchor } = decision;
    if (decision.disposition !== 'protect' || !selected.has(source) || sha(anchor) !== decision.digest) continue;
    if (!uniqueAnchor(inputTextForRun(root, run, source), anchor)) continue;
    protectedPassages.set(JSON.stringify([source, anchor]), { source, anchor, intent: 'Preserve this deliberate choice.' });
  }
  return [...protectedPassages.values()];
}

function inputText(manuscriptDir, selector, source) {
  const root = manuscriptRoot(manuscriptDir);
  const run = readRun(root, selector);
  const ref = [...run.sources, ...run.context].find((item) => item.path === source && item.path !== DECISION_LOG);
  check(ref, 'Council input is outside the frozen scope.');
  const data = readBytes(root, ref.path);
  check(data && sha(data.bytes) === ref.digest, 'Council input changed. Read the current snapshot.');
  return data.bytes.toString('utf8');
}

function readerProgress(manuscriptDir, selector, role) {
  requireRole(role);
  const run = readRun(manuscriptDir, selector);
  const chunks = run.chunksByRole[role];
  return {
    completed: chunks.map(({ chunk }) => chunk),
    notes: chunks.flatMap(({ notes }) => notes === undefined ? [] : [notes]),
    readingComplete: run.reviewers.includes(role),
  };
}

function validateChunk(chunk, record, requireNotes = true) {
  check(chunk && isObject(record) && record.chunk === chunk.id && isDeepStrictEqual(record.read, chunk.sources),
    'Council chunk record must cover the next chunk in full and in order.');
  if (requireNotes || record.notes !== undefined) text(record.notes, 'chunk notes');
}

function validateReading(run, reading) {
  check(isObject(reading) && Array.isArray(reading.findings) && reading.findings.length <= 100,
    'Invalid Council reading.');
  text(reading.summary, 'reading summary');
  text(reading.crossBook, 'reading cross-book pass');
  if (reading.score !== undefined && reading.score !== null) {
    check(Number.isFinite(reading.score) && reading.score >= 0 && reading.score <= 10, 'Invalid Council reading score.');
  }
  for (const finding of reading.findings) {
    check(isObject(finding) && run.sources.some(({ path: source }) => source === finding.source)
      && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(finding.issue) && typeof finding.issue === 'string' && finding.issue.length <= 80
      && ['contradiction', 'judgment', 'question'].includes(finding.kind)
      && ['support', 'challenge'].includes(finding.stance ?? 'support')
      && SEVERITIES.includes(finding.severity)
      && ['known', 'likely', 'disputed', 'speculative', 'unknown'].includes(finding.confidence)
      && Array.isArray(finding.options) && finding.options.length <= 4, 'Invalid Council reading finding.');
    text(finding.anchor, 'finding anchor', 600);
    text(finding.observation, 'finding observation');
    text(finding.consequence, 'finding consequence');
    text(finding.preserve, 'finding preservation');
    for (const option of finding.options) text(option, 'finding option');
  }
}

function validateDebate(run, responses) {
  check(run.settings.debate && ROLES.every((role) => Object.hasOwn(run.readings, role))
    && isObject(responses) && Object.keys(responses).length === ROLES.length, 'Invalid Council debate.');
  for (const role of ROLES) text(responses[role], 'debate response');
}

function uniqueAnchor(body, anchor) {
  const first = body.indexOf(anchor);
  return first >= 0 && body.indexOf(anchor, first + 1) < 0;
}

function findingGroups(run) {
  const groups = new Map();
  for (const role of ROLES) {
    for (const finding of run.readings[role]?.findings ?? []) {
      const { source, anchor, issue } = finding;
      const digest = sha(anchor);
      const id = `council-${sha(JSON.stringify([source, digest, issue])).slice(0, 24)}`;
      if (!groups.has(id)) groups.set(id, { id, digest, source, anchor, issue, perspectives: [] });
      groups.get(id).perspectives.push({ role, ...finding });
    }
  }
  return [...groups.values()];
}

function publicFindings(run) {
  return run.reviewers.length === ROLES.length ? findingGroups(run) : [];
}

function readingReport(run, role) {
  const reading = run.readings[role];
  const lines = [
    `# Council ${role} reading`, '', `Snapshot ${run.revision}`,
    '', reading.summary, '', '## Coverage', '',
    ...run.chunksByRole[role].flatMap(({ chunk, read }) => [
      `### Chunk ${chunk}`, '', ...read.map((source) => `- ${source}`), '',
    ]),
    '## Cross-book pass', '', reading.crossBook, '', '## Findings', '',
  ];
  if (reading.score !== undefined && reading.score !== null) lines.push(`Score ${reading.score}/10`, '');
  for (const finding of reading.findings) {
    lines.push(`### ${finding.issue}`, '', `Source ${finding.source}`, '', `Anchor ${JSON.stringify(finding.anchor)}`,
      '', `Assessment ${finding.kind}, ${finding.severity}, ${finding.confidence}, ${finding.stance ?? 'support'}`,
      '', finding.observation, '', finding.consequence, '', `Preserve ${finding.preserve}`, '',
      ...finding.options.map((option) => `- ${option}`), '');
  }
  return lines.join('\n');
}

function synthesisReport(run, groups) {
  const lines = ['# Editorial Council', '', `Scope ${run.scope}. Status ${run.status}.`, '',
    '## Coverage', ''];
  for (const role of ROLES) {
    const covered = run.chunksByRole[role].flatMap(({ read }) => read);
    const coveredSet = new Set(covered);
    const missing = run.sources.filter(({ path: source }) => !coveredSet.has(source)).map(({ path: source }) => source);
    lines.push(`- ${role} read ${covered.length} of ${run.sources.length} draft files. Cross-book pass ${run.reviewers.includes(role) ? 'submitted' : 'pending'}.`);
    if (missing.length) lines.push(`  Missing ${missing.join(', ')}.`);
  }
  if (run.gaps.length) lines.push('', `Undrafted units ${run.gaps.join(', ')}.`);
  if (run.settings.model === 'unknown') lines.push('', 'Reviewer model identity could not be confirmed.');
  lines.push('', '## Evidence and editorial judgments', '');
  for (const group of groups) {
    const support = new Set(group.perspectives.filter(({ stance }) => stance !== 'challenge').map(({ role }) => role));
    const challenge = group.perspectives.some(({ stance }) => stance === 'challenge');
    const alignment = challenge ? 'Disagreement or qualification' : support.size >= 2 ? 'Agreement' : 'Minority observation';
    lines.push(`### ${group.id} (${group.issue})`, '', alignment, '', `Source ${group.source}`, '',
      `Anchor ${JSON.stringify(group.anchor)}`, '');
    for (const reading of group.perspectives) {
      lines.push(`- ${reading.role} (${reading.stance ?? 'support'}, ${reading.kind}, ${reading.severity}, ${reading.confidence}). ${reading.observation} ${reading.consequence}`,
        `  Preserve ${reading.preserve}`);
    }
    lines.push('');
  }
  const recommended = groups.flatMap(({ id, perspectives }) => {
    const candidate = perspectives.filter(({ stance }) => stance !== 'challenge').filter(({ options }) => options.length)
      .sort((a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity))[0];
    return candidate ? [{ id, ...candidate }] : [];
  }).sort((a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity)).slice(0, 3);
  if (recommended.length) {
    lines.push('## Actions to consider', '', ...recommended.map(({ id, options }) => `- ${id}. ${options[0]}`), '');
  }
  if (run.debate) lines.push('## Debate', '', ...ROLES.map((role) => `- ${role}. ${run.debate[role]}`), '');
  if (run.settings.final) {
    lines.push('## Readiness handoff', '', 'Review the remaining choices with the writer. Use /scr:prepublish-review and the applicable compliance and packaging checks.', '');
  }
  return lines.join('\n');
}

function manifestJson(run) {
  const json = JSON.stringify(run, null, 2) + '\n';
  check(Buffer.byteLength(json) <= MAX_MANIFEST, 'Council manifest exceeds its storage budget.');
  return json;
}

function commit(root, run, folder = runFolder(run), firstReadings = []) {
  run.reviewers = ROLES.filter((role) => Object.hasOwn(run.readings, role));
  const panelRead = run.reviewers.length === ROLES.length;
  run.status = panelRead && (!run.settings.debate || run.debate) ? 'complete' : 'partial';
  const groups = publicFindings(run);
  run.findings = groups.map(({ id, digest }) => ({ id, digest }));
  const checkpoint = `${folder}/${PRIVATE_CHECKPOINT}`;
  const publicRun = {
    ...run,
    readings: panelRead ? run.readings : {},
    chunksByRole: Object.fromEntries(ROLES.map((role) =>
      [role, run.chunksByRole[role].map(({ chunk, read }) => ({ chunk, read }))])),
  };
  assertFresh(root, run);
  if (panelRead) {
    for (const role of run.reviewers) {
      const report = `${folder}/${role}.md`;
      const content = readingReport(run, role);
      if (firstReadings.length === ROLES.length) {
        const previous = readBytes(root, report);
        check(previous && previous.bytes.equals(Buffer.from(content)), 'Council first reading has changed on disk.');
      } else {
        atomicWrite(root, report, content);
      }
    }
  } else {
    atomicWrite(root, checkpoint, manifestJson(run));
  }
  atomicWrite(root, `${folder}/synthesis.md`, synthesisReport(run, groups));
  assertFresh(root, run);
  atomicWrite(root, `${folder}/manifest.json`, manifestJson(publicRun));
  const privateFile = panelRead && local(root, checkpoint, 'file');
  if (privateFile) fs.unlinkSync(privateFile);
}

function update(manuscriptDir, selector, authorization, action) {
  needAuthorization(authorization);
  const root = manuscriptRoot(manuscriptDir);
  runFolder(selector);
  return withLock(root, selector.scope, () => {
    const run = readManifest(root, selector);
    assertFresh(root, run);
    const firstReadings = run.reviewers;
    action(root, run);
    commit(root, run, runFolder(run), firstReadings);
    return run;
  });
}

function saveChunk(manuscriptDir, selector, role, record, authorization) {
  requireRole(role);
  return update(manuscriptDir, selector, authorization, (_root, run) => {
    const records = run.chunksByRole[role];
    check(!records.some(({ chunk }) => chunk === record?.chunk), 'Council chunk is already recorded.');
    validateChunk(run.chunks[records.length], record);
    const { chunk, read, notes } = record;
    records.push({ chunk, read, notes });
  });
}

function saveReading(manuscriptDir, selector, role, reading, authorization) {
  requireRole(role);
  return update(manuscriptDir, selector, authorization, (root, run) => {
    check(!Object.hasOwn(run.readings, role), 'Council reading is already recorded.');
    validateReading(run, reading);
    check(run.chunksByRole[role].length === run.chunks.length, 'Council reading requires complete chunk coverage.');
    const anchors = new Set();
    const bodies = new Map();
    const findings = [];
    for (const finding of reading.findings) {
      if (!bodies.has(finding.source)) bodies.set(finding.source, inputTextForRun(root, run, finding.source));
      check(uniqueAnchor(bodies.get(finding.source), finding.anchor), 'Council finding anchor must occur exactly once.');
      const key = JSON.stringify([finding.source, finding.anchor, finding.issue]);
      check(!anchors.has(key), 'Duplicate finding in Council reading.');
      anchors.add(key);
      const { source, anchor, issue, observation, kind, stance, consequence, severity, confidence, options, preserve } = finding;
      findings.push({ source, anchor, issue, observation, kind, stance, consequence, severity, confidence, options, preserve });
    }
    const { summary, crossBook, score } = reading;
    run.readings[role] = { summary, crossBook, score, findings };
  });
}

function inputTextForRun(root, run, source) {
  const expected = run.sources.find((ref) => ref.path === source);
  const data = readBytes(root, source);
  check(data && expected && sha(data.bytes) === expected.digest, 'Council evidence changed.');
  return data.bytes.toString('utf8');
}

function saveDebate(manuscriptDir, selector, responses, authorization) {
  return update(manuscriptDir, selector, authorization, (_root, run) => {
    check(run.debate === null, 'Council debate is already recorded.');
    validateDebate(run, responses);
    run.debate = responses;
  });
}

function listFindings(manuscriptDir, selector) {
  return publicFindings(readRun(manuscriptDir, selector));
}

function listRuns(manuscriptDir, { scope, track: requestedTrack } = {}) {
  const root = manuscriptRoot(manuscriptDir);
  const track = activeTrack(root, requestedTrack);
  const scopes = scope === undefined ? names(root, 'reviews/council').filter((name) =>
    /^(?:book|[1-9]\d{0,4}(?:-[1-9]\d{0,4})?)$/.test(name)) : [scope];
  const runs = [];
  let visited = 0;
  for (const name of scopes) {
    scopeBounds(name);
    for (const revision of names(root, `reviews/council/${name}`).filter((value) => HEX.test(value))) {
      for (const id of names(root, `reviews/council/${name}/${revision}`).filter((value) => RUN_ID.test(value))) {
        check(visited++ < MAX_ENTRIES, 'Council history exceeds the run budget. Select a narrower scope.');
        const run = readManifest(root, { scope: name, revision, run: id });
        if (trackLabel(run.settings.track) === track) {
          const { version, scope, revision: hash, run: runId, status, created, settings, reviewers, sources, findings } = run;
          runs.push({ version, scope, revision: hash, run: runId, status, created, settings, reviewers, sources, findings });
        }
      }
    }
  }
  return runs.sort((a, b) => b.created.localeCompare(a.created) || ordered(b.run, a.run));
}

function lookupFinding(manuscriptDir, id, options) {
  check(typeof id === 'string' && /^council-[a-f0-9]{24}$/.test(id), 'Invalid Council finding ID.');
  const root = manuscriptRoot(manuscriptDir);
  for (const run of listRuns(root, options)) {
    if (!run.findings.some((finding) => finding.id === id)) continue;
    const { digest, source, anchor } = listFindings(root, run).find((finding) => finding.id === id);
    const current = readBytes(root, source)?.bytes.toString('utf8');
    check(current && uniqueAnchor(current, anchor), 'Council finding anchor has changed or is ambiguous.');
    return { findingId: id, digest, source, anchor, unit: draftUnit(source) };
  }
  throw new Error('Council finding is unavailable on this track.');
}

function compareRuns(manuscriptDir, before, after) {
  const root = manuscriptRoot(manuscriptDir);
  const first = readRun(root, before);
  const second = readRun(root, after);
  check(first.revision !== second.revision && first.scope === second.scope
    && trackLabel(first.settings.track) === trackLabel(second.settings.track)
    && ['focus', 'final'].every((key) => first.settings[key] === second.settings[key])
    && first.status === 'complete' && second.status === 'complete', 'Council comparison requires two compatible complete readings.');
  const old = new Map(findingGroups(first).map((group) => [group.id, group]));
  const latest = findingGroups(second);
  const lastSources = new Map(second.sources.map((ref) => [ref.path, ref.digest]));
  const oldSources = new Map(first.sources.map((ref) => [ref.path, ref.digest]));
  const result = { recurring: [], possiblyResolved: [], new: [], unverified: [] };
  for (const group of latest) {
    result[old.has(group.id) ? 'recurring' : 'new'].push(group);
    old.delete(group.id);
  }
  for (const group of old.values()) {
    const unchanged = lastSources.get(group.source) === oldSources.get(group.source);
    result[unchanged ? 'unverified' : 'possiblyResolved'].push(group);
  }
  return result;
}

function perspectiveInput(manuscriptDir, scope = 'book', { next } = {}) {
  const root = manuscriptRoot(manuscriptDir);
  const sources = draftFiles(root, scope).map(({ path: source, digest }) => ({ path: source, digest }));
  if (next === undefined) return { sources };
  const source = typeof next === 'string' ? next : next?.path;
  const ref = sources.find((item) => item.path === source);
  check(ref, 'Reader requested a draft outside the selected scope.');
  check(typeof next === 'string' || isDeepStrictEqual(ref, next), 'Reader draft changed during the read.');
  return { source, text: inputTextForRun(root, { sources }, source) };
}

function developmentalEvidence(manuscriptDir, scope, chain) {
  check(Array.isArray(chain) && chain.length >= 2 && chain.length <= 40, 'Developmental review requires two or more evidence points.');
  const root = manuscriptRoot(manuscriptDir);
  const files = draftFiles(root, scope);
  const positions = new Map(files.map((file, index) => [file.path, index]));
  const sources = files.map(({ path: source, digest }) => ({ path: source, digest }));
  let earlier = -1;
  const evidence = chain.map(({ source, anchor }) => {
    const position = positions.get(source);
    check(position !== undefined && position >= earlier, 'Developmental evidence must follow the selected draft sequence.');
    earlier = position;
    text(anchor, 'developmental anchor', 600);
    check(uniqueAnchor(inputTextForRun(root, { sources }, source), anchor),
      'Developmental evidence anchor must occur exactly once.');
    return { source, anchor, digest: sha(anchor), unit: draftUnit(source) };
  });
  check(new Set(evidence.map(({ unit }) => unit)).size >= 2, 'Developmental evidence requires distinct units.');
  return evidence;
}

module.exports = {
  openRun, readRun, readerInput, readerProgress, inputText, saveChunk, saveReading, saveDebate,
  listRuns, listFindings, lookupFinding, compareRuns, perspectiveInput, developmentalEvidence,
};

if (require.main === module) {
  try {
    const [operation, dir, selection, argument] = process.argv.slice(2);
    const parsed = () => JSON.parse(selection || '{}');
    const payload = () => JSON.parse(fs.readFileSync(0, 'utf8'));
    const write = (action) => {
      const input = payload();
      needAuthorization(input?.options);
      return action(input);
    };
    const operations = {
      open: () => write(({ options }) => openRun(dir, parsed(), options)),
      list: () => listRuns(dir, parsed()).map(({ scope, revision, run, status, created, settings }) =>
        ({ scope, revision, run, status, created, settings })),
      read: () => readRun(dir, parsed()),
      inputs: () => readerInput(dir, parsed(), argument),
      progress: () => readerProgress(dir, parsed(), argument),
      text: () => inputText(dir, parsed(), argument),
      'save-chunk': () => write(({ data, options }) => saveChunk(dir, parsed(), argument, data, options)),
      'save-reading': () => write(({ data, options }) => saveReading(dir, parsed(), argument, data, options)),
      'save-debate': () => write(({ data, options }) => saveDebate(dir, parsed(), data, options)),
      finding: () => lookupFinding(dir, argument, parsed()),
      compare: () => compareRuns(dir, parsed(), JSON.parse(argument)),
      perspective: () => perspectiveInput(dir, selection || 'book', { next: argument ? JSON.parse(argument) : undefined }),
      development: () => developmentalEvidence(dir, selection || 'book', payload()),
    };
    check(Object.hasOwn(operations, operation), 'Unknown Council operation.');
    process.stdout.write(JSON.stringify(operations[operation]()) + '\n');
  } catch (error) {
    process.stderr.write(error.message + '\n');
    process.exitCode = 1;
  }
}
