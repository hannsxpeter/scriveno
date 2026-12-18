'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { inspectProjectGuide } = require('../lib/voice-profiles');

const helper = path.resolve(__dirname, '../lib/voice-profiles.js');
const guide = `# Watchmaker
Plain words.
Two beats, then a gap.
Trust the hand.
Keep the bench talk.
No metaphors for time.
Point to the wheel.
Name the metal.
Keep the ending short.
`;
const second = guide.replace('Plain words.', 'Long clauses for the academic register.');

function project(t, text = guide) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'scriveno-voice-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const manuscript = path.join(root, '.manuscript');
  fs.mkdirSync(path.join(manuscript, 'drafts/body'), { recursive: true });
  fs.writeFileSync(path.join(manuscript, 'STYLE-GUIDE.md'), text);
  fs.writeFileSync(path.join(manuscript, 'config.json'), '{"voice":{"calibrated":true,"drift_threshold":0.15}}');
  return { root, manuscript };
}

function invoke(work, args, payload, succeeds = true) {
  const result = spawnSync(process.execPath, [helper, ...args], {
    cwd: work.root, input: payload === undefined ? undefined : JSON.stringify(payload),
    encoding: 'utf8', timeout: 5000,
  });
  assert.equal(result.status, succeeds ? 0 : 1, result.stderr || result.stdout);
  return succeeds ? JSON.parse(result.stdout) : result.stderr;
}

function approve(work, args, payload) {
  const preview = invoke(work, ['preview', ...args], payload);
  invoke(work, ['apply', ...args, preview.approval], payload);
  return preview;
}

test('named profiles preview without writes, reject stale approval and isolate works', (t) => {
  const work = project(t);
  const other = project(t);
  const profile = { text: second };
  const preview = invoke(work, ['preview', 'profile', 'academic/field-notes'], profile);
  assert.equal(preview.before, null);
  assert.equal(preview.after, second);
  assert.equal(fs.existsSync(path.join(work.manuscript, 'voice')), false);
  assert.match(invoke(other, ['apply', 'profile', 'academic/field-notes', preview.approval], profile, false), /approval/i);
  assert.match(invoke(work, ['apply', 'profile', 'academic/field-notes', preview.approval], { text: guide }, false), /approval/i);
  invoke(work, ['apply', 'profile', 'academic/field-notes', preview.approval], profile);
  assert.deepEqual(invoke(work, ['profiles']), ['academic/field-notes']);
  assert.deepEqual(invoke(other, ['profiles']), []);
  assert.equal(fs.readFileSync(path.join(work.manuscript, 'STYLE-GUIDE.md'), 'utf8'), guide);
  assert.match(invoke(work, ['profile', '../outside'], undefined, false), /profile/i);
});

test('history restores the exact calibration and detects a hand-edited guide', (t) => {
  const work = project(t);
  const legacy = { calibrated: true };
  assert.equal(inspectProjectGuide(work.manuscript, legacy).state, 'calibrated');
  const calibration = approve(work, ['calibrate']);
  assert.equal(calibration.before, guide);
  approve(work, ['profile', 'academic/field-notes'], { text: second });
  const switchPreview = invoke(work, ['preview', 'activate', 'academic/field-notes']);
  assert.equal(switchPreview.before, guide);
  assert.equal(switchPreview.after, second);
  invoke(work, ['apply', 'activate', 'academic/field-notes', switchPreview.approval]);
  assert.equal(inspectProjectGuide(work.manuscript, legacy).state, 'profiled-unverified');
  const staleCalibration = invoke(work, ['preview', 'calibrate']);
  fs.appendFileSync(path.join(work.manuscript, 'STYLE-GUIDE.md'), 'Twelve turns.\n');
  assert.match(invoke(work, ['apply', 'calibrate', staleCalibration.approval], undefined, false), /approval/i);
  approve(work, ['restore', calibration.version]);
  assert.equal(inspectProjectGuide(work.manuscript, legacy).state, 'calibrated');
  assert.equal(fs.readFileSync(path.join(work.manuscript, 'STYLE-GUIDE.md'), 'utf8'), guide);
});

test('drafter inputs load the project guide first with scoped character profiles', (t) => {
  const work = project(t);
  approve(work, ['profile', 'character/petra'], { text: 'Petra drops pronouns. Lets the silence sit.' });
  approve(work, ['profile', 'character/ivan'], { text: 'Ivan follows a blunt answer with a question.' });
  assert.deepEqual(invoke(work, ['inputs', 'character/petra']), [
    { name: 'STYLE-GUIDE.md', text: guide },
    { name: 'character/petra', text: 'Petra drops pronouns. Lets the silence sit.' },
  ]);
  assert.deepEqual(invoke(work, ['inputs', 'character/ivan']), [
    { name: 'STYLE-GUIDE.md', text: guide },
    { name: 'character/ivan', text: 'Ivan follows a blunt answer with a question.' },
  ]);
  assert.match(invoke(work, ['inputs', 'character/absent'], undefined, false), /missing/i);
});

test('translation inputs honor exact target language and register without changing source guide', (t) => {
  const work = project(t);
  approve(work, ['target', 'ja/formal'], { text: 'Use polite sentence endings and implied subjects.' });
  approve(work, ['target', 'fr/formal'], { text: 'Keep vouvoiement and complete arguments.' });
  assert.deepEqual(invoke(work, ['target', 'ja/formal']), { name: 'ja/formal', text: 'Use polite sentence endings and implied subjects.' });
  assert.deepEqual(invoke(work, ['target', 'fr/formal']), { name: 'fr/formal', text: 'Keep vouvoiement and complete arguments.' });
  assert.equal(invoke(work, ['target', 'ja/dialogue']), null);
  assert.equal(fs.readFileSync(path.join(work.manuscript, 'STYLE-GUIDE.md'), 'utf8'), guide);
});

