const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawnSync } = require('node:child_process');

const {
  copyDir,
  RUNTIMES,
  parseArgs,
  resolveInstallRequest,
  collectCommandEntries,
  collectAgentEntries,
  cleanCodexSkillDirs,
  cleanCodexAgentFiles,
  commandRefToCodexSkillName,
  commandRefToClaudeInvocation,
  commandRefToCodexInvocation,
  commandEntryToFlatCommandFileName,
  generateClaudeCommandContent,
  cleanFlatCommandFiles,
  generateCodexAgentMetadata,
  generateCodexSkill,
  generateSkillManifest,
  buildInstallDryRun,
  buildFilesystemMcpCommand,
  formatInstallDryRunReport,
  generatePerplexitySetupGuide,
} = require('../bin/install.js');

const ROOT = path.join(__dirname, '..');

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

describe('Installer copyDir', () => {
  it('copies files to temp directory', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'scriveno-test-'));
    try {
      const src = path.join(ROOT, 'commands', 'scr');
      const dest = path.join(tmpDir, 'scr');
      const count = copyDir(src, dest);
      assert.ok(count > 0, `Expected files to be copied, got count ${count}`);
      assert.ok(
        fs.existsSync(path.join(dest, 'demo.md')),
        'demo.md should exist in copied output'
      );
    } finally {
      fs.rmSync(tmpDir, { recursive: true });
    }
  });

  it('returns 0 for non-existent source', () => {
    const count = copyDir('/tmp/nonexistent-scriveno-path', '/tmp/nonexistent-scriveno-dest');
    assert.equal(count, 0);
  });

  it('copies nested directories', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'scriveno-test-'));
    try {
      const src = path.join(ROOT, 'commands');
      const dest = path.join(tmpDir, 'commands');
      const count = copyDir(src, dest);
      assert.ok(count > 0, `Expected files to be copied, got count ${count}`);
      // Verify nested sacred/ subdirectory was copied
      assert.ok(
        fs.existsSync(path.join(dest, 'scr', 'sacred', 'concordance.md')),
        'nested sacred/concordance.md should exist'
      );
    } finally {
      fs.rmSync(tmpDir, { recursive: true });
    }
  });
});

describe('agent inventory', () => {
  it('installs only executable agent prompts with explicit metadata', () => {
    const entries = collectAgentEntries(path.join(ROOT, 'agents'));
    assert.deepStrictEqual(
      entries.map((entry) => entry.name),
      ['continuity-checker', 'drafter', 'editorial-advocate', 'editorial-critic', 'editorial-editor', 'plan-checker', 'researcher', 'story-director', 'translator', 'voice-checker']
    );
    assert.ok(entries.every((entry) => entry.description));
  });
});

describe('Installer RUNTIMES', () => {
  it('has entries for all supported runtimes', () => {
    assert.ok('claude-code' in RUNTIMES, 'missing claude-code runtime');
    assert.ok('cursor' in RUNTIMES, 'missing cursor runtime');
    assert.ok('gemini-cli' in RUNTIMES, 'missing gemini-cli runtime');
    assert.ok('codex' in RUNTIMES, 'missing codex runtime');
    assert.ok('opencode' in RUNTIMES, 'missing opencode runtime');
    assert.ok('copilot' in RUNTIMES, 'missing copilot runtime');
    assert.ok('windsurf' in RUNTIMES, 'missing windsurf runtime');
    assert.ok('antigravity' in RUNTIMES, 'missing antigravity runtime');
    assert.ok('manus' in RUNTIMES, 'missing manus runtime');
    assert.ok('perplexity-desktop' in RUNTIMES, 'missing perplexity-desktop runtime');
  });

  it('each runtime has required directory properties for its type', () => {
    for (const [name, runtime] of Object.entries(RUNTIMES)) {
      assert.ok('type' in runtime, `runtime "${name}" missing property "type"`);
      assert.ok('detect' in runtime, `runtime "${name}" missing property "detect"`);
      assert.equal(
        typeof runtime.detect,
        'function',
        `runtime "${name}" detect should be a function`
      );

      if (runtime.type === 'commands') {
        const commandProps = [
          'commands_dir_global',
          'commands_dir_project',
          'agents_dir_global',
          'agents_dir_project',
        ];
        for (const prop of commandProps) {
          assert.ok(prop in runtime, `commands runtime "${name}" missing property "${prop}"`);
        }
      } else if (runtime.type === 'skills') {
        const skillProps = ['skills_dir_global', 'skills_dir_project'];
        for (const prop of skillProps) {
          assert.ok(prop in runtime, `skills runtime "${name}" missing property "${prop}"`);
        }
      } else if (runtime.type === 'guided-mcp') {
        const guidedProps = ['guide_dir_global', 'guide_dir_project'];
        for (const prop of guidedProps) {
          assert.ok(prop in runtime, `guided runtime "${name}" missing property "${prop}"`);
        }
      }
    }
  });
});

