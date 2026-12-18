'use strict';

const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { test } = require('node:test');
const council = require('../lib/council');
const { recordDecision } = require('../lib/editorial-memory');

const roles = ['critic', 'advocate', 'editor'];
const opening = 'Mira carried the brass key upstairs.';
const midpoint = 'Mira asked again for the key.';
const reveal = 'The key had been in the clock all along.';
const digest = (text) => createHash('sha256').update(text).digest('hex');

function fixture(t) {
  const project = fs.mkdtempSync(path.join(os.tmpdir(), 'scriveno-council-'));
  t.after(() => fs.rmSync(project, { recursive: true, force: true }));
  const manuscript = path.join(project, '.manuscript');
  function write(relative, text) {
    const target = path.join(manuscript, relative);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, text);
  }
  write('WORK.md', '# The Key\n');
  write('STYLE-GUIDE.md', 'Keep the clipped narrative rhythm.\n');
  write('OUTLINE.md', '# Chapter 1\n# Chapter 2\n# Chapter 3\n');
  write('plans/1-PLAN.md', 'Reveal: ' + reveal);
  write('drafts/body/1-A-DRAFT.md', opening + '\n');
  write('drafts/body/1-B-DRAFT.md', 'The landing was dark.\n');
  write('drafts/body/3-DRAFT.md', midpoint + '\n');
  return { project, manuscript, write };
}

function begin(manuscript, options = {}) {
  return council.openRun(manuscript, {
    scope: 'book', model: 'fixture-model', isolation: 'fresh-context', ...options,
  }, { authorized: true });
}

function finding(source, anchor, issue, observation, kind = 'judgment') {
  return {
    source, anchor, issue, observation, kind,
    consequence: 'The reader may lose the causal thread.',
    severity: 'medium', confidence: 'likely',
    options: ['Bring the payoff closer to the setup.'],
    preserve: 'The clipped narrative rhythm.',
  };
}

function finish(manuscript, run, role, observations = [], { score } = {}) {
  for (const chunk of run.chunks) {
    council.saveChunk(manuscript, run, role, {
      chunk: chunk.id, read: chunk.sources, notes: 'Check the setup against the payoff.',
    }, { authorized: true });
  }
  return council.saveReading(manuscript, run, role, {
    summary: 'Checked the opening against the midpoint.', findings: observations,
    crossBook: 'Compared the unit sequence with the original passages.', score,
  }, { authorized: true });
}

test('scope orders the frozen drafts, reports outline gaps, and rejects unsafe or empty requests', (t) => {
  const { manuscript, write } = fixture(t);
  write('drafts/body/10-DRAFT.md', 'The clock stopped.\n');
  write('drafts/body/3-B-DRAFT.md', 'The bell stopped.\n');
  write('drafts/body/3-A-DRAFT.md', 'The bell rang.\n');
  write('drafts/body/2-DRAFT.md', ' \n');
  const run = begin(manuscript, { scope: '1-3' });
  assert.deepEqual(run.sources, [
    { path: 'drafts/body/1-A-DRAFT.md', digest: digest(opening + '\n') },
    { path: 'drafts/body/1-B-DRAFT.md', digest: digest('The landing was dark.\n') },
    { path: 'drafts/body/3-A-DRAFT.md', digest: digest('The bell rang.\n') },
    { path: 'drafts/body/3-B-DRAFT.md', digest: digest('The bell stopped.\n') },
    { path: 'drafts/body/3-DRAFT.md', digest: digest(midpoint + '\n') },
  ]);
  assert.deepEqual(run.gaps, [2]);
  for (const scope of ['../book', '0', '3-1', '9999999999999999', '2', '4-1000000']) {
    assert.throws(() => begin(manuscript, { scope }), /scope|drafted/i);
  }
});

