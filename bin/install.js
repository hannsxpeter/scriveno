#!/usr/bin/env node

// Implements: P-MUST-01, P-MUST-02, P-MUST-03, P-MUST-04, P-MUST-07, P-MUST-08, P-MUST-09, P-MUST-10, P-MUST-11, P-MUST-12, P-MUST-13, P-MUST-14, P-MUST-15, P-MUST-18

const fs = require('fs');
const path = require('path');
const os = require('os');
const readline = require('readline');
const crypto = require('crypto');
const architecturalProfiles = require('../lib/architectural-profiles.js');
const autoInvokeEngine = require('../lib/auto-invoke-engine.js');
const commandContracts = require('../lib/command-contracts.js');
const provenanceAudit = require('../lib/provenance-audit.js');
const provenanceClean = require('../lib/provenance-clean.js');
const {
  RUNTIMES,
  SURFACE_PROFILES,
  DEFAULT_SURFACE_PROFILE,
  DEFAULT_FRESH_INSTALL_PROFILE,
  normalizeSurfaceProfile,
  resolveProfileCommandKeys,
  commandRefToCodexSkillName,
  commandRefToOpenCodeInvocation,
  runtimeSurfacePaths,
  runtimeFileEntries,
  scopedFile,
  scopedDirectory,
  RUNTIME_MANIFEST,
  PROFILE_MARKER,
  AGENT_NAMES,
} = require('../lib/installer-runtime-registry.js');

const PKG_ROOT = path.join(__dirname, '..');
const PKG = require('../package.json');
const VERSION = PKG.version;
const DOCS_URL = PKG.homepage || PKG.repository?.url || 'https://github.com/hannsxpeter/scriveno';
const MIN_NODE_MAJOR = 20;
const T3_SELECTOR = 't3code';
const T3_PROVIDERS = ['codex', 'claude-code', 'opencode'];

const COLORS = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  cyan: '\x1b[36m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  red: '\x1b[31m',
  gray: '\x1b[90m',
};

function c(color, text) { return `${COLORS[color]}${text}${COLORS.reset}`; }
function shellQuote(value) {
  return `'${String(value).replace(/'/g, `'\"'\"'`)}'`;
}

// Escape a string for safe embedding inside a YAML double-quoted scalar.
// Handles both `\` and `"` -- bare backslashes are invalid in YAML double-quoted
// scalars, so they must be escaped before the `"`-escaping pass.
function yamlDoubleQuoted(s) {
  return String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function buildFilesystemMcpCommand(allowedDirs) {
  return `npx -y @modelcontextprotocol/server-filesystem ${allowedDirs.map(shellQuote).join(' ')}`;
}

function generatePerplexitySetupGuide({ isGlobal, guideDir, dataDir, currentProjectDir }) {
  const connectorCommand = isGlobal
    ? buildFilesystemMcpCommand(['/absolute/path/to/project', dataDir])
    : buildFilesystemMcpCommand([currentProjectDir, dataDir]);
  const currentProjectCommand = buildFilesystemMcpCommand([currentProjectDir, dataDir]);

  return `# Scriveno for Perplexity Desktop

This setup target prepares Scriveno for **Perplexity Desktop on macOS** using Perplexity's documented **local MCP connector** flow.

## What this target supports

- Guided setup assets for Perplexity Desktop
- Local filesystem access to a Scriveno project and Scriveno's shared data
- Honest runtime framing: this is **not** slash-command parity with Claude Code, Codex, Cursor, or Gemini CLI

## Prerequisites

1. Install **Perplexity Desktop** from the Mac App Store
2. In Perplexity Desktop, open **Settings -> Connectors**
3. Install the **PerplexityXPC** helper when prompted
4. Ensure Node.js >=20.0.0 is available so \`npx\` can run the filesystem MCP server

## Add the connector

In Perplexity Desktop:

1. Open **Settings -> Connectors**
2. Click **Add Connector**
3. In the **Simple** tab, choose any server name such as \`Scriveno Project Files\`
4. Paste this command:

\`\`\`bash
${connectorCommand}
\`\`\`

5. Save and wait for the connector to show **Running**
6. Toggle the connector on from **Sources** when you want Perplexity to access your Scriveno files

## Current project command

This installer was run from:

\`\`\`
${currentProjectDir}
\`\`\`

If you want a command that is ready for this specific project right now, use:

\`\`\`bash
${currentProjectCommand}
\`\`\`

## Notes

- ${isGlobal ? 'Global install stores shared setup assets under your home directory, but the MCP connector itself still needs a project path.' : 'Project install points the connector at this project and its local .scriveno directory.'}
- Keep the allowed directories narrow. Prefer the project root and the matching Scriveno data directory only.
- Voice-critical drafting still depends on explicit \`STYLE-GUIDE.md\` loading per unit. Perplexity memory or spaces are not a substitute for Scriveno's Voice DNA pipeline.

## Installed assets

- Guide directory: \`${guideDir}\`
- Scriveno data directory: \`${dataDir}\`
`;
}

const BANNER = `
${c('bold', 'Scriveno')} ${c('gray', 'v' + VERSION)}
${c('dim', PKG.description)}
`;

const RUNTIME_SUPPORT_NOTE = c(
  'dim',
  'Installer requires Node.js >=20.0.0. Use a current LTS for new installs.'
);

function loadConstraintsForInstall(constraintsPath = path.join(PKG_ROOT, 'data', 'CONSTRAINTS.json')) {
  return JSON.parse(fs.readFileSync(constraintsPath, 'utf8'));
}

function commandEntryInProfile(entry, commandKeys) {
  return commandKeys.has(commandRefToConstraintKey(entry.commandRef));
}

function collectCommandEntriesForProfile(commandsRoot, profile = DEFAULT_SURFACE_PROFILE, constraintsPath = path.join(PKG_ROOT, 'data', 'CONSTRAINTS.json')) {
  const entries = collectCommandEntries(commandsRoot);
  const commandKeys = resolveProfileCommandKeys(profile, loadConstraintsForInstall(constraintsPath));
  return entries.filter((entry) => commandEntryInProfile(entry, commandKeys));
}

function collectInstallCommandEntries(profile = DEFAULT_SURFACE_PROFILE) {
  return collectCommandEntriesForProfile(
    path.join(PKG_ROOT, 'commands', 'scr'),
    profile,
    path.join(PKG_ROOT, 'data', 'CONSTRAINTS.json')
  );
}

function writeProfileCommandFiles(commandsRoot, commandsDir, commandEntries, transform = null) {
  let count = 0;
  for (const entry of commandEntries) {
    const sourcePath = path.join(commandsRoot, entry.relativePath);
    const sourceContent = fs.readFileSync(sourcePath, 'utf8');
    const targetPath = path.join(commandsDir, entry.relativePath);
    const sourceWithContract = commandContracts.prepareRuntimeCommand(sourceContent, entry.commandRef);
    const installedContent = transform ? transform(entry, sourceWithContract) : sourceWithContract;
    atomicWriteFileSync(targetPath, installedContent);
    count++;
  }
  return count;
}

function writeSurfaceProfileMarker(targetDir, profile) {
  if (!targetDir) return;
  fs.mkdirSync(targetDir, { recursive: true });
  atomicWriteFileSync(path.join(targetDir, '.scriveno-profile'), `${normalizeSurfaceProfile(profile)}\n`);
}

function surfaceProfileSummary(profile = DEFAULT_SURFACE_PROFILE, constraintsPath = path.join(PKG_ROOT, 'data', 'CONSTRAINTS.json')) {
  const resolvedProfile = normalizeSurfaceProfile(profile);
  const constraints = loadConstraintsForInstall(constraintsPath);
  const commandKeys = resolveProfileCommandKeys(resolvedProfile, constraints);
  return {
    profile: resolvedProfile,
    label: SURFACE_PROFILES[resolvedProfile].label,
    description: SURFACE_PROFILES[resolvedProfile].description,
    commandCount: commandKeys.size,
    commands: [...commandKeys].sort(),
  };
}

function listSurfaceProfiles(constraintsPath = path.join(PKG_ROOT, 'data', 'CONSTRAINTS.json')) {
  return Object.keys(SURFACE_PROFILES).map((profile) => surfaceProfileSummary(profile, constraintsPath));
}

function generateSkillManifest(constraintsPath, profile = DEFAULT_SURFACE_PROFILE) {
  const commandsRoot = path.join(PKG_ROOT, 'commands', 'scr');
  const profileKeys = resolveProfileCommandKeys(profile, loadConstraintsForInstall(constraintsPath));
  const entries = collectCanonicalCommandInventory(commandsRoot, constraintsPath)
    .filter((entry) => commandEntryInProfile(entry, profileKeys))
    .map((entry) => ({
    name: entry.commandRef,
    category: entry.category,
    description: entry.description,
  }));

  // Sort by category, then alphabetically by name within category
  entries.sort((a, b) => {
    if (a.category < b.category) return -1;
    if (a.category > b.category) return 1;
    return a.name.localeCompare(b.name);
  });

  // Build markdown table
  const tableRows = entries.map(e => `| ${e.name} | ${e.category} | ${e.description} |`);

  return `# Scriveno

Version: ${VERSION}
Profile: ${normalizeSurfaceProfile(profile)}

${PKG.description}

## Runtime and Model Adaptation

- This \`SKILL.md\` is the generic host surface for Manus, Kimi-compatible hosts, and any runtime without a dedicated adapter.
- Scriveno does not choose the underlying model. The host owns model selection and native worker support.
- Use the installed files as source of truth: \`commands/scr/\`, \`agents/\`, shared \`.scriveno/templates/RESEARCH.md\`, shared \`.scriveno/docs/model-adaptation.md\`, and shared \`.scriveno/docs/subagent-spawning-protocol.md\`.
- Apply the installed command's worker isolation preflight before dispatch. A native-only request without a qualified path launches nothing. Report it unverified and stop. Otherwise, if native isolation is unverified, use the named prompt from \`agents/\` in a separate session with enforced isolation as the verified fallback and report \`prompt-run fallback used\` only if it ran.
- Latest shared adaptations include neutral \`RESEARCH.md\` notes, \`/scr:research\` researcher fan-out, \`/scr:scan --deep\` read-only auditors, planning preflight workers, editor diagnostic workers, and autopilot lookahead workers.
- For smaller or weaker models, keep \`STYLE-GUIDE.md\` sovereign and prefer \`draft.rigor: strict\` plus \`draft.context_profile: minimal\` when drafting.

## Available Commands

| Command | Category | Description |
|---------|----------|-------------|
${tableRows.join('\n')}

## Usage

Each command above has a detailed instruction file in the \`commands/scr/\` subdirectory.
To use a command, read the corresponding \`.md\` file and follow its instructions.

## Quick Start

1. Run \`/scr:help\` to see commands grouped by stage
2. Run \`/scr:new-work\` to start a new project
3. Run \`/scr:demo\` to explore a sample project
`;
}

function stripWrappingQuotes(value) {
  if (!value) return '';
  const trimmed = value.trim();
  if ((trimmed.startsWith('"') && trimmed.endsWith('"')) || (trimmed.startsWith('\'') && trimmed.endsWith('\''))) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function extractFrontmatterBlock(content) {
  if (typeof content !== 'string' || content.length === 0) return null;
  // Strip a leading UTF-8 BOM if present so the first-line check is robust.
  const stripped = content.charCodeAt(0) === 0xFEFF ? content.slice(1) : content;
  const lines = stripped.split(/\r?\n/);
  if (lines.length === 0 || lines[0] !== '---') return null;
  for (let i = 1; i < lines.length; i++) {
    if (lines[i] === '---' || lines[i] === '...') {
      return lines.slice(1, i);
    }
  }
  // No closing fence -- treat as malformed / no frontmatter.
  return null;
}

function stripInlineComment(rawValue) {
  const trimmedLeading = rawValue.replace(/^\s+/, '');
  if (trimmedLeading.startsWith('"') || trimmedLeading.startsWith('\'')) {
    // Preserve `#` inside quoted values; do not attempt to parse quote escaping beyond
    // the simple wrapping-quote behavior already handled by stripWrappingQuotes.
    return rawValue;
  }
  // YAML inline comments require whitespace before `#`.
  // Use [ \t] rather than \s so newline whitespace does not trigger truncation
  // if a multi-line string is ever fed in (defensive for future refactors).
  const idx = rawValue.search(/[ \t]#/);
  if (idx === -1) return rawValue;
  return rawValue.slice(0, idx);
}

function readFrontmatterValues(content) {
  const lines = extractFrontmatterBlock(content);
  const result = {};
  if (!lines) return result;

  for (const line of lines) {
    if (line.length === 0) continue;
    const leading = line.replace(/^\s+/, '');
    if (leading.length === 0) continue;
    if (leading.startsWith('#')) continue; // YAML comment line

    const idx = line.indexOf(':');
    if (idx === -1) continue;

    const key = line.slice(0, idx).trim();
    if (!key) continue;
    if (Object.prototype.hasOwnProperty.call(result, key)) {
      // L-02: warn on duplicate keys; we retain first-occurrence-wins to avoid
      // changing downstream behavior, but surface the edit bug.
      try {
        console.warn(
          `[scriveno] frontmatter duplicate key "${key}" -- first occurrence retained; later value ignored`
        );
      } catch { /* best effort */ }
      continue;
    }

    let value = line.slice(idx + 1);
    value = stripInlineComment(value);
    // M-03: detect YAML block-scalar indicators (| or >). The parser does not
    // support multi-line continuation; warn and fall back to an empty value so
    // Codex skill metadata does not ship a literal `|` / `>`.
    const leadingValue = value.replace(/^\s+/, '');
    if (leadingValue.startsWith('|') || leadingValue.startsWith('>')) {
      try {
        console.warn(
          `[scriveno] frontmatter key "${key}" uses a YAML block scalar (${leadingValue[0]}); falling back to empty value`
        );
      } catch { /* best effort */ }
      result[key] = '';
      continue;
    }
    value = stripWrappingQuotes(value);
    result[key] = value;
  }

  return result;
}

function readFrontmatterValue(content, key) {
  const values = readFrontmatterValues(content);
  return Object.prototype.hasOwnProperty.call(values, key) ? values[key] : '';
}

function commandRefToConstraintKey(commandRef) {
  return commandRef.replace(/^\/scr:/, '');
}

function commandRefToClaudeInvocation(commandRef) {
  return `/${commandRefToCodexSkillName(commandRef)}`;
}

function commandRefToCodexInvocation(commandRef) {
  return `$${commandRefToCodexSkillName(commandRef)}`;
}

function commandEntryToFlatCommandFileName(entry) {
  return `${commandRefToCodexSkillName(entry.commandRef)}.md`;
}

function collectCommandEntries(commandsRoot) {
  const entries = [];

  function walk(dir, segments = []) {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        walk(path.join(dir, entry.name), segments.concat(entry.name));
        continue;
      }
      if (!entry.name.endsWith('.md')) continue;

      const relSegments = segments.concat(entry.name.replace(/\.md$/, ''));
      const relPath = path.join(...segments, entry.name);
      const filePath = path.join(dir, entry.name);
      const content = fs.readFileSync(filePath, 'utf8');
      const commandTail = relSegments.join(':');
      const commandRef = `/scr:${commandTail}`;
      const description = readFrontmatterValue(content, 'description') || commandTail.replace(/[:\-]/g, ' ');
      const argumentHint = readFrontmatterValue(content, 'argument-hint');

      entries.push({
        commandRef,
        skillName: commandRefToCodexSkillName(commandRef),
        description,
        argumentHint,
        relativePath: relPath,
      });
    }
  }

  walk(commandsRoot);
  entries.sort((a, b) => a.commandRef.localeCompare(b.commandRef));
  assertNoSkillNameCollisions(entries);
  return entries;
}

function stripMarkdownFrontmatter(content) {
  if (typeof content !== 'string' || content.length === 0) return '';
  const stripped = content.charCodeAt(0) === 0xFEFF ? content.slice(1) : content;
  const lines = stripped.split(/\r?\n/);
  if (lines[0] !== '---') return stripped;
  for (let i = 1; i < lines.length; i++) {
    if (lines[i] === '---' || lines[i] === '...') {
      return lines.slice(i + 1).join('\n').replace(/^\n/, '');
    }
  }
  return stripped;
}

function collectAgentEntries(agentsRoot = path.join(PKG_ROOT, 'agents')) {
  if (!fs.existsSync(agentsRoot)) return [];
  const entries = [];
  for (const entry of fs.readdirSync(agentsRoot, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.md')) continue;
    const relativePath = entry.name;
    const filePath = path.join(agentsRoot, relativePath);
    const content = fs.readFileSync(filePath, 'utf8');
    const stem = entry.name.replace(/\.md$/, '');
    const frontmatter = readFrontmatterValues(content);
    if (!frontmatter.name || !frontmatter.description) continue;
    const name = frontmatter.name;
    const description = frontmatter.description;
    entries.push({
      name,
      description,
      relativePath,
      metadataFileName: `${name}.toml`,
      canWrite: /(?:^|,)\s*Write\s*(?:,|$)/.test(frontmatter.tools || ''),
      content,
      body: stripMarkdownFrontmatter(content),
    });
  }
  entries.sort((a, b) => a.name.localeCompare(b.name));
  return entries;
}

function tomlString(value) {
  return JSON.stringify(String(value));
}

function generateCodexAgentMetadata(entry) {
  return [
    `name = ${tomlString(entry.name)}`,
    `description = ${tomlString(entry.description)}`,
    `sandbox_mode = "${entry.canWrite ? 'workspace-write' : 'read-only'}"`,
    `developer_instructions = ${tomlString(entry.body)}`,
    '',
  ].join('\n');
}

// Both Claude (flat scr-foo.md filename) and Codex (per-command skill dir
// scr-foo/SKILL.md) install commands keyed by the same skill-name function:
// /scr:foo and /scr:foo:bar both flatten under commandRefToCodexSkillName by
// stripping `/scr:` and replacing remaining `:` with `-`. So
// /scr:sacred-verse-numbering and /scr:sacred:verse-numbering both produce
// scr-sacred-verse-numbering, and at install time the second one written
// silently overwrites the first.
//
// This check is the early gate. Run it once at collection time so every
// install path (Claude flat, Codex skill, generic SKILL.md) sees the same
// guarantee: no two source files can claim the same flat skill name.
function assertNoSkillNameCollisions(entries) {
  const seen = new Map();
  const collisions = [];
  for (const entry of entries) {
    const existing = seen.get(entry.skillName);
    if (existing) {
      collisions.push({ skillName: entry.skillName, sources: [existing.relativePath, entry.relativePath] });
    } else {
      seen.set(entry.skillName, entry);
    }
  }
  if (collisions.length === 0) return;

  const lines = collisions.map(c =>
    `  ${c.skillName}\n    <- ${c.sources[0]}\n    <- ${c.sources[1]}`
  );
  throw new Error(
    `Scriveno installer aborted: two or more source command files flatten to the same skill name.\n` +
    `Both Claude (flat scr-foo.md filenames) and Codex (per-command skill directories) would silently\n` +
    `overwrite one of each pair. Rename one source file in each pair so the flat names differ.\n\n` +
    lines.join('\n\n')
  );
}

function collectCanonicalCommandInventory(commandsRoot, constraintsPath = path.join(PKG_ROOT, 'data', 'CONSTRAINTS.json')) {
  const constraints = JSON.parse(fs.readFileSync(constraintsPath, 'utf8'));
  const commandMetadata = constraints.commands || {};

  return collectCommandEntries(commandsRoot).map((entry) => {
    const key = commandRefToConstraintKey(entry.commandRef);
    const metadata = commandMetadata[key] || {};
    return {
      ...entry,
      category: metadata.category || 'uncategorized',
      description: entry.description || metadata.description || key.replace(/-/g, ' '),
    };
  });
}

function generateCodexSkill(entry, commandPath) {
  const invocation = commandRefToCodexInvocation(entry.commandRef);
  const shortDescription = entry.description.length > 120
    ? `${entry.description.slice(0, 117)}...`
    : entry.description;
  const argumentsLine = entry.argumentHint
    ? `- Treat any text after \`${invocation}\` as the arguments for the underlying Scriveno command ${entry.argumentHint}.`
    : `- Treat any text after \`${invocation}\` as the arguments for the underlying Scriveno command.`;

  return `---
name: "${entry.skillName}"
description: "${yamlDoubleQuoted(entry.description)}"
metadata:
  short-description: "${yamlDoubleQuoted(shortDescription)}"
---

<codex_skill_adapter>
## Invocation
- This skill is invoked by mentioning \`${invocation}\`.
${argumentsLine}
- When the installed Scriveno command file mentions \`/scr:...\`, rewrite that command surface for Codex users as \`$scr-...\`.
  - Example: \`/scr:help\` becomes \`$scr-help\`
  - Example: \`/scr:new-work\` becomes \`$scr-new-work\`
  - Example: \`/scr:sacred:concordance\` becomes \`$scr-sacred-concordance\`

## Model and Runtime Rules
${entry.commandRef === '/scr:save' ? '- Check the active Git write permissions before any preparation. Read-only Git access and workspace writes do not imply permission to lock the index. Use the installed Save permission rules and see the matching .scriveno/docs/codex-save.md for recovery. Never change the sandbox or Git configuration.\n' : ''}- Codex owns the underlying model and any native agent APIs. Scriveno supplies source prompts, context limits, fallback behavior, and merge rules.
- Use shared \`.scriveno/docs/model-adaptation.md\` and \`.scriveno/docs/subagent-spawning-protocol.md\` for worker fan-out. Apply the installed command's worker isolation preflight before dispatch. A native-only request without a qualified path launches nothing. Report it unverified and stop. Otherwise, if native isolation is unverified, use the matching installed prompt from \`.codex/agents\` in a separate session with enforced isolation as the verified fallback and report \`prompt-run fallback used\` only if it ran.
- Treat \`templates/RESEARCH.md\` and project \`RESEARCH.md\` files as advisory research context, never canon by themselves.
- Preserve the latest shared adaptations: \`/scr:research\` researcher fan-out, \`/scr:scan --deep\` read-only auditors, planning preflight workers, editor diagnostic workers, and autopilot lookahead workers.
</codex_skill_adapter>

<objective>
Execute Scriveno's \`${entry.commandRef}\` command inside Codex by reading the installed Scriveno command file below as the source of truth.
</objective>

<context>
Installed command file: ${commandPath}
</context>

<process>
1. Resolve \`${commandPath}\` from the directory containing this installed \`SKILL.md\`, then read that file. Use the skill directory even when the current working directory differs.
2. Execute that command file exactly as written.
3. Treat text after \`${invocation}\` as the command arguments.
4. When suggesting other Scriveno commands to Codex users, translate \`/scr:...\` references to the \`$scr-...\` surface.
</process>
`;
}

function listRelativeFiles(dir, prefix = '') {
  if (!fs.existsSync(dir)) return [];
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = path.join(prefix, entry.name);
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...listRelativeFiles(abs, rel));
    } else {
      files.push(rel);
    }
  }
  return files;
}