describe('RUNTIMES type classification', () => {
  it('every entry has a recognized runtime type', () => {
    for (const [name, runtime] of Object.entries(RUNTIMES)) {
      assert.ok(
        runtime.type === 'commands' || runtime.type === 'skills' || runtime.type === 'guided-mcp',
        `runtime "${name}" has invalid type "${runtime.type}"`
      );
    }
  });

  it('command-directory runtimes have type commands', () => {
    const commandRuntimes = [
      'claude-code', 'cursor', 'gemini-cli',
      'opencode', 'copilot', 'windsurf', 'antigravity',
    ];
    for (const name of commandRuntimes) {
      assert.ok(name in RUNTIMES, `missing runtime "${name}"`);
      assert.equal(RUNTIMES[name].type, 'commands', `runtime "${name}" should have type "commands"`);
      assert.ok('commands_dir_global' in RUNTIMES[name], `runtime "${name}" missing commands_dir_global`);
      assert.ok('commands_dir_project' in RUNTIMES[name], `runtime "${name}" missing commands_dir_project`);
      assert.ok('agents_dir_global' in RUNTIMES[name], `runtime "${name}" missing agents_dir_global`);
      assert.ok('agents_dir_project' in RUNTIMES[name], `runtime "${name}" missing agents_dir_project`);
    }
  });

  it('skill-file runtimes have type skills with skills_dir properties', () => {
    const skillRuntimes = ['codex', 'manus', 'generic'];
    for (const name of skillRuntimes) {
      assert.ok(name in RUNTIMES, `missing runtime "${name}"`);
      assert.equal(RUNTIMES[name].type, 'skills', `runtime "${name}" should have type "skills"`);
      assert.ok('skills_dir_global' in RUNTIMES[name], `runtime "${name}" missing skills_dir_global`);
      assert.ok('skills_dir_project' in RUNTIMES[name], `runtime "${name}" missing skills_dir_project`);
    }
  });

  it('codex runtime keeps command and agent mirror paths alongside skills', () => {
    assert.equal(RUNTIMES.codex.type, 'skills');
    assert.ok('commands_dir_global' in RUNTIMES.codex);
    assert.ok('commands_dir_project' in RUNTIMES.codex);
    assert.ok('agents_dir_global' in RUNTIMES.codex);
    assert.ok('agents_dir_project' in RUNTIMES.codex);
    assert.equal(RUNTIMES.codex.skill_style, 'per-command');
    assert.equal(RUNTIMES.codex.agent_metadata, 'toml');
  });

  it('only Codex declares native agent metadata generation', () => {
    for (const [name, runtime] of Object.entries(RUNTIMES)) {
      if (name === 'codex') {
        assert.equal(runtime.agent_metadata, 'toml');
      } else {
        assert.ok(!('agent_metadata' in runtime), `runtime "${name}" should not declare Codex agent metadata`);
      }
    }
  });

  it('guided runtimes have guide_dir properties', () => {
    const guidedRuntimes = ['perplexity-desktop'];
    for (const name of guidedRuntimes) {
      assert.ok(name in RUNTIMES, `missing runtime "${name}"`);
      assert.equal(RUNTIMES[name].type, 'guided-mcp', `runtime "${name}" should have type "guided-mcp"`);
      assert.ok('guide_dir_global' in RUNTIMES[name], `runtime "${name}" missing guide_dir_global`);
      assert.ok('guide_dir_project' in RUNTIMES[name], `runtime "${name}" missing guide_dir_project`);
    }
  });

  it('generic runtime has correct label and detect returns false', () => {
    assert.equal(RUNTIMES.generic.label, 'Generic (SKILL.md)');
    assert.equal(RUNTIMES.generic.detect(), false);
  });

  it('generic runtime is the last entry in RUNTIMES', () => {
    const keys = Object.keys(RUNTIMES);
    assert.equal(keys[keys.length - 1], 'generic');
  });

  it('manus runtime has type skills and detects via ~/.manus/ or Manus.app', () => {
    assert.equal(RUNTIMES.manus.type, 'skills');
    assert.equal(typeof RUNTIMES.manus.detect, 'function');
    // detect() returns a boolean (may be true or false depending on environment)
    assert.equal(typeof RUNTIMES.manus.detect(), 'boolean');
  });

  it('perplexity desktop runtime detects via Perplexity.app and is not a file-copy target', () => {
    assert.equal(RUNTIMES['perplexity-desktop'].type, 'guided-mcp');
    assert.equal(typeof RUNTIMES['perplexity-desktop'].detect, 'function');
    assert.equal(typeof RUNTIMES['perplexity-desktop'].detect(), 'boolean');
  });
});

