'use strict';

const { randomUUID } = require('node:crypto');
const { blindSamples } = require('../../lib/voice-dna-eval');

const families = ['fiction', 'memoir', 'technical', 'academic', 'poetry', 'translation'];
const variants = ['baseline', 'candidate', 'unguided'];
const labels = ['A', 'B', 'C'];
const pairs = [['candidate', 'baseline'], ['candidate', 'unguided'], ['baseline', 'unguided']];
const dimensions = ['resemblance', 'usefulness'];
const expectedSlots = families.length * 3;

class StudyError extends Error {}

function requireThat(condition, message) {
  if (!condition) throw new StudyError(message);
}

const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const hasText = value => typeof value === 'string' && value.trim().length > 0;
const pseudonym = value => typeof value === 'string' && /^[a-z0-9][a-z0-9_-]{0,63}$/i.test(value);
const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
const normalize = value => value.normalize('NFKC').toLowerCase().trim().replace(/\s+/gu, ' ');

function fields(value, required, optional = []) {
  return record(value) && required.every(name => Object.hasOwn(value, name)) &&
    Object.keys(value).every(name => required.includes(name) || optional.includes(name));
}

function blankSlot(family) {
  return {
    family, writer: null, consent: false, heldOut: false, profileApproved: false,
    profileOwner: null, profileId: null, matched: false, brief: null, settings: null,
    samples: { baseline: null, candidate: null, unguided: null },
  };
}

function template() {
  return { priorExamples: null, slots: families.flatMap(family => Array.from({ length: 3 }, () => blankSlot(family))) };
}

function checkSlots(slots) {
  requireThat(Array.isArray(slots) && slots.length === expectedSlots, 'Require 18 slots.');
  const counts = Object.fromEntries(families.map(family => [family, 0]));
  const writers = new Map();
  for (const slot of slots) {
    requireThat(record(slot) && families.includes(slot.family), 'Invalid work family.');
    requireThat(pseudonym(slot.writer), 'Require a writer pseudonym.');
    const alias = slot.writer.toLowerCase();
    requireThat(!writers.has(alias) || writers.get(alias) === slot.writer, 'Use consistent writer pseudonyms.');
    writers.set(alias, slot.writer);
    counts[slot.family]++;
  }
  requireThat(writers.size >= 3, 'Require at least three writers.');
  requireThat(Object.values(counts).every(count => count === 3), 'Require three slots per family.');
}

function checkSettings(settings) {
  requireThat(fields(settings, ['host', 'model', 'parameters']) && hasText(settings.host) &&
    hasText(settings.model) && record(settings.parameters), 'Require shared host, model and settings.');
}

