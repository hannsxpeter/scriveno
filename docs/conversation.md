# Converse with Scriveno

Ask for what you want in everyday language. Try “What should I do next?” or “Review chapter three and show me the notes before making any edits.” Name the chapter, character, or passage when it matters. Scriveno opens the instructions for that task and follows its usual prerequisites and approval stops. If you ask to review a draft before the next step, Scriveno pauses there even if you usually automate that step.

| AI app | Start a request |
| --- | --- |
| Claude Code | `/scriveno` |
| Codex | `$scriveno` |
| OpenCode | `/scr/do` |
| Other slash-command targets | `/scr:do` |

T3 Code follows the thread's provider. If your installation is a skill bundle, open `commands/scr/do.md` from its `SKILL.md`. Guided setups follow their connector instructions. [Runtime Support](runtime-support.md)

Fresh installs include the conversation command, first run, the demo, import, settings, and the main writing commands. If you need commands for another part of the work, pick a larger set with `surface`. [Choose which commands you see](starter-sets.md#choose-which-commands-you-see)

## Presentation modes

Open `settings` to choose a presentation mode. Writer mode gives you results, obstacles, and suggested next actions. Editor mode adds evidence, alternatives, and changes under review. Developer mode includes details about what ran and which inputs it used. Every mode reports errors, risks, gaps in coverage, important automated actions and requests for approval. Changing the level of detail leaves your permissions, required context and automation settings in place.

The saved values are `writer`, `editor` and `developer`. The `presentation` preference in `.manuscript/config.json` takes priority, then the active installation's `.scriveno/settings.json`. If neither value is usable, the command checks `developer_mode` in the project and then the installation. The default is Writer. A true `developer_mode` selects Developer. Report invalid values and leave saved settings in place.

## Command closeouts

Read this section when the installed prompt calls for shared closeout details. Resolve the shared file from the active installation's `.scriveno/docs/conversation.md`. For a global installation this is under the home directory. Specialist references and worker instructions are loaded when the selected task requires them. Keep the voice guide, required sources, safety checks and relevant canon. Preserve the full cast default and the writer's explicit `draft.context_profile`. If the inputs exceed available context, split the task or report the coverage limit.

After completion, partial completion, a stop or an error, show a final `Next commands:` block. Use the shared read-only recommendation sweep with the current command as the trigger. If the shell is unavailable, read the priority rules in the installed `next` command. Check that a command applies to the work and opens on the active runtime and profile. Filter out the current command, `next` itself and any unavailable command.

Show the best action with a specific reason and up to three useful alternatives. For a missing prerequisite, prefer the installed command that addresses it. If the only verified path is help or profile recovery, give that path. If no command can be verified, use the block to state that and describe available recovery. Use host invocation spelling, such as `$scr-plan 5` in Codex, `/scr-plan 5` in Claude Code, `/scr/plan 5` in OpenCode, or `/scr:plan 5` on other slash-command hosts. Each recommendation is an invitation for the writer to choose. Suggestions grant no execution, worker or write permission.
