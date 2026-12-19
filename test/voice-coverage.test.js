'use strict';

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const helper = path.resolve(__dirname, '../lib/voice-profiles.js');
const GUIDE = Array.from({ length: 8 }, (_, i) => `Use plain language in situation ${i}.`).join('\n');
const A = { file: 'drafts/body/1a-DRAFT.md', text: '# Scene A\n\nAt this juncture, I stood still.\nThe bell rang once.\n' };
const B = { file: 'drafts/body/1-B-DRAFT.md', text: '# Scene B\n\nI shut the door softly.\nThe latch caught.\n' };

function fixture(t) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'scriveno-voice-coverage-'));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  function write(file, text) {
    const target = path.join(cwd, '.manuscript', file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, text);
  }
  function call(args, input) {
    const result = spawnSync(process.execPath, [helper, ...args], {
      cwd, input: JSON.stringify(input), encoding: 'utf8', timeout: 5000,
    });
    assert.ifError(result.error);
    return result;
  }
  function scope(unit = '1') {
    const result = call(['review-scope', unit]);
    assert.equal(result.status, 0, result.stderr);
    return JSON.parse(result.stdout);
  }
  function accept(snapshot, evidence, unit = '1') {
    return call(['review-result', unit, snapshot.revision], evidence);
  }
  write('STYLE-GUIDE.md', GUIDE);
  return { cwd, write, call, scope, accept };
}

function chapter(write) {
  write('plans/1-B-PLAN.md', 'Shut the door.');
  write('plans/1-A-PLAN.md', 'Stand still.');
  write('1-C-PLAN.md', 'Old plan replaced by the new plan set.');
  write(A.file, A.text);
}

function reviewed(revision) {
  return {
    revision,
    score: 86,
    scenes: [
      { file: A.file, opening: 'At this juncture,', closing: 'bell rang once.', observation: 'An abrupt shift to formal diction opens A.' },
      { file: B.file, opening: 'I shut the door', closing: 'latch caught.', observation: 'Concrete verbs carry the action.' },
    ],
  };
}

test('a resumed chapter resolves every planned scene in order, with unchanged text', (t) => {
  const { write, call, scope, accept } = fixture(t);
  chapter(write);
  const partial = call(['review-scope', '1']);
  assert.equal(partial.status, 1);
  assert.match(partial.stderr, /missing draft.*B/i);
  assert.equal(partial.stdout, '');

  write(B.file, B.text);
  write('drafts/body/10-A-DRAFT.md', 'This is a different unit.');
  const snapshot = scope();
  assert.deepEqual(snapshot.guide, { file: 'STYLE-GUIDE.md', text: GUIDE });
  assert.deepEqual(snapshot.drafts, [A, B]);
  const evidence = reviewed(snapshot.revision);
  const result = accept(snapshot, evidence);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {
    ...evidence, band: 'warn', pause: false, reasons: [], drift: 0.14, threshold: 0.3,
    legacyPlanMatches: [], legacyShadowDrafts: [],
  });
  write('config.json', JSON.stringify({ voice: { drift_threshold: 0.1 } }));
  const paused = accept(snapshot, evidence);
  assert.equal(paused.status, 0, paused.stderr);
  assert.deepEqual(JSON.parse(paused.stdout), {
    ...evidence, band: 'warn', pause: true, reasons: ['drift-above-threshold'], drift: 0.14, threshold: 0.1,
    legacyPlanMatches: [], legacyShadowDrafts: [],
  });
});

test('rejects incomplete, reordered, extra, repeated, changed-scope and malformed evidence', (t) => {
  const { write, scope, accept } = fixture(t);
  chapter(write);
  write(B.file, B.text);
  const snapshot = scope();
  const evidence = reviewed(snapshot.revision);
  const [a, b] = evidence.scenes;
  const invalidA = /Invalid review evidence for drafts\/body\/1a-DRAFT\.md/;
  const invalidB = /Invalid review evidence for drafts\/body\/1-B-DRAFT\.md/;
  const rowCount = /one evidence row per draft/;
  const score = /score must be a number from 0 to 100/;
  for (const [corrupt, reason] of [
    [{ scenes: [b] }, rowCount], [{ scenes: [b, a] }, invalidA],
    [{ scenes: [a, a] }, invalidB], [{ scenes: [a, b, a] }, rowCount],
    [{ scenes: [a, { ...b, file: 'drafts/body/1-C-DRAFT.md' }] }, invalidB],
    [{ scenes: [a, { ...b, opening: b.closing }] }, invalidB],
    [{ scenes: [a, { ...b, closing: 'Unseen final line.' }] }, invalidB],
    [{ scenes: [a, { ...b, observation: ' ' }] }, invalidB],
    [{ scenes: [a, null] }, invalidB], [{ scenes: 'A, B' }, rowCount],
    [{ score: '86' }, score], [{ score: 101 }, score],
    [{ observation: 'Unexpected extra field' }, /Invalid voice review result fields/],
  ]) {
    const result = accept(snapshot, { ...evidence, ...corrupt });
    assert.equal(result.status, 1, JSON.stringify(corrupt));
    assert.equal(result.stdout, '');
    assert.match(result.stderr, reason);
  }
  for (const [file, original] of [
    ['STYLE-GUIDE.md', GUIDE], ['plans/1-A-PLAN.md', 'Stand still.'], [A.file, A.text],
  ]) {
    write(file, original + '\nChanged.\n');
    const result = accept(snapshot, evidence);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /scope changed/i);
    write(file, original);
  }
  write('drafts/body/1-A-DRAFT.md', 'Duplicate physical file for scene A.');
  const duplicate = accept(snapshot, evidence);
  assert.equal(duplicate.status, 1);
  assert.match(duplicate.stderr, /duplicate.*ID/i);
});

