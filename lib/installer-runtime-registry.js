const fs = require('fs');
const os = require('os');
const path = require('path');
const { createHash } = require('node:crypto');

function appPath(homeDir, name) {
  return path.join(homeDir, 'Applications', name);
}

function createRuntimes(options = {}) {
  const homeDir = options.homeDir || os.homedir();
  const fsImpl = options.fs || fs;

  return {
    'claude-code': {
      label: 'Claude Code',
      type: 'commands',
      commands_dir_global: path.join(homeDir, '.claude', 'commands'),
      commands_dir_project: '.claude/commands',
      agents_dir_global: path.join(homeDir, '.claude', 'agents'),
      agents_dir_project: '.claude/agents',
      command_layout: 'flat-prefixed',
      detect: () => fsImpl.existsSync(path.join(homeDir, '.claude')),
    },
    cursor: {
      label: 'Cursor',
      type: 'commands',
      commands_dir_global: path.join(homeDir, '.cursor', 'commands', 'scr'),
      commands_dir_project: '.cursor/commands/scr',
      agents_dir_global: path.join(homeDir, '.cursor', 'agents'),
      agents_dir_project: '.cursor/agents',
      detect: () => fsImpl.existsSync(path.join(homeDir, '.cursor')),
    },
    'gemini-cli': {
      label: 'Gemini CLI',
      type: 'commands',
      commands_dir_global: path.join(homeDir, '.gemini', 'commands', 'scr'),
      commands_dir_project: '.gemini/commands/scr',
      agents_dir_global: path.join(homeDir, '.gemini', 'agents'),
      agents_dir_project: '.gemini/agents',
      detect: () => fsImpl.existsSync(path.join(homeDir, '.gemini')),
    },
    codex: {
      label: 'Codex',
      type: 'skills',
      skills_dir_global: path.join(homeDir, '.codex', 'skills'),
      skills_dir_project: '.codex/skills',
      commands_dir_global: path.join(homeDir, '.codex', 'commands', 'scr'),
      commands_dir_project: '.codex/commands/scr',
      agents_dir_global: path.join(homeDir, '.codex', 'agents'),
      agents_dir_project: '.codex/agents',
      skill_style: 'per-command',
      agent_metadata: 'toml',
      detect: () => fsImpl.existsSync(path.join(homeDir, '.codex')),
    },
    opencode: {
      label: 'OpenCode',
      type: 'commands',
      commands_dir_global: path.join(homeDir, '.config', 'opencode', 'commands', 'scr'),
      commands_dir_project: '.opencode/commands/scr',
      agents_dir_global: path.join(homeDir, '.config', 'opencode', 'agents'),
      agents_dir_project: '.opencode/agents',
      detect: () => fsImpl.existsSync(path.join(homeDir, '.config', 'opencode')),
    },
    copilot: {
      label: 'GitHub Copilot',
      type: 'commands',
      commands_dir_global: path.join(homeDir, '.github', 'commands', 'scr'),
      commands_dir_project: '.github/commands/scr',
      agents_dir_global: path.join(homeDir, '.github', 'agents'),
      agents_dir_project: '.github/agents',
      detect: () => fsImpl.existsSync(path.join(homeDir, '.github')),
    },
    windsurf: {
      label: 'Windsurf',
      type: 'commands',
      commands_dir_global: path.join(homeDir, '.windsurf', 'commands', 'scr'),
      commands_dir_project: '.windsurf/commands/scr',
      agents_dir_global: path.join(homeDir, '.windsurf', 'agents'),
      agents_dir_project: '.windsurf/agents',
      detect: () => fsImpl.existsSync(path.join(homeDir, '.windsurf')),
    },
    antigravity: {
      label: 'Antigravity',
      type: 'commands',
      commands_dir_global: path.join(homeDir, '.gemini', 'antigravity', 'commands', 'scr'),
      commands_dir_project: '.gemini/antigravity/commands/scr',
      agents_dir_global: path.join(homeDir, '.gemini', 'antigravity', 'agents'),
      agents_dir_project: '.gemini/antigravity/agents',
      detect: () => fsImpl.existsSync(path.join(homeDir, '.gemini', 'antigravity')),
    },
    manus: {
      label: 'Manus Desktop',
      type: 'skills',
      skills_dir_global: path.join(homeDir, '.manus', 'skills', 'scriveno'),
      skills_dir_project: '.manus/skills/scriveno',
      detect: () => fsImpl.existsSync(path.join(homeDir, '.manus')) || fsImpl.existsSync('/Applications/Manus.app') || fsImpl.existsSync(appPath(homeDir, 'Manus.app')),
    },
    'perplexity-desktop': {
      label: 'Perplexity Desktop',
      type: 'guided-mcp',
      guide_dir_global: path.join(homeDir, '.scriveno', 'perplexity'),
      guide_dir_project: '.scriveno/perplexity',
      detect: () => fsImpl.existsSync('/Applications/Perplexity.app') || fsImpl.existsSync(appPath(homeDir, 'Perplexity.app')),
    },
    generic: {
      label: 'Generic (SKILL.md)',
      type: 'skills',
      skills_dir_global: path.join(homeDir, '.scriveno', 'skills'),
      skills_dir_project: '.scriveno/skills',
      detect: () => false,
    },
  };
}

