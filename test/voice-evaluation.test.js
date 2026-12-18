'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { blindSamples, revisionMeasures, summarizeReaders } = require('../lib/voice-dna-eval');

test('blind assignments separate the key, require permission and reject reused material', () => {
  const versions = { baseline: 'The light.', candidate: 'The door.', unguided: 'The clock.' };
  assert.throws(() => blindSamples(versions, {}), /consent/);
  const settings = { consent: true, heldOut: true, priorExamples: ['A room.'] };
  assert.throws(() => blindSamples({ ...versions, baseline: 'A room.' }, settings), /example/);
  const { handout, key } = blindSamples(versions, settings);
  assert.deepEqual(Object.keys(handout), ['A', 'B', 'C']);
  assert.deepEqual(Object.values(key).sort(), ['baseline', 'candidate', 'unguided']);
  for (const label of Object.keys(key)) assert.equal(handout[label], versions[key[label]]);
});

test('retention counts aligned words once and flags possible movement, missing attribution and empty drafts', () => {
  const settings = { writerApproved: true, attribution: 'writer', locale: 'en' };
  assert.equal(revisionMeasures('a', 'a', {}).excluded, true);
  assert.equal(revisionMeasures('a', 'a', { ...settings, attribution: 'unknown' }).excluded, true);
  assert.equal(revisionMeasures('', 'a', settings).retention, null);
  const result = revisionMeasures('wait here wait now', 'wait now wait later', settings);
  assert.equal(result.retention, 0.5);
  assert.equal(result.cuts, 2);
  assert.equal(result.insertions, 2);
  assert.equal(result.possibleMove, true);
  assert.equal(revisionMeasures('海の光', '海の光', { ...settings, locale: 'ja' }).retention, 1);
});

test('a tie and an unsure reader are separate, with no inferred voice or translation verdict', () => {
  const results = summarizeReaders([
    { family: 'fiction', voice: 'candidate', usefulness: 'tie', critical: 0 },
    { family: 'translation', voice: 'baseline', usefulness: 'candidate', critical: 1 },
    { family: 'fiction', voice: 'unsure', usefulness: 'baseline' },
  ]);
  assert.deepEqual(results.fiction.voice, { candidate: 1, baseline: 0, tie: 0, unsure: 1 });
  assert.equal(results.fiction.usefulness.tie, 1);
  assert.equal(results.fiction.unchecked, 1);
  assert.equal(results.translation.critical, 1);
  assert.equal(results.translation.voice.baseline, 1);
  assert.deepEqual(Object.keys(summarizeReaders([])), []);
});