test('a prior token and result still validate against identical scope bytes', (t) => {
  const { write, scope, accept } = fixture(t);
  chapter(write);
  write(B.file, B.text);
  const original = scope();
  const evidence = reviewed(original.revision);
  const first = accept(original, evidence);
  assert.equal(first.status, 0, first.stderr);
  const current = scope();
  assert.notEqual(current.revision, original.revision);
  const mismatch = accept(current, evidence);
  assert.equal(mismatch.status, 1);
  assert.match(mismatch.stderr, /result does not match the supplied revision/);
  const replay = accept(original, evidence);
  assert.equal(replay.status, 0, replay.stderr);
  assert.deepEqual(JSON.parse(replay.stdout), JSON.parse(first.stdout));
});

test('keeps planless and consolidated legacy drafts and uses numeric plan order', (t) => {
  const { write, scope, call } = fixture(t);
  const standalone = { file: 'drafts/body/2-DRAFT.md', text: 'Standalone prose.' };
  const consolidated = { file: 'drafts/body/3-DRAFT.md', text: 'Consolidated prose.' };
  write(standalone.file, standalone.text);
  write('drafts/body/2-A-DRAFT.md', 'Planless shadow draft.');
  write('3-1-PLAN.md', 'First part.');
  write('3-2-PLAN.md', 'Second part.');
  write('99-A-PLAN.md', 'Future scene awaiting a draft.');
  write(consolidated.file, consolidated.text);
  const original = scope('all');
  assert.deepEqual(original.drafts, [standalone, consolidated]);
  assert.deepEqual(original.legacyShadowDrafts, ['drafts/body/2-A-DRAFT.md']);

  const two = { file: 'drafts/body/4-2-DRAFT.md', text: 'Second part.' };
  const ten = { file: 'drafts/body/4-10-DRAFT.md', text: 'Tenth part.' };
  write('plans/4-10-PLAN.md', 'Tenth part.');
  write('plans/4-2-PLAN.md', 'Second part.');
  write(two.file, two.text);
  const incomplete = call(['review-scope', '4']);
  assert.equal(incomplete.status, 1);
  assert.match(incomplete.stderr, /missing draft.*4-10/i);
  write(ten.file, ten.text);
  assert.deepEqual(scope('4').drafts, [two, ten]);
  write(two.file, '# Heading only\n\n');
  const blank = call(['review-scope', '4']);
  assert.equal(blank.status, 1);
  assert.match(blank.stderr, /no prose/i);
});

test('refuses extra planned-unit drafts, competing whole drafts and unplaced descriptive drafts', (t) => {
  for (const [file, reason, unit] of [
    ['drafts/body/1-C-DRAFT.md', /Unexpected draft outside the plan set: drafts\/body\/1-C-DRAFT\.md/, '1'],
    ['drafts/body/1-DRAFT.md', /Consolidated draft drafts\/body\/1-DRAFT\.md coexists with planned scene drafts/, '1'],
    ['drafts/body/Prologue-DRAFT.md', /Cannot place descriptive drafts in manuscript order: drafts\/body\/Prologue-DRAFT\.md/, 'all'],
  ]) {
    const { write, call, scope } = fixture(t);
    chapter(write);
    write(B.file, B.text);
    const original = scope(unit);
    write(file, 'Another draft.');
    for (const result of [call(['review-scope', unit]), call(['review-result', unit, original.revision], reviewed(original.revision))]) {
      assert.equal(result.status, 1);
      assert.equal(result.stdout, '');
      assert.match(result.stderr, reason);
    }
  }
});

test('discloses a legacy single descriptive plan matched to its sole body draft', (t) => {
  const { write, scope, accept } = fixture(t);
  const plan = 'plans/1-descriptive-PLAN.md';
  write(plan, 'Legacy single-scene plan.');
  write(A.file, A.text);
  const snapshot = scope();
  const expected = [{ plan, draft: A.file }];
  assert.deepEqual(snapshot.drafts, [A]);
  assert.deepEqual(snapshot.legacyPlanMatches, expected);
  const evidence = reviewed(snapshot.revision);
  evidence.scenes.pop();
  const result = accept(snapshot, evidence);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout).legacyPlanMatches, expected);
});

test('ignores hidden body artifacts and still refuses visible unsafe draft entries', (t) => {
  const { cwd, write, call, scope } = fixture(t);
  chapter(write);
  write(B.file, B.text);
  write('drafts/body/._1-B-DRAFT.md', 'Finder metadata.');
  const body = path.join(cwd, '.manuscript', 'drafts', 'body');
  fs.mkdirSync(path.join(body, '.#1-A-DRAFT.md'));
  assert.deepEqual(scope('all').drafts, [A, B]);

  fs.mkdirSync(path.join(body, 'Prologue-DRAFT.md'));
  const result = call(['review-scope', 'all']);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Unsafe body draft path: drafts\/body\/Prologue-DRAFT\.md/);
});

test('rejects aliases with the same leading numeric scene ID in plans or drafts', (t) => {
  for (const [first, alias] of [
    ['plans/1-1A-PLAN.md', 'plans/1-01A-PLAN.md'],
    ['drafts/body/1-1A-DRAFT.md', 'drafts/body/1-01A-DRAFT.md'],
    ['drafts/body/1-2-DRAFT.md', 'drafts/body/1-02-DRAFT.md'],
  ]) {
    const { write, call } = fixture(t);
    write(first, 'Canonical scene ID.');
    write(alias, 'Alias for the same scene.');
    const result = call(['review-scope', '1']);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Duplicate plan or draft ID in unit 1/);
  }
});
