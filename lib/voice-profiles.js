'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
const { rootFor, readSource, resolveDraftScope } = require('./editorial-memory');

const GUIDE = 'STYLE-GUIDE.md';
const CALIBRATION = 'VOICE-CALIBRATION.json';
const VERSIONS = 'voice/versions';
const PROFILES = 'voice/profiles';
const PROFILE_KINDS = 'personal|professional|academic|fiction|narrator|character';
const SLUG = '[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?';
const PROFILE_ID = new RegExp(`^(?:${PROFILE_KINDS})/${SLUG}$`);
const TARGET_ID = new RegExp(`^[a-z]{2,8}(?:-[a-z0-9]{1,8}){0,4}/${SLUG}$`);
const VERSION_ID = /^[a-f0-9]{64}$/;

const DEFAULT_THRESHOLD = 0.3;
const REVIEW_BUDGET = 16 * 1024 * 1024;

function assessVoice(score, threshold = DEFAULT_THRESHOLD) {
  if (!Number.isFinite(threshold) || threshold < 0 || threshold > 1) {
    threshold = DEFAULT_THRESHOLD;
  }
  if (!Number.isFinite(score) || score < 0 || score > 100) {
    return {
      score: null, band: 'unverified', pause: true, reasons: ['comparison-unavailable'],
      drift: null, threshold,
    };
  }
  const drift = (100 - score) / 100;
  const reasons = [];
  if (score < 75) reasons.push('score-below-75');
  if (drift > threshold) reasons.push('drift-above-threshold');
  const band = score < 75 ? 'attention' : score < 90 ? 'warn' : 'pass';
  return { score, band, pause: reasons.length > 0, reasons, drift, threshold };
}

