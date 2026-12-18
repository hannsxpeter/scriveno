const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const installer = path.resolve(__dirname, '../bin/install.js');

test('Claude helper paths require a known scope and follow a relocated project', () => {
  const { generateClaudeCommandContent } = require('../bin/install');
  const entry = { commandRef: '/scr:catch-up', relativePath: 'catch-up.md' };
  const source = 'Run `node <data-dir>/lib/catch-up.js recap`.';
  assert.throws(() => generateClaudeCommandContent(entry, source), /scope/);
  const local = generateClaudeCommandContent(entry, source, false, 'core');
  assert.match(local, /node \.scriveno\/lib\/catch-up\.js recap/);
  assert.match(local, /from the manuscript project root/);
  assert.doesNotMatch(local, /~\/\.scriveno|<data-dir>/);
  const council = { commandRef: '/scr:council', relativePath: 'council.md' };
  const body = fs.readFileSync(path.resolve(__dirname, '../commands/scr/council.md'), 'utf8');
  const render = profile => generateClaudeCommandContent(council, body, false, profile);
  assert.doesNotMatch(render('core'), /beta[ -]reader/i);
  assert.match(render('core'), /profile offers `\/scr-editor-review` for ordinary review/);
  assert.match(render('full'), /profile offers `\/scr-editor-review` or `\/scr-beta-reader`/);
});

function fixture(t) {
  const root = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'scriveno-t3-test-'));
  t.after(() => fs.rmSync(root, { recursive: true }));
  const home = path.join(root, 'home');
  const project = path.join(root, 'project');
  const tmp = path.join(root, 'tmp');
  for (const dir of [home, project, tmp]) fs.mkdirSync(dir);

  function cli(args, expected = 0) {
    const child = spawnSync(process.execPath, [installer, ...args], {
      cwd: project,
      env: { HOME: home, USERPROFILE: home, TMPDIR: tmp, TEMP: tmp, TMP: tmp },
      encoding: 'utf8',
      timeout: 60000,
    });
    assert.ifError(child.error);
    assert.equal(child.status, expected, child.stderr || child.stdout);
    return child;
  }
  function json(...args) {
    return JSON.parse(cli([...args, '--json']).stdout);
  }
  return { home, project, tmp, cli, json };
}

function verifyUntouched(f, files) {
  for (const root of [f.home, f.project]) {
    assert.equal(fs.existsSync(path.join(root, '.t3')), false);
    assert.equal(fs.existsSync(path.join(root, '.t3-code')), false);
    assert.deepEqual(fs.readdirSync(path.join(root, '.t3code')), ['settings.json']);
    for (const [relative, value] of Object.entries(files)) {
      assert.equal(fs.readFileSync(path.join(root, relative), 'utf8'), value);
    }
  }
  assert.deepEqual(fs.readdirSync(f.tmp), []);
}

function seedSettings(f) {
  const files = {
    '.t3code/settings.json': '{"provider":"unchanged"}\n',
    '.codex/config.toml': 'model = "unchanged"\n',
    '.claude/settings.json': '{"permissions":{}}\n',
    '.opencode/opencode.json': '{"model":"unchanged"}\n',
    '.config/opencode/opencode.json': '{"model":"unchanged"}\n',
  };
  for (const root of [f.home, f.project]) {
    for (const [relative, value] of Object.entries(files)) {
      const file = path.join(root, relative);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, value);
    }
  }
  return files;
}

test('help presents T3 Code as a provider selector and shows scoped examples', (t) => {
  const f = fixture(t);
  const { stdout } = f.cli(['--help']);
  assert.match(stdout, /T3 Code/);
  assert.match(stdout, /--t3-provider <codex\|claude-code\|opencode>/);
  assert.match(stdout, /--runtime t3code --t3-provider claude-code --project/);
  assert.match(stdout, /defaults to Codex/);
});

