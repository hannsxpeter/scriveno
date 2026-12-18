const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { test } = require('node:test');
const { createHash } = require('node:crypto');
const commands = require('../data/CONSTRAINTS.json').commands;
const { analyzeProject, formatReport, getCommandAutomationPolicy } = require('../lib/auto-invoke-engine');
const { prepareInstalledCommand } = require('../lib/command-contracts');
const { AGENT_NAMES, resolveProfileCommandKeys } = require('../lib/installer-runtime-registry');

const installer = path.resolve(__dirname, '../bin/install.js');
const projectCommands = '.opencode/commands/scr';
const legacyCommands = '.config/opencode/commands/scr';
const owner = '.scriveno-runtime.json';
const target = ['--project', '--runtime', 'opencode'];

function fixture(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'scriveno-opencode-')));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const cwd = fs.mkdirSync(path.join(root, 'project'), { recursive: true });
  const home = fs.mkdirSync(path.join(root, 'home'), { recursive: true });
  const run = (args, expected = 0, executable = installer) => {
    const result = spawnSync(process.execPath, [executable, ...args], {
      cwd, env: { HOME: home, USERPROFILE: home }, encoding: 'utf8', timeout: 60000,
    });
    assert.ifError(result.error);
    assert.equal(result.status, expected, result.stderr || result.stdout);
    return result;
  };
  return { root, cwd, home, run };
}

function write(root, relative, content) {
  const file = path.join(root, relative);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

function snapshot(root) {
  return fs.readdirSync(root, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)).map((entry) => {
    const file = path.join(root, entry.name);
    const contents = entry.isDirectory() ? snapshot(file)
      : entry.isSymbolicLink() ? fs.readlinkSync(file) : fs.readFileSync(file, 'base64');
    return [entry.name, contents];
  });
}

