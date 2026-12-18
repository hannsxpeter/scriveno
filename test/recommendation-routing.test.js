const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { test } = require('node:test');
const { analyzeProject, collectSafeApplyActions, formatReport } = require('../lib/auto-invoke-engine');

function project(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'scriveno-routes-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

function snapshot(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    return entry.isDirectory() ? snapshot(file) : [[file, fs.readFileSync(file, 'base64'), fs.statSync(file).mtimeMs]];
  });
}

test('status filters its own route and commands missing on the host before choosing', (t) => {
  const root = project(t);
  const analysis = analyzeProject(root, {
    trigger: '$scr-demo',
    runtime: 'codex',
    availableCommandKeys: ['demo', 'import', 'help'],
  });
  assert.equal(analysis.recommendation.command, '/scr:import');
  assert.deepEqual(analysis.recommendation.alternatives, []);
  assert.match(formatReport(analysis), /Next commands:\n- `\$scr-import`:/);
  assert.doesNotMatch(formatReport(analysis), /Next commands:[\s\S]*new-work/);
});

test('the standalone status passes the trigger through and performs no work', (t) => {
  const root = project(t);
  const before = snapshot(root);
  const output = spawnSync(process.execPath, [
    path.join(__dirname, '../lib/auto-invoke-engine.js'),
    '--project', root, '--trigger', '/scr:new-work', '--json',
  ], { encoding: 'utf8' });
  assert.equal(output.status, 0, output.stderr);
  const analysis = JSON.parse(output.stdout);
  assert.equal(analysis.recommendation.command, '/scr:demo');
  assert.ok(!analysis.recommendation.alternatives.includes('/scr:new-work'));
  const safe = collectSafeApplyActions(root, { analysis });
  assert.equal(safe.appliedCount, 1);
  assert.match(formatReport(analysis), /Spawned agents:\n- none/);
  assert.deepEqual(snapshot(root), before);
});

test('the installed Markdown fallback gives advice without chaining execution', () => {
  for (const command of ['next', 'progress']) {
    const source = fs.readFileSync(path.join(__dirname, '../commands/scr', command + '.md'), 'utf8');
    assert.match(source, /recommendation only/i);
    assert.match(source, /without shell access/i);
    assert.doesNotMatch(source, /then run it|walk the core chain in order and run|run `\/scr:new-work` to start/i);
  }
});

const { createHash } = require('node:crypto');
const { getCommandAutomationPolicy } = require('../lib/auto-invoke-engine');
const commands = require('../data/CONSTRAINTS.json').commands;
const clock = new Date('2026-12-18T12:00:00Z');
const planFile = 'plans/2-arrival-PLAN.md';
const draftFile = 'drafts/body/1-workshop-DRAFT.md';
const reviewFile = 'reviews/1-workshop-REVIEW.md';
const draftText = '# Workshop\n\nThe door was locked.';
const workshopDigest = createHash('sha256').update(draftText).digest('hex');

function writeEvidence(root, file, text) {
  const target = path.join(root, '.manuscript', file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, typeof text === 'string' ? text : JSON.stringify(text));
}

function fixture(t, { plan = true, reviewed = true, config = {} } = {}) {
  const root = project(t);
  writeEvidence(root, 'STATE.md', '# State\n');
  writeEvidence(root, 'STYLE-GUIDE.md', Array.from({ length: 8 }, (_, i) => 'Voice preference ' + i).join('\n'));
  writeEvidence(root, 'config.json', { voice: { calibrated: true }, work_type: 'novel', ...config });
  writeEvidence(root, draftFile, draftText);
  if (plan) writeEvidence(root, planFile, 'Elias arrives.\n');
  if (reviewed) writeEvidence(root, reviewFile, 'A strong opening.\n');
  writeEvidence(root, 'CONTEXT.md', '# Project handoff\n');
  return root;
}

function analyze(root, options = {}) {
  return analyzeProject(root, { commands, now: clock, ...options });
}

function pause(root, day) {
  const timestamp = '2026-12-' + day + 'T12:00:00Z';
  writeEvidence(root, 'HISTORY.log', timestamp + ' | scr:pause-work | unit=1 | outcome=paused\n');
}

