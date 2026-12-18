const fs = require('fs');
const path = require('path');

const DEFAULT_FIXTURE_PATH = path.join(__dirname, '..', 'data', 'proof', 'voice-dna', 'eval-fixtures.json');

function normalizeText(text) {
  return String(text || '').toLowerCase();
}

function countMatches(text, patterns) {
  const haystack = normalizeText(text);
  return (patterns || []).filter((pattern) => haystack.includes(String(pattern).toLowerCase())).length;
}

function evaluateVoiceSample(sampleText, fixture) {
  const markerHits = countMatches(sampleText, fixture.required_markers);
  const forbiddenHits = countMatches(sampleText, fixture.forbidden_patterns);
  const pass = markerHits >= fixture.min_markers && forbiddenHits <= fixture.max_forbidden;

  return {
    id: fixture.id,
    sample: fixture.sample,
    expectedPass: fixture.expected_pass,
    pass,
    markerHits,
    requiredMarkers: fixture.required_markers.length,
    minMarkers: fixture.min_markers,
    forbiddenHits,
    maxForbidden: fixture.max_forbidden,
    modelTierNotes: fixture.model_tier_notes || [],
  };
}

function loadVoiceEvalFixtures(fixturePath = DEFAULT_FIXTURE_PATH) {
  return JSON.parse(fs.readFileSync(fixturePath, 'utf8'));
}

function runVoiceDnaEval(options = {}) {
  const fixturePath = options.fixturePath || DEFAULT_FIXTURE_PATH;
  const rootDir = options.rootDir || path.dirname(fixturePath);
  const data = loadVoiceEvalFixtures(fixturePath);
  const results = data.fixtures.map((fixture) => {
    const samplePath = path.join(rootDir, fixture.sample);
    return evaluateVoiceSample(fs.readFileSync(samplePath, 'utf8'), fixture);
  });

  return {
    version: data.version,
    fixtureCount: results.length,
    ok: results.every((result) => result.pass === result.expectedPass),
    results,
  };
}

module.exports = {
  DEFAULT_FIXTURE_PATH,
  countMatches,
  evaluateVoiceSample,
  loadVoiceEvalFixtures,
  runVoiceDnaEval,
};

// Local, opt-in evaluation only. Keep the answer key away from readers.
function blindSamples(versions, { consent, heldOut, priorExamples = [] }) {
  if (consent !== true || heldOut !== true) throw new Error('Require consent and held-out samples.');
  const names = ['baseline', 'candidate', 'unguided'];
  for (const name of names) {
    const sample = versions[name];
    if (typeof sample !== 'string' || !sample.trim()) throw new Error('Missing sample.');
    if (priorExamples.some(text => text.trim() && sample.includes(text.trim()))) {
      throw new Error('Sample contains a known example.');
    }
  }
  const { randomInt } = require('node:crypto');
  for (let i = names.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [names[i], names[j]] = [names[j], names[i]];
  }
  const key = Object.fromEntries(names.map((name, i) => ['ABC'[i], name]));
  return { key, handout: { A: versions[key.A], B: versions[key.B], C: versions[key.C] } };
}

function revisionMeasures(draft, revision, { writerApproved, attribution, locale }) {
  if (writerApproved !== true || attribution !== 'writer') return { excluded: true, reason: 'attribution' };
  const segmenter = new Intl.Segmenter(locale, { granularity: 'word' });
  const words = text => Array.from(segmenter.segment(text)).filter(word => word.isWordLike).map(word => word.segment);
  const a = words(draft);
  const b = words(revision);
  if (a.length * b.length > 16_000_000) throw new Error('Measure a smaller pair of aligned passages.');

  // Exact longest common subsequence in one row, with a multiset overlap
  // ceiling to flag reorderings that are invisible in word counts alone.
  const row = new Uint32Array(b.length + 1);
  const available = new Map();
  for (const word of b) available.set(word, (available.get(word) || 0) + 1);
  let common = 0;
  for (const word of a) {
    if (available.get(word)) {
      common++;
      available.set(word, available.get(word) - 1);
    }
    let diagonal = 0;
    for (let j = 1; j <= b.length; j++) {
      const previous = row[j];
      row[j] = word === b[j - 1] ? diagonal + 1 : Math.max(previous, row[j - 1]);
      diagonal = previous;
    }
  }
  const aligned = row[b.length];
  return {
    original: a.length, aligned, retention: a.length ? aligned / a.length : null,
    cuts: a.length - aligned, insertions: b.length - aligned, possibleMove: common > aligned,
  };
}

function summarizeReaders(rows) {
  const counts = () => ({ candidate: 0, baseline: 0, tie: 0, unsure: 0 });
  const families = new Map();
  for (const row of rows) {
    if (typeof row.family !== 'string' || !row.family.trim()) throw new Error('Missing work family.');
    const family = families.get(row.family) || { voice: counts(), usefulness: counts(), critical: 0, unchecked: 0 };
    for (const dimension of ['voice', 'usefulness']) {
      if (!Object.hasOwn(family[dimension], row[dimension])) throw new Error('Missing or invalid reader choice.');
      family[dimension][row[dimension]]++;
    }
    if (Number.isSafeInteger(row.critical) && row.critical >= 0) family.critical += row.critical;
    else family.unchecked++;
    families.set(row.family, family);
  }
  return Object.fromEntries(families);
}

Object.assign(module.exports, { blindSamples, revisionMeasures, summarizeReaders });
