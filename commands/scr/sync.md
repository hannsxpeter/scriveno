---
description: Synchronize installed Scriveno runtime commands, skills, and agents with the current source.
argument-hint: "[--check|--repair [--apply]] [--runtime <key>] [--global|--project [path]] [--profile <key>]"
---

# Sync

Inspect Scriveno's installed runtime files and repair a selected runtime using the existing local package or source checkout. Keep manuscript files and shared settings intact. Fetch a newer release only when the writer asks to upgrade, using `npx @hxp-tools/scriveno@latest --detected --global --writer --silent` if those are the requested upgrade targets.

## Inspect or repair

- With `--check` or no flag, run `scriveno sync --check` for a read-only project and runtime report. Pass the supplied runtime and scope to the CLI. Use `scriveno smoke` when only runtime integrity is needed.
- With `--repair`, preview writes for exactly one runtime and one explicit scope. If either is absent, ask the writer which runtime and scope they want. A project path can follow `--project`, which defaults to the current directory.
- Apply only when the writer supplies `--apply` or explicitly authorizes the scoped preview. Use the same runtime and scope for verification. If profile markers are unknown or disagree, ask the writer to select the intended profile with `--profile <key>`. For an older `--detected` request, show discovered runtimes and preview each selected runtime separately.
- Use the locally available `scriveno` executable or `node bin/install.js` from an available Scriveno checkout. When invoking a checkout from a different directory, specify the project path explicitly. If a shell or a local executable is unavailable, inspect accessible files in the requested scope and disclose which integrity checks and operations you could not perform.

```bash
scriveno sync --check --runtime codex --project "$PWD"
scriveno sync --repair --runtime codex --project "$PWD"
scriveno sync --repair --apply --runtime codex --project "$PWD"
scriveno smoke --runtime codex --project "$PWD" --json
```

The profile determines the expected commands. Check exact paths and identities for Claude Code flat commands, standard command-directory runtimes, and bundled skills such as Manus Desktop and the Generic skills fallback. Check Perplexity Desktop guided setup assets, including the guide and connector files. Check each generated Codex `SKILL.md` wrapper against its command mirror using the wrapper's own directory as the resolution base. Check that the expected agent prompts are present and that Codex agent metadata names match. Exclude unrelated prompts and skills from these checks.

Use the audit's named issues for missing, stale, unreadable, misplaced, and extra managed files. Keep another runtime or scope out of the repair. If an existing file has no Scriveno ownership record or a path is unsafe, report the blocked path. Preserve replacement copies as backups and leave custom files in place. On apply, read the verification result and report any remaining issues.

## Report

Start the report with `Sync status:` and list the runtime, scope, selected profile, pending or applied changes, backups, blocked paths, and verification result. Use `Updated: none` when there are no applied changes. Report `Agent: none` because runtime sync is installer-driven. Use `Engine: bin/install.js` when the local installer ran. A preview or manual inspection cannot establish that a repair was applied.

## Response Contract

Every writer-facing response must end with one to four next-command suggestions. Each suggestion must include a short explanation of what that path will do.

The final visible section of every writer-facing response must be the `Next commands:` block. This applies to successful completion, partial completion, blocked, stopped, validation-failed, and prerequisite-missing responses. Do not end with only a summary, report, checklist, external action, upload instruction, or prose-only options.

Use the invocation style for the active runtime when writing command suggestions. Source command IDs use `/scr:*`; Claude Code installed commands use `/scr-*`; Codex installed skills use `$scr-*`. Suggest only runnable Scriveno commands that exist in the installed command surface. Do not invent adjacent workflow names.

Use this format:

```markdown
Next commands:
- `/scr:...`: One short sentence explaining what this path will do.
- `/scr:...`: One short sentence explaining what this alternate path will do.
```

If exactly one path is clearly best, provide one suggestion. If two, three, or four useful paths exist, show them as alternatives. Do not force a linear path when the writer has a real choice.

If the writer seems unsure or no specific next command is obvious, include this default option:

```markdown
Next commands:
- `/scr:next`: Inspect the project state and choose the right next step.
```

If the command stops because a prerequisite is missing, suggest the command that fixes the prerequisite. Keep every explanation practical and writer-facing.

## Tone

Clear and operational. This command is maintenance, so keep the report compact and avoid manuscript-writing language.