function cleanMirroredFiles(srcDir, destDir) {
  if (!fs.existsSync(srcDir) || !fs.existsSync(destDir)) return 0;
  let removed = 0;
  for (const relPath of listRelativeFiles(srcDir)) {
    const destPath = path.join(destDir, relPath);
    if (fs.existsSync(destPath)) {
      fs.rmSync(destPath, { force: true });
      removed++;
    }
  }
  return removed;
}

function removePathIfExists(targetPath) {
  if (!fs.existsSync(targetPath)) return false;
  fs.rmSync(targetPath, { recursive: true, force: true });
  return true;
}

function atomicWriteFileSync(targetPath, content, options = {}) {
  const dir = path.dirname(targetPath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${targetPath}.tmp.${crypto.randomUUID()}`;
  const buffer = Buffer.isBuffer(content) ? content : Buffer.from(String(content));
  let fd;
  try {
    fd = fs.openSync(tmpPath, 'w');
    fs.writeSync(fd, buffer, 0, buffer.length, 0);
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = undefined;
    if (options.beforePublish) options.beforePublish();
    if (options.noClobber) {
      fs.linkSync(tmpPath, targetPath);
      fs.unlinkSync(tmpPath);
    } else {
      fs.renameSync(tmpPath, targetPath);
    }
    // H-01: fsync the parent directory so the rename is durable on crash.
    // Best effort -- Windows rejects dir fsync with EISDIR/EPERM; some network
    // filesystems also reject it. Swallow any error to preserve existing
    // cross-platform behavior.
    try {
      const dfd = fs.openSync(dir, 'r');
      try { fs.fsyncSync(dfd); } finally { fs.closeSync(dfd); }
    } catch { /* best effort -- Windows rejects dir fsync */ }
  } catch (err) {
    if (fd !== undefined) {
      try { fs.closeSync(fd); } catch { /* best effort */ }
    }
    try { fs.unlinkSync(tmpPath); } catch { /* best effort */ }
    throw err;
  }
}

// L-01: match the exact canonical UUID shape emitted by crypto.randomUUID(),
// so a user file incidentally named `foo.tmp.<36 dashes>` is NOT deleted.
const ORPHAN_TMP_PATTERN = /\.tmp\.[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// M-02: orphan tmp files can sit deep in skill directories (e.g.
// `~/.codex/skills/scr-help/SKILL.md.tmp.<uuid>`). Sweep recursively with a
// depth cap so an adversarial / pathological tree cannot hang the installer.
const ORPHAN_SWEEP_MAX_DEPTH = 4;

function cleanOrphanedTempFiles(dir, _depth = 0) {
  if (!fs.existsSync(dir)) return 0;
  let removed = 0;
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return 0;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (_depth < ORPHAN_SWEEP_MAX_DEPTH) {
        removed += cleanOrphanedTempFiles(full, _depth + 1);
      }
      continue;
    }
    if (!entry.isFile()) continue;
    if (!ORPHAN_TMP_PATTERN.test(entry.name)) continue;
    try {
      fs.unlinkSync(full);
      removed++;
    } catch { /* best effort */ }
  }
  return removed;
}

function insertMarkerComment(content, comment) {
  if (content.startsWith('---\n')) {
    const frontmatterEnd = content.indexOf('\n---\n', 4);
    if (frontmatterEnd !== -1) {
      const insertAt = frontmatterEnd + '\n---\n'.length;
      return `${content.slice(0, insertAt)}${comment}\n${content.slice(insertAt)}`;
    }
  }
  return `${comment}\n${content}`;
}

// Code-block-aware rewriter.
//
// Splits content into an ordered sequence of prose/code segments using
// CommonMark-ish fenced code block rules, then applies `transform` only to
// `/scr:*` references in prose. Code segments (including the fence lines)
// pass through byte-for-byte unchanged, except fenced `Next commands:` examples.
// Those are writer-facing command suggestions, not executable shell snippets,
// so they must use the target runtime's invocation syntax.
// OpenCode also renders template examples in plain, text, and Markdown fences.
//
// Fence rules:
//   - An opener is a line whose first non-whitespace content matches `^(?:`{3,}|~{3,})`.
//   - A closer is a subsequent line whose first non-whitespace content is the
//     SAME fence character repeated at least as many times as the opener.
//     (`\`\`\`` does not close a `~~~` block and vice versa.)
//   - If a code block has no closer before EOF, the remainder of the file is
//     treated as code (fail-safe: prefer under-rewriting over mangling code).
//
// Indented (4-space / tab) code blocks are NOT detected -- only fenced blocks.
// This is intentional per Phase 27 CONTEXT: documentation snippets use fences.
function isNextCommandsFenceBlock(lines) {
  const firstContentLine = lines.find((line) => line.trim().length > 0);
  return firstContentLine ? firstContentLine.trim() === 'Next commands:' : false;
}

const INSTALLED_COMMAND_REF_RE = /\/scr:(?:[a-z0-9:-]+|\.\.\.)/gi;

function rewriteInstalledCommandRefs(content, transform, { displayExamples = false } = {}) {
  if (typeof content !== 'string' || content.length === 0) return content;
  const rewrite = (line) => line.replace(INSTALLED_COMMAND_REF_RE, (ref, offset) => transform(ref, line, offset));

  // Preserve original line endings by splitting on \r?\n but also tracking
  // the separators. Simpler approach: split into lines and remember whether
  // the original ended with a trailing newline so we can reconstruct.
  const lines = content.split(/\n/);
  // Note: because we split on /\n/, any \r is preserved at the end of each
  // non-final line. We re-join with \n and the \r stays attached, preserving
  // CRLF round-trip.

  const out = [];
  let i = 0;
  const FENCE_RE = /^(\s*)(`{3,}|~{3,})/;

  while (i < lines.length) {
    const line = lines[i];
    const m = line.match(FENCE_RE);
    if (!m) {
      // prose line
      out.push(rewrite(line));
      i++;
      continue;
    }
    // Opener: collect until matching closer or EOF.
    const fenceChar = m[2][0]; // '`' or '~'
    const fenceLen = m[2].length;
    out.push(line);
    i++;
    const blockLines = [];
    let closer = null;
    while (i < lines.length) {
      const inner = lines[i];
      const mc = inner.match(FENCE_RE);
      if (mc && mc[2][0] === fenceChar && mc[2].length >= fenceLen) {
        closer = inner;
        i++;
        break;
      }
      blockLines.push(inner);
      i++;
    }
    const displayFence = displayExamples && /^(?:markdown|text)?$/.test(line.slice(m[0].length).trim());
    const shouldRewriteBlock = closer !== null && (isNextCommandsFenceBlock(blockLines) || displayFence);
    for (const blockLine of blockLines) {
      out.push(shouldRewriteBlock
        ? rewrite(blockLine)
        : blockLine);
    }
    if (closer !== null) {
      out.push(closer);
    }
    // If we reached EOF without a closer, the code block implicitly extends to
    // EOF. Keep the trailing lines verbatim, including a `Next commands:` block,
    // because an unterminated fence is treated as code for fail-safe handling.
  }

  return out.join('\n');
}

function markInstalledCommand(content, runtimeKey, commandRef, sourcePath) {
  const marker = `<!-- scriveno-installed-command runtime:${runtimeKey} command:${commandRef} source:${sourcePath} -->`;
  return insertMarkerComment(content, marker);
}

function resolveHelperCommands(content, isGlobal) {
  // Keep the project root portable. Resolve only unquoted helper invocations, never shell templates.
  if (content.includes('node <data-dir>/lib/') && typeof isGlobal !== 'boolean') {
    throw new TypeError('Specify the installation scope before rendering a Scriveno helper path.');
  }
  const dataDir = isGlobal ? '~/.scriveno' : '.scriveno';
  return content.replaceAll('node <data-dir>/lib/', `node ${dataDir}/lib/`);
}

function helperLocation(isGlobal) {
  return `Run Scriveno helpers from the manuscript project root. Resolve shared lib, docs, templates and data under \`${isGlobal ? '~/.scriveno' : '.scriveno'}\`. Check that directory before using a fallback.`;
}

function installedCloseout(entry, invoke, profile) {
  const id = commandRefToConstraintKey(entry.commandRef);
  if (!['catch-up', 'director', 'council'].includes(id)) return '';
  const installed = resolveProfileCommandKeys(profile);
  if (id === 'council') {
    const fallback = ['editor-review', 'beta-reader'].filter(name => installed.has(name))
      .map(name => '`' + invoke('/scr:' + name) + '`');
    if (!fallback.length) return '';
    return '\nIf isolation is unavailable, stop before opening a run. This profile offers ' +
      fallback.join(' or ') + ' for ordinary review without isolated workers. Offer only these installed alternatives.\n';
  }
  const choices = ['editor-review', 'continuity-check', 'draft', 'discuss', 'scan', 'plan', 'outline']
    .filter(name => installed.has(name))
    .map(name => '`' + invoke('/scr:' + name) + '`');
  if (!choices.length) return '';
  const pending = installed.has('editor-review')
    ? ' Only when next.command is editor-review, offer `' + invoke('/scr:editor-review') + ' N` first. Replace N with next.unit.'
    : '';
  return [
    '',
    'For this read-only command, choose one relevant installed shortcut from ' + choices.join(', ') + '. Keep reader cutoffs in force. Leave private workflow details out of reader replies.',
    id === 'catch-up'
      ? 'Use the helper’s next.command and next.unit when available in this list. Preserve a planned draft as the first suggestion when the helper selects it. Mention outstanding feedback separately and leave edits to the writer’s decision.' + pending
      : 'Prefer the continuity-check command for unresolved continuity questions. A scan alone cannot establish a previous snapshot. Omit commands for work already covered by the current check.',
    '',
  ].join('\n');
}

function generateClaudeCommandContent(entry, sourceContent, isGlobal, profile = DEFAULT_SURFACE_PROFILE) {
  const rewritten = rewriteInstalledCommandRefs(resolveHelperCommands(sourceContent, isGlobal), commandRefToClaudeInvocation);
  const guidance = sourceContent.includes('node <data-dir>/lib/') ? '\n' + helperLocation(isGlobal) + '\n' : '';
  const content = rewritten + guidance + installedCloseout(entry, commandRefToClaudeInvocation, profile);
  return markInstalledCommand(content, 'claude-code', commandRefToClaudeInvocation(entry.commandRef), entry.relativePath);
}

function generateCodexCommandContent(entry, sourceContent) {
  const rewritten = rewriteInstalledCommandRefs(sourceContent, commandRefToCodexInvocation);
  return markInstalledCommand(
    rewritten,
    'codex',
    commandRefToCodexInvocation(entry.commandRef),
    entry.relativePath
  );
}

function generateOpenCodeCommandContent(entry, sourceContent, isGlobal, profile) {
  const transform = (ref, line, offset) => /\{\{LAST_COMMAND\}\}` (?:--|set to) `$/.test(line.slice(0, offset))
    ? ref : commandRefToOpenCodeInvocation(ref);
  let content = rewriteInstalledCommandRefs(resolveHelperCommands(sourceContent, isGlobal), transform, { displayExamples: true });
  // OpenCode scans the whole template for shell and positional argument tokens.
  content = content.replaceAll('`!`', '**!**').replaceAll("awk '{print $5}'", "awk '{print $(5)}'");
  if (entry.commandRef === '/scr:first-run') {
    content = content.replace('Standard slash-command runtimes:', 'OpenCode:');
  }
  const args = [
    entry.commandRef === '/scr:save'
      ? 'The first line below is the optional save label. Preserve it for step 5. Later lines are separate writer instructions. An empty label permits an automatic title.'
      : 'Writer input for this invocation. Apply the scope and approval rules of this command.',
    '',
    '$ARGUMENTS',
    '',
    '---',
  ].join('\n');
  const instructions = [
    helperLocation(isGlobal),
    'Use OpenCode shortcuts throughout your reply, including the opening recommendation and every next step. For example, write `/scr/draft 5` or `/scr/sacred/source-tracking`. Keep colon-separated command IDs inside project records and CLI arguments only.',
    'Verify suggestions against the installed command files in project `.opencode/commands/scr` or global `~/.config/opencode/commands/scr`.',
    'Pass `--runtime opencode` to the Scriveno status, standalone recommendation engine, and first-run CLI when using them here.',
    installedCloseout(entry, commandRefToOpenCodeInvocation, profile),
  ].join('\n');
  return markInstalledCommand(insertMarkerComment(`${content.trimEnd()}\n\n${instructions}\n`, args), 'opencode', entry.commandRef,
    entry.relativePath.split(path.sep).join('/'));
}

function isScrivenoInstalledCommandFile(filePath) {
  if (!fs.existsSync(filePath)) return false;
  const content = fs.readFileSync(filePath, 'utf8');
  return content.includes('scriveno-installed-command') || content.includes('scriveno-cli-installed-command');
}

function cleanFlatCommandFiles(commandsDir, currentFileNames, legacyDirs = []) {
  if (!fs.existsSync(commandsDir)) return 0;

  const manifestPath = path.join(commandsDir, '.scriveno-installed.json');
  const manifest = readJsonIfExists(manifestPath);
  const currentFileSet = new Set(currentFileNames);
  const knownFileNames = new Set(Array.isArray(manifest?.files) ? manifest.files : []);
  let removed = 0;

  for (const entry of fs.readdirSync(commandsDir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.md')) continue;
    const filePath = path.join(commandsDir, entry.name);
    if (isScrivenoInstalledCommandFile(filePath)) {
      knownFileNames.add(entry.name);
    }
  }

  removePathIfExists(manifestPath);

  for (const legacyDir of legacyDirs) {
    if (removePathIfExists(path.join(commandsDir, legacyDir))) {
      removed++;
    }
  }

  for (const fileName of knownFileNames) {
    if (!currentFileSet.has(fileName) && removePathIfExists(path.join(commandsDir, fileName))) {
      removed++;
    }
  }

  for (const fileName of currentFileNames) {
    if (removePathIfExists(path.join(commandsDir, fileName))) {
      removed++;
    }
  }

  return removed;
}

function writeInstalledCommandManifest(commandsDir, runtimeKey, fileNames) {
  const manifestPath = path.join(commandsDir, '.scriveno-installed.json');
  const manifest = {
    installer: 'scriveno',
    version: VERSION,
    runtime: runtimeKey,
    files: fileNames,
  };
  atomicWriteFileSync(manifestPath, JSON.stringify(manifest, null, 2));
}

function printHelp() {
  console.log(BANNER);
  console.log(`Usage:
  scriveno
  scriveno first-run --project .
  scriveno status --project .
  scriveno status . --json
  scriveno status --project . --apply-safe
  scriveno sync --check
  scriveno smoke --json
  scriveno agents --json
  scriveno routes --json
  scriveno provenance-check <target...> [--provider <local|auto|watermarks-remover>] [--require-provider]
                              [--jobs <1-8>] [--format <markdown|json|sarif>]
  scriveno provenance-clean <target...> [--apply] [--in-place --confirm-in-place]
                              [--provider <local|auto|watermarks-remover>] [--require-provider]
                              [--jobs <1-8>] [--format <markdown|json|sarif>] [--output <report>]
  scriveno surface list
  scriveno surface status
  scriveno surface profile core --runtimes codex --project
  scriveno --runtimes codex,claude-code --global --writer --silent
  scriveno --runtime t3code --project --dry-run
  scriveno --runtime t3code --t3-provider claude-code --project
  scriveno smoke --runtime t3code --t3-provider opencode --global

Options:
  --runtimes <list>   Comma-separated runtime keys to install (for example: codex,claude-code)
  --runtime <key>     Repeatable single-runtime selector
  --t3-provider <codex|claude-code|opencode>
                      Select the provider for T3 Code (t3code or t3-code).
                      T3 Code uses that provider's installed surface and defaults to Codex.
                      The alias claude selects claude-code.
  --detected          Install to every detected runtime
  --profile <name>    Command profile: ${Object.keys(SURFACE_PROFILES).join(', ')}
                      Fresh installs default to core. Updates keep the existing profile.
  --dry-run           Show planned writes without changing files
  --json              Print machine-readable output for supported commands
  --global            Install for all projects (default)
  --project           Install only in the current directory
  --writer            Use writer mode (default)
  --developer         Use developer mode
  --silent            Skip prompts and reduce output
  --help              Show this help text
  --version           Show the Scriveno package version

Status options:
  first-run           Print the guided first-run path and proof checklist
  status              Inspect a project and recommend the next command
  --project <path>    Project root to inspect (default: current directory)
  --isolated-reviewers=true|false  Report verified Council isolation for status only
  --runtime <key>     Check recommendations against one installed runtime
  --trigger <name>    Status trigger label (default: scriveno status)
  --apply-safe        Run read-only checks and report write-gated helpers
  --json              Print machine-readable status JSON

Audit commands:
  provenance-check    Audit local files or directories without modifying inputs
  provenance-clean    Plan or apply verified provenance cleaning to isolated copies
  sync --check        Check shared sync, runtime, and agent surfaces
  sync --repair       Preview repair with --runtime <key> and --project [path] or --global
  sync --repair --apply [--profile <key>]
                      Apply a scoped repair after reviewing the preview
  smoke               Verify installed identities, optionally with --runtime <key> and an explicit scope
  agents              Inspect installed agent prompts and metadata
  routes              Audit route graph and automation lanes
  surface             Inspect or change the installed command profile

Runtime keys:
  ${Object.keys(RUNTIMES).join(', ')}
`);
}

function parseArgs(argv) {
  const options = {
    command: 'install',
    runtimeKeys: [],
    installDetected: false,
    isGlobal: null,
    developerMode: null,
    silent: false,
    showHelp: false,
    showVersion: false,
    statusProjectRoot: process.cwd(),
    statusTrigger: 'scriveno status',
    statusJson: false,
    statusApplySafe: false,
    auditJson: false,
    syncCheck: false,
    installProfile: DEFAULT_SURFACE_PROFILE,
    installProfileExplicit: false,
    installDryRun: false,
    installJson: false,
    surfaceAction: 'status',
    surfaceProfile: DEFAULT_SURFACE_PROFILE,
    provenanceTargets: [],
    provenanceJobs: 4,
    provenanceFormat: 'markdown',
    provenanceOutput: null,
    provenanceStrict: false,
    provenanceProvider: 'local',
    provenanceRequireProvider: false,
    provenanceScope: 'all',
    provenanceApply: false,
    provenanceInPlace: false,
    provenanceConfirmInPlace: false,
  };
  const selectors = [];
  const profiles = new Set();
  const modes = new Set();
  let t3Provider;
  let scopeConflict = false;

  function setScope(isGlobal) {
    scopeConflict ||= options.isGlobal !== null && options.isGlobal !== isGlobal;
    options.isGlobal = isGlobal;
  }

  function optionValue(index) {
    const arg = argv[index];
    const equals = arg.indexOf('=');
    const flag = equals < 0 ? arg : arg.slice(0, equals);
    const value = equals < 0 ? argv[index + 1] : arg.slice(equals + 1);
    if (!value?.trim() || (equals < 0 && value.startsWith('-'))) throw new Error(`${flag} requires a value`);
    return value;
  }

  function setProfile(value) {
    const profile = normalizeSurfaceProfile(value);
    profiles.add(profile);
    options.installProfile = profile;
    if (options.command === 'surface') options.surfaceProfile = profile;
  }

  function setMode(developerMode) {
    modes.add(developerMode);
    options.developerMode = developerMode;
  }

  function readRuntimeOption(index, { single = false } = {}) {
    const arg = argv[index];
    const value = optionValue(index);
    if (arg.split('=', 1)[0] === '--t3-provider') {
      const provider = value === 'claude' ? 'claude-code' : value;
      if (!T3_PROVIDERS.includes(provider)) throw new Error('--t3-provider must be codex, claude-code, or opencode.');
      if (t3Provider && t3Provider !== provider) throw new Error('Conflicting T3 Code providers.');
      t3Provider = provider;
    } else {
      for (const entry of single ? [value] : value.split(',')) {
        const key = entry.trim() === 't3-code' ? T3_SELECTOR : entry.trim();
        if (!key) throw new Error('Runtime selector contains an empty runtime key.');
        if (key !== T3_SELECTOR && !Object.hasOwn(RUNTIMES, key)) {
          if (single) throw new Error('Choose a single supported runtime for status.');
          throw new Error(`Unknown runtime "${key}". Expected one of ${[...Object.keys(RUNTIMES), T3_SELECTOR].join(', ')}.`);
        }
        selectors.push(key);
      }
    }
    return arg.includes('=') ? index : index + 1;
  }

  function finish({ single = false } = {}) {
    if (selectors.includes(T3_SELECTOR)) {
      if (scopeConflict) throw new Error('Select only one scope for T3 Code.');
      if (profiles.size > 1) throw new Error('Select only one profile for T3 Code.');
      if (modes.size > 1) throw new Error('Select only one mode for T3 Code.');
      if (options.installDetected) throw new Error('A T3 Code selector cannot be combined with --detected.');
      if (options.command === 'surface' && options.surfaceAction === 'list') {
        throw new Error('Use a T3 Code selector with surface status or surface profile.');
      }
      options.t3 = { provider: t3Provider || 'codex', defaulted: !t3Provider };
      options.runtimeKeys = [...new Set(selectors.map(key => key === T3_SELECTOR ? options.t3.provider : key))];
      const singleTarget = single || (options.command === 'surface' && options.surfaceAction === 'status');
      if (singleTarget && options.runtimeKeys.length !== 1) {
        throw new Error('Choose a single supported runtime for status.');
      }
    } else {
      if (t3Provider) throw new Error('--t3-provider requires --runtime t3code or t3code in --runtimes.');
      options.runtimeKeys = single ? selectors.slice(-1) : [...new Set(selectors)];
    }
    return options;
  }

  if (argv[0] === 'provenance-check' || argv[0] === 'provenance-clean') {
    options.command = argv[0];
    function valueAfter(index, option) {
      const value = argv[index + 1];
      if (!value || value.startsWith('--')) {
        throw new provenanceAudit.ProvenanceInputError(`${option} requires a value.`, 'invalid_argument');
      }
      return value;
    }
    function parseJobs(value) {
      const jobs = Number(value);
      if (!Number.isInteger(jobs) || jobs < 1 || jobs > provenanceAudit.LIMITS.maxJobs) {
        throw new provenanceAudit.ProvenanceInputError(`--jobs must be an integer from 1 to ${provenanceAudit.LIMITS.maxJobs}.`, 'invalid_argument');
      }
      return jobs;
    }
    function parseFormat(value) {
      if (!['markdown', 'json', 'sarif'].includes(value)) {
        throw new provenanceAudit.ProvenanceInputError('--format must be markdown, json, or sarif.', 'invalid_argument');
      }
      return value;
    }
    function parseProvider(value) {
      if (!['local', 'auto', 'watermarks-remover'].includes(value)) {
        throw new provenanceAudit.ProvenanceInputError('--provider must be local, auto, or watermarks-remover.', 'invalid_argument');
      }
      return value;
    }
    function parseScope(value) {
      if (!['source', 'build', 'output', 'all'].includes(value)) {
        throw new provenanceAudit.ProvenanceInputError('--scope must be source, build, output, or all.', 'invalid_argument');
      }
      return value;
    }
    for (let i = 1; i < argv.length; i++) {
      const arg = argv[i];
      if (arg === '--help' || arg === '-h') {
        options.showHelp = true;
      } else if (arg === '--version' || arg === '-v') {
        options.showVersion = true;
      } else if (arg === '--strict') {
        options.provenanceStrict = true;
      } else if (arg === '--apply' && options.command === 'provenance-clean') {
        options.provenanceApply = true;
      } else if (arg === '--in-place' && options.command === 'provenance-clean') {
        options.provenanceInPlace = true;
      } else if (arg === '--confirm-in-place' && options.command === 'provenance-clean') {
        options.provenanceConfirmInPlace = true;
      } else if (arg === '--require-provider') {
        options.provenanceRequireProvider = true;
      } else if (arg === '--jobs') {
        options.provenanceJobs = parseJobs(valueAfter(i, '--jobs'));
        i++;
      } else if (arg.startsWith('--jobs=')) {
        options.provenanceJobs = parseJobs(arg.slice('--jobs='.length));
      } else if (arg === '--format') {
        options.provenanceFormat = parseFormat(valueAfter(i, '--format'));
        i++;
      } else if (arg.startsWith('--format=')) {
        options.provenanceFormat = parseFormat(arg.slice('--format='.length));
      } else if (arg === '--output') {
        options.provenanceOutput = valueAfter(i, '--output');
        i++;
      } else if (arg.startsWith('--output=')) {
        options.provenanceOutput = arg.slice('--output='.length);
        if (!options.provenanceOutput) throw new provenanceAudit.ProvenanceInputError('--output requires a value.', 'invalid_argument');
      } else if (arg === '--provider') {
        options.provenanceProvider = parseProvider(valueAfter(i, '--provider'));
        i++;
      } else if (arg.startsWith('--provider=')) {
        options.provenanceProvider = parseProvider(arg.slice('--provider='.length));
      } else if (arg === '--scope') {
        options.provenanceScope = parseScope(valueAfter(i, '--scope'));
        i++;
      } else if (arg.startsWith('--scope=')) {
        options.provenanceScope = parseScope(arg.slice('--scope='.length));
      } else if (arg.startsWith('-')) {
        throw new provenanceAudit.ProvenanceInputError(`Unknown ${options.command} argument ${JSON.stringify(arg)}.`, 'invalid_argument');
      } else {
        options.provenanceTargets.push(arg);
      }
    }
    if (options.provenanceRequireProvider && options.provenanceProvider === 'local') {
      throw new provenanceAudit.ProvenanceInputError('--require-provider cannot be combined with --provider local.', 'invalid_argument');
    }
    if (options.provenanceInPlace && !options.provenanceApply) {
      throw new provenanceAudit.ProvenanceInputError('--in-place requires --apply.', 'invalid_argument');
    }
    if (options.provenanceInPlace && !options.provenanceConfirmInPlace) {
      throw new provenanceAudit.ProvenanceInputError('--in-place requires --confirm-in-place.', 'invalid_argument');
    }
    return options;
  }

  if (argv[0] === 'status' || argv[0] === 'first-run') {
    options.command = argv[0];
    let bareProject = false;
    if (argv[0] === 'first-run') {
      options.statusTrigger = 'scriveno first-run';
    }
    for (let i = 1; i < argv.length; i++) {
      const arg = argv[i];
      if (arg === '--help' || arg === '-h') {
        options.showHelp = true;
      } else if (arg === '--version' || arg === '-v') {
        options.showVersion = true;
      } else if (arg === '--json') {
        options.statusJson = true;
      } else if (arg === '--apply-safe') {
        options.statusApplySafe = true;
      } else if (arg === '--global') {
        setScope(true);
      } else if (arg === '--project' || arg.startsWith('--project=')) {
        setScope(false);
        if (arg.includes('=')) options.statusProjectRoot = optionValue(i);
        else if (argv[i + 1] && !argv[i + 1].startsWith('-')) options.statusProjectRoot = argv[++i];
        else bareProject = true;
      } else if (['--runtime', '--t3-provider'].includes(arg.split('=', 1)[0])) {
        i = readRuntimeOption(i, { single: true });
      } else if (options.command === 'status' && arg.startsWith('--isolated-reviewers')) {
        options.capabilities = autoInvokeEngine.reviewerCapability(arg, options.capabilities);
      } else if (arg === '--trigger') {
        const value = argv[i + 1];
        if (!value) throw new Error('--trigger requires a value');
        options.statusTrigger = value;
        i++;
      } else if (arg.startsWith('--trigger=')) {
        options.statusTrigger = arg.slice('--trigger='.length);
      } else if (arg.startsWith('-')) {
        throw new Error(`Unknown status argument "${arg}"`);
      } else {
        options.statusProjectRoot = arg;
      }
    }
    if (scopeConflict) throw new Error('Select only one status scope.');
    finish({ single: true });
    if (!options.t3 && options.isGlobal) throw new Error('Unknown status argument "--global"');
    if (!options.t3 && bareProject) throw new Error('--project requires a value for status');
    return options;
  }

  if (['sync', 'smoke', 'agents', 'routes'].includes(argv[0])) {
    options.command = argv[0];
    for (let i = 1; i < argv.length; i++) {
      const arg = argv[i];
      if (arg === '--help' || arg === '-h') {
        options.showHelp = true;
      } else if (arg === '--version' || arg === '-v') {
        options.showVersion = true;
      } else if (arg === '--json') {
        options.auditJson = true;
      } else if (arg === '--check' && argv[0] === 'sync') {
        options.syncCheck = true;
      } else if (argv[0] === 'sync' && arg === '--repair') {
        options.syncRepair = true;
      } else if (argv[0] === 'sync' && arg === '--apply') {
        options.syncRepair = true;
        options.syncRepairApply = true;
      } else if (argv[0] === 'sync' && (arg === '--profile' || arg.startsWith('--profile='))) {
        setProfile(optionValue(i));
        options.installProfileExplicit = true;
        if (!arg.includes('=')) i++;
      } else if (argv[0] !== 'routes' && ['--runtime', '--t3-provider'].includes(arg.split('=', 1)[0])) {
        i = readRuntimeOption(i);
      } else if (argv[0] !== 'routes' && (arg === '--global' || arg === '--project' || arg.startsWith('--project='))) {
        const global = arg === '--global';
        setScope(global);
        if (scopeConflict) throw new Error('Select only one audit scope');
        if (arg.startsWith('--project=')) {
          options.statusProjectRoot = arg.slice('--project='.length);
          if (!options.statusProjectRoot) throw new Error('--project requires a value after =');
        } else if (!global && argv[i + 1] && !argv[i + 1].startsWith('-')) {
          options.statusProjectRoot = argv[++i];
        }
      } else if (arg.startsWith('-')) {
        throw new Error(`Unknown ${argv[0]} argument "${arg}"`);
      } else if (argv[0] === 'sync') {
        options.statusProjectRoot = arg;
      } else {
        throw new Error(`Unknown ${argv[0]} argument "${arg}"`);
      }
    }
    if (options.syncCheck && options.syncRepair) throw new Error('--check cannot be combined with repair');
    if (options.installProfileExplicit && !options.syncRepair) throw new Error('--profile requires --repair');
    return finish();
  }

  if (argv[0] === 'surface') {
    options.command = 'surface';
    let actionSet = false;
    for (let i = 1; i < argv.length; i++) {
      const arg = argv[i];
      if (arg === '--help' || arg === '-h') {
        options.showHelp = true;
      } else if (arg === '--version' || arg === '-v') {
        options.showVersion = true;
      } else if (arg === '--json') {
        options.installJson = true;
      } else if (arg === '--silent' || arg === '--yes') {
        options.silent = true;
      } else if (arg === '--dry-run') {
        options.installDryRun = true;
      } else if (arg === '--detected') {
        options.installDetected = true;
      } else if (arg === '--global') {
        setScope(true);
      } else if (arg === '--project') {
        setScope(false);
      } else if (arg === '--writer') {
        setMode(false);
      } else if (arg === '--developer') {
        setMode(true);
      } else if (['--runtime', '--runtimes', '--t3-provider'].includes(arg.split('=', 1)[0])) {
        i = readRuntimeOption(i);
      } else if (arg === '--profile' || arg.startsWith('--profile=')) {
        setProfile(optionValue(i));
        options.installProfileExplicit = true;
        if (!arg.includes('=')) i++;
      } else if (arg.startsWith('-')) {
        throw new Error(`Unknown surface argument "${arg}"`);
      } else if (!actionSet) {
        options.surfaceAction = arg;
        actionSet = true;
      } else if (options.surfaceAction === 'profile') {
        setProfile(arg);
      } else {
        throw new Error(`Unknown surface argument "${arg}"`);
      }
    }
    if (!['status', 'list', 'profile'].includes(options.surfaceAction)) {
      throw new Error(`Unknown surface action "${options.surfaceAction}". Expected status, list, or profile.`);
    }
    return finish();
  }

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      options.showHelp = true;
    } else if (arg === '--version' || arg === '-v') {
      options.showVersion = true;
    } else if (arg === '--silent' || arg === '--yes') {
      options.silent = true;
    } else if (arg === '--dry-run') {
      options.installDryRun = true;
    } else if (arg === '--json') {
      options.installJson = true;
    } else if (arg === '--detected') {
      options.installDetected = true;
    } else if (arg === '--global') {
      setScope(true);
    } else if (arg === '--project') {
      setScope(false);
    } else if (arg === '--writer') {
      setMode(false);
    } else if (arg === '--developer') {
      setMode(true);
    } else if (['--runtime', '--runtimes', '--t3-provider'].includes(arg.split('=', 1)[0])) {
      i = readRuntimeOption(i);
    } else if (arg === '--profile' || arg.startsWith('--profile=')) {
      setProfile(optionValue(i));
      options.installProfileExplicit = true;
      if (!arg.includes('=')) i++;
    } else {
      throw new Error(`Unknown argument "${arg}"`);
    }
  }

  return finish();
}

function describeT3(t3, { projectRoot, scope, recommendation } = {}) {
  const root = scope === 'global' ? os.homedir() : path.resolve(projectRoot || '.');
  const paths = runtimeSurfacePaths(t3.provider, root, scope);
  const firstCommand = commandStepToRuntimeInvocation('/scr:next', t3.provider);
  const commandFile = t3.provider === 'codex'
    ? path.join(paths.skills, 'scr-next', 'SKILL.md')
    : path.join(paths.commands, t3.provider === 'claude-code' ? 'scr-next.md' : 'next.md');
  const invocation = recommendation ? commandStepToRuntimeInvocation(recommendation, t3.provider) : null;
  return { ...t3, firstCommand, commandFile, ...(invocation && { invocation }) };
}

function t3ProviderLabel({ provider, defaulted }) {
  return `T3 Code with ${RUNTIMES[provider].label} (${provider}${defaulted ? ', default' : ''})`;
}

function formatT3Next(t3) {
  const lines = [
    t3ProviderLabel(t3),
    `In a T3 Code session using this provider, start with ${t3.firstCommand}.`,
    `Command file at ${t3.commandFile}`,
  ];
  if (t3.provider === 'claude-code') {
    lines.push('If the shortcut is unavailable, ask Claude to read and follow that local command file.');
  }
  return lines.join('\n');
}

function runStatus({ projectRoot, scope, trigger, json, applySafe, runtimeKeys, capabilities, t3 }) {
  const options = { runtimeKeys, capabilities, scope };
  const analysis = autoInvokeEngine.analyzeInstalledProject(projectRoot, trigger, options);
  const details = t3 && describeT3(t3, {
    projectRoot,
    scope: autoInvokeEngine.selectRuntimeAudit({ projectRoot, ...options }).scope,
    recommendation: analysis.recommendation.command,
  });
  const safeApply = applySafe
    ? autoInvokeEngine.collectSafeApplyActions(projectRoot, { analysis, trigger })
    : null;
  const result = safeApply ? { analysis, safeApply } : analysis;
  if (details) result.t3 = details;
  if (json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    if (details) console.log(t3ProviderLabel(details));
    if (safeApply) {
      console.log(autoInvokeEngine.formatSafeApplyReport(safeApply, analysis.runtime));
      console.log('');
    }
    console.log(autoInvokeEngine.formatReport(analysis, { trigger }));
  }
  return result;
}

function readInstallSettingsForProject(projectRoot) {
  const projectSettings = readJsonIfExists(path.join(path.resolve(projectRoot || process.cwd()), '.scriveno', 'settings.json'));
  if (projectSettings) return migrateSettings(projectSettings);
  const globalSettings = readJsonIfExists(path.join(os.homedir(), '.scriveno', 'settings.json'));
  return globalSettings ? migrateSettings(globalSettings) : null;
}

function commandRefToRuntimeInvocation(commandRef, runtimeKey) {
  if (runtimeKey === 'claude-code') return commandRefToClaudeInvocation(commandRef);
  if (runtimeKey === 'codex') return commandRefToCodexInvocation(commandRef);
  if (runtimeKey === 'opencode') return commandRefToOpenCodeInvocation(commandRef);
  return commandRef;
}

function commandStepToRuntimeInvocation(step, runtimeKey) {
  const match = String(step).match(/^(\/scr:[a-z0-9:-]+)(.*)$/i);
  if (!match) return step;
  return `${commandRefToRuntimeInvocation(match[1], runtimeKey)}${match[2]}`;
}

function buildFirstRunGuide({ projectRoot, scope, t3, runtimeKeys }) {
  const selected = t3 ? [t3.provider] : runtimeKeys?.includes('opencode') ? ['opencode'] : undefined;
  const smoke = autoInvokeEngine.inspectRuntimeSmoke({ projectRoot, scope, runtimeKeys: selected });
  const routes = autoInvokeEngine.buildRouteGraph();
  const settings = selected ? null : readInstallSettingsForProject(projectRoot);
  const onlyOpenCode = smoke.runtimes.length === 1 && smoke.runtimes[0].runtime === 'opencode';
  const activeRuntime = selected?.[0] || (onlyOpenCode ? 'opencode' : settings?.runtimes?.[0] || settings?.runtime || 'standard');
  const analysis = t3 || activeRuntime === 'opencode'
    ? autoInvokeEngine.analyzeInstalledProject(projectRoot, '/scr:first-run', { scope, runtimeKeys: [activeRuntime] })
    : autoInvokeEngine.analyzeProject(projectRoot);
  const available = analysis.availableCommandKeys;
  return {
    projectRoot,
    activeRuntime,
    ...(t3 && { t3: describeT3(t3, { projectRoot, scope: smoke.scope, recommendation: analysis.recommendation.command }) }),
    recommendation: analysis.recommendation,
    commandShapes: {
      claudeCode: ['/scr-first-run', '/scr-demo', '/scr-next'],
      standardSlash: ['/scr:first-run', '/scr:demo', '/scr:next'],
      codex: ['$scr-first-run', '$scr-demo', '$scr-next'],
      opencode: ['/scr/first-run', '/scr/demo', '/scr/next'],
      genericSkills: ['Read SKILL.md', 'open commands/scr/first-run.md', 'run the same /scr:* instructions'],
      guided: ['Follow the generated local-MCP setup notes'],
    },
    modelAdaptation: {
      policy: autoInvokeEngine.getRuntimeAgentSupport('generic').modelPolicy,
      docs: autoInvokeEngine.getRuntimeAgentSupport('generic').adaptationDocs,
      latest: [
        'neutral RESEARCH.md notes',
        '/scr:research researcher fan-out',
        '/scr:scan --deep read-only auditors',
        'planning preflight workers',
        'editor diagnostic workers',
        'autopilot lookahead workers',
      ],
    },
    ...(available && { availableCommandKeys: available }),
    firstPath: [
      '/scr:demo',
      'cd scriveno-demo',
      '/scr:next',
      '/scr:draft 5',
      '/scr:editor-review 5',
      '/scr:save',
    ].filter(step => !available || available.includes(step === 'cd scriveno-demo' ? 'demo' : step.slice(5).split(' ')[0])),
    proofArtifacts: [
      'docs/quick-proof.md',
      'docs/starter-sets.md',
      'data/proof/first-run/README.md',
      'data/proof/runtime-parity/README.md',
      'data/proof/watchmaker-flow/README.md',
      'data/proof/voice-dna/README.md',
    ],
    checks: {
      smokeOk: smoke.ok,
      commandCount: routes.commandCount,
      installedCommandCount: smoke.runtimes.find(row => row.runtime === activeRuntime)?.commands ?? null,
      expectedAgents: smoke.expectedAgents,
    },
  };
}

function formatFirstRunGuide(guide) {
  const render = step => commandStepToRuntimeInvocation(step, guide.activeRuntime);
  const firstPath = guide.firstPath.map(render);
  const recommendation = render(guide.recommendation.command);
  const nextDemo = render('/scr:demo');
  const nextNext = render('/scr:next');
  const nextNewWork = render('/scr:new-work');
  const available = (id) => !guide.availableCommandKeys || guide.availableCommandKeys.includes(id);
  return [
    'Scriveno first-run guide',
    ...(guide.t3 ? [formatT3Next(guide.t3)] : []),
    `Project: ${guide.projectRoot}`,
    `Current recommendation: ${recommendation ?? guide.recommendation.reason}`,
    `Active command shape: ${guide.activeRuntime}`,
    '',
    'Runtime command shapes:',
    `- Claude Code: ${guide.commandShapes.claudeCode.join(', ')}`,
    `- Standard slash-command runtimes: ${guide.commandShapes.standardSlash.join(', ')}`,
    `- Codex: ${guide.commandShapes.codex.join(', ')}`,
    `- In OpenCode, use ${guide.commandShapes.opencode.join(', ')}`,
    `- Generic skills: ${guide.commandShapes.genericSkills.join(', ')}`,
    `- Guided targets: ${guide.commandShapes.guided.join(', ')}`,
    '',
    'Model adaptation:',
    `- Policy: ${guide.modelAdaptation.policy}`,
    `- Docs: ${guide.modelAdaptation.docs.join(', ')}`,
    `- Latest adaptations: ${guide.modelAdaptation.latest.map(item => guide.activeRuntime === 'opencode'
      ? commandStepToRuntimeInvocation(item, guide.activeRuntime) : item).join(', ')}`,
    '',
    'Recommended first path:',
    ...firstPath.map((step, index) => `${index + 1}. ${step}`),
    '',
    'Proof artifacts:',
    ...guide.proofArtifacts.map((artifact) => `- ${artifact}`),
    '',
    'Checks:',
    `- runtime smoke: ${guide.checks.smokeOk ? 'ok' : 'needs install refresh'}`,
    `- installed command count: ${guide.checks.installedCommandCount ?? 'unverified'}`,
    `- catalog command count: ${guide.checks.commandCount}`,
    `- expected agents: ${guide.checks.expectedAgents.join(', ')}`,
    '',
    'Next commands:',
    ...(available('demo') ? [`- ${nextDemo}: Create the isolated watchmaker demo project.`] : []),
    ...(available('next') ? [`- ${nextNext}: Let Scriveno inspect the current project state.`] : []),
    ...(available('new-work') ? [`- ${nextNewWork}: Start a real project instead of using the demo.`] : []),
    ...(!firstPath.length ? [`- ${guide.recommendation.reason}`] : []),
  ].join('\n');
}

function runFirstRun({ projectRoot, scope, t3, json, runtimeKeys }) {
  const guide = buildFirstRunGuide({ projectRoot, scope, t3, runtimeKeys });
  if (json) {
    console.log(JSON.stringify(guide, null, 2));
  } else {
    console.log(formatFirstRunGuide(guide));
  }
  return guide;
}

function runSyncCheck({ projectRoot, json, t3, ...options }) {
  const auditOptions = { projectRoot, ...options };
  const analysis = autoInvokeEngine.analyzeInstalledProject(projectRoot, 'scriveno sync --check', auditOptions);
  const safeApply = autoInvokeEngine.collectSafeApplyActions(projectRoot, { analysis, trigger: 'scriveno sync --check' });
  const agents = autoInvokeEngine.inspectAgentAvailability(auditOptions);
  const smoke = autoInvokeEngine.inspectRuntimeSmoke(auditOptions);
  const details = t3 && describeT3(t3, { projectRoot, scope: smoke.scope, recommendation: analysis.recommendation.command });
  const result = { analysis, safeApply, agents, smoke, ...(details && { t3: details }) };
  if (json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    if (details) console.log(t3ProviderLabel(details));
    console.log('Sync status:');
    console.log(`Project: ${analysis.projectRoot}`);
    const recommendation = analysis.runtime === 'opencode'
      ? commandStepToRuntimeInvocation(analysis.recommendation.command, analysis.runtime) ?? analysis.recommendation.reason
      : analysis.recommendation.command;
    console.log(`Recommendation: ${details?.invocation ?? recommendation}`);
    console.log('');
    console.log(autoInvokeEngine.formatSafeApplyReport(safeApply, analysis.runtime));
    console.log('');
    console.log(autoInvokeEngine.formatAgentAvailabilityReport(agents));
    console.log('');
    console.log(autoInvokeEngine.formatRuntimeSmokeReport(smoke));
  }
  return result;
}

function runRuntimeSmoke({ json, t3, ...options }) {
  const result = autoInvokeEngine.inspectRuntimeSmoke(options);
  if (t3) result.t3 = describeT3(t3, { ...options, scope: result.scope });
  if (json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    if (t3) console.log(t3ProviderLabel(t3));
    console.log(autoInvokeEngine.formatRuntimeSmokeReport(result));
  }
  return result;
}

function runAgentAvailability({ json, t3, ...options }) {
  const result = autoInvokeEngine.inspectAgentAvailability(options);
  if (t3) result.t3 = describeT3(t3, { ...options, scope: result.runtimes.find(row => row.runtime === t3.provider).scope });
  if (json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    if (t3) console.log(t3ProviderLabel(t3));
    console.log(autoInvokeEngine.formatAgentAvailabilityReport(result));
  }
  return result;
}

function runRouteAudit({ json }) {
  const result = autoInvokeEngine.buildRouteGraph();
  if (json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(autoInvokeEngine.formatRouteGraphReport(result));
  }
  return result;
}

function resolveSurfaceDataDir(isGlobal) {
  if (isGlobal === false) return path.resolve('.scriveno');
  if (isGlobal === true) return path.join(os.homedir(), '.scriveno');
  const projectDir = path.resolve('.scriveno');
  const projectSettings = path.join(projectDir, 'settings.json');
  return fs.existsSync(projectSettings) ? projectDir : path.join(os.homedir(), '.scriveno');
}

function readSurfaceSettings(isGlobal) {
  const dataDir = resolveSurfaceDataDir(isGlobal);
  const settingsPath = path.join(dataDir, 'settings.json');
  const raw = readJsonIfExists(settingsPath);
  if (!raw) {
    return { dataDir, settings: null, settingsPath };
  }
  try {
    const settings = migrateSettings(raw);
    const validation = validateSettings(settings);
    return { dataDir, settings, settingsPath, validation };
  } catch (err) {
    return { dataDir, settings: null, settingsPath, error: err.message };
  }
}

function formatSurfaceList(profiles) {
  return [
    'Scriveno command profiles',
    ...profiles.map((profile) => `- ${profile.profile}: ${profile.commandCount} registered commands, ${profile.description}`),
  ].join('\n');
}

function formatSurfaceStatus(status) {
  const lines = [
    'Scriveno surface status',
    `Settings: ${status.settingsPath}`,
  ];
  if (!status.settings) {
    lines.push('Installed profile: not found');
  } else {
    lines.push(`Installed profile: ${status.settings.profile || DEFAULT_SURFACE_PROFILE}`);
    lines.push(`Installed runtimes: ${(status.settings.runtimes || []).join(', ') || 'none recorded'}`);
    lines.push(`Scope: ${status.settings.scope || 'unknown'}`);
    lines.push(`Mode: ${status.settings.developer_mode ? 'developer' : 'writer'}`);
  }
  lines.push('');
  lines.push('Available profiles:');
  for (const profile of listSurfaceProfiles()) {
    lines.push(`- ${profile.profile}: ${profile.commandCount} registered commands`);
  }
  lines.push('');
  lines.push('Use `scriveno surface profile <name> --runtimes <runtime>` to reinstall a smaller or larger surface.');
  return lines.join('\n');
}

function runSurface(parsed, detectedRuntimeKeys) {
  if (parsed.surfaceAction === 'list') {
    const profiles = listSurfaceProfiles();
    console.log(parsed.installJson ? JSON.stringify(profiles, null, 2) : formatSurfaceList(profiles));
    return profiles;
  }

  let surfaceState = readSurfaceSettings(parsed.isGlobal);

  if (parsed.surfaceAction === 'status') {
    if (parsed.t3) {
      const report = autoInvokeEngine.inspectRuntimeSmoke({
        runtimeKeys: parsed.runtimeKeys,
        scope: parsed.isGlobal === null ? undefined : parsed.isGlobal ? 'global' : 'project',
      });
      const { scope } = report;
      surfaceState = readSurfaceSettings(scope === 'global');
      const [installed] = report.runtimes;
      const found = [...report.recordedRuntimes, ...report.discoveredRuntimes].includes(parsed.t3.provider);
      surfaceState.t3 = { ...describeT3(parsed.t3, { scope }), profile: found ? installed.profile : null };
      if (!parsed.installJson) {
        console.log(t3ProviderLabel(parsed.t3));
        console.log(found ? `Selected provider profile is ${installed.profile} in ${scope} scope.` : `Selected provider has no recorded install in ${scope} scope.`);
      }
    }
    console.log(parsed.installJson ? JSON.stringify(surfaceState, null, 2) : formatSurfaceStatus(surfaceState));
    return surfaceState;
  }

  const runtimeKeys = parsed.runtimeKeys.length > 0
    ? parsed.runtimeKeys
    : parsed.installDetected
      ? detectedRuntimeKeys
      : (surfaceState.settings?.runtimes && surfaceState.settings.runtimes.length > 0)
        ? surfaceState.settings.runtimes
        : detectedRuntimeKeys;

  if (runtimeKeys.length === 0) {
    throw new Error('No runtime target found. Re-run with --runtimes <list> or --detected.');
  }

  return runInstall({
    runtimeKeys,
    isGlobal: parsed.isGlobal ?? (surfaceState.settings?.scope !== 'project'),
    developerMode: parsed.developerMode ?? Boolean(surfaceState.settings?.developer_mode),
    silent: parsed.silent,
    installMode: 'non-interactive',
    profile: parsed.surfaceProfile,
    dryRun: parsed.installDryRun,
    json: parsed.installJson,
    t3: parsed.t3,
  });
}

function resolveProvenanceScopeTargets(scope, projectRoot = process.cwd()) {
  const manuscriptRoot = path.join(path.resolve(projectRoot), '.manuscript');
  const sourceCandidates = [
    'drafts',
    'front-matter',
    'back-matter',
    'marketing',
  ].map((name) => path.join(manuscriptRoot, name));
  const selected = scope === 'source'
    ? sourceCandidates
    : scope === 'build'
      ? [path.join(manuscriptRoot, 'build')]
      : scope === 'output'
        ? [path.join(manuscriptRoot, 'output')]
        : [...sourceCandidates, path.join(manuscriptRoot, 'build'), path.join(manuscriptRoot, 'output')];
  const targets = selected.filter((target) => fs.existsSync(target));
  if (targets.length === 0) {
    throw new provenanceAudit.ProvenanceInputError(`No files exist for manuscript scope ${JSON.stringify(scope)}.`, 'missing_target');
  }
  return targets;
}

function canonicalizeProvenancePath(targetPath) {
  const resolved = path.resolve(targetPath);
  const suffix = [];
  let cursor = resolved;
  while (!fs.existsSync(cursor)) {
    const parent = path.dirname(cursor);
    if (parent === cursor) break;
    suffix.unshift(path.basename(cursor));
    cursor = parent;
  }
  const canonicalBase = fs.realpathSync(cursor);
  return path.join(canonicalBase, ...suffix);
}

function pathsShareIdentity(left, right) {
  if (!fs.existsSync(left) || !fs.existsSync(right)) return false;
  const leftStat = fs.statSync(left);
  const rightStat = fs.statSync(right);
  return leftStat.dev === rightStat.dev && leftStat.ino === rightStat.ino;
}

function validateProvenanceOutput(outputPath, auditedTargets) {
  const resolved = path.resolve(outputPath);
  const canonicalOutput = canonicalizeProvenancePath(resolved);
  for (const target of auditedTargets) {
    if (/^[a-z][a-z0-9+.-]*:/i.test(String(target))) continue;
    const resolvedTarget = path.resolve(target);
    const canonicalTarget = canonicalizeProvenancePath(resolvedTarget);
    if (resolvedTarget === resolved || canonicalTarget === canonicalOutput
      || pathsShareIdentity(resolvedTarget, resolved)) {
      throw new provenanceAudit.ProvenanceInputError('The report output must not overwrite an audited input.', 'unsafe_output');
    }
    if (fs.existsSync(canonicalTarget) && fs.statSync(canonicalTarget).isDirectory()
      && (resolved.startsWith(`${resolvedTarget}${path.sep}`)
        || canonicalOutput.startsWith(`${canonicalTarget}${path.sep}`))) {
      throw new provenanceAudit.ProvenanceInputError('The report output must not be written inside an audited directory root.', 'unsafe_output');
    }
  }
  const root = path.parse(resolved).root;
  let cursor = root;
  for (const part of resolved.slice(root.length).split(path.sep).filter(Boolean)) {
    cursor = path.join(cursor, part);
    if (fs.existsSync(cursor) && fs.lstatSync(cursor).isSymbolicLink()) {
      throw new provenanceAudit.ProvenanceInputError(`Refusing report output through a symlink: ${cursor}.`, 'unsafe_output');
    }
  }
  return resolved;
}

function canonicalizeProvenanceOutput(outputPath) {
  const resolved = path.resolve(outputPath);
  let cursor = resolved;
  const suffix = [];
  while (!fs.existsSync(cursor)) {
    const parent = path.dirname(cursor);
    if (parent === cursor) break;
    suffix.unshift(path.basename(cursor));
    cursor = parent;
  }
  let stat = fs.lstatSync(cursor);
  if (stat.isSymbolicLink()) {
    throw new provenanceAudit.ProvenanceInputError(`Refusing report output through a symlink: ${cursor}.`, 'unsafe_output');
  }
  const canonical = cursor === resolved && stat.isFile()
    ? fs.realpathSync(resolved)
    : path.join(fs.realpathSync(cursor), ...suffix);
  if (cursor === resolved && stat.isFile()) {
    cursor = path.dirname(resolved);
    stat = fs.lstatSync(cursor);
  }
  if (!stat.isDirectory()) {
    throw new provenanceAudit.ProvenanceInputError(`The report output parent is not a directory: ${cursor}.`, 'unsafe_output');
  }
  return { canonical, anchorPath: cursor, anchorStat: stat };
}

function captureProvenanceOutputGuard(outputPath, auditedTargets) {
  const resolved = validateProvenanceOutput(outputPath, auditedTargets);
  const planned = canonicalizeProvenanceOutput(resolved);
  const existing = fs.existsSync(resolved) ? fs.lstatSync(resolved) : null;
  if (existing && (existing.isSymbolicLink() || !existing.isFile())) {
    throw new provenanceAudit.ProvenanceInputError('The report output must be a regular file.', 'unsafe_output');
  }
  return {
    path: resolved,
    canonical: planned.canonical,
    anchorPath: planned.anchorPath,
    anchorCanonical: fs.realpathSync(planned.anchorPath),
    anchorDev: planned.anchorStat.dev,
    anchorIno: planned.anchorStat.ino,
    existing: existing ? { dev: existing.dev, ino: existing.ino } : null,
  };
}

function revalidateProvenanceOutputGuard(guard, auditedTargets) {
  validateProvenanceOutput(guard.path, auditedTargets);
  const anchor = fs.lstatSync(guard.anchorPath);
  if (anchor.isSymbolicLink() || !anchor.isDirectory()
    || anchor.dev !== guard.anchorDev || anchor.ino !== guard.anchorIno
    || fs.realpathSync(guard.anchorPath) !== guard.anchorCanonical) {
    throw new provenanceAudit.ProvenanceInputError('The report output boundary identity changed.', 'unsafe_output');
  }
  if (canonicalizeProvenanceOutput(guard.path).canonical !== guard.canonical) {
    throw new provenanceAudit.ProvenanceInputError('The report output canonical path changed.', 'unsafe_output');
  }
  if (guard.existing) {
    if (!fs.existsSync(guard.path)) {
      throw new provenanceAudit.ProvenanceInputError('The report output disappeared before publication.', 'unsafe_output');
    }
    const current = fs.lstatSync(guard.path);
    if (current.isSymbolicLink() || !current.isFile()
      || current.dev !== guard.existing.dev || current.ino !== guard.existing.ino) {
      throw new provenanceAudit.ProvenanceInputError('The report output identity changed before publication.', 'unsafe_output');
    }
  } else if (fs.existsSync(guard.path)) {
    throw new provenanceAudit.ProvenanceInputError('The report output appeared before publication.', 'unsafe_output');
  }
  return guard.path;
}

async function runProvenanceCheck(parsed) {
  const manuscriptScoped = parsed.provenanceTargets.length === 0;
  const targets = manuscriptScoped
    ? resolveProvenanceScopeTargets(parsed.provenanceScope)
    : parsed.provenanceTargets;
  const requestedOutput = parsed.provenanceOutput
    || (manuscriptScoped ? path.join(process.cwd(), '.manuscript', 'reviews', 'PROVENANCE-AUDIT.md') : null);
  const outputPath = requestedOutput ? validateProvenanceOutput(requestedOutput, targets) : null;
  const report = await provenanceAudit.auditTargets(targets, {
    jobs: parsed.provenanceJobs,
    strict: parsed.provenanceStrict,
    provider: parsed.provenanceProvider,
    requireProvider: parsed.provenanceRequireProvider,
  });
  if (outputPath) {
    validateProvenanceOutput(outputPath, targets);
    provenanceClean.assertNoPendingTransaction(outputPath);
    report.outputs.push({ path: outputPath, format: parsed.provenanceFormat });
    atomicWriteFileSync(outputPath, provenanceAudit.serializeReport(report, parsed.provenanceFormat), {
      beforePublish: () => provenanceClean.assertNoPendingTransaction(outputPath),
    });
  } else {
    process.stdout.write(provenanceAudit.serializeReport(report, parsed.provenanceFormat));
  }
  process.exitCode = report.recommendedExitCode;
  return report;
}

async function runProvenanceClean(parsed) {
  const manuscriptScoped = parsed.provenanceTargets.length === 0;
  const targets = manuscriptScoped
    ? resolveProvenanceScopeTargets(parsed.provenanceScope)
    : parsed.provenanceTargets;
  const requestedReportOutput = parsed.provenanceOutput ? path.resolve(parsed.provenanceOutput) : null;
  let reportGuard = null;
  let reportOutputBlock = null;
  if (requestedReportOutput) {
    try {
      provenanceClean.assertNoPendingTransaction(requestedReportOutput);
    } catch (error) {
      if (!['unfinished_transaction', 'unsafe_output'].includes(error.code)) throw error;
      reportOutputBlock = error;
    }
    if (!reportOutputBlock) reportGuard = captureProvenanceOutputGuard(requestedReportOutput, targets);
  }
  const reportOutput = reportGuard?.path || requestedReportOutput;
  const report = await provenanceClean.cleanTargets(targets, {
    jobs: parsed.provenanceJobs,
    apply: parsed.provenanceApply,
    inPlace: parsed.provenanceInPlace,
    confirmInPlace: parsed.provenanceConfirmInPlace,
    provider: parsed.provenanceProvider,
    requireProvider: parsed.provenanceRequireProvider,
    reportOutput,
    reportOutputBlock,
    beforeCommit: reportGuard
      ? () => revalidateProvenanceOutputGuard(reportGuard, targets)
      : null,
  });
  const unsafeReportPlan = report.errors.some((error) => error.code === 'unfinished_transaction'
    || (error.code === 'unsafe_output' && /Planned report|artifacts alias|report output|reserved for in-place/i.test(error.message)));
  let writtenToFile = false;
  if (reportGuard && !unsafeReportPlan) {
    const aliases = [
      ...targets,
      ...report.outputs.flatMap((output) => [output.path, output.backup].filter(Boolean)),
    ];
    try {
      provenanceClean.assertNoPendingTransaction(reportGuard.path);
      atomicWriteFileSync(reportGuard.path, provenanceAudit.serializeReport(report, parsed.provenanceFormat), {
        noClobber: !reportGuard.existing,
        beforePublish: () => {
          provenanceClean.assertNoPendingTransaction(reportGuard.path);
          revalidateProvenanceOutputGuard(reportGuard, aliases);
        },
      });
      writtenToFile = true;
    } catch (error) {
      if (error.code !== 'unfinished_transaction') throw error;
      report.errors.push({ code: error.code, message: error.message, exitCode: error.exitCode });
      report.recoveryPaths.push(...error.recoveryPaths);
      report.status = 'error';
      report.recommendedExitCode = error.exitCode;
    }
  }
  if (!writtenToFile) process.stdout.write(provenanceAudit.serializeReport(report, parsed.provenanceFormat));
  process.exitCode = report.recommendedExitCode;
  return report;
}

function resolveInstallRequest(parsed, detectedRuntimeKeys, { isTTY }) {
  const hasRuntimeDirective = parsed.runtimeKeys.length > 0 || parsed.installDetected;
  const hasModifierOverrides = parsed.isGlobal !== null || parsed.developerMode !== null;

  if (!isTTY && !hasRuntimeDirective) {
    return {
      action: 'usage_error',
      message: 'Non-interactive use requires --runtimes <list> or --detected.',
    };
  }

  if (parsed.silent && !hasRuntimeDirective) {
    return {
      action: 'usage_error',
      message: 'Silent installs require --runtimes <list>, --runtime <key>, or --detected.',
    };
  }
  if (parsed.installJson && !hasRuntimeDirective) {
    throw new Error('Install with --json requires --runtime, --runtimes, or --detected.');
  }

  if (hasRuntimeDirective) {
    return {
      action: 'install',
      runtimeKeys: parsed.runtimeKeys.length > 0
        ? parsed.runtimeKeys
        : detectedRuntimeKeys,
      isGlobal: parsed.isGlobal ?? true,
      developerMode: parsed.developerMode ?? false,
      silent: parsed.silent,
      installMode: 'non-interactive',
      profile: parsed.installProfileExplicit ? parsed.installProfile : undefined,
      profileExplicit: parsed.installProfileExplicit,
      dryRun: parsed.installDryRun,
      json: parsed.installJson,
      t3: parsed.t3,
    };
  }

  return {
    action: 'interactive',
    isGlobal: parsed.isGlobal,
    developerMode: parsed.developerMode,
    hasModifierOverrides,
    profile: parsed.installProfileExplicit ? parsed.installProfile : undefined,
    profileExplicit: parsed.installProfileExplicit,
    dryRun: parsed.installDryRun,
    json: parsed.installJson,
  };
}

function ask(rl, question) {
  return new Promise((resolve) => rl.question(question, resolve));
}

function requireSupportedNode() {
  const major = Number.parseInt(process.versions.node.split('.')[0], 10);
  if (!Number.isInteger(major) || major < MIN_NODE_MAJOR) {
    console.error(c('red', `Scriveno's installer requires Node.js >=20.0.0. You are running ${process.versions.node}.`));
    console.error(c('dim', 'See the repository README for the full runtime support matrix and current installer guidance.'));
    process.exit(1);
  }
}

function copyDir(src, dest) {
  if (!fs.existsSync(src)) return 0;
  fs.mkdirSync(dest, { recursive: true });
  let count = 0;
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      count += copyDir(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
      count++;
    }
  }
  return count;
}

function sha256File(filePath) {
  try {
    const buf = fs.readFileSync(filePath);
    return crypto.createHash('sha256').update(buf).digest('hex');
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
}

function copyDirWithPreservation(src, dest, options = {}) {
  const timestamp = options.timestamp || new Date().toISOString().replace(/[:.]/g, '-');
  const result = { fresh: 0, replaced: 0, backedUp: 0 };
  if (!fs.existsSync(src)) return result;
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      const sub = copyDirWithPreservation(srcPath, destPath, { ...options, timestamp });
      result.fresh += sub.fresh;
      result.replaced += sub.replaced;
      result.backedUp += sub.backedUp;
      continue;
    }
    // H-02 + M-01: use lstat on the destination so we can (a) detect
    // non-regular-file dests (symlinks, sockets, FIFOs) and refuse to hash
    // through them, and (b) route the final write through atomicWriteFileSync
    // so a crash mid-copy cannot leave destPath truncated.
    let destStat = null;
    try {
      destStat = fs.lstatSync(destPath);
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
    }

    // Read the source buffer once -- used for both hashing and the atomic write.
    const srcBuf = fs.readFileSync(srcPath);

    if (destStat === null) {
      // No existing dest -- fresh write.
      atomicWriteFileSync(destPath, srcBuf);
      result.fresh++;
      continue;
    }

    if (!destStat.isFile()) {
      // M-01: dest is a symlink / socket / directory-named-like-a-file /
      // anything non-regular. Treat it as "modified" and back it up before
      // installing the shipped template. Removing the non-regular entry via
      // rename preserves the user's data under a .backup.<timestamp> sibling.
      const backupPath = `${destPath}.backup.${timestamp}`;
      try {
        fs.renameSync(destPath, backupPath);
      } catch {
        // Fall back to unlink -- renameSync can fail across some boundaries.
        try { fs.unlinkSync(destPath); } catch { /* best effort */ }
      }
      atomicWriteFileSync(destPath, srcBuf);
      result.backedUp++;
      continue;
    }

    const destHash = sha256File(destPath);
    const srcHash = crypto.createHash('sha256').update(srcBuf).digest('hex');
    if (srcHash === destHash) {
      result.replaced++;
    } else {
      const backupPath = `${destPath}.backup.${timestamp}`;
      fs.renameSync(destPath, backupPath);
      atomicWriteFileSync(destPath, srcBuf);
      result.backedUp++;
    }
  }
  return result;
}

