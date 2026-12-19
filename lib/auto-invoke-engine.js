const fs = require('fs');
const os = require('os');
const { readDecisions, readNames, readSource, readSourcePrefix, identity, rootFor } = require('./editorial-memory');
const { inspectProjectGuide } = require('./voice-profiles');
const path = require('path');
const {
  RUNTIMES,
  AGENT_NAMES: DEFAULT_AGENT_NAMES,
  DEFAULT_SURFACE_PROFILE,
  normalizeSurfaceProfile,
  resolveProfileCommandKeys,
  commandRefToOpenCodeInvocation,
  runtimeSurfacePaths,
  runtimeFileEntries,
  scopedFile,
  scopedDirectory,
  RUNTIME_MANIFEST,
  PROFILE_MARKER,
} = require('./installer-runtime-registry.js');
const { attentionEvidence, editorialEvidence, returnEvidence } = require('./recommendation-evidence');

const { collectReviews, reviewEvidence, REVIEW, LEGACY_REVIEW } = require('./catch-up');
const { DRAFT } = require('./story-director');

const DEFAULT_MODEL_POLICY = 'host-owned model; Scriveno supplies prompts, context boundaries, fallback behavior, and merge rules';
const REQUIRED_SHARED_FILES = [
  'data/CONSTRAINTS.json',
  ...['auto-invoke-engine', 'installer-runtime-registry', 'workflow-decisions', 'voice-profiles',
    'recommendation-evidence', 'editorial-memory', 'slug', 'track-safety', 'story-director', 'catch-up',
    'council', 't3-wait'].map(name => 'lib/' + name + '.js'),
];
const MODEL_ADAPTATION_DOCS = [
  'docs/model-adaptation.md',
  'docs/subagent-spawning-protocol.md',
  'docs/drafter-quality.md',
  'docs/conversation.md',
  'docs/workflow-decisions.md',
];

function runtimeGuides(runtime) {
  return runtime === 'codex' ? ['docs/codex-save.md'] : [];
}

const DEFAULT_RUNTIME_SUPPORT = {
  'claude-code': {
    label: 'Claude Code',
    surface: 'flat commands plus agent prompts',
    nativeSpawn: 'host-supported when Claude Code exposes agents',
    fallback: 'load prompt from .claude/agents',
    metadata: 'none',
  },
  codex: {
    label: 'Codex',
    surface: 'skills, command mirrors, agent prompts, and metadata',
    nativeSpawn: 'host-supported when Codex exposes agent roles',
    fallback: 'load prompt from .codex/agents',
    metadata: 'toml',
  },
  cursor: {
    label: 'Cursor',
    surface: 'nested commands plus agent prompts',
    nativeSpawn: 'host-supported when Cursor exposes agents',
    fallback: 'load prompt from .cursor/agents',
    metadata: 'none',
  },
  'gemini-cli': {
    label: 'Gemini CLI',
    surface: 'nested commands plus agent prompts',
    nativeSpawn: 'host-supported when Gemini CLI exposes agents',
    fallback: 'load prompt from .gemini/agents',
    metadata: 'none',
  },
  opencode: {
    label: 'OpenCode',
    surface: 'nested commands plus agent prompts',
    nativeSpawn: 'host-supported when OpenCode exposes agents',
    fallback: 'load the installed prompt from project .opencode/agents or global ~/.config/opencode/agents',
    metadata: 'none',
  },
  copilot: {
    label: 'GitHub Copilot',
    surface: 'nested commands plus agent prompts',
    nativeSpawn: 'host-supported when Copilot exposes agents',
    fallback: 'load prompt from .github/agents',
    metadata: 'none',
  },
  windsurf: {
    label: 'Windsurf',
    surface: 'nested commands plus agent prompts',
    nativeSpawn: 'host-supported when Windsurf exposes agents',
    fallback: 'load prompt from .windsurf/agents',
    metadata: 'none',
  },
  antigravity: {
    label: 'Antigravity',
    surface: 'nested commands plus agent prompts',
    nativeSpawn: 'host-supported when Antigravity exposes agents',
    fallback: 'load prompt from .gemini/antigravity/agents',
    metadata: 'none',
  },
  manus: {
    label: 'Manus Desktop',
    surface: 'bundled skill, mirrored commands, and agent prompts',
    nativeSpawn: 'host-supported when Manus exposes skill agents',
    fallback: 'load prompt from bundled agents directory',
    metadata: 'none',
  },
  'perplexity-desktop': {
    label: 'Perplexity Desktop',
    surface: 'guided local MCP setup',
    nativeSpawn: 'not assumed',
    fallback: 'read project files through the filesystem connector',
    metadata: 'none',
  },
  generic: {
    label: 'Generic (SKILL.md)',
    surface: 'bundled skill, mirrored commands, and agent prompts',
    nativeSpawn: 'not assumed',
    fallback: 'load prompt from bundled agents directory',
    metadata: 'none',
  },
};

const REVIEW_KEYWORDS = [
  'TODO',
  'FIXME',
  'UNRESOLVED',
  'NEEDS REVISION',
  'QUESTION: Blocking',
  'VOICE DRIFT',
  'CONTINUITY',
];

const CORE_PROJECT_FILES = [
  'WORK.md',
  'OUTLINE.md',
  'STYLE-GUIDE.md',
  'RECORD.md',
  'config.json',
];

const ROUTE_PRIORITY_FIXTURES = [
  {
    name: 'empty workspace',
    setup: 'no .manuscript directory',
    expectedCommand: '/scr:new-work',
    reason: 'start or import before lifecycle routing',
  },
  {
    name: 'scanned project without drafts',
    setup: 'STATE.md and CONTEXT.md exist, drafts are absent',
    expectedCommand: '/scr:plan',
    reason: 'planning comes before drafting when no plan is ready',
  },
  {
    name: 'planned work without draft',
    setup: 'plan files exist and drafts are absent',
    expectedCommand: '/scr:draft',
    reason: 'connected plan evidence should route to drafting',
  },
  {
    name: 'draft without review coverage',
    setup: 'draft files exist and reviews are absent',
    expectedCommand: '/scr:editor-review',
    reason: 'review should precede export and packaging',
  },
  {
    name: 'revision proposal waiting',
    setup: 'proposal files exist in .manuscript/proposals',
    expectedCommand: '/scr:editor-review --proposal',
    reason: 'proposal review is more urgent than general notes',
  },
  {
    name: 'translation follow-up',
    setup: 'a translated draft is newer than its complete verification report, or the report is missing',
    expectedCommand: '/scr:back-translate',
    reason: 'translation needs verification before multi-publish',
  },
  {
    name: 'publishing prerequisite gap',
    setup: 'reviewed drafts exist without front matter, back matter, blurb, or cover handoff',
    expectedCommand: '/scr:front-matter',
    reason: 'specific packaging prerequisites come before final publish',
  },
  {
    name: 'publication-ready editorial gate',
    setup: 'reviewed drafts and publishing prerequisites exist but no prepublish report exists',
    expectedCommand: '/scr:prepublish-review',
    reason: 'final editorial go/no-go should precede export packaging',
  },
];

const EDITORIAL_PRIORITY_FIXTURES = [
  {
    name: 'dated return',
    setup: 'a confirmed handoff is at least seven days old and no recap was shown',
    expectedCommand: '/scr:catch-up',
    reason: 'restore project context while keeping the underlying action available',
  },
  {
    name: 'sourced concern for the next unit',
    setup: 'an open finding has a current anchor and blocks the unit being planned or drafted',
    expectedCommand: '/scr:director',
    reason: 'inspect the effect on the next unit before drafting',
  },
  {
    name: 'reviewed milestone',
    setup: 'ordinary review is current and the milestone has no complete panel',
    expectedCommand: '/scr:council',
    reason: 'offer independent readings when no higher-priority task is due',
  },
];

const AGENT_ROUTE_POLICIES = {
  '/scr:council': {
    agents: ['editorial-critic', 'editorial-advocate', 'editorial-editor'],
    reason: 'independent editorial readings require fresh contexts on the active host',
  },
  '/scr:plan': {
    agents: ['plan-checker'],
    reason: 'planning can validate unit plans before drafting',
  },
  '/scr:draft': {
    agents: ['drafter', 'voice-checker'],
    reason: 'drafting uses fresh-context prose generation and voice checks',
  },
  '/scr:editor-review': {
    agents: ['diagnostic worker'],
    reason: 'editor review can isolate flagged issue groups',
  },
  '/scr:research': {
    agents: ['researcher'],
    reason: 'research can fan out source-grounded angles before merging advisory notes',
  },
  '/scr:voice-check': {
    agents: ['voice-checker'],
    reason: 'voice review compares drafts against STYLE-GUIDE.md',
  },
  '/scr:continuity-check': {
    agents: ['continuity-checker'],
    reason: 'continuity review checks contradictions and timeline drift',
  },
  '/scr:translate': {
    agents: ['translator'],
    reason: 'translation runs one fresh-context translation pass per unit',
  },
  '/scr:back-translate': {
    agents: ['blind meaning reviewer', 'target style reviewer'],
    reason: 'verify source meaning and target-language style in separate passes',
  },
  '/scr:beta-reader': {
    agents: ['beta-reader worker'],
    reason: 'beta review benefits from isolated reader perspectives',
  },
  '/scr:map-manuscript': {
    agents: ['voice analyst', 'structure analyst', 'character analyst', 'theme analyst', 'world analyst', 'pacing analyst'],
    reason: 'manuscript import uses parallel analysis workers when available',
  },
};

const READ_ONLY_INSPECTION = {
  lane: 'read-only', level: 1, reason: 'inspect existing manuscript evidence and report in chat',
};
const QUICK_WRITE_IN_CONTEXT = {
  lane: 'mixed', level: 2, reason: 'draft and save a short passage in the current conversation',
};
const MODE_ROUTE_POLICIES = {
  '/scr:quick-write': {
    '--full': {
      lane: 'agent-ready',
      level: 3,
      agents: ['researcher', 'continuity-checker', 'voice-checker'],
      reason: 'research before drafting in context, then check continuity and voice',
    },
    '--research': {
      lane: 'agent-ready',
      level: 3,
      agents: ['researcher'],
      reason: 'research craft techniques before drafting in context',
    },
    '--discuss': { ...QUICK_WRITE_IN_CONTEXT, reason: 'discuss the passage before drafting and saving it in context' },
  },
  '/scr:director': {
    '--refresh': {
      lane: 'manual-gated', level: 4, reason: 'refreshing derived indexes requires writer authorization',
    },
    '--deep': {
      ...READ_ONLY_INSPECTION,
      agents: ['story-director'],
      reason: 'inspect scoped manuscript evidence through a read-only Story Director diagnostic',
    },
  },
  '/scr:scan': {
    '--deep': {
      lane: 'agent-ready',
      level: 3,
      agents: [
        'continuity-auditor', 'place-geography-auditor', 'relationship-conflict-auditor',
        'research-gap-auditor', 'voice-risk-auditor',
      ],
      reason: 'add read-only audits after the deterministic scan checks',
    },
  },
  '/scr:council': { '--compare': READ_ONLY_INSPECTION },
};

const LOCAL_ROUTE_POLICIES = {
  '/scr:save': 'refresh CONTEXT.md, HISTORY.log, and project checkpoint state',
  '/scr:scan': 'reconcile STATE.md and disk evidence',
  '/scr:health': 'diagnose project and runtime health',
  '/scr:sync': 'compare and refresh installed runtime surfaces',
  '/scr:validate': 'run project validation checks',
  '/scr:check-notes': 'surface unresolved writer notes',
  '/scr:progress': 'compute read-only project progress',
  '/scr:session-report': 'compute read-only session metrics',
};

const MANUAL_ROUTE_POLICIES = {
  '/scr:prepublish-review': 'final editorial go/no-go is a writer-owned publishing decision',
  '/scr:publish': 'publication packaging can overwrite deliverables and needs writer choices',
  '/scr:export': 'export writes output artifacts and may overwrite packages',
  '/scr:track merge': 'merging revision tracks is a writer-owned decision',
  '/scr:undo': 'undo changes state and should stay explicit',
};

const CATEGORY_ROUTE_POLICIES = {
  core: { lane: 'mixed', level: 3, reason: 'core lifecycle routes may read, write, or spawn depending on the current stage' },
  navigation: { lane: 'read-only', level: 1, reason: 'navigation routes should inspect and recommend by default' },
  quality: { lane: 'agent-or-local', level: 3, reason: 'quality routes may run bounded diagnostics or text transforms' },
  character_world: { lane: 'local-helper', level: 2, reason: 'character and world routes update project knowledge files' },
  structure: { lane: 'local-helper', level: 2, reason: 'structure routes update maps, outlines, and state evidence' },
  structure_management: { lane: 'manual-gated', level: 4, reason: 'structure management can rename, remove, or reorder manuscript units' },
  review: { lane: 'agent-or-local', level: 3, reason: 'review routes may invoke bounded diagnostic workers' },
  illustration: { lane: 'local-helper', level: 2, reason: 'illustration routes generate prompts and asset briefs' },
  publishing: { lane: 'manual-gated', level: 4, reason: 'publishing routes write deliverables and package outputs' },
  translation: { lane: 'agent-or-local', level: 3, reason: 'translation routes use translator agents or verification helpers' },
  sacred_exclusive: { lane: 'agent-or-local', level: 3, reason: 'sacred routes perform specialized consistency and reference work' },
  utility: { lane: 'local-helper', level: 2, reason: 'utility routes perform deterministic diagnostics or project updates' },
  session: { lane: 'local-helper', level: 2, reason: 'session routes save, compare, resume, or report project state' },
  collaboration: { lane: 'manual-gated', level: 4, reason: 'collaboration routes change revision tracks and require writer control' },
};

function normalizeCommandRef(commandName) {
  return commandName.replace(/^\/scr\/([a-z0-9-]+(?:\/[a-z0-9-]+)*)(?=\s|$)/i,
    (_, name) => `/scr:${name.toLowerCase().replaceAll('/', ':')}`)
    .replace(/^(?:\$scr-|\/scr-)([a-z0-9-]+)/i, (_, name) => `/scr:${name.replace(/^sacred-/, 'sacred:')}`)
    .replace(/^(?!\/scr:)/, '/scr:');
}

