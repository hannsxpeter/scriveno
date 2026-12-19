const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { generateSkillManifest, listSurfaceProfiles } = require('../bin/install');
const pkg = require('../package.json');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const guides = fs.readdirSync(path.join(root, 'docs')).filter(file => file.endsWith('.md'));
const intro = read('README.md');

test('the published description, installer and generic skills introduce the same writing studio', () => {
  const help = execFileSync(process.execPath, ['bin/install.js', '--help'], { cwd: root, encoding: 'utf8' });
  assert.match(pkg.description, /writing studio/i);
  assert.ok(help.includes(pkg.description));
  assert.ok(generateSkillManifest().includes(pkg.description));
  for (const file of ['README.md', 'AGENTS.md', 'bin/install.js', 'assets/hero.svg', 'package.json', ...guides.map(g => 'docs/' + g)]) {
    assert.doesNotMatch(read(file), /spec[ -]driven/i, file);
  }
});

test('the README distinguishes core from the full catalog and walks through a real draft', () => {
  const profiles = listSurfaceProfiles();
  const core = profiles.find(p => p.profile === 'core');
  const full = profiles.find(p => p.profile === 'full');
  assert.match(intro, new RegExp(core.commandCount + ' core commands'));
  assert.match(intro, new RegExp(full.commandCount + ' writing commands'));
  const walkthrough = intro.split('## Start writing')[1]?.split('## More ways to work')[0];
  assert.ok(walkthrough);
  const examples = [...walkthrough.matchAll(/(?:\/scr[:-]|\$scr-|\/scr\/)([a-z][a-z-]*)/g)].map(m => m[1]);
  for (const name of examples) assert.ok(core.commands.includes(name), name + ' needs a different profile');
  for (const name of ['demo', 'new-work', 'import', 'profile-writer', 'voice-test', 'plan', 'draft', 'editor-review', 'save', 'catch-up']) {
    assert.ok(examples.includes(name), 'Missing step ' + name);
  }
  for (const name of ['track', 'translate', 'export', 'publish']) {
    assert.ok(intro.includes('/scr:' + name) && full.commands.includes(name), name);
  }
});

test('the guide index covers every guide and local Markdown links resolve', () => {
  const index = read('docs/README.md');
  for (const name of guides) {
    if (name !== 'README.md') assert.ok(index.includes('](' + name + ')'), name + ' missing from docs/README.md');
  }
  for (const file of ['README.md', ...guides.map(name => 'docs/' + name)]) {
    for (const [, url] of read(file).matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^[a-z]+:/i.test(url)) continue;
      const [relative, fragment] = decodeURIComponent(url).split('#');
      const target = relative ? path.join(path.dirname(file), relative) : file;
      assert.ok(fs.existsSync(path.join(root, target)), file + ' links to missing ' + url);
      if (fragment && target.endsWith('.md')) {
        const headings = [...read(target).matchAll(/^#{1,6} +(.+)$/gm)].map(([, heading]) =>
          heading.trim().toLowerCase().replace(/[^\p{L}\p{N}_ -]/gu, '').replace(/ /g, '-'));
        assert.ok(headings.includes(fragment), file + ' links to missing heading ' + url);
      }
    }
  }
});

test('JSON examples in the guides parse and documented project defaults match the template', () => {
  const invalid = [];
  for (const name of guides) {
    const guide = read('docs/' + name);
    for (const [, sample] of guide.matchAll(/^ *```json\n([\s\S]*?)^ *```/gm)) {
      try {
        JSON.parse(sample);
      } catch (error) {
        invalid.push(name + ' ' + sample.trim().split('\n')[0] + ' ' + error.message);
      }
    }
  }
  assert.deepEqual(invalid, []);

  const template = require('../templates/config.json');
  const section = read('docs/configuration.md').split('## Project config\n')[1];
  const example = JSON.parse(section.split('```json\n')[1].split('```')[0]);
  for (const key of ['voice', 'draft', 'authenticity', 'autosave', 'catch_up', 'director', 'council']) {
    assert.ok(Object.hasOwn(template, key), key);
    assert.deepEqual(example[key], template[key], key);
  }
});

