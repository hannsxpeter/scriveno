const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { collectCommandEntries, installCommandRuntime, installManifestSkillRuntime } = require('../bin/install.js');
const { prepareRuntimeCommand } = require('../lib/command-contracts.js');
const { RUNTIMES, runtimeSurfacePaths } = require('../lib/installer-runtime-registry.js');

const installer = path.join(__dirname, '../bin/install.js');
const gateHeading = '## Worker isolation preflight';
const sourceDir = path.join(__dirname, '../commands/scr');
const dispatch = /prompt-run fallback used|separate fresh context|fresh isolated context|(?<!not )(?<!-)\b(?:spawn|invoke)\b[^\n]{0,70}\b(?:workers?|agents?|researcher|specialist)\b|run the deep audit workers|load those bytes first in a fresh context/i;
const sourceCommands = collectCommandEntries(sourceDir).map(entry => ({
  ...entry, content: fs.readFileSync(path.join(sourceDir, entry.relativePath), 'utf8'),
}));
const knownWorkerCommands = [
  'autopilot', 'autopilot-publish', 'autopilot-translate', 'back-translate',
  'beta-reader', 'continuity-check', 'council', 'director', 'draft',
  'editor-review', 'map-manuscript', 'plan', 'prepublish-review', 'quick-write',
  'research', 'scan', 'track', 'translate', 'voice-check', 'voice-test',
];
const workerCommands = new Set([
  ...knownWorkerCommands,
  ...sourceCommands.filter(({ content }) => dispatch.test(content))
    .map(({ relativePath }) => relativePath.slice(0, -3)),
]);

function install(t, runtime, { profile = 'full', provider } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'scriveno-worker-isolation-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const home = path.join(root, 'home');
  const project = path.join(root, 'project');
  fs.mkdirSync(home);
  fs.mkdirSync(project);
  const providerArgs = provider ? ['--t3-provider', provider] : [];
  const env = {
    PATH: process.env.PATH, HOME: home, USERPROFILE: home,
    XDG_CONFIG_HOME: path.join(home, '.config'), XDG_DATA_HOME: path.join(home, '.data'),
    APPDATA: path.join(home, 'AppData'), LOCALAPPDATA: path.join(home, 'LocalAppData'),
    TMP: root, TEMP: root, TMPDIR: root,
    ...(process.platform === 'win32' && { SystemRoot: process.env.SystemRoot }),
  };
  function run(args, input) {
    const child = spawnSync(process.execPath, args, {
      cwd: project, env, input, timeout: 60_000, encoding: 'utf8',
    });
    assert.ifError(child.error);
    assert.equal(child.status, 0, child.stderr);
    return child.stdout;
  }
  run([
    installer, '--project', '--writer', '--silent', '--profile', profile,
    '--runtime', runtime, ...providerArgs,
  ]);
  assert.deepEqual(fs.readdirSync(root).sort(), ['home', 'project']);
  assert.deepEqual(fs.readdirSync(home), []);
  return { project, run, read: file => fs.readFileSync(path.join(project, file), 'utf8') };
}