test('three first readings have the same input envelope and keep separate reports and minority evidence', (t) => {
  const { manuscript } = fixture(t);
  const run = begin(manuscript, { scope: '1' });
  const envelope = council.readerInput(manuscript, run, 'critic');
  const concern = finding(run.sources[0].path, opening, 'causality', 'The carried key lacks setup.');
  let updated = finish(manuscript, run, 'critic', [concern], { score: 7 });
  assert.equal(updated.status, 'partial');
  assert.deepEqual(updated.reviewers, ['critic']);
  const dir = path.join(manuscript, 'reviews', 'council', run.scope, run.revision, run.run);
  assert.equal(fs.existsSync(path.join(dir, 'critic.md')), false);
  const partial = fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8');
  assert.equal(partial.includes('The carried key lacks setup'), false);
  assert.equal(partial.includes('Check the setup against the payoff'), false);
  assert.deepEqual(council.readerInput(manuscript, run, 'advocate'), envelope);
  assert.deepEqual(council.readerInput(manuscript, run, 'editor'), envelope);
  assert.throws(() => council.saveReading(manuscript, run, 'critic', {}, { authorized: true }), /reading/i);
  finish(manuscript, run, 'advocate', [{ ...concern, observation: 'The delayed setup creates intrigue.', stance: 'challenge' }]);
  updated = finish(manuscript, run, 'editor');
  assert.equal(updated.status, 'complete');
  assert.deepEqual(updated.reviewers, roles);
  assert.deepEqual(updated.findings.map(({ digest: anchorDigest }) => anchorDigest), [digest(opening)]);
  const publicManifest = fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8');
  assert.equal(JSON.parse(publicManifest).revision, run.revision);
  assert.equal(publicManifest.includes('Check the setup against the payoff'), false);
  assert.equal(fs.existsSync(path.join(dir, '.first-readings.json')), false);
  for (const role of roles) {
    const report = fs.readFileSync(path.join(dir, role + '.md'), 'utf8');
    assert.match(report, /Compared the unit sequence/);
    assert.equal(report.includes('7/10'), role === 'critic');
  }
  const synthesis = fs.readFileSync(path.join(dir, 'synthesis.md'), 'utf8');
  assert.match(synthesis, /The carried key lacks setup/);
  assert.match(synthesis, /The delayed setup creates intrigue/);
  const [ref] = updated.findings;
  assert.deepEqual(council.lookupFinding(manuscript, ref.id), {
    findingId: ref.id, digest: digest(opening), source: run.sources[0].path, anchor: opening, unit: 1,
  });
});

test('chunked book review resumes a 20-unit first reading and refuses a stale snapshot', (t) => {
  const { manuscript, write } = fixture(t);
  for (let unit = 4; unit <= 20; unit += 1) {
    write(`drafts/body/${unit}-DRAFT.md`, `Chapter ${unit}. The clock ticked.\n`);
  }
  write('drafts/body/2-DRAFT.md', 'Chapter 2. The clock ticked.\n');
  const run = begin(manuscript, { budget: 80 });
  assert.ok(run.chunks.length > 4);
  assert.deepEqual(run.chunks.flatMap(({ sources }) => sources), run.sources.map(({ path: source }) => source));
  assert.deepEqual(run.chunks[1].overlap, run.chunks[0].sources.at(-1));
  const first = run.chunks[0];
  council.saveChunk(manuscript, run, 'critic', { chunk: first.id, read: first.sources, notes: 'Opening evidence.' }, { authorized: true });
  const resumed = begin(manuscript, { budget: 80 });
  assert.equal(resumed.run, run.run);
  const progress = council.readerProgress(manuscript, resumed, 'critic');
  assert.deepEqual(progress.completed, [first.id]);
  assert.deepEqual(progress.notes, ['Opening evidence.']);
  assert.deepEqual(council.readerProgress(manuscript, resumed, 'editor').notes, []);
  assert.throws(() => council.saveReading(manuscript, run, 'critic', { summary: 'unearned', crossBook: 'Unfinished coverage.', findings: [] }, { authorized: true }), /coverage|chunk/i);
  write('drafts/body/20-DRAFT.md', 'The clock had stopped.\n');
  assert.throws(() => finish(manuscript, run, 'critic'), /changed|stale/i);
  const rerun = begin(manuscript, { budget: 80 });
  assert.notEqual(rerun.revision, run.revision);
  assert.deepEqual(council.readerProgress(manuscript, rerun, 'critic').completed, []);
  assert.equal(council.readRun(manuscript, run).status, 'partial');
});

