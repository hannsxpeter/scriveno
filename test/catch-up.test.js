'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { execFileSync } = require('node:child_process');
const { catchUp, draftFingerprint } = require('../lib/catch-up');
const { collect, DRAFT } = require('../lib/story-director');
const { rootFor } = require('../lib/editorial-memory');

const demo = path.resolve(__dirname, '../data/demo/.manuscript');

function fixture(t, copy = true) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'scriveno-catch-up-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const manuscript = path.join(root, '.manuscript');
  if (copy) fs.cpSync(demo, manuscript, { recursive: true });
  else fs.mkdirSync(manuscript);
  return manuscript;
}

function snapshot(manuscript) {
  return fs.readdirSync(manuscript, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile())
    .map(entry => path.relative(manuscript, path.join(entry.parentPath ?? entry.path, entry.name)))
    .sort().map(file => [file, fs.readFileSync(path.join(manuscript, file))]);
}

test('demo catch-up separates current draft, reunion plan and review with zero writes', t => {
  const manuscript = fixture(t);
  const before = snapshot(manuscript);
  const result = catchUp(manuscript);
  assert.deepEqual(result.drafts.map(item => item.unit), [1, 2, 3, 4]);
  assert.equal(result.intent[0].source, 'plans/5-the-reunion-PLAN.md');
  assert.equal(result.reviews[0].source, 'reviews/2-the-workshop-REVIEW.md');
  assert.deepEqual(result.reviewCoverage, { reviewedUnits: [2], missingUnits: [1, 3, 4], inspectionComplete: true });
  assert.equal(result.openRevisions.status, 'pending');
  assert.deepEqual(result.openRevisions.units.map(({ unit, reviews }) => [unit, reviews]), [
    [2, ['reviews/2-the-workshop-REVIEW.md']],
  ]);
  assert.match(result.openRevisions.state.anchor, /Scene 2 has editor notes \(4 items\)/);
  assert.deepEqual(result.openRevisions.units.map(item => item.status), ['pending']);
  assert.deepEqual(result.concerns, []);
  assert.equal(result.next.unit, 5);
  assert.deepEqual(snapshot(manuscript), before);
});

function fifthDraft(manuscript) {
  const draft = 'drafts/body/5-the-reunion-DRAFT.md';
  fs.writeFileSync(path.join(manuscript, draft), '# The Reunion\n\nElias handed her the clock.\n');
  fs.writeFileSync(path.join(manuscript, 'reviews/5-REVIEW.md'), '# Editor review of Scene 5\n\n## Editorial issues\n\n'
    + '1. Check the position of the crack.\n2. Clarify the handoff.\n3. Check the chronology.\n4. Tighten the opening.\n');
  const source = collect(rootFor(manuscript), 'drafts/body', DRAFT).sources.at(-1);
  fs.writeFileSync(path.join(manuscript, 'HISTORY.log'),
    '2026-05-08T11:30:00Z | scr:draft | unit=5 | file=' + draft + ' | sha256=' + source.digest + ' | outcome=ok\n');
  return draft;
}

function writeOpenRevisions(manuscript, prefix, value) {
  const state = path.join(manuscript, 'STATE.md');
  fs.writeFileSync(state, fs.readFileSync(state, 'utf8').replace(/^.*\*\*Open revisions:\*\*.*$/m,
    prefix + '**Open revisions:** ' + value));
}

