'use strict';

// Replay a frozen exercise. No model calls, preference estimates or reader votes.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const { catchUp, checkpointFingerprint } = require('../lib/catch-up');
const { inspect, knowledgeAt } = require('../lib/story-director');
const { units, profiles, terms, guide, plans } = require('./fixtures/last-wash.json');
const passages = new Map(units.map(row => [row.case, row]));
const chapters = Array.from({ length: 20 }, (_, i) => String(i + 1).padStart(2, '0'));
const translated = ['01', '02', '10', '10b', '11', '17', '17b', '19', '20'];
const file = number => number + '-wash-DRAFT.md';

function fixture(t) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'scriveno-last-wash-'));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  const home = path.join(cwd, 'home');
  fs.mkdirSync(home);
  const env = {
    HOME: home, USERPROFILE: home, TMPDIR: home, TEMP: home, TMP: home,
    XDG_CONFIG_HOME: home, XDG_DATA_HOME: home, XDG_CACHE_HOME: home,
  };
  const manuscript = path.join(cwd, '.manuscript');
  const body = path.join(manuscript, 'drafts/body');
  fs.mkdirSync(body, { recursive: true });
  fs.writeFileSync(path.join(manuscript, 'STYLE-GUIDE.md'), guide);
  fs.writeFileSync(path.join(manuscript, 'config.json'), '{"slug":"the-last-wash","work_type":"novel"}');
  for (const id of chapters) fs.writeFileSync(path.join(body, file(Number(id))), passages.get(id).en);
  const voice = (args, payload) => {
    const command = path.resolve(__dirname, '../lib/voice-profiles.js');
    const result = spawnSync(process.execPath, [command, ...args], {
      cwd, env, input: JSON.stringify(payload), encoding: 'utf8', timeout: 10000,
    });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(fs.readdirSync(home), []);
    assert.deepEqual(fs.readdirSync(cwd).sort(), ['.manuscript', 'home']);
    return JSON.parse(result.stdout);
  };
  function apply(args, payload) {
    const { approval } = voice(['preview', ...args], payload);
    return voice(['apply', ...args, approval], payload);
  }
  return { manuscript, body, voice, apply };
}

test('the complete arc separates private knowledge and replays both revisions without touching adjacent prose', t => {
  assert.deepEqual(units.map(row => row.case), [...chapters, '10b', '17b']);
  assert.equal(plans.length, chapters.length);
  const { manuscript, body, apply } = fixture(t);
  const draft = n => fs.readFileSync(path.join(body, file(n)), 'utf8');
  const snapshot = () => chapters.map(id => draft(Number(id)));
  const originals = snapshot();
  assert.equal(originals.join(' ').split(/\s+/).length, 3844);
  const initial = checkpointFingerprint(manuscript).fingerprint;
  assert.match(initial, /^[a-f0-9]{64}$/);
  const observation = (unit, id, anchor, person) => ({
    id, key: id, value: anchor, kind: 'knowledge', method: 'witnessed',
    source: 'drafts/body/' + file(unit), anchor, characters: [person],
  });
  const observations = [
    observation(1, 'token', 'a brass token dropped onto the sill', 'Mina'),
    observation(5, 'ticket', 'She opened the blue ticket across her palm.', 'Mina'),
    observation(10, 'token-shown', "laid it on the cashier's desk in front of Tom", 'Tom'),
    observation(14, 'ticket-shown', 'held the blue ticket out to Tom', 'Tom'),
  ];
  const checkStory = () => {
    const book = inspect(manuscript, { observations });
    const knows = (character, asOf) => knowledgeAt(book, { character, asOf }).map(item => item.id);
    assert.deepEqual(knows('Mina', 5), ['token', 'ticket']);
    assert.deepEqual(knows('Tom', 9), []);
    assert.deepEqual(knows('Tom', 13), ['token-shown']);
    assert.deepEqual(knows('Tom', 14), ['token-shown', 'ticket-shown']);
    assert.deepEqual(catchUp(manuscript).drafts.map(row => row.unit), chapters.map(Number));
  };
  checkStory();
  const patches = [
    [10, 'of a towel.', 'of the last towel.', 'Too wide.'],
    [17, 'A torn hem came up between two towels. She pinched it and pulled. The towel underneath rose with it, then dropped back into the basket.',
      'Mina left Tom at the basket and went back to the sill. The last towel lay where she had left it, the seam still open. She carried it back to the basket and turned the hem over.',
      'There were red stitches close to the tear.'],
  ];
  const expected = originals.slice();
  for (const [unit, anchor, replacement, keep] of patches) {
    apply(['selection', file(unit)], { edits: [{ anchor, replacement }], protected: [keep] });
    expected[unit - 1] = passages.get(unit + 'b').en;
    assert.deepEqual(snapshot(), expected);
    assert.ok(draft(unit).includes(keep));
    checkStory();
  }
  assert.notEqual(checkpointFingerprint(manuscript).fingerprint, initial);
  assert.match(draft(20), /folded the towel with the mended hem inside/);
});

test('French and Japanese profiles, approved terms and selected passages remain distinct', t => {
  const { manuscript, voice, apply } = fixture(t);
  assert.deepEqual(units.filter(row => row.enInput).map(row => row.case), chapters);
  const inputs = units.filter(row => row.enInput).map(row => row.enInput);
  for (const lang of ['fr', 'ja']) {
    assert.deepEqual(units.filter(row => row[lang + 'Input']).map(row => row.case).sort(), translated);
    const id = lang + '/literary';
    apply(['target', id], { text: profiles[lang] });
    const entries = Object.entries(terms[lang]).flatMap(([source, target]) =>
      ['glossary', 'memory'].map(location => ({ source, target, location })));
    assert.deepEqual(voice(['terms'], { entries }).conflicts, []);
    const conflict = { ...entries[0], target: 'conflicting', location: 'control' };
    assert.deepEqual(voice(['terms'], { entries: [...entries, conflict] }).conflicts, [{
      source: 'brass token',
      options: [
        { target: terms[lang]['brass token'], locations: ['glossary', 'memory'] },
        { target: 'conflicting', locations: ['control'] },
      ],
    }]);
    for (const key of translated) {
      const row = passages.get(key);
      inputs.push(row[lang + 'Input']);
      assert.equal(row[lang].split('\n\n').length, row.en.split('\n\n').length, lang + ' ' + key);
      for (const [source, target] of Object.entries({ ...terms[lang], Mina: 'Mina', Tom: 'Tom' })) {
        if (row.en.includes(source)) assert.ok(row[lang].includes(target), [key, lang, source].join(' '));
      }
    }
    const last = lang === 'fr' ? 'dernière serviette' : '最後のタオル';
    assert.equal(passages.get('10')[lang].includes(last), false);
    assert.equal(passages.get('10b')[lang].includes(last), true);
  }
  for (const [lang, text] of Object.entries(profiles)) {
    const name = lang + '/literary';
    assert.deepEqual(voice(['target', name]), { name, text });
  }
  assert.equal(fs.readFileSync(path.join(manuscript, 'STYLE-GUIDE.md'), 'utf8'), guide);
  assert.equal(inputs.length, 38);
  assert.equal(new Set(inputs).size, 38);
  for (const input of inputs) assert.match(input, /^[0-9a-f]{64}$/);
});
