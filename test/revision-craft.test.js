'use strict';

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const revision = read('commands/scr/draft.md').split('## Revise an existing draft')[1].split('\n## ')[0];

test('revision can end without a proposal when a local fix spoils the passage', () => {
  const drafter = read('agents/drafter.md');
  assert.match(drafter, /Before revising.*setup.*payoff/i);
  assert.match(drafter, /return `no edit`.*tradeoff/i);
  assert.match(revision, /read-only context.*same draft/i);
  assert.match(revision, /setup and payoff.*single.*protected/i);
  assert.match(revision, /no edit.*stop.*preview/i);
});

test('both editing paths compare the full candidate before asking for approval', () => {
  const selection = read('commands/scr/line-edit.md').split('## Selection mode')[1].split('\n## ')[0];
  assert.match(selection, /Show the narrow before\/after diff.*unresolved meaning or voice issue.*Require explicit approval/);
  for (const workflow of [revision, selection]) {
    const beforeApproval = workflow.split(/Require (?:the writer|explicit approval)/)[0];
    assert.match(beforeApproval, /complete `before` and `after`.*neighbor/i);
    assert.match(beforeApproval, /withhold.*weaker/i);
    assert.match(beforeApproval, /check-length.*exit 0.*`ok: true`/i);
  }
});

test('protecting the whole beat rejects an interruption even when both lines survive', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'scriveno-craft-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const file = path.join(root, '.manuscript/drafts/body/1-A-DRAFT.md');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const beat = 'The minutes record a unanimous vote.\nI was alone.';
  const original = 'I raised it.\n' + beat;
  fs.writeFileSync(file, original);

  function preview(anchor, replacement) {
    return spawnSync(process.execPath, [
      path.resolve(__dirname, '../lib/voice-profiles.js'), 'preview', 'selection', path.basename(file),
    ], {
      cwd: root, encoding: 'utf8', timeout: 5000,
      input: JSON.stringify({ edits: [{ anchor, replacement }], protected: [beat] }),
    });
  }

  const valid = preview('I raised it.', 'I raised my hand.');
  assert.equal(valid.status, 0, valid.stderr);
  assert.equal(JSON.parse(valid.stdout).after, 'I raised my hand.\n' + beat);
  const interrupted = preview('vote.\nI', 'vote.\nI lowered my hand.\nI');
  assert.equal(interrupted.status, 1);
  assert.match(interrupted.stderr, /protected span/);
  assert.equal(fs.readFileSync(file, 'utf8'), original);
});