function baseCommandRef(commandName) {
  return normalizeCommandRef(String(commandName).trim()).split(/\s+/)[0];
}

function commandWithUnit(commandRef, unit) {
  if (!unit) return commandRef;
  if (/\s+\S+/.test(commandRef)) return commandRef;
  return `${commandRef} ${unit}`;
}

function getCommandAutomationPolicy(commandName, command = {}) {
  const [ref, ...args] = normalizeCommandRef(String(commandName).trim()).split(/\s+/);
  const mode = Object.entries(MODE_ROUTE_POLICIES[ref] || {}).find(([flag]) => args.includes(flag))?.[1];
  if (mode) return { ref, ...mode };
  if (ref === '/scr:catch-up' || ref === '/scr:director') return { ref, ...READ_ONLY_INSPECTION };
  if (ref === '/scr:quick-write') return { ref, ...QUICK_WRITE_IN_CONTEXT };
  if (AGENT_ROUTE_POLICIES[ref]) {
    return { ref, lane: 'agent-ready', level: 3, ...AGENT_ROUTE_POLICIES[ref] };
  }
  if (LOCAL_ROUTE_POLICIES[ref]) {
    return { ref, lane: 'local-helper', level: 2, reason: LOCAL_ROUTE_POLICIES[ref] };
  }
  if (MANUAL_ROUTE_POLICIES[ref]) {
    return { ref, lane: 'manual-gated', level: 4, reason: MANUAL_ROUTE_POLICIES[ref] };
  }
  const categoryPolicy = CATEGORY_ROUTE_POLICIES[command.category] || {
    lane: 'read-only',
    level: 1,
    reason: 'unclassified routes should only suggest until a category policy is added',
  };
  return { ref, ...categoryPolicy };
}

function pathExists(filePath) {
  try {
    fs.accessSync(filePath);
    return true;
  } catch {
    return false;
  }
}

function safeStat(filePath) {
  try {
    return fs.statSync(filePath);
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
}

function readText(filePath) {
  try {
    return fs.readFileSync(filePath, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') return '';
    throw err;
  }
}

function readJson(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    if (err instanceof SyntaxError) return null;
    throw err;
  }
}

function listFiles(dir, options = {}) {
  const { extensions = null, recursive = true } = options;
  if (!pathExists(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (recursive) out.push(...listFiles(fullPath, options));
    } else if (!extensions || extensions.includes(path.extname(entry.name))) {
      out.push(fullPath);
    }
  }
  return out;
}

function newestMtime(files) {
  let newest = 0;
  for (const file of files) {
    const stat = safeStat(file);
    if (stat && stat.mtimeMs > newest) newest = stat.mtimeMs;
  }
  return newest;
}

function countMarkdownFiles(dir) {
  return listFiles(dir, { extensions: ['.md'], recursive: true }).length;
}

function countFiles(dir, extensions = null) {
  return listFiles(dir, { extensions, recursive: true }).length;
}

function anyPathExists(paths) {
  return paths.some(pathExists);
}

function containsAny(text, keywords) {
  const haystack = text.toUpperCase();
  return keywords.some((keyword) => haystack.includes(keyword.toUpperCase()));
}

function detectProjectReadiness(manuscriptDir) {
  const missing = CORE_PROJECT_FILES.filter((file) => !pathExists(path.join(manuscriptDir, file)));
  return {
    state: missing.length ? 'incomplete' : 'ready',
    missing,
    suggest: missing.length ? '/scr:scan' : null,
  };
}

const MEBIBYTE = 1024 * 1024;
const UNIT_INVENTORY_LIMIT = 20_000;
const PLAN_TEXT_LIMIT = 32 * MEBIBYTE;
const HISTORY_LIMIT = 10 * MEBIBYTE;

function unitFiles(root, directory, suffix) {
  const units = new Map();
  const pattern = new RegExp(`^(\\d+)(.*)[-_.]${suffix}\\.md$`, 'i');
  for (const name of readNames(root, directory, { maxEntries: UNIT_INVENTORY_LIMIT })) {
    const match = name.match(pattern);
    if (!match) continue;
    const [, number, stem] = match;
    const unit = Number(number);
    const file = directory ? directory + '/' + name : name;
    if (!Number.isSafeInteger(unit) || unit < 1 || (suffix === 'CONTEXT' && stem)) continue;
    const type = fs.lstatSync(path.join(root, file));
    if (type.isSymbolicLink()) throw new Error('Unsafe unit evidence path.');
    if (!type.isFile()) continue;
    const id = stem.replace(/^[-_.]/, '').toLowerCase();
    const atomic = /^(?:[a-z]|\d+)$/.test(id);
    if (!units.has(unit)) units.set(unit, []);
    units.get(unit).push({ file, id, atomic });
  }
  return units;
}

function inspectDraftCoverage(manuscriptDir) {
  const evidence = { plans: new Map(), drafted: new Set(), incomplete: new Set() };
  let inventory = 'manuscript directory';
  try {
    const stat = fs.lstatSync(manuscriptDir, { throwIfNoEntry: false });
    if (!stat) return evidence;
    if (!stat.isDirectory()) throw new Error('Expected a real manuscript directory.');
    const root = fs.realpathSync(manuscriptDir);
    evidence.root = root;
    inventory = 'draft files';
    const drafts = unitFiles(root, 'drafts/body', 'DRAFT');
    inventory = 'plan files';
    const plans = unitFiles(root, 'plans', 'PLAN');
    for (const [unit, files] of unitFiles(root, '', 'PLAN')) {
      if (!plans.has(unit)) plans.set(unit, files);
    }
    evidence.plans = plans;
    for (const [unit, files] of drafts) {
      const planned = plans.get(unit) ?? [];
      const ids = new Set(files.map(({ id }) => id));
      const covered = ids.has('') || planned.length === 0 || (planned.length === 1 && !planned[0].atomic) ||
        planned.every(({ id }) => ids.has(id));
      (covered ? evidence.drafted : evidence.incomplete).add(unit);
    }
  } catch {
    evidence.unverified = true;
    evidence.reason = `Could not verify the ${inventory} for the progress ledger.`;
  }
  return evidence;
}

function hasBlockingQuestion(text) {
  let fence = '';
  for (const line of text.replace(/<!--[\s\S]*?(?:-->|$)/g, '').split(/\r?\n/)) {
    const marker = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if (marker) {
      if (!fence) fence = marker[1];
      else if (marker[1].startsWith(fence) && !marker[2].trim()) fence = '';
      continue;
    }
    if (fence) continue;
    const markerText = line.replace(/\*\*|__/g, '').trim()
      .match(/^(?:[-*+]\s+|\d+[.)]\s+)?QUESTION:\s*Blocking(?=$|[\s:-])\s*[:-]?\s*(.*)$/i);
    if (!markerText) continue;
    if (!/^(?:\{\{.+\}\}|\[(?:placeholder|insert .+|question)\]|<[^>]+>|todo|tbd|none|n\/a)[.!]?$/i.test(markerText[1])) return true;
  }
  return false;
}

function detectPlanSignal({ root, plans, drafted, incomplete, unverified, reason: inventoryReason }, planChecks, historySignal) {
  const undraftedUnits = [...plans.keys()].filter(unit => !drafted.has(unit)).sort((a, b) => a - b);
  const incompleteUnits = [...incomplete].sort((a, b) => a - b);
  const base = { count: unverified ? null : plans.size, undraftedUnits, incompleteUnits, blockedUnits: [] };
  if (unverified || (historySignal.unverified && undraftedUnits.length)) {
    const reason = unverified ? inventoryReason : historySignal.reason;
    return { ...base, state: 'unverified', suggest: '/scr:scan', reason };
  }
  const blocked = new Map();
  try {
    const contexts = root ? unitFiles(root, '', 'CONTEXT') : new Map();
    let remaining = PLAN_TEXT_LIMIT;
    const hasQuestion = (file) => {
      const size = fs.lstatSync(path.join(root, file)).size;
      if (size > remaining) throw new Error('Plan text exceeds the inspection budget.');
      const source = readSource(root, file);
      if (!source) throw new Error('Plan evidence changed during inspection.');
      remaining -= Buffer.byteLength(source.text);
      return hasBlockingQuestion(source.text);
    };
    for (const unit of new Set([...undraftedUnits, ...contexts.keys()])) {
      if (drafted.has(unit)) continue;
      const files = [...(plans.get(unit) ?? []), ...(contexts.get(unit) ?? [])];
      if (files.some(({ file }) => hasQuestion(file))) blocked.set(unit, 'blocked-question');
      else if (plans.has(unit) && planChecks.get(unit) === 'flagged') blocked.set(unit, 'check-flagged');
    }
  } catch {
    return { ...base, state: 'unverified', suggest: '/scr:scan' };
  }
  const blockedUnits = [...blocked.keys()].sort((a, b) => a - b);
  const nextUnit = Math.min(undraftedUnits[0] ?? Infinity, blockedUnits[0] ?? Infinity);
  if (Number.isFinite(nextUnit)) {
    const state = blocked.get(nextUnit) ?? (drafted.size || incomplete.size ? 'partially-drafted' : 'ready-to-draft');
    const command = { 'blocked-question': '/scr:discuss', 'check-flagged': '/scr:plan' }[state] ?? '/scr:draft';
    return { ...base, state, blockedUnits, nextUnit, suggest: commandWithUnit(command, nextUnit) };
  }
  return plans.size
    ? { ...base, state: 'covered', nextUnit: null, suggest: null }
    : { ...base, state: 'missing', suggest: '/scr:plan' };
}

function releasePlanObjection(plan, explicitRequest = false) {
  if (plan.incompleteUnits?.length) return 'draft-incomplete';
  if (!explicitRequest && (plan.state === 'unverified' || plan.blockedUnits?.length)) return 'plan-blocked';
  return null;
}

function planRouteObjection(plan, command, explicitRequest) {
  const base = baseCommandRef(command);
  const args = command.trim().split(/\s+/).slice(1);
  const unit = /^\d+$/.test(args[0] ?? '') ? Number(args[0]) : null;
  if (base === '/scr:draft') {
    if (plan.state === 'unverified') return 'plan-inspection-incomplete';
    if (plan.blockedUnits?.some(blocked => unit === null || unit === blocked)) return 'plan-blocked';
  }
  if (['/scr:publish', '/scr:prepublish-review', '/scr:compliance-check', '/scr:export',
    '/scr:multi-publish', '/scr:build-ebook', '/scr:build-print'].includes(base)) {
    return releasePlanObjection(plan, explicitRequest);
  }
  if (base === '/scr:editor-review' && plan.incompleteUnits?.length &&
      (unit === null || plan.incompleteUnits.includes(unit))) return 'draft-incomplete';
  return null;
}

function detectReviewCoverage({ inspectionComplete, reviewedUnits, missingUnits, unverifiedUnits }, gaps) {
  const nextUnit = missingUnits[0] ?? null;
  const state = !inspectionComplete ? 'unverified' : nextUnit
    ? (reviewedUnits.length ? 'partial' : 'missing')
    : (reviewedUnits.length ? 'covered' : 'none');
  return {
    state, reviewedUnits, missingUnits, nextUnit, inspectionComplete,
    ...(!inspectionComplete && { unverifiedUnits, gaps }),
    suggest: inspectionComplete && nextUnit ? commandWithUnit('/scr:editor-review', nextUnit) : null,
  };
}

function detectStyleGuideSignal(manuscriptDir, config) {
  try {
    return inspectProjectGuide(manuscriptDir, config?.voice);
  } catch {
    return { state: 'profiled-unverified', calibrated: false, suggest: '/scr:voice-test',
      reason: 'Guide or calibration could not be verified.' };
  }
}

function detectNotesSignal(manuscriptDir) {
  const noteFiles = [
    ...listFiles(path.join(manuscriptDir, 'notes'), { extensions: ['.md', '.txt'], recursive: true }),
    path.join(manuscriptDir, 'NOTES.md'),
    path.join(manuscriptDir, 'TODO.md'),
  ].filter(pathExists);
  const pending = noteFiles.filter((file) => containsAny(readText(file), ['TODO', 'FIXME', 'UNRESOLVED', 'QUESTION:', 'NOTE:']));
  return {
    state: pending.length ? 'pending' : 'none',
    count: pending.length,
    files: pending.map((file) => path.relative(manuscriptDir, file)),
    suggest: pending.length ? '/scr:check-notes' : null,
  };
}

function detectTrackSignal(manuscriptDir) {
  const tracks = readJson(path.join(manuscriptDir, 'tracks.json'));
  const proposals = listFiles(path.join(manuscriptDir, 'proposals'), { extensions: ['.md'], recursive: true });
  const activeTracks = Array.isArray(tracks?.tracks)
    ? tracks.tracks.filter((track) => track && track.status !== 'merged')
    : [];
  let state = 'none';
  let suggest = null;
  if (proposals.length > 0) {
    state = 'proposal-ready';
    suggest = '/scr:editor-review --proposal';
  } else if (activeTracks.length > 0) {
    state = 'active';
    suggest = '/scr:track';
  }
  return {
    state,
    activeCount: activeTracks.length,
    proposalCount: proposals.length,
    suggest,
  };
}

