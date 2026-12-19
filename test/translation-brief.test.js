'use strict';

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

const helper = path.join(__dirname, '../lib/translation-brief.js');
const voiceHelper = path.join(__dirname, '../lib/voice-profiles.js');
const request = { language: 'fr', register: 'default', unit: '1-A', units: ['1-A', '1-B'] };
const profile = 'Keep French dialogue concise.';
const sourceGuide = Array.from({ length: 8 }, (_, index) => `Voice rule ${index + 1}.`).join('\n');
const sourceA = 'Start of the claims counter scene.';
const sourceB = 'She walked out wearing the glove.';
const target = Array.from({ length: 205 }, (_, index) => `mot${index + 1}`).join(' ') +
  '\n\nLe guichet du soir.';

function fixture(t) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'scriveno-translation-'));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  function write(relative, value) {
    const file = path.join(cwd, '.manuscript', relative);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, value);
    return file;
  }
  function invoke(operation, input) {
    const result = spawnSync(process.execPath, [helper, operation], {
      cwd, input: JSON.stringify(input), encoding: 'utf8', timeout: 10000,
    });
    assert.ifError(result.error);
    return result;
  }
  function run(operation, input) {
    const result = invoke(operation, input);
    assert.equal(result.status, 0, result.stderr);
    return JSON.parse(result.stdout);
  }
  function voice(operation, id) {
    const result = spawnSync(process.execPath, [voiceHelper, operation, id], {
      cwd, encoding: 'utf8', timeout: 10000,
    });
    assert.ifError(result.error);
    return result;
  }
  write('STYLE-GUIDE.md', sourceGuide);
  write('voice/profiles/translation/fr/default.md', profile);
  write('OUTLINE.md', '1. The claims counter\n');
  write('drafts/body/1-A-DRAFT.md', sourceA);
  write('drafts/body/1-B-DRAFT.md', sourceB);
  fs.mkdirSync(path.join(cwd, '.manuscript/translation/fr/metadata'), { recursive: true });
  return { cwd, write, invoke, run, voice };
}

test('the executable brief leads with target voice then source voice and sends only selected excerpts', (t) => {
  const { run } = fixture(t);
  const context = {
    terms: [
      { language: 'de', register: 'default', text: 'German term' },
      { language: 'fr', register: 'default', text: 'Approved term' },
    ],
    characters: [{ language: 'fr', register: 'default', text: 'Adapted character' }],
    memory: [
      { language: 'fr', register: 'formal', text: 'Different register' },
      { language: 'fr', register: 'default', text: 'Approved memory match' },
    ],
  };
  const brief = run('prepare', { ...request, context });
  assert.deepEqual(brief.inputs.map(({ kind }) => kind), [
    'target-profile', 'source-guide', 'source', 'terms', 'characters', 'memory', 'settings',
  ]);
  assert.deepEqual(brief.inputs.slice(0, -1).map(({ text }) => text), [
    profile, sourceGuide, sourceA, 'Approved term', 'Adapted character', 'Approved memory match',
  ]);
  assert.deepEqual(brief.gaps, []);
  assert.equal(brief.identity, run('prepare', { ...request, context }).identity);
});

test('a new process uses the immediate verified predecessor tail and exposes continuity gaps', (t) => {
  const { run, invoke, write } = fixture(t);
  const next = { ...request, unit: '1-B' };
  const targetPath = 'translation/fr/drafts/1-A-DRAFT.md';
  const a = run('prepare', request);
  assert.deepEqual(run('prepare', next).gaps, ['predecessor-missing']);
  write(targetPath, target);
  assert.deepEqual(run('prepare', next).gaps, ['predecessor-unverified']);
  assert.equal(invoke('record', { ...request, identity: a.identity, target: 'Another candidate.' }).status, 1);
  run('record', { ...request, identity: a.identity, target });

  const b = run('prepare', next);
  const tail = b.inputs.find(({ kind }) => kind === 'predecessor-tail');
  assert.equal(tail.text, target.slice(target.indexOf('mot10 ')));
  assert.equal(b.inputs.find(({ kind }) => kind === 'source').text, sourceB);
  assert.deepEqual(b.gaps, []);
  const otherRegister = run('prepare', { ...next, register: 'formal' });
  assert.deepEqual(otherRegister.gaps, ['target-profile-missing', 'predecessor-unverified']);
  assert.equal(otherRegister.inputs.some(({ kind }) => kind === 'predecessor-tail'), false);
  write('translation/de/drafts/1-A-DRAFT.md', target);
  const otherLanguage = run('prepare', { ...next, language: 'de' });
  assert.deepEqual(otherLanguage.gaps, ['target-profile-missing', 'predecessor-unverified']);
  assert.equal(otherLanguage.inputs.some(({ kind }) => kind === 'predecessor-tail'), false);

  write(targetPath, target + ' Ajout.');
  assert.deepEqual(run('prepare', next).gaps, ['predecessor-unverified']);
  write(targetPath, target);
  write('drafts/body/1-A-DRAFT.md', sourceA + ' Edited.');
  assert.deepEqual(run('prepare', next).gaps, ['predecessor-unverified']);
});

