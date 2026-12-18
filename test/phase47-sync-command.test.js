const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

describe('Phase 47: runtime sync command', () => {
  it('ships /scr:sync as a utility command', () => {
    const command = read('commands/scr/sync.md');
    const constraints = JSON.parse(read('data/CONSTRAINTS.json'));

    assert.match(command, /^# Sync/m);
    assert.equal(constraints.commands.sync.category, 'utility');
    assert.deepEqual(constraints.commands.sync.available, ['all']);
    assert.match(constraints.commands.sync.description, /Synchronize installed Scriveno runtime commands/);
  });

  it('keeps sync distinct from update or package upgrade behavior', () => {
    const command = read('commands/scr/sync.md');

    assert.match(command, /using the existing local package or source checkout/);
    assert.match(command, /Fetch a newer release only when the writer asks to upgrade/);
    assert.match(command, /npx @hxp-tools\/scriveno@latest --detected --global --writer --silent/);
    assert.doesNotMatch(command, /\/scr:update/);
    assert.match(command, /Keep manuscript files and shared settings intact/);
  });

  it('uses the existing installer as the sync engine', () => {
    const command = read('commands/scr/sync.md');
    const installer = read('bin/install.js');

    assert.match(command, /node bin\/install\.js/);
    assert.match(command, /For an older `--detected` request, show discovered runtimes/);
    assert.match(installer, /--runtime <key>/);
    assert.match(installer, /--detected/);
    assert.match(installer, /--silent/);
  });

  it('verifies Codex command mirrors and generated skills', () => {
    const command = read('commands/scr/sync.md');

    assert.match(command, /generated Codex `SKILL\.md` wrapper against its command mirror/);
    assert.match(command, /wrapper's own directory as the resolution base/);
    assert.match(command, /Codex agent metadata/);
  });

  it('verifies non-Codex runtime command, skill, guide, and agent surfaces', () => {
    const command = read('commands/scr/sync.md');

    assert.match(command, /Claude Code flat commands/);
    assert.match(command, /standard command-directory runtimes/);
    assert.match(command, /bundled skills/);
    assert.match(command, /guided setup assets/);
    assert.match(command, /agent prompts are present/);
    assert.match(command, /Perplexity Desktop/);
    assert.match(command, /Generic skills fallback/);
  });

  it('documents dry-run and apply modes with runtime targeting', () => {
    const command = read('commands/scr/sync.md');

    assert.match(command, /scriveno sync --check --runtime codex --project/);
    assert.match(command, /scriveno sync --repair --runtime codex --project/);
    assert.match(command, /scriveno sync --repair --apply --runtime codex --project/);
    assert.match(command, /read-only project and runtime report/);
    assert.match(command, /preview writes for exactly one runtime and one explicit scope/);
    assert.match(command, /Keep another runtime or scope out of the repair/);
    assert.match(command, /report the blocked path/);
    assert.match(command, /Apply only when the writer supplies `--apply`/);
  });

  it('requires a visible sync status trail instead of implying a background agent', () => {
    const command = read('commands/scr/sync.md');

    assert.match(command, /Sync status:/);
    assert.match(command, /backups, blocked paths, and verification result/);
    assert.match(command, /Agent: none/);
    assert.match(command, /runtime sync is installer-driven/);
    assert.match(command, /Updated: none/);
  });
});