function detectPublishingSignal(manuscriptDir, draftFiles) {
  const frontMatter = countMarkdownFiles(path.join(manuscriptDir, 'front-matter'));
  const backMatter = countMarkdownFiles(path.join(manuscriptDir, 'back-matter'));
  const blurb = anyPathExists([
    path.join(manuscriptDir, 'marketing', 'BLURB.md'),
    path.join(manuscriptDir, 'marketing', 'blurb.md'),
    path.join(manuscriptDir, 'output', 'blurb.md'),
  ]);
  const ebookCover = anyPathExists([
    path.join(manuscriptDir, 'build', 'ebook-cover.jpg'),
    path.join(manuscriptDir, 'build', 'ebook-cover.png'),
  ]);
  const printCover = anyPathExists([
    path.join(manuscriptDir, 'build', 'paperback-cover.pdf'),
    path.join(manuscriptDir, 'build', 'hardcover-cover.pdf'),
  ]);
  const promptFiles = countFiles(path.join(manuscriptDir, 'illustrations', 'cover'), ['.md']);
  const prepublishReview = anyPathExists([
    path.join(manuscriptDir, 'reviews', 'PREPUBLISH-REVIEW.md'),
    path.join(manuscriptDir, 'PREPUBLISH-REVIEW.md'),
  ]);
  const complianceReview = anyPathExists([
    path.join(manuscriptDir, 'reviews', 'PLATFORM-COMPLIANCE.md'),
    path.join(manuscriptDir, 'PLATFORM-COMPLIANCE.md'),
  ]);
  const gaps = [];
  if (draftFiles.length > 0 && frontMatter === 0) gaps.push('front-matter');
  if (draftFiles.length > 0 && backMatter === 0) gaps.push('back-matter');
  if (draftFiles.length > 0 && !blurb) gaps.push('blurb');
  if (draftFiles.length > 0 && !ebookCover && promptFiles === 0) gaps.push('cover-art');
  const state = gaps.length
    ? 'gaps'
    : draftFiles.length && !prepublishReview
      ? 'editorial-review-needed'
      : draftFiles.length && !complianceReview
        ? 'compliance-needed'
        : draftFiles.length
          ? 'ready'
          : 'not-started';
  let suggest = null;
  if (gaps.length) {
    suggest = `/scr:${gaps[0]}`;
  } else if (state === 'editorial-review-needed') {
    suggest = '/scr:prepublish-review';
  } else if (state === 'compliance-needed') {
    suggest = '/scr:compliance-check';
  }
  return {
    state,
    frontMatter,
    backMatter,
    blurb,
    ebookCover,
    printCover,
    coverPrompts: promptFiles,
    prepublishReview,
    complianceReview,
    gaps,
    suggest,
  };
}

function listReviewFiles(root, relative, gaps) {
  const directory = path.join(root, relative);
  let entries;
  try {
    const stat = fs.lstatSync(directory, { throwIfNoEntry: false });
    if (!stat) return [];
    if (!stat.isDirectory()) {
      const kind = stat.isSymbolicLink() ? 'a symbolic link' : 'not a directory';
      gaps.push(relative + ' is ' + kind + '. Inspect the original diagnostic records.');
      return [];
    }
    entries = fs.readdirSync(directory, { withFileTypes: true });
  } catch {
    gaps.push('Could not list ' + relative + '. Check diagnostic directory access.');
    return [];
  }
  return entries.flatMap(entry => {
    if (entry.name === 'council') return [];
    const source = path.posix.join(relative, entry.name);
    if (entry.isDirectory()) return listReviewFiles(root, source, gaps);
    if (entry.isSymbolicLink()) {
      gaps.push(source + ' is a symbolic link. Inspect the original diagnostic records.');
      return [];
    }
    return entry.isFile() && ['.md', '.txt'].includes(path.extname(entry.name)) ? [source] : [];
  });
}

function scanReviewSignals(manuscriptDir) {
  const pending = [];
  const gaps = [];
  const contextFiles = [];
  let root;
  try {
    root = rootFor(manuscriptDir);
  } catch {
    gaps.push('Could not inspect diagnostic reviews. Check manuscript directory access.');
    return { pending, gaps, contextFiles };
  }
  for (const directory of ['reviews', 'reports', 'voice', 'continuity', 'translation']) {
    for (const source of listReviewFiles(root, directory, gaps)) {
      if (directory === 'reviews') {
        contextFiles.push(path.join(manuscriptDir, source));
        if (path.posix.dirname(source) === directory && REVIEW.test(path.posix.basename(source))) continue;
      }
      let file;
      try {
        file = readSource(root, source);
      } catch {
        // The report changed, exceeded its budget or could not be read safely.
      }
      if (!file) gaps.push('Could not inspect ' + source + '. Check diagnostic report access.');
      else if (containsAny(file.text, REVIEW_KEYWORDS)) pending.push(path.normalize(source));
    }
  }
  return { pending, gaps, contextFiles };
}

function findNewestOutput(manuscriptDir) {
  const outputDirs = [
    path.join(manuscriptDir, 'output'),
    path.join(manuscriptDir, 'build'),
    path.join(manuscriptDir, 'exports'),
  ];
  return newestMtime(outputDirs.flatMap((dir) => listFiles(dir, { recursive: true })));
}

function hasCurrentTranslationReport(manuscriptDir, language, newestInput) {
  try {
    const report = readSourcePrefix(rootFor(manuscriptDir), `translation/${language}/BACK-TRANSLATION-REPORT.md`, 16 * 1024);
    if (!report || report.mtime < newestInput) return false;
    const section = /^##[ \t]+/m.exec(report.text);
    if (report.truncated && !section) return false;
    const header = section ? report.text.slice(0, section.index) : report.text;
    return !/^[ \t]*\*\*Review status:\*\*[ \t]*(?:partial|blocked|unverified)\b/im.test(header);
  } catch {
    return false;
  }
}

function detectTranslationSignal(manuscriptDir, config, draftFiles) {
  const translationDir = path.join(manuscriptDir, 'translation');
  const configuredTargets = [
    ...(Array.isArray(config?.target_languages) ? config.target_languages : []),
    ...(Array.isArray(config?.translation?.target_languages) ? config.translation.target_languages : []),
    ...(Array.isArray(config?.translations) ? config.translations : []),
  ];
  const translationFiles = listFiles(translationDir, { recursive: true });
  const translatedDrafts = new Map();
  for (const file of translationFiles) {
    const [language, group, ...parts] = path.relative(translationDir, file).split(path.sep);
    if (!/^[a-z]{2,3}(?:-[a-zA-Z0-9]{2,8})*$/i.test(language)) continue;
    if (group !== 'drafts' || !/DRAFT\.md$/i.test(parts.at(-1) || '')) continue;
    const stat = fs.lstatSync(file, { throwIfNoEntry: false });
    if (stat?.isFile()) translatedDrafts.set(language, Math.max(translatedDrafts.get(language) || 0, stat.mtimeMs));
  }
  const bodyDir = path.join(manuscriptDir, 'drafts', 'body');
  const newestSource = translatedDrafts.size > 0
    ? newestMtime(draftFiles.filter(file => path.dirname(file) === bodyDir && DRAFT.test(path.basename(file))))
    : 0;
  const pendingLanguage = [...translatedDrafts].find(([language, newestDraft]) =>
    !hasCurrentTranslationReport(manuscriptDir, language, Math.max(newestSource, newestDraft)))?.[0];
  if (translationFiles.length > 0 || configuredTargets.length > 0) {
    return {
      state: 'follow-up available',
      count: translationFiles.length,
      configuredTargets,
      verificationPending: Boolean(pendingLanguage),
      language: pendingLanguage || null,
    };
  }
  return {
    state: 'none',
    count: 0,
    configuredTargets: [],
  };
}

function detectHistorySignal(root) {
  const planChecks = new Map();
  const historySignal = { state: 'present', lastFailed: false };
  try {
    if (!root) throw new Error('Could not verify the manuscript directory.');
    const stat = fs.lstatSync(path.join(root, 'HISTORY.log'), { throwIfNoEntry: false });
    if (stat?.isFile() && stat.size > HISTORY_LIMIT) {
      historySignal.unverified = true;
      historySignal.reason = 'HISTORY.log exceeds the 10 MiB inspection limit. Verify unresolved plan checks before manually archiving the log and preserve their records.';
      return { historySignal, planChecks };
    }
    const log = readSource(root, 'HISTORY.log', { maxBytes: HISTORY_LIMIT });
    if (!log) return { historySignal: { state: 'missing', lastFailed: false }, planChecks };
    let last = '';
    for (const line of log.text.split(/\r?\n/)) {
      if (!line.trim()) continue;
      last = line;
      if (!line.includes(' | scr:plan | ')) continue;
      const [, command, ...fields] = line.split(' | ');
      if (command !== 'scr:plan' || fields.at(-1) !== 'outcome=ok') continue;
      const unit = Number(fields.find(field => /^unit=\d+$/.test(field))?.slice(5));
      const check = fields.find(field => /^check=(READY|[1-9]\d*-flagged)$/i.test(field))?.slice(6);
      if (!Number.isSafeInteger(unit) || unit < 1 || !check) continue;
      planChecks.set(unit, check.toUpperCase() === 'READY' ? 'ready' : 'flagged');
    }
    historySignal.lastFailed = /\b(fail|failed|error|blocked)\b/i.test(last);
  } catch {
    historySignal.unverified = true;
  }
  return { historySignal, planChecks };
}

function detectContextSignal(manuscriptDir, draftFiles) {
  const contextPath = path.join(manuscriptDir, 'CONTEXT.md');
  const statePath = path.join(manuscriptDir, 'STATE.md');
  const contextStat = safeStat(contextPath);
  const stateStat = safeStat(statePath);
  const newestDraft = newestMtime(draftFiles);

  if (!contextStat) {
    return { state: 'missing', suggest: '/scr:save' };
  }
  if (stateStat && contextStat.mtimeMs < stateStat.mtimeMs) {
    return { state: 'stale', suggest: '/scr:scan' };
  }
  if (newestDraft > 0 && contextStat.mtimeMs < newestDraft) {
    return { state: 'stale', suggest: '/scr:save' };
  }
  return { state: 'fresh', suggest: null };
}

const CONTEXT_HEALTH_LIMITS = {
  watch: 45000,
  tight: 80000,
  critical: 120000,
};

function estimateTextTokens(byteCount) {
  return Math.ceil(byteCount / 4);
}

function fileByteSize(filePath) {
  const stat = safeStat(filePath);
  return stat && stat.isFile() ? stat.size : 0;
}

function newestFiles(files, limit) {
  return files
    .map((file) => ({ file, mtime: safeStat(file)?.mtimeMs || 0 }))
    .sort((a, b) => b.mtime - a.mtime)
    .slice(0, limit)
    .map((entry) => entry.file);
}

function detectContextHealth(manuscriptDir, draftFiles, reviewCandidates) {
  const coreFiles = [
    'STYLE-GUIDE.md',
    'CONTEXT.md',
    'STATE.md',
    'OUTLINE.md',
    'RECORD.md',
    'WORK.md',
    'config.json',
  ].map((name) => path.join(manuscriptDir, name));
  const reviewFiles = newestFiles(reviewCandidates, 3);
  const planFiles = newestFiles(listFiles(path.join(manuscriptDir, 'plans'), { extensions: ['.md'], recursive: true }), 3);
  const recentDrafts = newestFiles(draftFiles, 5);
  const uniqueFiles = [...new Set([...coreFiles, ...planFiles, ...recentDrafts, ...reviewFiles])].filter(pathExists);
  const files = uniqueFiles.map((file) => ({
    file: path.relative(manuscriptDir, file),
    bytes: fileByteSize(file),
  }));
  const estimatedBytes = files.reduce((sum, file) => sum + file.bytes, 0);
  const estimatedTokens = estimateTextTokens(estimatedBytes);
  let state = 'ok';
  let suggest = null;
  if (estimatedTokens >= CONTEXT_HEALTH_LIMITS.critical) {
    state = 'critical';
    suggest = '/scr:thread';
  } else if (estimatedTokens >= CONTEXT_HEALTH_LIMITS.tight) {
    state = 'tight';
    suggest = '/scr:save';
  } else if (estimatedTokens >= CONTEXT_HEALTH_LIMITS.watch) {
    state = 'watch';
    suggest = '/scr:health --context';
  }
  return {
    state,
    estimatedTokens,
    estimatedBytes,
    fileCount: files.length,
    limits: { ...CONTEXT_HEALTH_LIMITS },
    largestFiles: files.sort((a, b) => b.bytes - a.bytes).slice(0, 5),
    suggest,
  };
}

function detectExportSignal(manuscriptDir, sourceFiles) {
  const newestSource = newestMtime(sourceFiles);
  const newestOutput = findNewestOutput(manuscriptDir);
  if (newestOutput === 0) {
    return { state: sourceFiles.length ? 'missing' : 'none', suggest: sourceFiles.length ? '/scr:export' : null };
  }
  if (newestSource > newestOutput) {
    return { state: 'stale', suggest: '/scr:export' };
  }
  return { state: 'fresh', suggest: null };
}

function detectSaveSignal(historySignal, draftFiles) {
  if (draftFiles.length === 0) return { state: 'clean', suggest: null };
  if (historySignal.state === 'missing') return { state: 'unsaved manuscript changes', suggest: '/scr:save' };
  return { state: 'clean', suggest: null };
}