describe('generateSkillManifest', () => {
  const manifest = generateSkillManifest(path.join(ROOT, 'data', 'CONSTRAINTS.json'));

  it('returns a string', () => {
    assert.equal(typeof manifest, 'string');
  });

  it('contains Scriveno header', () => {
    assert.ok(manifest.includes('# Scriveno'), 'manifest should contain "# Scriveno" header');
  });

  it('contains markdown table header', () => {
    assert.ok(
      manifest.includes('| Command | Category | Description |'),
      'manifest should contain table header'
    );
  });

  it('includes /scr:new-work command', () => {
    assert.ok(manifest.includes('/scr:new-work'), 'manifest should include /scr:new-work');
  });

  it('includes /scr:draft command', () => {
    assert.ok(manifest.includes('/scr:draft'), 'manifest should include /scr:draft');
  });

  it('includes /scr:help command', () => {
    assert.ok(manifest.includes('/scr:help'), 'manifest should include /scr:help');
  });

  it('includes sacred subcommands like /scr:sacred:concordance', () => {
    assert.ok(
      manifest.includes('/scr:sacred:concordance'),
      'manifest should include /scr:sacred:concordance'
    );
  });

  it('uses command frontmatter descriptions as the generated manifest copy', () => {
    const entries = collectCommandEntries(path.join(ROOT, 'commands', 'scr'));

    for (const entry of entries) {
      const row = new RegExp(
        `\\| ${escapeRegex(entry.commandRef)} \\| [^|]+ \\| ${escapeRegex(entry.description)} \\|`
      );
      assert.match(
        manifest,
        row,
        `${entry.commandRef} manifest description should match command frontmatter`
      );
    }
  });

  it('does not publish phantom top-level sacred commands', () => {
    assert.doesNotMatch(
      manifest,
      /\| \/scr:concordance \|/,
      'manifest should not advertise /scr:concordance when only /scr:sacred:concordance is installed'
    );
  });

  it('has at least 80 command rows', () => {
    const commandRows = manifest.split('\n').filter(line => line.includes('| `/scr:') || (line.includes('| /scr:') && line.includes(' | ')));
    assert.ok(
      commandRows.length >= 80,
      `expected at least 80 command rows, got ${commandRows.length}`
    );
  });

  it('includes category names from CONSTRAINTS.json', () => {
    const categories = ['core', 'navigation', 'quality'];
    for (const cat of categories) {
      assert.ok(
        manifest.includes(cat),
        `manifest should include category "${cat}"`
      );
    }
  });

  it('includes model adaptation guidance for generic skill hosts', () => {
    assert.match(manifest, /## Runtime and Model Adaptation/);
    assert.match(manifest, /Kimi-compatible hosts/);
    assert.match(manifest, /host owns model selection/);
    assert.match(manifest, /\.scriveno\/docs\/model-adaptation\.md/);
    assert.match(manifest, /prompt-run fallback used/);
    assert.match(manifest, /\/scr:research/);
    assert.match(manifest, /\/scr:scan --deep/);
    assert.match(manifest, /draft\.rigor: strict/);
  });
});

describe('Codex skill helpers', () => {
  it('maps Scriveno commands to Codex skill names and invocations', () => {
    assert.equal(commandRefToCodexSkillName('/scr:help'), 'scr-help');
    assert.equal(commandRefToClaudeInvocation('/scr:help'), '/scr-help');
    assert.equal(commandRefToClaudeInvocation('/scr:sacred:concordance'), '/scr-sacred-concordance');
    assert.equal(commandRefToCodexSkillName('/scr:sacred:concordance'), 'scr-sacred-concordance');
    assert.equal(commandRefToCodexSkillName('/scr:sacred-verse-numbering'), 'scr-tradition-verse-numbering');
    assert.equal(commandRefToClaudeInvocation('/scr:sacred-verse-numbering'), '/scr-tradition-verse-numbering');
    assert.equal(commandRefToCodexInvocation('/scr:new-work'), '$scr-new-work');
  });

  it('collects command entries from the Scriveno command tree', () => {
    const entries = collectCommandEntries(path.join(ROOT, 'commands', 'scr'));
    assert.ok(entries.length >= 90, `expected at least 90 command entries, got ${entries.length}`);
    assert.ok(entries.some((entry) => entry.commandRef === '/scr:help'));
    assert.ok(entries.some((entry) => entry.commandRef === '/scr:sacred:concordance'));
  });

  it('generates a Codex skill wrapper that points at the installed command file', () => {
    const entry = {
      commandRef: '/scr:help',
      skillName: 'scr-help',
      description: 'Show Scriveno commands grouped by workflow stage',
      argumentHint: '[category or search term, optional]',
      relativePath: 'help.md',
    };
    const skill = generateCodexSkill(entry, '/tmp/.codex/commands/scr/help.md');
    assert.match(skill, /name: "scr-help"/);
    assert.match(skill, /\$scr-help/);
    assert.match(skill, /\/tmp\/\.codex\/commands\/scr\/help\.md/);
    assert.match(skill, /\/scr:sacred:concordance/);
    assert.match(skill, /## Model and Runtime Rules/);
    assert.match(skill, /Codex owns the underlying model/);
    assert.match(skill, /\.scriveno\/docs\/model-adaptation\.md/);
    assert.match(skill, /prompt-run fallback used/);
    assert.match(skill, /\/scr:research/);
    assert.match(skill, /\/scr:scan --deep/);
  });

  it('maps command entries to Claude flat command file names', () => {
    assert.equal(
      commandEntryToFlatCommandFileName({ commandRef: '/scr:help' }),
      'scr-help.md'
    );
    assert.equal(
      commandEntryToFlatCommandFileName({ commandRef: '/scr:sacred:concordance' }),
      'scr-sacred-concordance.md'
    );
    assert.equal(
      commandEntryToFlatCommandFileName({ commandRef: '/scr:sacred-verse-numbering' }),
      'scr-tradition-verse-numbering.md'
    );
  });

  it('keeps generated Codex skill names and Claude flat file names unique', () => {
    const entries = collectCommandEntries(path.join(ROOT, 'commands', 'scr'));
    const skillNames = entries.map((entry) => entry.skillName);
    const flatFileNames = entries.map((entry) => commandEntryToFlatCommandFileName(entry));

    assert.equal(new Set(skillNames).size, skillNames.length, 'Codex skill names must not collide');
    assert.equal(new Set(flatFileNames).size, flatFileNames.length, 'Claude flat command filenames must not collide');
  });

  it('rewrites Claude-installed command content to /scr-* references and stamps the file', () => {
    const content = `---
description: "Help"
---
Run \`/scr:help\`, then \`/scr:new-work\`, and finally \`/scr:sacred:concordance\`.
`;
    const installed = generateClaudeCommandContent(
      {
        commandRef: '/scr:help',
        relativePath: 'help.md',
      },
      content
    );

    assert.match(installed, /scriveno-installed-command runtime:claude-code/);
    assert.doesNotMatch(installed, /scriveno-cli-installed-command/);
    assert.match(installed, /`\/scr-help`/);
    assert.match(installed, /`\/scr-new-work`/);
    assert.match(installed, /`\/scr-sacred-concordance`/);
    assert.doesNotMatch(installed, /\/scr:help/);
  });

  it('rewrites Claude-installed Next commands examples inside fenced markdown blocks', () => {
    const content = [
      'Use this format:',
      '',
      '```markdown',
      'Next commands:',
      '- `/scr:...`: One short sentence explaining what this path will do.',
      '- `/scr:history`: Review save history.',
      '- `/scr:export`: Build deliverables.',
      '```',
      '',
      '```bash',
      'echo /scr:history',
      '```',
      '',
    ].join('\n');
    const installed = generateClaudeCommandContent(
      {
        commandRef: '/scr:history',
        relativePath: 'history.md',
      },
      content
    );

    assert.match(installed, /`\/scr-\.\.\.`/);
    assert.match(installed, /`\/scr-history`/);
    assert.match(installed, /`\/scr-export`/);
    assert.doesNotMatch(installed, /`\/scr:\.\.\.`/);
    assert.doesNotMatch(installed, /`\/scr:history`/);
    assert.match(installed, /echo \/scr:history/);
  });
});

describe('Codex agent metadata helpers', () => {
  it('collects Scriveno agent entries from the agent prompt tree', () => {
    const entries = collectAgentEntries(path.join(ROOT, 'agents'));
    assert.ok(entries.length >= 6, `expected at least 6 agent entries, got ${entries.length}`);
    assert.ok(entries.some((entry) => entry.name === 'drafter'));
    assert.ok(entries.some((entry) => entry.metadataFileName === 'drafter.toml'));
  });

  it('generates Codex TOML metadata beside an agent prompt', () => {
    const drafter = collectAgentEntries(path.join(ROOT, 'agents'))
      .find((entry) => entry.name === 'drafter');
    assert.ok(drafter, 'drafter agent should exist');

    const metadata = generateCodexAgentMetadata(drafter);
    assert.match(metadata, /name = "drafter"/);
    assert.match(metadata, /description = /);
    assert.match(metadata, /sandbox_mode = "workspace-write"/);
    assert.match(metadata, /developer_instructions = /);
    assert.doesNotMatch(metadata, /installer = /);
    assert.doesNotMatch(metadata, /source_file = /);
    assert.doesNotMatch(metadata, /tools:/);
  });
});

describe('parseArgs', () => {
  it('parses multi-runtime silent install flags', () => {
    const parsed = parseArgs(['--runtimes', 'codex,claude-code', '--project', '--developer', '--silent']);
    assert.deepEqual(parsed.runtimeKeys, ['codex', 'claude-code']);
    assert.equal(parsed.isGlobal, false);
    assert.equal(parsed.developerMode, true);
    assert.equal(parsed.silent, true);
  });

  it('supports repeated runtime flags and detected mode', () => {
    const parsed = parseArgs(['--runtime', 'codex', '--runtime=claude-code', '--detected']);
    assert.deepEqual(parsed.runtimeKeys, ['codex', 'claude-code']);
    assert.equal(parsed.installDetected, true);
  });

  it('rejects unknown runtimes', () => {
    assert.throws(() => parseArgs(['--runtime', 'unknown-runtime']), /Unknown runtime/);
  });

  it('parses status command options', () => {
    const parsed = parseArgs([
      'status',
      '--project',
      '/tmp/scriveno-work',
      '--trigger',
      '/scr:next',
      '--apply-safe',
      '--json',
    ]);

    assert.equal(parsed.command, 'status');
    assert.equal(parsed.statusProjectRoot, '/tmp/scriveno-work');
    assert.equal(parsed.statusTrigger, '/scr:next');
    assert.equal(parsed.statusJson, true);
    assert.equal(parsed.statusApplySafe, true);
  });

  it('parses proactive audit commands', () => {
    const sync = parseArgs(['sync', '--check', '--json', '--project', '/tmp/scriveno-work']);
    const smoke = parseArgs(['smoke', '--json']);
    const agents = parseArgs(['agents', '--json']);
    const routes = parseArgs(['routes', '--json']);

    assert.equal(sync.command, 'sync');
    assert.equal(sync.syncCheck, true);
    assert.equal(sync.auditJson, true);
    assert.equal(sync.statusProjectRoot, '/tmp/scriveno-work');
    assert.equal(smoke.command, 'smoke');
    assert.equal(smoke.auditJson, true);
    assert.equal(agents.command, 'agents');
    assert.equal(routes.command, 'routes');
  });

  it('parses a bare status project path', () => {
    const parsed = parseArgs(['status', '/tmp/scriveno-work']);

    assert.equal(parsed.command, 'status');
    assert.equal(parsed.statusProjectRoot, '/tmp/scriveno-work');
    assert.equal(parsed.statusTrigger, 'scriveno status');
    assert.equal(parsed.statusJson, false);
  });

  it('rejects install-only flags on status command', () => {
    assert.throws(() => parseArgs(['status', '--writer']), /Unknown status argument/);
    assert.throws(() => parseArgs(['status', '--runtime', 'unknown']), /single supported runtime/);
    assert.deepEqual(parseArgs(['status', '--runtime', 'codex']).runtimeKeys, ['codex']);
  });
});

describe('resolveInstallRequest', () => {
  it('keeps modifier-only interactive runs interactive', () => {
    const parsed = parseArgs(['--project', '--developer']);
    const resolved = resolveInstallRequest(parsed, ['codex'], { isTTY: true });
    assert.equal(resolved.action, 'interactive');
    assert.equal(resolved.isGlobal, false);
    assert.equal(resolved.developerMode, true);
    assert.equal(resolved.profile, undefined);
    assert.equal(resolved.profileExplicit, false);
  });

  it('rejects silent installs without an explicit runtime directive', () => {
    const parsed = parseArgs(['--project', '--developer', '--silent']);
    const resolved = resolveInstallRequest(parsed, ['claude-code'], { isTTY: true });
    assert.equal(resolved.action, 'usage_error');
    assert.match(resolved.message, /Silent installs require/);
  });

  it('resolves explicit runtime installs non-interactively', () => {
    const parsed = parseArgs(['--runtime', 'codex', '--project', '--developer', '--silent']);
    const resolved = resolveInstallRequest(parsed, ['claude-code'], { isTTY: true });
    assert.equal(resolved.action, 'install');
    assert.deepEqual(resolved.runtimeKeys, ['codex']);
    assert.equal(resolved.isGlobal, false);
    assert.equal(resolved.developerMode, true);
    assert.equal(resolved.silent, true);
    assert.equal(resolved.profileExplicit, false);
  });
});

describe('cleanCodexSkillDirs', () => {
  it('removes stale Scriveno-owned skills from the manifest while preserving unrelated directories', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'scriveno-codex-clean-'));
    const skillsDir = path.join(tmpDir, '.codex', 'skills');
    fs.mkdirSync(skillsDir, { recursive: true });

    fs.mkdirSync(path.join(skillsDir, 'scr-help'), { recursive: true });
    fs.writeFileSync(path.join(skillsDir, 'scr-help', 'SKILL.md'), '# old help');
    fs.mkdirSync(path.join(skillsDir, 'scr-old-command'), { recursive: true });
    fs.writeFileSync(path.join(skillsDir, 'scr-old-command', 'SKILL.md'), '# old stale');
    fs.mkdirSync(path.join(skillsDir, 'custom-skill'), { recursive: true });
    fs.writeFileSync(path.join(skillsDir, 'custom-skill', 'SKILL.md'), '# custom');
    fs.writeFileSync(path.join(skillsDir, '.scriveno-installed.json'), JSON.stringify({
      skills: ['scr-help', 'scr-old-command'],
    }, null, 2));

    const removed = cleanCodexSkillDirs(skillsDir, ['scr-help', 'scr-new-work']);
    assert.equal(removed, 2);
    assert.ok(!fs.existsSync(path.join(skillsDir, 'scr-help')));
    assert.ok(!fs.existsSync(path.join(skillsDir, 'scr-old-command')));
    assert.ok(fs.existsSync(path.join(skillsDir, 'custom-skill')));
  });

  it('removes stale Scriveno-owned skill directories detected by wrapper signature', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'scriveno-codex-sig-'));
    const skillsDir = path.join(tmpDir, '.codex', 'skills');
    const staleDir = path.join(skillsDir, 'scr-removed');
    fs.mkdirSync(staleDir, { recursive: true });
    fs.writeFileSync(path.join(staleDir, 'SKILL.md'), `---
name: "scr-removed"
---
<codex_skill_adapter>
</codex_skill_adapter>
<objective>
Execute Scriveno's \`/scr:removed\` command inside Codex by reading the installed Scriveno command file below as the source of truth.
</objective>
<context>
Installed command file: /tmp/.codex/commands/scr/removed.md
</context>`);

    const removed = cleanCodexSkillDirs(skillsDir, ['scr-help']);
    assert.equal(removed, 1);
    assert.ok(!fs.existsSync(staleDir));
  });
});