function assertGate(content, location) {
  const sections = content.split(gateHeading);
  assert.equal(sections.length, 2, `${location} needs exactly one isolation preflight`);
  const [prefix, afterHeading] = sections;
  const [gate] = afterHeading.trimStart().split('\n\n');
  assert.match(prefix, /^---\n[\s\S]+?\n---\n/);
  assert.match(prefix, /^# [^\n]+\n\n$/m, location);
  assert.ok(Buffer.byteLength(`${gateHeading}\n\n${gate}\n`) <= 575, location);
  assert.match(gate, /Before dispatch read.*in the installed `\.scriveno` data directory.*verified launch list overrides shorthand/);
  assert.match(gate, /Never use Claude Code native `Agent`.*tested or unproven.*plan.*acceptEdits/);
  assert.match(gate, /only the brief and verified inputs.*host-enforced scope/);
  assert.match(gate, /listed clean fallback.*all tools off except the drafter’s single assigned output write/);
  assert.match(gate, /Do not probe or self-certify/);
  assert.match(gate, /withhold the brief.*unverified.*stop if required/);
  assert.match(gate, /docs\/subagent-spawning-protocol\.md/);
}

const surfaces = [
  { runtime: 'claude-code', prefix: '.claude/commands/scr-' },
  { runtime: 'codex', prefix: '.codex/commands/scr/', adapter: '.codex/skills/scr-draft/SKILL.md' },
  { runtime: 'opencode', prefix: '.opencode/commands/scr/' },
  { runtime: 'cursor', prefix: '.cursor/commands/scr/' },
  { runtime: 'generic', prefix: '.scriveno/skills/commands/scr/', adapter: '.scriveno/skills/SKILL.md' },
];

test('requires a canonical command identity and covers worker dispatch described in source', () => {
  assert.throws(() => prepareRuntimeCommand('# Draft\n'), /canonical Scriveno command reference/);
  assert.throws(() => prepareRuntimeCommand('# Draft\n', 'draft'), /canonical Scriveno command reference/);
  for (const { relativePath, commandRef, content } of sourceCommands) {
    assert.equal(prepareRuntimeCommand(content, commandRef).includes(gateHeading),
      workerCommands.has(relativePath.slice(0, -3)), relativePath);
  }
});

test('preserves isolation for known workers regardless of source phrasing', () => {
  const source = '---\ndescription: Writer workflow\n---\n\n# Test command\n\nUse the requested workflow.\n';
  for (const command of knownWorkerCommands) {
    const ref = `/scr:${command}`;
    assert.ok(sourceCommands.some(({ commandRef }) => commandRef === ref), ref);
    assertGate(prepareRuntimeCommand(source, ref), ref);
  }
});

function smokeInstalledHelpers({ project, run }) {
  const guide = Array.from({ length: 8 }, (_, index) => `Voice rule ${index + 1}.`).join('\n');
  const draft = 'The bell sounded once.';
  const profile = 'Use concise French.';
  const files = {
    'config.json': JSON.stringify({ work_type: 'scripture_biblical', translation_philosophy: 'formal_equivalence' }),
    'STYLE-GUIDE.md': guide,
    'OUTLINE.md': '1. The bell\n',
    'plans/1-A-PLAN.md': 'Describe the bell.',
    'drafts/body/1-A-DRAFT.md': draft,
    'voice/profiles/translation/fr/default.md': profile,
  };
  for (const [file, contents] of Object.entries(files)) {
    const target = path.join(project, '.manuscript', file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, contents);
  }
  const scope = JSON.parse(run([path.join(project, '.scriveno/lib/voice-profiles.js'), 'review-scope', '1']));
  assert.deepEqual(scope.drafts, [{ file: 'drafts/body/1-A-DRAFT.md', text: draft }]);
  assert.equal(scope.guide.text, guide);
  const brief = JSON.parse(run([path.join(project, '.scriveno/lib/translation-brief.js'), 'prepare'],
    JSON.stringify({ language: 'fr', register: 'default', unit: '1-A', units: ['1-A'] })));
  assert.deepEqual(brief.inputs.slice(0, 3).map(({ kind, text }) => [kind, text]), [
    ['target-profile', profile], ['source-guide', guide], ['source', draft],
  ]);
  assert.equal(brief.inputs.at(-1).sacred_mode.translation_philosophy, 'formal_equivalence');
}

for (const { runtime, prefix, adapter } of surfaces) {
  test(`installs the worker isolation preflight for ${runtime} workers only`, t => {
    const fixture = install(t, runtime);
    const { read } = fixture;
    const installedPath = command => `${prefix}${command}.md`;
    for (const command of workerCommands) {
      const location = installedPath(command);
      assertGate(read(location), location);
    }
    for (const local of ['next', 'progress', 'save']) {
      assert.ok(!read(installedPath(local)).includes(gateHeading), installedPath(local));
    }
    if (adapter) assert.match(read(adapter), /preflight.*before dispatch/i);
    if (runtime === 'claude-code') {
      const protocol = read('.scriveno/docs/subagent-spawning-protocol.md');
      assert.match(protocol, /inherited conversation, attachments, prior worker output/);
      assert.match(protocol, /separate synthetic project.*denial of access to an unrelated synthetic file/);
      assert.match(protocol, /all tools disabled and no workspace access/);
      assert.match(protocol, /-p --restricted --strict-mcp-config --no-session-persistence --permission-mode dontAsk/);
      assert.match(protocol, /Use `--tools ''`/);
      assert.match(protocol, /Write\(\.\/\.manuscript\/drafts\/body\/1-A-DRAFT\.md\)/);
      assert.match(protocol, /queued_command/);
      smokeInstalledHelpers(fixture);
    }
  });
}

test('registry command layouts without their own CLI fixture receive the gate', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'scriveno-worker-registry-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const [key, runtime] of Object.entries(RUNTIMES)) {
    if (runtime.type === 'guided-mcp' || surfaces.some(({ runtime }) => runtime === key)) continue;
    const { commands, skills, agents } = runtimeSurfacePaths(key, root, 'project');
    const log = () => {};
    if (runtime.type === 'skills') {
      installManifestSkillRuntime({ ...runtime, skills_dir_project: skills }, false, log, 'full');
    } else {
      const target = { ...runtime, commands_dir_project: commands, agents_dir_project: agents };
      installCommandRuntime(target, false, log, 'full');
    }
    for (const command of workerCommands) {
      const location = path.join(commands, `${command}.md`);
      assertGate(fs.readFileSync(location, 'utf8'), location);
    }
  }
});

for (const [provider, location] of [
  ['claude-code', '.claude/commands/scr-draft.md'], ['codex', '.codex/commands/scr/draft.md'],
]) {
  test(`T3 with the ${provider} provider receives the same protection`, t => {
    const { read } = install(t, 't3code', { profile: 'core', provider });
    assertGate(read(location), location);
  });
}