test('OpenCode project dry run and installed Markdown use the native surface', { timeout: 120000 }, t => {
  const { cwd, root, run } = fixture(t);
  write(cwd, '.opencode/opencode.json', '{"custom":true}\n');
  write(cwd, '.opencode/agents/personal.md', '# Personal agent\n');
  const before = snapshot(root);
  const dryRun = JSON.parse(run([...target, '--profile', 'full', '--dry-run', '--json']).stdout);
  assert.equal(dryRun.targets[0].commandsDir, path.join(cwd, projectCommands));
  assert.equal(dryRun.targets[0].agentsDir, path.join(cwd, '.opencode/agents'));
  assert.equal(dryRun.writes, false);
  assert.deepEqual(snapshot(root), before);

  const installed = run([...target, '--profile', 'full', '--writer']).stdout;
  assert.match(installed, /In OpenCode, run .*\/scr\/help/);
  assert.equal(fs.readFileSync(path.join(cwd, '.opencode/opencode.json'), 'utf8'), '{"custom":true}\n');
  assert.equal(fs.readFileSync(path.join(cwd, '.opencode/agents/personal.md'), 'utf8'), '# Personal agent\n');
  const manifest = JSON.parse(fs.readFileSync(path.join(cwd, projectCommands, owner), 'utf8'));
  const bashFences = text => [...text.matchAll(/^```bash\n[\s\S]*?^```$/gm)].map(match => match[0]);
  for (const id of Object.keys(commands)) {
    const relative = `${id.replaceAll(':', '/')}.md`;
    const key = `${projectCommands}/${relative}`;
    const source = fs.readFileSync(path.resolve(__dirname, '../commands/scr', relative), 'utf8');
    const content = fs.readFileSync(path.join(cwd, key), 'utf8');
    assert.match(content, /^---\ndescription:/);
    assert.equal(content.split('$ARGUMENTS').length, 2, id);
    assert.doesNotMatch(content, /!`|\$[0-9]/, id);
    assert.deepEqual(bashFences(content).map(block => block.replaceAll("awk '{print $(5)}'", "awk '{print $5}'")),
      bashFences(source), id);
    assert.equal(manifest.files[key], createHash('sha256').update(content).digest('hex'));
  }
  const read = relative => fs.readFileSync(path.join(cwd, projectCommands, relative), 'utf8');
  assert.match(read('help.md'), /\/scr\/import <file>/);
  assert.match(read('help.md'), /\/scr\/sacred\/source-tracking/);
  assert.match(read('first-run.md'), /\/scr\/draft 5/);
  assert.match(read('next.md'), /- `\/scr\/draft 4`:/);
  assert.match(read('next.md'), /OpenCode shortcuts throughout your reply/);
  assert.match(read('sacred/concordance.md'), /argument-hint: "\[--build\] \[--search <term>\]/);
  assert.match(read('save.md'), /`\{\{LAST_COMMAND\}\}` -- `\/scr:save`/);
  const save = read('save.md');
  assert.ok(save.indexOf('$ARGUMENTS') < save.indexOf('# Save'));
  assert.match(save, /first line.*save label/i);
  assert.match(save, /Saved: T3 demo checkpoint/);
  assert.match(read('catch-up.md'), /node \.scriveno\/lib\/catch-up\.js recap/);
  assert.match(read('director.md'), /node \.scriveno\/lib\/story-director\.js inspect/);
  assert.match(read('catch-up.md'), /next\.command and next\.unit/);
  assert.match(read('catch-up.md'), /only when next\.command is editor-review/i);
  assert.match(read('catch-up.md'), /preserve a planned draft/i);
  assert.match(read('catch-up.md'), /installed shortcut.*`\/scr\/editor-review`/);
  assert.match(read('director.md'), /installed shortcut.*`\/scr\/continuity-check`/);
  assert.doesNotMatch(read('director.md'), /installed shortcut.*`\/scr\/next`/);
  assert.doesNotMatch(read('catch-up.md'), /<data-dir>|~\/\.scriveno\/lib/);
  assert.match(read('do.md'), /--runtime opencode/);
  assert.equal(fs.existsSync(path.join(cwd, legacyCommands)), false);

  const smoke = JSON.parse(run(['smoke', ...target, '--json']).stdout);
  assert.equal(smoke.ok, true);
  assert.deepEqual(smoke.runtimes[0].issues, []);
  const afterInstall = snapshot(root);
  assert.match(run(['first-run', '--project', cwd]).stdout, /4\. \/scr\/draft 5/);
  assert.match(run(['first-run', '--project', cwd, '--runtime', 'opencode', '--json']).stdout, /"opencode": \[/);
  const status = run(['status', '--project', cwd, '--trigger', '/scr/new-work', '--apply-safe']).stdout;
  assert.match(status, /Next commands:\n- `\/scr\/demo`:/);
  assert.doesNotMatch(status, /\/scr:/);
  assert.doesNotMatch(status, /suggest \/scr\/new-work/);
  const engine = path.join(cwd, '.scriveno/lib/auto-invoke-engine.js');
  const report = JSON.parse(run(['--project', cwd, '--runtime', 'opencode', '--trigger', '/scr/new-work', '--json'], 0, engine).stdout);
  assert.deepEqual(report.recommendation.suppressed.find(row => row.command === '/scr:new-work'),
    { command: '/scr:new-work', reason: 'current-command' });
  assert.equal(report.recommendation.command, '/scr:demo');
  const sync = JSON.parse(run(['sync', '--check', ...target, '--json']).stdout);
  assert.equal(sync.smoke.ok, true);
  assert.equal(sync.agents.runtimes[0].status, 'prompt-fallback-ready');
  assert.equal(sync.safeApply.appliedCount, 1);
  assert.deepEqual(snapshot(root), afterInstall);
});

for (const repair of [false, true]) {
  test(`OpenCode ${repair ? 'repair' : 'reinstall'} preserves a legacy project and its profile`, { timeout: 120000 }, t => {
    const { cwd, home, root, run } = fixture(t);
    write(cwd, `${legacyCommands}/help.md`, '# Customized legacy help\n');
    write(cwd, '.config/opencode/agents/drafter.md', '# Customized legacy agent\n');
    write(cwd, '.config/opencode/opencode.json', '{"custom":true}\n');
    const profile = repair ? 'specialist' : 'full';
    if (repair) {
      write(cwd, `${legacyCommands}/.scriveno-profile`, `${profile}\n`);
      write(cwd, '.scriveno/lib/auto-invoke-engine.js', '// Legacy engine\n');
      write(cwd, '.scriveno/lib/installer-runtime-registry.js', '// Legacy registry\n');
      write(cwd, '.scriveno/lib/catch-up.js', '// Legacy recap\n');
      write(cwd, '.scriveno/data/CONSTRAINTS.json', '{"commands":{"next":{}}}\n');
    } else write(cwd, '.scriveno/settings.json', JSON.stringify({
      version: '4.0.0', runtime: 'opencode', scope: 'project', developer_mode: false, data_dir: path.join(cwd, '.scriveno'),
      install_mode: 'non-interactive', installed_at: '2026-01-01T00:00:00.000Z', presentation: 'editor',
    }));
    const before = snapshot(root);
    const legacy = snapshot(path.join(cwd, '.config'));
    assert.equal(JSON.parse(run(['smoke', ...target, '--json'], 1).stdout).runtimes[0].profile, profile);
    const report = JSON.parse(run(['sync', '--check', ...target, '--json']).stdout);
    assert.equal(report.analysis.runtime, 'opencode');
    assert.equal(report.analysis.recommendation.command, null);
    assert.deepEqual(report.analysis.recommendation.alternatives, []);
    assert.equal(report.safeApply.appliedCount, 1);
    assert.doesNotMatch(run(['status', '--project', cwd]).stdout, /suggest \/scr\/|Next commands:\n- `\/scr\//);
    const args = repair ? ['sync', '--repair', ...target] : target;
    const dryRun = JSON.parse(run([...args, ...(repair ? [] : ['--dry-run']), '--json']).stdout);
    assert.equal(dryRun.profile, profile);
    assert.equal(dryRun.writes, false);
    assert.deepEqual(snapshot(root), before);
    const applied = JSON.parse(run([...args, ...(repair ? ['--apply'] : []), '--json']).stdout);
    assert.equal(applied.profile, profile);
    assert.equal(JSON.parse(run(['smoke', ...target, '--json']).stdout).ok, true);
    assert.equal(fs.existsSync(path.join(cwd, projectCommands, 'sacred/concordance.md')), true);
    assert.deepEqual(snapshot(path.join(cwd, '.config')), legacy);
    if (repair) {
      // A repaired project can have local markers but only global settings.
      write(home, '.scriveno/settings.json', JSON.stringify({
        version: '5.0.0', runtime: 'codex', runtimes: ['codex'], scope: 'global',
        data_dir: path.join(home, '.scriveno'), profile: 'core',
      }));
      const first = JSON.parse(run(['first-run', '--project', cwd, '--json']).stdout);
      assert.equal(first.activeRuntime, 'opencode');
      assert.equal(first.checks.installedCommandCount, resolveProfileCommandKeys(profile).size);
      const engine = path.join(cwd, '.scriveno/lib/auto-invoke-engine.js');
      assert.match(run(['--project', cwd, '--trigger', '/scr/next'], 0, engine).stdout, /Next commands:\n- `\/scr\/new-work`:/);
      for (const [relative, content] of [['lib/auto-invoke-engine.js', '// Legacy engine\n'],
        ['lib/installer-runtime-registry.js', '// Legacy registry\n'],
        ['lib/catch-up.js', '// Legacy recap\n'],
        ['data/CONSTRAINTS.json', '{"commands":{"next":{}}}\n']]) {
        const dir = path.join(cwd, '.scriveno', path.dirname(relative));
        const backup = fs.readdirSync(dir).find(name => name.startsWith(`${path.basename(relative)}.backup.`));
        assert.equal(fs.readFileSync(path.join(dir, backup), 'utf8'), content);
      }
    } else {
      assert.equal(JSON.parse(fs.readFileSync(path.join(cwd, '.scriveno/settings.json'), 'utf8')).presentation, 'editor');
    }
    assert.match(run(['status', '--project', cwd]).stdout, /Next commands:\n- `\/scr\/new-work`:/);
  });
}

for (const repair of [false, true]) {
  test(`OpenCode ${repair ? 'repair' : 'reinstall'} retains a legacy marker, ownership manifest, and profile`, { timeout: 120000 }, t => {
    const { cwd, home, run } = fixture(t);
    const profile = 'specialist';
    const files = {};
    const track = (relative, content) => {
      write(cwd, relative, content);
      files[relative] = createHash('sha256').update(content).digest('hex');
    };
    for (const id of resolveProfileCommandKeys(profile)) {
      const relative = `${id.replaceAll(':', '/')}.md`;
      const source = fs.readFileSync(path.resolve(__dirname, '../commands/scr', relative), 'utf8');
      track(`${legacyCommands}/${relative}`, prepareInstalledCommand(source));
    }
    for (const name of AGENT_NAMES) {
      const source = fs.readFileSync(path.resolve(__dirname, '../agents', `${name}.md`));
      track(`.config/opencode/agents/${name}.md`, source);
    }
    write(cwd, `${legacyCommands}/.scriveno-profile`, `${profile}\n`);
    write(cwd, `${legacyCommands}/${owner}`, JSON.stringify({ installer: 'scriveno', schema: 1, runtime: 'opencode', profile, files }, null, 2));
    const settings = {
      version: '5.0.0', runtime: 'opencode', runtimes: ['opencode'], scope: 'project', developer_mode: false,
      data_dir: path.join(cwd, '.scriveno'), install_mode: 'non-interactive', profile,
      installed_at: '2026-01-01T00:00:00.000Z', presentation: 'editor',
    };
    write(cwd, '.scriveno/settings.json', JSON.stringify(settings, null, 2));
    fs.appendFileSync(path.join(cwd, legacyCommands, 'help.md'), '\nMy help notes.\n');
    write(cwd, '.config/opencode/agents/personal.md', '# Personal agent\n');
    write(cwd, '.config/opencode/opencode.json', '{"custom":true}\n');
    const legacy = snapshot(path.join(cwd, '.config'));

    const args = repair ? ['sync', '--repair', '--apply', ...target] : [...target, '--writer'];
    assert.equal(JSON.parse(run([...args, '--json']).stdout).profile, profile);
    const smoke = JSON.parse(run(['smoke', ...target, '--json']).stdout);
    assert.equal(smoke.ok, true);
    assert.equal(smoke.runtimes[0].profile, profile);
    const migrated = JSON.parse(fs.readFileSync(path.join(cwd, projectCommands, owner), 'utf8')).files;
    assert.deepEqual(Object.keys(migrated).sort(),
      Object.keys(files).map(key => key.replace('.config/opencode/', '.opencode/')).sort());
    run(['--global', '--runtime', 'opencode', '--profile', profile, '--writer', '--silent']);
    const globalFiles = JSON.parse(fs.readFileSync(path.join(home, legacyCommands, owner), 'utf8')).files;
    assert.deepEqual(Object.keys(migrated).sort(),
      Object.keys(globalFiles).map(file => file.replace('.config/opencode/', '.opencode/')).sort());
    // Scope-specific helper paths affect command digests. Compare all bytes with a fresh project install.
    const fresh = fixture(t);
    fresh.run([...target, '--profile', profile, '--writer', '--silent']);
    assert.deepEqual(migrated, JSON.parse(fs.readFileSync(path.join(fresh.cwd, projectCommands, owner), 'utf8')).files);
    assert.deepEqual(fs.readFileSync(path.join(cwd, projectCommands, 'help.md')),
      fs.readFileSync(path.join(fresh.cwd, projectCommands, 'help.md')));
    assert.deepEqual(snapshot(path.join(cwd, '.config')), legacy);
  });
}

test('OpenCode project install and repair refuse collisions and links before publishing files', { timeout: 120000 }, t => {
  const { cwd, root, run } = fixture(t);
  write(cwd, `${legacyCommands}/.scriveno-profile`, 'core\n');
  write(cwd, `${projectCommands}/draft.md`, '# Existing custom draft\n');
  const assertBlocked = (file, reason) => {
    const before = snapshot(root);
    assert.match(run([...target, '--silent'], 1).stderr, reason);
    const repair = JSON.parse(run(['sync', '--repair', '--apply', ...target, '--json'], 1).stdout);
    assert.equal(repair.writes, false);
    const blocked = repair.blocked.find(row => row.file === path.join(cwd, file));
    assert.ok(blocked, file);
    assert.match(blocked.reason, reason);
    assert.deepEqual(snapshot(root), before);
  };
  assertBlocked(`${projectCommands}/draft.md`, /ownership record/);
  fs.unlinkSync(path.join(cwd, projectCommands, 'draft.md'));
  const outside = fs.mkdirSync(path.join(root, 'outside'), { recursive: true });
  fs.symlinkSync(outside, path.join(cwd, '.opencode/agents'), 'dir');
  assertBlocked('.opencode/agents/drafter.md', /misplaced/);
  fs.unlinkSync(path.join(cwd, '.opencode/agents'));
  run([...target, '--silent']);
  const relativeDraft = `${projectCommands}/draft.md`;
  const draft = path.join(cwd, relativeDraft);
  const original = fs.readFileSync(draft);
  const edited = Buffer.from('# Modified installed draft\n');
  write(cwd, relativeDraft, edited);
  assertBlocked(relativeDraft, /differs from its installed Scriveno copy\. Move the listed file outside the OpenCode command and agent directories, then retry\./);
  const savedEdit = path.join(cwd, 'saved-draft.md');
  fs.renameSync(draft, savedEdit);
  const repair = JSON.parse(run(['sync', '--repair', '--apply', ...target, '--json']).stdout);
  assert.equal(repair.writes, true);
  assert.equal(repair.smoke.ok, true);
  assert.deepEqual(fs.readFileSync(draft), original);
  assert.deepEqual(fs.readFileSync(savedEdit), edited);
});

test('OpenCode global install keeps the config directory and never installs into the project', { timeout: 120000 }, t => {
  const { cwd, home, run } = fixture(t);
  const global = ['--global', '--runtime', 'opencode'];
  run([...global, '--writer', '--silent']);
  const recap = fs.readFileSync(path.join(home, legacyCommands, 'catch-up.md'), 'utf8');
  assert.match(recap, /node ~\/\.scriveno\/lib\/catch-up\.js recap/);
  assert.doesNotMatch(recap, /node \.scriveno\/lib|<data-dir>/);
  assert.match(fs.readFileSync(path.join(home, legacyCommands, 'next.md'), 'utf8'), /\/scr\/next/);
  assert.match(run(['status', '--project', cwd]).stdout, /Next commands:\n- `\/scr\/new-work`:/);
  assert.equal(JSON.parse(run(['smoke', ...global, '--json']).stdout).ok, true);
  assert.deepEqual(snapshot(cwd), []);
});

test('OpenCode invocation arguments preserve the same automation policy as canonical command IDs', t => {
  for (const command of ['director --refresh', 'council --compare', 'sacred:concordance --search "the word"', 'save']) {
    const [id, ...args] = command.split(' ');
    assert.deepEqual(getCommandAutomationPolicy(['/scr/' + id.replaceAll(':', '/'), ...args].join(' ')),
      getCommandAutomationPolicy(`/scr:${command}`));
  }
  const { cwd } = fixture(t);
  const request = '/scr/sacred/concordance --search "the word"';
  const report = analyzeProject(cwd, {
    runtime: 'opencode', requestedCommand: request, availableCommandKeys: ['sacred:concordance'],
  });
  assert.equal(report.recommendation.command, '/scr:sacred:concordance --search "the word"');
  assert.ok(formatReport(report).includes('`' + request + '`'));
});
