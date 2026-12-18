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
