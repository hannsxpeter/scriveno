const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const {
  analyzeProject,
  buildRouteGraph,
  collectSafeApplyActions,
  formatReport,
  getCommandAutomationPolicy,
} = require('../lib/auto-invoke-engine');
const constraints = require('../data/CONSTRAINTS.json');

const scanAuditors = [
  'continuity-auditor',
  'place-geography-auditor',
  'relationship-conflict-auditor',
  'research-gap-auditor',
  'voice-risk-auditor',
];
const translationReviewers = ['blind meaning reviewer', 'target style reviewer'];

function project(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'scriveno-agent-routes-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

function commandAgents(report, command = report.recommendation.command) {
  return report.automation.spawnCandidates.find(candidate => candidate.command === command)?.agents || [];
}

test('requested Quick Write modes keep drafting in context and add only the selected specialists', t => {
  const root = project(t);
  for (const [runtime, requestedCommand, command, lane, agents] of [
    ['claude', '/scr:quick-write', '/scr:quick-write', 'mixed', []],
    ['codex', '$scr-quick-write --discuss', '/scr:quick-write --discuss', 'mixed', []],
    ['opencode', '/scr/quick-write --research', '/scr:quick-write --research', 'agent-ready', ['researcher']],
    ['codex', '$scr-quick-write --full', '/scr:quick-write --full', 'agent-ready',
      ['researcher', 'continuity-checker', 'voice-checker']],
  ]) {
    const report = analyzeProject(root, { runtime, requestedCommand });
    assert.equal(report.recommendation.command, command);
    assert.equal(getCommandAutomationPolicy(requestedCommand).lane, lane);
    assert.deepEqual(commandAgents(report), agents);
    assert.equal(report.automation.execution, 'recommendation-only');
  }
});

test('Director and Scan add read-only specialists only when deep diagnostics are requested', t => {
  const root = project(t);
  for (const [requestedCommand, command, lane, agents] of [
    ['/scr/director --focus kitchen', '/scr:director --focus kitchen', 'read-only', []],
    ['$scr-director --deep --focus kitchen', '/scr:director --deep --focus kitchen', 'read-only', ['story-director']],
    ['/scr/director --refresh --deep', '/scr:director --refresh --deep', 'manual-gated', []],
    ['/scr/scan --quiet', '/scr:scan --quiet', 'local-helper', []],
    ['/scr/scan --quiet --deep', '/scr:scan --quiet --deep', 'agent-ready', scanAuditors],
  ]) {
    const report = analyzeProject(root, { requestedCommand });
    assert.equal(report.recommendation.command, command);
    assert.equal(report.automation.mode, lane);
    assert.deepEqual(commandAgents(report), agents);
    assert.equal(report.automation.manualGates.some(gate => gate.command === command), lane === 'manual-gated');
    assert.match(formatReport(report), /Spawned agents:\n- none/);
    assert.equal(collectSafeApplyActions(root, { analysis: report }).appliedCount, 1);
    assert.deepEqual(fs.readdirSync(root), []);
  }
});

test('Scan keeps its selected mode when a draft candidate is also available', t => {
  const root = project(t);
  const manuscript = path.join(root, '.manuscript');
  fs.mkdirSync(path.join(manuscript, 'plans'), { recursive: true });
  fs.writeFileSync(path.join(manuscript, 'STATE.md'), '# State\n');
  fs.writeFileSync(path.join(manuscript, 'plans/1-arrival-PLAN.md'), '# Arrival\n');
  for (const [requestedCommand, mode, agents] of [
    ['/scr:scan', 'local-helper', []],
    ['/scr:scan --deep', 'agent-ready', scanAuditors],
  ]) {
    const report = analyzeProject(root, { requestedCommand });
    assert.equal(report.recommendation.command, requestedCommand);
    assert.ok(commandAgents(report, '/scr:draft 1').includes('drafter'));
    assert.equal(report.automation.mode, mode);
    assert.deepEqual(commandAgents(report), agents);
  }
});

function translationProject(t) {
  const root = project(t);
  const evidence = {
    'STATE.md': '# State\n',
    'config.json': JSON.stringify({ work_type: 'novel', voice: { calibrated: true } }),
    'STYLE-GUIDE.md': Array.from({ length: 8 }, (_, index) => 'Voice preference ' + index).join('\n'),
    'drafts/body/1-arrival-DRAFT.md': '# Arrival\n\nElias arrived.',
    'reviews/1-arrival-REVIEW.md': 'A strong opening.\n',
    'translation/fr/drafts/1-arrival-DRAFT.md': '# Arrivée\n\nElias est arrivé.',
    'CONTEXT.md': '# Current project handoff\n',
  };
  for (const [name, text] of Object.entries(evidence)) {
    const file = path.join(root, '.manuscript', name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
  }
  return root;
}

test('explicit and inferred translation verification report the two independent review roles', t => {
  const root = translationProject(t);
  const implied = analyzeProject(root);
  assert.equal(implied.recommendation.command, '/scr:back-translate fr');
  assert.deepEqual(commandAgents(implied), translationReviewers);

  const explicit = analyzeProject(root, { requestedCommand: '$scr-back-translate fr --register neutral', runtime: 'codex' });
  assert.equal(explicit.recommendation.command, '/scr:back-translate fr --register neutral');
  assert.deepEqual(commandAgents(explicit), translationReviewers);
  assert.deepEqual(commandAgents(explicit, '/scr:back-translate fr'), translationReviewers);

  const other = analyzeProject(root, { requestedCommand: '/scr:progress' });
  assert.equal(other.recommendation.command, '/scr:progress');
  assert.deepEqual(commandAgents(other, '/scr:back-translate fr'), translationReviewers);

  const limited = analyzeProject(root, { availableCommandKeys: ['progress'] });
  assert.equal(limited.recommendation.command, '/scr:progress');
  assert.deepEqual(limited.automation.spawnCandidates, []);

  const manuscript = path.join(root, '.manuscript');
  const translatedDraft = path.join(manuscript, 'translation/fr/drafts/1-arrival-DRAFT.md');
  const canonicalReport = path.join(manuscript, 'translation/fr/BACK-TRANSLATION-REPORT.md');
  const older = new Date('2026-01-01T00:00:00Z');
  fs.utimesSync(translatedDraft, older, older);
  fs.utimesSync(path.join(manuscript, 'drafts/body/1-arrival-DRAFT.md'), older, older);
  fs.writeFileSync(canonicalReport, '# Complete French verification\n');
  const verified = analyzeProject(root);
  assert.notEqual(verified.recommendation.command, '/scr:back-translate');
  assert.equal(verified.automation.spawnCandidates.some(candidate => candidate.command.startsWith('/scr:back-translate')), false);

  fs.rmSync(path.join(manuscript, 'translation'), { recursive: true });
  fs.writeFileSync(path.join(manuscript, 'config.json'), JSON.stringify({
    work_type: 'novel', voice: { calibrated: true }, target_languages: ['fr'],
  }));
  const configured = analyzeProject(root);
  assert.notEqual(configured.recommendation.command, '/scr:back-translate');
  assert.equal(configured.automation.spawnCandidates.some(candidate => candidate.command.startsWith('/scr:back-translate')), false);
});

for (const [scenario, filename, status, sourceIsNewer, pending] of [
  ['legacy full report', 'REPORT', '', false, false],
  ['explicitly complete full report', 'REPORT', 'complete', false, false],
  ['source edited after the full report', 'REPORT', 'complete', true, true],
  ['partial full report', 'REPORT', 'partial (one unit unchecked)', false, true],
  ['blocked full report', 'REPORT', 'blocked', false, true],
  ['unverified full report', 'REPORT', 'unverified', false, true],
  ['scoped review only', 'REVIEW', 'complete', false, true],
]) {
  test('translation verification routing checks ' + scenario, t => {
    const root = translationProject(t);
    const manuscript = path.join(root, '.manuscript');
    const older = new Date('2026-01-01T00:00:00Z');
    const reported = new Date('2026-01-02T00:00:00Z');
    const revised = new Date('2026-01-03T00:00:00Z');
    const source = path.join(manuscript, 'drafts/body/1-arrival-DRAFT.md');
    const translated = path.join(manuscript, 'translation/fr/drafts/1-arrival-DRAFT.md');
    const canonical = path.join(manuscript, 'translation/fr/BACK-TRANSLATION-' + filename + '.md');
    fs.utimesSync(source, sourceIsNewer ? revised : older, sourceIsNewer ? revised : older);
    fs.utimesSync(translated, older, older);
    fs.writeFileSync(canonical, '# French verification\n\n' + (status ? '**Review status:** ' + status + '\n' : ''));
    fs.utimesSync(canonical, reported, reported);
    fs.utimesSync(path.join(manuscript, 'STATE.md'), older, older);
    fs.utimesSync(path.join(manuscript, 'CONTEXT.md'), revised, revised);
    const report = analyzeProject(root);
    assert.equal(report.signals.translation.verificationPending, pending);
    assert.equal(report.recommendation.command === '/scr:back-translate fr', pending);
    assert.deepEqual(commandAgents(report, '/scr:back-translate fr'), pending ? translationReviewers : []);
  });
}

for (const [status, pending] of [['complete', false], ['', false], ['partial', true]]) {
  test('translation verification reads a large ' + (status || 'legacy') + ' report header', t => {
    const root = translationProject(t);
    const reportPath = path.join(root, '.manuscript/translation/fr/BACK-TRANSLATION-REPORT.md');
    const header = '# French verification\n\n' + (status ? '**Review status:** ' + status + '\n\n' : '');
    const body = '## Detailed Comparison\n\n' + '| Source segment | Translated segment |\n'.repeat(60_000);
    fs.writeFileSync(reportPath, header + body);
    assert.ok(fs.statSync(reportPath).size > 2 * 1024 * 1024);
    const report = analyzeProject(root);
    assert.equal(report.signals.translation.verificationPending, pending);
    assert.equal(report.recommendation.command === '/scr:back-translate fr', pending);
  });
}

test('translation verification remains due when the full report header exceeds the read limit', t => {
  const root = translationProject(t);
  const reportPath = path.join(root, '.manuscript/translation/fr/BACK-TRANSLATION-REPORT.md');
  const preamble = '# French verification\n\n' + 'Review preamble.\n'.repeat(1_000);
  assert.ok(Buffer.byteLength(preamble) > 16 * 1024);
  fs.writeFileSync(reportPath, preamble + '\n**Review status:** partial\n\n## Detailed Comparison\n');

  const report = analyzeProject(root);
  assert.equal(report.signals.translation.verificationPending, true);
  assert.equal(report.recommendation.command, '/scr:back-translate fr');
});

test('worker candidates respect host isolation, installed command filters and the current trigger', t => {
  const root = project(t);
  const cases = [
    { requestedCommand: '$scr-director --deep', availableCommandKeys: ['help'] },
    { requestedCommand: '/scr:scan --deep', trigger: '/scr/scan', availableCommandKeys: ['help', 'scan'] },
    { requestedCommand: '/scr:council', capabilities: { isolatedReviewers: false }, availableCommandKeys: ['help', 'council'] },
  ];
  for (const options of cases) {
    const report = analyzeProject(root, options);
    assert.equal(report.recommendation.command, '/scr:help');
    assert.deepEqual(report.automation.spawnCandidates, []);
  }

  const compare = analyzeProject(root, {
    requestedCommand: '/scr/council --compare 2',
    capabilities: { isolatedReviewers: false },
    availableCommandKeys: ['help', 'council'],
  });
  assert.equal(compare.recommendation.command, '/scr:council --compare 2');
  assert.equal(compare.automation.mode, 'read-only');
  assert.deepEqual(compare.automation.spawnCandidates, []);
});

test('the route graph exposes default and flag-specific worker candidates for every shipped agent', () => {
  const graph = buildRouteGraph();
  const node = name => graph.nodes.find(entry => entry.name === name);
  const modeAgents = name => Object.fromEntries(node(name).modes.map(mode => [mode.command, mode.agents]));
  assert.deepEqual(node('quick-write').agents, []);
  assert.deepEqual(modeAgents('quick-write'), {
    '/scr:quick-write --full': ['researcher', 'continuity-checker', 'voice-checker'],
    '/scr:quick-write --research': ['researcher'],
    '/scr:quick-write --discuss': [],
  });
  assert.deepEqual(node('director').agents, []);
  assert.deepEqual(modeAgents('director'), {
    '/scr:director --refresh': [],
    '/scr:director --deep': ['story-director'],
  });
  assert.deepEqual(node('scan').agents, []);
  assert.deepEqual(modeAgents('scan'), { '/scr:scan --deep': scanAuditors });
  assert.deepEqual(node('back-translate').agents, translationReviewers);
  assert.deepEqual(modeAgents('council'), { '/scr:council --compare': [] });

  const installed = fs.readdirSync(path.join(__dirname, '../agents'))
    .filter(file => file.endsWith('.md')).map(file => path.basename(file, '.md'));
  const routed = new Set(graph.nodes.flatMap(entry => [
    ...entry.agents, ...(entry.modes || []).flatMap(mode => mode.agents),
  ]));
  assert.deepEqual(installed.filter(agent => !routed.has(agent)), []);
});

test('the full route graph connects every command and represents Sacred help as discovery', () => {
  const graph = buildRouteGraph();
  const neighbors = new Map(graph.nodes.map(node => [node.id, []]));
  for (const { from, to } of graph.edges) {
    neighbors.get(from).push(to);
    neighbors.get(to).push(from);
  }

  const visited = new Set(['/scr:help']);
  for (const command of visited) {
    for (const neighbor of neighbors.get(command)) visited.add(neighbor);
  }
  assert.deepEqual(graph.nodes.map(node => node.id).filter(id => !visited.has(id)), []);
  assert.ok(graph.edges.some(edge => edge.from === '/scr:help' && edge.to === '/scr:sacred:source-tracking' &&
    edge.type === 'family-discovery'));

  const subset = buildRouteGraph({ ...constraints, commands: { help: constraints.commands.help } });
  assert.deepEqual(subset.edges, []);
});
