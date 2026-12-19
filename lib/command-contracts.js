const NEXT_COMMANDS_CONTRACT_HEADING = 'Next commands:';

const CLOSEOUT_POLICY = 'At closeout, use the shared read-only recommendation sweep with the current command as the trigger. With no shell access, follow the priority order in the installed /scr:next instructions. Suggest eligible commands in host syntax, excluding the trigger, /scr:next and unavailable commands. Show one action with a reason and up to three useful alternatives. A suggestion grants no execution, worker or write permission.';

const GENERATED_NEXT_COMMANDS_CONTRACT = `${CLOSEOUT_POLICY}

${NEXT_COMMANDS_CONTRACT_HEADING}
- Give the best runnable command and a concrete reason. If no next action can be verified, explain the available help or recovery path.`;

// Match only the shared source boilerplate so command-specific closeout rules stay in the prompt.
const SOURCE_CLOSEOUT = [
  'Every writer-facing response must end with one to four next-command suggestions. Each suggestion must include a short explanation of what that path will do.',
  '',
  'The final visible section of every writer-facing response must be the `Next commands:` block. This applies to successful completion, partial completion, blocked, stopped, validation-failed, and prerequisite-missing responses. Do not end with only a summary, report, checklist, external action, upload instruction, or prose-only options.',
  '',
  'Use the invocation style for the active runtime when writing command suggestions. Source command IDs use `/scr:*`; Claude Code installed commands use `/scr-*`; Codex installed skills use `$scr-*`. Suggest only runnable Scriveno commands that exist in the installed command surface. Do not invent adjacent workflow names.',
  '',
  'Use this format:',
  '',
  '```markdown',
  'Next commands:',
  '- `/scr:...`: One short sentence explaining what this path will do.',
  '- `/scr:...`: One short sentence explaining what this alternate path will do.',
  '```',
  '',
  'If exactly one path is clearly best, provide one suggestion. If two, three, or four useful paths exist, show them as alternatives. Do not force a linear path when the writer has a real choice.',
  '',
  'If the writer seems unsure or no specific next command is obvious, include this default option:',
  '',
  '```markdown',
  'Next commands:',
  '- `/scr:next`: Inspect the project state and choose the right next step.',
  '```',
  '',
  'If the command stops because a prerequisite is missing, suggest the command that fixes the prerequisite. Keep every explanation practical and writer-facing.',
].join('\n');

const INSTALLED_CLOSEOUT = 'Use the shared `docs/conversation.md` for Command closeouts and presentation preferences. On every outcome, end with `Next commands:` and one runnable action with a reason, plus up to three useful alternatives in host syntax. Use the read-only sweep or the fallback priority in /scr:next. Exclude the trigger, /scr:next and unavailable commands. Suggestions grant no permission. Prefer the command that fixes a blocker. If no action is verified, explain how to recover the command surface.';

const WORKER_COMMANDS = new Set([
  'autopilot', 'autopilot-publish', 'autopilot-translate', 'back-translate',
  'beta-reader', 'continuity-check', 'council', 'director', 'draft',
  'editor-review', 'map-manuscript', 'plan', 'prepublish-review', 'quick-write',
  'research', 'scan', 'track', 'translate', 'voice-check', 'voice-test',
].map(name => `/scr:${name}`));

const WORKER_ISOLATION_HEADING = '## Worker isolation preflight';
// The one native launch the protocol lists. Keep this id identical to the launch list row.
const NATIVE_AGENT_PROFILE = 'claude-2.1.353-agents-file';
const WORKER_ISOLATION = [
  WORKER_ISOLATION_HEADING,
  '',
  'Before dispatch read the installed `.scriveno/docs/subagent-spawning-protocol.md`. Its verified launch list overrides shorthand. ' +
  `Native \`Agent\` only via trusted-host profile \`${NATIVE_AGENT_PROFILE}\`, never in-project, interactive, plan, acceptEdits, T3 or untested. ` +
  'Give only the brief and verified inputs in host-enforced scope. No fallback for native-only. Otherwise use a listed fallback with no tools except one draft write. ' +
  'Do not probe or self-certify. If ineligible, withhold the brief. Report `unverified` and stop if required.',
].join('\n');

function prepareInstalledCommand(content) {
  if (content.includes(INSTALLED_CLOSEOUT)) return content;
  if (content.includes(SOURCE_CLOSEOUT)) return content.replace(SOURCE_CLOSEOUT, INSTALLED_CLOSEOUT);
  return `${content.trimEnd()}\n\n${INSTALLED_CLOSEOUT}\n`;
}

function prepareRuntimeCommand(content, commandRef) {
  if (typeof commandRef !== 'string' || !/^\/scr:[a-z0-9]+(?:[-:][a-z0-9]+)*$/.test(commandRef)) {
    throw new Error('A canonical Scriveno command reference is required for installation');
  }
  const installed = prepareInstalledCommand(content);
  if (!WORKER_COMMANDS.has(commandRef) || installed.includes(WORKER_ISOLATION_HEADING)) return installed;
  const commandTitle = installed.match(/^# [^\n]+\n/m);
  if (!commandTitle) throw new Error(`Missing command title for worker isolation preflight in ${commandRef}`);
  const insertAt = commandTitle.index + commandTitle[0].length;
  return `${installed.slice(0, insertAt)}\n${WORKER_ISOLATION}\n${installed.slice(insertAt)}`;
}

function hasNextCommandsContract(content) {
  return typeof content === 'string' && /^Next commands:\s*$/m.test(content);
}

function ensureNextCommandsContract(content) {
  const source = typeof content === 'string' ? content : String(content || '');
  if (source.includes(CLOSEOUT_POLICY)) return source;
  const addition = hasNextCommandsContract(source) ? CLOSEOUT_POLICY : GENERATED_NEXT_COMMANDS_CONTRACT;
  return `${source.trimEnd()}\n\n${addition}\n`;
}

module.exports = {
  NATIVE_AGENT_PROFILE,
  NEXT_COMMANDS_CONTRACT_HEADING,
  GENERATED_NEXT_COMMANDS_CONTRACT,
  hasNextCommandsContract,
  ensureNextCommandsContract,
  prepareInstalledCommand,
  prepareRuntimeCommand,
};
