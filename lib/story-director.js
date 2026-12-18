'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const {
  atomicWrite, digest, evidenceDigest, identity, jsonSource, locate, readDecisions,
  readNames, readSource, resolveDecision, rootFor, runCli, text, withDirectorLock,
} = require('./editorial-memory');

const EVIDENCE_VERSION = 3;
const INDEX = 'director/attention.json';
const CORE = ['config.json', 'WORK.md', 'RECORD.md', 'OUTLINE.md', 'STYLE-GUIDE.md', 'BRIEF.md', 'DOC-BRIEF.md',
  'CHARACTERS.md', 'FIGURES.md', 'PEOPLE.md', 'PERSONAS.md', 'WORLD.md', 'COSMOLOGY.md', 'SYSTEM.md', 'PLACES.md',
  'GEOGRAPHY.md', 'PLOT-GRAPH.md', 'THEOLOGICAL-ARC.md', 'TIMELINE.md', 'QUESTIONS.md', 'DOCTRINES.md',
  'PROCEDURES.md', 'REFERENCES.md', 'THEMES.md', 'STATE.md', 'director/DECISIONS.md'];
const KINDS = new Set(['fact', 'knowledge', 'timeline', 'relationship', 'emotion', 'motivation', 'object', 'travel',
  'rule', 'theme', 'subplot', 'setup', 'clue', 'ambiguity', 'claim', 'definition', 'procedure', 'doctrine', 'image']);
const METHODS = new Set(['observed', 'inferred', 'told', 'witnessed']);
const PROMISE_STATES = new Set(['planted', 'paid_off', 'subverted', 'abandoned']);
const WRITES = new Set(['draft', 'revision', 'review', 'save', 'completion']);
const DIGEST = /^[0-9a-f]{64}$/;
const GENERATION = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const RETAIN = 5;
const SNAPSHOT_FILES = ['ATTENTION.md', 'HISTORY.md', 'KNOWLEDGE.md'];
const DRAFT = /^(\d+)(?:[a-z]|[._-]\d+)?(?:[-_].+)?[-_]DRAFT\.md$/i;
const PLAN = /^(\d+)(?:[a-z]|[._-]\d+)?(?:[-_].+)?[-_]PLAN\.md$/i;
const OBSERVATION_ID = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/;

function unitFrom(filename, pattern) {
  const match = path.posix.basename(filename).match(pattern);
  const unit = Number(match?.[1]);
  return Number.isSafeInteger(unit) && unit > 0 ? unit : null;
}

function collect(root, directory, pattern, limit = 120, cutoff = Infinity) {
  const matches = readNames(root, directory).map(name => ({ name, unit: unitFrom(name, pattern) }))
    .filter(item => item.unit && item.unit <= cutoff)
    .sort((a, b) => a.unit - b.unit || a.name.localeCompare(b.name, 'en', { numeric: true }) || (a.name < b.name ? -1 : 1));
  const sources = matches.slice(0, limit).flatMap(item => {
    const source = readSource(root, directory ? directory + '/' + item.name : item.name);
    return source ? [{ ...source, unit: item.unit }] : [];
  });
  return { truncated: matches.length > limit, incomplete: sources.length < Math.min(matches.length, limit), sources };
}

function supportedCouncilObservation(group) {
  const support = group.perspectives.filter(({ stance }) => (stance ?? 'support') === 'support');
  const preferred = ['high', 'medium', 'low'].map(severity => support.find(item => item.severity === severity)).find(Boolean);
  return (preferred ?? support[0])?.observation ?? null;
}

function councilEvidence(root, track) {
  if (!readNames(root, 'reviews/council').length) return { findings: [], gap: null };
  try {
    const { listRuns, listFindings } = require('./council');
    const scopes = new Set();
    const findings = new Map();
    for (const run of listRuns(root, { track: track === 'canon' ? track : 'track/' + track })) {
      if (run.status !== 'complete') continue;
      const scope = JSON.stringify([run.scope, run.settings.focus, run.settings.final]);
      if (scopes.has(scope)) continue;
      if (scopes.size >= 12 || findings.size >= 120) {
        return { findings: [...findings.values()].slice(0, 120), gap: 'Council evidence reached the reader budget.' };
      }
      scopes.add(scope);
      for (const group of listFindings(root, run)) {
        if (findings.has(group.id)) continue;
        const observation = supportedCouncilObservation(group);
        if (!observation) continue;
        findings.set(group.id, {
          id: group.id, source: group.source, anchor: group.anchor, digest: group.digest,
          summary: observation, severity: 'warning',
        });
      }
    }
    return { findings: [...findings.values()].slice(0, 120), gap: findings.size > 120 ? 'Council evidence reached the reader budget.' : null };
  } catch {
    return { findings: [], gap: 'Council evidence could not be verified.' };
  }
}

