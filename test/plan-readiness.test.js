const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { analyzeProject, computeProgressLedger, formatReport } = require('../lib/auto-invoke-engine');
const { resolveProfileCommandKeys } = require('../lib/installer-runtime-registry');
const constraints = require('../data/CONSTRAINTS.json');

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'scriveno-plan-readiness-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const manuscript = path.join(root, '.manuscript');
  const write = (relative, text) => {
    const file = path.join(manuscript, relative);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
    fs.utimesSync(file, 10, relative === 'CONTEXT.md' ? 30 : 20);
  };
  write('STATE.md', '# State\n');
  write('OUTLINE.md', '1. The workshop\n');
  write('STYLE-GUIDE.md', Array.from({ length: 8 }, (_, i) => 'Voice preference ' + i).join('\n'));
  write('config.json', JSON.stringify({ voice: { calibrated: true }, work_type: 'novel' }));
  write('CONTEXT.md', 'Suggested next step: /scr:draft 1\n');
  const analyze = (options) => analyzeProject(root, { now: new Date('2026-12-18T12:00:00Z'), ...options });
  return { manuscript, write, analyze };
}

function snapshot(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    return entry.isDirectory() ? snapshot(file) : [[file, fs.readFileSync(file, 'base64'), fs.statSync(file).mtimeMs]];
  });
}

function assertDraftHeld(analysis, expected) {
  assert.equal(analysis.recommendation.command, expected);
  assert.ok(analysis.recommendation.alternatives.every((command) => !/^\/scr:draft\b/.test(command)));
  assert.ok(analysis.automation.spawnCandidates.every(({ command }) => !/^\/scr:draft\b/.test(command)));
}

test('blocking plan question repairs the handoff on full and core surfaces without writing', (t) => {
  const { manuscript, write, analyze } = fixture(t);
  write('plans/1-A-PLAN.md', '## Craft Notes\n\nQUESTION: Blocking - Who has the key?\n');
  const before = snapshot(manuscript);
  for (const profile of ['full', 'core']) {
    const availableCommandKeys = resolveProfileCommandKeys(profile, constraints);
    assertDraftHeld(analyze({ availableCommandKeys }), '/scr:discuss 1');
  }
  assert.deepEqual(snapshot(manuscript), before);
});

test('blocking discussion notes outrank a ready plan and stale context never offers its draft', (t) => {
  const { manuscript, write, analyze } = fixture(t);
  write('plans/1-A-PLAN.md', 'Elias checks the door.\n');
  write('1-CONTEXT.md', '## Craft Notes\n\n- **QUESTION:** Blocking: Who has the key?\n');
  assertDraftHeld(analyze(), '/scr:discuss 1');
  fs.utimesSync(path.join(manuscript, 'CONTEXT.md'), 10, 1);
  assertDraftHeld(analyze(), '/scr:scan');
});

test('only actual blocking questions hold draft recommendations', (t) => {
  const { write, analyze } = fixture(t);
  write('plans/1-A-PLAN.md', [
    '# A working plan',
    'Use the words QUESTION: Blocking inside dialogue.',
    '- QUESTION: Non-blocking - What color is the key?',
    '- QUESTION: Blocking - {{QUESTION}}',
    '<!--',
    'QUESTION: Blocking - Insert the open question here.',
    '-->',
    '```markdown',
    'QUESTION: Blocking - An example question.',
    '```',
    '',
  ].join('\n'));
  write('1-CONTEXT.md', '- WATCHPOINT: The door was blocking the light.\n');
  assert.equal(analyze().recommendation.command, '/scr:draft 1');
  write('1-CONTEXT.md', '- QUESTION: Blocking\n  Who has the key?\n');
  assertDraftHeld(analyze(), '/scr:discuss 1');
  write('1-CONTEXT.md', '- QUESTION: Blocking - [Who has the key?]\n');
  assertDraftHeld(analyze(), '/scr:discuss 1');
});

