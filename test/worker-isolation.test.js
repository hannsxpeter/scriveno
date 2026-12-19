const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { collectCommandEntries, collectInstallCommandEntries, installCommandRuntime, installManifestSkillRuntime } = require('../bin/install.js');
const { NATIVE_AGENT_PROFILE, prepareRuntimeCommand } = require('../lib/command-contracts.js');
const { RUNTIMES, runtimeSurfacePaths } = require('../lib/installer-runtime-registry.js');

const installer = path.join(__dirname, '../bin/install.js');
const gateHeading = '## Worker isolation preflight';
const profileId = 'claude-2.1.353-agents-file';
const docsDir = path.join(__dirname, '../docs');
const protocolSource = fs.readFileSync(path.join(docsDir, 'subagent-spawning-protocol.md'), 'utf8');

function section(text, heading) {
  const start = text.indexOf(`\n${heading}\n`);
  assert.notEqual(start, -1, `missing ${heading}`);
  const rest = text.slice(start + heading.length + 2);
  const level = heading.match(/^#+/)[0].length;
  const next = rest.search(new RegExp(`^#{1,${level}} `, 'm'));
  return next === -1 ? rest : rest.slice(0, next);
}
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
  assert.match(gate, /read the installed `\.scriveno\/docs\/subagent-spawning-protocol\.md`\. Its verified launch list overrides/, location);
  assert.equal(gate.split(`\`${profileId}\``).length, 2, location);
  assert.match(gate, /Native `Agent` only via trusted-host profile.*never in-project, interactive, plan, acceptEdits, T3 or untested/, location);
  assert.match(gate, /only the brief and verified inputs in host-enforced scope/, location);
  assert.match(gate, /No fallback for native-only.*listed fallback with no tools except one draft write/, location);
  assert.match(gate, /Do not probe or self-certify\. If ineligible, withhold the brief\. Report `unverified` and stop if required\./, location);
  assert.doesNotMatch(gate, /;|[\u2013\u2014]|\bnever self-certify/i, location);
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
  // Exercise the helpers from the installed package, including the text the host actually sends.
  const length = JSON.parse(run([path.join(project, '.scriveno/lib/voice-profiles.js'), 'check-length'],
    JSON.stringify({ text: draft, min: 2, max: 3 })));
  assert.equal(length.count, 4);
  assert.equal(length.digest, createHash('sha256').update(draft).digest('hex'));
  assert.equal(length.ok, false);
  assert.ok(brief.prompt.startsWith(profile));
  assert.ok(brief.prompt.includes(draft));
  const check = JSON.parse(run([path.join(project, '.scriveno/lib/translation-brief.js'), 'check'],
    JSON.stringify({ language: 'fr', register: 'default', unit: '1-A', units: ['1-A'],
      identity: brief.identity, target: 'La cloche a sonné une fois.' })));
  assert.equal(check.unit, '1-A');
  assert.equal(check.language, 'fr');
}

test('the host checks hard limits before transfer and both automatic workflows recheck on resume', () => {
  const native = section(protocolSource, '### Native Agents-File Profile');
  assert.match(native, /check-length[^\n]*digest[^\n]*exclusive create/);
  assert.match(native, /translation-brief\.js prepare[\s\S]+`prompt`/);
  for (const ref of ['/scr:autopilot', '/scr:cycle']) {
    const command = sourceCommands.find(entry => entry.commandRef === ref);
    assert.match(command.content, /check-length[^\n]*pending/i, ref);
    assert.match(command.content, /existing draft[^\n]*--revise[^\n]*limits[^\n]*recheck/i, ref);
  }
});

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
    if (adapter) {
      assert.match(read(adapter), /preflight.*before dispatch/i);
      assert.match(read(adapter), /preflight before dispatch\. A native-only request without a qualified path launches nothing\. Report it unverified and stop\. Otherwise/);
    }
    assert.equal(read('.scriveno/docs/subagent-spawning-protocol.md'), protocolSource);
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

const nativeHeading = '### Native Agents-File Profile';
const profileText = section(protocolSource, nativeHeading);