function attention(root, change = {}) {
  writeEvidence(root, 'director/attention.json', { version: 1, items: [{
    id: 'door',
    unit: 2,
    status: 'open',
    severity: 'blocking',
    summary: 'Confirm when Elias entered the workshop.',
    source: draftFile,
    digest: workshopDigest,
    anchor: 'The door was locked.',
    ...change,
  }] });
}

function panel(root, run, options = {}) {
  writeEvidence(root, 'reviews/council/book/rev-' + run + '/run/manifest.json', {
    version: 1,
    scope: 'book',
    revision: 'rev-' + run,
    run: 'run',
    status: 'complete',
    sources: [{ path: draftFile, digest: workshopDigest }],
    reviewers: ['critic', 'advocate', 'editor'],
    ...options,
  });
  writeEvidence(root, 'reviews/council/book/rev-' + run + '/run/1-COUNCIL-REVIEW.md', 'TODO: old continuity remarks.');
}

test('only a trustworthy elapsed return leads the draft route and the recap stays session-local', (t) => {
  const root = fixture(t);
  assert.equal(analyze(root).recommendation.command, '/scr:draft 2');
  pause(root, '12');
  const sixDays = analyze(root);
  assert.equal(sixDays.recommendation.command, '/scr:draft 2');
  assert.ok(sixDays.recommendation.alternatives.includes('/scr:catch-up'));
  pause(root, '11');
  const before = snapshot(root);
  const sevenDays = analyze(root, { runtime: 'codex' });
  assert.equal(sevenDays.recommendation.command, '/scr:catch-up');
  assert.equal(sevenDays.recommendation.alternatives[0], '/scr:draft 2');
  assert.deepEqual(sevenDays.recommendation.evidence, ['HISTORY.log']);
  assert.match(formatReport(sevenDays), /Next commands:\n- `\$scr-catch-up`/);
  assert.equal(sevenDays.automation.execution, 'recommendation-only');
  assert.equal(analyze(root, { shownCommands: ['$scr-catch-up'] }).recommendation.command, '/scr:draft 2');
  assert.equal(analyze(root, { trigger: '/scr-catch-up' }).recommendation.command, '/scr:draft 2');
  assert.deepEqual(snapshot(root), before);
  writeEvidence(root, 'HISTORY.log', [
    '2026-12-11T12:00:00Z | scr:pause-work | unit=1 | outcome=paused',
    '2026-12-18T10:00:00Z | scr:resume-work | unit=2 | outcome=started',
  ].join('\n'));
  assert.equal(analyze(root).recommendation.command, '/scr:draft 2');
  assert.ok(!analyze(root).recommendation.alternatives.includes('/scr:catch-up'));
  pause(root, '19');
  assert.equal(analyze(root).recommendation.command, '/scr:draft 2');
});

test('a sourced finding for the next unit wins after Catch Up and falls quiet when resolved', (t) => {
  const root = fixture(t);
  pause(root, '06');
  attention(root);
  const unbriefed = analyze(root);
  assert.deepEqual([unbriefed.recommendation.command, ...unbriefed.recommendation.alternatives.slice(0, 2)], [
    '/scr:catch-up', '/scr:director', '/scr:draft 2',
  ]);
  const briefed = { shownCommands: ['/scr:catch-up'] };
  const blocking = analyze(root, briefed);
  assert.equal(blocking.recommendation.command, '/scr:director');
  assert.equal(blocking.recommendation.reason, 'Confirm when Elias entered the workshop.');
  assert.deepEqual(blocking.recommendation.evidence, [draftFile]);
  assert.equal(blocking.recommendation.alternatives[0], '/scr:draft 2');
  assert.equal(blocking.automation.spawnCandidates.some(({command}) => command === '/scr:director'), false);
  attention(root, { status: 'resolved' });
  assert.equal(analyze(root, briefed).recommendation.command, '/scr:draft 2');
  attention(root, { severity: 'warning' });
  assert.ok(analyze(root, briefed).recommendation.alternatives.includes('/scr:director'));
  attention(root, { digest: 'old' });
  const stale = analyze(root, briefed);
  assert.equal(stale.recommendation.command, '/scr:draft 2');
  assert.ok(!stale.recommendation.alternatives.includes('/scr:director'));
});