test('five-draft return helper preserves pending notes across the full state and view matrix', t => {
  const manuscript = fixture(t);
  const draft = fifthDraft(manuscript);
  const script = path.resolve(__dirname, '../lib/catch-up.js');
  for (const prefix of ['- ', '']) {
    for (const value of ['Scene 2 (4 notes), Scene 5 (4 issues)', 'None']) {
      const pending = value !== 'None';
      writeOpenRevisions(manuscript, prefix, value);
      const before = snapshot(manuscript);
      for (const view of ['brief', 'changes', 'editorial']) {
        const result = JSON.parse(execFileSync(process.execPath, [script, 'recap'], {
          cwd: path.dirname(manuscript), input: JSON.stringify({ view }), timeout: 5000,
        }));
        assert.equal(result.lastDraftEdit.source, draft);
        assert.deepEqual(result.drafts.map(item => item.unit), [1, 2, 3, 4, 5]);
        assert.deepEqual(result.intent, []);
        assert.deepEqual(result.reviewCoverage, { reviewedUnits: [2, 5], missingUnits: [1, 3, 4], inspectionComplete: true });
        assert.equal(result.openRevisions.status, pending ? 'pending' : 'none', view);
        assert.deepEqual(result.openRevisions.units.map(({ unit, reviews }) => [unit, reviews]), pending ? [
          [2, ['reviews/2-the-workshop-REVIEW.md']], [5, ['reviews/5-REVIEW.md']],
        ] : []);
        assert.deepEqual(result.concerns, []);
        assert.deepEqual(result.editorial, []);
        assert.deepEqual(result.next, pending
          ? { command: 'editor-review', unit: 2, source: 'reviews/2-the-workshop-REVIEW.md' }
          : { command: 'next', unit: null, source: 'STATE.md' });
      }
      assert.deepEqual(snapshot(manuscript), before);
    }
  }
});

test('a complete inspection still identifies drafts with no review coverage', t => {
  const manuscript = fixture(t);
  fs.unlinkSync(path.join(manuscript, 'reviews/2-the-workshop-REVIEW.md'));
  writeOpenRevisions(manuscript, '- ', 'None');
  assert.deepEqual(catchUp(manuscript, { view: 'changes' }).reviewCoverage, {
    reviewedUnits: [], missingUnits: [1, 2, 3, 4], inspectionComplete: true,
  });
});

test('an empty review is unread evidence and does not trigger a scan loop', t => {
  const manuscript = fixture(t);
  fifthDraft(manuscript);
  fs.writeFileSync(path.join(manuscript, 'reviews/2-the-workshop-REVIEW.md'), '');
  const before = snapshot(manuscript);
  const result = catchUp(manuscript, { view: 'changes' });
  assert.equal(result.reviewCoverage.inspectionComplete, false);
  assert.deepEqual(result.reviewCoverage.reviewedUnits, [5]);
  assert.deepEqual(result.reviewCoverage.missingUnits, []);
  assert.deepEqual(result.reviewCoverage.unverifiedUnits, [1, 2, 3, 4]);
  assert.ok(result.gaps.some(gap => /reviews\/2-the-workshop-REVIEW.md.*empty/.test(gap)));
  assert.equal(result.next.command, 'next');
  assert.deepEqual(snapshot(manuscript), before);
});

test('handoff and draft count use bold fields ahead of plain prose labels', t => {
  const { checkpointFingerprint } = require('../lib/catch-up');
  const manuscript = fixture(t);
  const state = path.join(manuscript, 'STATE.md');
  fs.writeFileSync(state, 'Last session ended: Never\nResume context: Misleading prose\nUnits drafted: 99\n'
    + fs.readFileSync(state, 'utf8').replace(/^\*\*Last session ended:/m, '- **Last session ended:'));
  const result = catchUp(manuscript);
  assert.equal(result.handoff.status, 'unverified');
  assert.match(result.handoff.detail, /^Scene 4 just drafted/);
  assert.equal(checkpointFingerprint(manuscript).fingerprint,
    draftFingerprint(collect(rootFor(manuscript), 'drafts/body', DRAFT).sources));
});

