'use strict';

const path = require('node:path');
const {
  digest, identity, readDecisions, readNames, readSource, rootFor, runCli, text,
} = require('./editorial-memory');
const { isShellSafeSlug } = require('./track-safety');
const { collect, DRAFT, PLAN, inspect, readAttention, recordPromises } = require('./story-director');

const VIEWS = new Set(['brief', 'deep', 'story', 'characters', 'threads', 'decisions', 'changes', 'editorial', 'series']);
const REVIEW = /^(\d+)(?:[a-z]|[._-]\d+)?(?:[-_].+)?[-_](?:REVIEW|EDITOR-NOTES)\.md$/i;
const LEGACY_REVIEW = /^(\d+)(?:[a-z]|[._-]\d+)?(?:[-_].+)?[-_]EDITOR-NOTES\.md$/i;
const CLOSED_REVISIONS = /^(?:none|no (?:open|pending) revisions|resolved|closed|complete|clean)\.?$/i;
const OPEN_REVISIONS = /^(?:open|pending|unresolved|awaiting revision|needs? revision)\.?$/i;
const CAST = ['CHARACTERS.md', 'FIGURES.md', 'PERSONAS.md', 'PEOPLE.md'];
const DRAFT_COMMAND = /^(?:scr:)?(?:draft(?:-[a-z]+)?|revise)$/;
const DRAFT_SUCCESS = /^(?:ok|committed|drafted|revised)\b/i;
const MANUSCRIPT_DIGEST = /^[a-f0-9]{64}$/;
const HANDOFF_COMMANDS = new Set(['save', 'pause-work', 'resume-work']);
const CONTEXT = ['RECORD.md', 'OUTLINE.md', 'BRIEF.md', 'DOC-BRIEF.md', 'SEEDS.md', 'PLOT-GRAPH.md', 'THEOLOGICAL-ARC.md',
  'THEMES.md', 'PROCEDURES.md', 'QUESTIONS.md', 'DOCTRINES.md', 'REFERENCES.md'];