test('a flagged check survives unrelated actions and only a newer ready check for the same unit clears it', (t) => {
  const { write, analyze } = fixture(t);
  write('plans/1-A-PLAN.md', 'Elias checks the door.\n');
  const flagged = '2026-12-18T11:00:00Z | scr:plan | unit=1 | atomic-units=1 | check=1-flagged | outcome=ok\n';
  const unrelated = '2026-12-18T11:10:00Z | scr:plan | unit=2 | atomic-units=1 | check=READY | outcome=ok\n'
    + '2026-12-18T11:15:00Z | scr:save | outcome=ok\n'
    + '2026-12-18T11:20:00Z | scr:plan | unit=1 | outcome=ok\n';
  write('HISTORY.log', flagged + unrelated);
  assertDraftHeld(analyze(), '/scr:plan 1');
  assertDraftHeld(analyze({ requestedCommand: '/scr:draft 1' }), '/scr:plan 1');
  write('HISTORY.log', flagged + unrelated
    + '2026-12-18T11:30:00Z | scr:plan | unit=1 | atomic-units=1 | check=READY | outcome=ok\n');
  const ready = analyze();
  assert.equal(ready.recommendation.command, '/scr:draft 1');
  assert.ok(ready.automation.spawnCandidates.some(({ command }) => command === '/scr:draft 1'));
});

test('a partially drafted unit returns to drafting ahead of review and release', (t) => {
  const { manuscript, write, analyze } = fixture(t);
  write('plans/1-A-PLAN.md', 'Elias checks the door.\n');
  write('plans/1-B-PLAN.md', 'Elias finds the key.\n');
  write('drafts/body/1-A-DRAFT.md', 'Scene A.\n');
  write('drafts/body/1-C-DRAFT.md', 'An unrelated scene.\n');
  write('reviews/1-workshop-REVIEW.md', 'Reviewed too early.\n');
  write('front-matter/title.md', 'Workshop\n');
  const incomplete = analyze();
  assert.equal(incomplete.recommendation.command, '/scr:draft 1');
  assert.equal(incomplete.signals.plan.state, 'partially-drafted');
  assert.deepEqual(incomplete.signals.plan.undraftedUnits, [1]);
  assert.ok(incomplete.automation.spawnCandidates.every(({ command }) => !/^\/scr:editor-review\b/.test(command)));
  assert.ok(incomplete.automation.manualGates.every(({ command }) => !/^\/scr:(publish|prepublish-review)\b/.test(command)));
  const ledger = computeProgressLedger(manuscript);
  assert.deepEqual(ledger.units.drafted, []);
  assert.deepEqual(ledger.units.done, []);
  assert.equal(ledger.inProgress, 1);
  write('drafts/body/1-B-DRAFT.md', 'Scene B.\n');
  assert.equal(analyze().signals.plan.state, 'covered');
  assert.deepEqual(computeProgressLedger(manuscript).units.drafted, [1]);
});

test('legacy plans, numeric atomic IDs and whole-unit drafts retain their coverage', (t) => {
  const { manuscript, write, analyze } = fixture(t);
  write('1-1-PLAN.md', 'Elias checks the door.\n');
  write('1-2-PLAN.md', 'Elias finds the key.\n');
  write('drafts/body/1-1-DRAFT.md', 'Scene one.\n');
  assert.equal(analyze().recommendation.command, '/scr:draft 1');
  write('drafts/body/1-DRAFT.md', 'The consolidated workshop draft.\n');
  assert.equal(analyze().signals.plan.state, 'covered');
  assert.deepEqual(computeProgressLedger(manuscript).units.drafted, [1]);
});