function fences(text, language) {
  const blocks = [...text.matchAll(new RegExp(`^[ \\t]*\`\`\`${language}\\n([\\s\\S]*?)\\n[ \\t]*\`\`\``, 'gm'))];
  return blocks.map(match => match[1]);
}

test('the launch list names exactly one native profile and keeps the other launches', () => {
  const rows = section(protocolSource, '### Verified Launch List').split('\n')
    .filter(line => line.startsWith('| ') && !line.startsWith('| Launch'));
  assert.equal(rows.length, 3);
  const native = rows.filter(row => /native/i.test(row.split('|')[1]));
  assert.equal(native.length, 1);
  assert.ok(native[0].includes(`\`${profileId}\``));
  assert.ok(native[0].includes('(#native-agents-file-profile)'));
  assert.match(native[0], /`scr-meaning` and `scr-style` readers/);
  assert.equal(NATIVE_AGENT_PROFILE, profileId);
  assert.ok(rows.some(row => row.includes('independent restricted session')));
  assert.ok(rows.some(row => row.includes('excerpt-only session on another host')));
});

test('the documented native examples parse to the exact tested configuration', () => {
  const blocks = fences(profileText, 'json');
  assert.equal(blocks.length, 4);
  const [readerFile, drafterFile, readerSettings, drafterSettings] = blocks.map(block => JSON.parse(block));
  const fixed = {
    disallowedTools: ['Agent', 'Task'], permissionMode: 'dontAsk', effort: 'medium', model: 'claude-sonnet-5-5',
  };
  const roleConfig = file => {
    const entries = Object.entries(file);
    assert.equal(entries.length, 1);
    const [name, { description, prompt, ...rest }] = entries[0];
    assert.equal(typeof description, 'string');
    assert.equal(typeof prompt, 'string');
    return [name, rest];
  };
  assert.deepEqual(roleConfig(readerFile), ['scr-<role>', fixed]);
  assert.match(drafterFile['scr-drafter'].prompt, /^<approved STYLE-GUIDE\.md first, then drafter instructions/);
  assert.match(profileText, /For translation, order the prompt as target profile, source guide, source scene, remaining brief inputs, then the installed role instructions/);
  assert.deepEqual(roleConfig(drafterFile), ['scr-drafter', { ...fixed, tools: ['Write'] }]);
  assert.deepEqual(readerSettings, {
    autoMemoryEnabled: false,
    permissions: { allow: ['Agent(scr-<role>)', 'Task(scr-<role>)'] },
  });
  assert.deepEqual(drafterSettings, {
    autoMemoryEnabled: false,
    permissions: {
      allow: [
        'Agent(scr-drafter)', 'Task(scr-drafter)',
        'Edit(./.manuscript/drafts/body/1-A-DRAFT.md)', 'Write(./.manuscript/drafts/body/1-A-DRAFT.md)',
      ],
    },
  });
  const commands = fences(profileText, 'sh');
  assert.equal(commands.length, 1);
  assert.deepEqual(commands[0].replace(/\\\n/g, ' ').trim().split(/\s+/), [
    'CLAUDE_CODE_DISABLE_ADVISOR_TOOL=1', 'claude', '-p', '--model', 'claude-sonnet-5-5', '--effort', 'medium',
    '--restricted', '--strict-mcp-config', '--permission-mode', 'dontAsk', '--verbose',
    '--output-format', 'stream-json', '--forward-subagent-text', '--tools', 'Agent',
    '--agents', '"$agents_file"', '--settings', '"$settings_json"',
  ]);
  assert.doesNotMatch(commands[0], /<[^>\n]+>/, 'angle brackets would be shell redirections');
  assert.match(profileText, /`\$agents_file` holds the path of the private agents file and `\$settings_json` holds the settings JSON\. Keep both quoted so the shell passes each as one argument/);
  assert.doesNotMatch(profileText, /--agents <private-file>/);
  assert.match(profileText, /use `--tools Agent,Write` instead of `--tools Agent` only for a new assigned draft/);
  assert.doesNotMatch(profileText, /no-session-persistence/);
});