const RUNTIMES = createRuntimes();

const CONVERSATION_CORE_COMMANDS = [
  'first-run', 'demo', 'import', 'settings', 'do', 'resume-work', 'pause-work',
  'voice-check', 'scan', 'pacing-analysis', 'continuity-check', 'outline', 'new-character',
  'line-edit', 'cycle', 'autopilot', 'front-matter', 'back-matter',
];
const POST_LEGACY_COMMANDS = ['catch-up', 'director', 'council'];

const SURFACE_PROFILES = {
  core: {
    label: 'Core',
    description: 'Main writing loop and orientation commands.',
    commands: [
      'new-work',
      'profile-writer',
      'voice-test',
      'discuss',
      'plan',
      'draft',
      'editor-review',
      'submit',
      'progress',
      'save',
      'next',
      'health',
      'help',
      'surface',
      'proof-unit',
      'catch-up',
      'director',
      'council',
      ...CONVERSATION_CORE_COMMANDS,
    ],
  },
  writing: {
    label: 'Writing',
    description: 'Core workflow plus revision, structure, character, and quality commands.',
    includeProfiles: ['core'],
    categories: ['structure', 'structure_management', 'character_world', 'quality', 'review', 'session', 'navigation'],
  },
  publishing: {
    label: 'Publishing',
    description: 'Core workflow plus export, publishing, metadata, and platform packaging commands.',
    includeProfiles: ['core'],
    categories: ['publishing'],
  },
  translation: {
    label: 'Translation',
    description: 'Core workflow plus translation, localization, glossary, and multi-publish commands.',
    includeProfiles: ['core'],
    categories: ['translation'],
  },
  specialist: {
    label: 'Specialist',
    description: 'Core workflow plus sacred, illustration, collaboration, and utility surfaces.',
    includeProfiles: ['core'],
    categories: ['sacred_exclusive', 'illustration', 'collaboration', 'utility'],
  },
  full: {
    label: 'Full',
    description: 'Every Scriveno command.',
    all: true,
  },
};

const DEFAULT_SURFACE_PROFILE = 'full';
const DEFAULT_FRESH_INSTALL_PROFILE = 'core';

function normalizeSurfaceProfile(profile) {
  const value = String(profile || DEFAULT_SURFACE_PROFILE).trim().toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(SURFACE_PROFILES, value)) {
    throw new Error(`Unknown profile "${profile}". Expected one of: ${Object.keys(SURFACE_PROFILES).join(', ')}`);
  }
  return value;
}