describe('cleanCodexAgentFiles', () => {
  it('removes stale Scriveno-owned Codex agent metadata while preserving unrelated files', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'scriveno-codex-agent-clean-'));
    const agentsDir = path.join(tmpDir, '.codex', 'agents');
    fs.mkdirSync(agentsDir, { recursive: true });

    fs.writeFileSync(
      path.join(agentsDir, 'drafter.toml'),
      'installer = "scriveno"\ndeveloper_instructions = "old"\n'
    );
    fs.writeFileSync(
      path.join(agentsDir, 'old-agent.toml'),
      'installer = "scriveno"\ndeveloper_instructions = "old"\n'
    );
    fs.writeFileSync(path.join(agentsDir, 'custom.toml'), 'name = "custom"\n');
    fs.writeFileSync(path.join(agentsDir, '.scriveno-agents-installed.json'), JSON.stringify({
      files: ['drafter.toml', 'old-agent.toml', 'old-agent.md'],
    }, null, 2));

    const removed = cleanCodexAgentFiles(agentsDir, ['drafter.md', 'drafter.toml']);
    assert.equal(removed, 2);
    assert.ok(!fs.existsSync(path.join(agentsDir, 'drafter.toml')));
    assert.ok(!fs.existsSync(path.join(agentsDir, 'old-agent.toml')));
    assert.ok(fs.existsSync(path.join(agentsDir, 'custom.toml')));
  });
});