test('a cached conflict without an identified referent stays advisory', t => {
  const root = fixture(t);
  attention(root, { kind: 'conflict', summary: 'The doors contradict each other.' });
  const uncertain = analyze(root);
  assert.equal(uncertain.recommendation.command, '/scr:draft 2');
  assert.equal(uncertain.signals.attention.primary, false);
  assert.match(uncertain.signals.attention.summary, /same referent/);
  assert.doesNotMatch(formatReport(uncertain), /doors contradict/);
  const shared = { kind: 'conflict', referent: 'workshop stairwell door', storyTime: 'the same Friday' };
  attention(root, shared);
  assert.equal(analyze(root).recommendation.command, '/scr:draft 2');
  const { locate, readSource, evidenceDigest } = require('../lib/editorial-memory');
  const otherDraft = 'drafts/body/1b-DRAFT.md';
  const otherAnchor = 'The door was unlocked.';
  writeEvidence(root, otherDraft, otherAnchor);
  const dir = fs.realpathSync(path.join(root, '.manuscript'));
  const earlier = new Date('2026-05-01T00:00:00Z');
  fs.utimesSync(path.join(dir, otherDraft), earlier, earlier);
  const references = [locate(readSource(dir, otherDraft), otherAnchor), locate(readSource(dir, draftFile), 'The door was locked.')];
  attention(root, { ...shared, references, evidenceDigest: evidenceDigest(references) });
  assert.equal(analyze(root).recommendation.command, '/scr:director');
});

test('a Council run follows ordinary review at a milestone and follows exact manuscript identity', (t) => {
  const root = fixture(t, { plan: false, reviewed: false, config: { council: { milestone: 'book' } } });
  panel(root, 'partial', { status: 'partial', reviewers: ['critic'] });
  assert.equal(analyze(root).recommendation.command, '/scr:editor-review 1');
  assert.equal(analyze(root).signals.reviews.count, 0);
  writeEvidence(root, reviewFile, 'A strong opening.\n');
  const partial = analyze(root, { capabilities: { isolatedReviewers: true } });
  assert.equal(partial.recommendation.command, '/scr:council');
  assert.match(partial.recommendation.reason, /partial|missing/i);
  assert.equal(collectSafeApplyActions(root, { analysis: partial }).appliedCount, 1);
  panel(root, 'complete');
  assert.ok(!analyze(root).recommendation.alternatives.includes('/scr:council'));
  assert.notEqual(analyze(root).recommendation.command, '/scr:council');
  panel(root, 'earlier', { sources: [{ path: draftFile, digest: 'a'.repeat(64) }] });
  const comparison = analyze(root);
  assert.ok(comparison.recommendation.alternatives.includes('/scr:council --compare'), JSON.stringify({ recommendation: comparison.recommendation, editorial: comparison.signals.editorial }));
  const revised = draftText + '\n\nNew departure.\n';
  writeEvidence(root, draftFile, revised);
  writeEvidence(root, 'CONTEXT.md', 'Current handoff.\n');
  assert.notEqual(analyze(root).recommendation.command, '/scr:council');
  writeEvidence(root, 'config.json', { voice: { calibrated: true }, council: { milestone: {
    scope: 'book',
    kind: 'major-revision',
    sources: [{ path: draftFile, digest: createHash('sha256').update(revised).digest('hex') }],
  } } });
  assert.equal(analyze(root, { capabilities: { isolatedReviewers: true } }).recommendation.command, '/scr:council');
});