test('pending return follows the state unit, preserves legacy coverage, and exposes conflicting or missing evidence', t => {
  const manuscript = fixture(t);
  fifthDraft(manuscript);
  const legacy = '1-EDITOR-NOTES.md';
  fs.writeFileSync(path.join(manuscript, legacy), '# Editor notes for Scene 1\n\nAnticipate continuity questions.\n');
  writeOpenRevisions(manuscript, '- ', 'Scene 5 needs revision');
  let result = catchUp(manuscript);
  assert.deepEqual(result.reviewCoverage, { reviewedUnits: [1, 2, 5], missingUnits: [3, 4], inspectionComplete: true });
  assert.deepEqual(result.next, { command: 'editor-review', unit: 5, source: 'reviews/5-REVIEW.md' });

  writeOpenRevisions(manuscript, '- ', 'Scene 3 has notes');
  result = catchUp(manuscript);
  assert.equal(result.openRevisions.status, 'unverified');
  assert.deepEqual(result.openRevisions.units, [{ unit: 3, status: 'unverified', reviews: [], evidence: [] }]);
  assert.equal(result.next.command, 'scan');

  writeOpenRevisions(manuscript, '- ', 'Several issues');
  assert.equal(catchUp(manuscript).openRevisions.status, 'unverified');
  assert.equal(catchUp(manuscript).next.unit, null);

  fs.appendFileSync(path.join(manuscript, 'reviews/5-REVIEW.md'), '\n**Revision status:** Open\n');
  writeOpenRevisions(manuscript, '- ', 'None');
  result = catchUp(manuscript);
  assert.equal(result.openRevisions.status, 'unverified');
  assert.equal(result.openRevisions.units[0].status, 'unverified');
  assert.equal(result.openRevisions.units[0].evidence[0].anchor, '**Revision status:** Open');
  assert.equal(result.next.command, 'scan');

  writeOpenRevisions(manuscript, '- ', 'Scene 5 needs revision');
  fs.appendFileSync(path.join(manuscript, 'STATE.md'), '\n**Open revisions:** None\n');
  result = catchUp(manuscript);
  assert.equal(result.openRevisions.status, 'unverified');
  assert.equal(result.next.command, 'scan');

  const state = path.join(manuscript, 'STATE.md');
  fs.writeFileSync(state, fs.readFileSync(state, 'utf8').replace(/^.*\*\*Open revisions:\*\*.*$/gm, ''));
  const report = path.join(manuscript, 'reviews/5-REVIEW.md');
  fs.writeFileSync(report, '# Scene 5 review\n\nThe continuity passed.\n');
  result = catchUp(manuscript);
  assert.deepEqual(result.openRevisions, { status: 'unverified', state: null, units: [] });
  assert.equal(result.next.command, 'next');
});

test('hand-copied timestamps do not affect recorded handoff and draft evidence', t => {
  const empty = fixture(t, false);
  assert.equal(catchUp(empty).handoff.status, 'missing');
  assert.deepEqual(catchUp(empty).drafts, []);
  const manuscript = fixture(t);
  const drafts = collect(rootFor(manuscript), 'drafts/body', DRAFT).sources;
  const latest = drafts.at(-1);
  fs.writeFileSync(path.join(manuscript, 'CONTEXT.md'), '# Project context\n\n**Updated:** 2026-05-08T12:00:00Z\n'
    + '**Draft fingerprint:** ' + draftFingerprint(drafts) + '\n');
  fs.writeFileSync(path.join(manuscript, 'HISTORY.log'),
    '2026-05-08T11:30:00Z | scr:draft | unit=4 | file=' + latest.source + ' | sha256=' + latest.digest + ' | outcome=ok\n');
  const initial = catchUp(manuscript);
  assert.equal(initial.handoff.status, 'fresh');
  assert.equal(initial.lastDraftEdit.source, latest.source);
  for (const item of snapshot(manuscript)) {
    const copied = new Date('2026-05-31T11:00:00Z');
    fs.utimesSync(path.join(manuscript, item[0]), copied, copied);
  }
  assert.deepEqual(catchUp(manuscript), initial);
  fs.appendFileSync(path.join(manuscript, latest.source), '\nHand edit.');
  const changed = catchUp(manuscript, { view: 'changes' });
  assert.equal(changed.handoff.status, 'stale');
  assert.equal(changed.lastDraftEdit, null);
  assert.equal(changed.lastRecordedDraft.unit, 4);
  assert.equal(changed.drafts.at(-1).unit, 4);
});

test('as-of filtering keeps private and later files out of every view', t => {
  const manuscript = fixture(t);
  for (const view of ['deep', 'story', 'characters', 'threads', 'decisions', 'changes', 'editorial', 'series']) {
    const result = catchUp(manuscript, { view, asOf: 1, topic: 'Elias' });
    assert.equal(result.cutoff, 1);
    assert.deepEqual(result.drafts.map(item => item.unit), [1]);
    assert.ok(result.passages.every(item => item.source === 'drafts/body/1-the-letter-DRAFT.md'));
    assert.ok(result.passages.some(item => item.line > 1));
    assert.doesNotMatch(JSON.stringify(result), /Reunion|workshop-REVIEW|CONTEXT|characters\.md|HISTORY|openRevisions|reviewCoverage/i);
  }
  assert.throws(() => catchUp(manuscript, { asOf: 0 }), /cutoff/i);
});