function chooseLifecycleRecommendation(signals, counts) {
  if (!signals.hasProject) {
    return {
      command: '/scr:new-work',
      reason: 'No .manuscript directory was found.',
      alternatives: ['/scr:demo', '/scr:import', '/scr:profile-writer'],
    };
  }
  if (!signals.hasState) {
    return {
      command: '/scr:scan',
      reason: 'The project is missing STATE.md.',
      alternatives: ['/scr:health', '/scr:next'],
    };
  }
  if (signals.history.lastFailed) {
    return {
      command: '/scr:troubleshoot',
      reason: 'The last history entry appears to have failed.',
      alternatives: ['/scr:scan', '/scr:health'],
    };
  }
  if (signals.stateDrift) {
    return {
      command: '/scr:scan',
      reason: 'STATE.md records a different draft count from the current manuscript.',
      alternatives: ['/scr:health', '/scr:progress'],
    };
  }
  if (signals.context.state === 'stale') {
    return {
      command: signals.context.suggest || '/scr:scan',
      reason: 'CONTEXT.md is older than the current project state.',
      alternatives: ['/scr:progress', '/scr:resume-work'],
    };
  }
  if (signals.tracks?.state === 'proposal-ready') {
    return {
      command: signals.tracks.suggest,
      reason: `${signals.tracks.proposalCount} revision proposal(s) are waiting for review.`,
      alternatives: ['/scr:track', '/scr:compare', '/scr:progress'],
    };
  }
  if (signals.styleGuide?.state === 'missing' || signals.styleGuide?.state === 'template') {
    return {
      command: signals.styleGuide.suggest || '/scr:profile-writer',
      reason: 'STYLE-GUIDE.md is not populated with a usable writer voice profile yet.',
      alternatives: ['/scr:import', '/scr:discuss', '/scr:next'],
    };
  }
  if (signals.styleGuide?.state === 'profiled-unverified') {
    return {
      command: signals.styleGuide.suggest || '/scr:voice-test',
      reason: 'A voice profile exists but has not passed the calibration gate yet.',
      alternatives: ['/scr:profile-writer --refine', '/scr:discuss', '/scr:progress'],
    };
  }
  const planReasons = {
    'unverified': signals.plan.reason || 'Verify the plan, draft and check evidence before drafting.',
    'blocked-question': `Unit ${signals.plan.nextUnit} has an unresolved blocking question.`,
    'check-flagged': `Unit ${signals.plan.nextUnit} needs fixes from its latest plan check.`,
    'ready-to-draft': `Unit ${signals.plan.nextUnit} has a plan and is ready to draft.`,
    'partially-drafted': signals.plan.incompleteUnits?.includes(signals.plan.nextUnit)
      ? `Unit ${signals.plan.nextUnit} still has planned parts to draft.`
      : `Unit ${signals.plan.nextUnit} has a plan but no draft yet.`,
  };
  const planReason = planReasons[signals.plan.state];
  if (planReason) {
    const drafting = baseCommandRef(signals.plan.suggest) === '/scr:draft';
    return {
      command: signals.plan.suggest,
      reason: planReason,
      alternatives: drafting ? ['/scr:plan', '/scr:voice-test', '/scr:progress'] : ['/scr:progress', '/scr:scan'],
    };
  }
  const pending = pendingRevisionRecommendation(signals);
  if (pending) return { ...pending, alternatives: ['/scr:progress', '/scr:scan'] };
  if (signals.reviews.diagnosticCount > 0) {
    return {
      command: '/scr:editor-review',
      reason: `${signals.reviews.diagnosticCount} diagnostic report(s) still look unresolved.`,
      alternatives: ['/scr:voice-check', '/scr:continuity-check', '/scr:progress'],
    };
  }
  if (signals.notes?.count > 0) {
    return {
      command: signals.notes.suggest,
      reason: `${signals.notes.count} note file(s) contain unresolved items.`,
      alternatives: ['/scr:progress', '/scr:scan', '/scr:next'],
    };
  }
  if (counts.drafts === 0) {
    return {
      command: '/scr:plan',
      reason: 'No draft files were found yet.',
      alternatives: ['/scr:discuss', '/scr:draft', '/scr:voice-test'],
    };
  }
  if (signals.reviewCoverage?.state === 'missing' || signals.reviewCoverage?.state === 'partial') {
    return {
      command: signals.reviewCoverage.suggest,
      reason: `Drafts exist but review coverage is ${signals.reviewCoverage.state}.`,
      alternatives: ['/scr:voice-check', '/scr:continuity-check', '/scr:progress'],
    };
  }
  const incompleteReview = signals.reviewCoverage?.state === 'unverified';
  const release = incompleteReview ? null : chooseReleaseRecommendation(signals);
  if (release) return release;
  if (signals.save.state !== 'clean') {
    return {
      command: signals.save.suggest || '/scr:save',
      reason: 'Draft files exist without a current history signal.',
      alternatives: ['/scr:progress', '/scr:scan'],
    };
  }
  if (incompleteReview) {
    return { command: '/scr:progress', reason: signals.reviewCoverage.gaps.join(' '), alternatives: ['/scr:help'] };
  }
  return {
    command: '/scr:progress',
    reason: 'Project state looks consistent. Check the current progress and completed units.',
    alternatives: ['/scr:editor-review', '/scr:save'],
  };
}

function chooseReleaseRecommendation(signals) {
  if (signals.translation.verificationPending) {
    return {
      command: `/scr:back-translate ${signals.translation.language}`,
      reason: 'Translated drafts need current meaning and target-style verification.',
      alternatives: ['/scr:cultural-adaptation', '/scr:multi-publish', '/scr:progress'],
    };
  }
  if (signals.publishing?.state === 'gaps' && signals.export.state === 'missing') {
    return {
      command: signals.publishing.suggest || '/scr:publish',
      reason: `Publishing prerequisites have gaps: ${signals.publishing.gaps.join(', ')}.`,
      alternatives: ['/scr:publish', '/scr:export', '/scr:progress'],
    };
  }
  if (signals.publishing?.state === 'editorial-review-needed') {
    return {
      command: signals.publishing.suggest || '/scr:prepublish-review',
      reason: 'Publishing prerequisites look present, but no final prepublish review report was found.',
      alternatives: ['/scr:polish', '/scr:publish --preflight', '/scr:export'],
    };
  }
  if (signals.publishing?.state === 'compliance-needed') {
    return {
      command: signals.publishing.suggest || '/scr:compliance-check',
      reason: 'The final policy and rights gate has not been recorded for this publishing route.',
      alternatives: ['/scr:publish --preflight', '/scr:prepublish-review', '/scr:progress'],
    };
  }
  if (signals.export.state === 'stale' || signals.export.state === 'missing') {
    return {
      command: signals.export.suggest || '/scr:export',
      reason: `Export output is ${signals.export.state}.`,
      alternatives: ['/scr:publish', '/scr:progress', '/scr:save'],
    };
  }
  return null;
}

function recommendationContext(options, config) {
  const registry = loadConstraints(options);
  const commands = options.commands || registry.commands;
  const workGroup = registry.work_types?.[config.work_type]?.group;
  const installed = options.availableCommandKeys == null
    ? null
    : new Set(Array.from(options.availableCommandKeys, baseCommandRef));
  const trigger = options.trigger ? baseCommandRef(options.trigger) : null;
  const shown = new Set(Array.from(options.shownCommands || [], baseCommandRef));
  const runtime = options.runtime || null;
  return {
    runtime,
    trigger,
    workGroup,
    reviewerIsolation: options.capabilities?.isolatedReviewers,
    describe: (command) => commands[baseCommandRef(command).slice(5)]?.description,
    request: typeof options.requestedCommand === 'string' && options.requestedCommand.trim()
      ? normalizeCommandRef(options.requestedCommand.trim())
      : null,
    canSuggest(command) {
      const base = baseCommandRef(command);
      return base !== '/scr:catch-up' || !shown.has(base);
    },
    availability(command) {
      const base = baseCommandRef(command);
      const key = base.slice(5);
      const definition = Object.hasOwn(commands, key) ? commands[key] : null;
      if (!definition || (installed && !installed.has(base))) return 'command-unavailable';
      if (key === 'council' && getCommandAutomationPolicy(command).lane === 'agent-ready' &&
          (options.capabilities?.isolatedReviewers === false || runtime === 'perplexity-desktop')) {
        return 'reviewer-isolation-unavailable';
      }
      const types = definition.available;
      const matchesWork = (type) => type === config.work_type || type === workGroup;
      if (config.work_type && (definition.hidden?.some(matchesWork) ||
          (Array.isArray(types) && !types.includes('all') && !types.some(matchesWork)))) {
        return 'work-type-unavailable';
      }
      return null;
    },
    isSuppressed(command) {
      const base = baseCommandRef(command);
      return base === '/scr:next' || base === trigger;
    },
  };
}

function councilCommand(scope, flag = '') {
  return ['/scr:council', flag, scope === 'book' ? '' : scope].filter(Boolean).join(' ');
}

function optionalRecommendations(signals) {
  const returnSignal = signals.returnVisit;
  const catchUp = returnSignal && {
    command: '/scr:catch-up',
    reasonCode: returnSignal.milestone ? 'handoff-milestone' : 'dated-handoff',
    reason: returnSignal.milestone
      ? 'A draft milestone changed since your last handoff. Catch up before choosing the next action.'
      : `Your last confirmed handoff was ${returnSignal.elapsedDays} day(s) ago. Review what changed and what is open.`,
    evidence: [returnSignal.source],
  };
  const finding = signals.attention;
  const director = finding && {
    command: '/scr:director',
    reasonCode: finding.primary ? 'blocking-finding' : 'sourced-observation',
    reason: finding.summary,
    evidence: [finding.source],
    scope: String(finding.unit),
  };
  const panel = signals.editorial;
  let council = null;
  if (panel?.state === 'complete') {
    if (panel.finding) {
      council = {
        command: `/scr:editor-review --finding ${panel.finding}`,
        reasonCode: 'panel-decision',
        reason: 'The current editorial reading has a finding awaiting your decision.',
      };
    } else if (panel.comparable) {
      council = {
        command: councilCommand(panel.scope, '--compare'),
        reasonCode: 'comparable-panels',
        reason: 'Compare completed editorial readings of two revisions of the same scope.',
      };
    }
  } else if (panel) {
    const reasons = {
      partial: 'A partial editorial reading matches the current draft. Recover the missing coverage.',
      disagreement: 'The ordinary readings disagree. An editorial panel can examine the same evidence independently.',
      ready: 'This reviewed draft reached a milestone and has no completed panel for the current text.',
    };
    council = { command: councilCommand(panel.scope), reasonCode: `panel-${panel.state}`, reason: reasons[panel.state] };
  }
  if (council) {
    council.scope = panel.scope;
    council.evidence = panel.evidence;
  }
  return { catchUp, director, council };
}

function activePublication(signals, context) {
  if (!signals.hasProject) return false;
  const trigger = context.trigger?.slice(5);
  return ['prepublish-review', 'compliance-check', 'publish', 'export', 'multi-publish', 'build-ebook', 'build-print'].includes(trigger) ||
    signals.export.state === 'stale' || signals.publishing.prepublishReview || signals.publishing.complianceReview ||
    signals.publishing.frontMatter > 0 || signals.publishing.backMatter > 0 || signals.publishing.blurb;
}

function pendingRevisionRecommendation(signals) {
  const revisions = signals.openRevisions;
  if (revisions?.status === 'pending') {
    const { unit, reviews } = revisions.units[0];
    return {
      command: commandWithUnit('/scr:editor-review', unit),
      reason: `Read the existing review for Unit ${unit} with pending revision notes.`,
      evidence: reviews.concat(revisions.state?.source ?? []),
    };
  }
  if (signals.reviewCoverage?.inspectionComplete && revisions?.status === 'unverified' && (revisions.units.length || revisions.state)) {
    return { command: '/scr:scan', reason: 'Verify the open revision entries against workflow state and the reviews.' };
  }
  return null;
}

function rankedRecommendations(signals, lifecycle, context) {
  const { catchUp, director, council } = optionalRecommendations(signals);
  const lifecycleAlternatives = lifecycle.alternatives.map((command) => ({ command }));
  const confirmation = !signals.hasState || signals.history.lastFailed || signals.stateDrift || signals.context.state === 'stale' ||
    signals.tracks?.state === 'proposal-ready' || (signals.hasProject && !signals.styleGuide.calibrated);
  if (confirmation) {
    const canBrief = signals.hasState && catchUp && (
      signals.history.lastFailed || signals.stateDrift || signals.context.state === 'stale'
    );
    return [lifecycle, canBrief ? catchUp : null, ...lifecycleAlternatives];
  }
  const publicationReady = !releasePlanObjection(signals.plan);
  const gate = ((publicationReady && activePublication(signals, context)) || signals.translation.verificationPending)
    ? chooseReleaseRecommendation(signals)
    : null;
  if (gate) return [gate, ...gate.alternatives.map((command) => ({ command }))];
  const planned = !['none', 'missing', 'covered'].includes(signals.plan.state);
  const ordinary = ['missing', 'partial'].includes(signals.reviewCoverage?.state) ||
    signals.reviews.count > 0 || signals.openRevisions?.status === 'pending' || planned;
  const conditionalPanel = council && baseCommandRef(council.command) === '/scr:council'
    && getCommandAutomationPolicy(council.command).lane === 'agent-ready' && context.reviewerIsolation !== true;
  if (conditionalPanel) {
    council.reason += ' Check that the host can provide three isolated readings on the same model first.';
    council.alternativeOnly = true;
  }
  const councilFirst = !ordinary && !conditionalPanel && council &&
    ['panel-ready', 'panel-partial', 'panel-decision'].includes(council.reasonCode);
  return [
    signals.returnVisit?.primary ? catchUp : null,
    signals.attention?.primary ? director : null,
    councilFirst ? council : null,
    lifecycle,
    pendingRevisionRecommendation(signals),
    director,
    council,
    catchUp,
    ...lifecycleAlternatives,
  ];
}

function chooseRecommendation(signals, counts, context) {
  const lifecycle = chooseLifecycleRecommendation(signals, counts);
  const request = context.request && {
    command: context.request,
    reasonCode: 'explicit-request',
    reason: 'This matches your requested command and scope.',
  };
  const candidates = [request, ...rankedRecommendations(signals, lifecycle, context)].filter(Boolean);
  const seen = new Set();
  const suppressed = [];
  const eligible = candidates.filter(({ command }) => {
    if (seen.has(command)) return false;
    seen.add(command);
    const reason = context.isSuppressed(command) ? 'current-command'
      : !context.canSuggest(command) ? 'already-shown'
        : planRouteObjection(signals.plan, command, command === context.request) || context.availability(command);
    if (reason) suppressed.push({ command, reason });
    return !reason;
  });
  const fallback = ['/scr:help', '/scr:surface status']
    .find((candidate) => !context.isSuppressed(candidate) && !context.availability(candidate)) || null;
  const winner = eligible.find(item => !item.alternativeOnly);
  const alternates = eligible.filter(item => item !== winner);
  const alternateDetails = alternates.slice(0, 3).map(({ command, reason }) => ({
    command,
    reason: reason || context.describe(command),
  }));
  const command = winner?.command || fallback;
  return {
    command,
    reason: winner?.reason || (command
      ? context.describe(command) || `${lifecycle.reason} Use this installed command to identify the next step.`
      : 'No suitable follow-up is available in the current command surface.'),
    ...(winner?.reasonCode && { reasonCode: winner.reasonCode }),
    ...(winner?.scope && { scope: winner.scope }),
    ...(winner?.evidence && { evidence: winner.evidence }),
    alternatives: alternateDetails.map((alternate) => alternate.command),
    ...(alternateDetails.some(({ reason }) => reason) && { alternateDetails }),
    ...(suppressed.length > 0 && { suppressed }),
  };
}

function dedupeByCommand(items) {
  const seen = new Set();
  return items.filter((item) => {
    if (seen.has(item.command)) return false;
    seen.add(item.command);
    return true;
  });
}

