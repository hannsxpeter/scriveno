const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { ensureNextCommandsContract } = require('../lib/command-contracts.js');
const { resolveProfileCommandKeys } = require('../lib/installer-runtime-registry.js');

const ROOT = path.join(__dirname, '..');

function sandbox(t) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'scriveno-entry-'));
  t.after(() => fs.rmSync(folder, { force: true, recursive: true }));
  const project = path.join(folder, 'project');
  const home = path.join(folder, 'home');
  const other = path.join(folder, 'unrelated');
  for (const dir of [project, home, other]) fs.mkdirSync(dir);
  const cli = (args, cwd = project) => {
    const child = spawnSync(process.execPath, [path.join(ROOT, 'bin/install.js'), ...args], {
      cwd, env: { ...process.env, HOME: home, USERPROFILE: home }, timeout: 30000, encoding: 'utf8',
    });
    assert.equal(child.error, undefined);
    return child;
  };
  function run(args, cwd) {
    const result = cli(args, cwd);
    assert.equal(result.status, 0, result.stderr);
    return JSON.parse(result.stdout);
  }
  const install = (runtimes, ...flags) => run(['--runtimes', runtimes, '--project', '--writer', '--json', ...flags]);
  return { folder, home, project, other, cli, run, install };
}

test('fresh installs expose the core onboarding and writing loop and support explicit expansion', (t) => {
  const { project, install, run } = sandbox(t);
  const preview = install('codex', '--dry-run');
  assert.equal(preview.profile, 'core');
  assert.deepEqual(fs.readdirSync(project), []);
  assert.equal(install('codex').profile, 'core');
  const commandDir = path.join(project, '.codex/commands/scr');
  for (const id of ['first-run', 'demo', 'import', 'settings', 'do', 'resume-work', 'voice-check',
    'new-work', 'profile-writer', 'voice-test', 'plan', 'draft', 'editor-review', 'submit', 'save', 'next',
    'autopilot', 'cycle', 'line-edit', 'front-matter', 'back-matter', 'catch-up', 'director', 'council',
    'continuity-check', 'outline', 'new-character']) {
    assert.match(fs.readFileSync(path.join(commandDir, id + '.md'), 'utf8'), /command:\$scr-/);
    assert.ok(fs.existsSync(path.join(project, '.codex/skills', 'scr-' + id, 'SKILL.md')), id);
  }
  assert.ok(!fs.existsSync(path.join(commandDir, 'export.md')));
  const guide = run(['first-run', '--project', project, '--json']);
  assert.equal(guide.checks.smokeOk, true);
  assert.equal(guide.checks.installedCommandCount, resolveProfileCommandKeys('core').size);
  assert.equal(guide.checks.commandCount, resolveProfileCommandKeys('full').size);
  assert.deepEqual(guide.firstPath, ['/scr:demo', 'cd scriveno-demo', '/scr:next', '/scr:draft 5', '/scr:editor-review 5', '/scr:save']);
  assert.equal(install('codex', '--profile', 'full').profile, 'full');
  assert.ok(fs.existsSync(path.join(commandDir, 'export.md')));
});

test('unqualified installs preserve each explicit project or global profile and user settings', (t) => {
  const { project, home, install, run } = sandbox(t);
  install('codex', '--profile', 'full');
  install('claude-code', '--profile', 'translation');
  run(['--runtime', 'codex', '--global', '--profile', 'publishing', '--json']);
  const settings = path.join(project, '.scriveno/settings.json');
  const raw = JSON.parse(fs.readFileSync(settings, 'utf8'));
  fs.writeFileSync(settings, JSON.stringify({ ...raw, presentation: 'editor' }));
  const marker = (base, subdir) => fs.readFileSync(path.join(base, subdir, '.scriveno-profile'), 'utf8').trim();
  const expected = { codex: 'full', 'claude-code': 'translation' };
  assert.deepEqual(install('codex,claude-code', '--dry-run').profiles, expected);
  assert.deepEqual(install('codex,claude-code').profiles, expected);
  assert.equal(marker(project, '.codex/skills'), 'full');
  assert.equal(marker(project, '.claude/commands'), 'translation');
  assert.equal(marker(home, '.codex/skills'), 'publishing');
  assert.equal(JSON.parse(fs.readFileSync(settings, 'utf8')).presentation, 'editor');
});

test('an unqualified upgrade refuses conflicting profile records before changing files', (t) => {
  const { project, install, cli } = sandbox(t);
  install('codex', '--profile', 'full');
  const file = path.join(project, '.codex/skills/.scriveno-profile');
  fs.writeFileSync(file, 'core\n');
  const settings = path.join(project, '.scriveno/settings.json');
  const before = fs.readFileSync(settings);
  const result = cli(['--runtime', 'codex', '--project', '--json']);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /select an explicit --profile/i);
  assert.deepEqual(fs.readFileSync(settings), before);
  assert.equal(fs.readFileSync(file, 'utf8'), 'core\n');
  assert.ok(fs.existsSync(path.join(project, '.codex/commands/scr/export.md')));
});