function checkPassage(passage, examples, seen) {
  const variantHeading = /^[\t #>*_`-]*(?:baseline|candidate|unguided)[\t *_`]*(?:[:=]|$)/im;
  requireThat(!variantHeading.test(passage.normalize('NFKC')), 'Remove variant labels from reader text.');
  const text = normalize(passage);
  requireThat(!seen.has(text), 'Duplicate brief or sample.');
  requireThat(!examples.some(example => text.includes(example) || example.includes(text)),
    'Brief or sample overlaps a known example.');
  seen.add(text);
}

function prepare(input) {
  requireThat(fields(input, ['priorExamples', 'slots']), 'Require slots and prior examples.');
  const { priorExamples, slots } = input;
  requireThat(Array.isArray(priorExamples) && priorExamples.every(hasText), 'Provide a prior examples array.');
  checkSlots(slots);
  const examples = priorExamples.map(normalize);
  const roundId = randomUUID();
  const entries = [];
  const handouts = [];
  const seen = new Set();
  const owners = new Map();
  for (const slot of slots) {
    const { family, writer, profileId, brief, settings, samples } = slot;
    requireThat(fields(slot, Object.keys(blankSlot(family))), 'Invalid slot fields.');
    requireThat(slot.consent === true && slot.heldOut === true, 'Require consent and held-out material.');
    requireThat(slot.profileApproved === true && slot.profileOwner === writer && hasText(profileId),
      'Require the writer\'s approved profile.');
    const profile = normalize(profileId);
    requireThat(!owners.has(profile) || owners.get(profile) === writer, 'Conflicting profile owner.');
    owners.set(profile, writer);
    checkSettings(settings);
    requireThat(slot.matched === true && hasText(brief), 'Require a matched, non-empty brief.');
    requireThat(fields(samples, variants) && Object.values(samples).every(hasText), 'Require three non-empty samples.');
    for (const passage of [brief, ...Object.values(samples)]) checkPassage(passage, examples, seen);

    const blinded = blindSamples(samples, { consent: slot.consent, heldOut: slot.heldOut, priorExamples });
    const handoutId = randomUUID();
    entries.push({ handoutId, family, writer, profileId, settings, labels: blinded.key });
    handouts.push({ roundId, handoutId, brief, samples: blinded.handout });
  }
  return { key: { roundId, entries }, handouts };
}

function indexKey(key, roundId) {
  requireThat(fields(key, ['roundId', 'entries']) && uuid(roundId) && key.roundId === roundId,
    'Invalid or mismatched key round.');
  checkSlots(key.entries);
  const entries = new Map();
  for (const entry of key.entries) {
    requireThat(fields(entry, ['handoutId', 'family', 'writer', 'profileId', 'settings', 'labels']) &&
      hasText(entry.profileId) && uuid(entry.handoutId), 'Invalid key entry or handout ID.');
    checkSettings(entry.settings);
    requireThat(fields(entry.labels, labels) && variants.every(name => Object.values(entry.labels).includes(name)),
      'Invalid key labels.');
    requireThat(!entries.has(entry.handoutId), 'Duplicate key handout ID.');
    entries.set(entry.handoutId, entry);
  }
  return entries;
}

function ranks(ranking, key) {
  if (ranking === 'unsure') return null;
  requireThat(Array.isArray(ranking) && ranking.length <= labels.length && ranking.every(group =>
    Array.isArray(group) && group.length > 0 && group.length <= labels.length), 'Invalid ranking groups.');
  const votes = ranking.flat();
  requireThat(votes.length === labels.length && labels.every(label => votes.includes(label)),
    'Each ranking must contain A, B and C once.');
  return Object.fromEntries(ranking.flatMap((group, index) => group.map(label => [key[label], index])));
}

function indexBallots(ballots, entries, roundId) {
  const common = ['roundId', 'handoutId', 'role'];
  const writer = new Map();
  const secondary = new Map();
  requireThat(Array.isArray(ballots) && ballots.length <= entries.size * 2, 'Invalid ballot list.');
  for (const ballot of ballots) {
    requireThat(record(ballot) && ballot.roundId === roundId, 'Invalid or mismatched ballot round.');
    const entry = entries.get(ballot.handoutId);
    requireThat(entry, 'Unknown ballot handout ID.');
    requireThat(ballot.role === 'writer' || ballot.role === 'secondary', 'Invalid ballot role.');
    const votes = ballot.role === 'writer' ? writer : secondary;
    requireThat(!votes.has(ballot.handoutId), 'Duplicate ballot for this handout and role.');
    if (ballot.role === 'writer') {
      requireThat(fields(ballot, [...common, ...dimensions], ['preserve']) &&
        (!Object.hasOwn(ballot, 'preserve') || hasText(ballot.preserve)), 'Invalid writer ballot.');
      votes.set(ballot.handoutId, Object.fromEntries(dimensions.map(name => [name, ranks(ballot[name], entry.labels)])));
    } else {
      requireThat(fields(ballot, [...common, 'critical']) && (ballot.critical === null ||
        (Number.isSafeInteger(ballot.critical) && ballot.critical >= 0)), 'Invalid critical count.');
      votes.set(ballot.handoutId, ballot.critical);
    }
  }
  return { writer, secondary };
}

function counts() {
  const pairCounts = () => Object.fromEntries(pairs.map(pair => [pair.join(':'), { first: 0, second: 0, tie: 0, unsure: 0 }]));
  return {
    slots: 0, writer: { received: 0, missing: 0 }, secondary: { received: 0, missing: 0 },
    critical: { unresolved: 0, missing: 0 }, resemblance: pairCounts(), usefulness: pairCounts(),
  };
}

function countSlot(group, ranking, secondaryReceived, critical) {
  group.slots++;
  group.writer[ranking ? 'received' : 'missing']++;
  group.secondary[secondaryReceived ? 'received' : 'missing']++;
  if (critical == null) group.critical.missing++;
  else {
    group.critical.unresolved += critical;
    requireThat(Number.isSafeInteger(group.critical.unresolved), 'Critical count total is too large.');
  }
  if (!ranking) return;
  for (const dimension of dimensions) {
    const order = ranking[dimension];
    for (const [first, second] of pairs) {
      let outcome = 'unsure';
      if (order) {
        if (order[first] === order[second]) outcome = 'tie';
        else outcome = order[first] < order[second] ? 'first' : 'second';
      }
      group[dimension][`${first}:${second}`][outcome]++;
    }
  }
}

function tally(input) {
  requireThat(fields(input, ['roundId', 'key', 'ballots']), 'Require a round, key and ballots.');
  const entries = indexKey(input.key, input.roundId);
  const { writer, secondary } = indexBallots(input.ballots, entries, input.roundId);
  const overall = counts();
  const byFamily = Object.fromEntries(families.map(family => [family, counts()]));
  const byWriter = new Map();
  for (const [id, entry] of entries) {
    if (!byWriter.has(entry.writer)) byWriter.set(entry.writer, counts());
    for (const group of [overall, byFamily[entry.family], byWriter.get(entry.writer)]) {
      countSlot(group, writer.get(id), secondary.has(id), secondary.get(id));
    }
  }
  return { overall, byFamily, byWriter: Object.fromEntries(byWriter) };
}

async function readInput() {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of process.stdin) {
    bytes += chunk.length;
    requireThat(bytes <= 8 * 1024 * 1024, 'Input exceeds 8 MiB.');
    chunks.push(chunk);
  }
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
  } catch {
    throw new StudyError('Expected one valid UTF-8 JSON input.');
  }
}

async function main() {
  const [mode, ...extra] = process.argv.slice(2);
  requireThat(extra.length === 0 && ['template', 'prepare', 'tally'].includes(mode), 'Use template, prepare or tally.');
  const result = mode === 'template' ? template() : (mode === 'prepare' ? prepare : tally)(await readInput());
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
}

main().catch(error => {
  process.stderr.write(`${error instanceof StudyError ? error.message : 'Reader study failed.'}\n`);
  process.exitCode = 1;
});
