# T3 Code provider checks

The release coordinator tested the unpublished Scriveno 5.0.0 candidate with T3 Code 0.1.11 on 2026-12-18. The [transcript](TRANSCRIPT.md) records the results and limits of each provider check. All used disposable local projects with the public Watchmaker demo.

| Thread provider | Project command file for Catch Up | Invocation |
| --- | --- | --- |
| Codex | `.codex/skills/scr-catch-up/SKILL.md` | `$scr-catch-up` in a text request |
| Claude Code 2.1.348 | `.claude/commands/scr-catch-up.md` | `/scr-catch-up` expanded by Claude Code |
| OpenCode 2.3.2 | `.opencode/commands/scr/catch-up.md` | `/scr/catch-up` expanded by OpenCode |

For a repeat, use the [project install and smoke commands](../../../../docs/runtime-support.md#t3-code) with the thread's provider. In this T3 CLI environment the Claude provider instance was `claudeAgent`. Scriveno's corresponding installer value is `--t3-provider claude-code`. Check the enabled instance in your environment before starting a thread.

The [retest](TRANSCRIPT.md#retest-after-the-corrections) covers both desktop command pickers, return accuracy, conditional story checks, a labeled OpenCode save and resuming a wait. Both hosts stopped Council at the isolation check. The Codex picker, automatic isolated workers and literary quality remain outside this evidence.
