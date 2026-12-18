'use strict';

const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { assessVoice, inspectGuide } = require('../lib/voice-profiles');

const guide = `# My guide

Keep the shop talk precise.
Work the pronouns hard.
Follow the hand before the eye.
End when the bell rings.
Use fragments in panic.
Let the apprentice finish a thought.
Keep dialect in the dialogue.
Use one image at a time.
`;

test('voice bands at the boundaries and the old default threshold', () => {
  for (const [score, band, pause, reasons] of [
    [0, 'attention', true, ['score-below-75', 'drift-above-threshold']],
    [70, 'attention', true, ['score-below-75']],
    [74, 'attention', true, ['score-below-75']],
    [75, 'warn', false, []],
    [89, 'warn', false, []],
    [90, 'pass', false, []],
    [100, 'pass', false, []],
  ]) {
    assert.deepEqual(assessVoice(score), {
      score, band, pause, reasons, drift: (100 - score) / 100, threshold: 0.3,
    });
  }
});

test('a strict threshold can pause a warning or pass without changing its band', () => {
  for (const [score, threshold, band] of [[85, 0.14, 'warn'], [99, 0, 'pass']]) {
    assert.deepEqual(assessVoice(score, threshold), {
      score, band, pause: true, reasons: ['drift-above-threshold'],
      drift: (100 - score) / 100, threshold,
    });
  }
  assert.equal(assessVoice(85, 0.15).pause, false);
  assert.equal(assessVoice(100, 0).pause, false);
  assert.equal(assessVoice(74, 1).pause, true);
});

test('unavailable or invalid scores yield an unverified result without a substitute score', () => {
  for (const score of [undefined, null, '90', NaN, Infinity, -1, 101]) {
    assert.deepEqual(assessVoice(score), {
      score: null, band: 'unverified', pause: true, reasons: ['comparison-unavailable'],
      drift: null, threshold: 0.3,
    });
  }
});

test('guide preflight distinguishes missing, template, uncalibrated and existing calibrated guides', () => {
  for (const [text, voice, state, calibrated, suggest] of [
    [null, {}, 'missing', false, '/scr:profile-writer'],
    ['# Your guide\nTODO\n', { calibrated: true }, 'template', false, '/scr:profile-writer'],
    [guide, {}, 'profiled-unverified', false, '/scr:voice-test'],
    [guide, { calibrated: true }, 'calibrated', true, null],
  ]) {
    assert.deepEqual(inspectGuide(text, voice), { state, calibrated, suggest });
  }
});

test('installed drafting and voice-check entry points use the shared policy', () => {
  const read = (name) => readFileSync(path.join(__dirname, '..', name), 'utf8');
  for (const name of ['draft', 'voice-check', 'polish', 'cycle', 'autopilot']) {
    const command = read(`commands/scr/${name}.md`);
    assert.match(command, /voice-profiles\.js|voice-dna\.md/);
    assert.doesNotMatch(command, /score below 70|80\+ PASS|below 60 FAIL/i);
  }
  assert.match(read('commands/scr/quick-write.md'), /current conversation context/);
  assert.match(read('agents/drafter.md'), /STYLE-GUIDE\.md.*first/i);
});