test('changing the approved target profile withholds the previously verified tail', (t) => {
  const { run, write } = fixture(t);
  const { identity } = run('prepare', request);
  write('translation/fr/drafts/1-A-DRAFT.md', target);
  run('record', { ...request, identity, target });
  const next = { ...request, unit: '1-B' };
  assert.equal(run('prepare', next).inputs.find(({ kind }) => kind === 'predecessor-tail').unit, '1-A');
  const newProfile = 'Use longer phrases in French dialogue.';
  write('voice/profiles/translation/fr/default.md', newProfile);
  const changed = run('prepare', next);
  assert.deepEqual(changed.inputs[0], { kind: 'target-profile', text: newProfile });
  assert.deepEqual(changed.gaps, ['predecessor-unverified']);
  assert.equal(changed.inputs.some(({ kind }) => kind === 'predecessor-tail'), false);
});

test('an explicit missing profile, invalid unit scope and changed brief are refused', (t) => {
  const { run, invoke, write } = fixture(t);
  const provisional = run('prepare', { ...request, register: 'formal' });
  assert.deepEqual(provisional.gaps, ['target-profile-missing']);
  assert.equal(provisional.inputs[0].text, sourceGuide);
  assert.match(invoke('prepare', { ...request, requireTargetProfile: true, register: 'formal' }).stderr,
    /Missing approved target profile/);
  assert.match(invoke('prepare', { ...request, unit: '../1-A', units: ['../1-A'] }).stderr, /Invalid unit scope/);
  assert.match(invoke('prepare', { ...request, units: ['1-A', '1-A'] }).stderr, /Invalid unit scope/);
  assert.match(invoke('prepare', { ...request, unit: 'missing', units: ['missing'] }).stderr, /Draft scope differs/);

  const a = run('prepare', request);
  write('translation/fr/drafts/1-A-DRAFT.md', target);
  write('voice/profiles/translation/fr/default.md', 'Changed French guidance.');
  assert.match(invoke('record', { ...request, identity: a.identity, target }).stderr, /Translation brief changed/);
});

test('translation and the voice profile lookup use identical local target guidance', (t) => {
  const { run, invoke, voice, write } = fixture(t);
  const selected = voice('target', 'fr/default');
  assert.equal(selected.status, 0, selected.stderr);
  assert.deepEqual(run('prepare', request).inputs[0], {
    kind: 'target-profile', text: JSON.parse(selected.stdout).text,
  });
  write('voice/profiles/translation/de/formal.md', 'A profile for a different target.');
  write('voice/profiles/fiction/formal.md', 'A different kind of profile.');
  const missing = voice('target', 'fr/formal');
  assert.equal(missing.status, 0, missing.stderr);
  assert.equal(JSON.parse(missing.stdout), null);
  assert.deepEqual(run('prepare', { ...request, register: 'formal' }).gaps, ['target-profile-missing']);
  const invalid = voice('target', 'fr/other/work');
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /Invalid target profile identifier/);
  const rejected = invoke('prepare', { ...request, register: 'other/work' });
  assert.equal(rejected.status, 1);
  assert.match(rejected.stderr, /Invalid target profile identifier/);
});

test('both translation operations reject invalid language and register components', (t) => {
  const { cwd, invoke, run, write } = fixture(t);
  const { identity } = run('prepare', request);
  write('translation/fr/drafts/1-A-DRAFT.md', target);
  function snapshot(directory = path.join(cwd, '.manuscript')) {
    return fs.readdirSync(directory).sort().flatMap(name => {
      const file = path.join(directory, name);
      const entry = fs.lstatSync(file);
      if (entry.isDirectory()) return [[file, null], ...snapshot(file)];
      assert.ok(entry.isFile(), `Unexpected manuscript entry: ${file}`);
      return [[file, fs.readFileSync(file)]];
    });
  }
  const before = snapshot();
  for (const operation of ['prepare', 'record']) {
    for (const [field, values] of [['language', ['..', 'FR', '', 'fr/x']], ['register', ['..', 'Default', '', 'default/x']]]) {
      for (const value of values) {
        const result = invoke(operation, { ...request, identity, target, [field]: value });
        const label = `${operation} ${field}=${JSON.stringify(value)}`;
        assert.equal(result.status, 1, label);
        assert.match(result.stderr, /Invalid target profile identifier/, label);
        assert.deepEqual(snapshot(), before, label);
      }
    }
  }
});