test('an active gate and command availability supersede an optional panel', (t) => {
  const config = { council: { milestone: 'book' } };
  const root = fixture(t, { plan: false, config });
  assert.equal(analyze(root, { capabilities: { isolatedReviewers: true } }).recommendation.command, '/scr:council');
  const unavailable = analyze(root, { capabilities: { isolatedReviewers: false } });
  assert.notEqual(unavailable.recommendation.command, '/scr:council');
  assert.ok(!unavailable.recommendation.alternatives.includes('/scr:council'));
  assert.notEqual(analyze(root, { availableCommandKeys: ['help', 'editor-review'] }).recommendation.command, '/scr:council');
  writeEvidence(root, 'translation/fr/drafts/1-DRAFT.md', '# Atelier\n\nLa porte était fermée.\n');
  assert.equal(analyze(root).recommendation.command, '/scr:back-translate fr');
  assert.equal(analyze(root, { requestedCommand: '/scr:export --format epub' }).recommendation.command, '/scr:export --format epub');
});

test('recommendation lanes express direct intent without authorizing work', (t) => {
  const root = fixture(t);
  assert.equal(getCommandAutomationPolicy('/scr:catch-up').lane, 'read-only');
  assert.equal(getCommandAutomationPolicy('/scr:director').lane, 'read-only');
  assert.equal(getCommandAutomationPolicy('/scr:director --deep').lane, 'read-only');
  assert.equal(getCommandAutomationPolicy('/scr:director --refresh').lane, 'manual-gated');
  assert.equal(getCommandAutomationPolicy('/scr:council').lane, 'agent-ready');
  assert.equal(getCommandAutomationPolicy('/scr:council --compare 2').lane, 'read-only');
  const requested = analyze(root, { requestedCommand: '$scr-director --refresh', runtime: 'codex' });
  assert.equal(requested.recommendation.command, '/scr:director --refresh');
  const before = snapshot(root);
  const safe = collectSafeApplyActions(root, { analysis: requested });
  assert.equal(safe.appliedCount, 1);
  assert.deepEqual(snapshot(root), before);
});

test('recorded decisions quiet Director and Council and reopening restores the action', (t) => {
  const { recordDecision } = require('../lib/editorial-memory');
  const root = fixture(t);
  const dir = fs.realpathSync(path.join(root, '.manuscript'));
  const anchor = 'The door was locked.';
  const digest = createHash('sha256').update(anchor).digest('hex');
  const item = { findingId: 'door', digest, source: draftFile, anchor, unit: 1, command: 'editor-review' };
  attention(root);
  panel(root, 'brief', { findings: [{ id: item.findingId, digest }] });
  assert.equal(analyze(root).recommendation.command, '/scr:director');
  const decision = recordDecision(dir, { ...item, disposition: 'protect' }, { authorized: true });
  const after = analyze(root);
  assert.equal(after.signals.attention, null);
  assert.equal(after.signals.editorial.finding, null);
  assert.equal(after.recommendation.command, '/scr:draft 2');
  recordDecision(dir, { ...item, disposition: 'reopen', supersedes: decision.id }, { authorized: true });
  assert.equal(analyze(root).recommendation.command, '/scr:director');
  assert.equal(analyze(root).signals.editorial.finding, 'door');
});

test('a changed citation withdraws a blocking recommendation even when its other source still matches', t => {
  const root = fixture(t);
  const { locate, readSource, evidenceDigest } = require('../lib/editorial-memory');
  const dir = fs.realpathSync(path.join(root, '.manuscript'));
  const references = [locate(readSource(dir, planFile), 'Elias arrives.'), locate(readSource(dir, draftFile), 'The door was locked.')];
  attention(root, { references, evidenceDigest: evidenceDigest(references) });
  assert.equal(analyze(root).recommendation.command, '/scr:director');
  writeEvidence(root, planFile, 'Elias stays at the pier.');
  assert.equal(analyze(root).recommendation.command, '/scr:draft 2');
});