function buildAutomationPlan(signals, recommendation, context) {
  const recommendationBase = baseCommandRef(recommendation.command);
  const policy = getCommandAutomationPolicy(recommendation.command);
  const localPolicy = LOCAL_ROUTE_POLICIES[recommendationBase];
  const manualPolicy = policy.lane === 'manual-gated' ? policy.reason : null;
  const spawnCandidates = [];
  const localCandidates = [];
  const manualGates = [];

  if (policy.agents?.length) {
    spawnCandidates.push({
      command: recommendation.command,
      agents: policy.agents,
      reason: policy.reason,
    });
  }
  if (signals.plan?.state === 'ready-to-draft' || signals.plan?.state === 'partially-drafted') {
    spawnCandidates.push({
      command: signals.plan.suggest || commandWithUnit('/scr:draft', signals.plan.nextUnit),
      agents: AGENT_ROUTE_POLICIES['/scr:draft'].agents,
      reason: 'planned units can be drafted by the drafter route',
    });
  }
  if (signals.reviewCoverage?.state === 'missing' || signals.reviewCoverage?.state === 'partial') {
    spawnCandidates.push({
      command: signals.reviewCoverage.suggest || commandWithUnit('/scr:editor-review', signals.reviewCoverage.nextUnit),
      agents: AGENT_ROUTE_POLICIES['/scr:editor-review'].agents,
      reason: 'drafts without review coverage should enter the review route',
    });
  }
  if (signals.translation?.verificationPending) {
    spawnCandidates.push({
      command: `/scr:back-translate ${signals.translation.language}`,
      ...AGENT_ROUTE_POLICIES['/scr:back-translate'],
    });
  }

  if (localPolicy) {
    localCandidates.push({ command: recommendation.command, reason: localPolicy });
  }
  if (signals.context?.state === 'stale') {
    localCandidates.push({ command: signals.context.suggest || '/scr:scan', reason: 'refresh stale context before chaining work' });
  }
  if (signals.contextHealth?.state === 'tight' || signals.contextHealth?.state === 'critical') {
    localCandidates.push({
      command: signals.contextHealth.suggest || '/scr:health --context',
      reason: `loaded context estimate is ${signals.contextHealth.state}`,
    });
  }
  if (signals.notes?.count > 0) {
    localCandidates.push({ command: '/scr:check-notes', reason: 'surface unresolved notes before the next writing route' });
  }
  if (signals.save?.state !== 'clean') {
    localCandidates.push({ command: signals.save.suggest || '/scr:save', reason: 'save manuscript changes before branching or packaging' });
  }

  if (manualPolicy) {
    manualGates.push({ command: recommendation.command, reason: manualPolicy });
  }
  if (signals.publishing?.state === 'gaps') {
    manualGates.push({
      command: '/scr:publish',
      reason: `publishing still needs ${signals.publishing.gaps.join(', ')}`,
    });
  }
  if (signals.publishing?.state === 'editorial-review-needed') {
    manualGates.push({
      command: '/scr:prepublish-review',
      reason: 'final editorial go/no-go belongs before publishing packages',
    });
  }
  if (signals.tracks?.state === 'active' || signals.tracks?.state === 'proposal-ready') {
    manualGates.push({
      command: signals.tracks.suggest || '/scr:track',
      reason: 'revision-track decisions belong to the writer',
    });
  }

  const visible = (items) => dedupeByCommand(items)
    .filter(({ command }) => !context.isSuppressed(command) && !context.availability(command)
      && !planRouteObjection(signals.plan, command, command === context.request));
  const spawns = visible(spawnCandidates);
  const helpers = visible(localCandidates);
  const gates = visible(manualGates);
  const recommendationIsManual = gates.some((gate) => gate.command === recommendation.command);
  const modeFromPolicy = ['/scr:catch-up', '/scr:director', '/scr:council', '/scr:quick-write', '/scr:scan']
    .includes(recommendationBase);
  return {
    mode: modeFromPolicy ? policy.lane : recommendationIsManual ? 'manual-gated' : spawns.length ? 'agent-ready' : helpers.length ? 'local-helper' : 'read-only',
    execution: 'recommendation-only',
    spawnCandidates: spawns,
    localCandidates: helpers,
    manualGates: gates,
  };
}

function analyzeProject(projectRoot = process.cwd(), options = {}) {
  const root = path.resolve(projectRoot);
  const manuscriptDir = options.manuscriptDir || path.join(root, '.manuscript');
  const hasProject = pathExists(manuscriptDir);
  const statePath = path.join(manuscriptDir, 'STATE.md');
  const config = readJson(path.join(manuscriptDir, 'config.json')) || {};
  const context = recommendationContext(options, config);

  if (!hasProject) {
    const signals = {
      hasProject: false,
      hasState: false,
      context: { state: 'none', suggest: null },
      contextHealth: { state: 'none', estimatedTokens: 0, estimatedBytes: 0, fileCount: 0, largestFiles: [], suggest: null },
      history: { state: 'none', lastFailed: false },
      reviews: { state: 'none', count: 0, files: [] },
      reviewCoverage: { state: 'none', suggest: null },
      readiness: { state: 'none', missing: [], suggest: null },
      plan: { state: 'none', count: 0, suggest: null },
      styleGuide: { state: 'none', calibrated: false, suggest: null },
      notes: { state: 'none', count: 0, files: [], suggest: null },
      tracks: { state: 'none', activeCount: 0, proposalCount: 0, suggest: null },
      translation: { state: 'none', count: 0, configuredTargets: [] },
      export: { state: 'none', suggest: null },
      publishing: { state: 'not-started', gaps: [], suggest: null },
      save: { state: 'clean', suggest: null },
    };
    const recommendation = chooseRecommendation(signals, { drafts: 0 }, context);
    const automation = buildAutomationPlan(signals, recommendation, context);
    return {
      projectRoot: root,
      manuscriptDir,
      runtime: context.runtime,
      commandUnit: config.command_unit || 'unit',
      workType: config.work_type || '',
      counts: { drafts: 0, plans: 0, reviews: 0 },
      progress: computeProgressLedger(manuscriptDir),
      signals,
      recommendation,
      automation,
    };
  }

  const draftFiles = listFiles(path.join(manuscriptDir, 'drafts'), { extensions: ['.md'], recursive: true });
  const { pending: diagnosticReviews, gaps: diagnosticGaps, contextFiles } = scanReviewSignals(manuscriptDir);
  const coverage = inspectDraftCoverage(manuscriptDir);
  const draftUnits = [...coverage.drafted].sort((a, b) => a - b).map(unit => ({ unit }));
  let ordinaryState;
  let unitReviews = [];
  let reviewGaps = [];
  try {
    const reviewRoot = rootFor(manuscriptDir);
    ordinaryState = readSource(reviewRoot, 'STATE.md');
    const collected = collectReviews(reviewRoot);
    unitReviews = collected.sources;
    reviewGaps = collected.gaps;
  } catch {
    reviewGaps.push('Could not inspect ordinary review evidence. Check access to the manuscript directory and STATE.md.');
  }
  if (coverage.unverified) reviewGaps.push(coverage.reason);
  const { reviewCoverage, openRevisions } = reviewEvidence(
    ordinaryState, draftUnits, unitReviews, config.command_unit, !reviewGaps.length);
  const reviewFiles = [...new Set(diagnosticReviews.concat(openRevisions.units.flatMap(item => item.reviews)))];
  const { historySignal, planChecks } = detectHistorySignal(coverage.root);
  const sourceFiles = [
    statePath,
    path.join(manuscriptDir, 'OUTLINE.md'),
    path.join(manuscriptDir, 'RECORD.md'),
    path.join(manuscriptDir, 'STYLE-GUIDE.md'),
    ...draftFiles,
  ].filter(pathExists);

  const signals = {
    hasProject: true,
    hasState: pathExists(statePath),
    context: detectContextSignal(manuscriptDir, draftFiles),
    contextHealth: detectContextHealth(manuscriptDir, draftFiles, contextFiles),
    history: historySignal,
    readiness: detectProjectReadiness(manuscriptDir),
    plan: detectPlanSignal(coverage, planChecks, historySignal),
    styleGuide: detectStyleGuideSignal(manuscriptDir, config),
    reviews: {
      state: reviewFiles.length ? 'pending' : diagnosticGaps.length ? 'unverified' : 'none',
      count: reviewFiles.length,
      diagnosticCount: diagnosticReviews.length,
      diagnosticGaps,
      files: reviewFiles,
    },
    reviewCoverage: detectReviewCoverage(reviewCoverage, reviewGaps),
    openRevisions,
    notes: detectNotesSignal(manuscriptDir),
    tracks: detectTrackSignal(manuscriptDir),
    translation: detectTranslationSignal(manuscriptDir, config, draftFiles),
    export: detectExportSignal(manuscriptDir, sourceFiles),
    publishing: detectPublishingSignal(manuscriptDir, draftFiles),
    save: detectSaveSignal(historySignal, draftFiles),
  };
  const progress = computeProgressLedger(manuscriptDir, coverage);
  let decisions = [];
  let scope = null;
  const hasMemory = ['director', 'reviews/council'].some(dir => pathExists(path.join(manuscriptDir, dir)));
  if (hasMemory) {
    try {
      scope = identity(rootFor(manuscriptDir));
      decisions = readDecisions(manuscriptDir, { track: scope.track });
    } catch {
      signals.editorialWarning = 'Unable to verify this work, track or decision history. Inspect it before acting.';
    }
  }
  if (Array.isArray(options.decisions)) decisions = options.decisions;
  signals.returnVisit = returnEvidence(manuscriptDir, config, options);
  signals.attention = signals.editorialWarning ? null
    : attentionEvidence(manuscriptDir, config, signals.plan.nextUnit, decisions, context.workGroup, scope);
  if (signals.attention?.warning) {
    signals.directorWarning = signals.attention.warning;
    signals.attention = null;
  }
  const draftCount = readText(statePath).match(/^\s*-?\s*\*\*Units drafted:\*\*\s*(\d+)(?:[ \t]+of[ \t]+\d+)?[ \t]*$/im);
  signals.stateDrift = Boolean(progress.state === 'verified' && draftCount && Number(draftCount[1]) !== progress.drafted);
  signals.editorial = signals.editorialWarning || progress.state === 'unverified' ? null
    : editorialEvidence(manuscriptDir, config, draftFiles, progress, ledgerOutlineUnitCount(manuscriptDir), decisions, scope, signals.plan.nextUnit);
  if (signals.editorial?.warning) {
    signals.editorialWarning = signals.editorial.warning;
    signals.editorial = null;
  }
  const counts = {
    drafts: draftFiles.length,
    plans: signals.plan.count,
    reviews: reviewFiles.length,
  };
  const recommendation = chooseRecommendation(signals, counts, context);
  const automation = buildAutomationPlan(signals, recommendation, context);
  return {
    projectRoot: root,
    manuscriptDir,
    runtime: context.runtime,
    commandUnit: config.command_unit || 'unit',
    workType: config.work_type || '',
    counts,
    progress,
    signals,
    recommendation,
    automation,
  };
}

function formatProactiveChecks(analysis, options = {}) {
  const { signals } = analysis;
  const progress = analysis.progress || {};
  const runtime = options.runtime || analysis.runtime;
  const trigger = baseCommandRef(options.trigger || '/scr:next');
  const suggest = (command) => {
    if (!command) return '';
    if (runtime !== 'opencode') return `, suggest ${command}`;
    const base = baseCommandRef(command);
    if (base === trigger || (analysis.availableCommandKeys && !analysis.availableCommandKeys.includes(base.slice(5)))) return '';
    return `, suggest ${commandRefToOpenCodeInvocation(command)}`;
  };
  const stateLine = signals.hasProject
    ? `  State: ${signals.hasState ? (signals.stateDrift ? `stale${suggest('/scr:scan')}` : 'fresh') : `missing${suggest('/scr:scan')}`}`
    : `  Project: missing${suggest('/scr:new-work')}`;
  const progressLine = progress.state === 'unverified'
    ? `  Progress: unverified. ${progress.reason}`
    : progress.total
      ? `  Progress: ${progress.bar} ${progress.done}/${progress.total} done (${progress.percent}%), ${progress.inProgress} in progress, ${progress.untouched} untouched`
      : '  Progress: no units yet';
  const coverage = signals.reviewCoverage;
  const revisions = signals.openRevisions;
  const coverageDetails = [
    coverage?.reviewedUnits?.length && 'reviewed units ' + coverage.reviewedUnits.join(', '),
    coverage?.missingUnits?.length && 'missing units ' + coverage.missingUnits.join(', '),
    coverage?.unverifiedUnits?.length && 'unverified units ' + coverage.unverifiedUnits.join(', '),
  ].filter(Boolean);
  const pendingUnits = revisions?.units.filter(item => item.status === 'pending').map(item => item.unit) ?? [];
  const uncertainUnits = revisions?.units.filter(item => item.status === 'unverified').map(item => item.unit) ?? [];
  const pending = pendingRevisionRecommendation(signals);
  const pendingDetails = pendingUnits.length ? 'Unit ' + pendingUnits.join(', ') : '';
  const uncertainDetails = revisions?.status === 'unverified'
    ? 'unverified' + (uncertainUnits.length ? ' for unit ' + uncertainUnits.join(', ') : '') : '';
  const diagnosticGaps = signals.reviews.diagnosticGaps ?? [];
  const diagnosticCount = signals.reviews.diagnosticCount ?? 0;
  const diagnostics = diagnosticCount
    ? `${diagnosticCount} potential follow-up(s)${diagnosticGaps.length ? ', inspection incomplete' : ''}`
    : diagnosticGaps.length ? 'unverified' : 'none';
  return [
    'Proactive checks:',
    stateLine,
    ...(signals.directorWarning ? ['  ' + signals.directorWarning] : []),
    ...(signals.editorialWarning ? ['  Editorial history: ' + signals.editorialWarning] : []),

    progressLine,
    `  Readiness: ${signals.readiness?.state || 'none'}${signals.readiness?.missing?.length ? `, missing ${signals.readiness.missing.join(', ')}` : ''}`,
    `  Session: ${signals.context.state}${suggest(signals.context.suggest)}`,
    `  Context health: ${signals.contextHealth?.state || 'none'}${signals.contextHealth?.estimatedTokens ? `, about ${signals.contextHealth.estimatedTokens} tokens` : ''}${suggest(signals.contextHealth?.suggest)}`,
    `  Plans: ${signals.plan?.state || 'none'}${suggest(signals.plan?.suggest)}${signals.plan?.reason ? '. ' + signals.plan.reason : ''}`,
    `  Open revisions: ${[pendingDetails, uncertainDetails].filter(Boolean).join(', ') || 'none recorded'}${suggest(pending?.command)}`,
    `  Review coverage: ${[coverage?.state || 'none', ...coverageDetails].join(', ')}${suggest(coverage?.suggest)}`,
    ...(coverage?.gaps ?? []).map(gap => '  Review inspection: ' + gap),
    `  Diagnostic reviews: ${diagnostics}`,
    ...diagnosticGaps.map(gap => '  Diagnostic review inspection: ' + gap),
    `  Notes: ${signals.notes?.count ? `${signals.notes.count} pending${suggest(signals.notes.suggest)}` : 'none'}`,
    `  Tracks: ${signals.tracks?.state || 'none'}${suggest(signals.tracks?.suggest)}`,
    `  Translation: ${signals.translation.state}`,
    `  Publishing: ${signals.publishing?.state || 'none'}${signals.publishing?.gaps?.length ? `, gaps ${signals.publishing.gaps.join(', ')}` : ''}`,
    `  Export: ${signals.export.state}${suggest(signals.export.suggest)}`,
    `  Save: ${signals.save.state}${suggest(signals.save.suggest)}`,
  ].join('\n');
}