test('numbered draft inventory prevents an omitted or reordered predecessor', (t) => {
  const { run, invoke, write } = fixture(t);
  const next = { ...request, unit: '1-B' };
  assert.match(invoke('prepare', { ...next, units: ['1-B'] }).stderr, /Draft scope differs/);
  assert.match(invoke('prepare', { ...next, units: ['1-B', '1-A'] }).stderr, /Numbered draft order/);
  write('drafts/body/2-DRAFT.md', 'Second chapter.');
  write('drafts/body/10-DRAFT.md', 'Tenth chapter.');
  const units = ['1-A', '1-B', '2', '10'];
  assert.equal(run('prepare', { ...request, unit: '10', units }).previous, '2');
  assert.match(invoke('prepare', { ...request, unit: '2', units: ['1-A', '1-B', '10', '2'] }).stderr,
    /Numbered draft order/);
});

test('descriptive draft IDs retain outline order', (t) => {
  const { run, invoke, write } = fixture(t);
  write('drafts/body/closing-remarks-DRAFT.md', 'The closing remarks.');
  write('drafts/body/opening-remarks-DRAFT.md', 'The opening remarks.');
  const units = ['opening-remarks', '1-A', '1-B', 'closing-remarks'];
  assert.equal(run('prepare', { ...request, units }).previous, 'opening-remarks');
  assert.equal(run('prepare', { ...request, unit: 'closing-remarks', units }).previous, '1-B');
  assert.match(invoke('prepare', { ...request, units: ['opening-remarks', 'missing', ...units.slice(1)] }).stderr,
    /Draft scope differs/);
});

test('unsupported on-disk draft IDs report the file and required rename', (t) => {
  const { invoke, write } = fixture(t);
  write("drafts/body/l'aube-DRAFT.md", 'The start of the day.');
  const result = invoke('prepare', request);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Unsupported draft ID in drafts\/body\/l'aube-DRAFT\.md/);
  assert.match(result.stderr, /Rename the draft/);
});

test('resume cannot omit descriptive or numbered descriptive intervening drafts', (t) => {
  const { run, invoke, write } = fixture(t);
  write('drafts/body/2-interlude-DRAFT.md', 'The second unit interlude.');
  write('drafts/body/Interlude-DRAFT.md', 'The unnumbered interlude.');
  write('drafts/body/3-DRAFT.md', 'The next numbered unit.');
  const next = { ...request, unit: '3' };
  const units = ['1-A', '1-B', '2-interlude', 'Interlude', '3'];
  assert.equal(run('prepare', { ...next, units }).previous, 'Interlude');
  for (const omitted of ['2-interlude', 'Interlude']) {
    const result = invoke('prepare', { ...next, units: units.filter(unit => unit !== omitted) });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Draft scope differs from the source draft inventory/);
  }
  const result = invoke('prepare', { ...next, units: [...units, 'interlude'] });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Case-folded duplicate draft ID/);
});

test('exact draft IDs reject a case alias and an absent descriptive unit anywhere in the scope', (t) => {
  const { invoke } = fixture(t);
  const next = { ...request, unit: '1-B' };
  for (const [units, message] of [
    [['1-A', '1-a', '1-B'], /Case-folded duplicate/],
    [['1-a', '1-B'], /Draft scope differs/],
    [['1-A', '1-B', 'missing-section'], /Draft scope differs/],
  ]) {
    const result = invoke('prepare', { ...next, units });
    assert.equal(result.status, 1);
    assert.match(result.stderr, message);
  }
});

test('decomposed Unicode draft IDs retain their on-disk spelling', (t) => {
  const { cwd, write, run } = fixture(t);
  const decomposed = 'e\u0301pisode';
  const source = 'First descriptive passage.';
  write(`drafts/body/${decomposed}-DRAFT.md`, source);
  const names = fs.readdirSync(path.join(cwd, '.manuscript/drafts/body')).map(file => path.basename(file, '-DRAFT.md'));
  const unit = names.find(name => name.normalize() === decomposed.normalize());
  const brief = run('prepare', { ...request, unit, units: ['1-A', '1-B', unit] });
  assert.deepEqual(brief.inputs.find(({ kind }) => kind === 'source'), { kind: 'source', unit, text: source });
});