test('installed engine and status exclude missing commands even without a modern ownership manifest', t => {
  const root = fixture(t);
  pause(root, '05');
  const install = path.resolve(__dirname, '../bin/install.js');
  const home = path.join(root, 'home');
  fs.mkdirSync(home);
  const run = (...args) => {
    const result = spawnSync(process.execPath, args, {
      cwd: root, env: { HOME: home, USERPROFILE: home }, encoding: 'utf8', timeout: 60000,
    });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    return result.stdout;
  };
  run(install, '--project', '--runtime', 'opencode', '--writer', '--silent');
  const folder = path.join(root, '.opencode/commands/scr');
  const { RUNTIME_MANIFEST } = require('../lib/installer-runtime-registry');
  fs.unlinkSync(path.join(folder, RUNTIME_MANIFEST));
  fs.unlinkSync(path.join(folder, 'catch-up.md'));
  for (const prefix of [['.scriveno/lib/auto-invoke-engine.js'], [install, 'status']]) {
    const report = JSON.parse(run(...prefix, '--project', root, '--json'));
    assert.equal(report.recommendation.command, '/scr:draft 2');
    assert.ok(!report.recommendation.alternatives.includes('/scr:catch-up'));
  }
});

test('oversized review history never causes an unverified repeat recommendation', t => {
  const root = fixture(t, { config: { council: { milestone: 'book' } } });
  for (let i = 0; i < 65; i++) panel(root, i);
  const report = analyze(root);
  assert.match(report.signals.editorialWarning, /history.*limit/i);
  assert.notEqual(report.recommendation.command, '/scr:council');
  assert.ok(!report.recommendation.alternatives.includes('/scr:council'));
});

test('a long unit history leaves the current chapter panel visible', t => {
  const root = fixture(t, { plan: false, config: { council: { milestone: '1' } } });
  for (let unit = 1; unit <= 40; unit++) {
    for (const rev of ['first', 'revised']) {
      writeEvidence(root, 'reviews/council/' + unit + '/' + rev + '/run/manifest.json', {
        version: 1, scope: String(unit), revision: rev, run: 'run', status: 'partial',
        sources: [{ path: draftFile, digest: rev === 'revised' ? workshopDigest : 'a'.repeat(64) }],
      });
    }
  }
  const report = analyze(root, { capabilities: { isolatedReviewers: true } });
  assert.equal(report.signals.editorialWarning, undefined);
  assert.equal(report.recommendation.command, '/scr:council 1');
  assert.equal(report.recommendation.reasonCode, 'panel-partial');
});

test('unknown isolation keeps a fresh panel conditional and out of first place', t => {
  const root = fixture(t, { plan: false, config: { council: { milestone: 'book' } } });
  for (const runtime of ['codex', 'claude-code', 'opencode']) {
    const { recommendation } = analyze(root, { runtime });
    assert.notEqual(recommendation.command, '/scr:council');
    const offer = recommendation.alternateDetails.find(({ command }) => command === '/scr:council');
    assert.match(offer.reason, /isolated/i);
  }
});

test('repeated Director citations read each verified source once per sweep', t => {
  const root = fixture(t);
  const dir = fs.realpathSync(path.join(root, '.manuscript'));
  const { locate, readSource, evidenceDigest } = require('../lib/editorial-memory');
  const { attentionEvidence } = require('../lib/recommendation-evidence');
  const references = [locate(readSource(dir, planFile), 'Elias arrives.'), locate(readSource(dir, draftFile), 'The door was locked.')];
  attention(root, { references, evidenceDigest: evidenceDigest(references) });
  const record = JSON.parse(fs.readFileSync(path.join(dir, 'director/attention.json')));
  record.items = Array.from({ length: 500 }, (_, i) => ({ ...record.items[0], id: 'door-' + i, severity: 'warning',
    evidenceDigest: i < 30 ? '0'.repeat(64) : record.items[0].evidenceDigest }));
  writeEvidence(root, 'director/attention.json', record);
  const original = fs.openSync;
  let reads = 0;
  t.mock.method(fs, 'openSync', (file, ...args) => {
    if ([path.join(dir, draftFile), path.join(dir, planFile)].includes(file)) reads++;
    return original(file, ...args);
  });
  assert.equal(attentionEvidence(dir, {}, 2, [], 'fiction', null).id, 'door-30');
  assert.equal(reads, 2);
});