function inspectGuide(text, voice = {}) {
  if (text == null) {
    return { state: 'missing', calibrated: false, suggest: '/scr:profile-writer' };
  }
  const placeholders = [
    /\{\{[A-Z0-9_ -]+\}\}/i,
    /\[(?:fill in|delete if not applicable)/i,
    /\bTBD\b/i,
    /\bTODO\b/i,
    /\bplaceholder\b/i,
    /your writing voice/i,
  ];
  const substantiveLines = text.split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#') && !line.startsWith('---')).length;
  if (substantiveLines < 8 || placeholders.some((pattern) => pattern.test(text))) {
    return { state: 'template', calibrated: false, suggest: '/scr:profile-writer' };
  }
  if (voice?.calibrated === true) {
    return { state: 'calibrated', calibrated: true, suggest: null };
  }
  return { state: 'profiled-unverified', calibrated: false, suggest: '/scr:voice-test' };
}

function digest(text) {
  return createHash('sha256').update(text).digest('hex');
}

function statOptional(file) {
  try {
    return fs.lstatSync(file);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return null;
  }
}

// Every relative part comes from constants or the validated identifiers below.
function scopedPath(manuscript, relative = '', directory = false) {
  let current = manuscript;
  const parts = relative.length ? relative.split('/') : [];
  for (let i = 0; i <= parts.length; i += 1) {
    const stat = statOptional(current);
    if (stat?.isSymbolicLink()) throw new Error(`Linked path refused: ${current}`);
    if (stat) {
      const expectDir = directory || i < parts.length || i === 0;
      if (expectDir ? !stat.isDirectory() : !stat.isFile()) {
        throw new Error(`Unexpected file type: ${current}`);
      }
    }
    if (i < parts.length) current = path.join(current, parts[i]);
  }
  return current;
}

function readOptional(manuscript, relative) {
  const file = scopedPath(manuscript, relative);
  try {
    const bytes = fs.readFileSync(file);
    const text = bytes.toString('utf8');
    if (!bytes.equals(Buffer.from(text))) throw new Error(`Expected UTF-8: ${relative}`);
    return text;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return null;
  }
}

// Preserve meaningful indentation and internal breaks, including intentional fragments.
function guideIdentity(text) {
  return digest(text.replace(/\r\n?/g, '\n').replace(/[ \t]+$/gm, '').replace(/\n+$/, ''));
}

function portableApproval(manuscript) {
  const raw = readOptional(manuscript, CALIBRATION);
  if (raw === null) return null;
  const record = JSON.parse(raw);
  if (record?.schema !== 1 || record.command !== 'voice-test' ||
      !VERSION_ID.test(record.guide) || (record.approvedAt !== null &&
        (typeof record.approvedAt !== 'string' || !Number.isFinite(Date.parse(record.approvedAt))))) {
    throw new Error('Invalid VOICE-CALIBRATION.json. Preserve the file and check the approval history.');
  }
  return { raw, record };
}

function privateApproval(manuscript, text) {
  const version = digest(text);
  const calibration = readOptional(manuscript, `${VERSIONS}/${version}.approved`);
  if (!calibration) return null;
  const record = JSON.parse(calibration);
  if (record.schema !== 1 || record.guide !== version || !Number.isFinite(Date.parse(record.approvedAt)) ||
      readOptional(manuscript, `${VERSIONS}/${version}.md`) !== text) {
    throw new Error(`Invalid voice calibration record: ${version}`);
  }
  return record.approvedAt;
}

function inspectProjectGuide(manuscript, voice) {
  const text = readOptional(manuscript, GUIDE);
  if (text === null) return inspectGuide(null);
  const shared = portableApproval(manuscript)?.record;
  if (!shared && !statOptional(scopedPath(manuscript, VERSIONS, true))) return inspectGuide(text, voice);
  const approved = privateApproval(manuscript, text) || (shared?.guide === guideIdentity(text) && shared.approvedAt);
  return inspectGuide(text, { calibrated: Boolean(approved) });
}

function requireId(id, pattern, label) {
  if (typeof id !== 'string' || !pattern.test(id)) throw new Error(`Invalid ${label} identifier.`);
  return id;
}

function profilePath(id) {
  return `${PROFILES}/${requireId(id, PROFILE_ID, 'profile')}.md`;
}

function targetPath(id) {
  return `${PROFILES}/translation/${requireId(id, TARGET_ID, 'target profile')}.md`;
}

function resolveTargetProfile(manuscript, id) {
  const text = readOptional(manuscript, targetPath(id));
  return text === null ? null : { name: id, text };
}

function listDirectory(manuscript, relative) {
  const folder = scopedPath(manuscript, relative, true);
  return statOptional(folder) ? fs.readdirSync(folder, { withFileTypes: true }) : [];
}

function listProfiles(manuscript) {
  return PROFILE_KINDS.split('|').flatMap((kind) =>
    listDirectory(manuscript, `${PROFILES}/${kind}`)
      .filter((entry) => entry.isFile() && entry.name.endsWith('.md'))
      .map((entry) => `${kind}/${entry.name.slice(0, -3)}`)
      .filter((id) => PROFILE_ID.test(id))
  ).sort();
}

function listVersions(manuscript) {
  return listDirectory(manuscript, VERSIONS)
    .filter((entry) => entry.isFile() && entry.name.endsWith('.md'))
    .map((entry) => entry.name.slice(0, -3))
    .filter((id) => VERSION_ID.test(id))
    .sort().map((id) => ({
      id, calibrated: readOptional(manuscript, `${VERSIONS}/${id}.approved`) !== null,
    }));
}

function requireText(text, allowEmpty = false) {
  if (typeof text !== 'string' || (!allowEmpty && !text.trim()) ||
      Buffer.byteLength(text) > 2 * 1024 * 1024 || Buffer.from(text).toString('utf8') !== text) {
    throw new Error('Supply valid UTF-8 text within 2 MiB.');
  }
  return text;
}

function readRequired(manuscript, relative) {
  const text = readOptional(manuscript, relative);
  if (text === null) throw new Error(`Missing ${relative}.`);
  return text;
}

function locate(text, anchor) {
  requireText(anchor);
  const start = text.indexOf(anchor);
  if (start < 0 || text.indexOf(anchor, start + 1) >= 0) {
    throw new Error('Selection anchor must appear exactly once.');
  }
  return { start, end: start + anchor.length };
}

function spliceSelection(before, payload) {
  const { edits, protected: protectedSpans = [] } = payload;
  if (!Array.isArray(edits) || edits.length < 1 || edits.length > 32 ||
      !Array.isArray(protectedSpans) || protectedSpans.length > 32) {
    throw new Error('Supply 1 to 32 edits and at most 32 protected anchors.');
  }
  const protectedRanges = protectedSpans.map((anchor) => locate(before, anchor));
  const replacements = edits.map(({ anchor, replacement }) => ({
    ...locate(before, anchor), replacement: requireText(replacement, true),
  })).sort((a, b) => a.start - b.start);
  let result = '';
  let cursor = 0;
  for (const { start, end, replacement } of replacements) {
    if (start < cursor || protectedRanges.some((range) => start < range.end && end > range.start)) {
      throw new Error('Selection overlaps another edit or a protected span.');
    }
    result += before.slice(cursor, start) + replacement;
    cursor = end;
  }
  return requireText(result + before.slice(cursor), true);
}

function preview(manuscript, action, id, payload) {
  let relative = GUIDE;
  if (action === 'profile') relative = profilePath(id);
  if (action === 'target') relative = targetPath(id);
  if (action === 'selection') {
    relative = `drafts/body/${requireId(id, /^[0-9]+-[a-zA-Z0-9_-]+-DRAFT\.md$/, 'draft')}`;
  }

  const before = readOptional(manuscript, relative);
  let after;
  switch (action) {
    case 'profile':
    case 'target':
    case 'guide':
      after = requireText(payload.text);
      break;
    case 'activate':
      after = readRequired(manuscript, profilePath(id));
      break;
    case 'restore':
      requireId(id, VERSION_ID, 'guide version');
      after = readRequired(manuscript, `${VERSIONS}/${id}.md`);
      if (digest(after) !== id) throw new Error('Guide snapshot does not match its version.');
      break;
    case 'calibrate':
      if (inspectGuide(before).suggest === '/scr:profile-writer') {
        throw new Error('Calibration requires a substantive guide.');
      }
      after = before;
      break;
    case 'selection':
      if (before === null) throw new Error('Selected draft is missing.');
      after = spliceSelection(before, payload);
      if (Object.hasOwn(payload, 'limits')) {
        const limits = payload.limits;
        if (!limits || typeof limits !== 'object' || Array.isArray(limits) || Object.hasOwn(limits, 'text')) {
          throw new Error('Supply selection limits as an object with bounds and optional locale.');
        }
        const length = checkLength({ ...limits, text: after });
        if (!length.ok) throw new Error(`Proposed draft has ${length.count} words (${length.reason}).`);
      }
      break;
    default:
      throw new Error('Unknown voice operation.');
  }
  // Bind consent to the project, exact operation, current file and proposed bytes.
  const current = relative === GUIDE ? portableApproval(manuscript)?.raw : undefined;
  const approval = digest(JSON.stringify([manuscript, action, id, relative, before, after, payload, current]));
  return { relative, before, after, approval, version: digest(after) };
}

function writeAtomic(manuscript, relative, text, expected) {
  const file = scopedPath(manuscript, relative);
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const mode = statOptional(file)?.mode ?? 0o600;
  const temp = `${file}.${randomUUID()}.tmp`;
  const fd = fs.openSync(temp, 'wx', mode);
  try {
    try {
      fs.writeFileSync(fd, text);
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    if (readOptional(manuscript, relative) !== expected) {
      throw new Error(`Writer changed ${relative} during apply. Preview again.`);
    }
    fs.renameSync(temp, scopedPath(manuscript, relative));
  } finally {
    if (statOptional(temp)) fs.unlinkSync(temp);
  }
}

function snapshot(manuscript, text) {
  if (text === null) return;
  const relative = `${VERSIONS}/${digest(text)}.md`;
  const existing = readOptional(manuscript, relative);
  if (existing === null) writeAtomic(manuscript, relative, text, null);
  else if (existing !== text) throw new Error('Guide snapshot has changed.');
}

function apply(manuscript, action, id, payload, approval) {
  if (!statOptional(scopedPath(manuscript, '', true))) throw new Error('Project manuscript is missing.');
  const lock = path.join(manuscript, '.voice-write.lock');
  try {
    fs.mkdirSync(lock, { mode: 0o700 });
  } catch (error) {
    if (error.code === 'EEXIST') throw new Error('Voice write lock is already held.');
    throw error;
  }
  try {
    const change = preview(manuscript, action, id, payload);
    if (change.approval !== approval) throw new Error('Approval is stale or does not describe this change.');
    if (change.relative === GUIDE) {
      snapshot(manuscript, change.before);
      snapshot(manuscript, change.after);
    }
    if (action === 'calibrate') {
      const marker = `${VERSIONS}/${change.version}.approved`;
      const existing = readOptional(manuscript, marker);
      if (existing === null) {
        const record = {
          schema: 1, command: 'voice-test', guide: change.version, approvedAt: new Date().toISOString(),
        };
        writeAtomic(manuscript, marker, JSON.stringify(record) + '\n', null);
      }
    }
    if (change.relative === GUIDE) {
      const shared = portableApproval(manuscript);
      const guide = guideIdentity(change.after);
      const approvedAt = privateApproval(manuscript, change.after)
        || (shared?.record.guide === guide ? shared.record.approvedAt : null);
      const record = JSON.stringify({ schema: 1, command: 'voice-test', guide, approvedAt }) + '\n';
      // Write the digest first. An interruption cannot approve different prose via a legacy flag.
      if (shared?.raw !== record) writeAtomic(manuscript, CALIBRATION, record, shared?.raw ?? null);
    }
    if (change.before !== change.after) writeAtomic(manuscript, change.relative, change.after, change.before);
    return { relative: change.relative, version: change.version };
  } finally {
    fs.rmdirSync(lock);
  }
}

function readPayload() {
  const payload = JSON.parse(fs.readFileSync(0, 'utf8'));
  if (payload === null || Array.isArray(payload) || typeof payload !== 'object') {
    throw new Error('Supply a JSON object on stdin.');
  }
  return payload;
}

function compareTerms({ entries }) {
  if (!Array.isArray(entries) || entries.length > 10000) {
    throw new Error('Supply up to 10000 approved term entries.');
  }
  const bySource = new Map();
  for (const { source, target, location } of entries) {
    requireText(source);
    requireText(target);
    requireText(location);
    const key = source.normalize('NFC');
    if (!bySource.has(key)) bySource.set(key, new Map());
    const targets = bySource.get(key);
    if (!targets.has(target)) targets.set(target, new Set());
    targets.get(target).add(location);
  }
  const terms = [];
  const conflicts = [];
  for (const [source, targets] of bySource) {
    const options = [...targets].map(([target, locations]) => ({ target, locations: [...locations] }));
    if (options.length === 1) terms.push({ source, ...options[0] });
    else conflicts.push({ source, options });
  }
  return { terms, conflicts };
}

function proseLines(text) {
  return text.split(/\r?\n/).map(line => line.trim())
    .filter(line => line && !/^#{1,6}(?:\s|$)|^([-*_])(?:\s*\1){2,}$/.test(line));
}

function reviewScope(manuscript, scope) {
  const unit = typeof scope === 'string' && /^\d+$/.test(scope) ? Number(scope) : null;
  if (scope !== 'all' && (!Number.isSafeInteger(unit) || unit < 1)) throw new Error('Expected a unit number or all.');
  const root = rootFor(manuscript);
  let budget = REVIEW_BUDGET;
  const inputs = [];
  function read(file) {
    const source = readSource(root, file, { maxBytes: Math.min(2 * 1024 * 1024, budget) });
    if (!source || digest(source.text) !== source.digest) throw new Error(`Cannot read ${file} as UTF-8.`);
    budget -= Buffer.byteLength(source.text);
    inputs.push([file, source.digest]);
    return { file, text: source.text };
  }

  const guide = read(GUIDE);
  if (inspectGuide(guide.text).state === 'template') throw new Error('A substantive style guide is required.');
  const inventory = resolveDraftScope(root, scope === 'all' ? 'all' : unit);
  if (inventory.descriptive.length) {
    throw new Error(`Cannot place descriptive drafts in manuscript order: ${inventory.descriptive.join(', ')}.`);
  }
  const drafts = inventory.units.flatMap(({ plans, drafts: files }) => {
    for (const file of plans) read(file);
    return files.map(file => {
      const draft = read(file);
      if (!proseLines(draft.text).length) throw new Error(`No prose in ${file}.`);
      return draft;
    });
  });
  if (!drafts.length) throw new Error('No drafted prose in the requested scope.');
  const legacyPlanMatches = inventory.units.flatMap(unit => unit.legacyPlanMatch ?? []);
  const legacyShadowDrafts = inventory.units.flatMap(unit => unit.legacyShadowDrafts ?? []);
  return { digest: digest(JSON.stringify([root, scope, inputs, legacyShadowDrafts])), guide, drafts, legacyPlanMatches, legacyShadowDrafts };
}

function hasExactFields(value, fields) {
  return value != null && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === fields.length && fields.every(field => Object.hasOwn(value, field));
}

function edgeQuote(quote, line, fromStart) {
  if (typeof quote !== 'string' || quote !== quote.trim()) return false;
  const length = Array.from(quote).length;
  if (length > 160 || length < Math.min(12, Array.from(line).length)) return false;
  return fromStart ? line.startsWith(quote) : line.endsWith(quote);
}

function reviewResult(scope, revision, result, threshold) {
  if (!/^[a-f0-9]{64}\.[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(revision)) {
    throw new Error('Invalid voice review revision token.');
  }
  if (!revision.startsWith(scope.digest + '.')) throw new Error('Review scope changed. Start a fresh voice comparison.');
  if (!hasExactFields(result, ['revision', 'score', 'scenes'])) throw new Error('Invalid voice review result fields.');
  if (result.revision !== revision) throw new Error('Voice review result does not match the supplied revision.');
  if (!Number.isFinite(result.score) || result.score < 0 || result.score > 100) {
    throw new Error('Voice review score must be a number from 0 to 100.');
  }
  if (!Array.isArray(result.scenes) || result.scenes.length !== scope.drafts.length) {
    throw new Error('Voice review needs one evidence row per draft.');
  }
  for (const [index, { file, text }] of scope.drafts.entries()) {
    const evidence = result.scenes[index];
    const lines = proseLines(text);
    if (!hasExactFields(evidence, ['file', 'opening', 'closing', 'observation']) || evidence.file !== file ||
        !edgeQuote(evidence.opening, lines[0], true) || !edgeQuote(evidence.closing, lines.at(-1), false) ||
        typeof evidence.observation !== 'string' || !evidence.observation.trim()) {
      throw new Error(`Invalid review evidence for ${file}. Check the draft order, exact quotes and observation.`);
    }
  }
  return {
    ...result, ...assessVoice(result.score, threshold),
    legacyPlanMatches: scope.legacyPlanMatches, legacyShadowDrafts: scope.legacyShadowDrafts,
  };
}

function checkLength(payload) {
  const { text, min, max, locale = 'en' } = payload;
  requireText(text);
  if (Object.keys(payload).some(key => !['text', 'min', 'max', 'locale'].includes(key)) ||
      (min === undefined && max === undefined) ||
      [min, max].some(n => n !== undefined && (!Number.isSafeInteger(n) || n < 0)) ||
      min > max) {
    throw new Error('Supply a nonnegative integer min, max or both, with min no greater than max.');
  }
  if (typeof locale !== 'string' || !Intl.Segmenter.supportedLocalesOf(locale).length) {
    throw new Error('Supply a supported language tag.');
  }
  const segmenter = new Intl.Segmenter(locale, { granularity: 'word' });
  let count = 0;
  for (const segment of segmenter.segment(text)) {
    if (segment.isWordLike) count++;
  }
  const reason = count < min ? 'below-minimum' : count > max ? 'above-maximum' : 'within-range';
  return { digest: digest(text), count, ok: reason === 'within-range', reason };
}

function run(argv) {
  const [mode, name, ...rest] = argv;
  const manuscript = path.join(fs.realpathSync(process.cwd()), '.manuscript');
  if (mode === 'guide' || mode === 'assessment') {
    const config = JSON.parse(readOptional(manuscript, 'config.json') ?? '{}');
    if (mode === 'guide' && argv.length === 1) return inspectProjectGuide(manuscript, config.voice);
    if (mode === 'assessment' && argv.length === 2) {
      const score = name.trim() ? Number(name) : null;
      return assessVoice(score, config.voice?.drift_threshold);
    }
  }
  if (mode === 'review-scope' && argv.length === 2) {
    const { digest: scopeDigest, ...scope } = reviewScope(manuscript, name);
    return { revision: `${scopeDigest}.${randomUUID()}`, ...scope };
  }
  if (mode === 'review-result' && argv.length === 3) {
    const scope = reviewScope(manuscript, name);
    const config = JSON.parse(readOptional(manuscript, 'config.json') ?? '{}');
    return reviewResult(scope, rest[0], readPayload(), config.voice?.drift_threshold);
  }
  if (mode === 'check-length' && argv.length === 1) return checkLength(readPayload());
  if (mode === 'terms' && argv.length === 1) return compareTerms(readPayload());
  if (mode === 'profiles' && argv.length === 1) return listProfiles(manuscript);
  if (mode === 'versions' && argv.length === 1) return listVersions(manuscript);
  if (mode === 'profile' && argv.length === 2) return readRequired(manuscript, profilePath(name));
  if (mode === 'target' && argv.length === 2) return resolveTargetProfile(manuscript, name);
  if (mode === 'inputs') {
    const ids = argv.slice(1);
    if (ids.some((id) => !id.startsWith('character/'))) throw new Error('Expected character profiles.');
    return [
      { name: GUIDE, text: readRequired(manuscript, GUIDE) },
      ...ids.map((id) => ({ name: id, text: readRequired(manuscript, profilePath(id)) })),
    ];
  }

  if (mode === 'preview' || mode === 'apply') {
    const needsId = ['profile', 'target', 'activate', 'restore', 'selection'].includes(name);
    const needsPayload = ['profile', 'target', 'guide', 'selection'].includes(name);
    const expected = Number(needsId) + Number(mode === 'apply');
    if (rest.length === expected && name) {
      const id = needsId ? rest[0] : null;
      const payload = needsPayload ? readPayload() : {};
      if (mode === 'preview') return preview(manuscript, name, id, payload);
      return apply(manuscript, name, id, payload, requireId(rest.at(-1), VERSION_ID, 'approval'));
    }
  }
  throw new Error('Invalid voice helper invocation. See docs/voice-dna.md.');
}

module.exports = { assessVoice, inspectGuide, inspectProjectGuide, resolveTargetProfile };

if (require.main === module) {
  try {
    process.stdout.write(JSON.stringify(run(process.argv.slice(2))) + '\n');
  } catch (error) {
    process.stderr.write(`Voice policy: ${error.message}\n`);
    process.exitCode = 1;
  }
}