function formatAutomationStatus(analysis, options = {}) {
  const trigger = options.trigger || '/scr:next';
  const runtime = options.runtime || analysis.runtime;
  const render = runtime === 'opencode' ? commandRefToOpenCodeInvocation : (command) => command;
  const localOperation = options.localOperation || 'auto-invoke engine: read-only';
  const autoInvoked = options.autoInvoked || 'none';
  const automation = analysis.automation || { mode: 'read-only', spawnCandidates: [], localCandidates: [], manualGates: [] };
  const candidateAgentLines = automation.spawnCandidates.length
    ? automation.spawnCandidates.map((candidate) => `- ${render(candidate.command)}: ${candidate.agents.join(', ')} (${candidate.reason})`)
    : ['- none'];
  const localCandidateLines = automation.localCandidates.length
    ? automation.localCandidates.map((candidate) => `- ${render(candidate.command)}: ${candidate.reason}`)
    : ['- none'];
  const manualGateLines = automation.manualGates.length
    ? automation.manualGates.map((gate) => `- ${render(gate.command)}: ${gate.reason}`)
    : ['- none'];
  return [
    'Automation status:',
    `Trigger: ${render(trigger)}`,
    `Mode: read-only (candidates: ${automation.mode})`,
    'Spawned agents:',
    '- none',
    'Candidate agents:',
    ...candidateAgentLines,
    'Local operations:',
    `- ${localOperation}`,
    `- state route computed: ${analysis.signals.hasProject ? 'yes' : 'no project'}`,
    'Candidate local helpers:',
    ...localCandidateLines,
    'Manual gates:',
    ...manualGateLines,
    'Auto-invoked:',
    `- ${autoInvoked}`,
    `Why: ${analysis.recommendation.reason}`,
  ].join('\n');
}

function renderCommand(command, runtime) {
  if (runtime === 'opencode') return command ? commandRefToOpenCodeInvocation(command) : command;
  const match = /^\/scr:([^ ]+)(.*)$/.exec(command);
  if (!match) return command;
  const [, name, args] = match;
  const dashed = name.replaceAll(':', '-');
  if (runtime === 'codex') return `$scr-${dashed}${args}`;
  if (runtime === 'claude-code') return `/scr-${dashed}${args}`;
  if (runtime === 'perplexity-desktop') {
    return `Open commands/scr/${name.replaceAll(':', '/')}.md${args ? ` (arguments:${args})` : ''}`;
  }
  return command;
}

function formatRecommendation(analysis, options = {}) {
  const { command, reason, alternatives } = analysis.recommendation;
  if (!command) return `Next commands:\n- ${reason}`;
  const render = (value) => renderCommand(value, options.runtime || analysis.runtime);
  return [
    'Next commands:',
    `- \`${render(command)}\`: ${reason}`,
    ...alternatives.slice(0, 3).map((alternate) => {
      const explanation = analysis.recommendation.alternateDetails?.find((detail) => detail.command === alternate)?.reason;
      return `- \`${render(alternate)}\`: ${explanation || 'An alternative for this step.'}`;
    }),
  ].join('\n');
}

function formatReport(analysis, options = {}) {
  return [
    formatProactiveChecks(analysis, options),
    '',
    formatAutomationStatus(analysis, options),
    '',
    formatRecommendation(analysis, options),
  ].join('\n');
}

function getRuntimeAgentSupport(runtimeKey) {
  const support = DEFAULT_RUNTIME_SUPPORT[runtimeKey] || null;
  if (!support) return null;
  return {
    ...support,
    modelPolicy: support.modelPolicy || DEFAULT_MODEL_POLICY,
    adaptationDocs: MODEL_ADAPTATION_DOCS.slice(),
  };
}

function listRuntimeAgentSupport() {
  return Object.entries(DEFAULT_RUNTIME_SUPPORT).map(([key]) => ({
    key,
    ...getRuntimeAgentSupport(key),
  }));
}

function getPackageRoot() {
  return path.resolve(__dirname, '..');
}

function loadConstraints(options = {}) {
  const constraintsPath = options.constraintsPath || path.join(getPackageRoot(), 'data', 'CONSTRAINTS.json');
  const constraints = readJson(constraintsPath);
  return constraints && constraints.commands ? constraints : { commands: {}, command_intents: {}, command_families: {}, dependencies: {} };
}

function expectedCommandCount(options = {}) {
  return Object.keys(loadConstraints(options).commands || {}).length;
}

function getExpectedAgentNames(options = {}) {
  if (Array.isArray(options.agentNames) && options.agentNames.length > 0) {
    return options.agentNames.slice().sort();
  }
  const agentsRoot = options.agentsRoot || path.join(getPackageRoot(), 'agents');
  const files = listFiles(agentsRoot, { extensions: ['.md'], recursive: false })
    .filter((file) => {
      const content = readText(file);
      const normalized = content.charCodeAt(0) === 0xFEFF ? content.slice(1) : content;
      if (!normalized.startsWith('---\n') && !normalized.startsWith('---\r\n')) return false;
      const end = normalized.search(/\r?\n(?:---|\.\.\.)\r?\n/);
      if (end < 0) return false;
      const frontmatter = normalized.slice(0, end);
      return /^name:\s*\S+/m.test(frontmatter) && /^description:\s*\S+/m.test(frontmatter);
    })
    .map((file) => path.basename(file, '.md'))
    .sort();
  return files.length ? files : DEFAULT_AGENT_NAMES.slice().sort();
}

function collectSafeApplyActions(projectRoot = process.cwd(), options = {}) {
  const analysis = options.analysis || analyzeProject(projectRoot, options);
  const actions = [
    {
      name: 'status sweep',
      command: 'scriveno status',
      status: 'ran',
      mutation: false,
      reason: 'computed the current route, local-helper, agent, and manual-gate state',
    },
  ];

  const readOnlyHelpers = new Set(['/scr:progress', '/scr:session-report', '/scr:check-notes', '/scr:health', '/scr:validate']);
  const writeOrInstallHelpers = new Set(['/scr:save', '/scr:scan', '/scr:sync']);

  for (const candidate of analysis.automation.localCandidates || []) {
    const command = candidate.command;
    if (readOnlyHelpers.has(command)) {
      actions.push({
        name: command.replace('/scr:', ''),
        command,
        status: 'ready',
        mutation: false,
        reason: candidate.reason,
      });
    } else if (writeOrInstallHelpers.has(command)) {
      actions.push({
        name: command.replace('/scr:', ''),
        command,
        status: 'skipped',
        mutation: true,
        reason: `${candidate.reason}; safe apply reports this instead of writing files`,
      });
    } else {
      actions.push({
        name: command.replace('/scr:', ''),
        command,
        status: 'suggested',
        mutation: null,
        reason: candidate.reason,
      });
    }
  }

  for (const candidate of analysis.automation.spawnCandidates || []) {
    actions.push({
      name: candidate.command.replace('/scr:', ''),
      command: candidate.command,
      status: 'agent-candidate',
      mutation: null,
      reason: `${candidate.agents.join(', ')}: ${candidate.reason}`,
    });
  }

  for (const gate of analysis.automation.manualGates || []) {
    actions.push({
      name: gate.command.replace('/scr:', ''),
      command: gate.command,
      status: 'manual-gate',
      mutation: true,
      reason: gate.reason,
    });
  }

  return {
    projectRoot: analysis.projectRoot,
    trigger: options.trigger || 'scriveno status --apply-safe',
    appliedCount: actions.filter((action) => action.status === 'ran').length,
    skippedCount: actions.filter((action) => action.status === 'skipped' || action.status === 'manual-gate').length,
    safeToRunCount: actions.filter((action) => action.status === 'ready').length,
    agentCandidateCount: actions.filter((action) => action.status === 'agent-candidate').length,
    actions,
  };
}

function formatSafeApplyReport(result, runtime) {
  const render = runtime === 'opencode' ? commandRefToOpenCodeInvocation : (command) => command;
  const actionLines = result.actions.length
    ? result.actions.map((action) => {
      const mutation = action.mutation === false ? 'read-only' : action.mutation === true ? 'writes or external action' : 'host-dependent';
      return `- ${render(action.command)}: ${action.status} (${mutation}) - ${action.reason}`;
    })
    : ['- none'];
  return [
    'Safe apply status:',
    `Trigger: ${render(result.trigger)}`,
    `Project: ${result.projectRoot}`,
    `Read-only checks run: ${result.appliedCount}`,
    `Safe helpers ready: ${result.safeToRunCount}`,
    `Agent candidates: ${result.agentCandidateCount}`,
    `Manual or write-gated actions: ${result.skippedCount}`,
    'Actions:',
    ...actionLines,
  ].join('\n');
}

function selectRuntimeAudit(options = {}) {
  const home = path.resolve(options.homeDir || os.homedir());
  const project = path.resolve(options.projectRoot || process.cwd());
  function scopeState(root, scope) {
    const dataDir = options.dataDir || path.join(root, '.scriveno');
    const scopes = Object.keys(RUNTIMES).map((key) => runtimeSurfacePaths(key, root, scope));
    const discoveredRuntimes = scopes.filter((paths) => [
      ...paths.markerDirs.map((dir) => path.join(dir, PROFILE_MARKER)),
      path.join(paths.manifestDir, RUNTIME_MANIFEST),
      path.join(paths.manifestDir, '.scriveno-installed.json'),
    ].some((file) => scopedFile(root, file, scope).state === 'present')
      || readOpenCodeLegacyProfile(paths)?.detected).map(({ runtimeKey }) => runtimeKey);
    const settingsFile = scopedFile(root, path.join(dataDir, 'settings.json'), scope);
    const settings = parseRuntimeJson(settingsFile);
    const recorded = Array.isArray(settings?.runtimes) && settings.runtimes.length
      ? settings.runtimes : [settings?.runtime];
    const recordedRuntimes = recorded.filter((key) => Object.hasOwn(RUNTIMES, key));
    const expected = [...new Set([...recordedRuntimes, ...discoveredRuntimes])];
    const requested = options.runtimeKeys?.length ? options.runtimeKeys : expected;
    const paths = scopes.filter(({ runtimeKey }) => requested.includes(runtimeKey));
    return { scope, dataDir, settings, recordedRuntimes, discoveredRuntimes, paths };
  }
  if (options.scope === 'global') return scopeState(home, 'global');
  const local = scopeState(project, 'project');
  if (options.scope === 'project' || local.settings || local.discoveredRuntimes.length) return local;
  return scopeState(home, 'global');
}

