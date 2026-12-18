# Converse with Scriveno

In Codex, use `$scriveno` followed by your request. In Claude Code, use `/scriveno`. Both open the installed instructions for the same router used by `$scr-do` or `/scr-do`. On other command hosts, use `/scr:do`. Skill bundles can open `commands/scr/do.md` from their installed `SKILL.md`. Guided setup hosts use their local connector instructions.

For a status report, ask "What should I do next?" For an action, say what you want done and which chapter, character or passage it concerns. The router follows the selected command's prerequisites and approval stops. A direct request to draft with a manual review stop keeps that stop even when the project's usual drafting workflow is automated.

Fresh installs start with the core profile. It supports first run, the demo, import, settings and the main writing loop. Existing installations keep their recorded profiles at each scope and runtime. Pass `--profile full` on install, or use `scriveno surface list` to compare profiles and `scriveno surface profile <name> --runtimes <runtime> --project --dry-run` to preview a project profile change. Profile changes apply to the installation. They leave the manuscript in place.

## Presentation modes

Set the optional `presentation` field to `writer`, `editor`, or `developer`. Project preferences live in `.manuscript/config.json`. The installation default lives in the `.scriveno/settings.json` belonging to the active runtime and scope. When the project has no valid `presentation`, try the installation value. Then use the project's Boolean `developer_mode` if present, followed by the installation's Boolean value. A true value selects Developer mode. A false or absent value selects Writer mode. If a value is unrecognized, report the fallback and preserve the preference on disk.

| Mode | What to show |
| --- | --- |
| Writer | The work, the result or blocker, the next action and concise automation status. |
| Editor | The same result with evidence, alternative readings, and proposed or applied changes as applicable. |
| Developer | The same result with route signals, selected inputs, worker status, fallback reasons and measured usage when available. |

Every mode shows relevant errors, risks, incomplete coverage, approval stops and consequential automation. Presentation changes the level of detail and leaves command permissions, context requirements and project automation settings in force.

## Command closeouts

Read this section when the installed prompt calls for shared closeout details. Resolve the shared file from the active installation's `.scriveno/docs/conversation.md`. For a global installation this is under the home directory. Specialist references and worker instructions are loaded when the selected task requires them. Keep the voice guide, required sources, safety checks and relevant canon. Preserve the full cast default and the writer's explicit `draft.context_profile`. If the inputs exceed available context, split the task or report the coverage limit.

After completion, partial completion, a stop or an error, show a final `Next commands:` block. Use the shared read-only recommendation sweep with the current command as the trigger. If the shell is unavailable, read the priority rules in the installed `next` command. Check that a command applies to the work and opens on the active runtime and profile. Filter out the current command, `next` itself and any unavailable command.

Show the best action with a specific reason and up to three useful alternatives. For a missing prerequisite, prefer the installed command that addresses it. If the only verified path is help or profile recovery, give that path. If no command can be verified, use the block to state that and describe available recovery. Use host invocation spelling, such as `$scr-plan 5` in Codex, `/scr-plan 5` in Claude Code, or `/scr:plan 5` on standard command hosts. Each recommendation is an invitation for the writer to choose. Suggestions grant no execution, worker or write permission.