test('the native profile scope, validation and rejection rules hold', () => {
  const required = [
    /ten installed roles.*`scr-meaning`.*`scr-style`/,
    /benchmark reader is limited to synthetic tests/,
    /covers no other host, version or mode/,
    /No installed Scriveno command automates this launch/,
    /parent loads no project plugin and no plugin tools or context/,
    /Writer prose goes only into this file and never onto the command line/,
    /parent sees only the fixed dispatch.*no manuscript in its conversation/,
    /checks parent and child evidence against trusted controls/,
    /`api-request-shape` for the effective tool list/,
    /`prompt_snapshot` plus the initial user message/,
    /`toolUseId`, `spawnDepth` 1 and `requestShape` foreground/,
    /Exactly one child completed and none resumed/,
    /actual output from the child and make no extra write/,
    /never model self-certification/,
  ];
  for (const pattern of required) assert.match(profileText, pattern);
  assert.doesNotMatch(profileText, /;|[\u2013\u2014]/);
  const failClosed = profileText.split('**Fail closed.**')[1]?.split('\n\n')[0];
  assert.ok(failClosed, 'needs a fail closed paragraph');
  assert.match(failClosed, /ineligible and the pass unverified/);
  for (const condition of [
    'missing evidence', 'in-project or interactive launch', 'plan or acceptEdits mode', 'T3 Code', 'another version',
    'project plugin', 'nested delegation left enabled', 'advisor left enabled',
    'reused, resumed or forked parent', 'extra tool or write', 'model self-certification',
  ]) assert.ok(failClosed.includes(condition), condition);
});

test('a native-only request launches nothing and never falls back', () => {
  const nativeOnly = profileText.split('**Native-only requests.**')[1]?.split('\n\n')[0];
  assert.match(nativeOnly, /launch nothing, report unverified and stop\. Never run a standalone prompt/);
  const preflight = section(protocolSource, '## Worker Isolation Preflight');
  assert.match(preflight, /no native launch qualifies for a native-only request, launch nothing, report it unverified and stop/);
  assert.doesNotMatch(preflight, /When no native launch qualifies, use a listed clean fallback/);
});

test('tool-free research uses verified excerpts on native and fallback paths alike', () => {
  const preflight = section(protocolSource, '## Worker Isolation Preflight');
  assert.match(preflight, /A researcher on a verified path with no tools relies on the coordinator, who gathers or accepts authorized sources and supplies the relevant verified excerpts/);
  assert.match(preflight, /Only a listed launch whose evidence shows public lookup tools may let a researcher use them, with a sanitized question and no manuscript access/);
  assert.doesNotMatch(preflight, /on a verified native path may use purpose-scoped public lookup tools/);
  assert.match(profileText, /A reader gets no `tools` field/);
});

