# OpenCode 2.3.2, 2026-12-18

Partial 5.0 candidate exercise in an isolated project using GLM 5.3 Flash, low effort. The coordinator installed the core profile and copied the bundled Watchmaker demo. Project smoke returned success for 36 commands. The host located the nested command files in `.config/opencode/commands/scr/`, read the Next, Catch Up, Director and Council guidance and ran the installed engine with `--project . --trigger /scr:next`.

## Extract from the host response

> Recommendation is `/scr:catch-up`, reason: "Your last confirmed handoff was 257 day(s) ago. Review what changed and what is open." Alternatives: `/scr:draft 5` (unit 5 planned, no draft), `/scr:plan`, `/scr:voice-test`.

> /scr:next, catch-up, director inspection, and council `--compare` are read-only

The host questioned the coexistence of the recap and the draft option. The recap is the first recommendation after a long absence. Drafting the planned reunion remains available if the writer chooses to continue directly. No review worker ran. The test stopped before a draft or save. Native slash dispatch, first-run interaction, review and a committed checkpoint are still unverified.

## OpenCode command-directory test, 2026-12-18

OpenCode 2.3.2, GLM 5.3 Flash low, project core installed from the `fc2e0df` package. Independent project smoke passed with 36 commands and ten prompts. The native `command.list` inventory returned no Scriveno commands. One run in a Git project returned only init, review and goal. The following results used text prompts and explicit local Markdown paths in separate command-line sessions.

| Input | Observed result |
| --- | --- |
| `/scr:first-run` | The host selected the parent fixture folder and reported a stale install. This is a scope failure. |
| `/scr:demo` | The correct subproject received 15 files identical to the source demo. |
| `/scr:next` | The host inspected the intended work, recommended Catch Up after 258 days and identified the Scene 5 plan. |
| `/scr:draft 5` | Prompt fallback produced a 1,177-word draft. We could not establish a separate drafter context. The host disclosed an unverified voice check. |
| `/scr:editor-review 5` | A standard review file was written with four open questions. The retaining response was simulated. |
| `/scr:save` | The host reported a local checkpoint. Git confirmed `a3fc720`, 23 files and a clean manuscript. The host amended the audit line in this earlier run. Current instructions keep the preparation row unchanged after committing. |

These results support the local prompt fallback only. Verify discovery and the active project before relying on native shortcuts or automatic progression in this host.

## Native command discovery, 2026-12-18

The release coordinator repeated the project test on OpenCode 2.3.2 with an isolated configuration, fresh project directories and the 5.0.0 candidate. The running host loaded the project commands after the initial built-ins. The coordinator compared every `scr/` name returned by the command list with its installed file relative to `.opencode/commands`, omitting the extension.

| Installation | Expected | Registered | Missing or extra |
|---|---:|---:|---:|
| OpenCode project core | 36 | 36 | 0 |
| T3 Code selector for OpenCode, project full | 130 | 130 | 0 |

The second row checks the concrete OpenCode installation in OpenCode itself. It does not exercise the T3 composer. Both inventories included `scr/catch-up`, `scr/director`, `scr/council` and `scr/next`.

An upgrade rehearsal installed the full profile from `07ace2d`, customized an old command and added a private command. Smoke flagged the misplaced project installation. Repair preview proposed 144 changes without writing. After applying them, smoke passed, the second preview proposed zero changes and the native inventory matched the fresh full install. A directory comparison confirmed that the old configuration and the demo manuscript were unchanged.

In the core demo a live session dispatched `scr/next` through the native command endpoint with GLM 5.3 Flash at low effort. The expanded user message contained the installed Next marker and the supplied read-only arguments. The session finished successfully. Its first attempt mixed a canonical ID into prose. After clarifying the adapter, this excerpt came from the final menu.

> - `/scr/catch-up`: Recap what changed across the 258-day gap and what's still open.
> - `/scr/save`: Persist the unsaved manuscript changes before branching.
> - `/scr/draft 5`: Draft Chapter 5 from its existing plan.
> - `/scr/editor-review 1`: Close the pending review gap on Chapter 1.

No worker ran. A recursive comparison against the demo found no manuscript changes. This confirms native discovery and Next dispatch. The model used “Chapter” for a scene. The shell trace shows that the older global CLI rejected the runtime flag and the local engine returned the recommendations. The full native first-run, draft, review and save sequence remains unverified.