test('documented publishing examples and preset help match the dispatch table', () => {
  const publish = read('commands/scr/publish.md');
  const automatic = read('commands/scr/autopilot-publish.md');
  const table = publish.split('### STEP 4: PRESET PIPELINES')[1].split('### STEP 5:')[0];
  const names = [...table.matchAll(/^\*\*([a-z-]+)\*\*/gm)].map(m => m[1]);
  const prerequisites = automatic.split('**Prerequisites by preset:**')[1].split('For each prerequisite')[0];
  const supported = [...prerequisites.matchAll(/^\| ([a-z-]+) \|/gm)].map(m => m[1]);
  const usage = automatic.split('Valid presets:')[1].split('\n')[0];
  const listed = [...usage.matchAll(/`([a-z-]+)`/g)].map(m => m[1]);
  assert.deepEqual(listed.sort(), supported.sort());
  assert.ok(supported.includes('submission-package'));
  assert.match(automatic, /Never approve an incomplete package/);
  assert.match(table, /Ask before continuing with missing material/);
  assert.deepEqual(names.sort(), supported.sort());
  assert.match(table, /\*\*submission-package\*\*[\s\S]*?\/scr:export --format submission-package/);
  for (const file of ['README.md', 'commands/scr/sacred/source-tracking.md', 'commands/scr/do.md', ...guides.map(name => 'docs/' + name)]) {
    for (const [, preset] of read(file).matchAll(/\/scr:(?:autopilot-)?publish --preset ([a-z-]+)/g)) {
      assert.ok(names.includes(preset), file + ' references missing preset ' + preset);
    }
  }
});

test('help labels agree with the work types and available command definitions', () => {
  const catalog = require('../data/CONSTRAINTS.json');
  const guide = read('docs/work-types.md');
  const [detail, summary] = read('docs/command-reference.md').split('## Work Type Adaptations Quick Reference');
  assert.doesNotMatch(detail, /^\*\*Available for:\*\*.*\b(?:renamed(?: to)?|appears as)\s+`/im);
  const groups = ['academic', 'technical', 'sacred'];
  const expected = [];
  for (const [name, command] of Object.entries(catalog.commands)) {
    const labels = groups.map(group => {
      const label = command.adapted?.[group]?.rename;
      const legacy = catalog.command_adaptations[group][name];
      if (legacy) assert.equal(legacy.adapted_name, label || name, group + ' ' + name);
      return command.available.some(g => g === 'all' || g === group) ? label || '' : '';
    });
    if (labels.some(Boolean)) expected.push([name, ...labels]);
  }

  // Compare complete rows so an extra alias or an entry in a blank column fails.
  const rows = summary.split('\n').filter(line => line.startsWith('|')).slice(2);
  const table = rows.map(line => line.split('|').slice(1, -1)
    .map(cell => cell.trim().replaceAll('`', '').replace(/^\/scr:/, '')));
  assert.deepEqual(table.sort(), expected.sort());

  for (const [index, heading] of ['Academic', 'Technical Writing', 'Sacred'].entries()) {
    const labels = expected.filter(row => row[index + 1]).map(row => [row[0], row[index + 1]]);
    const section = guide.split('### ' + heading + ' Adaptations')[1].split('\n##')[0];
    const examples = [...section.matchAll(/^\| ([a-z-]+) \| ([a-z-]+) \|/gm)].map(m => [m[1], m[2]]);
    assert.deepEqual(examples.sort(), labels, heading);

    const entries = [];
    for (const command of detail.split(/^### `\/scr:/m).slice(1)) {
      for (const [, group, label] of command.matchAll(/^- (Academic|Technical|Sacred) label: `([^`]+)`/gm)) {
        if (group.toLowerCase() === groups[index]) entries.push([command.split('`')[0], label]);
      }
    }
    assert.deepEqual(entries.sort(), labels, heading + ' command details');
  }
});

test('the conversation guide keeps the modes section used by the installed router', () => {
  assert.match(read('commands/scr/do.md'), /Presentation modes section.*docs\/conversation\.md/);
  assert.match(read('docs/conversation.md'), /^## Presentation modes$/m);
});

test('French examples use the configured language code from setup through review', () => {
  const steps = ['translate --add-language fr', 'translation-glossary fr', 'translate fr', 'back-translate fr'];
  const positions = steps.map(step => intro.indexOf('`/scr:' + step + '`'));
  assert.ok(positions.every((position, i) => position > (i ? positions[i - 1] : -1)));
  assert.match(read('commands/scr/do.md'), /Translate this to French.*\/scr:translate fr`/);
  assert.match(read('docs/command-reference.md'), /\/scr:back-translate fr --report/);
});

test('the contributor test commands use existing scripts and files', () => {
  const guide = read('docs/contributing.md');
  assert.match(guide, /^node --test test\/package\.test\.js test\/constraints\.test\.js\s/m);
  for (const [, command] of guide.matchAll(/^npm (?:run )?([^\s]+)/gm)) {
    assert.ok(Object.hasOwn(pkg.scripts, command) || ['pack', 'install', 'ci'].includes(command), command);
  }
});

test('submission checks source freshness before skipping an existing export', () => {
  const preset = read('commands/scr/publish.md').split(/^\*\*submission-package\*\*/m)[1].split(/^\*\*[a-z-]+\*\*/m)[0];
  assert.match(preset, /before (?:the )?general skip rule/i);
  for (const input of ['drafts/body/', 'front-matter/', 'back-matter/', 'SYNOPSIS-', 'QUERY-LETTER.md', 'about-author.md']) {
    assert.ok(preset.includes(input), input);
  }
  assert.match(preset, /unknown.*stop/i);
});
