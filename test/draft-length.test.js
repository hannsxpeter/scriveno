const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

function digest(bytes) {
  return require('node:crypto').createHash('sha256').update(bytes).digest('hex');
}

function check(payload) {
  return spawnSync(process.execPath, [path.resolve(__dirname, '../lib/voice-profiles.js'), 'check-length'], {
    input: JSON.stringify(payload), encoding: 'utf8', timeout: 10000,
  });
}

function result(payload) {
  const run = check(payload);
  assert.equal(run.status, 0, run.stderr);
  return JSON.parse(run.stdout);
}

test('scene B must fit the inclusive 130 to 190 word plan before transfer', () => {
  for (const [count, reason] of [[198, 'above-maximum'], [129, 'below-minimum'], [130, 'within-range'], [190, 'within-range']]) {
    const text = 'Wait.\n'.repeat(count);
    assert.deepEqual(result({ text, min: 130, max: 190 }), { digest: digest(text), count, ok: reason === 'within-range', reason });
  }
});

test('one-sided limits count word-like segments across scripts', () => {
  assert.deepEqual(result({ text: "Don't go! ...", max: 2 }), { digest: digest("Don't go! ..."), count: 2, ok: true, reason: 'within-range' });
  for (const locale of ['en', 'fr']) {
    assert.equal(result({ text: "Don't l’école U.S. G4/17", locale, max: 5 }).count, 5);
  }
  assert.deepEqual(result({ text: '猫。犬。', locale: 'ja', min: 3 }), { digest: digest('猫。犬。'), count: 2, ok: false, reason: 'below-minimum' });
});

test('invalid or absent bounds, invalid language and missing prose fail closed', () => {
  for (const args of [{}, { min: 3, max: 2 }, { max: '2' }, { min: -1 }, { min: null }, { max: 1.5 },
    { max: 2, minimum: 1 }, { max: 2, locale: false }, { min: 1, text: ' ' }, { max: 2, text: 42 }]) {
    const run = check({ text: 'One.', ...args });
    assert.equal(run.status, 1);
    assert.equal(run.stdout, '');
  }
});

test('new draft handoff checks hard limits on resume and after research', () => {
  const prompt = fs.readFileSync(path.resolve(__dirname, '../commands/scr/draft.md'), 'utf8').split('## Revise')[0];
  assert.match(prompt, /resumed drafts and research retries.*before.*transfer/);
  assert.match(prompt, /voice-profiles\.js check-length.*ok.*true/);
  assert.match(prompt, /one fresh drafter.*STYLE-GUIDE\.md first/);
});

test('selection checks the entire proposed scene before preview and apply', t => {
  const cwd = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'scene-length-'));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  const name = '1-B-DRAFT.md';
  const file = path.join(cwd, '.manuscript/drafts/body', name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const original = 'I waited.\r\nShe left.\r\n';
  fs.writeFileSync(file, original);
  function selection(limits, approval) {
    const args = [path.resolve(__dirname, '../lib/voice-profiles.js'), approval ? 'apply' : 'preview', 'selection', name];
    if (approval) args.push(approval);
    const input = JSON.stringify({ edits: [{ anchor: 'left.', replacement: 'went home.' }], limits });
    return spawnSync(process.execPath, args, { cwd, input, encoding: 'utf8', timeout: 10000 });
  }
  const limits = { min: 5, max: 5, locale: 'en' };
  const preview = selection(limits);
  assert.equal(preview.status, 0, preview.stderr);
  const { approval } = JSON.parse(preview.stdout);
  for (const invalid of [null, {}, { max: 4, text: 'Fake' }, { min: 6 }, { max: 4 }]) {
    assert.equal(selection(invalid).status, 1);
  }
  const failed = selection({ max: 4 }, approval);
  assert.equal(failed.status, 1);
  assert.match(failed.stderr, /5 words.*above-maximum/);
  assert.equal(fs.readFileSync(file, 'utf8'), original);
  assert.equal(selection(limits, approval).status, 0);
  assert.equal(fs.readFileSync(file, 'utf8'), original.replace('left.', 'went home.'));
});

test('length digest binds the result to the exact bytes even when the count stays the same', () => {
  const bytes = Buffer.from('“L’école.”\r\n');
  const checked = result({ text: bytes.toString('utf8'), max: 2 });
  assert.equal(checked.digest, digest(bytes));
  assert.notEqual(checked.digest, digest('“L’école.”\n'));
  const prompt = fs.readFileSync(path.resolve(__dirname, '../commands/scr/draft.md'), 'utf8');
  assert.match(prompt, /digest.*SHA-256.*raw bytes.*pause.*same buffer/);
});