test('comparison reports recurring, possibly resolved, new and unverified findings and preserves a bounded debate', (t) => {
  const { manuscript, write } = fixture(t);
  const run = begin(manuscript, { focus: 'pacing', debate: true, final: true });
  const first = run.sources[0].path;
  const middle = run.sources.at(-1).path;
  const repeated = finding(first, opening, 'pace', 'The key arrives too early.');
  finish(manuscript, run, 'critic', [
    repeated,
    finding(first, opening, 'redundancy', 'The entry is overexplained.'),
    finding(middle, midpoint, 'structure', 'The midpoint asks the same question.'),
  ]);
  finish(manuscript, run, 'advocate');
  const initial = finish(manuscript, run, 'editor');
  assert.equal(initial.status, 'partial');
  const response = { critic: 'Concern holds.', advocate: 'Keep the uncertainty.', editor: 'Clarify the consequence.' };
  const directory = path.join(manuscript, 'reviews', 'council', run.scope, run.revision, run.run);
  const critic = fs.readFileSync(path.join(directory, 'critic.md'));
  const complete = council.saveDebate(manuscript, run, response, { authorized: true });
  assert.equal(complete.status, 'complete');
  assert.deepEqual(fs.readFileSync(path.join(directory, 'critic.md')), critic);
  assert.throws(() => council.saveDebate(manuscript, run, response, { authorized: true }), /debate/i);
  const synthesis = path.join(manuscript, 'reviews', 'council', run.scope, run.revision, run.run, 'synthesis.md');
  assert.match(fs.readFileSync(synthesis, 'utf8'), /prepublish-review/);
  write(middle, 'Mira asked again for the clock.\n');
  const next = begin(manuscript, { focus: 'pacing', final: true });
  finish(manuscript, next, 'critic', [repeated]);
  finish(manuscript, next, 'advocate');
  finish(manuscript, next, 'editor', [finding(middle, 'Mira asked again for the clock.', 'voice', 'The phrasing sounds formal.')]);
  const compared = council.compareRuns(manuscript, run, next);
  assert.deepEqual({
    recurring: compared.recurring.map(({ issue }) => issue),
    possiblyResolved: compared.possiblyResolved.map(({ issue }) => issue),
    new: compared.new.map(({ issue }) => issue),
    unverified: compared.unverified.map(({ issue }) => issue),
  }, { recurring: ['pace'], possiblyResolved: ['structure'], new: ['voice'], unverified: ['redundancy'] });
  assert.throws(() => council.compareRuns(manuscript, run, begin(manuscript, { scope: '1' })), /compatib/i);
});

test('authorization, ambiguous evidence, links and concurrent retry preserve existing bytes', (t) => {
  const { project, manuscript, write } = fixture(t);
  assert.throws(() => council.openRun(manuscript, { scope: '1' }), /authoriz/i);
  assert.throws(() => begin(manuscript, { isolation: 'single-session' }), /isolat/i);
  assert.equal(fs.existsSync(path.join(manuscript, 'reviews')), false);
  const run = begin(manuscript);
  const first = run.chunks[0];
  const payload = { chunk: first.id, read: first.sources, notes: 'Local evidence.' };
  council.saveChunk(manuscript, run, 'critic', payload, { authorized: true });
  assert.throws(() => council.saveChunk(manuscript, run, 'critic', { ...payload, notes: 'Overwrite.' }, { authorized: true }), /recorded|exists/i);
  assert.deepEqual(council.readerProgress(manuscript, run, 'critic').notes, [payload.notes]);
  assert.throws(() => council.saveReading(manuscript, run, 'critic', {
    summary: 'Trying an invented quotation.', crossBook: 'Compared.',
    findings: [finding(run.sources[0].path, reveal, 'pacing', 'A hidden reveal.')],
  }, { authorized: true }), /anchor/i);
  write('drafts/body/3-DRAFT.md', midpoint + '\n' + midpoint + '\n');
  const next = begin(manuscript);
  assert.throws(() => finish(manuscript, next, 'critic', [
    finding(next.sources.at(-1).path, midpoint, 'pacing', 'An ambiguous quote.'),
  ]), /anchor/i);
  fs.symlinkSync(path.join(manuscript, 'STYLE-GUIDE.md'), path.join(manuscript, 'drafts/body/4-DRAFT.md'));
  assert.throws(() => begin(manuscript), /link/i);
  const command = spawnSync(process.execPath, [
    path.join(__dirname, '../lib/council.js'), 'open', manuscript, JSON.stringify({ scope: '../outside' }),
  ], { encoding: 'utf8', timeout: 3000 });
  assert.equal(command.status, 1);
  assert.equal(fs.existsSync(path.join(project, 'outside')), false);
});