test('series only reports explicitly linked books and clearly marks missing members', t => {
  const manuscript = fixture(t);
  const configPath = path.join(manuscript, 'config.json');
  const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  fs.writeFileSync(configPath, JSON.stringify({ ...config, series: 'coast' }));
  const result = catchUp(manuscript, { view: 'series', linkedBooks: [
    { title: 'Tides', slug: 'tides', path: path.join(manuscript, 'missing', '.manuscript'), book_number: 2 },
  ] });
  assert.deepEqual(result.series, [{ title: 'Tides', slug: 'tides', bookNumber: 2, available: false }]);
});

test('editorial recaps respect writer dispositions on current passage evidence', t => {
  const { digest, recordDecision } = require('../lib/editorial-memory');
  const manuscript = fixture(t);
  const source = 'drafts/body/4-the-clock-DRAFT.md';
  const anchor = 'Elias stood in the doorway.';
  const finding = { id: 'council-door', source, anchor, digest: digest(anchor), summary: 'Consider explaining the door.', severity: 'warning' };
  const options = { view: 'editorial', findings: [finding] };
  assert.equal(catchUp(manuscript, options).concerns[0].id, finding.id);
  const decision = recordDecision(manuscript, { ...finding, command: 'editor-review', findingId: finding.id,
    disposition: 'defer', reason: 'Scene 5 is open.', revisit: 'When the reunion is drafted',
  }, { authorized: true });
  const result = catchUp(manuscript, options);
  assert.deepEqual(result.concerns, []);
  assert.equal(result.editorial[0].decisionId, decision.id);
  assert.equal(result.editorial[0].status, 'defer');
  fs.appendFileSync(path.join(manuscript, source), '\nUnrelated draft update.');
  assert.equal(catchUp(manuscript, options).editorial[0].status, 'defer');
  fs.writeFileSync(path.join(manuscript, source), 'He paused in the doorway.');
  const changed = { ...finding, anchor: 'He paused in the doorway.', digest: digest('He paused in the doorway.') };
  assert.equal(catchUp(manuscript, { ...options, findings: [changed] }).concerns[0].reason, 'changed-evidence');
});

test('recap preserves plain and multi-scene draft locators and plan order', t => {
  const manuscript = fixture(t, false);
  fs.mkdirSync(path.join(manuscript, 'drafts/body'), { recursive: true });
  fs.mkdirSync(path.join(manuscript, 'plans'));
  const body = path.join(manuscript, 'drafts/body');
  for (const filename of ['1-DRAFT.md', '2.10-docks-DRAFT.md', '2.2-stairs-DRAFT.md', '3a-hills-DRAFT.md']) {
    fs.writeFileSync(path.join(body, filename), '# ' + filename + '\n\nThe work begins here.\n');
  }
  fs.writeFileSync(path.join(manuscript, 'plans/4-PLAN.md'), '# Plan for an ending\n');
  const writer = catchUp(manuscript);
  assert.deepEqual(writer.drafts.map(item => item.source), ['drafts/body/1-DRAFT.md',
    'drafts/body/2.2-stairs-DRAFT.md', 'drafts/body/2.10-docks-DRAFT.md', 'drafts/body/3a-hills-DRAFT.md']);
  assert.equal(writer.next.source, 'plans/4-PLAN.md');
  const reader = catchUp(manuscript, { asOf: 2 });
  assert.deepEqual(reader.drafts.map(item => item.unit), [1, 2, 2]);
});

test('save-time fingerprint refuses absent, empty and over-budget draft evidence', t => {
  const { checkpointFingerprint } = require('../lib/catch-up');
  const manuscript = fixture(t);
  assert.equal(checkpointFingerprint(manuscript).fingerprint, draftFingerprint(collect(rootFor(manuscript), 'drafts/body', DRAFT).sources));
  fs.unlinkSync(path.join(manuscript, 'drafts/body/4-the-clock-DRAFT.md'));
  assert.deepEqual(checkpointFingerprint(manuscript), { fingerprint: null });
  fs.writeFileSync(path.join(manuscript, 'drafts/body/4-the-clock-DRAFT.md'), '');
  assert.deepEqual(checkpointFingerprint(manuscript), { fingerprint: null });
  for (let unit = 4; unit <= 121; unit++) {
    fs.writeFileSync(path.join(manuscript, 'drafts/body', unit + '-DRAFT.md'), 'A drafted passage.');
  }
  assert.deepEqual(checkpointFingerprint(manuscript), { fingerprint: null });
});

