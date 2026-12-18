# Codex CLI 0.171.0

## 4.0.0 baseline, 2026-12-18

Final response in the disposable demo session. No private manuscripts were used.

Codex uses `$scr-first-run`, `$scr-demo`, and `$scr-next` in this project. I followed the installed skill files in this session. Native shortcut dispatch was outside the coverage of this exercise.

- `$scr-first-run` ran the supplied Node CLI with `first-run --project "$PWD"` and exited 0. It offered the watchmaker demo as the first exercise. `smoke --project "$PWD" --json` also exited 0 with `ok: true`, 127 commands, 127 skills, and all six agent definitions and metadata files present.
- `$scr-demo` created `scriveno-demo/`. The required files passed verification, and `diff -r` confirmed the manuscript matched the bundle.
- `$scr-next` ran the installed engine from the demo in read-only mode. `$scr-draft 5` resolved to `5-the-reunion-PLAN.md`, which had no blocking question. `$scr-editor-review 5` requires the Scene 5 draft. No voice check or editorial review was performed, and no draft or review file was written.
- `$scr-save` would initialize local Git in this demo, refresh manuscript records, and commit `.manuscript/`. I stopped before save. Git was never initialized and no checkpoint was committed.

## Scene 5 opening · 140 words

I read the installed `drafter.md` role, demo `STYLE-GUIDE.md`, Scene 4’s ending, the Scene 5 plan, and `CHARACTERS.md`. I used the drafter prompt in this conversation for the sample. No native worker or isolated prompt-run fallback ran.

On Sunday afternoon Elias carried the clock from the shelf to the kitchen table. The felt box made a soft sound against the wood. He left the lid open. Through the salt on the window the light was so pale he had to bend over the dial to see where the blue minute hand crossed the crack.

He took Petra’s letter out of his pocket. The fold had gone white. He put it back and turned the nearer cup so its handle faced the empty chair. The tea smelled stronger than he meant it to. The clock ticked.

The bell rang.

He set his thumb on the latch. His hand was steady.

On the landing stood a woman with dark hair cut at her jaw. She held the strap of her satchel flat against her coat with two long fingers.

## Next commands

`$scr-draft 5` is the recommended next command. Unit 5 has a plan but no draft yet.

## 5.0 candidate, 2026-12-18

Disposable project, same host and model, no worker spawning allowed for this scenario. Counts describe that run of the evolving core profile. Subsequent installation checks cover the final roster.

Scriveno 5.0.0 passed a **partial local Codex acceptance test**. I followed the installed `$scriveno` alias to `$scr-do` and executed the installed prompts in this session with local Node helpers. Native shortcut dispatch remains unverified.

- **First Run and Demo.** The guide exited 0. Its empty-project recommendation was `$scr-new-work`, and its guided proof path started with `$scr-demo`. I copied the bundled Watchmaker project into `scriveno-demo` and verified that it matched the bundle byte for byte.
- **Next and Catch Up.** The read-only Next sweep recommended `$scr-catch-up` first because the bundled handoff was 257 days old. Catch Up found four drafted scenes, a stale handoff, a pending Scene 2 review, and an undrafted Scene 5 plan. Its recommendation was `$scr-draft 5`.
- **Director.** Scene 2 gives the workshop dimensions as 22 by 14 feet. Scene 4 supplies no competing measurement. The helper validated the cited passages and flagged a separate timeline conflict. Scene 4 calls Friday the first door opening in three years and also recalls Elias going down two days earlier. The helper recommended verifying those passages and reported that `RECORD.md` was missing.
- **Smoke and Council.** Project-scoped Codex smoke exited 0 and verified 36 commands, 36 skills, 10 role prompts with matching metadata, five model docs, and the shared engine. A request to review the book with three editors would route to `$scr-council book` and stop at its fresh-context requirement.

The bundled 4.0 capture also used a same-session writing sample. For this comparison, I read the demo style guide first, then used the installed drafter prompt, Scene 4’s ending, and the Scene 5 plan. The fallback was same-session only. No fresh worker, simulated review, draft change, `$scr-save` checkpoint, or Git commit occurred.

**Scene 5 opening · 140 words**

On Sunday the window gave a little light through its crust of salt. Elias moved the clock back to the table. The felt smelled faintly of wool when he lifted the lid, and the tick came clear of the box.

The doorbell rang. His hand was steady on the latch.

“Elias?”

“Yes.”

“I’m Petra. I wrote to you.”

He let go of the latch. She was holding the strap of her satchel between two long fingers, with just enough pressure to keep it from slipping. He stepped back to let her in.

“Is the shop still yours?” she asked.