function sourceScan(root, options = {}) {
  const drafts = collect(root, 'drafts/body', DRAFT);
  const plans = collect(root, 'plans', PLAN);
  const scope = identity(root, options.track);
  const files = [...CORE.map(relative => readSource(root, relative)).filter(Boolean), ...drafts.sources, ...plans.sources];
  const council = councilEvidence(root, scope.track);
  const revision = digest(JSON.stringify([EVIDENCE_VERSION, scope.work, scope.track, files.map(file => [file.source, file.digest]), council]));
  return { scope, files: new Map(files.map(file => [file.source, file])), drafts, plans, revision, council };
}

function readingWork(config) {
  const category = [config.group, config.work_type].join(' ');
  if (/poe(m|try)|lyric/i.test(category)) return 'images and form';
  if (/technical|runbook|reference|manual/i.test(category)) return 'procedural dependencies';
  if (/academic|nonfiction/i.test(category)) return 'claims and evidence';
  if (/sacred|sermon|doctrin/i.test(category)) return 'doctrinal questions';
  return 'story continuity';
}

function normalizedReferent(value) {
  return text(value, 160) ? value.trim().normalize('NFC').toLowerCase().normalize('NFC') : null;
}

function checkObservation(files, item) {
  if (!item || typeof item.id !== 'string' || !OBSERVATION_ID.test(item.id)
      || !KINDS.has(item.kind) || !METHODS.has(item.method) || !text(item.key, 160) || !text(item.value)
      || (item.visibility !== undefined && !['reader', 'private'].includes(item.visibility))
      || (item.characters !== undefined && (!Array.isArray(item.characters) || item.characters.length > 30
        || item.characters.some(name => !text(name, 100))))) return null;
  const source = files.get(item.source);
  const reference = locate(source, item.anchor);
  if (!reference || (item.digest && item.digest !== reference.digest)) return null;
  const unit = unitFrom(item.source, DRAFT);
  const result = {
    id: item.id, kind: item.kind, key: item.key, value: item.value, method: item.method,
    visibility: unit && item.visibility !== 'private' ? 'reader' : 'private',
    storyTime: text(item.storyTime, 100) ? item.storyTime : null,
    referent: normalizedReferent(item.referent),
    characters: item.characters || [], unit, ...reference,
    related: Array.isArray(item.related) ? item.related.filter(key => text(key, 160)).slice(0, 20) : [],
  };
  if (item.kind === 'setup' || item.kind === 'subplot') {
    result.status = PROMISE_STATES.has(item.status) ? item.status : 'unknown';
    result.payoffUnit = Number.isSafeInteger(item.payoffUnit) && item.payoffUnit > 0 ? item.payoffUnit : null;
  }
  return result;
}