describe('cleanFlatCommandFiles', () => {
  it('removes stale Scriveno-owned Claude command files and the legacy scr/ directory while preserving unrelated files', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'scriveno-claude-clean-'));
    const commandsDir = path.join(tmpDir, '.claude', 'commands');
    fs.mkdirSync(commandsDir, { recursive: true });

    fs.writeFileSync(
      path.join(commandsDir, 'scr-help.md'),
      '<!-- scriveno-installed-command runtime:claude-code command:/scr-help source:help.md -->\nhelp'
    );
    fs.writeFileSync(
      path.join(commandsDir, 'scr-old-command.md'),
      '<!-- scriveno-cli-installed-command runtime:claude-code command:/scr-old-command source:old-command.md -->\nold'
    );
    fs.writeFileSync(path.join(commandsDir, 'custom.md'), '# custom');
    fs.writeFileSync(path.join(commandsDir, '.scriveno-installed.json'), JSON.stringify({
      files: ['scr-help.md', 'scr-old-command.md'],
    }, null, 2));
    fs.mkdirSync(path.join(commandsDir, 'scr'), { recursive: true });
    fs.writeFileSync(path.join(commandsDir, 'scr', 'next.md'), '# legacy');

    const removed = cleanFlatCommandFiles(commandsDir, ['scr-help.md', 'scr-new-work.md'], ['scr']);
    assert.equal(removed, 3);
    assert.ok(!fs.existsSync(path.join(commandsDir, 'scr-help.md')));
    assert.ok(!fs.existsSync(path.join(commandsDir, 'scr-old-command.md')));
    assert.ok(!fs.existsSync(path.join(commandsDir, 'scr')));
    assert.ok(fs.existsSync(path.join(commandsDir, 'custom.md')));
  });
});