function parseRuntimeJson(file) {
  if (file.state !== 'present') return null;
  try {
    const value = JSON.parse(file.content);
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

function profileName(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    return normalizeSurfaceProfile(value);
  } catch {
    return null;
  }
}

function readRuntimeManifest(paths) {
  const file = path.join(paths.manifestDir, RUNTIME_MANIFEST);
  const record = scopedFile(paths.root, file, paths.scope);
  const manifest = parseRuntimeJson(record);
  const valid = manifest?.runtime === paths.runtimeKey
    && manifest.installer === 'scriveno' && manifest.schema === 1
    && manifest.files && typeof manifest.files === 'object' && !Array.isArray(manifest.files)
    && Object.values(manifest.files).every((digest) => typeof digest === 'string' && /^[a-f0-9]{64}$/.test(digest));
  return { file, state: record.state, manifest: valid ? manifest : null };
}

function readOpenCodeLegacyProfile(paths) {
  if (!paths.legacyCommands) return null;
  const file = path.join(paths.legacyCommands, PROFILE_MARKER);
  const marker = scopedFile(paths.root, file, paths.scope);
  const ownership = readRuntimeManifest({ ...paths, manifestDir: paths.legacyCommands });
  if (marker.state === 'missing' && ownership.state === 'missing') return null;
  const markerProfile = profileName(marker.content?.toString('utf8'));
  const manifestProfile = profileName(ownership.manifest?.profile);
  return {
    file: marker.state !== 'missing' ? file : ownership.file,
    profile: markerProfile || manifestProfile,
    detected: marker.state === 'present' || ownership.state === 'present',
    invalid: (marker.state !== 'missing' && !markerProfile)
      || (ownership.state !== 'missing' && !manifestProfile)
      || Boolean(markerProfile && manifestProfile && markerProfile !== manifestProfile),
  };
}

function installedIdentity(entry, file, paths) {
  const text = file.content.toString('utf8');
  if (entry.kind === 'command' && paths.runtimeKey === 'opencode') {
    const source = `${entry.id.replaceAll(':', '/')}.md`;
    const marker = `<!-- scriveno-installed-command runtime:opencode command:/scr:${entry.id} source:${source} -->`;
    if (!text.includes(marker) || !/^\$ARGUMENTS$/m.test(text)) return 'stale';
  }
  if (entry.kind === 'alias' || (entry.kind === 'skill' && paths.runtimeKey === 'codex')) {
    const skill = path.basename(path.dirname(entry.file));
    const pointers = [...text.matchAll(/^Installed command file: (.+)$/gm)];
    const expected = entry.kind === 'alias' ? 'do' : entry.id;
    if (pointers.length !== 1 || (paths.runtimeKey === 'codex' && !text.includes(`name: "${skill}"`)) ||
        !text.includes(`Execute Scriveno's \`/scr:${expected}\``)) return 'stale';
    const pointer = pointers[0][1].trim();
    if (path.isAbsolute(pointer) || path.win32.isAbsolute(pointer)) return 'stale';
    const target = path.resolve(path.dirname(entry.file), pointer);
    if (target !== entry.target) return 'misplaced';
    const targetStatus = scopedFile(paths.root, target, paths.scope).state;
    return targetStatus === 'present' ? null : targetStatus;
  }
  if (entry.kind === 'agent') {
    const frontmatter = text.match(/^\uFEFF?---\r?\n([\s\S]*?)\r?\n(?:---|\.\.\.)(?:\r?\n|$)/)?.[1];
    const name = frontmatter?.match(/^name:[ \t]*["']?([a-z0-9-]+)["']?[ \t]*$/m)?.[1];
    if (name !== entry.id) return 'stale';
    if (entry.id.startsWith('editorial-') && !/^tools: Read\r?$/m.test(frontmatter)) return 'stale';
  }
  if (entry.kind === 'metadata') {
    const names = [...text.matchAll(/^name[ \t]*=[ \t]*"([^"]+)"[ \t]*$/gm)];
    if (entry.id.startsWith('editorial-') && !/^sandbox_mode = "read-only"\r?$/m.test(text)) return 'stale';
    if (names.length !== 1 || names[0][1] !== entry.id || !/^developer_instructions = ".+"$/m.test(text)) return 'stale';
  }
  return null;
}

function inspectInstalledAgent(entry, paths, manifest) {
  const record = scopedFile(paths.root, entry.file, paths.scope);
  if (record.state !== 'present') return record.state;
  return installedIdentity(entry, record, paths)
    || (manifest && record.digest !== manifest.files[entry.key] ? 'stale' : null);
}

function inspectAgentAvailability(options = {}) {
  const { paths: surfaces } = selectRuntimeAudit(options);
  const agentNames = getExpectedAgentNames(options);
  const runtimes = [];

  for (const paths of surfaces) {
    const runtimeKey = paths.runtimeKey;
    const support = getRuntimeAgentSupport(runtimeKey);

    if (runtimeKey === 'perplexity-desktop') {
      const guideReady = scopedFile(paths.root, path.join(paths.guide, 'SETUP.md'), paths.scope).state === 'present';
      runtimes.push({
        runtime: runtimeKey,
        label: support.label,
        scope: paths.scope,
        status: guideReady ? 'guided-ready' : 'guided-missing',
        nativeSpawn: support.nativeSpawn,
        fallback: support.fallback,
        modelPolicy: support.modelPolicy,
        adaptationDocs: support.adaptationDocs,
        agentsDir: null,
        promptCount: 0,
        missingPrompts: agentNames,
        metadataCount: 0,
        missingMetadata: [],
      });
      continue;
    }

    const agentsDir = paths.agents;
    const entries = runtimeFileEntries(paths, [], agentNames);
    const { manifest } = readRuntimeManifest(paths);
    const missing = (kind) => entries.filter((entry) => entry.kind === kind && inspectInstalledAgent(entry, paths, manifest))
      .map(({ id }) => id);
    const missingPrompts = missing('agent');
    const missingMetadata = missing('metadata');
    const promptCount = agentNames.length - missingPrompts.length;
    const metadataCount = paths.metadata === 'toml' ? agentNames.length - missingMetadata.length : 0;
    let status = 'missing';
    if (missingPrompts.length === 0 && missingMetadata.length === 0 && support.metadata === 'toml') {
      status = 'metadata-ready';
    } else if (missingPrompts.length === 0) {
      status = 'prompt-fallback-ready';
    }

    runtimes.push({
      runtime: runtimeKey,
      label: support.label,
      scope: paths.scope,
      status,
      nativeSpawn: support.nativeSpawn,
      fallback: support.fallback,
      modelPolicy: support.modelPolicy,
      adaptationDocs: support.adaptationDocs,
      agentsDir,
      promptCount,
      missingPrompts,
      metadataCount,
      missingMetadata,
    });
  }

  return {
    checkedAt: new Date().toISOString(),
    expectedAgents: agentNames,
    runtimes,
  };
}

function formatAgentAvailabilityReport(report) {
  const lines = [
    'Agent availability:',
    `Expected agents: ${report.expectedAgents.join(', ')}`,
  ];
  for (const runtime of report.runtimes) {
    lines.push(`- ${runtime.label}: ${runtime.status}`);
    if (runtime.scope) lines.push(`  Scope: ${runtime.scope}`);
    if (runtime.agentsDir) lines.push(`  Agents: ${runtime.agentsDir}`);
    lines.push(`  Prompts: ${runtime.promptCount}/${report.expectedAgents.length}`);
    if (runtime.missingPrompts.length) lines.push(`  Missing prompts: ${runtime.missingPrompts.join(', ')}`);
    if (runtime.missingMetadata.length) lines.push(`  Missing metadata: ${runtime.missingMetadata.join(', ')}`);
    lines.push(`  Fallback: ${runtime.fallback}`);
    lines.push(`  Model policy: ${runtime.modelPolicy}`);
    if (runtime.adaptationDocs?.length) lines.push(`  Adaptation docs: ${runtime.adaptationDocs.join(', ')}`);
  }
  return lines.join('\n');
}

function findMisplacedFiles(paths, missing, manifest, expectedKeys, addIssue) {
  const wanted = new Map(missing.map((entry) => [manifest?.files[entry.key], entry]).filter(([digest]) => digest));
  if (!wanted.size) return;
  const roots = [...new Set([paths.commands, paths.agents, paths.skills, paths.guide].filter(Boolean))];
  let budget = 2048;
  function scan(dir, depth) {
    if (depth > 4) return;
    const location = scopedDirectory(paths.root, dir, paths.scope);
    if (location.state !== 'present') return;
    let entries;
    try {
      entries = fs.readdirSync(location.path, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (budget-- <= 0 || !wanted.size) return;
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) scan(file, depth + 1);
      if (!entry.isFile() || !/\.(md|toml|txt)$/.test(entry.name)) continue;
      const key = path.relative(paths.root, file).split(path.sep).join('/');
      if (expectedKeys.has(key)) continue;
      const digest = scopedFile(paths.root, file, paths.scope).digest;
      const match = wanted.get(digest);
      if (match) {
        addIssue('misplaced', match.id, file, `Expected at ${match.file}`);
        wanted.delete(digest);
      }
    }
  }
  for (const dir of roots) scan(dir, 0);
}

function inspectRuntimeSmoke(options = {}) {
  const selection = selectRuntimeAudit(options);
  const { dataDir, settings, recordedRuntimes, discoveredRuntimes, paths: surfaces, scope } = selection;
  const constraints = loadConstraints(options);
  const expectedAgents = getExpectedAgentNames(options);
  const enginePath = path.join(dataDir, 'lib', 'auto-invoke-engine.js');
  const modelDocPaths = MODEL_ADAPTATION_DOCS.map((docPath) => path.join(dataDir, docPath));

  const runtimes = surfaces.map((paths) => {
    const runtime = paths.runtimeKey;
    const label = getRuntimeAgentSupport(runtime).label;
    const issues = [];
    const add = (kind, id, file, detail) => issues.push({ kind, id, file, detail });
    for (const guide of runtimeGuides(runtime)) {
      const file = path.join(dataDir, guide);
      const { state } = scopedFile(paths.root, file, paths.scope);
      if (state !== 'present') add(state, guide, file);
    }
    const profiles = new Set();
    let profileRecovery = false;
    const ownership = readRuntimeManifest(paths);
    const { manifest } = ownership;
    let hasProfileRecord = ownership.state !== 'missing';
    for (const dir of paths.markerDirs) {
      const file = path.join(dir, PROFILE_MARKER);
      const marker = scopedFile(paths.root, file, paths.scope);
      hasProfileRecord ||= marker.state !== 'missing';
      if (marker.state !== 'present') {
        add(marker.state, 'profile', file);
        continue;
      }
      const profile = profileName(marker.content.toString('utf8'));
      if (profile) profiles.add(profile);
      else {
        profileRecovery = true;
        add('stale', 'profile', file, 'Unknown profile marker. Select the intended profile explicitly when repairing.');
      }
    }
    const manifestProfile = profileName(manifest?.profile);
    if (manifestProfile) profiles.add(manifestProfile);
    const legacy = !hasProfileRecord && readOpenCodeLegacyProfile(paths);
    if (legacy) {
      add(legacy.invalid ? 'stale' : 'misplaced', 'legacy OpenCode profile', legacy.file,
        legacy.invalid ? 'Select the intended profile explicitly when repairing.' : 'Reinstall or repair into the project .opencode directory.');
      if (legacy.invalid) profileRecovery = true;
      else profiles.add(legacy.profile);
    }
    if (profiles.size > 1) {
      profileRecovery = true;
      add('stale', 'profile', ownership.file, 'Conflicting profile markers or manifest. Select the intended profile explicitly when repairing.');
    }
    if (!manifest || !manifestProfile) {
      add(ownership.state === 'present' ? 'stale' : ownership.state, 'ownership', ownership.file);
    }
    const recordedProfile = recordedRuntimes.includes(runtime) ? profileName(settings?.profile) : null;
    const profile = [...profiles][0] || recordedProfile || DEFAULT_SURFACE_PROFILE;
    const commandIds = resolveProfileCommandKeys(profile, constraints);
    const entries = runtimeFileEntries(paths, commandIds, expectedAgents);
    const expectedKeys = new Set(entries.map(({ key }) => key));
    const missing = [];
    const counts = {};
    for (const entry of entries) {
      const record = scopedFile(paths.root, entry.file, paths.scope);
      let issue = record.state === 'present' ? installedIdentity(entry, record, paths) : record.state;
      if (!issue && manifest && record.digest !== manifest.files[entry.key]) issue = 'stale';
      if (!issue) counts[entry.kind] = (counts[entry.kind] || 0) + 1;
      else add(issue, entry.id, entry.file);
      if (record.state === 'missing') missing.push(entry);
    }
    for (const key of Object.keys(manifest?.files || {})) {
      if (!expectedKeys.has(key)) add('extra', 'ownership', key, 'Listed in the installed manifest outside the selected inventory.');
    }
    findMisplacedFiles(paths, missing, manifest, expectedKeys, add);
    const engineReady = REQUIRED_SHARED_FILES.every(key =>
      scopedFile(paths.root, path.join(dataDir, key), paths.scope).state === 'present');
    const modelDocs = modelDocPaths.filter((file) => scopedFile(paths.root, file, paths.scope).state === 'present').length;
    const modelDocsReady = modelDocs === modelDocPaths.length;
    return {
      runtime, label, scope, profile, issues, paths,
      profileNeedsSelection: profileRecovery || (!profiles.size && !recordedProfile),
      ok: !issues.length && engineReady && modelDocsReady,
      commands: paths.guide ? Number(counts.guide === 3) : counts.command || 0,
      expectedCommands: paths.guide ? 1 : commandIds.size,
      skills: counts.skill || 0,
      agents: counts.agent || 0,
      expectedAgents: paths.guide ? 0 : expectedAgents.length,
      metadata: counts.metadata || 0,
      expectedMetadata: paths.metadata === 'toml' ? expectedAgents.length : 0,
      modelDocs, expectedModelDocs: modelDocPaths.length, engineReady, modelDocsReady,
    };
  });

  return {
    checkedAt: new Date().toISOString(),
    dataDir, enginePath, scope, expectedAgents, recordedRuntimes, discoveredRuntimes,
    expectedCommands: runtimes.length === 1 ? runtimes[0].expectedCommands : Object.keys(constraints.commands).length,
    ok: runtimes.length > 0 && runtimes.every((result) => result.ok),
    runtimes,
  };
}

function formatRuntimeSmokeReport(report) {
  const lines = [
    'Runtime smoke status:',
    `Recorded runtimes: ${report.recordedRuntimes.join(', ') || 'none'}`,
    `Discovered runtimes: ${report.discoveredRuntimes.join(', ') || 'none'}`,
    `Shared engine: ${report.enginePath} (${report.runtimes.some((runtime) => runtime.engineReady) ? 'present' : 'missing'})`,
    `Overall: ${report.ok ? 'pass' : 'needs attention'}`,
  ];
  for (const runtime of report.runtimes) {
    lines.push(`- ${runtime.label}: ${runtime.ok ? 'pass' : 'needs attention'}`);
    lines.push(`  Scope: ${runtime.scope}. Profile: ${runtime.profile}.`);
    lines.push(`  Commands: ${runtime.commands}/${runtime.expectedCommands}`);
    if (runtime.skills) lines.push(`  Skills: ${runtime.skills}`);
    if (runtime.expectedAgents) lines.push(`  Agent prompts: ${runtime.agents}/${runtime.expectedAgents}`);
    if (runtime.expectedMetadata) lines.push(`  Agent metadata: ${runtime.metadata}/${runtime.expectedMetadata}`);
    lines.push(`  Shared engine: ${runtime.engineReady ? 'present' : 'missing'}`);
    lines.push(`  Model docs: ${runtime.modelDocs}/${runtime.expectedModelDocs}`);
    for (const { kind, id, file, detail } of runtime.issues) {
      lines.push(`  ${kind} ${id}: ${file}${detail ? ` (${detail})` : ''}`);
    }
  }
  return lines.join('\n');
}

function buildRouteGraph(options = {}) {
  const constraints = options.commands ? options : loadConstraints(options);
  const commands = constraints.commands || {};
  const categories = {};
  const lanes = {};
  const commandFamilies = {};
  const familyNamesByCommand = {};

  for (const [familyKey, family] of Object.entries(constraints.command_families || {})) {
    const declaredCommands = Array.isArray(family?.commands) ? family.commands : [];
    const knownCommands = declaredCommands.filter((name) => commands[name]);
    const missingCommands = declaredCommands.filter((name) => !commands[name]);
    const hub = family?.hub && commands[family.hub] ? family.hub : knownCommands[0] || null;
    commandFamilies[familyKey] = {
      label: family?.label || familyKey,
      hub,
      description: family?.description || '',
      commandCount: knownCommands.length,
      commands: knownCommands,
      missingCommands,
    };
    for (const commandName of knownCommands) {
      familyNamesByCommand[commandName] = familyNamesByCommand[commandName] || [];
      familyNamesByCommand[commandName].push(familyKey);
    }
  }

  const nodes = Object.entries(commands).map(([name, command]) => {
    const policy = getCommandAutomationPolicy(name, command);
    const modes = Object.entries(MODE_ROUTE_POLICIES[policy.ref] || {}).map(([flag, mode]) => ({
      command: `${policy.ref} ${flag}`,
      ...mode,
      agents: mode.agents || [],
    }));
    categories[command.category || 'uncategorized'] = (categories[command.category || 'uncategorized'] || 0) + 1;
    lanes[policy.lane] = (lanes[policy.lane] || 0) + 1;
    return {
      id: `/scr:${name}`,
      name,
      category: command.category || 'uncategorized',
      families: familyNamesByCommand[name] || [],
      lane: policy.lane,
      level: policy.level,
      available: command.available || [],
      reason: policy.reason,
      agents: policy.agents || [],
      ...(modes.length > 0 && { modes }),
    };
  });

  const edges = [];
  for (const [intent, names] of Object.entries(constraints.command_intents || {})) {
    for (let i = 0; i < names.length - 1; i++) {
      if (commands[names[i]] && commands[names[i + 1]]) {
        edges.push({ from: `/scr:${names[i]}`, to: `/scr:${names[i + 1]}`, type: 'intent-order', label: intent });
      }
    }
  }
  for (const [chainName, entries] of Object.entries(constraints.dependencies || {})) {
    if (!Array.isArray(entries)) continue;
    const commandEntries = entries.filter((entry) => entry && typeof entry === 'object' && entry.command);
    for (let i = 0; i < commandEntries.length - 1; i++) {
      const from = commandEntries[i].command;
      const to = commandEntries[i + 1].command;
      if (commands[from] && commands[to]) {
        edges.push({ from: `/scr:${from}`, to: `/scr:${to}`, type: 'dependency-chain', label: chainName });
      }
    }
  }
  for (const [familyKey, family] of Object.entries(commandFamilies)) {
    if (!family.hub) continue;
    if (commands.help && family.hub !== 'help') {
      edges.push({ from: '/scr:help', to: `/scr:${family.hub}`, type: 'family-discovery', label: familyKey });
    }
    for (const commandName of family.commands) {
      if (commandName !== family.hub) {
        edges.push({ from: `/scr:${family.hub}`, to: `/scr:${commandName}`, type: 'family-member', label: familyKey });
      }
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    commandCount: nodes.length,
    edgeCount: edges.length,
    categories,
    lanes,
    familyCount: Object.keys(commandFamilies).length,
    commandFamilies,
    agentRoutes: nodes.filter(node => node.lane === 'agent-ready' || node.lane === 'agent-or-local' ||
      node.modes?.some(mode => mode.agents.length > 0)).length,
    localRoutes: nodes.filter((node) => node.lane === 'local-helper').length,
    manualRoutes: nodes.filter((node) => node.lane === 'manual-gated').length,
    readOnlyRoutes: nodes.filter((node) => node.lane === 'read-only').length,
    priorityFixtures: [...ROUTE_PRIORITY_FIXTURES, ...EDITORIAL_PRIORITY_FIXTURES]
      .filter(({ expectedCommand }) => Object.hasOwn(commands, baseCommandRef(expectedCommand).slice(5))),
    nodes,
    edges,
  };
}

function formatRouteGraphReport(graph) {
  const laneLines = Object.entries(graph.lanes)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([lane, count]) => `- ${lane}: ${count}`);
  const familyLines = Object.entries(graph.commandFamilies || {})
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, family]) => `- ${family.label}: /scr:${family.hub || 'none'} -> ${family.commandCount} commands`);
  return [
    'Route graph audit:',
    `Commands: ${graph.commandCount}`,
    `Edges: ${graph.edgeCount}`,
    `Command families: ${graph.familyCount || 0}`,
    `Agent-capable routes: ${graph.agentRoutes}`,
    `Local-helper routes: ${graph.localRoutes}`,
    `Manual-gated routes: ${graph.manualRoutes}`,
    `Read-only routes: ${graph.readOnlyRoutes}`,
    'Automation lanes:',
    ...laneLines,
    'Command families:',
    ...familyLines,
  ].join('\n');
}