test('distinct descriptive plan stems require their own drafts', (t) => {
  const { write, analyze } = fixture(t);
  write('plans/1-a-door-PLAN.md', 'Elias checks the door.\n');
  write('plans/1-a-key-PLAN.md', 'Elias finds the key.\n');
  write('drafts/body/1-a-door-DRAFT.md', 'Door scene.\n');
  assert.equal(analyze().recommendation.command, '/scr:draft 1');
  write('drafts/body/1-a-key-DRAFT.md', 'Key scene.\n');
  assert.equal(analyze().signals.plan.state, 'covered');
});

test('a linked plan leaves readiness unverified', { skip: process.platform === 'win32' }, (t) => {
  const { manuscript, write, analyze } = fixture(t);
  write('STATE.md', '**Units drafted:** 1\n');
  write('plans/1-A-PLAN.md', 'Elias checks the door.\n');
  write('archived/1-B-PLAN.md', 'Elias finds the key.\n');
  fs.symlinkSync('../archived/1-B-PLAN.md', path.join(manuscript, 'plans/1-B-PLAN.md'), 'file');
  const result = analyze();
  assertDraftHeld(result, '/scr:scan');
  assert.equal(result.signals.plan.state, 'unverified');
  assert.equal(result.progress.state, 'unverified');
  assert.equal(result.progress.drafted, undefined);
  assert.equal(result.signals.stateDrift, false);
  assert.equal(computeProgressLedger(manuscript).state, 'unverified');
  assert.match(formatReport(result), /Progress: unverified/i);
  assert.doesNotMatch(formatReport(result), /Progress: no units yet/);
});

test('the Scan prompt uses ledger unit counts and routes each plan handoff by readiness', () => {
  const scan = fs.readFileSync(path.join(__dirname, '../commands/scr/scan.md'), 'utf8');
  const counts = scan.split('### CHECK 1:')[1].split('### CHECK 2:')[0];
  const alignment = scan.split('### CHECK 3:')[1].split('### CHECK 4:')[0];
  assert.match(counts, /computeProgressLedger/);
  assert.match(counts, /without shell access[\s\S]*progress-protocol\.md/i);
  assert.doesNotMatch(counts, /Units (?:drafted|planned|reviewed)\*\*\s*=\s*files matching/);
  assert.match(alignment, /QUESTION: Blocking[^\n]*\/scr:discuss N/);
  assert.match(alignment, /latest successful[^\n]*flagged[^\n]*\/scr:plan N/);
  assert.match(alignment, /READY[^\n]*same unit[^\n]*clears/i);
  assert.match(alignment, /missing planned work[^\n]*\/scr:draft N/);
  assert.doesNotMatch(alignment, /^\s*Next: \/scr:draft \d+/m);
});

test('plan checks remain available in a history within its documented archive threshold', (t) => {
  const { write, analyze } = fixture(t);
  write('plans/1-A-PLAN.md', 'Elias checks the door.\n');
  const flagged = '2026-12-18T10:00:00Z | scr:plan | unit=1 | atomic-units=1 | check=1-flagged | outcome=ok\n';
  const save = '2026-12-18T11:00:00Z | scr:save | outcome=ok\n';
  const history = flagged + save.repeat(Math.floor((10_000_000 - flagged.length) / save.length));
  write('HISTORY.log', history);
  assertDraftHeld(analyze(), '/scr:plan 1');
  write('HISTORY.log', history
    + '2026-12-18T11:30:00Z | scr:plan | unit=1 | atomic-units=1 | check=READY | outcome=ok\n');
  assert.equal(analyze().recommendation.command, '/scr:draft 1');
});

test('plan readiness supports a manuscript with more than two thousand body files', (t) => {
  const { write, analyze } = fixture(t);
  for (let index = 2; index <= 2101; index++) {
    write(`drafts/body/${index}-DRAFT.md`, 'A finished unit.\n');
  }
  write('plans/1-A-PLAN.md', 'Elias checks the door.\n');
  const report = analyze();
  assert.equal(report.recommendation.command, '/scr:draft 1');
  assert.equal(report.progress.drafted, 2100);
});