test('the draft handoff creates the destination exclusively from the validated scratch bytes', () => {
  const required = /transfers the exact validated scratch bytes to the authorized destination with one exclusive create that fails if the destination exists\. Never check for absence and then copy/;
  const notes = section(protocolSource, '### Claude Code Observations and Tested Settings');
  assert.match(notes, required);
  assert.match(profileText, /Then transfer the exact validated scratch bytes to the checked authorized destination with one exclusive create that fails if the destination exists\. Never check for absence and then copy/);
  assert.match(profileText, /If the exclusive create fails, keep the existing draft and report the pass unverified/);
  assert.doesNotMatch(protocolSource, /under Draft's (?:existing )?no-overwrite rules/);
});

test('earlier negative evidence and the in-project prohibition stay recorded', () => {
  const notes = section(protocolSource, '### Claude Code Observations and Tested Settings');
  assert.match(notes, /parent-only markers attached as `queued_command`/);
  assert.match(notes, /including workers in acceptEdits mode/);
  assert.match(notes, /writer's project or an interactive session remains ineligible/);
  assert.match(notes, /Every other native configuration is ineligible/);
});

const pinnedRoles = [
  'continuity-checker', 'drafter', 'editorial-advocate', 'editorial-critic', 'editorial-editor',
  'plan-checker', 'researcher', 'story-director', 'translator', 'voice-checker',
];

function roleMeta(text, role) {
  assert.match(role, /^[a-z]+(?:-[a-z]+)*$/);
  const meta = text.match(/^---\n([\s\S]+?)\n---/)[1];
  assert.equal(meta.match(/^name: (.+)$/m)[1], role);
  return meta;
}

test('the ten pinned role ids fit the profile with no write beyond the drafter', () => {
  const agentsDir = path.join(__dirname, '../agents');
  const roles = fs.readdirSync(agentsDir).filter(file => file.endsWith('.md')).map(file => file.slice(0, -3)).sort();
  assert.deepEqual(roles, pinnedRoles);
  const scope = profileText.split('**Scope.**')[1].split('\n\n')[0];
  const row = section(protocolSource, '### Verified Launch List').split('\n')
    .find(line => /native/i.test(line.split('|')[1] || ''));
  assert.match(row, /The ten installed roles named in Scope/);
  for (const role of pinnedRoles) {
    assert.ok(scope.includes(`\`${role}\``), `Scope names ${role}`);
    const meta = roleMeta(fs.readFileSync(path.join(agentsDir, `${role}.md`), 'utf8'), role);
    assert.equal(/^tools:.*\bWrite\b/m.test(meta), role === 'drafter', role);
  }
  const named = [...scope.matchAll(/`((?:[a-z]+-)*[a-z]+)`/g)].map(match => match[1])
    .filter(id => id !== 'scr-meaning' && id !== 'scr-style');
  assert.deepEqual(named.sort(), pinnedRoles);
  assert.match(profileText, /Only the drafter creating a new assigned draft receives `Write`/);
  assert.match(profileText, /does not copy role `tools` metadata into the child/);
});

test('the rendered Claude Code roles match the pinned ids and the source prompts', t => {
  const { project, read } = install(t, 'claude-code');
  const installed = fs.readdirSync(path.join(project, '.claude/agents')).filter(file => file.endsWith('.md'))
    .map(file => file.slice(0, -3)).sort();
  assert.deepEqual(installed, pinnedRoles);
  for (const role of pinnedRoles) {
    const text = read(`.claude/agents/${role}.md`);
    const meta = roleMeta(text, role);
    assert.equal(/^tools:.*\bWrite\b/m.test(meta), role === 'drafter', role);
    assert.equal(text, fs.readFileSync(path.join(__dirname, '../agents', `${role}.md`), 'utf8'), role);
  }
});

test('runtime guidance points to the same profile without claiming parity', () => {
  const runtime = fs.readFileSync(path.join(docsDir, 'runtime-support.md'), 'utf8');
  const adaptation = fs.readFileSync(path.join(docsDir, 'model-adaptation.md'), 'utf8');
  for (const text of [runtime, adaptation]) {
    assert.ok(text.includes(`\`${profileId}\``));
    assert.ok(text.includes('subagent-spawning-protocol.md#native-agents-file-profile'));
  }
  assert.match(runtime, /does not establish parity for other hosts, versions or modes/);
  assert.match(runtime, /native-only request, which stops unverified/);
});

for (const profile of ['core', 'writing', 'publishing', 'translation', 'specialist', 'full']) {
  test(`the ${profile} profile gates exactly its worker commands`, () => {
    const entries = collectInstallCommandEntries(profile);
    assert.ok(entries.length >= 10, `${profile} has ${entries.length} commands`);
    const gated = new Set();
    for (const { relativePath, commandRef } of entries) {
      const command = relativePath.slice(0, -3);
      const source = fs.readFileSync(path.join(sourceDir, relativePath), 'utf8');
      const prepared = prepareRuntimeCommand(source, commandRef);
      assert.equal(prepared.includes(gateHeading), workerCommands.has(command), relativePath);
      if (workerCommands.has(command)) {
        assertGate(prepared, relativePath);
        gated.add(command);
      }
    }
    assert.ok(gated.size > 0, `${profile} gates no worker command`);
  });
}