test('reader perspective sees ordered primary text without plans, spoilers or editor context', (t) => {
  const { manuscript, write } = fixture(t);
  write('RECORD.md', reveal);
  write('drafts/body/4-DRAFT.md', reveal + '\n');
  const { sources } = council.perspectiveInput(manuscript, 'book');
  assert.deepEqual(sources.map(({ path: source }) => source), [
    'drafts/body/1-A-DRAFT.md', 'drafts/body/1-B-DRAFT.md', 'drafts/body/3-DRAFT.md', 'drafts/body/4-DRAFT.md',
  ]);
  const beforeReveal = council.perspectiveInput(manuscript, 'book', { next: sources[0] });
  assert.equal(beforeReveal.text, opening + '\n');
  assert.equal(JSON.stringify(beforeReveal).includes(reveal), false);
  const later = council.perspectiveInput(manuscript, 'book', { next: sources.at(-1) });
  assert.equal(later.text, reveal + '\n');
  write(sources.at(-1).path, 'The clock had stopped.\n');
  assert.throws(() => council.perspectiveInput(manuscript, 'book', { next: sources.at(-1) }), /changed/);
});

test('developmental evidence verifies a setup and stalled midpoint in draft order', (t) => {
  const { manuscript, write } = fixture(t);
  write('drafts/body/4-DRAFT.md', reveal + '\n');
  const chain = [
    { source: 'drafts/body/1-A-DRAFT.md', anchor: opening },
    { source: 'drafts/body/3-DRAFT.md', anchor: midpoint },
    { source: 'drafts/body/4-DRAFT.md', anchor: reveal },
  ];
  assert.deepEqual(council.developmentalEvidence(manuscript, 'book', chain), chain.map((item, index) => ({
    ...item, digest: digest(item.anchor), unit: [1, 3, 4][index],
  })));
  assert.throws(() => council.developmentalEvidence(manuscript, 'book', [...chain].reverse()), /sequence/);
  assert.throws(() => council.developmentalEvidence(manuscript, '1-3', chain), /sequence/);
  write(chain[1].source, 'The midpoint was rewritten.');
  assert.throws(() => council.developmentalEvidence(manuscript, 'book', chain), /anchor/);
});

test('a held scope lock refuses a competing write before it changes the manifest', (t) => {
  const { manuscript } = fixture(t);
  const run = begin(manuscript);
  const scope = path.join(manuscript, 'reviews', 'council', run.scope);
  const manifest = path.join(scope, run.revision, run.run, 'manifest.json');
  const original = fs.readFileSync(manifest);
  fs.mkdirSync(path.join(scope, '.lock'));
  const child = spawnSync(process.execPath, [
    path.join(__dirname, '../lib/council.js'), 'open', manuscript, JSON.stringify(run.settings),
  ], { encoding: 'utf8', input: JSON.stringify({ options: { authorized: true } }), timeout: 3000 });
  assert.equal(child.status, 1);
  assert.match(child.stderr, /locked/);
  assert.deepEqual(fs.readFileSync(manifest), original);
});

test('resume replaces only a report left ahead of the manifest', (t) => {
  const { manuscript, write } = fixture(t);
  const run = begin(manuscript, { debate: true });
  const folder = `reviews/council/${run.scope}/${run.revision}/${run.run}`;
  const updated = finish(manuscript, run, 'critic');
  assert.deepEqual(updated.reviewers, ['critic']);
  finish(manuscript, run, 'advocate');
  write(`${folder}/critic.md`, 'Interrupted publication.');
  finish(manuscript, run, 'editor');
  const report = path.join(manuscript, folder, 'critic.md');
  assert.match(fs.readFileSync(report, 'utf8'), /Checked the opening/);
  write(`${folder}/critic.md`, 'Altered completed report.');
  assert.throws(() => council.saveDebate(manuscript, run, {
    critic: 'Concern holds.', advocate: 'Preserve the voice.', editor: 'Consider context.',
  }, { authorized: true }), /first reading has changed/i);
  assert.deepEqual(council.readRun(manuscript, run).reviewers, roles);
  assert.equal(fs.readFileSync(report, 'utf8'), 'Altered completed report.');
});

test('Council role prompts declare read-only tool access', () => {
  for (const role of roles) {
    const source = fs.readFileSync(path.join(__dirname, '../agents', 'editorial-' + role + '.md'), 'utf8');
    assert.match(source.split('---')[1], /^tools: Read$/m);
  }
});