test('a later draft action revisiting an earlier unit checks every final file receipt', t => {
  const manuscript = fixture(t);
  const other = 'drafts/body/2.2-bench-DRAFT.md';
  fs.writeFileSync(path.join(manuscript, other), '# Repair bench\n\nThe bench had been cleaned.\n');
  const drafts = collect(rootFor(manuscript), 'drafts/body', DRAFT).sources;
  const earlier = drafts.filter(item => item.unit === 2);
  const newest = drafts.at(-1);
  const legacy = file => 'files=' + path.basename(file.source);
  const pair = file => 'file=' + file.source + ' | sha256=' + file.digest;
  const history = path.join(manuscript, 'HISTORY.log');
  fs.writeFileSync(history, '2026-05-08T11:20:00Z | scr:draft | unit=4 | ' + legacy(newest) + ' | ' + pair(newest) + ' | outcome=ok\n'
    + '2026-05-08T11:30:00Z | scr:draft | unit=2 | files=' + earlier.map(file => path.basename(file.source)).join(',')
    + ' | ' + earlier.map(pair).join(' | ') + ' | outcome=ok\n');
  const recap = catchUp(manuscript);
  assert.deepEqual(recap.lastDraftEdits.map(file => file.source), earlier.map(file => file.source));
  assert.equal(recap.lastDraftEdit.unit, 2);
  assert.equal(recap.passages[0].source, earlier[0].source);
  fs.appendFileSync(path.join(manuscript, other), '\nThe writer moved a tool.');
  assert.equal(catchUp(manuscript).lastDraftEdit, null);
});

test('a legacy files entry points to the recorded unit without verifying draft changes', t => {
  const manuscript = fixture(t);
  const recorded = 'drafts/body/2-the-workshop-DRAFT.md';
  fs.writeFileSync(path.join(manuscript, 'HISTORY.log'),
    '2026-05-08T11:20:00Z | scr:draft | unit=4 | files=4-the-clock-DRAFT.md | outcome=ok\n'
    + '2026-05-08T11:30:00Z | scr:draft | unit=2 | files=2-the-workshop-DRAFT.md | outcome=ok\n');
  const recap = catchUp(manuscript);
  assert.equal(recap.lastDraftEdit, null);
  assert.deepEqual(recap.lastRecordedDraft.files, ['2-the-workshop-DRAFT.md']);
  assert.equal(recap.passages[0].source, recorded);
  assert.ok(recap.gaps.some(gap => /last meaningful draft change is unverified/i.test(gap)));
});

test('save, pause and resume log entries can follow the handoff without making it stale', t => {
  const manuscript = fixture(t);
  const drafts = collect(rootFor(manuscript), 'drafts/body', DRAFT).sources;
  fs.writeFileSync(path.join(manuscript, 'CONTEXT.md'), '# Project context\n\n**Updated:** 2026-05-08T12:00:00Z\n'
    + '**Updated by:** /scr:pause-work\n**Draft fingerprint:** ' + draftFingerprint(drafts) + '\n');
  fs.appendFileSync(path.join(manuscript, 'STATE.md'),
    '\n| 2026-05-08T12:00:05Z | save | Scene 5 | Saved before pausing |\n');
  const history = path.join(manuscript, 'HISTORY.log');
  fs.writeFileSync(history, '2026-05-08T12:00:02Z | scr:pause-work | unit=5 | outcome=paused\n'
    + '2026-05-08T12:00:05Z | scr:save | message="Saved before pausing" | files=3 | outcome=committed\n'
    + '2026-05-08T12:01:00Z | scr:resume-work | unit=5 | outcome=resumed\n');
  assert.equal(catchUp(manuscript).handoff.status, 'fresh');
  fs.appendFileSync(history, '2026-05-08T12:02:00Z | scr:plan | unit=5 | outcome=ok\n');
  assert.equal(catchUp(manuscript).handoff.status, 'stale');
});