function resolveProfileCommandKeys(profile, constraints = require('../data/CONSTRAINTS.json'), { legacy = false } = {}) {
  const resolvedProfile = normalizeSurfaceProfile(profile);
  const commands = constraints.commands || {};
  const out = new Set();
  const visiting = new Set();

  function addProfile(name) {
    const key = normalizeSurfaceProfile(name);
    if (visiting.has(key)) {
      throw new Error(`Profile cycle detected at "${key}"`);
    }
    visiting.add(key);
    const spec = SURFACE_PROFILES[key];
    if (spec.all) {
      for (const commandKey of Object.keys(commands)) out.add(commandKey);
      visiting.delete(key);
      return;
    }
    for (const parent of spec.includeProfiles || []) addProfile(parent);
    for (const commandKey of spec.commands || []) {
      // A legacy profile marker cannot establish ownership of later additions to core.
      if (legacy && key === 'core' && CONVERSATION_CORE_COMMANDS.includes(commandKey)) continue;
      if (Object.prototype.hasOwnProperty.call(commands, commandKey)) out.add(commandKey);
    }
    const categorySet = new Set(spec.categories || []);
    if (categorySet.size > 0) {
      for (const [commandKey, command] of Object.entries(commands)) {
        if (categorySet.has(command.category)) out.add(commandKey);
      }
    }
    visiting.delete(key);
  }

  addProfile(resolvedProfile);
  if (legacy) for (const key of POST_LEGACY_COMMANDS) out.delete(key);
  return out;
}

const RUNTIME_MANIFEST = '.scriveno-runtime.json';
const PROFILE_MARKER = '.scriveno-profile';
const AGENT_NAMES = [
  'continuity-checker', 'drafter', 'editorial-advocate', 'editorial-critic', 'editorial-editor',
  'plan-checker', 'researcher', 'story-director', 'translator', 'voice-checker',
];

function commandRefToCodexSkillName(commandRef) {
  if (commandRef === '/scr:sacred-verse-numbering') return 'scr-tradition-verse-numbering';
  return commandRef.replace(/^\/scr:/, 'scr-').replace(/:/g, '-');
}

function commandRefToOpenCodeInvocation(commandRef) {
  return commandRef.replace(/^\/scr:([a-z0-9-]+(?::[a-z0-9-]+)*|\.\.\.)/i,
    (_, name) => `/scr/${name.replaceAll(':', '/')}`);
}

function runtimeSurfacePaths(runtimeKey, root, scope) {
  const runtime = createRuntimes({ homeDir: root })[runtimeKey];
  if (!runtime || !Object.hasOwn(RUNTIMES, runtimeKey)) return null;
  const paths = { root, runtimeKey, scope };
  for (const role of ['commands', 'skills', 'agents', 'guide']) {
    const configured = runtime[`${role}_dir_${scope}`];
    if (configured) paths[role] = path.resolve(root, configured);
  }
  if (!paths.commands && paths.skills) {
    paths.commands = path.join(paths.skills, 'commands', 'scr');
    paths.agents = path.join(paths.skills, 'agents');
  }
  paths.manifestDir = paths.skills || paths.commands || paths.guide;
  if (runtimeKey === 'opencode' && scope === 'project') {
    paths.legacyCommands = path.join(root, '.config', 'opencode', 'commands', 'scr');
  }
  paths.markerDirs = [...new Set([paths.manifestDir, ...(runtimeKey === 'codex' ? [paths.commands] : [])])];
  paths.commandLayout = runtimeKey === 'claude-code' ? 'flat'
    : paths.guide ? 'guided-mcp'
      : paths.skills && runtimeKey !== 'codex' ? 'skill-bundle' : 'nested';
  paths.metadata = runtime.agent_metadata || 'none';
  return paths;
}

function runtimeFileEntries(paths, commandIds, agentNames) {
  const entries = [];
  const add = (dir, relative, kind, id, target) => {
    const file = path.join(dir, relative);
    const key = path.relative(paths.root, file).split(path.sep).join('/');
    entries.push({ file, key, kind, id, target });
  };
  if (paths.guide) {
    for (const file of ['SETUP.md', 'connector-command.txt', 'connector-command.current-project.txt']) {
      add(paths.guide, file, 'guide', file);
    }
    return entries;
  }
  for (const id of commandIds) {
    const skill = commandRefToCodexSkillName(`/scr:${id}`);
    const file = paths.commandLayout === 'flat' ? `${skill}.md` : `${id.replace(/:/g, '/')}.md`;
    add(paths.commands, file, 'command', id);
    if (paths.runtimeKey === 'codex') {
      add(paths.skills, `${skill}/SKILL.md`, 'skill', id, path.join(paths.commands, file));
    }
    if (id === 'do' && paths.runtimeKey === 'codex') {
      add(paths.skills, 'scriveno/SKILL.md', 'alias', 'scriveno', path.join(paths.commands, file));
    } else if (id === 'do' && paths.commandLayout === 'flat') {
      add(paths.commands, 'scriveno.md', 'alias', 'scriveno', path.join(paths.commands, file));
    }
  }
  if (paths.commandLayout === 'skill-bundle') add(paths.skills, 'SKILL.md', 'skill', 'scriveno');
  if (paths.runtimeKey === 'codex') {
    add(paths.skills, '.scriveno-installed.json', 'index', 'skill index');
    add(paths.agents, '.scriveno-agents-installed.json', 'index', 'agent index');
  }
  if (paths.commandLayout === 'flat') add(paths.commands, '.scriveno-installed.json', 'index', 'command index');
  for (const name of agentNames) {
    add(paths.agents, `${name}.md`, 'agent', name);
    if (paths.metadata === 'toml') add(paths.agents, `${name}.toml`, 'metadata', name);
  }
  return entries;
}