test('selective edit preserves protected fragments, CRLF and bytes outside selected spans', (t) => {
  const work = project(t);
  const file = path.join(work.manuscript, 'drafts/body/1-1-DRAFT.md');
  const original = Buffer.from('Neige.\r\nShort. Deliberate.\r\nThe wheel turned.\r\nSalut, été.\r\n');
  fs.writeFileSync(file, original);
  const selected = {
    edits: [{ anchor: 'The wheel turned.', replacement: 'The wheel moved.' }],
    protected: ['Short. Deliberate.'],
  };
  const preview = invoke(work, ['preview', 'selection', '1-1-DRAFT.md'], selected);
  assert.deepEqual(fs.readFileSync(file), original);
  assert.match(invoke(work, ['preview', 'selection', '1-1-DRAFT.md'], {
    ...selected, edits: [{ anchor: 'Deliberate.', replacement: 'It was deliberate.' }],
  }, false), /protected/i);
  fs.appendFileSync(file, 'New line.\r\n');
  assert.match(invoke(work, ['apply', 'selection', '1-1-DRAFT.md', preview.approval], selected, false), /approval/i);
  fs.writeFileSync(file, original);
  invoke(work, ['apply', 'selection', '1-1-DRAFT.md', preview.approval], selected);
  assert.deepEqual(fs.readFileSync(file), Buffer.from('Neige.\r\nShort. Deliberate.\r\nThe wheel moved.\r\nSalut, été.\r\n'));
  assert.match(invoke(work, ['preview', 'selection', '1-1-DRAFT.md'], selected, false), /anchor/i);
});

test('voice writes reject linked paths and concurrent lock ownership', (t) => {
  const work = project(t);
  const other = project(t);
  const source = path.join(work.manuscript, 'STYLE-GUIDE.md');
  fs.symlinkSync(other.manuscript, path.join(work.manuscript, 'voice'));
  assert.match(invoke(work, ['preview', 'profile', 'professional/procedures'], { text: second }, false), /linked/i);
  fs.unlinkSync(path.join(work.manuscript, 'voice'));
  const preview = invoke(work, ['preview', 'guide'], { text: second });
  const lock = path.join(work.manuscript, '.voice-write.lock');
  fs.mkdirSync(lock);
  assert.match(invoke(work, ['apply', 'guide', preview.approval], { text: second }, false), /lock/i);
  assert.equal(fs.readFileSync(source, 'utf8'), guide);
});

test('calibration approval does not change project config', (t) => {
  const work = project(t);
  const file = path.join(work.manuscript, 'config.json');
  const original = fs.readFileSync(file);
  approve(work, ['calibrate']);
  assert.deepEqual(fs.readFileSync(file), original);
});

test('approved translation terms preserve exact rendering and stop on conflicts', (t) => {
  const work = project(t);
  const entries = [
    { source: 'The Seal', target: 'Le Sceau', location: 'GLOSSARY-fr.md:10' },
    { source: 'The Seal', target: 'Le Sceau', location: 'translation memory:4' },
    { source: 'Ava', target: 'Ava', location: 'GLOSSARY-fr.md:11' },
  ];
  assert.deepEqual(invoke(work, ['terms'], { entries }), {
    terms: [
      { source: 'The Seal', target: 'Le Sceau', locations: ['GLOSSARY-fr.md:10', 'translation memory:4'] },
      { source: 'Ava', target: 'Ava', locations: ['GLOSSARY-fr.md:11'] },
    ],
    conflicts: [],
  });
  assert.deepEqual(invoke(work, ['terms'], {
    entries: [...entries, { source: 'The Seal', target: 'Le Cachet', location: 'memory:5' }],
  }), {
    terms: [{ source: 'Ava', target: 'Ava', locations: ['GLOSSARY-fr.md:11'] }],
    conflicts: [{ source: 'The Seal', options: [
      { target: 'Le Sceau', locations: ['GLOSSARY-fr.md:10', 'translation memory:4'] },
      { target: 'Le Cachet', locations: ['memory:5'] },
    ] }],
  });
});

test('a cloned project can verify calibration without sharing private profiles or snapshots', t => {
  const work = project(t);
  const git = (cwd, ...args) => {
    const r = spawnSync('git', args, { cwd, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
  };
  fs.writeFileSync(path.join(work.manuscript, 'config.json'), '{}');
  approve(work, ['calibrate']);
  git(work.root, 'init', '-q');
  git(work.root, 'add', '.manuscript/', ':!.manuscript/voice/**');
  git(work.root, '-c', 'user.name=Scriveno', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'Save approved guide');
  git(work.root, 'clone', '-q', '.', 'copy');
  const copy = path.join(work.root, 'copy/.manuscript');
  assert.equal(fs.existsSync(path.join(copy, 'voice')), false);
  assert.equal(inspectProjectGuide(copy, {}).state, 'calibrated');
  const file = path.join(copy, 'STYLE-GUIDE.md');
  fs.writeFileSync(file, guide.replace(/\n/g, ' \r\n'));
  assert.equal(inspectProjectGuide(copy, {}).state, 'calibrated');
  fs.writeFileSync(file, second);
  assert.equal(inspectProjectGuide(copy, { calibrated: true }).state, 'profiled-unverified');
  assert.ok(!fs.readFileSync(path.join(copy, 'VOICE-CALIBRATION.json'), 'utf8').includes('Plain words'));
});
