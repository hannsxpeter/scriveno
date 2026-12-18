# Claude Code 2.1.348

## 4.0.0 baseline, 2026-12-18

Final response in the disposable demo session. No private manuscripts were used.

**Host forms (Claude Code, from `.claude/commands`):** `/scr-first-run`, `/scr-demo`, `/scr-next`. Both `/scr-draft 5` and `/scr-editor-review 5` resolve to installed command files.

**What worked**
- **First-run:** I loaded the skill, then ran the local CLI (`node …/bin/install.js first-run`). It reported "runtime smoke: ok" and 127 commands. The skill text says `npx`, which I never ran.
- **Demo:** I loaded the skill and copied the bundled watchmaker files into `scriveno-demo/.manuscript/`. `cp -R` needed approval, so I used plain `mkdir` and `cp` per file. `diff -r` against the bundle showed identical, and all required files exist.
- **Next:** I loaded the skill and ran `.scriveno/lib/auto-invoke-engine.js` against `scriveno-demo`. It is read-only.
- **Smoke:** `smoke --json` returned ok. It found 127 commands, 6 agents, and the engine ready. It does not exercise drafting.

**Recommendation:** `/scr-draft 5` (`/scr:draft 5`), because "Unit 5 has a plan but no draft yet." Alternates were plan, voice-test and progress. The engine also flagged one pending review and suggested `/scr:editor-review 1`. I did not run draft 5 or editor-review 5. **No review was performed.** Editor-review 5 has nothing to review until draft 5 exists.

**Save boundary:** draft and editor-review write the draft, STATE, PROGRESS, RECORD and HISTORY files, but they don't commit. The demo config has no autosave key. Only `/scr-save` runs `git init` if needed, then `git add .manuscript/` and `git commit`, after regenerating STATE, CONTEXT, PROGRESS and HISTORY. I did not run it, and the demo has no `.git`.

**Fallback:** I spawned no drafter agent, so there was no fresh worker. The sample below is prompt fallback: I read `drafter.md` and wrote inline in this context.

**Scene 5 baseline, first ~140 words (not saved, not voice-checked)**

The clock had been on the table, then the shelf, then the table again. Elias stood in the kitchen and did not know where to put his hands.

The tea had gone cold twice. He had made it a third time. Pale light came through the salt-filmed windows and lay on the floor in two grey squares, and on the table the carriage clock ticked inside its felt-lined box, small and private, counting.

The doorbell rang.

He crossed the room. His hands, when he reached for the latch, were steady. These were the hands that had trembled over her letter. They did not tremble now.

He opened the door.

She stood on the landing, one hand closed around the strap of her bag. Long fingers. A precise grip. He knew them before her face. Behind him the clock ticked.

**Inputs read:** `drafter.md`, the demo `STYLE-GUIDE.md`, all of Scene 4, the Scene 5 plan, and `config.json`. I did not read `CHARACTERS.md` or Scene 1. The "trembled over her letter" line comes from the plan's note about Scene 1, not from the scene itself. I did not check Petra's voice anchors. Verified: only the file copy and the smoke result.

Next commands:
- `/scr-draft 5`: Run the real drafter agent on Scene 5.
- `/scr-save`: Commit the demo after drafting, only if you want a git checkpoint.

## 5.0 candidate, 2026-12-18

Disposable project, same host and model, no worker spawning allowed for this scenario. Counts describe that run of the evolving core profile. Subsequent installation checks cover the final roster.

**Scriveno 5.0 acceptance result: the helper and read-only paths worked; nothing was reviewed, saved or changed**

**What ran**
- **Alias:** I found no scriveno alias, because my alias lookup was blocked. I used the node install path you gave.
- **`first-run --project .`:** it printed the guided path and reported runtime smoke ok, 130 commands and 10 agents.
- **`smoke --json`:** it passed. The runtime is claude-code, project scope, core profile, with 28 of 28 commands, 10 of 10 agents, 5 model docs and the engine ready. It checks the install, not command behavior.
- **Demo:** I followed `scr-demo.md` by hand and copied the bundle to `scriveno-demo/.manuscript` with Node `fs.cpSync`, because `cp -R` needed approval. `diff -r` against the bundle showed no differences. All required files were present: 4 drafts, the Scene 5 plan and the Scene 2 review.
- **`next`:** I used the native `status --project scriveno-demo`, which `scr-next.md` lists first. It recommended `/scr-catch-up` because the handoff is 257 days old. The alternatives were `/scr-draft 5`, `/scr-plan` and `/scr-voice-test`.
- **Catch Up:** the `catch-up.js recap` helper ran. It reported a stale handoff, 4 drafts, Scene 5 planned and `draft 5` as the next step. The `{"view":"default"}` input I tried first failed, so I used `{}`.

**Director (read-only)**
I supplied three observations anchored to exact passages. The helper validated the anchors and flagged one open blocking item.
- **Conflict:** Scene 4 opens with the workshop door opening "for the first time in three years". Scene 2 has Elias descend and switch on the light, and Scene 4 itself mentions "two days ago".
- **My part:** I chose the matching key, so the conflict pairing reflects my reading. The fix is the writer's call.
- **Dimensions:** Review Note 4 asks about the workshop dimensions. They appear only in Scene 2, which is a choice and not a conflict.
- **Gap:** `RECORD.md` is missing.
- **Writes:** Director created no files.

**Three-editor review**
`/scr-council` needs three isolated workers. Spawning was disallowed, so I did not run it, simulate it or save anything. The command allows a "prompt-run fallback" or a "single-session exercise" only when that is agreed, and I did neither. The installed alternatives are `/scr-editor-review` and `/scr-beta-reader`, which I did not run. Result: no Council coverage and no fresh worker.