describe('Skill-file install simulation', () => {
  it('creates SKILL.md and command files in target directory', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'scriveno-skill-test-'));
    try {
      // Generate and write SKILL.md
      const manifest = generateSkillManifest(path.join(ROOT, 'data', 'CONSTRAINTS.json'));
      fs.mkdirSync(tmpDir, { recursive: true });
      fs.writeFileSync(path.join(tmpDir, 'SKILL.md'), manifest);

      // Copy command files
      copyDir(
        path.join(ROOT, 'commands', 'scr'),
        path.join(tmpDir, 'commands', 'scr')
      );

      // Verify SKILL.md exists and has content
      assert.ok(
        fs.existsSync(path.join(tmpDir, 'SKILL.md')),
        'SKILL.md should exist in target directory'
      );
      const content = fs.readFileSync(path.join(tmpDir, 'SKILL.md'), 'utf8');
      assert.ok(content.length > 0, 'SKILL.md should have content');
      assert.ok(content.includes('# Scriveno'), 'SKILL.md should contain Scriveno header');

      // Verify command files exist
      assert.ok(
        fs.existsSync(path.join(tmpDir, 'commands', 'scr', 'demo.md')),
        'demo.md should exist in commands/scr/'
      );
    } finally {
      fs.rmSync(tmpDir, { recursive: true });
    }
  });
});

describe('Install dry run shared assets', () => {
  it('counts shared docs alongside templates, data, and lib assets', () => {
    const plan = buildInstallDryRun({
      runtimeKeys: ['generic'],
      isGlobal: false,
      developerMode: false,
      installMode: 'non-interactive',
    });
    const report = formatInstallDryRunReport(plan);

    assert.ok(plan.sharedAssets.docs > 0, 'shared docs should be part of the install plan');
    assert.match(report, /Shared assets: \d+ templates, \d+ data files, \d+ lib files, \d+ docs/);
  });
});

describe('Perplexity Desktop guided setup', () => {
  it('builds a filesystem MCP command with quoted allowed directories', () => {
    const command = buildFilesystemMcpCommand(['/tmp/project', '/tmp/project/.scriveno']);
    assert.match(command, /^npx -y @modelcontextprotocol\/server-filesystem /);
    assert.match(command, /'\/tmp\/project'/);
    assert.match(command, /'\/tmp\/project\/\.scriveno'/);
  });

  it('generates a setup guide that preserves the limited support boundary', () => {
    const guide = generatePerplexitySetupGuide({
      isGlobal: false,
      guideDir: '/tmp/project/.scriveno/perplexity',
      dataDir: '/tmp/project/.scriveno',
      currentProjectDir: '/tmp/project',
    });

    assert.match(guide, /Perplexity Desktop on macOS/);
    assert.match(guide, /local MCP connector/i);
    assert.match(guide, /slash-command parity/i);
    assert.match(guide, /STYLE-GUIDE\.md/);
  });
});