test('a long Unicode draft ID can receive a portable verification record', (t) => {
  const { cwd, write, run } = fixture(t);
  const unit = '章'.repeat(70);
  const units = ['1-A', '1-B', unit, 'final-passage'];
  write(`drafts/body/${unit}-DRAFT.md`, 'Long ID passage.');
  write('drafts/body/final-passage-DRAFT.md', 'Final passage.');
  const current = { ...request, unit, units };
  const { identity } = run('prepare', current);
  write(`translation/fr/drafts/${unit}-DRAFT.md`, target);
  run('record', { ...current, identity, target });
  const [record, ...extra] = fs.readdirSync(path.join(cwd, '.manuscript/translation/fr/metadata'));
  assert.match(record, /^verified-[a-f0-9]{64}\.json$/);
  assert.deepEqual(extra, []);
  const brief = run('prepare', { ...request, unit: 'final-passage', units });
  assert.equal(brief.inputs.find(({ kind }) => kind === 'predecessor-tail').text, target.slice(target.indexOf('mot10 ')));
});

test('whole numbered drafts replace atomic drafts and duplicate atomic IDs are ambiguous', (t) => {
  const { run, invoke, write } = fixture(t);
  const whole = 'The complete chapter.';
  write('drafts/body/1-DRAFT.md', whole);
  assert.match(invoke('prepare', request).stderr, /Draft scope differs/);
  const brief = run('prepare', { ...request, unit: '1', units: ['1'] });
  assert.equal(brief.inputs.find(({ kind }) => kind === 'source').text, whole);
  write('drafts/body/1A-DRAFT.md', 'Duplicate atomic ID.');
  assert.match(invoke('prepare', { ...request, unit: '1', units: ['1'] }).stderr, /Duplicate plan or draft ID/);
});

test('matching planned scenes and a consolidated draft are ambiguous for translation', (t) => {
  const { invoke, run, voice, write } = fixture(t);
  write('plans/1-A-PLAN.md', 'Plan for scene A.');
  write('plans/1-B-PLAN.md', 'Plan for scene B.');
  const consolidated = write('drafts/body/1-DRAFT.md', 'The consolidated chapter.');
  for (const input of [request, { ...request, unit: '1', units: ['1'] }]) {
    const result = invoke('prepare', input);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /consolidated/i);
  }
  const ambiguousReview = voice('review-scope', '1');
  assert.equal(ambiguousReview.status, 1);
  assert.match(ambiguousReview.stderr, /consolidated/i);
  fs.unlinkSync(consolidated);
  const comparison = voice('review-scope', '1');
  assert.equal(comparison.status, 0, comparison.stderr);
  assert.deepEqual(request.units.map(unit => run('prepare', { ...request, unit }).inputs.find(({ kind }) => kind === 'source').text),
    JSON.parse(comparison.stdout).drafts.map(({ text }) => text));
});

test('a script without spaces receives a word tail and configured sacred settings survive', (t) => {
  const { cwd, run, write } = fixture(t);
  const japanese = { ...request, language: 'ja' };
  const sacred = {
    work_type: 'scripture_biblical',
    translation_philosophy: 'formal_equivalence',
    sacred: { translation_philosophy: 'paraphrase', preserve_source_terms: ['YHWH'] },
    translation: { name_handling: 'transliterate', measurement_system: 'localize' },
  };
  const prose = '猫。'.repeat(210);
  write('config.json', JSON.stringify(sacred));
  write('voice/profiles/translation/ja/default.md', '日本語の文体');
  write('translation/ja/drafts/1-A-DRAFT.md', prose);
  fs.mkdirSync(path.join(cwd, '.manuscript/translation/ja/metadata'));
  const { identity } = run('prepare', japanese);
  run('record', { ...japanese, identity, target: prose });
  const brief = run('prepare', { ...japanese, unit: '1-B' });
  assert.equal(brief.inputs.find(({ kind }) => kind === 'predecessor-tail').text, '猫。'.repeat(200));
  assert.deepEqual(brief.inputs.at(-1), {
    kind: 'settings', language: 'ja', register: 'default',
    name_handling: 'transliterate', measurement_system: 'localize',
    sacred_mode: {
      sacred_mode: true, translation_philosophy: 'formal_equivalence', preserve_source_terms: ['YHWH'],
    },
  });
});