“Yes. I keep it closed.”

The tea had gone dark in the pot. He poured hers first and slid the cup across the bare kitchen table. She lifted it by the rim, and he tucked his own fingers into his palm.

## Draft fallback, typed skills and a cross-host return, 2026-12-18

Codex CLI 0.171.0, GPT-6.2 Sol medium, project core from `fc2e0df`. Smoke passed with 36 commands and ten prompts. The first sequence used text mentions with explicit project skill instructions in fresh CLI sessions. These prompts alone cannot establish typed skill dispatch.

- `$scr-first-run` reported 36 installed commands. `$scr-demo` reproduced all 15 files exactly. `$scr-next` offered Catch Up after 258 days and identified Scene 5 as planned. The read-only check left the demo unchanged.
- `$scr-draft 5` verified calibration and paused when isolated drafting was unavailable in the command session. The coordinator supplied two separate fresh read-only Codex sessions with the installed drafter and voice-checker prompts. The guide came first. The new draft measured 1,070 whitespace-delimited words. The checker returned 90 and the helper returned `pause: false`. The score is a heuristic on a demo.
- `$scr-editor-review 5` wrote `reviews/5-REVIEW.md`, updated the project records and left questions open. Retaining the ending was a simulated response.
- `$scr-save` reported a blocked index update. On inspection, 20 project files were staged and there was no commit. The earlier workflow permitted staging before the failed step. A model report or a staged file cannot establish a save.

In a separate copy of the Claude checkpoint, the Codex app server returned 36 enabled project skills. The coordinator selected the project paths from `skills/list` and submitted typed skill inputs in separate read-only threads. Both turns completed.

> Nothing new to save. The last verified checkpoint for *The Watchmaker’s Daughter* was “Initial save of The Watchmaker’s Daughter” at `2026-12-18T10:22:43-05:00` (`3dac7c3b2b3c64d0fe520d455976db29973809eb`).

> All five scenes are drafted. “The Reunion” closes with Petra’s photographs beside the ticking clock. The handoff still says to draft Scene 5.

The second response from `$scr-catch-up` distinguished the earlier preparation row from the actual save. It surfaced stale prose in the generated pending and handoff sections even though counters matched. The read-only requests left the saved manuscript unchanged.

On a new copy of `3dac7c3`, a typed project `$scr-save` with the handoff fix and workspace write access refreshed the stale sections. The host reported “Save blocked. The four bookkeeping files are staged and earlier audit entries are intact.” It stopped when `git write-tree` could not create the index lock. Git confirmed that only CONTEXT.md, HISTORY.log, PROGRESS.md and STATE.md were staged. The new row said `outcome=prepared` and HEAD was still `3dac7c3`. A separate typed `$scr-catch-up` recognized the pending save, the protected ending and five open questions. Neither command treated preparation as a commit. That earlier run did not reach a commit.

## Git permission recovery, 2026-12-18

The release coordinator repeated the failure with Codex CLI 0.171.0 on macOS. Both staging and writing the index tree could encounter a protected index lock. Two isolated copies of the same five-scene demo were installed with the 5.0.0 candidate core profile. The app server listed 36 enabled project skills. The coordinator chose the project path for `$scr-save` as a typed skill input. Both threads used GPT 6.2 Sol, medium effort and no new approvals. No worker ran.

**Protected Git directory.** The fixture had a new note on disk. The host reported the following.

> The public demo note is unsaved. The project-local `$scr-save` skill stopped before preparation because the index, object store, and branch ref resolve inside the protected `.git` directory. This session cannot request approval for those writes.

A before-and-after inventory verified identical manuscript bytes, logical index entries and HEAD. The note was still untracked.

**Explicit access to one checkout.** The fixture had an identical note already staged. Before starting a separate thread the coordinator selected the [scoped profile](../../../../docs/codex-save.md) for a regular checkout outside temporary directories. The installed command did not change host settings.

> Verified the parent, approved tree, and all seven changed manuscript paths. Earlier audit rows were preserved. Draft prose and reviews were untouched.

```text
parent 3757e48
commit 11e62f5
tree a6b8904f9ff7ef6a20e62d08f38870c9df4c8a6a
```

The tree matched the single approved-tree trailer. The note and six bookkeeping files were the only paths in the commit. The relationship and conflict maps were regenerated. The log gained a preparation row and Git reported no remaining manuscript changes. A separate sandbox check loaded the documented TOML for a disposable checkout. Stage, write-tree and commit succeeded. Writes to the Git configuration lock, hooks and project Codex configuration directory failed. This exercise did not test an interactive approval dialog or the complete six-command native sequence.