describe('shared surface profiles', () => {
  it('selects canonical command identities for all six profiles and inherited categories', () => {
    const registry = require('../lib/installer-runtime-registry.js');
    const installer = require('../bin/install.js');
    const constraints = require('../data/CONSTRAINTS.json');
    const core = new Set([
      'new-work', 'profile-writer', 'voice-test', 'discuss', 'plan', 'draft',
      'editor-review', 'submit', 'progress', 'save', 'next', 'health', 'help',
      'surface', 'proof-unit', 'catch-up', 'director', 'council', 'first-run', 'demo', 'import', 'settings', 'do',
      'resume-work', 'pause-work', 'voice-check', 'scan', 'pacing-analysis',
      'continuity-check', 'outline', 'new-character',
      'line-edit', 'cycle', 'autopilot', 'front-matter', 'back-matter',
    ]);
    const categories = {
      writing: ['structure', 'structure_management', 'character_world', 'quality', 'review', 'session', 'navigation'],
      publishing: ['publishing'],
      translation: ['translation'],
      specialist: ['sacred_exclusive', 'illustration', 'collaboration', 'utility'],
    };
    assert.equal(registry.resolveProfileCommandKeys, installer.resolveProfileCommandKeys);
    for (const profile of ['core', ...Object.keys(categories), 'full']) {
      const expected = profile === 'full' ? new Set(Object.keys(constraints.commands)) : new Set(core);
      for (const [key, command] of Object.entries(constraints.commands)) {
        if (categories[profile]?.includes(command.category)) expected.add(key);
      }
      assert.deepEqual(registry.resolveProfileCommandKeys(profile), expected, profile);
      const installed = installer.collectInstallCommandEntries(profile);
      assert.deepEqual(new Set(installed.map(({ commandRef }) => commandRef.slice('/scr:'.length))), expected, profile);
    }
  });
});

