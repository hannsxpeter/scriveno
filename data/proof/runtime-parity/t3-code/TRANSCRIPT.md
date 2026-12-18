# T3 Code with Codex

On 2026-12-18 the release coordinator used T3 Code 0.1.11 in a disposable local environment, Scriveno 5.0.0 candidate and the Watchmaker demo. This was a real thread with Codex, GPT 6.2 Sol at medium effort. The first pass used the native Codex installation. The repeat installed the core profile with `--project --runtimes t3code,claude-code,opencode --t3-provider codex`. Scoped smoke passed.

The repeat sent `$scr-catch-up` as text to a fresh T3 thread and requested local read-only inspection. Excerpts from the completed reply, with local links removed, follow.

> *The Watchmaker’s Daughter* has **4 of 5 scenes drafted**. Scene 4, “The Clock,” is the latest recorded draft. The saved handoff has no draft fingerprint, so the last edit remains unverified.

> Four editorial notes on Scene 2, “The Workshop,” await revision.

> Loaded .codex/skills/scr-catch-up/SKILL.md.

> `$scr-draft` to draft Scene 5, “The Reunion,” from its existing plan.

Comparing every file in `.manuscript` against the demo found no changes. No worker or save was requested. This verifies a text invocation in a Codex thread. The visual picker was not tested. The isolated T3 project disabled Claude, so the attempted Claude thread stopped before dispatch. The other two provider paths have automated install tests. Native OpenCode discovery is recorded [separately](../standard-command-runtime/TRANSCRIPT.md).