// Use the same installed inventory when called through status or the standalone engine.
// Legacy surfaces can be checked directly even when no ownership manifest exists.
function analyzeInstalledProject(projectRoot, trigger, options = {}) {
  const audit = { projectRoot, ...options };
  const { settings, paths, discoveredRuntimes, recordedRuntimes } = selectRuntimeAudit(audit);
  const runtime = options.runtimeKeys?.[0] || settings?.runtime || (paths.length === 1 ? paths[0].runtimeKey : undefined);
  const surface = paths.find(({ runtimeKey }) => runtimeKey === runtime);
  let availableCommandKeys;
  if (surface && !surface.guide && (runtime === 'opencode'
      || discoveredRuntimes.includes(runtime) || recordedRuntimes.includes(runtime))) {
    const checked = inspectRuntimeSmoke({ ...audit, runtimeKeys: [runtime] }).runtimes[0];
    const invalid = new Set(checked.issues.map(({ id }) => id));
    availableCommandKeys = [...resolveProfileCommandKeys(checked.profile)].filter(id => !invalid.has(id));
  }
  const analysis = analyzeProject(projectRoot, { trigger, runtime, availableCommandKeys, capabilities: options.capabilities });
  if (runtime === 'opencode') analysis.availableCommandKeys = availableCommandKeys || [];
  return analysis;
}

function reviewerCapability(flag, existing) {
  if (existing || !/^--isolated-reviewers=(true|false)$/.test(flag)) {
    throw new Error('Supply --isolated-reviewers=true or --isolated-reviewers=false only once.');
  }
  return { isolatedReviewers: flag.endsWith('=true') };
}

function parseCliArgs(argv) {
  const out = {
    projectRoot: process.cwd(),
    trigger: '/scr:next',
    json: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--project') {
      out.projectRoot = argv[++i] || out.projectRoot;
    } else if (arg.startsWith('--project=')) {
      out.projectRoot = arg.slice('--project='.length);
    } else if (arg === '--trigger') {
      out.trigger = argv[++i] || out.trigger;
    } else if (arg.startsWith('--trigger=')) {
      out.trigger = arg.slice('--trigger='.length);
    } else if (arg === '--runtime') {
      out.runtime = argv[++i];
    } else if (arg.startsWith('--runtime=')) {
      out.runtime = arg.slice('--runtime='.length);
    } else if (arg.startsWith('--isolated-reviewers')) {
      out.capabilities = reviewerCapability(arg, out.capabilities);
    } else if (arg === '--json') {
      out.json = true;
    }
  }
  return out;
}

if (require.main === module) {
  const args = parseCliArgs(process.argv.slice(2));
  const analysis = analyzeInstalledProject(args.projectRoot, args.trigger, {
    runtimeKeys: args.runtime ? [args.runtime] : [], capabilities: args.capabilities,
  });
  if (args.json) {
    console.log(JSON.stringify(analysis, null, 2));
  } else {
    console.log(formatReport(analysis, { trigger: args.trigger }));
  }
}

// Progress ledger: deterministic deliverable-progress computation from disk.
// See docs/progress-protocol.md. Additive helper used by /scr:progress and any
// runtime that loads this module, so the ledger is consistent across hosts.
function ledgerUnitFileMap(dir, suffixRegex) {
  const found = new Map();
  let entries;
  try {
    if (!fs.lstatSync(dir, { throwIfNoEntry: false })?.isDirectory()) return found;
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch (err) {
    return found;
  }
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const match = entry.name.match(suffixRegex);
    if (match) {
      found.set(parseInt(match[1], 10), path.join(dir, entry.name));
    }
  }
  return found;
}

function mergeUnitFileMaps(target, source) {
  for (const [unit, file] of source.entries()) {
    if (!target.has(unit)) target.set(unit, file);
  }
  return target;
}

function ledgerOutlineUnitCount(manuscriptDir) {
  let text;
  try {
    text = fs.readFileSync(path.join(manuscriptDir, 'OUTLINE.md'), 'utf8');
  } catch (err) {
    return 0;
  }
  const tableRows = text.match(/^\|\s*\d+\s*\|/gm);
  if (tableRows && tableRows.length) {
    return tableRows.length;
  }
  const numberedLines = text.match(/^\s*\d+[.)]\s+\S/gm);
  return numberedLines ? numberedLines.length : 0;
}

function ledgerBar(done, total, width) {
  const cells = width || 10;
  const filled = total > 0 ? Math.round((done / total) * cells) : 0;
  const clamped = Math.max(0, Math.min(cells, filled));
  return '█'.repeat(clamped) + '░'.repeat(cells - clamped);
}

function ledgerReferencedUnits(text) {
  const units = new Set();
  const pattern = /\b(?:unit|chapter|scene|section|act|part|surah|procedure|poem)\s*#?\s*(\d+)\b/gi;
  let match;
  while ((match = pattern.exec(text)) !== null) {
    const unit = parseInt(match[1], 10);
    if (unit > 0) units.add(unit);
  }
  return units;
}

function stateOpenRevisionUnits(manuscriptDir) {
  const text = readText(path.join(manuscriptDir, 'STATE.md'));
  const open = new Set();
  for (const line of text.split(/\r?\n/)) {
    if (!/(open revisions|unresolved review|editor notes.*awaiting revision|awaiting revision|revisions pending)/i.test(line)) {
      continue;
    }
    for (const unit of ledgerReferencedUnits(line)) open.add(unit);
  }
  return open;
}

function stateSubmittedUnits(manuscriptDir) {
  const text = readText(path.join(manuscriptDir, 'STATE.md'));
  const submitted = new Set();
  for (const line of text.split(/\r?\n/)) {
    if (!/\b(submit|submitted)\b/i.test(line)) continue;
    for (const unit of ledgerReferencedUnits(line)) submitted.add(unit);
  }
  return submitted;
}

// Returns deliverable progress for a project's .manuscript directory: total
// units, per-stage counts, the done / in-progress / untouched buckets, a
// percent, a rendered bar, and the unit-number sets. Derived purely from disk
// (plan/draft/review files reconciled with the OUTLINE unit count).
function computeProgressLedger(manuscriptDir, coverage = inspectDraftCoverage(manuscriptDir)) {
  if (coverage.unverified) return { state: 'unverified', reason: coverage.reason };
  const { drafted, plans, incomplete } = coverage;
  const planned = new Set(plans.keys());
  const reviewFiles = ledgerUnitFileMap(path.join(manuscriptDir, 'reviews'), REVIEW);
  mergeUnitFileMaps(reviewFiles, ledgerUnitFileMap(manuscriptDir, LEGACY_REVIEW));
  const reviewed = new Set([...reviewFiles.keys()].filter(unit => !incomplete.has(unit)));
  const submitted = stateSubmittedUnits(manuscriptDir);
  for (const unit of incomplete) submitted.delete(unit);
  const state = { source: 'STATE.md', text: readText(path.join(manuscriptDir, 'STATE.md')) };
  const reviewSources = [...reviewed].map((unit) => {
    const file = reviewFiles.get(unit);
    return { unit, source: path.relative(manuscriptDir, file), text: readText(file) };
  });
  const { openRevisions } = reviewEvidence(state, [...drafted].map(unit => ({ unit })), reviewSources,
    readJson(path.join(manuscriptDir, 'config.json'))?.command_unit);
  const openReviews = new Set(openRevisions.units.map(item => item.unit));
  if (!openRevisions.state) {
    for (const unit of stateOpenRevisionUnits(manuscriptDir)) openReviews.add(unit);
  }
  for (const unit of submitted) {
    openReviews.delete(unit);
  }
  const doneUnits = new Set(submitted);
  for (const unit of reviewed) {
    if (!openReviews.has(unit)) doneUnits.add(unit);
  }

  const worked = new Set([...planned, ...drafted, ...reviewed, ...submitted]);
  const maxWorked = worked.size ? Math.max(...worked) : 0;
  const total = Math.max(ledgerOutlineUnitCount(manuscriptDir), worked.size, maxWorked);

  const done = doneUnits.size;
  const inProgress = [...worked].filter((unit) => !doneUnits.has(unit)).length;
  const untouched = Math.max(0, total - worked.size);
  const percent = total > 0 ? Math.round((done / total) * 100) : 0;

  return {
    state: 'verified',
    total,
    drafted: drafted.size,
    planned: planned.size,
    reviewed: reviewed.size,
    submitted: submitted.size,
    done,
    inProgress,
    untouched,
    percent,
    bar: ledgerBar(done, total, 10),
    units: {
      drafted: [...drafted].sort((a, b) => a - b),
      planned: [...planned].sort((a, b) => a - b),
      reviewed: [...reviewed].sort((a, b) => a - b),
      submitted: [...submitted].sort((a, b) => a - b),
      openReviews: [...openReviews].sort((a, b) => a - b),
      done: [...doneUnits].sort((a, b) => a - b),
    },
  };
}

module.exports = {
  AGENT_ROUTE_POLICIES,
  CATEGORY_ROUTE_POLICIES,
  DEFAULT_RUNTIME_SUPPORT,
  DEFAULT_MODEL_POLICY,
  MODEL_ADAPTATION_DOCS,
  runtimeGuides,
  REQUIRED_SHARED_FILES,
  DEFAULT_AGENT_NAMES,
  LOCAL_ROUTE_POLICIES,
  MANUAL_ROUTE_POLICIES,
  ROUTE_PRIORITY_FIXTURES,
  analyzeProject,
  buildRouteGraph,
  collectSafeApplyActions,
  expectedCommandCount,
  formatAgentAvailabilityReport,
  formatRouteGraphReport,
  formatProactiveChecks,
  formatAutomationStatus,
  formatRecommendation,
  formatReport,
  formatRuntimeSmokeReport,
  formatSafeApplyReport,
  getCommandAutomationPolicy,
  getExpectedAgentNames,
  getRuntimeAgentSupport,
  inspectAgentAvailability,
  inspectRuntimeSmoke,
  selectRuntimeAudit,
  readRuntimeManifest,
  readOpenCodeLegacyProfile,
  listRuntimeAgentSupport,
  parseCliArgs,
  reviewerCapability,
  analyzeInstalledProject,
  computeProgressLedger,
  detectContextHealth,
  estimateTextTokens,
};
