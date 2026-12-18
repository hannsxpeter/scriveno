'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const {
  digest, recordDecision, readDecisions, resolveDecision, resolveCollaborationDecision,
  recordPreference, effectivePreferences, proposeLessons,
} = require('../lib/editorial-memory');

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'scriveno-memory-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const manuscript = path.join(root, '.manuscript');
  const source = 'drafts/body/2-bridge-DRAFT.md';
  const anchor = 'The bridge was empty.';
  fs.mkdirSync(path.join(manuscript, 'drafts/body'), { recursive: true });
  fs.writeFileSync(path.join(manuscript, 'config.json'), '{"slug":"bridge"}');
  fs.writeFileSync(path.join(manuscript, source), anchor + '\n');
  return { manuscript, ref: { findingId: 'panel-2', digest: digest(anchor), source, anchor, unit: 2, command: 'editor-review' } };
}

test('decisions require writer approval and exact evidence, with chronological corrections', t => {
  const { manuscript, ref } = fixture(t);
  const choice = { ...ref, disposition: 'reject' };
  assert.throws(() => recordDecision(manuscript, choice), /authorization/i);
  assert.deepEqual(readDecisions(manuscript), []);
  assert.equal(fs.existsSync(path.join(manuscript, 'director')), false);
  assert.throws(() => recordDecision(manuscript, { ...choice, digest: digest('other') }, { authorized: true }), /evidence/i);
  const first = recordDecision(manuscript, choice, { authorized: true });
  assert.equal(first.reason, null);
  assert.throws(() => recordDecision(manuscript, { ...choice, disposition: 'accept' }, { authorized: true }), /supersede/i);
  const second = recordDecision(manuscript, {
    ...choice, disposition: 'protect', supersedes: first.id, reason: 'Keep the quiet.',
  }, { authorized: true });
  assert.deepEqual(readDecisions(manuscript), [first, second]);
  assert.deepEqual(readDecisions(manuscript, { track: 'alternate' }), []);
  assert.deepEqual(resolveDecision([first, second], choice), { state: 'protect', decision: second });
  assert.deepEqual(resolveDecision([first, second], { ...choice, digest: digest('New bridge.') }),
    { state: 'changed-evidence', decision: second });
  assert.equal(fs.readFileSync(path.join(manuscript, ref.source), 'utf8'), ref.anchor + '\n');
});

test('collaboration refs preserve the original records and fail closed on unrecognized paths', t => {
  const { manuscript, ref } = fixture(t);
  fs.mkdirSync(path.join(manuscript, 'proposals'));
  const file = path.join(manuscript, 'proposals/quiet-decisions.json');
  const original = JSON.stringify({ proposal: 'quiet', decisions: [{ passage: 'drafts/body/2-bridge-DRAFT.md:2', action: 'accept' }] });
  fs.writeFileSync(file, original);
  const recorded = recordDecision(manuscript, { ...ref, findingId: 'discuss-2', command: 'discuss',
    disposition: 'accept', collaboration: { proposal: 'quiet', passage: 'drafts/body/2-bridge-DRAFT.md:2' },
  }, { authorized: true });
  assert.equal(resolveCollaborationDecision(manuscript, recorded.collaboration).action, 'accept');
  assert.equal(fs.readFileSync(file, 'utf8'), original);
  assert.throws(() => resolveCollaborationDecision(manuscript, { proposal: '../quiet', passage: ref.source }), /invalid/i);
});

test('learning selects repeated attributed changes and validates checked examples before approval', t => {
  const { manuscript, ref } = fixture(t);
  const examples = [1, 2, 3, 4].map(unit => ({
    id: 'ex-' + unit, rule: 'quiet', preference: 'Use a quiet beat.',
    origin: unit === 4 ? 'model' : 'writer', discovery: 'checkpoint-comparison',
    before: { source: 'drafts/body/' + unit + '-bridge-DRAFT.md', anchor: 'The bridge was crowded.', digest: digest('The bridge was crowded.') },
    after: { source: 'drafts/body/' + unit + '-bridge-DRAFT.md', anchor: ref.anchor, digest: ref.digest },
    stance: unit === 3 ? 'contrary' : 'support',
  }));
  examples.slice(0, 3).forEach(example => fs.writeFileSync(path.join(manuscript, example.after.source), ref.anchor + '\n'));
  const [proposal] = proposeLessons(manuscript, examples, { scope: { kind: 'book', key: 'bridge' } });
  assert.deepEqual(proposal.support.map(item => item.id), ['ex-1', 'ex-2']);
  assert.deepEqual(proposal.contrary.map(item => item.id), ['ex-3']);
  assert.equal(proposal.confidence, 'tentative');
  assert.throws(() => recordPreference(manuscript, { ...proposal, action: 'approve' }), /authorization/i);
  const approved = recordPreference(manuscript, { ...proposal, action: 'approve' }, { authorized: true });
  const scope = { book: 'bridge', chapter: 2, character: 'Petra' };
  assert.equal(effectivePreferences(manuscript, scope).values.quiet, 'Use a quiet beat.');
  assert.deepEqual(effectivePreferences(manuscript, { ...scope, book: 'other' }).values, {});
  recordPreference(manuscript, { rule: proposal.rule, scope: approved.scope, action: 'pause' }, { authorized: true });
  assert.deepEqual(effectivePreferences(manuscript, scope).values, {});
  recordPreference(manuscript, { rule: proposal.rule, scope: approved.scope, action: 'restore' }, { authorized: true });
  assert.equal(effectivePreferences(manuscript, scope).values.quiet, proposal.preference);
  assert.equal(effectivePreferences(manuscript, scope, { quiet: 'Follow current instruction.' }).values.quiet,
    'Follow current instruction.');
});

