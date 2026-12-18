const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

const { resolveDecision, locate, evidenceDigest, readSource, rootFor } = require('./editorial-memory');

const DAY = 24 * 60 * 60 * 1000;
const REVIEWERS = ['critic', 'advocate', 'editor'];
const SHA256 = /^[a-f0-9]{64}$/;
const FINDING_ID = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}$/;

function readProjectFile(root, relativePath) {
  if (typeof relativePath !== 'string' || path.isAbsolute(relativePath)) return null;
  try {
    const realRoot = fs.realpathSync(root);
    const file = fs.realpathSync(path.resolve(realRoot, relativePath));
    if (!file.startsWith(realRoot + path.sep) || !fs.statSync(file).isFile()) return null;
    return fs.readFileSync(file);
  } catch {
    return null;
  }
}

function readRecord(root, file) {
  const contents = readProjectFile(root, file);
  if (!contents) return null;
  try {
    return JSON.parse(contents);
  } catch {
    return null;
  }
}

function timestamp(value) {
  if (typeof value !== 'string') return NaN;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value)) return Date.parse(value);
  if (/^\d{4}-\d{2}-\d{2} \d{1,2}:\d{2} [AP]M$/i.test(value)) return Date.parse(value);
  return NaN;
}

function returnEvidence(manuscriptDir, config, options) {
  if (config.catch_up?.suggestions === false) return null;
  const now = options.now == null ? Date.now() : new Date(options.now).getTime();
  if (!Number.isFinite(now)) return null;
  const afterDays = config.catch_up?.after_days;
  const threshold = Number.isFinite(afterDays) && afterDays > 0 ? afterDays : 7;
  const state = readProjectFile(manuscriptDir, 'STATE.md')?.toString() || '';
  const history = readProjectFile(manuscriptDir, 'HISTORY.log')?.toString() || '';
  const handoff = state.match(/^\*\*Last session ended:\*\*\s*([^\r\n]+)$/im);
  const entries = history.split(/\r?\n/).flatMap((line) => {
    const [date, command, ...details] = line.split('|').map((value) => value.trim());
    if (!/^\/?scr:[a-z0-9:-]+$/i.test(command || '')) return [];
    const time = timestamp(date);
    if (!Number.isFinite(time) || time > now) return [];
    return [{ time, command: command.replace(/^\//, ''), details: details.join(' | ') }];
  }).sort((a, b) => b.time - a.time);
  const pause = entries.find(({ command, details }) => command === 'scr:pause-work' && /\boutcome=paused\b/i.test(details));
  const handoffTime = timestamp(handoff?.[1].trim());
  const stateTime = handoffTime <= now ? handoffTime : NaN;
  const latest = Math.max(pause?.time ?? -Infinity, Number.isFinite(stateTime) ? stateTime : -Infinity);
  if (!Number.isFinite(latest)) return null;
  const session = state.match(/^\*\*Current session started:\*\*\s*([^\r\n]+)$/im);
  const started = timestamp(session?.[1].trim());
  if (started > latest && started <= now) return null;
  const source = pause?.time === latest ? 'HISTORY.log' : 'STATE.md';
  const subsequent = entries.filter(({ time, command, details }) => time > latest &&
    !['scr:next', 'scr:progress', 'scr:catch-up', 'scr:director', 'scr:session-report', 'scr:health'].includes(command) &&
    !(command === 'scr:save' && /saved before pausing/i.test(details))
  );
  const milestone = subsequent[0]?.command === 'scr:complete-draft' &&
    /\boutcome=(?:complete|completed|success)\b/i.test(subsequent[0].details);
  if (subsequent.length && !milestone) return null;
  const elapsedDays = Math.floor((now - latest) / DAY);
  if (elapsedDays === 0 && !milestone) return null;
  return { elapsedDays, primary: elapsedDays >= threshold || milestone, milestone, source };
}

function sourceDigest(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

function decisionSuppresses(decisions, id, digest, evidenceDigest) {
  const { state } = resolveDecision(decisions, { id, digest, evidenceDigest });
  return ['accept', 'reject', 'defer', 'protect'].includes(state);
}

function sameScope(record, scope) {
  const track = record?.settings?.track ?? record?.track ?? 'canon';
  return typeof track === 'string' && track.replace(/^track\//, '') === (scope?.track ?? 'canon') && (!record?.work || record.work === scope?.work);
}

function citationReader(dir) {
  const cache = new Map();
  const root = rootFor(dir);
  let remaining = 512;
  let budget = 16 * 1024 * 1024;
  function read(source) {
    if (typeof source !== 'string') return null;
    if (read.exhausted || --remaining < 0 || (!cache.has(source) && cache.size >= 64)) {
      read.exhausted = true;
      return null;
    }
    if (!cache.has(source)) {
      let file;
      try {
        file = readSource(root, source);
      } catch {
        file = null;
      }
      budget -= file ? Buffer.byteLength(file.text) : 0;
      if (budget < 0) read.exhausted = true;
      cache.set(source, budget >= 0 ? file : null);
    }
    return cache.get(source);
  }
  return read;
}

function currentCitations(read, item) {
  if (!item.references && !item.evidenceDigest) return true;
  if (!Array.isArray(item.references) || !item.references.length || item.references.length > 120) return false;
  const citations = [];
  for (const ref of item.references) {
    const citation = locate(read(ref?.source), ref?.anchor);
    if (!citation || citation.digest !== ref.digest) return false;
    citations.push(citation);
  }
  return evidenceDigest(citations) === item.evidenceDigest;
}

function attentionEvidence(manuscriptDir, config, nextUnit, decisions, workGroup, scope) {
  if (config.director?.suggestions === false) return null;
  const record = readRecord(manuscriptDir, 'director/attention.json');
  if (!sameScope(record, scope) || record?.version !== 1 || !Array.isArray(record.items)) return null;
  // Match the index format accepted by Story Director. Keep its diagnostic separate
  // from incomplete citations and from the independent Council history.
  if (record.items.length > 500) return { warning: 'Director exceeded the 500-item index limit. Check the index before using it.' };
  let read;
  try {
    read = citationReader(manuscriptDir);
  } catch {
    return null;
  }
  const grounded = item => item?.kind !== 'conflict' || (typeof item.referent === 'string' && item.referent.trim()
    && typeof item.storyTime === 'string' && item.storyTime.trim()
    && Array.isArray(item.references) && item.references.length >= 2
    && item.references.some(ref => ref?.source !== item.source || ref?.anchor !== item.anchor));
  const primary = item => item?.severity === 'blocking' && item.unit === nextUnit && grounded(item);
  const items = record.items.slice().sort((a, b) => Number(primary(b)) - Number(primary(a)));
  for (const item of items) {
    if (read.exhausted) break;
    if (!FINDING_ID.test(item?.id || '') || item.status !== 'open' || !Number.isInteger(item.unit) ||
        item.unit <= 0 || typeof item.summary !== 'string' || !item.summary.trim() ||
        typeof item.anchor !== 'string' || !item.anchor.trim() || !SHA256.test(item.digest || '') ||
        decisionSuppresses(decisions, item.id, item.digest, item.evidenceDigest) ||
        decisionSuppresses(decisions, item.id, sourceDigest(item.anchor), item.evidenceDigest) ||
        (item.kind === 'fiction' && workGroup === 'poetry')) continue;
    const file = read(item.source);
    if (!file || item.digest !== file.digest || !file.text.includes(item.anchor) || !currentCitations(read, item)) continue;
    return {
      id: item.id, unit: item.unit, primary: primary(item),
      summary: !grounded(item)
        ? 'Check whether the cited passages describe the same referent in the same context.'
        : item.summary.trim().split(/\r?\n/)[0],
      source: item.source,
    };
  }
  if (read.exhausted) {
    return { warning: 'Director reached the citation limit. Evidence is incomplete. Inspect the affected unit directly.' };
  }
  return null;
}

// The status sweep is deliberately smaller than an explicit, scoped review.
function manifestFiles(root, scopes) {
  const found = [];
  let entries = 0;
  let bytes = 0;
  function visit(dir, depth) {
    const handle = fs.opendirSync(dir);
    try {
      let entry;
      while ((entry = handle.readSync())) {
        if (++entries > 1024 || entry.isSymbolicLink()) return false;
        const file = path.join(dir, entry.name);
        if (depth < 3 && entry.isDirectory() && !visit(file, depth + 1)) return false;
        if (depth === 3 && entry.name === 'manifest.json') {
          if (!entry.isFile() || found.length >= 64) return false;
          bytes += fs.lstatSync(file).size;
          if (bytes > 16 * 1024 * 1024) return false;
          found.push(file);
        }
      }
      return true;
    } finally {
      handle.closeSync();
    }
  }
  try {
    for (const dir of [path.dirname(root), root]) {
      if (!fs.existsSync(dir)) return [];
      if (!fs.lstatSync(dir).isDirectory()) return null;
    }
    // Discover ranges by folder name only. Unrelated chapters cost no manifest reads.
    const units = [...scopes].filter(name => typeof name === 'string' && /^[1-9]\d*$/.test(name)).map(Number);
    const handle = fs.opendirSync(root);
    try {
      let entry;
      while ((entry = handle.readSync())) {
        if (++entries > 1024) return null;
        if (!entry.name.includes('-')) continue;
        const range = scopeUnits(entry.name);
        if (range && units.some(unit => range[0] <= unit && unit <= range[1])) scopes.add(entry.name);
      }
    } finally {
      handle.closeSync();
    }
    for (const name of scopes) {
      if (!scopeUnits(name)) continue;
      const folder = path.join(root, name);
      if (!fs.existsSync(folder)) continue;
      if (!fs.lstatSync(folder).isDirectory() || !visit(folder, 1)) return null;
    }
    return found;
  } catch {
    return null;
  }
}

function scopeUnits(scope) {
  if (typeof scope !== 'string') return null;
  if (scope === 'book') return [1, Infinity];
  const match = /^([1-9]\d*)(?:-([1-9]\d*))?$/.exec(scope);
  if (!match) return null;
  const first = Number(match[1]);
  const last = Number(match[2] || match[1]);
  return Number.isSafeInteger(first) && Number.isSafeInteger(last) && first <= last ? [first, last] : null;
}

function sameSources(matches, sources) {
  if (!Array.isArray(matches) || !Array.isArray(sources) || matches.length !== sources.length) return false;
  const byPath = new Map(matches.map((source) => [source?.path, source?.digest]));
  return matches.length === byPath.size && sources.length === new Set(sources.map(({ path }) => path)).size &&
    sources.every((source) => byPath.has(source.path) && byPath.get(source.path) === source.digest);
}

function unitNumbers(sources) {
  return sources.map((source) => /^([1-9]\d*)\D/.exec(path.basename(source.path))?.[1])
    .filter(Boolean).sort().join(',');
}

function manifestIsUsable(record) {
  return record?.version === 1 && typeof record.scope === 'string' && scopeUnits(record.scope) &&
    typeof record.revision === 'string' && record.revision.length > 0 &&
    Array.isArray(record.sources) && record.sources.length > 0 &&
    record.sources.every((source) => typeof source?.path === 'string' && SHA256.test(source.digest || '')) &&
    (record.status === 'partial' || (record.status === 'complete' &&
      Array.isArray(record.reviewers) && REVIEWERS.every((role) => record.reviewers.includes(role))));
}

function editorialEvidence(manuscriptDir, config, draftFiles, progress, outlineUnits, decisions, workScope, nextUnit) {
  if (config.council?.suggestions === false || draftFiles.length === 0) return null;
  const root = path.join(manuscriptDir, 'reviews', 'council');
  const milestone = config.council?.milestone;
  const scope = (typeof milestone === 'string' ? milestone : milestone?.scope) ||
    (outlineUnits > 0 && progress.drafted === outlineUnits && progress.untouched === 0 ? 'book' : null);
  const state = readProjectFile(manuscriptDir, 'STATE.md')?.toString() || '';
  const active = state.match(/^\*\*Current unit:\*\*[^\d\r\n]*(\d+)/im)?.[1];
  const relevant = new Set([scope, active, String(nextUnit), String(progress.units.drafted.at(-1)), 'book']);
  const files = manifestFiles(root, relevant);
  if (!files) return { warning: 'Council history reached the inspection limit or could not be verified. Check the requested scope directly.' };
  const panels = files
    .map((absolute) => {
      const evidence = path.relative(manuscriptDir, absolute);
      return { evidence, record: readRecord(manuscriptDir, evidence) };
    }).filter(({ evidence, record }) => sameScope(record, workScope) && manifestIsUsable(record)
      && record.scope === evidence.split(path.sep)[2])
    .sort((a, b) => String(b.record.created || '').localeCompare(String(a.record.created || '')));
  const scopes = [...new Set([scope, ...panels.map(({ record }) => record.scope)].filter(Boolean))];
  if (!scopes.length) return null;
  const reviewed = new Set([...progress.units.reviewed, ...progress.units.submitted]);
  const sources = draftFiles.flatMap((file) => {
    const match = /^([1-9]\d*)\D.*DRAFT\.md$/i.exec(path.basename(file));
    if (!match) return [];
    const source = path.relative(manuscriptDir, file).split(path.sep).join('/');
    const bytes = readProjectFile(manuscriptDir, source);
    if (!source.startsWith('drafts/body/') || !bytes?.toString().split(/\r?\n/).some((line) => line.trim() && !line.trimStart().startsWith('#'))) return [];
    return [{ unit: Number(match[1]), path: source, digest: sourceDigest(bytes) }];
  });
  for (const candidateScope of scopes) {
    const range = scopeUnits(candidateScope);
    if (!range) continue;
    const [first, last] = range;
    const selected = sources.filter(({ unit }) => unit >= first && unit <= last);
    if (!selected.length) continue;
    if (last !== Infinity && new Set(selected.map(({ unit }) => unit)).size !== last - first + 1) continue;
    const forScope = panels.filter(({ record }) => record.scope === candidateScope);
    const current = forScope.filter(({ record }) => sameSources(record.sources, selected)
      && (!record.context || (Array.isArray(record.context) && record.context.every(ref => {
        if (ref?.path === 'director/DECISIONS.md' && record.status === 'complete') return true;
        const input = readProjectFile(manuscriptDir, ref?.path);
        return input && sourceDigest(input) === ref.digest;
      }))));
    const complete = current.find(({ record }) => record.status === 'complete');
    if (complete) {
      const finding = Array.isArray(complete.record.findings) && complete.record.findings
        .find((entry) => FINDING_ID.test(entry?.id || '') && SHA256.test(entry?.digest || '') &&
          !decisionSuppresses(decisions, entry.id, entry.digest));
      const comparable = forScope.some(({ record }) => record.status === 'complete' &&
        ['focus', 'final'].every(key => record.settings?.[key] === complete.record.settings?.[key]) &&
        !sameSources(record.sources, selected) &&
        sameSources(record.sources.map((source) => ({ path: source.path })), selected.map((source) => ({ path: source.path }))));
      return { state: 'complete', scope: candidateScope, evidence: [complete.evidence], comparable, finding: finding?.id || null };
    }
    const partial = current.find(({ record }) => record.status === 'partial');
    if (partial) return { state: 'partial', scope: candidateScope, evidence: [partial.evidence] };
    if (candidateScope !== scope || selected.some(({ unit }) => !reviewed.has(unit))) continue;
    const marked = typeof milestone === 'object' && sameSources(milestone?.sources, selected);
    const unitSetChanged = candidateScope === 'book' && forScope.length > 0 &&
      forScope.every(({ record }) => unitNumbers(record.sources) !== unitNumbers(selected));
    const initiallyMarked = forScope.length === 0 && (typeof milestone !== 'object' || marked);
    if (initiallyMarked || marked || unitSetChanged) {
      return {
        state: milestone?.kind === 'disagreement' ? 'disagreement' : 'ready',
        scope: candidateScope,
        evidence: selected.map(({ path }) => path),
      };
    }
  }
  return null;
}

module.exports = { attentionEvidence, editorialEvidence, returnEvidence };