test('the current chapter can resume a partial range review without an explicit milestone', t => {
  const root = fixture(t, { plan: false });
  writeEvidence(root, 'STATE.md', '**Current unit:** Chapter 7\n');
  const source = 'drafts/body/7-bell-DRAFT.md';
  writeEvidence(root, source, draftText);
  writeEvidence(root, 'reviews/7-bell-REVIEW.md', 'Reviewed.');
  writeEvidence(root, 'reviews/council/6-7/rev/run/manifest.json', {
    version: 1, scope: '6-7', revision: 'rev', status: 'partial',
    sources: [{ path: 'drafts/body/6-work-DRAFT.md', digest: workshopDigest }, { path: source, digest: workshopDigest }],
  });
  writeEvidence(root, 'drafts/body/6-work-DRAFT.md', draftText);
  writeEvidence(root, 'reviews/6-work-REVIEW.md', 'Reviewed.');
  writeEvidence(root, 'CONTEXT.md', 'Current handoff after review.');
  const report = analyze(root, { capabilities: { isolatedReviewers: true } });
  assert.equal(report.signals.editorial?.scope, '6-7');
  assert.equal(report.recommendation.command, '/scr:council 6-7');
});

test('both status CLIs accept verified isolation and reject invalid capability flags', t => {
  const root = fixture(t, { plan: false, config: { council: { milestone: 'book' } } });
  for (const prefix of [['lib/auto-invoke-engine.js'], ['bin/install.js', 'status']]) {
    const check = arg => spawnSync(process.execPath, [...prefix, '--project', root, '--json', arg], {
      cwd: path.resolve(__dirname, '..'), encoding: 'utf8', env: { ...process.env, HOME: root, USERPROFILE: root },
    });
    const yes = check('--isolated-reviewers=true');
    assert.equal(yes.status, 0, yes.stderr);
    assert.equal(JSON.parse(yes.stdout).recommendation.command, '/scr:council');
    const no = check('--isolated-reviewers=false');
    assert.equal(no.status, 0, no.stderr);
    const result = JSON.parse(no.stdout).recommendation;
    assert.ok(![result.command, ...result.alternatives].includes('/scr:council'));
    for (const flag of ['--isolated-reviewers=maybe', '--isolated-reviewers']) {
      assert.notEqual(check(flag).status, 0);
    }
  }
});

test('a Director citation budget stop is distinct from a verified empty result', t => {
  const root = fixture(t);
  const dir = fs.realpathSync(path.join(root, '.manuscript'));
  const { locate, readSource, evidenceDigest } = require('../lib/editorial-memory');
  const ref = locate(readSource(dir, draftFile), 'The door was locked.');
  const references = Array.from({ length: 120 }, () => ref);
  attention(root, { references, evidenceDigest: evidenceDigest(references) });
  const record = JSON.parse(fs.readFileSync(path.join(dir, 'director/attention.json')));
  record.items = Array.from({ length: 5 }, (_, i) => ({ ...record.items[0], id: 'door-' + i,
    evidenceDigest: i < 4 ? '0'.repeat(64) : record.items[0].evidenceDigest }));
  writeEvidence(root, 'director/attention.json', record);
  const report = analyze(root);
  assert.equal(report.signals.attention, null);
  assert.match(formatReport(report), /Director.*limit/i);
});

test('an oversized Director index cannot hide a partial Council review', t => {
  const root = fixture(t, { plan: false });
  panel(root, 'partial', { status: 'partial', reviewers: ['critic'] });
  const read = () => analyze(root, { capabilities: { isolatedReviewers: true } });
  const items = Array.from({ length: 500 }, (_, i) => ({ id: 'closed-' + i, status: 'resolved' }));
  writeEvidence(root, 'director/attention.json', { version: 1, items });
  assert.equal(read().signals.directorWarning, undefined);
  items.push({ id: 'closed-500', status: 'resolved' });
  writeEvidence(root, 'director/attention.json', { version: 1, items });
  const result = read();
  assert.equal(result.signals.attention, null);
  assert.match(formatReport(result), /Director.*500-item index limit/);
  assert.doesNotMatch(formatReport(result), /citation limit/);
  assert.equal(result.recommendation.command, '/scr:council');
  assert.equal(result.recommendation.reasonCode, 'panel-partial');
});