test('corrupt ledger and symlink evidence leave external and recorded bytes intact', t => {
  const { manuscript, ref } = fixture(t);
  const external = path.join(path.dirname(manuscript), 'outside.md');
  fs.writeFileSync(external, ref.anchor);
  fs.symlinkSync(external, path.join(manuscript, 'alias.md'), 'file');
  const approval = { authorized: true };
  assert.throws(() => recordDecision(manuscript, { ...ref, source: 'alias.md', disposition: 'accept' }, approval), /unsafe/i);
  assert.throws(() => recordDecision(manuscript, { ...ref, source: '../outside.md', disposition: 'accept' }, approval), /invalid/i);
  assert.equal(fs.readFileSync(external, 'utf8'), ref.anchor);
  const file = path.join(manuscript, 'director/DECISIONS.md');
  fs.mkdirSync(path.dirname(file));
  fs.writeFileSync(file, '# Writer decisions\n\nUnknown content\n');
  assert.throws(() => recordDecision(manuscript, { ...ref, disposition: 'accept' }, approval), /invalid/i);
  assert.equal(fs.readFileSync(file, 'utf8'), '# Writer decisions\n\nUnknown content\n');
});

test('intersecting preference scopes show a conflict and restore current approved history', t => {
  const { manuscript } = fixture(t);
  const approval = { authorized: true };
  const rule = 'quiet';
  const scene = { kind: 'scene', key: 2 };
  const character = { kind: 'character', key: 'Petra' };
  recordPreference(manuscript, { rule, scope: { kind: 'book', key: 'bridge' }, action: 'approve', preference: 'Keep it quiet.' }, approval);
  recordPreference(manuscript, { rule, scope: scene, action: 'approve', preference: 'Let the silence break.' }, approval);
  recordPreference(manuscript, { rule, scope: character, action: 'approve', preference: 'Petra stays quiet.' }, approval);
  const scope = { book: 'bridge', scene: 2, character: 'Petra' };
  assert.deepEqual(effectivePreferences(manuscript, scope).conflicts[0].choices.map(choice => choice.preference),
    ['Let the silence break.', 'Petra stays quiet.']);
  recordPreference(manuscript, { rule, scope: character, action: 'forget' }, approval);
  assert.equal(effectivePreferences(manuscript, scope).values.quiet, 'Let the silence break.');
  assert.deepEqual(effectivePreferences(manuscript, scope, {}, { track: 'another' }).values, {});
});

test('last-moment evidence and manual ledger changes block decision publication', t => {
  const { manuscript, ref } = fixture(t);
  const approval = { authorized: true };
  const choice = { ...ref, disposition: 'accept' };
  const first = recordDecision(manuscript, choice, approval);
  const file = path.join(manuscript, 'director/DECISIONS.md');
  const before = fs.readFileSync(file);
  const second = { ...choice, disposition: 'reject', supersedes: first.id };
  assert.throws(() => recordDecision(manuscript, second, { ...approval, beforePublish() {
    fs.writeFileSync(path.join(manuscript, ref.source), 'The bridge burned.\n');
  } }), /evidence/i);
  assert.deepEqual(fs.readFileSync(file), before);
  fs.writeFileSync(path.join(manuscript, ref.source), ref.anchor);
  assert.throws(() => recordDecision(manuscript, second, { ...approval, beforePublish() {
    fs.writeFileSync(file, '# Manual preservation\n');
  } }), /ledger changed/i);
  assert.equal(fs.readFileSync(file, 'utf8'), '# Manual preservation\n');
});

test('a verified track merge preserves both decision chains and refuses incompatible edits', t => {
  const { execFileSync } = require('node:child_process');
  const { mergeDecisionLedgers } = require('../lib/editorial-memory');
  const { manuscript, ref } = fixture(t);
  const project = path.dirname(manuscript);
  const git = (...args) => execFileSync('git', ['-C', project, ...args], { encoding: 'utf8' });
  const approval = { authorized: true };
  assert.throws(() => mergeDecisionLedgers(null, '', null), /invalid/i);
  git('init', '--initial-branch=main');
  git('config', 'user.email', 'test@example.test');
  git('config', 'user.name', 'Test writer');
  const first = recordDecision(manuscript, { ...ref, disposition: 'accept' }, approval);
  const relative = '.manuscript/director/DECISIONS.md';
  git('add', '.manuscript');
  git('commit', '-qm', 'Base');
  git('branch', 'track/alternative');
  const canon = recordDecision(manuscript, { ...ref, disposition: 'reject', supersedes: first.id }, approval);
  git('add', relative);
  git('commit', '-qm', 'Canon choice');
  git('switch', '-q', 'track/alternative');
  const alternative = recordDecision(manuscript, { ...ref, disposition: 'protect' }, approval);
  git('add', relative);
  git('commit', '-qm', 'Track choice');
  git('switch', '-q', 'main');
  assert.throws(() => git('merge', '--no-ff', '--no-commit', 'track/alternative'));
  const stages = [1, 2, 3].map(stage => git('show', ':' + stage + ':' + relative));
  assert.throws(() => mergeDecisionLedgers(null, stages[1], stages[1].replace('"reject"', '"protect"')), /conflicting/i);
  fs.writeFileSync(path.join(project, relative), mergeDecisionLedgers(...stages));
  assert.deepEqual(readDecisions(manuscript).map(row => row.id), [first.id, canon.id]);
  assert.deepEqual(readDecisions(manuscript, { track: 'alternative' }).map(row => row.id), [alternative.id]);
});