test('T3 Code defaults to the Codex surface and deduplicates native selectors', (t) => {
  const f = fixture(t);
  const existing = seedSettings(f);
  const select = ['--runtimes', 'codex,t3-code,claude-code,t3code', '--project'];
  const dry = f.json(...select, '--dry-run');
  assert.deepEqual(dry.targets.map(({ runtime, commandsDir }) => [runtime, commandsDir]), [
    ['codex', path.join(f.project, '.codex/commands/scr')],
    ['claude-code', path.join(f.project, '.claude/commands')],
  ]);
  assert.equal(dry.t3.provider, 'codex');
  assert.equal(dry.t3.defaulted, true);
  assert.equal(dry.t3.firstCommand, '$scr-next');
  assert.equal(dry.writes, false);
  assert.equal(fs.existsSync(path.join(f.project, '.scriveno')), false);
  const preview = f.cli(['--runtime', 't3code', '--project', '--dry-run']).stdout;
  assert.match(preview, /T3 Code with Codex \(codex, default\)/);
  assert.match(preview, /\$scr-next/);

  const installed = f.json(...select);
  assert.deepEqual(installed.runtimes, ['codex', 'claude-code']);
  assert.deepEqual(installed.profiles, { codex: 'core', 'claude-code': 'core' });
  assert.deepEqual(installed.t3, dry.t3);
  assert.match(fs.readFileSync(path.join(f.project, '.codex/skills/scr-next/SKILL.md'), 'utf8'), /^name: "scr-next"$/m);
  assert.match(fs.readFileSync(path.join(f.project, '.claude/commands/scr-next.md'), 'utf8'), /# Next/);
  const settings = JSON.parse(fs.readFileSync(path.join(f.project, '.scriveno/settings.json'), 'utf8'));
  assert.equal(settings.runtime, 'codex');
  assert.deepEqual(settings.runtimes, ['codex', 'claude-code']);
  assert.equal(Object.hasOwn(settings, 't3'), false);
  assert.equal(fs.existsSync(path.join(f.home, '.scriveno')), false);
  const status = f.json('status', '--runtime=t3code', '--project');
  assert.equal(status.runtime, 'codex');
  assert.equal(status.t3.invocation, '$scr-new-work');
  assert.equal(status.t3.commandFile, path.join(f.project, '.codex/skills/scr-next/SKILL.md'));
  verifyUntouched(f, existing);
});

test('T3 Code uses Claude Code in global scope for profile, status, sync, repair and smoke', (t) => {
  const f = fixture(t);
  const existing = seedSettings(f);
  const provider = ['--t3-provider=claude', '--runtime=t3-code'];
  const select = [...provider, '--global'];
  const nextFile = path.join(f.home, '.claude/commands/scr-next.md');
  const translatedFile = path.join(f.home, '.claude/commands/scr-translate.md');
  const installed = f.cli([...select, '--silent', '--profile=translation']).stdout;
  assert.match(installed, /Installed .*claude-code \(translation\).*global scope/);
  assert.match(installed, /T3 Code with Claude Code \(claude-code\)/);
  assert.match(installed, /\/scr-next/);
  assert.ok(installed.includes(nextFile));
  assert.match(installed, /If the shortcut is unavailable/);
  assert.match(fs.readFileSync(translatedFile, 'utf8'), /# Translate/);

  const upgrade = f.json(...select);
  assert.deepEqual(upgrade.runtimes, ['claude-code']);
  assert.deepEqual(upgrade.profiles, { 'claude-code': 'translation' });
  assert.equal(upgrade.t3.defaulted, false);
  assert.equal(upgrade.t3.firstCommand, '/scr-next');
  assert.equal(upgrade.t3.commandFile, nextFile);
  const status = f.json('status', ...select);
  assert.equal(status.runtime, 'claude-code');
  assert.equal(status.t3.invocation, '/scr-new-work');
  assert.match(f.cli(['status', ...select]).stdout, /`\/scr-new-work`/);
  const firstRun = f.json('first-run', ...select);
  assert.equal(firstRun.activeRuntime, 'claude-code');
  assert.equal(firstRun.t3.firstCommand, '/scr-next');
  const sync = f.json('sync', '--check', ...select);
  assert.equal(sync.analysis.runtime, 'claude-code');
  assert.deepEqual(sync.smoke.runtimes.map(({ runtime, profile }) => ({ runtime, profile })), [
    { runtime: 'claude-code', profile: 'translation' },
  ]);
  assert.ok(sync.smoke.ok);
  const agents = f.json('agents', ...select);
  assert.deepEqual(agents.runtimes.map(({ runtime }) => runtime), ['claude-code']);

  const original = fs.readFileSync(nextFile, 'utf8');
  fs.unlinkSync(nextFile);
  const preview = f.json('sync', '--repair', ...select);
  assert.equal(preview.runtime, 'claude-code');
  assert.equal(preview.t3.provider, 'claude-code');
  assert.equal(preview.writes, false);
  assert.equal(fs.existsSync(nextFile), false);
  const repaired = f.json('sync', '--repair', '--apply', ...select);
  assert.equal(repaired.writes, true);
  assert.ok(repaired.smoke.ok);
  assert.equal(fs.readFileSync(nextFile, 'utf8'), original);

  const surface = f.json('surface', 'profile', 'core', ...select);
  assert.deepEqual(surface.profiles, { 'claude-code': 'core' });
  const globalRecap = fs.readFileSync(path.join(f.home, '.claude/commands/scr-catch-up.md'), 'utf8');
  assert.match(globalRecap, /node ~\/\.scriveno\/lib\/catch-up\.js recap/);
  assert.match(globalRecap, /from the manuscript project root/);
  assert.match(globalRecap, /installed shortcut.*`\/scr-editor-review`/);
  assert.equal(fs.existsSync(translatedFile), false);
  const profile = f.json('surface', 'status', ...select);
  assert.equal(profile.t3.provider, 'claude-code');
  assert.equal(profile.t3.profile, 'core');
  const smoke = f.json('smoke', ...select);
  assert.ok(smoke.ok);
  assert.deepEqual(smoke.runtimes.map(({ runtime, scope, profile }) => ({ runtime, scope, profile })), [
    { runtime: 'claude-code', scope: 'global', profile: 'core' },
  ]);
  assert.deepEqual(smoke.recordedRuntimes, ['claude-code']);
  assert.equal(fs.existsSync(path.join(f.project, '.scriveno')), false);
  verifyUntouched(f, existing);
});

test('T3 Code points to the OpenCode command and the concrete scoped manifest', (t) => {
  const f = fixture(t);
  const existing = seedSettings(f);
  const provider = ['--runtime', 't3code', '--t3-provider', 'opencode'];
  const select = [...provider, '--project'];
  const installed = f.json(...select);
  assert.deepEqual(installed.runtimes, ['opencode']);
  assert.equal(installed.t3.firstCommand, '/scr/next');
  const smoke = f.json('smoke', ...select);
  assert.ok(smoke.ok);
  const [runtime] = smoke.runtimes;
  assert.equal(runtime.runtime, 'opencode');
  assert.equal(runtime.profile, 'core');
  assert.equal(installed.t3.commandFile, path.join(runtime.paths.commands, 'next.md'));
  assert.match(fs.readFileSync(installed.t3.commandFile, 'utf8'), /# Next/);
  const status = f.json('status', ...select);
  assert.equal(status.runtime, 'opencode');
  assert.equal(status.t3.invocation, '/scr/new-work');
  assert.match(f.cli(['status', ...select]).stdout, /`\/scr\/new-work`/);
  verifyUntouched(f, existing);
});

test('invalid or contradictory T3 Code selections fail before writes', (t) => {
  const f = fixture(t);
  const cases = [
    [['--runtime', 't3codee'], /Unknown runtime/],
    [['--runtime='], /requires a value/],
    [['--runtimes=t3code,,codex'], /empty runtime/],
    [['--runtime=t3code', '--t3-provider='], /--t3-provider requires a value/],
    [['--runtime=t3code', '--t3-provider', '--project'], /--t3-provider requires a value/],
    [['--runtime=t3code', '--t3-provider=cursor'], /codex, claude-code, or opencode/],
    [['--runtime=codex', '--t3-provider=codex'], /requires --runtime t3code/],
    [['--runtime=t3code', '--t3-provider=claude', '--t3-provider=codex'], /Conflicting T3 Code providers/],
    [['--runtime=t3code', '--detected'], /cannot be combined with --detected/],
    [['--runtime=t3code', '--global', '--project'], /Select only one/],
    [['--runtime=t3code', '--profile=core', '--profile=full'], /Select only one profile/],
    [['--runtime=t3code', '--writer', '--developer'], /Select only one mode/],
    [['--runtime=t3code', '--profile='], /--profile requires a value/],
    [['status', '--runtime=t3code', '--runtime=claude-code'], /single supported runtime/],
    [['status', '--runtime=t3code', '--t3-provider=cursor'], /codex, claude-code, or opencode/],
    [['status', '--t3-provider=codex'], /requires --runtime t3code/],
    [['status', '--global'], /Unknown status argument "--global"/],
    [['first-run', '--runtime=t3code', '--t3-provider=cursor'], /codex, claude-code, or opencode/],
    [['first-run', '--t3-provider=codex'], /requires --runtime t3code/],
    [['first-run', '--global'], /Unknown (status|first-run) argument "--global"/],
    [['sync', '--repair', '--runtime=t3code'], /explicit --project or --global/],
    [['smoke', '--runtime=t3code', '--t3-provider=cursor'], /codex, claude-code, or opencode/],
    [['agents', '--t3-provider=codex'], /requires --runtime t3code/],
    [['surface', 'profile', 'core', '--runtime=t3code', '--t3-provider=cursor'], /codex, claude-code, or opencode/],
    [['surface', 'profile', 'core', '--profile=full', '--runtime=t3code'], /Select only one profile/],
  ];
  for (const [args, error] of cases) {
    const failed = f.cli(args, 1);
    assert.match(failed.stderr, error, args.join(' '));
    assert.equal(failed.stdout, '', args.join(' '));
  }
  assert.deepEqual(fs.readdirSync(f.home), []);
  assert.deepEqual(fs.readdirSync(f.project), []);
  assert.deepEqual(fs.readdirSync(f.tmp), []);
});

test('an implicit Codex selection cannot replace an existing Claude Code install', (t) => {
  const f = fixture(t);
  f.cli(['--runtime', 'claude-code', '--project', '--silent']);
  const settings = path.join(f.project, '.scriveno/settings.json');
  const original = fs.readFileSync(settings, 'utf8');
  const select = ['--runtime', 't3code', '--project'];
  for (const command of [[], ['surface', 'profile', 'translation'], ['sync', '--repair', '--apply', '--profile', 'core']]) {
    const result = f.cli([...command, ...select], 1);
    assert.match(result.stderr, /defaults to Codex.*--t3-provider/);
    assert.equal(fs.readFileSync(settings, 'utf8'), original);
    assert.equal(fs.existsSync(path.join(f.project, '.codex')), false);
  }
  assert.equal(f.json(...select, '--t3-provider', 'claude').t3.provider, 'claude-code');
});