describe('runtime scope and backup retention', () => {
  function invoke(home, cwd, ...args) {
    const child = spawnSync(process.execPath, [path.join(ROOT, 'bin/install.js'), ...args], {
      cwd, env: { ...process.env, HOME: home, USERPROFILE: home }, timeout: 60000, encoding: 'utf8',
    });
    assert.equal(child.error, undefined);
    return child;
  }

  function verify(child) {
    assert.equal(child.status, 0, child.stderr);
    return child;
  }

  it('uses owned global runtime and data symlink bases for install, smoke, and repair', { skip: process.platform === 'win32' }, () => {
    const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scriveno-scope-links-'));
    try {
      const home = path.join(temp, 'home');
      const project = path.join(temp, 'project');
      const codex = path.join(temp, 'dotfiles', 'codex');
      const data = path.join(temp, 'dotfiles', 'scriveno');
      for (const dir of [home, project, codex, data]) fs.mkdirSync(dir, { recursive: true });
      fs.symlinkSync(codex, path.join(home, '.codex'), 'dir');
      fs.symlinkSync(data, path.join(home, '.scriveno'), 'dir');
      const target = ['--runtime', 'codex', '--global'];
      verify(invoke(home, project, ...target, '--writer', '--silent', '--profile', 'core'));
      const smoke = JSON.parse(verify(invoke(home, project, 'smoke', ...target, '--json')).stdout);
      assert.ok(smoke.ok);
      assert.deepEqual(smoke.recordedRuntimes, ['codex']);
      const command = path.join(codex, 'commands/scr/draft.md');
      const original = fs.readFileSync(command, 'utf8');
      fs.writeFileSync(command, original + '\nCustom edit\n');
      const preview = JSON.parse(verify(invoke(home, project, 'sync', '--repair', ...target, '--json')).stdout);
      assert.equal(preview.writes, false);
      assert.equal(fs.readFileSync(command, 'utf8'), original + '\nCustom edit\n');
      const applied = JSON.parse(verify(invoke(home, project, 'sync', '--repair', '--apply', ...target, '--json')).stdout);
      assert.ok(applied.smoke.ok);
      const commandBackup = applied.changes.find(({ file }) => path.basename(file) === 'draft.md')?.backup;
      assert.equal(fs.readFileSync(commandBackup, 'utf8'), original + '\nCustom edit\n');
      assert.equal(fs.readFileSync(command, 'utf8'), original);
      assert.ok(fs.lstatSync(path.join(home, '.scriveno')).isSymbolicLink());
      verify(invoke(home, project, ...target, '--writer', '--silent', '--profile', 'translation'));
      const upgraded = JSON.parse(verify(invoke(home, project, 'smoke', ...target, '--json')).stdout);
      assert.equal(upgraded.runtimes[0].profile, 'translation');

      const external = path.join(temp, 'outside.txt');
      fs.writeFileSync(external, 'leave intact');
      fs.unlinkSync(command);
      fs.symlinkSync(external, command, 'file');
      const blocked = invoke(home, project, 'sync', '--repair', '--apply', ...target, '--json');
      assert.equal(blocked.status, 1);
      assert.equal(JSON.parse(blocked.stdout).writes, false);
      assert.equal(fs.readFileSync(external, 'utf8'), 'leave intact');
      assert.equal(fs.readlinkSync(command), external);

      fs.symlinkSync(codex, path.join(project, '.codex'), 'dir');
      const projectInstall = invoke(home, project, '--runtime', 'codex', '--project', '--writer', '--silent', '--profile', 'core');
      assert.equal(projectInstall.status, 1);
      assert.match(projectInstall.stderr, /misplaced/);
      assert.equal(fs.readlinkSync(command), external);

      const { scopedDirectory } = require('../lib/installer-runtime-registry.js');
      const skills = path.join(codex, 'skills');
      fs.renameSync(skills, path.join(codex, 'original-skills'));
      fs.symlinkSync(path.join(codex, 'original-skills'), skills, 'dir');
      assert.equal(scopedDirectory(home, path.join(home, '.codex', 'skills'), 'global').state, 'misplaced');
      fs.unlinkSync(path.join(home, '.scriveno'));
      fs.symlinkSync(path.join(temp, 'missing'), path.join(home, '.scriveno'), 'dir');
      assert.equal(scopedDirectory(home, path.join(home, '.scriveno'), 'global').state, 'misplaced');
    } finally {
      fs.rmSync(temp, { recursive: true, force: true });
    }
  });

  for (const linkParent of [true, false]) {
    const base = linkParent ? '.config' : '.config/opencode';
    it(`installs and audits OpenCode through a single owned global ${base} link`, { skip: process.platform === 'win32' }, () => {
      const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scriveno-opencode-link-'));
      try {
        const home = path.join(temp, 'home');
        const backing = path.join(temp, 'dotfiles');
        const opencode = linkParent ? path.join(backing, 'opencode') : backing;
        const alias = path.join(home, base);
        fs.mkdirSync(path.dirname(alias), { recursive: true });
        fs.mkdirSync(opencode, { recursive: true });
        fs.symlinkSync(backing, alias, 'dir');
        const target = ['--runtime', 'opencode', '--global'];
        verify(invoke(home, temp, ...target, '--writer', '--silent', '--profile', 'core'));
        const smoke = JSON.parse(verify(invoke(home, temp, 'smoke', ...target, '--json')).stdout);
        assert.ok(smoke.ok);
        const draft = path.join(opencode, 'commands/scr/draft.md');
        const content = fs.readFileSync(draft, 'utf8');
        assert.match(content, /^# Draft/m);

        const { scopedDirectory } = require('../lib/installer-runtime-registry.js');
        const logicalBase = path.join(home, '.config', 'opencode');
        assert.equal(scopedDirectory(home, logicalBase, 'project').state, 'misplaced');

        const nestedLink = linkParent ? opencode : path.join(opencode, 'commands');
        const nestedTarget = `${nestedLink}-original`;
        fs.renameSync(nestedLink, nestedTarget);
        fs.symlinkSync(nestedTarget, nestedLink, 'dir');
        const blocked = invoke(home, temp, 'sync', '--repair', '--apply', ...target, '--json');
        assert.equal(blocked.status, 1);
        assert.equal(JSON.parse(blocked.stdout).writes, false);
        const physicalDraft = linkParent
          ? path.join(nestedTarget, 'commands/scr/draft.md')
          : path.join(nestedTarget, 'scr/draft.md');
        assert.equal(fs.readFileSync(physicalDraft, 'utf8'), content);

        const aliasTarget = path.join(temp, 'second-alias');
        fs.renameSync(backing, aliasTarget);
        fs.symlinkSync(aliasTarget, backing, 'dir');
        assert.equal(scopedDirectory(home, logicalBase, 'global').state, 'misplaced');
      } finally {
        fs.rmSync(temp, { recursive: true, force: true });
      }
    });
  }

  it('retains modified owned copies and discards redundant runtime backups after a successful profile change', () => {
    const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scriveno-backup-retention-'));
    try {
      const target = ['--runtime', 'codex', '--project', '--writer', '--silent'];
      verify(invoke(temp, temp, ...target, '--profile', 'specialist'));
      const commandDir = path.join(temp, '.codex/commands/scr');
      const clean = path.join(commandDir, 'sacred', 'concordance.md');
      const edited = path.join(commandDir, 'sync.md');
      assert.ok(fs.existsSync(clean));
      const custom = fs.readFileSync(edited, 'utf8') + '\nPreserve my edit\n';
      fs.writeFileSync(edited, custom);
      verify(invoke(temp, temp, ...target, '--profile', 'core'));
      assert.equal(fs.existsSync(clean), false);
      assert.ok(!fs.readdirSync(path.dirname(clean)).some((name) => name.startsWith('concordance.md.backup.')));
      const backups = fs.readdirSync(commandDir).filter((name) => name.startsWith('sync.md.backup.'));
      assert.equal(backups.length, 1);
      assert.equal(fs.readFileSync(path.join(commandDir, backups[0]), 'utf8'), custom);
      verify(invoke(temp, temp, 'smoke', '--runtime', 'codex', '--project', '--json'));
    } finally {
      fs.rmSync(temp, { recursive: true, force: true });
    }
  });
});