test('a linked verification directory cannot receive a record', (t) => {
  const { cwd, run, invoke, write } = fixture(t);
  const metadata = path.join(cwd, '.manuscript/translation/fr/metadata');
  const other = path.join(cwd, 'other');
  fs.rmdirSync(metadata);
  fs.mkdirSync(other);
  fs.symlinkSync(other, metadata, 'dir');
  write('translation/fr/drafts/1-A-DRAFT.md', target);
  const { identity } = run('prepare', request);
  const result = invoke('record', { ...request, identity, target });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Unsafe manuscript path/);
  assert.deepEqual(fs.readdirSync(other), []);
});

test('without glossary the labeled prompt isolates the source and both gates reject predecessor copies', (t) => {
  const { run, invoke, write, cwd } = fixture(t);
  const next = { ...request, unit: '1-B' };
  const first = run('prepare', request);
  const prior = target + ' Fermé.';
  write('translation/fr/drafts/1-A-DRAFT.md', prior);
  run('record', { ...request, identity: first.identity, target: prior });
  const { identity, prompt, inputs } = run('prepare', next);
  const tail = inputs.find(input => input.kind === 'predecessor-tail').text;
  assert.ok(prompt.startsWith(profile));
  assert.ok(run('prepare', { ...next, register: 'formal' }).prompt.startsWith(sourceGuide));
  let cursor = 0;
  for (const part of [profile, sourceGuide, 'CURRENT SOURCE 1-B', sourceB, 'END CURRENT SOURCE 1-B',
    'PREVIOUS TRANSLATION 1-A', 'continuity only', tail, 'Translate only CURRENT SOURCE 1-B']) {
    const index = prompt.indexOf(part, cursor);
    assert.ok(index >= cursor, part);
    cursor = index + part.length;
  }
  assert.ok(!prompt.includes('mot1 '));
  const prose = 'Elle est sortie avec le gant. Le guichet du soir.';
  const candidate = { ...next, identity, target: prose };
  const checked = run('check', candidate);
  const destination = 'translation/fr/drafts/1-B-DRAFT.md';
  assert.ok(!fs.existsSync(path.join(cwd, '.manuscript', destination)));
  for (const copy of [prior.normalize('NFD'), tail.replaceAll(' ', '\n')]) {
    write(destination, copy);
    for (const operation of ['check', 'record']) {
      assert.match(invoke(operation, { ...candidate, target: copy }).stderr, /copies previous translation/);
    }
  }
  write(destination, prose);
  assert.deepEqual(run('record', candidate), checked);
  write('drafts/body/1-A-DRAFT.md', sourceA + ' Edited.');
  assert.match(invoke('check', candidate).stderr, /brief changed/);
  const stale = run('prepare', next);
  assert.ok(!stale.prompt.includes(tail));
  assert.match(invoke('check', { ...next, identity: stale.identity, target: prior }).stderr, /copies previous translation/);
  write('drafts/body/1-B-DRAFT.md', sourceA + ' Edited.');
  write(destination, prior);
  const unverified = { ...next, identity: run('prepare', next).identity, target: prior };
  for (const operation of ['check', 'record']) {
    assert.match(invoke(operation, unverified).stderr, /copies previous translation/);
  }
  write('drafts/body/1-A-DRAFT.md', sourceA);
  write('drafts/body/1-B-DRAFT.md', sourceA);
  const repeated = { ...next, identity: run('prepare', next).identity, target: prior };
  assert.deepEqual(run('record', repeated), run('check', repeated));
  assert.match(invoke('check', { ...repeated, target: tail }).stderr, /copies previous translation/);
});

test('prompt identifies missing guidance and continuity gaps after the leading voice text', (t) => {
  const { run, write } = fixture(t);
  const next = { ...request, unit: '1-B' };
  const complete = run('prepare', request);
  assert.ok(complete.prompt.startsWith(profile + '\n\n[source-guide]\n' + sourceGuide));
  assert.ok(!complete.prompt.includes('Reported gaps include'));
  const missing = run('prepare', next);
  assert.ok(missing.prompt.startsWith(profile + '\n[END target-profile]'));
  assert.match(missing.prompt, /Reported gaps include predecessor-missing/);
  write('translation/fr/drafts/1-A-DRAFT.md', target);
  const provisional = run('prepare', { ...next, register: 'formal' });
  assert.ok(provisional.prompt.startsWith(sourceGuide + '\n[END source-guide]'));
  assert.match(provisional.prompt, /Reported gaps include target-profile-missing, predecessor-unverified/);
});