function readJsonIfExists(filePath) {
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

// I-01: tag ownership on schema entries and derive INSTALLER_OWNED_FIELDS from
// the schema so a future contributor cannot forget to classify a new field.
// Presentation preferences are user-owned and survive reinstalling a runtime.
const SETTINGS_SCHEMA = [
  { name: 'version', type: 'string', required: true, owned_by: 'installer' },
  { name: 'runtime', type: 'string', required: true, allow_empty: true, owned_by: 'installer' },
  { name: 'runtimes', type: 'array-of-string', required: true, owned_by: 'installer' },
  { name: 'scope', type: 'string', required: true, enum: ['global', 'project'], owned_by: 'installer' },
  { name: 'developer_mode', type: 'boolean', required: true, owned_by: 'user' },
  { name: 'presentation', type: 'string', required: false, enum: ['writer', 'editor', 'developer'], owned_by: 'user', advisory: true },
  { name: 'data_dir', type: 'string', required: true, owned_by: 'installer' },
  { name: 'install_mode', type: 'string', required: true, enum: ['interactive', 'non-interactive'], owned_by: 'installer' },
  { name: 'profile', type: 'string', required: false, enum: Object.keys(SURFACE_PROFILES), owned_by: 'installer' },
  { name: 'installed_at', type: 'string', required: true, owned_by: 'installer' },
];

const INSTALLER_OWNED_FIELDS = SETTINGS_SCHEMA
  .filter((f) => f.owned_by === 'installer')
  .map((f) => f.name);

function mergeSettings(existing, incoming, _schema = SETTINGS_SCHEMA) {
  const merged = { ...incoming };
  if (!existing || typeof existing !== 'object' || Array.isArray(existing)) return merged;
  for (const [key, value] of Object.entries(existing)) {
    if (INSTALLER_OWNED_FIELDS.includes(key)) continue;
    merged[key] = value;
  }
  return merged;
}

function migrateSettings(raw) {
  if (raw == null) return null;
  const out = { ...raw };
  if (!Object.prototype.hasOwnProperty.call(out, 'runtimes') || out.runtimes === undefined) {
    if (typeof out.runtime === 'string' && out.runtime.length > 0) {
      out.runtimes = [out.runtime];
    } else {
      out.runtimes = [];
    }
  }
  if (!Object.prototype.hasOwnProperty.call(out, 'scope') || out.scope === undefined) {
    out.scope = 'global';
  }
  if (!Object.prototype.hasOwnProperty.call(out, 'install_mode') || out.install_mode === undefined) {
    out.install_mode = 'interactive';
  }
  if (!Object.prototype.hasOwnProperty.call(out, 'profile') || out.profile === undefined) {
    out.profile = DEFAULT_SURFACE_PROFILE;
  }
  return out;
}

function describeActualType(value) {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return typeof value;
}

function validateSettings(settings) {
  const errors = [];
  if (settings === null || typeof settings !== 'object' || Array.isArray(settings)) {
    return {
      valid: false,
      errors: [`settings: expected object, received ${describeActualType(settings)}`],
    };
  }

  const schemaFieldNames = new Set(SETTINGS_SCHEMA.map((f) => f.name));
  let hardErrorCount = 0;

  for (const field of SETTINGS_SCHEMA) {
    const hasKey = Object.prototype.hasOwnProperty.call(settings, field.name);
    if (!hasKey) {
      if (field.required) {
        errors.push(`${field.name}: required field is missing`);
        hardErrorCount++;
      }
      continue;
    }
    const value = settings[field.name];
    const actual = describeActualType(value);

    if (field.advisory && !field.enum.includes(value)) {
      errors.push(`${field.name}: expected ${field.enum.join(', ')}. Using legacy mode preference (warning)`);
      continue;
    }

    if (field.type === 'string') {
      if (typeof value !== 'string') {
        errors.push(`${field.name}: expected string, received ${actual}`);
        hardErrorCount++;
        continue;
      }
      if (!field.allow_empty && value === '') {
        errors.push(`${field.name}: expected non-empty string, received empty string`);
        hardErrorCount++;
        continue;
      }
    } else if (field.type === 'boolean') {
      if (typeof value !== 'boolean') {
        errors.push(`${field.name}: expected boolean, received ${actual}`);
        hardErrorCount++;
        continue;
      }
    } else if (field.type === 'array-of-string') {
      if (!Array.isArray(value)) {
        errors.push(`${field.name}: expected array, received ${actual}`);
        hardErrorCount++;
        continue;
      }
      const badIdx = value.findIndex((el) => typeof el !== 'string');
      if (badIdx !== -1) {
        errors.push(`${field.name}: expected array of string, received ${describeActualType(value[badIdx])} at index ${badIdx}`);
        hardErrorCount++;
        continue;
      }
    }

    if (Array.isArray(field.enum) && !field.enum.includes(value)) {
      errors.push(`${field.name}: expected one of [${field.enum.join(', ')}], received ${value}`);
      hardErrorCount++;
    }
  }

  for (const key of Object.keys(settings)) {
    if (!schemaFieldNames.has(key)) {
      errors.push(`${key}: unknown field (warning)`);
    }
  }

  return { valid: hardErrorCount === 0, errors };
}

function readSettings(dataDir) {
  const settingsPath = path.join(dataDir, 'settings.json');
  const raw = readJsonIfExists(settingsPath);
  if (raw === null) {
    throw new Error(`settings.json not found at ${settingsPath}`);
  }
  const migrated = migrateSettings(raw);
  const result = validateSettings(migrated);
  if (!result.valid) {
    const hardErrors = result.errors.filter((e) => !/\(warning\)\s*$/.test(e));
    throw new Error(`Invalid settings: ${hardErrors.join('; ')}`);
  }
  return migrated;
}

function isScrivenoCodexSkillDir(skillDir) {
  const skillFile = path.join(skillDir, 'SKILL.md');
  if (!fs.existsSync(skillFile)) return false;
  const content = fs.readFileSync(skillFile, 'utf8');
  return content.includes('<codex_skill_adapter>')
    && content.includes("Execute Scriveno's `")
    && content.includes('Installed command file:');
}

function cleanCodexSkillDirs(skillsDir, currentSkillNames) {
  if (!fs.existsSync(skillsDir)) return 0;

  const manifestPath = path.join(skillsDir, '.scriveno-installed.json');
  const manifest = readJsonIfExists(manifestPath);
  const currentSkillSet = new Set(currentSkillNames);
  const knownScrivenoSkillNames = new Set(Array.isArray(manifest?.skills) ? manifest.skills : []);

  for (const entry of fs.readdirSync(skillsDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const skillDir = path.join(skillsDir, entry.name);
    if (isScrivenoCodexSkillDir(skillDir)) {
      knownScrivenoSkillNames.add(entry.name);
    }
  }

  let removed = 0;
  removePathIfExists(manifestPath);

  for (const skillName of knownScrivenoSkillNames) {
    if (!currentSkillSet.has(skillName)) {
      if (removePathIfExists(path.join(skillsDir, skillName))) {
        removed++;
      }
    }
  }

  for (const skillName of currentSkillNames) {
    if (removePathIfExists(path.join(skillsDir, skillName))) {
      removed++;
    }
  }

  return removed;
}

function writeCodexSkillManifest(skillsDir, skillNames) {
  const manifestPath = path.join(skillsDir, '.scriveno-installed.json');
  const manifest = {
    installer: 'scriveno',
    version: VERSION,
    skills: skillNames,
  };
  atomicWriteFileSync(manifestPath, JSON.stringify(manifest, null, 2));
}

function isScrivenoCodexAgentMetadataFile(filePath) {
  if (!fs.existsSync(filePath)) return false;
  const content = fs.readFileSync(filePath, 'utf8');
  return content.includes('developer_instructions = ') && (
    content.includes('# Drafter agent')
    || content.includes('# Voice checker agent')
    || content.includes('# Continuity checker agent')
    || content.includes('# Plan checker agent')
    || content.includes('# Researcher agent')
    || content.includes('# Translator agent')
  );
}

function cleanCodexAgentFiles(agentsDir, currentFileNames) {
  if (!fs.existsSync(agentsDir)) return 0;

  const manifestPath = path.join(agentsDir, '.scriveno-agents-installed.json');
  const manifest = readJsonIfExists(manifestPath);
  const currentFileSet = new Set(currentFileNames);
  const knownFileNames = new Set(Array.isArray(manifest?.files) ? manifest.files : []);

  for (const entry of fs.readdirSync(agentsDir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.toml')) continue;
    const filePath = path.join(agentsDir, entry.name);
    if (isScrivenoCodexAgentMetadataFile(filePath)) {
      knownFileNames.add(entry.name);
    }
  }

  removePathIfExists(manifestPath);

  let removed = 0;
  for (const fileName of knownFileNames) {
    if (!currentFileSet.has(fileName) && removePathIfExists(path.join(agentsDir, fileName))) {
      removed++;
    }
  }

  for (const fileName of currentFileNames) {
    if (removePathIfExists(path.join(agentsDir, fileName))) {
      removed++;
    }
  }

  return removed;
}

function writeCodexAgentManifest(agentsDir, fileNames) {
  const manifestPath = path.join(agentsDir, '.scriveno-agents-installed.json');
  const manifest = {
    installer: 'scriveno',
    version: VERSION,
    files: fileNames,
  };
  atomicWriteFileSync(manifestPath, JSON.stringify(manifest, null, 2));
}

async function main() {
  const parsed = parseArgs(process.argv.slice(2));
  if (parsed.showHelp) {
    printHelp();
    return;
  }
  if (parsed.showVersion) {
    console.log(VERSION);
    return;
  }

  const scope = parsed.isGlobal === null ? undefined : parsed.isGlobal ? 'global' : 'project';
  if (parsed.command === 'status') {
    runStatus({
      projectRoot: parsed.statusProjectRoot,
      trigger: parsed.statusTrigger,
      capabilities: parsed.capabilities,
      runtimeKeys: parsed.runtimeKeys,
      json: parsed.statusJson,
      applySafe: parsed.statusApplySafe,
      scope: parsed.t3 ? scope : undefined,
      t3: parsed.t3,
    });
    return;
  }

  if (parsed.command === 'first-run') {
    runFirstRun({
      projectRoot: parsed.statusProjectRoot,
      runtimeKeys: parsed.runtimeKeys,
      json: parsed.statusJson,
      scope: parsed.t3 ? scope : undefined,
      t3: parsed.t3,
    });
    return;
  }

  const auditOptions = {
    projectRoot: parsed.statusProjectRoot,
    runtimeKeys: parsed.runtimeKeys,
    scope,
    json: parsed.auditJson,
    t3: parsed.t3,
  };
  if (parsed.command === 'sync') {
    if (parsed.syncRepair) {
      const result = runRuntimeRepair({
        ...auditOptions,
        apply: parsed.syncRepairApply,
        profile: parsed.installProfileExplicit ? parsed.installProfile : undefined,
      });
      if (result.blocked.length || (result.smoke && !result.smoke.ok)) process.exitCode = 1;
    } else {
      runSyncCheck(auditOptions);
    }
    return;
  }

  if (parsed.command === 'smoke') {
    if (!runRuntimeSmoke(auditOptions).ok) process.exitCode = 1;
    return;
  }

  if (parsed.command === 'agents') {
    runAgentAvailability(auditOptions);
    return;
  }

  if (parsed.command === 'routes') {
    runRouteAudit({ json: parsed.auditJson });
    return;
  }

  if (parsed.command === 'provenance-check') {
    await runProvenanceCheck(parsed);
    return;
  }

  if (parsed.command === 'provenance-clean') {
    await runProvenanceClean(parsed);
    return;
  }

  const detectedRuntimeKeys = Object.entries(RUNTIMES).filter(([, runtime]) => runtime.detect()).map(([key]) => key);
  if (parsed.command === 'surface') {
    runSurface(parsed, detectedRuntimeKeys);
    return;
  }

  const installRequest = resolveInstallRequest(parsed, detectedRuntimeKeys, { isTTY: Boolean(process.stdin.isTTY) });

  if (installRequest.action === 'usage_error') {
    printHelp();
    console.log(c('yellow', `\n${installRequest.message}`));
    process.exitCode = 1;
    return;
  }

  if (installRequest.action === 'install') {
    runInstall(installRequest);
    return;
  }

  console.log(BANNER);
  console.log(RUNTIME_SUPPORT_NOTE + '\n');

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const runtimeKeys = [...Object.keys(RUNTIMES), T3_SELECTOR];

  console.log(c('bold', 'Which app do you write in?'));
  runtimeKeys.forEach((key, i) => {
    const label = key === T3_SELECTOR ? 'T3 Code (choose provider)' : RUNTIMES[key].label;
    const badge = detectedRuntimeKeys.includes(key) ? c('green', ' (detected)') : '';
    console.log(`  ${c('cyan', (i + 1) + '.')} ${label}${badge}`);
  });

  const runtimeChoice = await ask(rl, `\n${c('dim', 'Choice [1]: ')}`);
  const parsedRuntimeChoice = Number.parseInt((runtimeChoice || '1').trim(), 10);
  const validRuntimeChoice = Number.isInteger(parsedRuntimeChoice)
    && parsedRuntimeChoice >= 1
    && parsedRuntimeChoice <= runtimeKeys.length;
  if ((runtimeChoice || '').trim() && !validRuntimeChoice) {
    console.log(c('yellow', `Invalid choice "${runtimeChoice.trim()}". Defaulting to 1 (${RUNTIMES[runtimeKeys[0]].label}).`));
  }
  let runtimeKey = runtimeKeys[validRuntimeChoice ? parsedRuntimeChoice - 1 : 0];
  let t3;
  if (runtimeKey === T3_SELECTOR) {
    console.log('\n' + c('bold', 'Select the provider used in your T3 Code session'));
    T3_PROVIDERS.forEach((key, index) => console.log(`  ${index + 1}. ${RUNTIMES[key].label}${index === 0 ? ' (default)' : ''}`));
    const choice = (await ask(rl, '\nChoice [1] ')).trim();
    if (choice && !/^[1-3]$/.test(choice)) {
      rl.close();
      throw new Error('Choose 1, 2, or 3 for the T3 Code provider.');
    }
    runtimeKey = T3_PROVIDERS[Number(choice || '1') - 1];
    t3 = { provider: runtimeKey, defaulted: !choice };
  }
  const runtime = RUNTIMES[runtimeKey];

  let isGlobal;
  if (installRequest.isGlobal !== null) {
    isGlobal = installRequest.isGlobal;
    console.log('\n' + c('bold', 'Install scope:'));
    console.log(`  ${c('green', 'OK')} Preset via CLI flag: ${isGlobal ? 'Global' : 'Project'}`);
  } else {
    console.log('\n' + c('bold', 'Install scope:'));
    console.log(`  ${c('cyan', '1.')} Global -- available in all your projects`);
    console.log(`  ${c('cyan', '2.')} Project -- just this directory`);
    if (runtime.type === 'guided-mcp') {
      console.log(c('dim', '  Note: Perplexity Desktop connectors still point at specific project paths even when you choose Global scope.'));
    }
    const scopeChoice = await ask(rl, `\n${c('dim', 'Choice [1]: ')}`);
    isGlobal = (scopeChoice || '1').trim() === '1';
  }

  let developerMode;
  if (installRequest.developerMode !== null) {
    developerMode = installRequest.developerMode;
    console.log('\n' + c('bold', 'Mode:'));
    console.log(`  ${c('green', 'OK')} Preset via CLI flag: ${developerMode ? 'Developer mode' : 'Writer mode'}`);
  } else {
    console.log('\n' + c('bold', 'Mode:'));
    console.log(`  ${c('cyan', '1.')} ${c('bold', 'Writer mode')} -- git terminology hidden, friendly errors (default for non-developers)`);
    console.log(`  ${c('cyan', '2.')} ${c('bold', 'Developer mode')} -- full git access, technical output`);
    const modeChoice = await ask(rl, `\n${c('dim', 'Choice [1]: ')}`);
    developerMode = (modeChoice || '1').trim() === '2';
  }

  const profile = installRequest.profile;
  if (installRequest.profileExplicit) {
    console.log('\n' + c('bold', 'Command profile:'));
    console.log(`  ${c('green', 'OK')} Preset via CLI flag: ${profile}`);
  } else {
    console.log(c('dim', '\nFresh installs start with core commands. Updates retain their profile.'));
    console.log(c('dim', 'Use scriveno surface list to see profiles or pass --profile when installing.'));
  }
  rl.close();

  runInstall({
    runtimeKeys: [runtimeKey],
    isGlobal,
    developerMode,
    silent: false,
    detectedRuntimeKeys,
    installMode: 'interactive',
    profile,
    dryRun: installRequest.dryRun,
    json: installRequest.json,
    t3,
  });
}

function installCommandRuntime(runtime, isGlobal, log, profile = DEFAULT_SURFACE_PROFILE, transform = null) {
  const commandsDir = isGlobal ? runtime.commands_dir_global : path.resolve(runtime.commands_dir_project);
  const agentsDir = isGlobal ? runtime.agents_dir_global : path.resolve(runtime.agents_dir_project);
  const commandsRoot = path.join(PKG_ROOT, 'commands', 'scr');
  const commandEntries = collectInstallCommandEntries(profile);
  const removedCommandFiles = cleanMirroredFiles(commandsRoot, commandsDir);
  const removedAgentFiles = cleanMirroredFiles(path.join(PKG_ROOT, 'agents'), agentsDir);
  const commandCount = writeProfileCommandFiles(commandsRoot, commandsDir, commandEntries, transform);
  writeSurfaceProfileMarker(commandsDir, profile);
  const agentCount = copyDir(path.join(PKG_ROOT, 'agents'), agentsDir);
  log(`  ${c('green', 'OK')} ${runtime.label}: ${commandCount} command files (${normalizeSurfaceProfile(profile)} profile) -> ${c('dim', commandsDir)}${removedCommandFiles ? c('dim', ` (cleaned ${removedCommandFiles} stale files)`) : ''}`);
  log(`  ${c('green', 'OK')} ${runtime.label}: ${agentCount} agent prompts -> ${c('dim', agentsDir)}${removedAgentFiles ? c('dim', ` (cleaned ${removedAgentFiles} stale files)`) : ''}`);
}

function installClaudeCommandRuntime(runtime, isGlobal, log, profile = DEFAULT_SURFACE_PROFILE) {
  const commandsDir = isGlobal ? runtime.commands_dir_global : path.resolve(runtime.commands_dir_project);
  const agentsDir = isGlobal ? runtime.agents_dir_global : path.resolve(runtime.agents_dir_project);
  const commandsRoot = path.join(PKG_ROOT, 'commands', 'scr');
  const commandEntries = collectInstallCommandEntries(profile);
  const fileNames = commandEntries.map((entry) => commandEntryToFlatCommandFileName(entry));

  fs.mkdirSync(commandsDir, { recursive: true });
  const removedCommandFiles = cleanFlatCommandFiles(commandsDir, fileNames, ['scr']);
  const removedAgentFiles = cleanMirroredFiles(path.join(PKG_ROOT, 'agents'), agentsDir);

  for (const entry of commandEntries) {
    const sourcePath = path.join(commandsRoot, entry.relativePath);
    const sourceContent = fs.readFileSync(sourcePath, 'utf8');
    const fileName = commandEntryToFlatCommandFileName(entry);
    const targetPath = path.join(commandsDir, fileName);
    const sourceWithContract = commandContracts.prepareRuntimeCommand(sourceContent, entry.commandRef);
    const installedContent = generateClaudeCommandContent(entry, sourceWithContract, isGlobal, profile);
    atomicWriteFileSync(targetPath, installedContent);
  }

  writeInstalledCommandManifest(commandsDir, 'claude-code', fileNames);
  writeSurfaceProfileMarker(commandsDir, profile);
  const agentCount = copyDir(path.join(PKG_ROOT, 'agents'), agentsDir);

  log(`  ${c('green', 'OK')} ${runtime.label}: ${commandEntries.length} /scr-* command files (${normalizeSurfaceProfile(profile)} profile) -> ${c('dim', commandsDir)}${removedCommandFiles ? c('dim', ` (cleaned ${removedCommandFiles} stale items)`) : ''}`);
  log(`  ${c('green', 'OK')} ${runtime.label}: ${agentCount} agent prompts -> ${c('dim', agentsDir)}${removedAgentFiles ? c('dim', ` (cleaned ${removedAgentFiles} stale files)`) : ''}`);
}

function installManifestSkillRuntime(runtime, isGlobal, log, profile = DEFAULT_SURFACE_PROFILE) {
  const skillsDir = isGlobal ? runtime.skills_dir_global : path.resolve(runtime.skills_dir_project);
  const commandsRoot = path.join(PKG_ROOT, 'commands', 'scr');
  const commandEntries = collectInstallCommandEntries(profile);
  const manifest = generateSkillManifest(path.join(PKG_ROOT, 'data', 'CONSTRAINTS.json'), profile);
  fs.mkdirSync(skillsDir, { recursive: true });
  removePathIfExists(path.join(skillsDir, 'SKILL.md'));
  const commandsTarget = path.join(skillsDir, 'commands', 'scr');
  const agentsTarget = path.join(skillsDir, 'agents');
  cleanMirroredFiles(commandsRoot, commandsTarget);
  cleanMirroredFiles(path.join(PKG_ROOT, 'agents'), agentsTarget);
  atomicWriteFileSync(path.join(skillsDir, 'SKILL.md'), manifest);
  const commandCount = writeProfileCommandFiles(commandsRoot, commandsTarget, commandEntries);
  writeSurfaceProfileMarker(skillsDir, profile);
  const agentCount = copyDir(path.join(PKG_ROOT, 'agents'), agentsTarget);
  log(`  ${c('green', 'OK')} ${runtime.label}: SKILL.md manifest -> ${c('dim', path.join(skillsDir, 'SKILL.md'))}`);
  log(`  ${c('green', 'OK')} ${runtime.label}: ${commandCount} command files (${normalizeSurfaceProfile(profile)} profile) -> ${c('dim', commandsTarget)}`);
  log(`  ${c('green', 'OK')} ${runtime.label}: ${agentCount} agent prompts -> ${c('dim', agentsTarget)}`);
}

function installCodexAgentsWithMetadata(agentsDir) {
  const agentEntries = collectAgentEntries(path.join(PKG_ROOT, 'agents'));
  const currentFileNames = agentEntries.flatMap((entry) => [entry.relativePath, entry.metadataFileName]);

  fs.mkdirSync(agentsDir, { recursive: true });
  const removed = cleanCodexAgentFiles(agentsDir, currentFileNames);

  for (const entry of agentEntries) {
    atomicWriteFileSync(path.join(agentsDir, entry.relativePath), entry.content);
    atomicWriteFileSync(path.join(agentsDir, entry.metadataFileName), generateCodexAgentMetadata(entry));
  }
  writeCodexAgentManifest(agentsDir, currentFileNames);

  return {
    agentCount: agentEntries.length,
    metadataCount: agentEntries.length,
    removed,
  };
}

function installCodexRuntime(runtime, isGlobal, log, profile = DEFAULT_SURFACE_PROFILE) {
  const skillsDir = isGlobal ? runtime.skills_dir_global : path.resolve(runtime.skills_dir_project);
  const commandsDir = isGlobal ? runtime.commands_dir_global : path.resolve(runtime.commands_dir_project);
  const agentsDir = isGlobal ? runtime.agents_dir_global : path.resolve(runtime.agents_dir_project);
  const sourceCommandsRoot = path.join(PKG_ROOT, 'commands', 'scr');
  const commandEntries = collectInstallCommandEntries(profile);
  const skillNames = commandEntries.map((entry) => entry.skillName);

  const removedCommandFiles = cleanMirroredFiles(sourceCommandsRoot, commandsDir);
  fs.mkdirSync(skillsDir, { recursive: true });
  const removedSkillDirs = cleanCodexSkillDirs(skillsDir, skillNames);

  // NOTE: `collectCommandEntries` returns .md files only, and the authoritative
  // `commands/scr/**` tree is .md-only today. No non-.md assets need mirroring.
  // Rewrite each command file individually for the Codex invocation surface
  // ($scr-*) using atomicWriteFileSync (Phase 23). Re-reading the pristine
  // source on every run means the install marker is inserted once against
  // clean content -- not on top of a previously-marked installed file -- so
  // re-runs are idempotent (single marker, current prose rewrite).
  let commandCount = 0;
  commandCount = writeProfileCommandFiles(sourceCommandsRoot, commandsDir, commandEntries, generateCodexCommandContent);
  writeSurfaceProfileMarker(commandsDir, profile);

  const agentInstall = installCodexAgentsWithMetadata(agentsDir);

  for (const entry of commandEntries) {
    const skillDir = path.join(skillsDir, entry.skillName);
    fs.mkdirSync(skillDir, { recursive: true });
    const commandPath = path.relative(skillDir, path.join(commandsDir, entry.relativePath)).split(path.sep).join('/');
    atomicWriteFileSync(path.join(skillDir, 'SKILL.md'), generateCodexSkill(entry, commandPath));
  }
  writeCodexSkillManifest(skillsDir, skillNames);
  writeSurfaceProfileMarker(skillsDir, profile);

  log(`  ${c('green', 'OK')} ${runtime.label}: ${commandEntries.length} \$scr-* skills (${normalizeSurfaceProfile(profile)} profile) -> ${c('dim', skillsDir)}${removedSkillDirs ? c('dim', ` (cleaned ${removedSkillDirs} stale dirs)`) : ''}`);
  log(`  ${c('green', 'OK')} ${runtime.label}: ${commandCount} command files -> ${c('dim', commandsDir)}${removedCommandFiles ? c('dim', ` (cleaned ${removedCommandFiles} stale files)`) : ''}`);
  log(`  ${c('green', 'OK')} ${runtime.label}: ${agentInstall.agentCount} agent prompts + ${agentInstall.metadataCount} metadata files -> ${c('dim', agentsDir)}${agentInstall.removed ? c('dim', ` (cleaned ${agentInstall.removed} stale files)`) : ''}`);
}

function installGuidedRuntime(runtime, isGlobal, dataDir, log, profile = DEFAULT_SURFACE_PROFILE, target = {}) {
  const guideDir = isGlobal ? runtime.guide_dir_global : path.resolve(runtime.guide_dir_project);
  const currentProjectDir = target.projectRoot || path.resolve('.');
  const setupGuide = generatePerplexitySetupGuide({
    isGlobal,
    guideDir: target.guide || guideDir,
    dataDir,
    currentProjectDir,
  });
  const connectorCommand = isGlobal
    ? buildFilesystemMcpCommand(['/absolute/path/to/project', dataDir])
    : buildFilesystemMcpCommand([currentProjectDir, dataDir]);
  const currentProjectCommand = buildFilesystemMcpCommand([currentProjectDir, dataDir]);

  removePathIfExists(guideDir);
  fs.mkdirSync(guideDir, { recursive: true });
  atomicWriteFileSync(path.join(guideDir, 'SETUP.md'), setupGuide);
  atomicWriteFileSync(path.join(guideDir, 'connector-command.txt'), connectorCommand + '\n');
  atomicWriteFileSync(path.join(guideDir, 'connector-command.current-project.txt'), currentProjectCommand + '\n');
  writeSurfaceProfileMarker(guideDir, profile);

  log(`  ${c('green', 'OK')} ${runtime.label}: setup guide -> ${c('dim', path.join(guideDir, 'SETUP.md'))}`);
  log(`  ${c('green', 'OK')} ${runtime.label}: connector recipe -> ${c('dim', path.join(guideDir, 'connector-command.txt'))}`);
}

function writeSharedAssets(dataDir, runtimeKeys, isGlobal, developerMode, installMode, log, profile = DEFAULT_SURFACE_PROFILE,
  settingsDataDir = dataDir) {
  fs.mkdirSync(path.join(dataDir, 'templates'), { recursive: true });
  fs.mkdirSync(path.join(dataDir, 'data'), { recursive: true });
  fs.mkdirSync(path.join(dataDir, 'lib'), { recursive: true });
  fs.mkdirSync(path.join(dataDir, 'docs'), { recursive: true });
  const templateResult = copyDirWithPreservation(path.join(PKG_ROOT, 'templates'), path.join(dataDir, 'templates'));
  const dataResult = copyDirWithPreservation(path.join(PKG_ROOT, 'data'), path.join(dataDir, 'data'));
  const libResult = copyDirWithPreservation(path.join(PKG_ROOT, 'lib'), path.join(dataDir, 'lib'));
  const docsResult = copyDirWithPreservation(path.join(PKG_ROOT, 'docs'), path.join(dataDir, 'docs'));
  const sum = (r) => r.fresh + r.replaced + r.backedUp;
  log(`  ${c('green', 'OK')} ${sum(templateResult)} templates + ${sum(dataResult)} data files + ${sum(libResult)} lib files + ${sum(docsResult)} docs -> ${c('dim', dataDir)}`);
  const totalBackedUp = templateResult.backedUp + dataResult.backedUp + libResult.backedUp + docsResult.backedUp;
  if (totalBackedUp > 0) {
    log(`  ${c('yellow', 'i')} Preserved ${totalBackedUp} user-modified file(s) as .backup.<timestamp>`);
  }

  const settingsPath = path.join(dataDir, 'settings.json');
  // M-04: run migrate + validate on the existing file before merging so
  // hand-edited / schema-invalid / stale-format settings do not silently
  // propagate user-owned junk across installs. On invalid, back up the file
  // to `settings.json.invalid.<timestamp>` and fall back to a clean merge
  // (i.e. drop the unusable existing).
  const rawExistingSettings = readJsonIfExists(settingsPath);
  let existingSettings = null;
  if (rawExistingSettings !== null) {
    const migrated = migrateSettings(rawExistingSettings);
    const validation = validateSettings(migrated);
    if (validation.valid) {
      existingSettings = migrated;
    } else {
      const ts = new Date().toISOString().replace(/[:.]/g, '-');
      const invalidPath = `${settingsPath}.invalid.${ts}`;
      try {
        fs.renameSync(settingsPath, invalidPath);
        log(`  ${c('yellow', 'i')} Existing settings.json was invalid; preserved as ${c('dim', invalidPath)}`);
      } catch {
        // If rename fails, we still proceed with a fresh merge below.
      }
      existingSettings = null;
    }
  }
  const incomingSettings = {
    version: VERSION,
    runtime: runtimeKeys[0],
    runtimes: runtimeKeys,
    scope: isGlobal ? 'global' : 'project',
    developer_mode: developerMode,
    data_dir: settingsDataDir,
    install_mode: installMode,
    profile: normalizeSurfaceProfile(profile),
    installed_at: new Date().toISOString(),
  };
  const mergedSettings = mergeSettings(existingSettings, incomingSettings);
  const installFieldsUnchanged = existingSettings?.installed_at && INSTALLER_OWNED_FIELDS
    .filter((key) => key !== 'installed_at')
    .every((key) => JSON.stringify(mergedSettings[key]) === JSON.stringify(existingSettings[key]));
  const sharedFilesUnchanged = [templateResult, dataResult, libResult, docsResult]
    .every(({ fresh, backedUp }) => !fresh && !backedUp);
  if (installFieldsUnchanged && sharedFilesUnchanged) mergedSettings.installed_at = existingSettings.installed_at;
  const settingsContent = JSON.stringify(mergedSettings, null, 2);
  if (!fs.existsSync(settingsPath) || fs.readFileSync(settingsPath, 'utf8') !== settingsContent) {
    atomicWriteFileSync(settingsPath, settingsContent);
  }
  log(`  ${c('green', 'OK')} settings.json -> ${c('dim', settingsPath)}`);
}

function printNextSteps(runtimeKeys, t3) {
  console.log('\n' + c('bold', 'Next steps:'));
  let step = 1;
  if (t3) {
    console.log(formatT3Next(t3));
    runtimeKeys = runtimeKeys.filter(key => key !== t3.provider);
  }
  if (runtimeKeys.includes('codex')) {
    console.log(`  ${c('cyan', `${step}.`)} In Codex, use ${c('bold', '$scriveno')} to describe what you want to do`);
    step++;
    console.log(`  ${c('cyan', `${step}.`)} Start with ${c('bold', '$scr-new-work')} or ${c('bold', '$scr-demo')}`);
    step++;
  }
  if (runtimeKeys.includes('claude-code')) {
    console.log(`  ${c('cyan', `${step}.`)} In Claude Code, use ${c('bold', '/scriveno')} to describe what you want to do`);
    step++;
  }
  if (runtimeKeys.includes('opencode')) {
    console.log(`  ${c('cyan', `${step}.`)} In OpenCode, run ${c('bold', '/scr/help')}`);
    step++;
  }
  if (runtimeKeys.some((key) => !['codex', 'claude-code', 'opencode'].includes(key) && RUNTIMES[key].type !== 'guided-mcp')) {
    console.log(`  ${c('cyan', `${step}.`)} In another command-directory runtime, run ${c('bold', '/scr:help')}`);
    step++;
  }
  if (runtimeKeys.includes('perplexity-desktop')) {
    console.log(`  ${c('cyan', `${step}.`)} Open the generated Perplexity Desktop setup guide and add the connector recipe`);
  }
  console.log('\n' + c('dim', `Docs: ${DOCS_URL}\n`));
}

function collectTargetDirsForSweep(runtimeKeys, isGlobal, dataDir) {
  const dirs = new Set([dataDir]);
  for (const runtimeKey of runtimeKeys) {
    const runtime = RUNTIMES[runtimeKey];
    if (!runtime) continue;
    const resolve = (g, p) => isGlobal ? g : (p ? path.resolve(p) : null);
    if (runtime.commands_dir_global || runtime.commands_dir_project) {
      const d = resolve(runtime.commands_dir_global, runtime.commands_dir_project);
      if (d) dirs.add(d);
    }
    if (runtime.skills_dir_global || runtime.skills_dir_project) {
      const d = resolve(runtime.skills_dir_global, runtime.skills_dir_project);
      if (d) dirs.add(d);
    }
    if (runtime.agents_dir_global || runtime.agents_dir_project) {
      const d = resolve(runtime.agents_dir_global, runtime.agents_dir_project);
      if (d) dirs.add(d);
    }
    if (runtime.guide_dir_global || runtime.guide_dir_project) {
      const d = resolve(runtime.guide_dir_global, runtime.guide_dir_project);
      if (d) dirs.add(d);
    }
  }
  return Array.from(dirs);
}

function runtimeInstallTargets(runtimeKey, runtime, isGlobal) {
  const resolve = (globalPath, projectPath) => isGlobal ? globalPath : (projectPath ? path.resolve(projectPath) : null);
  return {
    runtime: runtimeKey,
    label: runtime.label,
    type: runtime.type,
    commandsDir: resolve(runtime.commands_dir_global, runtime.commands_dir_project),
    skillsDir: resolve(runtime.skills_dir_global, runtime.skills_dir_project),
    agentsDir: resolve(runtime.agents_dir_global, runtime.agents_dir_project),
    guideDir: resolve(runtime.guide_dir_global, runtime.guide_dir_project),
  };
}

function buildInstallDryRun({
  runtimeKeys, isGlobal, developerMode, installMode, profile = DEFAULT_FRESH_INSTALL_PROFILE,
  profiles = Object.fromEntries(runtimeKeys.map((key) => [key, profile])),
  t3,
}) {
  const resolvedProfile = normalizeSurfaceProfile(profile);
  const dataDir = isGlobal ? path.join(os.homedir(), '.scriveno') : path.resolve('.scriveno');
  const commandEntries = collectInstallCommandEntries(resolvedProfile);
  const profileSummary = surfaceProfileSummary(resolvedProfile);
  const agentCount = collectAgentEntries(path.join(PKG_ROOT, 'agents')).length;
  const sharedAssets = {
    templates: listRelativeFiles(path.join(PKG_ROOT, 'templates')).length,
    data: listRelativeFiles(path.join(PKG_ROOT, 'data')).length,
    lib: listRelativeFiles(path.join(PKG_ROOT, 'lib')).length,
    docs: listRelativeFiles(path.join(PKG_ROOT, 'docs')).length,
  };

  return {
    version: VERSION,
    profile: resolvedProfile,
    profiles,
    profileLabel: profileSummary.label,
    profileDescription: profileSummary.description,
    registeredCommands: profileSummary.commandCount,
    commandFiles: commandEntries.length,
    agentPrompts: agentCount,
    scope: isGlobal ? 'global' : 'project',
    mode: developerMode ? 'developer' : 'writer',
    installMode,
    dataDir,
    sharedAssets,
    targets: runtimeKeys.map((runtimeKey) => {
      const runtime = RUNTIMES[runtimeKey];
      if (!runtime) throw new Error(`Unknown runtime "${runtimeKey}"`);
      return runtimeInstallTargets(runtimeKey, runtime, isGlobal);
    }),
    ...(t3 && { t3 }),
    writes: false,
  };
}

function formatInstallDryRunReport(plan) {
  const lines = [
    'Scriveno install dry run',
    `Version: ${plan.version}`,
    `Profile: ${plan.profile} (${plan.profileLabel})`,
    `Scope: ${plan.scope}`,
    `Mode: ${plan.mode}`,
    `Command files selected: ${plan.commandFiles}`,
    `Registered command entries selected: ${plan.registeredCommands}`,
    `Agent prompts selected: ${plan.agentPrompts}`,
    `Shared assets: ${plan.sharedAssets.templates} templates, ${plan.sharedAssets.data} data files, ${plan.sharedAssets.lib} lib files, ${plan.sharedAssets.docs} docs`,
    `Data directory: ${plan.dataDir}`,
    '',
    'Runtime targets:',
  ];
  for (const target of plan.targets) {
    lines.push(`- ${target.label} (${target.runtime}, ${plan.profiles[target.runtime]} profile)`);
    if (target.commandsDir) lines.push(`  commands: ${target.commandsDir}`);
    if (target.skillsDir) lines.push(`  skills: ${target.skillsDir}`);
    if (target.agentsDir) lines.push(`  agents: ${target.agentsDir}`);
    if (target.guideDir) lines.push(`  guide: ${target.guideDir}`);
  }
  lines.push('');
  if (plan.t3) lines.push(formatT3Next(plan.t3), '');
  lines.push('No files were written.');
  return lines.join('\n');
}

function renderConversationAlias(entry, runtime) {
  const codex = runtime === 'codex';
  const alias = codex ? '$scriveno' : '/scriveno';
  const router = codex ? '$scr-do' : '/scr-do';
  const invocation = codex ? 'Forward the arguments following this skill mention.' : 'Forward the arguments from `$ARGUMENTS`.';
  const commandFile = path.relative(path.dirname(entry.file), entry.target).split(path.sep).join('/');
  return `---
${codex ? 'name: "scriveno"\n' : ''}description: Describe what you want to do with Scriveno in ordinary language.
${codex ? '' : 'argument-hint: "[what you want to do]"\n'}---

# Scriveno

Execute Scriveno's \`/scr:do\` command by following the installed \`${router}\` instructions.

Installed command file: ${commandFile}

Resolve this path from the directory containing the installed \`${alias}\` entry. ${invocation}
`;
}

function renderRuntimeInstall(paths, profile, projectRoot) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scriveno-runtime-stage-'));
  try {
    const key = paths.runtimeKey;
    const stage = runtimeSurfacePaths(key, dir, paths.scope);
    const runtime = { ...RUNTIMES[key] };
    for (const role of ['commands', 'agents', 'skills', 'guide']) {
      if (stage[role]) runtime[`${role}_dir_${paths.scope}`] = stage[role];
    }
    const isGlobal = paths.scope === 'global';
    const discardLog = () => {};
    if (key === 'codex') installCodexRuntime(runtime, isGlobal, discardLog, profile);
    else if (runtime.command_layout === 'flat-prefixed') installClaudeCommandRuntime(runtime, isGlobal, discardLog, profile);
    else if (runtime.type === 'skills') installManifestSkillRuntime(runtime, isGlobal, discardLog, profile);
    else if (runtime.type === 'guided-mcp') {
      installGuidedRuntime(runtime, isGlobal, path.join(paths.root, '.scriveno'), discardLog, profile, {
        guide: paths.guide,
        projectRoot,
      });
    } else {
      const transform = key === 'opencode' ? (entry, content) => generateOpenCodeCommandContent(entry, content, isGlobal, profile) : null;
      installCommandRuntime(runtime, isGlobal, discardLog, profile, transform);
    }
    const files = new Map();
    const digests = {};
    for (const entry of runtimeFileEntries(stage, resolveProfileCommandKeys(profile), AGENT_NAMES)) {
      if (entry.kind === 'alias') atomicWriteFileSync(entry.file, renderConversationAlias(entry, key));
      const record = scopedFile(dir, entry.file);
      if (record.state !== 'present') throw new Error(`Installer did not render ${entry.key}`);
      files.set(entry.key, record.content);
      digests[entry.key] = record.digest;
    }
    for (const markerDir of paths.markerDirs) {
      const relative = path.relative(paths.root, path.join(markerDir, PROFILE_MARKER)).split(path.sep).join('/');
      files.set(relative, Buffer.from(`${profile}\n`));
    }
    const manifestKey = path.relative(paths.root, path.join(paths.manifestDir, RUNTIME_MANIFEST)).split(path.sep).join('/');
    files.set(manifestKey, Buffer.from(JSON.stringify({
      installer: 'scriveno', schema: 1, runtime: key, profile, files: digests,
    }, null, 2)));
    return files;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const GOVERNING_PROTOCOL = 'docs/subagent-spawning-protocol.md';

function planRuntimeInstall(paths, profile, projectRoot, { repair = false } = {}) {
  const desired = renderRuntimeInstall(paths, profile, projectRoot);
  const { manifest } = autoInvokeEngine.readRuntimeManifest(paths);
  const known = new Set(runtimeFileEntries(paths, resolveProfileCommandKeys('full'), AGENT_NAMES).map(({ key }) => key));
  const markers = paths.markerDirs.map((dir) => scopedFile(paths.root, path.join(dir, PROFILE_MARKER), paths.scope));
  const previousProfiles = new Set();
  for (const marker of manifest || paths.legacyCommands ? [] : markers) {
    if (marker.state !== 'present') continue;
    try {
      const value = marker.content.toString('utf8').trim();
      if (value) previousProfiles.add(normalizeSurfaceProfile(value));
    } catch {
      // An invalid marker can be backed up after an explicit recovery profile is chosen.
    }
  }
  const legacyOwned = new Set([...previousProfiles].flatMap((previous) =>
    runtimeFileEntries(paths, resolveProfileCommandKeys(previous, undefined, { legacy: true }),
      AGENT_NAMES.filter(name => !name.startsWith('editorial-') && name !== 'story-director'))
      .filter(({ kind }) => kind !== 'alias').map(({ key }) => key)));
  const candidates = new Set([...desired.keys(), ...legacyOwned,
    ...Object.keys(manifest?.files || {}).filter((key) => known.has(key))]);
  const operations = [];
  const inventoryUpdates = [];
  const blocked = [];
  for (const key of candidates) {
    const file = path.join(paths.root, key);
    const current = scopedFile(paths.root, file, paths.scope);
    const content = desired.get(key);
    if (current.state === 'missing' && !content) continue;
    if (current.state === 'present' && content?.equals(current.content)) continue;
    if (!['present', 'missing'].includes(current.state)) {
      blocked.push({ file, reason: current.state });
      continue;
    }
    const controlFile = file === path.join(paths.manifestDir, RUNTIME_MANIFEST)
      || paths.markerDirs.some((dir) => file === path.join(dir, PROFILE_MARKER));
    const owned = Object.hasOwn(manifest?.files || {}, key) || legacyOwned.has(key) || controlFile;
    if (current.state === 'present' && !owned) {
      blocked.push({ file, reason: 'Existing file has no Scriveno ownership record.' });
      continue;
    }
    const operation = !content ? 'remove' : current.state === 'missing' ? 'add' : 'replace';
    const trackedDigest = manifest?.files[key];
    if (paths.legacyCommands && !controlFile && current.state === 'present' && current.digest !== trackedDigest) {
      blocked.push({ file, reason: 'Existing OpenCode file differs from its installed Scriveno copy. Move the listed file outside the OpenCode command and agent directories, then retry.' });
      continue;
    }
    const redundantBackup = current.state === 'present' && known.has(key) && trackedDigest === current.digest;
    (controlFile ? inventoryUpdates : operations).push({
      root: paths.root, scope: paths.scope, file, current, content, operation, redundantBackup,
    });
  }
  if (repair) {
    // Each shared key is listed once so no file gets two operations in one apply.
    const shared = new Set([...autoInvokeEngine.REQUIRED_SHARED_FILES, ...autoInvokeEngine.MODEL_ADAPTATION_DOCS,
      ...autoInvokeEngine.runtimeGuides(paths.runtimeKey)]);
    for (const key of shared) {
      const file = path.join(paths.root, '.scriveno', key);
      const current = scopedFile(paths.root, file, paths.scope);
      if (current.state === 'missing') {
        const content = fs.readFileSync(path.join(PKG_ROOT, key));
        operations.unshift({ root: paths.root, scope: paths.scope, file, current, content, operation: 'add' });
      } else if (current.state !== 'present') blocked.push({ file, reason: current.state });
      // A prior install can keep the old deny-all protocol, which smoke counts as present. Refresh only that governing file.
      else if (key === GOVERNING_PROTOCOL
        || (paths.runtimeKey === 'opencode' && autoInvokeEngine.REQUIRED_SHARED_FILES.includes(key))) {
        const content = fs.readFileSync(path.join(PKG_ROOT, key));
        if (!content.equals(current.content)) {
          operations.unshift({ root: paths.root, scope: paths.scope, file, current, content, operation: 'replace' });
        }
      }
    }
  }
  // Preserve the previous ownership inventory until all file changes succeed.
  return { operations: [...operations, ...inventoryUpdates], blocked };
}

function applyRuntimeInstall(operations) {
  const backupToken = crypto.randomUUID();
  const changes = [];
  const redundantBackups = [];
  for (const { root, scope, file, current, content, operation, redundantBackup } of operations) {
    const recheck = () => {
      const now = scopedFile(root, file, scope);
      if (now.state !== current.state || now.path !== current.path || now.digest !== current.digest) {
        throw new Error(`Runtime file changed before update. Review and retry: ${file}`);
      }
    };
    recheck();
    const destination = current.path;
    const change = { file, operation };
    if (current.state === 'present') {
      const backup = `${destination}.backup.${backupToken}`;
      const logicalBackup = `${file}.backup.${backupToken}`;
      atomicWriteFileSync(backup, current.content, { noClobber: true, beforePublish: recheck });
      change.backup = backup;
      if (redundantBackup) redundantBackups.push({ root, scope, logicalBackup, digest: current.digest, change });
    }
    if (content) {
      atomicWriteFileSync(destination, content, { noClobber: current.state === 'missing', beforePublish: recheck });
    } else {
      recheck();
      fs.unlinkSync(destination);
    }
    changes.push(change);
  }
  return { changes, redundantBackups };
}

function disposeRedundantBackups(backups) {
  for (const { root, scope, logicalBackup, digest, change } of backups) {
    const current = scopedFile(root, logicalBackup, scope);
    if (current.state !== 'present' || current.path !== change.backup || current.digest !== digest) continue;
    try {
      fs.unlinkSync(current.path);
      delete change.backup;
    } catch {
      // A completed update can leave the rollback copy if cleanup fails.
    }
  }
}

function checkT3Default(t3, { projectRoot, runtimeKeys, scope }, repair = false) {
  if (!t3?.defaulted) return;
  const { settings, recordedRuntimes, discoveredRuntimes } = autoInvokeEngine.selectRuntimeAudit({ projectRoot, scope, runtimeKeys });
  const existing = new Set([...recordedRuntimes, ...discoveredRuntimes]);
  const primary = Object.hasOwn(RUNTIMES, settings?.runtime) ? settings.runtime : recordedRuntimes[0];
  const losesRecordedTarget = !repair && (recordedRuntimes.some(key => !runtimeKeys.includes(key))
    || (primary && primary !== runtimeKeys[0]));
  if ((existing.size && !existing.has(t3.provider)) || losesRecordedTarget) {
    throw new Error(`T3 Code defaults to Codex. This ${scope} scope has Scriveno installed for ${[...existing].join(', ')}. Select the intended provider with --t3-provider and name any other runtimes to retain.`);
  }
}

function runRuntimeRepair({ projectRoot, runtimeKeys, scope, json, apply, profile, t3 }) {
  if (!scope || runtimeKeys.length !== 1) {
    throw new Error('Repair requires exactly one --runtime and an explicit --project or --global scope.');
  }
  const options = { projectRoot, runtimeKeys, scope };
  checkT3Default(t3, options, true);
  const before = autoInvokeEngine.inspectRuntimeSmoke(options);
  const selected = before.runtimes[0];
  if (selected.profileNeedsSelection && !profile) {
    throw new Error('Select the intended --profile explicitly to recover missing or conflicting profile records.');
  }
  const targetProfile = profile || selected.profile;
  const plan = planRuntimeInstall(selected.paths, targetProfile, path.resolve(projectRoot), { repair: true });
  const applied = apply && !plan.blocked.length ? applyRuntimeInstall(plan.operations) : null;
  const changes = applied?.changes
    || plan.operations.map(({ file, operation, current, redundantBackup }) => ({
      file, operation, backup: current.state === 'present' && !redundantBackup,
    }));
  const result = {
    runtime: selected.runtime, scope, profile: targetProfile, blocked: plan.blocked, changes,
    ...(t3 && { t3: describeT3(t3, options) }),
    writes: Boolean(apply && !plan.blocked.length && changes.length),
  };
  if (applied) {
    result.smoke = autoInvokeEngine.inspectRuntimeSmoke(options);
    if (result.smoke.ok) disposeRedundantBackups(applied.redundantBackups);
  }
  if (json) console.log(JSON.stringify(result, null, 2));
  else {
    if (t3) console.log(t3ProviderLabel(t3));
    console.log(`Runtime repair ${apply ? 'result' : 'preview'} for ${selected.runtime} (${scope}, ${targetProfile})`);
    for (const { file, reason } of result.blocked) console.log(`Blocked: ${file} (${reason})`);
    for (const { file, operation, backup } of changes) console.log(`${operation} ${file}${backup ? ' (backup)' : ''}`);
    if (result.smoke) console.log(autoInvokeEngine.formatRuntimeSmokeReport(result.smoke));
    else if (result.blocked.length) console.log('Move or resolve the blocked files and rerun the preview.');
    else console.log('Review these paths, then repeat with --apply.');
  }
  return result;
}

function resolveInstallProfile(paths, settings) {
  const profiles = new Set();
  const invalidProfile = () => new Error(
    `Conflicting or invalid profile records for ${paths.runtimeKey} in ${paths.scope} scope. Select an explicit --profile.`
  );
  function add(value) {
    if (typeof value !== 'string' || !value.trim() || !Object.hasOwn(SURFACE_PROFILES, value.trim().toLowerCase())) {
      throw invalidProfile();
    }
    profiles.add(normalizeSurfaceProfile(value));
  }
  const { manifest, state } = autoInvokeEngine.readRuntimeManifest(paths);
  if (manifest) add(manifest.profile);
  else if (state !== 'missing') throw invalidProfile();

  for (const dir of paths.markerDirs) {
    const marker = scopedFile(paths.root, path.join(dir, PROFILE_MARKER), paths.scope);
    if (marker.state === 'present') add(marker.content.toString('utf8'));
    else if (marker.state !== 'missing') throw invalidProfile();
  }
  if (!profiles.size) {
    const legacy = autoInvokeEngine.readOpenCodeLegacyProfile(paths);
    if (legacy?.invalid) throw invalidProfile();
    if (legacy) add(legacy.profile);
  }
  if (profiles.size > 1) throw invalidProfile();
  if (!profiles.size && (settings?.runtime === paths.runtimeKey
    || (Array.isArray(settings?.runtimes) && settings.runtimes.includes(paths.runtimeKey)))) {
    add(settings.profile ?? DEFAULT_SURFACE_PROFILE);
  }
  return [...profiles][0] || DEFAULT_FRESH_INSTALL_PROFILE;
}

function runInstall({ runtimeKeys, isGlobal, developerMode, silent, installMode, profile, dryRun = false, json = false, t3 }) {
  const log = (silent || json || dryRun) ? () => {} : (message) => console.log(message);
  if (!runtimeKeys.length) throw new Error('No runtimes selected for installation');

  const scope = isGlobal ? 'global' : 'project';
  const projectRoot = path.resolve('.');
  checkT3Default(t3, { projectRoot, runtimeKeys, scope });
  const details = t3 && describeT3(t3, { projectRoot, scope });
  const root = isGlobal ? os.homedir() : projectRoot;
  const dataDir = path.join(root, '.scriveno');
  const settingsPath = path.join(dataDir, 'settings.json');
  const settingsFile = scopedFile(root, settingsPath, scope);
  if (!['missing', 'present'].includes(settingsFile.state)) {
    throw new Error(`Unsafe Scriveno settings path: ${settingsPath}`);
  }
  let settings;
  if (settingsFile.state === 'present') {
    try {
      settings = JSON.parse(settingsFile.content.toString('utf8'));
    } catch {
      // Settings validation and backup still run when the install writes shared assets.
    }
  }
  const targets = runtimeKeys.map((runtimeKey) => {
    const paths = runtimeSurfacePaths(runtimeKey, root, scope);
    if (!paths) throw new Error(`Unknown runtime "${runtimeKey}"`);
    return { paths, profile: profile === undefined ? resolveInstallProfile(paths, settings) : normalizeSurfaceProfile(profile) };
  });
  const resolvedProfile = targets[0].profile;
  const profiles = Object.fromEntries(targets.map((target) => [target.paths.runtimeKey, target.profile]));

  if (dryRun) {
    const plan = buildInstallDryRun({
      runtimeKeys,
      isGlobal,
      developerMode,
      installMode,
      profile: resolvedProfile,
      profiles,
      t3: details,
    });
    console.log(json ? JSON.stringify(plan, null, 2) : formatInstallDryRunReport(plan));
    return plan;
  }

  const dataLocation = scopedDirectory(root, dataDir, scope);
  if (!['missing', 'present'].includes(dataLocation.state)) {
    throw new Error(`Unsafe shared asset directory: ${dataDir}`);
  }
  const sharedPaths = ['templates', 'data', 'lib', 'docs'].flatMap((directory) => [
    path.join(dataDir, directory),
    ...listRelativeFiles(path.join(PKG_ROOT, directory)).map((rel) => path.dirname(path.join(dataDir, directory, rel))),
  ]);
  for (const dir of new Set(sharedPaths)) {
    const probe = scopedDirectory(root, dir, scope);
    if (!['missing', 'present'].includes(probe.state)) throw new Error(`Unsafe shared asset directory: ${dir}`);
  }
  const plans = targets.map(({ paths, profile: targetProfile }) => ({
    runtimeKey: paths.runtimeKey,
    profile: targetProfile,
    ...planRuntimeInstall(paths, targetProfile, projectRoot),
  }));
  const blocked = plans.flatMap((plan) => plan.blocked);
  if (blocked.length) {
    throw new Error(blocked.map(({ file, reason }) => `${file}: ${reason}`).join('\n'));
  }
  const redundantBackups = [];
  for (const { runtimeKey, profile: targetProfile, operations } of plans) {
    const { changes, redundantBackups: planBackups } = applyRuntimeInstall(operations);
    redundantBackups.push(...planBackups);
    log(`  ${c('green', 'OK')} ${RUNTIMES[runtimeKey].label}: ${changes.length} changed runtime files (${targetProfile} profile)`);
  }

  const checkedDataLocation = scopedDirectory(root, dataDir, scope);
  if (checkedDataLocation.path !== dataLocation.path || !['missing', 'present'].includes(checkedDataLocation.state)) {
    throw new Error(`Shared asset directory changed before update: ${dataDir}`);
  }
  writeSharedAssets(dataLocation.path, runtimeKeys, isGlobal, developerMode, installMode, log, resolvedProfile, dataDir);
  disposeRedundantBackups(redundantBackups);

  const summary = {
    version: VERSION,
    runtimes: runtimeKeys,
    scope: isGlobal ? 'global' : 'project',
    mode: developerMode ? 'developer' : 'writer',
    profile: resolvedProfile,
    profiles,
    dataDir,
    ...(details && { t3: details }),
  };

  if (json) {
    console.log(JSON.stringify(summary, null, 2));
    return summary;
  }

  if (silent) {
    const surfaces = runtimeKeys.map((key) => `${key} (${profiles[key]})`).join(', ');
    console.log(`Installed Scriveno ${VERSION} to ${surfaces} in ${scope} scope (${developerMode ? 'developer' : 'writer'} mode).`);
    if (details) console.log(formatT3Next(details));
    return summary;
  }

  console.log('\n' + c('bold', c('green', 'Installation complete!')));
  printNextSteps(runtimeKeys, details);
  return summary;
}

// Only run interactive installer when executed directly
if (require.main === module) {
  requireSupportedNode();
  main().catch((err) => {
    console.error(c('red', '\nInstallation failed:'), err.message);
    process.exitCode = err.exitCode || (['provenance-check', 'provenance-clean'].includes(process.argv[2]) ? provenanceAudit.EXIT_CODES.INTERNAL : 1);
  });
}

module.exports = {
  copyDir,
  RUNTIMES,
  SURFACE_PROFILES,
  DEFAULT_SURFACE_PROFILE,
  parseArgs,
  resolveInstallRequest,
  runInstall,
  runStatus,
  runSyncCheck,
  runRuntimeSmoke,
  runAgentAvailability,
  runRouteAudit,
  runProvenanceCheck,
  runProvenanceClean,
  collectCommandEntries,
  collectCommandEntriesForProfile,
  collectInstallCommandEntries,
  collectAgentEntries,
  assertNoSkillNameCollisions,
  cleanCodexSkillDirs,
  cleanCodexAgentFiles,
  commandRefToCodexSkillName,
  commandRefToClaudeInvocation,
  commandRefToCodexInvocation,
  commandEntryToFlatCommandFileName,
  generateClaudeCommandContent,
  generateCodexCommandContent,
  generateCodexAgentMetadata,
  rewriteInstalledCommandRefs,
  installCommandRuntime,
  installClaudeCommandRuntime,
  installManifestSkillRuntime,
  installCodexRuntime,
  installCodexAgentsWithMetadata,
  runSurface,
  cleanFlatCommandFiles,
  generateCodexSkill,
  generateSkillManifest,
  normalizeSurfaceProfile,
  resolveProfileCommandKeys,
  surfaceProfileSummary,
  listSurfaceProfiles,
  buildInstallDryRun,
  formatInstallDryRunReport,
  buildFilesystemMcpCommand,
  generatePerplexitySetupGuide,
  commandContracts,
  atomicWriteFileSync,
  cleanOrphanedTempFiles,
  collectTargetDirsForSweep,
  readFrontmatterValue,
  readFrontmatterValues,
  SETTINGS_SCHEMA,
  validateSettings,
  migrateSettings,
  readSettings,
  readJsonIfExists,
  sha256File,
  copyDirWithPreservation,
  mergeSettings,
  INSTALLER_OWNED_FIELDS,
  writeSharedAssets,
  // Phase 29 v1.7 -- architectural profiles (tradition / platform)
  listTraditions: architecturalProfiles.listTraditions,
  listPlatforms: architecturalProfiles.listPlatforms,
  validateTradition: architecturalProfiles.validateTradition,
  validatePlatform: architecturalProfiles.validatePlatform,
  inferTradition: architecturalProfiles.inferTradition,
  inferPlatform: architecturalProfiles.inferPlatform,
  // Per-work-type pitfall packs
  listPitfallPacks: architecturalProfiles.listPitfallPacks,
  getPitfallPackPath: architecturalProfiles.getPitfallPackPath,
  // Shared proactive status engine
  autoInvokeEngine,
  analyzeProject: autoInvokeEngine.analyzeProject,
  formatAutoInvokeReport: autoInvokeEngine.formatReport,
  getRuntimeAgentSupport: autoInvokeEngine.getRuntimeAgentSupport,
  listRuntimeAgentSupport: autoInvokeEngine.listRuntimeAgentSupport,
};