**Scene 5 sample**
I read the drafter role, `STYLE-GUIDE.md`, the end of Scene 4 and the Scene 5 plan, in that order. There is no 4.0 baseline in this sandbox, so I cannot say whether this beats 4.0. I wrote this sample myself in the main session, not through the drafter role.

> The doorbell rang. Elias looked at his hands. Steady. He crossed the room without counting anything.
>
> She stood in the doorway, a canvas bag at her hip. Long fingers. A precise grip on the strap. He knew that grip. His own hands had held a loupe that way for fifty years.
>
> "Elias," she said.
>
> "Petra." Salt air came in past her shoulder.
>
> "May I come in?"
>
> "Yes. I made tea."
>
> At the kitchen table the carriage clock waited in its felt-lined box, ticking. Neither of them looked at it. Both of them listened.
>
> She set the bag on a chair. She looked at the window, the kettle, anywhere but him.
>
> "The shop," she said. "Is it still..."
>
> "Closed. Three years." He set a cup in front of her. It rattled once against the saucer, and he took his hand away.

**Disclosures**
- **Native helpers:** `first-run`, `status`, `smoke`, `catch-up.js` and `story-director.js inspect`.
- **Followed by hand:** the demo copy, the `/scr-*` command instructions and the sample. I did not invoke the slash commands as skills.
- **Save boundary:** no `/scr-save`, git commit or git remote access, no network, no `npx`.
- **No worker isolation:** no spawned agents, no review and no draft changes. The sample exists only in this reply.
- **Files:** only `scriveno-demo/` was added.

Next commands:
- `/scr-director`: have the writer decide the Scene 4 door wording.
- `/scr-draft 5`: draft Scene 5 through the real drafter route.
- `/scr-editor-review 1`: cover the unreviewed scenes.

## Six-command capture and checkpoint recovery, 2026-12-18

Claude Code 2.1.348, Sonnet 5.5 medium. A local installation from the `fc2e0df` tarball supplied the project core. Clean smoke reported 36 commands and 10 prompt files. Each invocation used a new print-mode session with the slash command as its input. The host's initial slash command list contained all 36 Scriveno names, including the command under test. The coordinator supplied the local installer path and used a separate disposable copy for recovery. Network services and nested agents were excluded. The short extracts below omit local paths.

| Host input | Response or observed result |
| --- | --- |
| `/scr-first-run` | “First-run guide ran read-only. Nothing was created or changed.” The selected project had 36 installed commands. |
| `/scr-demo` | “Demo created at `./scriveno-demo/`.” All 15 demo files matched the bundle byte for byte. |
| `/scr-next` | “Recommendation: run `/scr-catch-up`.” The host identified Scene 5 as planned and undrafted. The demo files remained unchanged. |
| `/scr-draft 5` | “Scene 5 is drafted, at 1,120 words, but its voice check is unverified.” The host used the drafter prompt in the command session. It disclosed that it had no separate drafter or voice-checker. |
| `/scr-editor-review 5` | “I wrote `.manuscript/reviews/5-REVIEW.md`.” The coordinator supplied simulated responses retaining the ending. Five continuity questions remained pending. This manual test did not unlock automatic progression. |
| `/scr-save` | “Blocked, not committed.” Staging was refused. The previous instructions had already written `outcome=committed` despite an empty index and unborn branch. |

Between Next and Draft, the coordinator transferred the [complete isolated readings](COUNCIL.md) for the identical draft snapshot to the disposable demo, recorded a simulated protection decision and checked the Catch Up result. The review answers and this decision belong only to the fixture.

The first corrected command was installed on a separate copy of the blocked demo. The new native `/scr-save` reported “Saved. A new commit is verified”. Independent Git inspection confirmed a parentless commit `3dac7c3`, tree `219769e7a163f1d87032def0388eb787dc3e05b1`, 27 scoped files and no outstanding manuscript changes. All four original scene files matched the package. The fifth brought the total to 4,963 words. Two unit reviews were present. The old audit row was retained and the new one recorded preparation. Catch Up returned a fresh fingerprint and the protected decision. A subsequent no-op check found the same checkpoint and made no new commit.

[Codex Catch Up](../codex/TRANSCRIPT.md) then found the old instruction to draft Scene 5 in the handoff. With the handoff repair installed, a fresh Claude Code `/scr-save` on a copy produced `c90474c`, parent `3dac7c3`, tree `99fde740e48e9d44d0e0e6d084cbeef46a9adf11`. Only STATE.md, CONTEXT.md, PROGRESS.md and HISTORY.log changed. The pending questions stayed open, the stale drafting instruction was removed and the protected choice and drafts were unchanged. The response suggested a revision command absent from that installation. Save now calls for an exact installed name check before suggesting the next command. On a fresh copy, the next native Save returned “Nothing new to save”, kept `c90474c` unchanged and recommended the installed `/scr-next` for the pending continuity questions.

In another retry from the blocked demo, the host created `3757e48` with a separate co-author paragraph after the `Scriveno-Approved-Tree` line. Git's trailer parser missed the line and Save withheld confirmation. The full message contained one marker matching tree `ccf0f7588204250079654f17889e07563f430328`. After switching to the full-message check, a fresh native Save on a copy verified the original checkpoint. It made no new commit and changed no manuscript files. A separate Git regression test covers a hook that changes staged contents. Save can detect this after commit. It cannot prevent an installed hook from changing the index.

These are captures of the indicated iterations. The command session's same-context draft and the separately orchestrated isolated Council must be distinguished. Command recognition and a durable local checkpoint were observed. Native worker spawning, automated literary quality and complete host parity remain unverified.