test('combined plan text over two MiB can still establish readiness', (t) => {
  const { write, analyze } = fixture(t);
  const plan = 'Elias checks the door.\n'.repeat(55_000);
  write('plans/1-A-PLAN.md', plan);
  write('plans/1-B-PLAN.md', plan);
  assert.equal(analyze().recommendation.command, '/scr:draft 1');
});

test('incidental release artifacts do not take precedence over a blocked plan', (t) => {
  const { write, analyze } = fixture(t);
  write('plans/1-A-PLAN.md', 'QUESTION: Blocking - Who has the key?\n');
  write('front-matter/title.md', '# The workshop\n');
  const report = analyze();
  assertDraftHeld(report, '/scr:discuss 1');
  assert.ok(report.automation.manualGates.every(({ command }) => !/^\/scr:(publish|prepublish-review|export)\b/.test(command)));
  assert.equal(analyze({ requestedCommand: '/scr:export' }).recommendation.command, '/scr:export');
});

test('a dangling history link blocks drafting while absent legacy history allows it', { skip: process.platform === 'win32' }, (t) => {
  const { manuscript, write, analyze } = fixture(t);
  write('plans/1-A-PLAN.md', 'Elias checks the door.\n');
  const historyFile = path.join(manuscript, 'HISTORY.log');
  fs.symlinkSync('missing-history.log', historyFile, 'file');
  const blocked = analyze();
  assert.equal(blocked.signals.history.unverified, true);
  assert.equal(blocked.signals.plan.state, 'unverified');
  assertDraftHeld(blocked, '/scr:scan');

  fs.unlinkSync(historyFile);
  const legacy = analyze();
  assert.equal(legacy.signals.history.state, 'missing');
  assert.equal(legacy.recommendation.command, '/scr:draft 1');
  assert.ok(legacy.automation.spawnCandidates.some(({ command }) => command === '/scr:draft 1'));
});

test('an oversized history explains why plan readiness is unverified', (t) => {
  const { write, analyze } = fixture(t);
  write('plans/1-A-PLAN.md', 'Elias checks the door.\n');
  const flagged = '2026-12-18T10:00:00Z | scr:plan | unit=1 | atomic-units=1 | check=1-flagged | outcome=ok\n';
  const save = '2026-12-18T11:00:00Z | scr:save | outcome=ok\n';
  write('HISTORY.log', flagged + save.repeat(Math.ceil(10 * 1024 * 1024 / save.length)));
  const result = analyze();
  assertDraftHeld(result, '/scr:scan');
  assert.equal(result.signals.plan.state, 'unverified');
  assert.match(result.signals.plan.reason ?? '', /HISTORY\.log exceeds the 10 MiB/i);
  assert.match(result.recommendation.reason, /verify unresolved plan checks before manually archiving/i);
  assert.match(formatReport(result), /Plans: unverified.*HISTORY\.log exceeds the 10 MiB/);
});

test('an unverified plan inventory supplies the reason even with oversized history', { skip: process.platform === 'win32' }, (t) => {
  const { manuscript, write, analyze } = fixture(t);
  write('plans/1-A-PLAN.md', 'Elias checks the door.\n');
  fs.symlinkSync('1-A-PLAN.md', path.join(manuscript, 'plans/1-B-PLAN.md'), 'file');
  write('HISTORY.log', '2026-12-18T11:00:00Z | scr:save | outcome=ok\n');
  fs.truncateSync(path.join(manuscript, 'HISTORY.log'), 10 * 1024 * 1024 + 1);

  const result = analyze();
  assertDraftHeld(result, '/scr:scan');
  assert.equal(result.signals.history.unverified, true);
  assert.equal(result.signals.plan.state, 'unverified');
  assert.match(result.progress.reason, /could not verify the plan files/i);
  assert.equal(result.signals.plan.reason, result.progress.reason);
  assert.equal(result.recommendation.reason, result.progress.reason);
});