function recordPromises(source) {
  if (!source) return [];
  const promises = [];
  let inPayoffs = false;
  for (const line of source.text.split(/\r?\n/)) {
    if (/^##\s+/.test(line)) inPayoffs = /^##\s+Promises and payoffs\s*$/i.test(line);
    if (!inPayoffs || !line.startsWith('|')) continue;
    const [type, description, setup, payoff, status] = line.split('|').slice(1).map(part => part.trim());
    if (!type || !description || !PROMISE_STATES.has(status)) continue;
    const match = payoff?.match(/\b(?:unit|scene|chapter|section|act|step)\s+(\d+)\b/i);
    const reference = locate(source, line);
    if (!reference) continue;
    const payoffUnit = Number(match?.[1]);
    promises.push({ ...reference, kind: 'setup', id: 'promise-' + reference.digest.slice(0, 16),
      key: description, value: description, type, setup, payoff, status,
      payoffUnit: Number.isSafeInteger(payoffUnit) && payoffUnit > 0 ? payoffUnit : null,
      unit: null, visibility: 'private', characters: [], method: 'observed', storyTime: null, related: [],
    });
  }
  return promises.slice(0, 120);
}

function findingFor(scan, referenceSet, entry) {
  const references = referenceSet.map(({ source, anchor, digest: passageDigest, line }) => ({ source, anchor, digest: passageDigest, line }));
  const source = references.at(-1).source;
  const anchor = references.at(-1).anchor;
  return {
    ...entry, source, anchor, digest: scan.files.get(source).digest, passageDigest: references.at(-1).digest,
    evidenceDigest: evidenceDigest(references), references,
  };
}

function conflicts(scan, knowledge) {
  const known = new Map();
  const items = [];
  for (const row of knowledge) {
    if (!['fact', 'timeline', 'rule', 'definition', 'procedure', 'claim'].includes(row.kind) || row.method !== 'observed') continue;
    const key = JSON.stringify([row.kind, row.key, row.storyTime]);
    const group = known.get(key) ?? new Map();
    const earlier = group.get(row.referent) ?? group.get(null)
      ?? (row.referent ? null : group.values().next().value);
    if (!group.has(row.referent)) group.set(row.referent, row);
    known.set(key, group);
    if (!earlier || earlier.value === row.value || (earlier.source === row.source && earlier.anchor === row.anchor)) continue;
    const sharedReferent = row.referent && row.referent === earlier.referent && row.storyTime
      && earlier.visibility === 'reader' && row.visibility === 'reader';
    items.push(findingFor(scan, [earlier, row], {
      id: 'director-' + digest(JSON.stringify([key, ...[earlier.id, row.id].sort()])).slice(0, 22),
      unit: row.unit || earlier.unit,
      severity: sharedReferent ? 'blocking' : 'warning',
      kind: sharedReferent ? 'conflict' : 'possible-conflict',
      ...(sharedReferent && { referent: row.referent, storyTime: row.storyTime }),
      summary: sharedReferent ? earlier.value + ' / ' + row.value : 'Compare possible overlap in the cited passages.',
      verification: sharedReferent
        ? 'Compare the two passages and verify that the stated facts are mutually exclusive.'
        : 'Verify whether both passages identify the same referent and context.',
    }));
  }
  return items;
}

function pendingPromises(scan, knowledge) {
  const lastUnit = scan.drafts.sources.at(-1)?.unit ?? 0;
  return knowledge.filter(row => row.kind === 'setup' && row.status === 'planted' && row.payoffUnit && row.payoffUnit <= lastUnit)
    .map(row => findingFor(scan, [row], {
      id: 'director-' + digest('payoff ' + row.key).slice(0, 22),
      unit: row.payoffUnit, severity: 'warning', kind: 'promise',
      summary: row.value + ' reached its recorded payoff window.',
      verification: 'Verify the intended resolution against the draft and record what happened.',
    }));
}

function editorItems(scan, findings) {
  return findings.flatMap(item => {
    if (!item || typeof item.id !== 'string' || !OBSERVATION_ID.test(item.id) || !text(item.summary)
        || !['blocking', 'warning'].includes(item.severity)) return [];
    const source = scan.files.get(item.source);
    const reference = locate(source, item.anchor);
    if (!reference || !source.unit || reference.digest !== item.digest) return [];
    return [findingFor(scan, [reference], {
      id: item.id, unit: source.unit, severity: item.severity, summary: item.summary, kind: 'editorial',
    })];
  });
}

function inspect(manuscriptDir, options = {}) {
  const root = rootFor(manuscriptDir);
  const observations = options.observations ?? [];
  const findings = options.findings ?? [];
  if (!Array.isArray(observations) || !Array.isArray(findings) || observations.length + findings.length > 240) {
    throw new Error('Director evidence exceeds the supported observation budget.');
  }
  const scan = sourceScan(root, options);
  const decisions = readDecisions(root, { track: scan.scope.track });
  const keys = new Set();
  const gaps = scan.council.gap ? [scan.council.gap] : [];
  if (!scan.files.has('RECORD.md')) gaps.push('RECORD.md is missing.');
  if (scan.drafts.truncated || scan.plans.truncated) gaps.push('Source budget reached. Review the remaining units in a separate inspection.');
  if (scan.drafts.incomplete || scan.plans.incomplete) gaps.push('A draft or plan disappeared during inspection.');
  const knowledge = observations.flatMap(item => {
    const entry = checkObservation(scan.files, item);
    const duplicate = entry && keys.has(entry.id);
    if (!entry || duplicate) {
      gaps.push('An observation has a missing, ambiguous or invalid source.');
      return [];
    }
    keys.add(entry.id);
    return [entry];
  }).concat(recordPromises(scan.files.get('RECORD.md'))).sort((a, b) => (a.unit || 0) - (b.unit || 0));
  const vocabulary = readingWork(scan.scope.config);
  const editors = new Map(scan.council.findings.concat(findings).map(item => [item?.id, item]));
  const verifiedEditors = editorItems(scan, [...editors.values()]);
  if (verifiedEditors.length < editors.size) gaps.push('Some editorial findings have changed or unverified passage anchors.');
  const issues = pendingPromises(scan, knowledge).concat(verifiedEditors);
  if (vocabulary !== 'images and form') issues.push(...conflicts(scan, knowledge));
  const items = issues.map(item => {
    const { state, decision } = resolveDecision(decisions, item);
    return { ...item, status: state === 'changed-evidence' ? 'open' : state, reason: state,
      decisionId: decision?.id ?? null };
  }).sort((a, b) => Number(b.severity === 'blocking') - Number(a.severity === 'blocking'));
  const focus = text(options.focus, 160) ? options.focus.toLowerCase() : null;
  const selected = focus ? items.filter(item => [item.summary, ...item.references.map(ref => ref.anchor)]
    .some(value => value.toLowerCase().includes(focus))) : items;
  const current = selected.filter(item => item.status === 'open');
  return {
    work: scan.scope.work, track: scan.scope.track, revision: scan.revision, vocabulary,
    sources: [...scan.files.values()].map(file => ({ source: file.source, digest: file.digest, unit: file.unit ?? null })),
    knowledge, items: selected, urgent: current.slice(0, 3), gaps: [...new Set(gaps)],
    preserve: knowledge.find(item => ['ambiguity', 'clue'].includes(item.kind)) ?? null,
    next: current.length ? 'Verify the cited passages.' : 'Continue the next planned unit or inspect a specific concern.',
  };
}

function knowledgeAt(assessment, { asOf, character, includePrivate = false } = {}) {
  if (!Number.isSafeInteger(asOf) || asOf < 1) throw new Error('Invalid reading cutoff.');
  return assessment.knowledge.filter(item => item.unit && item.unit <= asOf
    && (includePrivate || item.visibility === 'reader')
    && (!character || item.characters.includes(character)));
}

function revisionImpact(manuscriptDir, previous, options = {}) {
  const current = inspect(manuscriptDir, options);
  if (!previous || previous.work !== current.work || previous.track !== current.track || !Array.isArray(previous.knowledge)
      || previous.knowledge.length > 360 || !DIGEST.test(previous.revision)) {
    throw new Error('No matching prior Director snapshot.');
  }
  if (!Number.isSafeInteger(options.unit) || options.unit < 1) throw new Error('Invalid impact unit.');
  const root = rootFor(manuscriptDir);
  const currentEntries = new Map(current.knowledge.map(item => [item.id, item]));
  const drafts = current.sources.filter(item => item.unit && unitFrom(item.source, DRAFT))
    .map(item => ({ ...readSource(root, item.source), unit: item.unit }));
  const proposed = options.proposed ?? [];
  if (!Array.isArray(proposed) || proposed.length > 20 || proposed.some(item => !item || !text(item.id, 128)
      || !text(item.value) || (item.storyTime !== undefined && !text(item.storyTime, 100)))) {
    throw new Error('Invalid hypothetical revision.');
  }
  const proposals = new Map(proposed.map(item => [item.id, item]));
  const changed = [];
  const uncertain = [];
  const remapped = [];
  for (const item of previous.knowledge.filter(row => row.unit === options.unit)) {
    const next = currentEntries.get(item.id);
    const proposal = proposals.get(item.id);
    if (proposal) {
      changed.push({ id: item.id, before: item, after: { ...item, value: proposal.value,
        storyTime: proposal.storyTime ?? item.storyTime }, hypothetical: true });
      proposals.delete(item.id);
      continue;
    }
    const matching = drafts.flatMap(file => {
      const ref = locate(file, item.anchor);
      return ref ? [{ ...ref, unit: file.unit }] : [];
    });
    if (matching.length === 1 && next?.digest === item.digest && next.value === item.value
        && next.source === item.source && next.storyTime === item.storyTime && next.status === item.status
        && next.referent === normalizedReferent(item.referent)) continue;
    if (matching.length === 1 && matching[0].source !== item.source && (!next || next.digest === item.digest)) {
      remapped.push({ id: item.id, previous: item.source, source: matching[0] });
    } else if (!next || matching.length > 1) {
      uncertain.push({ id: item.id, source: item.source, reason: 'The earlier anchor could not be mapped uniquely.' });
    } else {
      changed.push({ id: item.id, before: item, after: next });
    }
  }
  if (proposals.size) throw new Error('A hypothetical revision refers to unknown prior evidence.');
  const affected = current.knowledge.filter(item => item.unit !== options.unit).flatMap(item => {
    const dependencies = changed.filter(change => [change.before, change.after].some(observation =>
      [item.key, ...item.related].includes(observation.key)
      && (!item.referent || !observation.referent || item.referent === normalizedReferent(observation.referent))));
    if (!dependencies.length) return [];
    const direct = item.method === 'observed' && item.referent && item.storyTime && dependencies.some(change =>
      !change.hypothetical && [change.before, change.after].some(observation =>
        item.key === observation.key && item.referent === normalizedReferent(observation.referent) && item.storyTime === observation.storyTime));
    return [{
      ...item,
      reason: direct ? 'The cited passage refers to the changed fact or obligation.' : 'The cited passage may depend on this change.',
      confidence: direct ? 'direct reference' : 'possible consequence',
      verification: 'Compare the cited passage with the revision.',
    }];
  });
  const affectedIds = new Set(affected.map(item => item.id));
  return { changed, remapped, uncertain, affected, unaffected: current.knowledge
    .filter(item => item.unit !== options.unit && !affectedIds.has(item.id)).map(item => item.id) };
}

function validIndex(value) {
  return value?.version === 1 && typeof value.work === 'string' && typeof value.track === 'string'
    && GENERATION.test(value.generation) && DIGEST.test(value.revision)
    && Array.isArray(value.items) && value.items.length <= 500 && Array.isArray(value.sources) && value.sources.length <= 300
    && (value.retained === undefined || (Array.isArray(value.retained) && value.retained.length <= RETAIN
      && value.retained.every(snapshot => GENERATION.test(snapshot?.generation)
        && SNAPSHOT_FILES.every(name => DIGEST.test(snapshot?.files?.[name])))))
    && value.items.every(item => typeof item.id === 'string' && OBSERVATION_ID.test(item.id)
      && DIGEST.test(item.digest) && text(item.source, 500) && text(item.anchor) && text(item.summary, 2100));
}

function readAttention(manuscriptDir, options = {}) {
  const root = rootFor(manuscriptDir);
  const index = jsonSource(root, INDEX);
  if (!index) return null;
  if (!validIndex(index)) throw new Error('Invalid Director attention index.');
  const scan = sourceScan(root, options);
  return index.work === scan.scope.work && index.track === scan.scope.track && index.revision === scan.revision ? index : null;
}

function canRefresh(config, options) {
  if (options.authorized !== true) return false;
  if (options.explicit === true && options.event === undefined) return true;
  return config.director?.mode === 'assisted' && WRITES.has(options.event)
    && Array.isArray(config.director.refresh_on) && config.director.refresh_on.includes(options.event);
}

function removeKnownSnapshot(root, snapshot) {
  const folder = 'director/snapshot-' + snapshot.generation;
  try {
    const names = readNames(root, folder);
    if (names.length !== SNAPSHOT_FILES.length || !names.every((name, index) => name === SNAPSHOT_FILES[index])) return false;
    if (names.some(name => readSource(root, folder + '/' + name)?.digest !== snapshot.files[name])) return false;
    for (const name of names) {
      if (readSource(root, folder + '/' + name)?.digest !== snapshot.files[name]) return false;
      fs.unlinkSync(path.join(root, folder, name));
    }
    fs.rmdirSync(path.join(root, folder));
    return true;
  } catch {
    return false;
  }
}

function refresh(manuscriptDir, options = {}) {
  const root = rootFor(manuscriptDir);
  if (options.focus) throw new Error('Refresh requires a complete inspection.');
  const initial = identity(root, options.track);
  if (!canRefresh(initial.config, options)) throw new Error('Director refresh requires matching writer authorization.');
  return withDirectorLock(root, directory => {
    const selected = identity(root, options.track);
    if (!canRefresh(selected.config, options) || selected.track !== initial.track || selected.work !== initial.work) {
      throw new Error('The authorized work, track or refresh settings changed.');
    }
    const previousDigest = readSource(root, INDEX)?.digest;
    const previous = jsonSource(root, INDEX);
    if (previous && !validIndex(previous)) throw new Error('Invalid Director attention index.');
    const assessment = inspect(root, options);
    if (options.expectedRevision && options.expectedRevision !== assessment.revision) throw new Error('Inspection revision changed.');
    if (!options.explicit && previous?.revision === assessment.revision) return previous;
    const generation = randomUUID();
    const previousSources = new Map((previous?.sources || []).map(item => [item.source, item.digest]));
    const changes = assessment.sources.filter(item => previousSources.get(item.source) !== item.digest).map(item => item.source);
    const present = new Set(assessment.sources.map(item => item.source));
    for (const source of previousSources.keys()) if (!present.has(source)) changes.push(source);
    const index = {
      version: 1, work: assessment.work, track: assessment.track, generation, revision: assessment.revision,
      sources: assessment.sources, items: assessment.items, timestamp: new Date().toISOString(),
      command: 'director', event: options.event ?? 'explicit',
      previous: previous?.work === assessment.work && previous.track === assessment.track ? previous.generation : null,
    };
    const staged = fs.mkdtempSync(path.join(directory, '.pending-'));
    const destination = path.join(directory, 'snapshot-' + generation);
    const contents = {
      'KNOWLEDGE.md': markdown('Story knowledge', generation, assessment.knowledge),
      'ATTENTION.md': markdown('Director attention', generation, assessment.items),
      'HISTORY.md': markdown('Director refresh', generation, [{
        ...index, sources: changes, items: assessment.items.map(item => ({ id: item.id, status: item.status, reason: item.reason })),
      }]),
    };
    const snapshot = { generation, files: Object.fromEntries(SNAPSHOT_FILES.map(name => [name, digest(contents[name])])) };
    const retained = [snapshot, ...(index.previous ? previous.retained ?? [] : [])];
    index.retained = retained.slice(0, RETAIN);
    let published = false;
    try {
      for (const name of SNAPSHOT_FILES) atomicWrite(staged, name, contents[name]);
      options.beforePublish?.();
      if (sourceScan(root, options).revision !== assessment.revision) throw new Error('Source revision changed during refresh.');
      fs.renameSync(staged, destination);
      atomicWrite(directory, 'attention.json', JSON.stringify(index, null, 2) + '\n', () => {
        if (sourceScan(root, options).revision !== assessment.revision) throw new Error('Source revision changed during refresh.');
        if (readSource(root, INDEX)?.digest !== previousDigest) throw new Error('Attention index changed during refresh.');
      });
      published = true;
      const retainedWithChanges = retained.slice(RETAIN).filter(old => !removeKnownSnapshot(root, old));
      return retainedWithChanges.length ? { ...index, retentionSkipped: retainedWithChanges.map(old => old.generation) } : index;
    } finally {
      if (fs.existsSync(staged)) fs.rmSync(staged, { recursive: true });
      if (!published && fs.existsSync(destination)) removeKnownSnapshot(root, snapshot);
    }
  });
}

function markdown(heading, generation, rows) {
  return '# ' + heading + '\n\nGeneration `' + generation + '`\n\n```jsonl\n'
    + rows.map(row => JSON.stringify(row)).join('\n') + '\n```\n';
}

function monitor(manuscriptDir, options = {}) {
  const root = rootFor(manuscriptDir);
  const { config } = identity(root, options.track);
  const mode = config.director?.mode;
  if (!['observer', 'learning', 'assisted'].includes(mode) || options.nested || options.seen || options.changed === false
      || (!WRITES.has(options.event) && !['catch-up', 'before-plan'].includes(options.event))) return { action: 'skip' };
  const assessment = inspect(root, options);
  if (options.previousRevision === assessment.revision || readAttention(root, options)?.revision === assessment.revision) {
    return { action: 'skip' };
  }
  if (canRefresh(config, options)) return { action: 'refresh', assessment };
  return { action: 'inspect', assessment };
}

module.exports = { inspect, knowledgeAt, revisionImpact, refresh, readAttention, monitor, collect, DRAFT, PLAN, recordPromises, supportedCouncilObservation };

if (require.main === module) {
  runCli(new Map([
    ['inspect', inspect],
    ['impact', (root, input) => revisionImpact(root, input.previous, input.options)],
    ['monitor', monitor],
    ['refresh', refresh],
  ]));
}