function title(source) {
  return source.text.match(/^#\s+([^\r\n]+)/m)?.[1].slice(0, 180) ?? source.source;
}

function describe(source) {
  return { source: source.source, digest: source.digest, title: title(source), unit: source.unit ?? null };
}

function sections(root, directory, regex, limit = 20) {
  return readNames(root, directory).filter(name => regex.test(name)).slice(0, limit)
    .map(name => readSource(root, directory + '/' + name)).filter(Boolean);
}

function fields(source, label) {
  const prefix = new RegExp('^(?:[-*+] +)?(?:\\*\\*' + label + ':\\*\\*|' + label + ':)[ \\t]*', 'i');
  return source?.text.split(/\r?\n/).flatMap((row, index) => {
    const anchor = row.trim();
    const match = prefix.exec(anchor);
    return match ? [{ source: source.source, line: index + 1, anchor, value: anchor.slice(match[0].length).trim() }] : [];
  }) ?? [];
}

function field(source, label) {
  const prefix = '**' + label + ':**';
  for (const line of source?.text.split(/\r?\n/) ?? []) {
    const row = line.trim().replace(/^[-*+] +/, '');
    if (row.startsWith(prefix)) return row.slice(prefix.length).trim().slice(0, 500) || null;
  }
  return null;
}

function collectReviews(root) {
  const limit = 120;
  const gaps = [];
  const sources = [];
  for (const [directory, pattern] of [['reviews', REVIEW], ['', LEGACY_REVIEW]]) {
    const location = directory ? '.manuscript/' + directory : '.manuscript';
    let collection;
    try {
      collection = collect(root, directory, pattern, limit);
    } catch {
      gaps.push('Could not inspect ordinary reviews in ' + location + '. Check directory and report access.');
      continue;
    }
    if (collection.truncated) gaps.push('Reached the ' + limit + '-report limit in ' + location + '. Inspect remaining reports by unit.');
    if (collection.incomplete) gaps.push('A review disappeared during inspection of ' + location + '. Verify the original report path.');
    const empty = collection.sources.filter(file => !file.text.trim());
    if (empty.length) gaps.push(empty[0].source + ' is empty. Check the original review files before relying on their coverage.');
    sources.push(...collection.sources.filter(file => file.text.trim()));
  }
  return { sources, gaps };
}

function referencedUnits(value, term) {
  const names = ['unit', 'chapter', 'scene', 'section', 'act', 'part', 'surah', 'procedure', 'poem', 'step'];
  if (typeof term === 'string' && /^[a-z][a-z -]{0,31}$/i.test(term)) names.push(term);
  const pattern = new RegExp('\\b(?:' + names.join('|') + ')s?\\s+#?(\\d+(?:\\s*(?:,\\s*(?:and\\s+)?|and\\s+)#?\\d+)*)\\b', 'gi');
  return [...new Set([...value.matchAll(pattern)].flatMap(match => match[1].match(/\d+/g).map(Number))
    .filter(unit => Number.isSafeInteger(unit) && unit > 0))];
}

function reviewSignals(file) {
  const evidence = ['Revision status', 'Review status', 'Open revisions'].flatMap(label => fields(file, label));
  const todo = file.text.split(/\r?\n/).findIndex(line => /^\s*(?:[-*+]\s+)?\*{0,2}(?:TODO|FIXME):/i.test(line));
  if (todo !== -1) evidence.push({ source: file.source, line: todo + 1,
    anchor: file.text.split(/\r?\n/)[todo].trim(), value: 'open' });
  return evidence.filter(item => OPEN_REVISIONS.test(item.value) || CLOSED_REVISIONS.test(item.value))
    .map(({ value, anchor, ...item }) => ({ ...item, anchor: anchor.slice(0, 500), open: OPEN_REVISIONS.test(value) }));
}

function reviewEvidence(state, drafts, reviews, term, inspectionComplete = true) {
  const written = new Set(drafts.map(item => item.unit));
  const inspected = new Map();
  for (const file of reviews) {
    const entry = inspected.get(file.unit) ?? { reviews: [], evidence: [] };
    entry.reviews.push(file.source);
    entry.evidence.push(...reviewSignals(file));
    inspected.set(file.unit, entry);
  }
  const coverage = [...written].sort((a, b) => a - b);
  const reviewCoverage = {
    reviewedUnits: coverage.filter(unit => inspected.has(unit)),
    missingUnits: inspectionComplete ? coverage.filter(unit => !inspected.has(unit)) : [],
    inspectionComplete,
    ...(!inspectionComplete && { unverifiedUnits: coverage.filter(unit => !inspected.has(unit)) }),
  };

  const stateFields = fields(state, 'Open revisions');
  const stateValue = stateFields[0]?.value || '';
  const stateNone = CLOSED_REVISIONS.test(stateValue);
  const named = new Set(referencedUnits(stateValue, term));
  const ambiguousState = stateFields.length > 1 || stateValue.length > 500
    || (stateFields.length > 0 && !stateNone && (!named.size || /\b(?:resolved|closed|deferred|submitted)\b/i.test(stateValue)));
  const reportsOpen = [...inspected].filter(([, entry]) => entry.evidence.some(item => item.open)).map(([unit]) => unit);
  const units = [...new Set([...named, ...reportsOpen])].map(unit => {
    const { reviews, evidence } = inspected.get(unit) ?? { reviews: [], evidence: [] };
    const disagrees = evidence.some(item => !item.open) || (stateNone && reportsOpen.includes(unit));
    const status = !ambiguousState && !disagrees && written.has(unit) && reviews.length ? 'pending' : 'unverified';
    return { unit, status, reviews, evidence: evidence.map(({ open, ...reference }) => reference) };
  });
  let status = 'unverified';
  if (!ambiguousState && inspectionComplete && units.every(item => item.status === 'pending')) {
    if (units.length) status = 'pending';
    else if (stateNone) status = 'none';
  }
  const stateReference = stateFields[0];
  return { reviewCoverage, openRevisions: {
    status,
    state: stateReference ? { source: stateReference.source, line: stateReference.line, anchor: stateReference.anchor.slice(0, 500) } : null,
    units,
  } };
}

function draftFingerprint(drafts) {
  return digest(JSON.stringify(drafts.map(file => [file.source, file.digest])));
}

function activityLog(history, state) {
  const actions = [];
  for (const line of history?.text.split(/\r?\n/).reverse() ?? []) {
    const [date, command, ...fields] = line.split(' | ');
    const timestamp = Date.parse(date);
    if (!Number.isFinite(timestamp) || !/^scr:[a-z]+(?:-[a-z]+)*$/.test(command ?? '')) continue;
    const value = key => fields.find(field => field.startsWith(key + '='))?.slice(key.length + 1);
    const outcome = value('outcome');
    if (!outcome) continue;
    const files = value('files')?.split(',').map(file => file.trim()).filter(file => text(file, 500)) ?? [];
    const receipts = fields.flatMap((field, index) => {
      if (!field.startsWith('file=') || !fields[index + 1]?.startsWith('sha256=')) return [];
      return [{ file: field.slice(5), digest: fields[index + 1].slice(7) }];
    });
    actions.push({ timestamp, command: command.slice(4), unit: Number(value('unit')) || null,
      files, receipts, outcome, source: history.source });
  }
  for (const line of state?.text.split(/\r?\n/) ?? []) {
    const [date, command, unit, outcome] = line.trim().split('|').slice(1).map(cell => cell.trim());
    const timestamp = Date.parse(date);
    if (!Number.isFinite(timestamp) || !command || !outcome) continue;
    const number = unit.match(/\d+/)?.[0];
    actions.push({ timestamp, command, unit: Number(number) || null, outcome, source: state.source });
  }
  return actions.sort((a, b) => b.timestamp - a.timestamp);
}

function handoff(context, state, latestChange, drafts, truncated) {
  const source = context ?? state;
  const stamp = Date.parse(field(source, context ? 'Updated' : 'Last session ended'));
  const detail = context ? null : field(state, 'Resume context');
  if (!Number.isFinite(stamp) || (!context && !detail)) return { status: 'missing', source: source?.source ?? null };
  const expected = field(source, 'Draft fingerprint');
  if (stamp < latestChange || (MANUSCRIPT_DIGEST.test(expected) && !truncated && expected !== draftFingerprint(drafts))) {
    return { status: 'stale', source: source.source, timestamp: stamp };
  }
  return { status: MANUSCRIPT_DIGEST.test(expected) && !truncated ? 'fresh' : 'unverified', source: source.source, timestamp: stamp, detail };
}

function recentDrafts(drafts, action) {
  const scoped = action?.unit ? drafts.filter(file => file.unit === action.unit) : drafts;
  const named = new Set(action?.files ?? []);
  const subjects = scoped.filter(file => named.has(file.source) || named.has(path.posix.basename(file.source)));
  const receipts = action?.receipts ?? [];
  const evidence = new Map(scoped.map(file => [file.source, file]));
  const verified = receipts.map(receipt => {
    const file = evidence.get(receipt.file);
    return file?.digest === receipt.digest ? file : null;
  });
  const complete = verified.every(Boolean) && new Set(verified).size === receipts.length
    && (!named.size || (subjects.length === named.size && subjects.length === verified.length
      && subjects.every(file => verified.includes(file))));
  return { verified: complete ? verified : [], recorded: named.size ? subjects : action?.unit ? scoped : [] };
}

function passages(sources, topic, perSource = 3, limit = 16) {
  const result = [];
  const match = topic ? topic.toLowerCase() : null;
  for (const file of sources) {
    const lines = file.text.split(/\r?\n/);
    let used = 0;
    for (const [index, original] of lines.entries()) {
      if (used >= perSource || result.length >= limit) break;
      const line = original.trim();
      if (line.length < 3 || /^\|?[\s|:-]+$/.test(line) || (match && !line.toLowerCase().includes(match))) continue;
      const offset = match ? Math.max(0, line.toLowerCase().indexOf(match) - 60) : 0;
      result.push({ source: file.source, unit: file.unit ?? null, line: index + 1, anchor: line.slice(offset, offset + 240) });
      used += 1;
    }
  }
  return result;
}

function linkedSeries(root, scope, books) {
  if (!scope.config.series || !Array.isArray(books)) return [];
  if (books.length > 100) throw new Error('Series exceeds the linked book budget.');
  return books.flatMap(book => {
    if (!book || !isShellSafeSlug(book.slug) || !text(book.title, 180) || !Number.isSafeInteger(book.book_number)
        || book.book_number < 1 || !text(book.path, 1024) || !path.isAbsolute(book.path)) return [];
    let available = false;
    try {
      const linked = rootFor(book.path);
      if (linked === root) return [];
      const config = identity(linked, 'canon').config;
      available = config.slug === book.slug && config.series === scope.config.series && config.book_number === book.book_number;
    } catch {
      // Listed members may be offline or have moved.
    }
    return [{ title: book.title, slug: book.slug, bookNumber: book.book_number, available }];
  });
}

function nextAction(scan, state, drafts, plans, openRevisions, inspectionComplete) {
  const written = new Set(drafts.map(item => item.unit));
  const pendingPlan = plans.find(item => !written.has(item.unit));
  if (pendingPlan) return { command: 'draft', unit: pendingPlan.unit, source: pendingPlan.source };
  if (!drafts.length) return { command: scan?.source ? 'discuss' : 'scan', unit: null, source: scan?.source ?? null };
  if (openRevisions.status === 'pending') {
    const firstPending = openRevisions.units[0];
    return { command: 'editor-review', unit: firstPending.unit,
      source: firstPending.evidence[0]?.source ?? firstPending.reviews[0] };
  }
  if (inspectionComplete && openRevisions.status === 'unverified' && (openRevisions.units.length || openRevisions.state)) {
    return { command: 'scan', unit: null, source: state?.source ?? null };
  }
  return { command: 'next', unit: null, source: state?.source ?? null };
}

function readOnlyReader(root, options, collection) {
  const drafts = collection.sources.filter(item => item.unit <= options.asOf);
  return {
    view: options.view, cutoff: options.asOf,
    drafts: drafts.map(describe),
    passages: passages(drafts, options.topic, 4, 24),
    gaps: collection.truncated || collection.incomplete || !drafts.some(item => item.unit === options.asOf)
      ? ['The reading cutoff has limited draft coverage.'] : [],
  };
}

function catchUp(manuscriptDir, options = {}) {
  const root = rootFor(manuscriptDir);
  const view = options.view === 'default' ? 'brief' : options.view ?? 'brief';
  if (!VIEWS.has(view)) throw new Error('Unknown Catch Up view.');
  if (options.asOf !== undefined && (!Number.isSafeInteger(options.asOf) || options.asOf < 1)) {
    throw new Error('Invalid reading cutoff.');
  }
  if (options.topic !== undefined && !text(options.topic, 160)) throw new Error('Invalid recap topic.');
  const collection = collect(root, 'drafts/body', DRAFT, 120, options.asOf);
  if (options.asOf !== undefined) return readOnlyReader(root, { ...options, view }, collection);

  const scope = identity(root, options.track);
  const state = readSource(root, 'STATE.md');
  const context = readSource(root, 'CONTEXT.md');
  const history = readSource(root, 'HISTORY.log');
  const progress = readSource(root, 'PROGRESS.md');
  const work = readSource(root, 'WORK.md');
  const record = readSource(root, 'RECORD.md');
  const lookup = files => files.map(file => readSource(root, file)).filter(Boolean);
  const drafts = collection.sources;
  const plans = collect(root, 'plans', PLAN);
  const { sources: reviews, gaps: reviewGaps } = collectReviews(root);
  const term = scope.config.command_unit || 'unit';
  const { reviewCoverage, openRevisions } = reviewEvidence(state, drafts, reviews, term,
    !reviewGaps.length && !collection.truncated && !collection.incomplete);
  const actions = activityLog(history, state);
  const recordedDraft = actions.find(action => DRAFT_COMMAND.test(action.command) && DRAFT_SUCCESS.test(action.outcome));
  const recent = recentDrafts(drafts, recordedDraft);
  const prioritized = recent.verified.length ? recent.verified : recent.recorded;
  const prioritizedSources = new Set(prioritized.map(file => file.source));
  const relevantDrafts = [...prioritized, ...drafts.slice().reverse().filter(file => !prioritizedSources.has(file.source))];
  const latestChange = actions.find(action => !HANDOFF_COMMANDS.has(action.command.replace(/^scr:/, '')))?.timestamp ?? 0;
  const checkpoint = handoff(context, state, latestChange, drafts, collection.truncated || collection.incomplete);
  const gaps = [...reviewGaps];
  if (openRevisions.status === 'unverified') gaps.push('Check workflow state and the ordinary reviews to verify pending revisions.');
  if (!state) gaps.push('Workflow state is missing. Use a read-only scan to confirm the baseline.');
  if (checkpoint.status === 'stale') gaps.push('The saved handoff differs from current evidence. Use a read-only scan for a fuller comparison.');
  if (checkpoint.status === 'missing') gaps.push('No saved handoff is available.');
  if (checkpoint.status === 'unverified') gaps.push('The saved handoff has no verified draft fingerprint.');
  if (!recent.verified.length && drafts.length) gaps.push('The last meaningful draft change is unverified.');
  if (collection.truncated || plans.truncated) gaps.push('The evidence budget was reached.');
  if (collection.incomplete || plans.incomplete) gaps.push('A draft or plan disappeared during inspection.');
  if (!history && (view === 'deep' || view === 'changes')) gaps.push('No history log is available to establish change history.');
  let decisions = [];
  let attention = [];
  try {
    decisions = readDecisions(root, { track: scope.track });
    const current = inspect(root, { track: scope.track, findings: options.findings });
    const cached = readAttention(root, { track: scope.track })?.items ?? [];
    const matched = new Map(cached.concat(current.items).map(item => [item.id, item]));
    attention = [...matched.values()];
    gaps.push(...current.gaps.filter(gap => /Council|editorial/.test(gap)));
  } catch (error) {
    gaps.push('Editorial evidence needs verification. ' + error.message);
  }
  const intent = plans.sources.filter(item => !drafts.some(draft => draft.unit === item.unit));
  const concerns = attention.filter(item => item.status === 'open').slice(0, 3);
  const recordedPromises = recordPromises(record);
  const selections = {
    brief: () => [checkpoint.status === 'fresh' ? context ?? state : null,
      ...relevantDrafts.slice(0, 2), ...intent.slice(0, 1), ...reviews.slice(0, 2)].filter(Boolean),
    deep: () => [...relevantDrafts.slice(0, 4), ...intent.slice(0, 2), ...lookup(CONTEXT), ...lookup(CAST), ...reviews,
      ...[state, history, progress, checkpoint.status === 'fresh' ? context : null].filter(Boolean)],
    story: () => [...drafts, ...intent, ...lookup(['OUTLINE.md', 'PLOT-GRAPH.md', 'THEOLOGICAL-ARC.md'])],
    characters: () => [...lookup(CAST), ...drafts, ...intent],
    threads: () => [...[record].filter(Boolean), ...lookup(['SEEDS.md', 'THEMES.md', 'QUESTIONS.md']),
      ...sections(root, 'threads', /\.md$/i)],
    decisions: () => decisions.flatMap(item => {
      try {
        const source = readSource(root, item.source);
        return source && source.text.includes(item.anchor) ? [source] : [];
      } catch {
        return [];
      }
    }),
    changes: () => [history, progress, state, ...relevantDrafts].filter(Boolean),
    editorial: () => [...reviews, ...sections(root, 'notes', /\.md$/i)],
    series: () => [],
  };
  return {
    work: scope.work, track: scope.track, term,
    view, cutoff: null, handoff: checkpoint, gaps, drafts: drafts.map(describe),
    lastDraftEdit: recent.verified.length ? describe(recent.verified[0]) : null,
    lastDraftEdits: recent.verified.map(describe), lastRecordedDraft: recordedDraft ?? null, intent: intent.map(describe),
    reviews: reviews.map(describe), reviewCoverage, openRevisions, concerns, decisions,
    editorial: view === 'editorial' || view === 'deep' ? attention : [],
    promises: recordedPromises,
    passages: passages(selections[view](), options.topic, view === 'deep' ? 4 : 3, view === 'deep' ? 40 : 18),
    series: view === 'series' && !options.topic ? linkedSeries(root, scope, options.linkedBooks) : [],
    next: nextAction(work, state, drafts, plans.sources, openRevisions, reviewCoverage.inspectionComplete),
  };
}

function checkpointFingerprint(manuscriptDir) {
  const root = rootFor(manuscriptDir);
  const { sources, truncated, incomplete } = collect(root, 'drafts/body', DRAFT);
  if (truncated || incomplete || !sources.length || sources.some(file => !file.text.trim())) return { fingerprint: null };
  const state = readSource(root, 'STATE.md');
  const history = readSource(root, 'HISTORY.log');
  const declared = /^\d+/.exec(field(state, 'Units drafted') ?? '')?.[0];
  const units = new Set(sources.map(file => file.unit));
  if (Number(declared) > units.size) return { fingerprint: null };
  const latestPerUnit = new Map();
  for (const action of activityLog(history, state)) {
    if (action.unit && !latestPerUnit.has(action.unit) && DRAFT_COMMAND.test(action.command)
        && DRAFT_SUCCESS.test(action.outcome)) latestPerUnit.set(action.unit, action);
  }
  if ([...latestPerUnit.keys()].some(unit => !units.has(unit))) return { fingerprint: null };
  const second = collect(root, 'drafts/body', DRAFT);
  const fingerprint = draftFingerprint(sources);
  return { fingerprint: second.truncated || second.incomplete || draftFingerprint(second.sources) !== fingerprint ? null : fingerprint };
}

module.exports = { catchUp, draftFingerprint, checkpointFingerprint, collectReviews, reviewEvidence, REVIEW, LEGACY_REVIEW };

if (require.main === module) runCli(new Map([['recap', catchUp], ['draft-fingerprint', checkpointFingerprint]]));