function fileDigest(content) {
  return createHash('sha256').update(content).digest('hex');
}

const GLOBAL_RUNTIME_BASES = new Set([
  '.claude', '.codex', '.cursor', '.gemini', '.github', '.windsurf', '.manus', '.scriveno',
]);

function isGlobalSymlinkBase(segments, index) {
  if (segments[0] === '.config' && segments[1] === 'opencode') return index <= 1;
  return index === 0 && GLOBAL_RUNTIME_BASES.has(segments[0]);
}

function resolveOwnedDirectoryLink(root, link, stat) {
  if (typeof process.getuid !== 'function' || stat.uid !== process.getuid()) return null;
  let target;
  try {
    const declaredTarget = path.resolve(path.dirname(link), fs.readlinkSync(link));
    const targetStat = fs.lstatSync(declaredTarget);
    if (!targetStat.isDirectory() || targetStat.uid !== process.getuid()) return null;
    target = fs.realpathSync(link);
    if (target !== fs.realpathSync(declaredTarget)) return null;
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ELOOP') return null;
    throw error;
  }
  // Reject a link to the home directory or one of its ancestors.
  const homeFromTarget = path.relative(target, fs.realpathSync(root));
  if (!homeFromTarget || (!path.isAbsolute(homeFromTarget) && homeFromTarget !== '..' &&
      !homeFromTarget.startsWith(`..${path.sep}`))) return null;
  if (target === path.parse(target).root) return null;
  return target;
}

function scopedPath(root, file, scope, directory) {
  const relative = path.relative(root, file);
  if (!relative || path.isAbsolute(relative) || relative === '..' || relative.startsWith(`..${path.sep}`)) {
    return { state: 'misplaced' };
  }
  const segments = relative.split(path.sep);
  let followedBaseLink = false;
  let current = root;
  let destination = path.join(root, relative);
  try {
    for (const [index, segment] of segments.entries()) {
      current = path.join(current, segment);
      const stat = fs.lstatSync(current);
      if (stat.isSymbolicLink()) {
        if (scope !== 'global' || followedBaseLink || !isGlobalSymlinkBase(segments, index)) {
          return { state: 'misplaced' };
        }
        const target = resolveOwnedDirectoryLink(root, current, stat);
        if (!target || (!directory && index === segments.length - 1)) return { state: 'misplaced' };
        followedBaseLink = true;
        current = target;
        destination = path.join(target, ...segments.slice(index + 1));
        continue;
      }
      const expectDirectory = directory || index < segments.length - 1;
      if (expectDirectory ? !stat.isDirectory() : !stat.isFile()) return { state: 'misplaced' };
    }
    return { state: 'present', path: destination };
  } catch (error) {
    return { state: error.code === 'ENOENT' ? 'missing' : 'unreadable', path: destination };
  }
}

function scopedDirectory(root, dir, scope) {
  return scopedPath(root, dir, scope, true);
}

function scopedFile(root, file, scope) {
  const resolved = scopedPath(root, file, scope, false);
  if (resolved.state !== 'present') return resolved;
  try {
    const content = fs.readFileSync(resolved.path);
    return { ...resolved, content, digest: fileDigest(content) };
  } catch (error) {
    return { ...resolved, state: error.code === 'ENOENT' ? 'missing' : 'unreadable' };
  }
}

module.exports = {
  createRuntimes,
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
};
