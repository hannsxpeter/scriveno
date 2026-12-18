'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs');
const { analyzeProject } = require('../lib/auto-invoke-engine');
const { recordDecision } = require('../lib/editorial-memory');
const { catchUp } = require('../lib/catch-up');
const { inspect } = require('../lib/story-director');
const { decideCheckpoint } = require('../lib/workflow-decisions');
const { openRun, saveChunk, saveReading, readRun, listFindings } = require('../lib/council');

test('the same finding survives a return, an explicit protection and another ordinary review', t => {
  const project = fs.mkdtempSync(path.join(os.tmpdir(), 'scriveno-editorial-loop-'));
  t.after(() => fs.rmSync(project, { recursive: true, force: true }));
  const dir = path.join(project, '.manuscript');
  fs.cpSync(path.join(__dirname, '../data/demo/.manuscript'), dir, { recursive: true });
  const write = (file, data) => fs.writeFileSync(path.join(dir, file), data);
  const source = 'drafts/body/4-the-clock-DRAFT.md';
  const draft = fs.readFileSync(path.join(dir, source), 'utf8');
  const anchor = 'The workshop door opened for the first time in three years';
  const roles = ['critic', 'advocate', 'editor'];
  const scope = { scope: 'book', model: 'same-model-fixture', isolation: 'fresh-context' };
  const auth = { authorized: true };
  const config = JSON.parse(fs.readFileSync(path.join(dir, 'config.json')));
  config.autopilot.council_at = 'book';
  write('config.json', JSON.stringify(config));
  const first = catchUp(dir);
  assert.equal(first.drafts.length, 4);
  assert.equal(first.intent[0].unit, 5);
  const before = analyzeProject(project).signals.reviewCoverage;
  const run = openRun(dir, scope, auth);
  for (const role of roles) {
    for (const chunk of run.chunks) {
      saveChunk(dir, run, role, { chunk: chunk.id, read: chunk.sources, notes: 'Verified workshop reference.' }, auth);
    }
    saveReading(dir, run, role, {
      summary: 'Checked the time away from the shop.', crossBook: 'Compared the visits in Scenes 2 and 4.',
      findings: [{
        source, anchor, issue: 'last-visit', kind: 'judgment', stance: role === 'advocate' ? 'challenge' : 'support',
        observation: role === 'advocate' ? 'The door could have been open.' : 'The date of the last visit could be unclear.',
        consequence: 'Readers may question the timeline.', severity: 'medium', confidence: 'likely',
        options: ['Clarify which door.'], preserve: 'The repair sequence.',
      }],
    }, auth);
  }
  const recorded = readRun(dir, run);
  assert.equal(recorded.status, 'complete');
  const [finding] = listFindings(dir, run);
  assert.equal(finding.perspectives.length, 3);
  assert.deepEqual(analyzeProject(project).signals.reviewCoverage, before);
  assert.equal(analyzeProject(project).signals.editorial.finding, finding.id);
  assert.ok(inspect(dir).items.some(item => item.id === finding.id));
  assert.ok(catchUp(dir, { view: 'editorial' }).concerns.some(item => item.id === finding.id));
  recordDecision(dir, { command: 'editor-review', findingId: finding.id, source, anchor, unit: 4,
    disposition: 'protect', digest: finding.digest, reason: 'Keep the uncertainty and the detailed repair.' }, auth);
  const after = analyzeProject(project);
  assert.equal(after.signals.editorial.finding, null);
  assert.equal(after.signals.plan.nextUnit, 5);
  const recap = catchUp(dir, { view: 'editorial' });
  assert.equal(recap.decisions.at(-1).disposition, 'protect');
  assert.ok(!recap.concerns.some(item => item.id === finding.id));
  assert.equal(fs.readFileSync(path.join(dir, source), 'utf8'), draft);
  assert.equal(decideCheckpoint(config, {
    ...auth, workflow: 'autopilot', event: 'completed', scope: 'book', snapshot: 'current', status: recorded.status,
    ordinaryReview: true, gates: 'clear',
  }).reason, 'already-reviewed');
  assert.equal(catchUp(dir, { view: 'default' }).view, 'brief');
});