test('CLI writes require an explicit coordinator authorization for every operation', (t) => {
  const { manuscript } = fixture(t);
  const cli = (operation, selection, argument, data) => spawnSync(process.execPath, [
    path.join(__dirname, '../lib/council.js'), operation, manuscript, JSON.stringify(selection), ...(argument ? [argument] : []),
  ], { encoding: 'utf8', input: JSON.stringify(data), timeout: 3000 });
  const settings = { scope: '1', isolation: 'fresh-context' };
  const unauthorized = cli('open', settings, null, {});
  assert.equal(unauthorized.status, 1);
  assert.match(unauthorized.stderr, /authoriz/i);
  assert.equal(fs.existsSync(path.join(manuscript, 'reviews')), false);
  const authorized = cli('open', settings, null, { options: { authorized: true } });
  assert.equal(authorized.status, 0, authorized.stderr);
  const run = JSON.parse(authorized.stdout);
  const first = run.chunks[0];
  const record = { chunk: first.id, read: first.sources, notes: 'Opening evidence.' };
  for (const op of ['save-chunk', 'save-reading', 'save-debate']) {
    const refusal = cli(op, run, op === 'save-debate' ? null : 'critic', { data: record });
    assert.equal(refusal.status, 1);
    assert.match(refusal.stderr, /authoriz/i);
  }
  assert.deepEqual(council.readerProgress(manuscript, run, 'critic').completed, []);
  const allowed = cli('save-chunk', run, 'critic', { data: record, options: { authorized: true } });
  assert.equal(allowed.status, 0, allowed.stderr);
  assert.deepEqual(council.readerProgress(manuscript, run, 'critic').completed, [first.id]);
});

test('the coordinator can share protected spans without disclosing previous decision rows', (t) => {
  const { manuscript } = fixture(t);
  for (const [index, { disposition, source, anchor }] of [
    { disposition: 'protect', source: 'drafts/body/1-A-DRAFT.md', anchor: opening },
    { disposition: 'reject', source: 'drafts/body/3-DRAFT.md', anchor: midpoint },
  ].entries()) {
    recordDecision(manuscript, {
      findingId: 'old-council-' + index, digest: digest(anchor), disposition, source, anchor, unit: index + 1,
      reason: 'A previous reader thought the argument too abrupt.', command: 'editor-review',
    }, { authorized: true });
  }
  const run = begin(manuscript);
  const { context, protectedPassages } = council.readerInput(manuscript, run, 'critic');
  assert.ok(run.context.some(({ path: source }) => source === 'director/DECISIONS.md'));
  assert.equal(context.some(({ path: source }) => source === 'director/DECISIONS.md'), false);
  assert.deepEqual(protectedPassages, [{
    source: 'drafts/body/1-A-DRAFT.md', anchor: opening, intent: 'Preserve this deliberate choice.',
  }]);
  assert.throws(() => council.inputText(manuscript, run, 'director/DECISIONS.md'), /outside/i);
  recordDecision(manuscript, {
    findingId: 'other-decision', digest: digest(midpoint), disposition: 'protect',
    source: 'drafts/body/3-DRAFT.md', anchor: midpoint, unit: 3, command: 'editor-review',
  }, { authorized: true });
  assert.throws(() => council.readerInput(manuscript, run, 'advocate'), /inputs changed/i);
  assert.notEqual(begin(manuscript).revision, run.revision);
});

test('Council derives the active track slug and excludes records from other tracks', (t) => {
  const { project, manuscript } = fixture(t);
  const git = (...args) => {
    const result = spawnSync('git', ['-C', project, ...args], { encoding: 'utf8', timeout: 3000 });
    assert.equal(result.status, 0, result.stderr);
  };
  git('init', '-b', 'main');
  const canon = begin(manuscript);
  git('symbolic-ref', 'HEAD', 'refs/heads/track/alternate');
  const alternate = begin(manuscript);
  assert.equal(alternate.settings.track, 'alternate');
  assert.equal(begin(manuscript, { track: 'track/alternate' }).run, alternate.run);
  assert.throws(() => begin(manuscript, { track: 'canon' }), /active track/i);
  assert.throws(() => finish(manuscript, canon, 'critic'), /active track/i);
  assert.deepEqual(council.listRuns(manuscript).map(({ run }) => run), [alternate.run]);
});