test('the aliases resolve to the same installed prompt after relocation with canonical counts', (t) => {
  const { folder, project, other, install, run } = sandbox(t);
  install('codex,claude-code');
  const moved = path.join(folder, 'relocated');
  fs.renameSync(project, moved);
  for (const [runtime, aliasPath, target, invocation] of [
    ['codex', '.codex/skills/scriveno/SKILL.md', '.codex/commands/scr/do.md', '$scr-do'],
    ['claude-code', '.claude/commands/scriveno.md', '.claude/commands/scr-do.md', '/scr-do'],
  ]) {
    const file = path.join(moved, aliasPath);
    const wrapper = fs.readFileSync(file, 'utf8');
    const pointer = wrapper.match(/^Installed command file: (.+)$/m)?.[1];
    assert.ok(pointer && !path.isAbsolute(pointer));
    assert.equal(path.resolve(path.dirname(file), pointer), path.join(moved, target));
    assert.ok(wrapper.includes(invocation));
    assert.match(wrapper, /forward the arguments/i);
    assert.ok(!wrapper.includes('Catch me up on Petra.'));
    const smoke = run(['smoke', '--runtime', runtime, '--project', moved, '--json'], other);
    assert.equal(smoke.runtimes[0].commands, resolveProfileCommandKeys('core').size);
  }
});

test('selecting an alias filename never replaces an unowned command', (t) => {
  const { project, cli } = sandbox(t);
  const alias = path.join(project, '.codex/skills/scriveno/SKILL.md');
  fs.mkdirSync(path.dirname(alias), { recursive: true });
  fs.writeFileSync(alias, 'User-defined alias\n');
  const result = cli(['--runtime', 'codex', '--project']);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /no Scriveno ownership record/);
  assert.equal(fs.readFileSync(alias, 'utf8'), 'User-defined alias\n');
  assert.ok(!fs.existsSync(path.join(project, '.scriveno/settings.json')));
});

test('older core profile markers grant no ownership of newly included command files', (t) => {
  const { project, cli } = sandbox(t);
  const marker = path.join(project, '.codex/skills/.scriveno-profile');
  const custom = path.join(project, '.codex/commands/scr/do.md');
  for (const file of [marker, custom]) fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(marker, 'core\n');
  fs.writeFileSync(custom, 'Writer-owned command\n');
  const result = cli(['--runtime', 'codex', '--project']);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /no Scriveno ownership record/);
  assert.equal(fs.readFileSync(custom, 'utf8'), 'Writer-owned command\n');
  assert.ok(!fs.existsSync(path.join(project, '.scriveno/settings.json')));
});

test('installed closeouts are smaller and preserve task-specific rules and source contents', (t) => {
  const { project, install } = sandbox(t);
  const cases = [
    ['draft', /STYLE-GUIDE\.md/, /context_profile.*minimal/, /autosave\.after/],
    ['plan', /Blocking|NEEDS REVISION/, /PLAN\.md/],
    ['publish', /KDP|kdp/, /preflight/, /manual/i],
  ];
  const sourceBefore = cases.map(([id]) => fs.readFileSync(path.join(ROOT, 'commands/scr', id + '.md'), 'utf8'));
  install('codex', '--profile', 'full');
  for (const [index, [id, ...requirements]] of cases.entries()) {
    const installed = fs.readFileSync(path.join(project, '.codex/commands/scr', id + '.md'), 'utf8');
    assert.ok(Buffer.byteLength(ensureNextCommandsContract(sourceBefore[index])) - Buffer.byteLength(installed) > 750, id);
    assert.match(installed, /conversation\.md.*Command closeouts/);
    assert.match(installed, /Next commands:/);
    assert.match(installed, /read-only/);
    for (const requirement of requirements) assert.match(installed, requirement, id);
    assert.equal(fs.readFileSync(path.join(ROOT, 'commands/scr', id + '.md'), 'utf8'), sourceBefore[index]);
  }
});

test('the installed routing prompt keeps intent, direct-command gates, and presentation settings together', (t) => {
  const { project, install } = sandbox(t);
  install('codex,claude-code');
  const routes = [
    [/Catch me up on Petra/, 'catch-up'],
    [/Continue where we left off/, 'resume-work'],
    [/This chapter feels slow/, 'pacing-analysis'],
    [/Review Chapters 5 through 10 with the three editors/, 'council'],
    [/move the departure to Thursday/, 'director'],
    [/Make this passage sound more like me/, 'voice-check'],
    [/Write the next chapter and let me review it/, 'draft'],
    [/Prepare this for Amazon/, 'publish'],
  ];
  for (const [file, prefix] of [['.codex/commands/scr/do.md', '$scr-'], ['.claude/commands/scr-do.md', '/scr-']]) {
    const text = fs.readFileSync(path.join(project, file), 'utf8');
    for (const [request, command] of routes) {
      const row = text.split('\n').find((line) => request.test(line));
      assert.ok(row?.includes(prefix + command), String(request));
    }
    assert.match(text, /suggestions? (?:grant|grants) no/i);
    assert.match(text, /approval/i);
    assert.match(text, /conversation\.md/);
  }
  const protocol = fs.readFileSync(path.join(project, '.scriveno/docs/conversation.md'), 'utf8');
  for (const mode of ['writer', 'editor', 'developer', 'developer_mode']) assert.ok(protocol.includes(mode));
  assert.match(protocol, /every mode.*(?:error|risk)/i);
});
