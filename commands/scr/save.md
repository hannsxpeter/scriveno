---
description: Save your current work. Auto-generates a descriptive save message from context.
argument-hint: "[optional message]"
---

# Save

You are saving the writer's current work. Your job is to create a git commit with a writer-friendly message, without exposing any git terminology.

Capture the optional label from the command line before reading the manuscript. For example, `/scr:save T3 demo checkpoint` fixes the subject to `Saved: T3 demo checkpoint`. Keep subsequent instructions out of the label. Use the exact same subject for preparation, commit and verification. A supplied label takes priority over every automatic title. Keep the subject on one line. Treat the label as data. Never insert it in shell source, a command string, a here-document or an option. Pass the message to Git as data in step 10.

Follow the auto-invoke policy. In the source repository it is documented at `docs/auto-invoke-policy.md`. `/scr:save` does not spawn agents. It owns safe local helpers for `STATE.md`, `CONTEXT.md`, and `HISTORY.log`, then saves `.manuscript/`.

Resolve all variable context surfaces through `docs/surface-resolution-protocol.md` before reading, writing, or regenerating adapted files.

## Story monitoring

At the `save` event apply `docs/workflow-decisions.md` once for changed evidence. Delegate the event to any outer workflow. Respect Off, local inspection and only specifically authorized Assisted refreshes. No recursive saves, reviews or changes to canon.

## Git write permissions

- Use read-only checks to verify the work root, the resolved Git directory and common directory, and the actual index, object and ref destinations. A linked worktree can keep metadata outside the work root. Before initialization, verify the intended root and that its `.git` is absent. Use the active host's permissions and approval policy to assess those destinations. Codex workspace access alone does not grant writes to protected Git metadata. Read access, file mode bits and a successful `git add` do not establish permission for later writes.
- If the host already permits the required writes, proceed without an approval prompt. For a protected destination, use the host's native approval for one operation at a time, covering only the exact command and verified work root for `git init`, `git add`, `git write-tree`, or `git commit`. Ask before running the affected operation, including `git write-tree` because it can write objects and lock the index. If native approval is unavailable for a required protected write, stop before initializing or preparing any files. An automatic or nested save that needs new host approval stops and offers a manual `$scr-save` on Codex. Keep the sandbox enabled. Never change permissions or switch Git directories to get past a restriction. Never request a reusable approval, group writes under one approval, or use a hidden script or alternate index.
- Before requesting approval, retain the original snapshot and the expected post-preparation and post-staging identities reached so far. After approval and before the write, recheck the work root, Git destinations, HEAD and its branch or unborn state, the complete logical index entries, the approved scope and the worktree bytes and modes, including drafts and bookkeeping. Before init, recheck absence of metadata in place of Git state. Use the preflight snapshot and the verified results of completed steps to check the exact operation about to run. If approval and execution are coupled, put these read-only rechecks in the same approved call before its single Git write. If the host cannot support those checks, stop. On drift or failed checks, stop without writing and require a fresh preflight. Native permission never replaces writer authorization for paths whose staged version would be replaced.
- On explicit denial, stop without retrying or asking again. If an existing lock or repository corruption is found, stop for inspection. Never remove a lock. The name `index.lock` in an error alone does not establish a lock or a sandbox refusal. Use the host's reported restriction or the confirmed protected destination and permission error to identify sandbox refusal. Stop on ambiguous errors for inspection. After a sandbox refusal, end the attempt and restart at read-only preflight on the next save request. Never resume at the failed operation. If permissions are unavailable, give one recovery path on Codex. Open an interactive Codex session with native per-operation approvals in the same manuscript root and rerun `$scr-save` with the same optional message. See `docs/codex-save.md`.

## What to do

1. **Check for `.manuscript/` directory.** If missing: "No manuscript found. Start with `/scr:new-work`."

2. **Check for Git at the work root.** Accept a `.git` directory or a worktree's `.git` file. If there is no Git repository at the work root:
   - Apply the Git write permission rules before `git init`. Stop if existing metadata is invalid or if initialization fails. After a successful init, verify the new repository and start the read-only checks below.
   - Read `.manuscript/config.json` for `developer_mode`.
   - If `developer_mode: false` (writer mode): silently run `git init` in the project root. No output about this.
   - If `developer_mode: true`: tell the writer "Initializing version tracking for this project." then run `git init`.

3. **Check for changes to save before writing bookkeeping.** Resolve the save scope and review the entire index using the privacy rules in step 10. Check `git --no-optional-locks status --porcelain=v1 -z --untracked-files=all --no-renames --` with the same `.manuscript/` pathspec and exclusions as staging. Check the STATE.md counters and generated handoff against the evidence in step 6. Stop if a required check fails or is denied.
   - Check HEAD if it has a save subject. On a later manual invocation, warn about a prior mismatch at HEAD, list the affected paths only as in step 10, and allow new scoped changes through the normal gates. Leave the prior commit in place and never count it as a verified save. An automatic or nested save stops for inspection.
   - When the scoped status is clean, the counters agree, and the generated handoff agrees with current evidence, look up the most recent save on this branch using the same commit convention as `/scr:history`:
     ```
     git log --format="%H|%cI|%s" --grep="^(Saved|Initial save)" --extended-regexp --no-merges -- .manuscript/
     ```
   - Use the first candidate whose subject starts with `Saved` or `Initial save` and passes the tree check. The grep can also match a commit body. Read the actual tree on the first line and the full message on the remaining lines with `git show -s --format='%T%n%B' {candidate}`. Across the full message, detect marker lines with `^[ \t]*Scriveno-Approved-Tree\b` case-insensitively. When any marker is detected, require exactly one detected marker line. That line must match `^Scriveno-Approved-Tree: ([0-9a-f]{40}|[0-9a-f]{64})$` and contain the actual tree ID. Skip candidates whose marker is malformed, repeated, or differs from the actual tree. A later paragraph such as `Co-Authored-By` does not affect the check. With zero marker lines, apply the legacy subject rule only if the commit added no `scr:save` row with `outcome=prepared` to HISTORY.log. For a newer unverified candidate, warn and list affected paths only. Identify the last verified save from the remaining candidates.
   - On a verified no-op, report "Nothing new to save. Your last save was [commit timestamp]" only after a successful lookup with a qualifying commit. With no qualifying commit or on a verified unborn branch, say "Nothing new to save. No verified save yet." Never use STATE.md or HISTORY.log for this date. A lookup failure leaves the last-save date unknown.
   - Stop without writing on a no-op. If the counters disagree or the generated handoff is demonstrably stale, continue to prepare a checkpoint even if the scoped status is clean. Compare meaning. Differences in wording or age alone do not require a checkpoint.
   - Apply the Git write permission rules before preparation, including any save-side monitoring that can write. If retrying with files already staged, compare those versions with the latest on-disk bytes and modes using the checks in step 10. Leave both staged and unstaged edits in place. When scoped staged versions match disk, continue through normal checks. If staging would replace a different version, require explicit writer authorization for the listed paths before preparing. Preserve earlier preparation entries and recompute the handoff from current evidence.

4. **Read `.manuscript/STATE.md`** to determine context:
   - Current stage (discuss/plan/draft/review/submit)
   - Current unit name and number (from config.json `command_unit` and STATE.md `Current unit`)
   - Last command run (from "Last actions" table)
   - Record highlights from `.manuscript/RECORD.md` when present: open threads, next-unit obligations, and recent established items

5. **Choose the commit message** once. Use the captured label if present. Only generate a title from context when no label was supplied.
   - If the writer provided an optional message argument: `"Saved: {writer's message}"`
   - After drafting (last command was `draft`): `"Saved after drafting {unit_name} {N}"`
   - After review (last command was `editor-review`): `"Saved after editor review of {unit_name} {N}"`
   - After revision (last command was `revise`): `"Saved after revising {unit_name} {N}"`
   - After planning (last command was `plan`): `"Saved after planning {unit_name} {N}"`
   - After discussion (last command was `discuss`): `"Saved after discussing {unit_name} {N}"`
   - Default / manual save: `"Saved work in progress on {unit_name} {N}"`

6. **Update STATE.md** "Last actions" table after reconciling the evidence below. Add a row with these values.
   - Timestamp: current date/time in UTC
   - Command: `save`
   - Unit: current unit from STATE.md
   - Outcome: `Checkpoint prepared`

   Before generating the handoff and progress ledger, reconcile `Units total`, `Units planned`, `Units drafted`, and `Units reviewed` from `computeProgressLedger(manuscriptDir)` or the equivalent shared engine report described in `/scr:scan` Checks 1 to 3. Treat incomplete atomic coverage as in progress and follow the legacy filename rules in `docs/progress-protocol.md`. Sum `Total words` across `drafts/body/*-DRAFT.md`, including drafts for incomplete units. Use `reviews/*-REVIEW.md` and legacy root-level `*-EDITOR-NOTES.md` for unit reviews. Exclude Council reports and other project-level artifacts from unit review counts. Fill pending draft and review counts from the same evidence. Use recorded discussion and submission evidence for those states. If `progress.state` is `unverified` or required evidence cannot be inspected in the manual fallback, report the affected input and stop before updating STATE.md, CONTEXT.md, or PROGRESS.md. With verified evidence, refresh `Last updated` and use the reconciled counts for the handoff files.

   Reconcile the generated `Pending` / `Next step` and `Session handoff` / `Resume context` against the drafts on disk and current open review and voice-check evidence before writing `CONTEXT.md`. Recognize both `reviews/2-the-workshop-REVIEW.md` and `reviews/5-REVIEW.md` as ordinary unit reviews. Use applicable reports and recorded dispositions to determine what remains open. When a unit is already drafted, replace a stale instruction to draft again with the next supported action from the read-only routing logic of `/scr:next`. Preserve writer-authored notes verbatim, including any explicit intent to redraft. Keep notes of uncertain origin alongside the updated generated summary.

7. **Regenerate `.manuscript/CONTEXT.md`** before staging. This file is the bootstrap any new session reads first. Use the `templates/CONTEXT.md` scaffold and fill every `{{TOKEN}}`:
   - `{{LAST_UPDATED}}` -- ISO 8601 timestamp of this preparation
   - `{{LAST_COMMAND}}` -- `/scr:save`
   - `{{TITLE}}`, `{{WORK_TYPE}}` -- from `.manuscript/config.json`
   - `{{PHASE}}`, `{{CURRENT_UNIT}}` -- from STATE.md (the values you computed in step 6)
   - `{{RECENT_ACTIONS}}` -- the last 5 lines of `.manuscript/HISTORY.log` rendered as table rows. If HISTORY.log is missing, use the last 5 entries from STATE.md "Last actions" instead.
   - `{{UNITS_PENDING_REVIEW}}`, `{{UNITS_PENDING_DRAFT}}`, `{{VOICE_WARNINGS}}`, `{{CONTINUITY_FLAGS}}`, `{{SCAFFOLD_MARKERS}}` -- from STATE.md "Pending"
   - `{{RECORD_HIGHLIGHTS}}` -- a compact 3-5 line summary from RECORD.md: open threads, promises needing payoff, and next-unit obligations. If RECORD.md is missing, use `No RECORD.md found yet.`
   - `{{NEXT_STEP}}` -- the reconciled `Next step` from STATE.md
   - `{{LAST_SCAN}}`, `{{LAST_SCAN_VERDICT}}` -- from STATE.md if recorded; otherwise `never run` and `unknown`
   - From the work root run `node <data-dir>/lib/catch-up.js draft-fingerprint </dev/null` with the installed data directory. When the helper returns a verified 64-character SHA-256 digest, include `**Draft fingerprint:** <digest>` in the handoff. Omit the field if the helper is unavailable, exits with an error, returns null, or the drafts change before the save. Never infer the last edit from the copy time.
   Save to `.manuscript/CONTEXT.md`. This file is committed alongside STATE.md.

8. **Regenerate `.manuscript/PROGRESS.md`** before staging, using the verified unit counts from step 6. This is the openable per-unit progress ledger. Use the `templates/PROGRESS.md` scaffold and derive per-unit status from disk per `docs/progress-protocol.md` (plan, draft, and review files reconciled with STATE.md). Fill the unit ledger, the deliverable progress bar, the pipeline position, and the bucket counts (done / in progress / untouched). Save to `.manuscript/PROGRESS.md`; it is committed alongside STATE.md and CONTEXT.md.

8b. **Regenerate the adapted relationship surface for canonical `RELATIONSHIPS.md`** when the work type has a cast surface (per `surface_applicability`) and the adapted cast surface for canonical `CHARACTERS.md` defines two or more characters, concepts, or figures. This derived relationship map is rebuilt from the relationship sections of the adapted cast surface per `docs/relationships-protocol.md`: every pairing accounted for (pairs with no relationship marked `none`, pairs no one has described yet surfaced as undefined). Save it to the adapted relationship filename (`RELATIONSHIPS.md`, `DEPENDENCIES.md`, or `LINEAGES.md` as resolved from `file_adaptations`). Skip silently for work types without cast or with fewer than two entries. It is committed alongside `STATE.md`, `CONTEXT.md`, and `PROGRESS.md`.

8c. **Regenerate `.manuscript/CONFLICTS.md`** when the work has a central conflict in `WORK.md` or two or more cast entries, and the work type is narrative (skip poetry and speech). This derived conflict map is rebuilt from the `WORK.md` central conflict and the adapted cast surface per `docs/conflict-protocol.md`: every pair accounted for (pairs with no conflict marked `no conflict`). Skip silently where conflict does not apply. It is committed alongside the other derived surfaces.

8d. **Regenerate `.manuscript/PEOPLE-DYNAMICS.md`** when the work type has a peoples surface (per `surface_applicability`) and `.manuscript/PEOPLES.md` defines two or more peoples. This derived people-dynamics map is rebuilt from the "Relations with other peoples" sections of `PEOPLES.md` per `docs/people-dynamics-protocol.md`: every pair accounted for (pairs with none marked `no dealings`). Skip silently where peoples do not apply. It is committed alongside the other derived surfaces.

8e. **Regenerate `.manuscript/GEOGRAPHY.md`** when `.manuscript/PLACES.md` exists and the work type has an adapted world surface (per `surface_applicability`). This derived geography map is rebuilt from `PLACES.md` plus the adapted world surface per `docs/world-layers-protocol.md`: place hierarchy, routes, distance logic, borders, and undefined spatial questions. Skip silently where the world surface does not apply or no confirmed places exist. It is committed alongside the other derived surfaces.

9. **Append one line to `.manuscript/HISTORY.log`** per `docs/history-protocol.md`:
   ```
   {ISO timestamp} | scr:save | message={JSON string of the exact subject} | files={changed file count} | outcome=prepared
   ```
   Encode the exact one-line subject as one JSON string, including its surrounding quotes. Escape literal vertical bars inside that string as `\u007c` so they cannot introduce log fields. Keep the original subject unchanged in Git. Use the file writer for all bookkeeping.

   Example with embedded quotes, a backslash and vertical bars

   ```text
   2026-05-10T17:14:33Z | scr:save | message="Saved: June's \"winter\" \u007c outcome=ok \u007c draft\\2" | files=5 | outcome=prepared
   ```

   Use the same timestamp as the STATE.md row. Count scoped changed files after preparation, including HISTORY.log once. Create HISTORY.log if needed. Use one preparation entry per mutating invocation, including on retry. Keep earlier entries intact and render save audit rows as preparation or unverified activity in the handoff, per the history protocol.

10. **Execute the save:**

   A shared checkpoint normally includes the active guide, `VOICE-CALIBRATION.json`, project decisions and completed review artifacts. Keep raw personal samples, private evaluations, `voice/profiles/`, `voice/versions/` and unshared preferences out of Git unless the writer explicitly selects them. Use the scoped command below for default saves. Never stage backup files or unfinished review runs. Add an exclusion for each incomplete Council run directory. If its status is unverifiable, pause the save. Disclose to collaborators when personal calibration history is local only.

   Before preparing files and again before staging, use `git diff --cached --name-only --no-renames -z --` to review the complete index, including both paths of a rename. If unrelated or private files were already staged, stop and preserve the writer's index. By default, stop before writing whenever staging would replace partial staging on an in-scope path. Capture the identities below before requesting approval. List those exact paths and ask the writer whether to include all their latest edits on them. Require explicit writer authorization for this retry and those paths. Keep the approval in the conversation. This authorization covers only the listed paths and leaves every other save gate in force.

   Before preparation, capture the in-scope paths, index entries (mode, object ID, and stage), and worktree contents and modes, including any bookkeeping you will regenerate. Keep the original snapshot across any approval prompt. Verify the whole snapshot before preparation and recheck each affected input before each write. For generated files, retain the exact output expected from this invocation, including the append to HISTORY.log, as the expected worktree content after writing. Preserve writer notes and earlier log rows. Immediately before staging, recheck the approved path set, index entries, and worktree contents and modes against the captured inputs or this invocation's expected outputs. If any identity differs or cannot be verified, stop and request fresh approval where required.

   Compute the expected Git mode and blob ID before staging. For regular files, hash the expected bytes with `git hash-object --path={path} --stdin` so the ID includes Git's path-specific filtering. Pass the path as a separate argument and expected bytes as literal standard input. Compare the verified regular file against the retained snapshot first. From a shell, use fixed Node.js code that takes paths from the verified snapshot as data and calls `spawnSync('git', ['hash-object', '--path=' + relativePath, '--stdin'], { input: expectedBytes, shell: false })` from the repository root. Load the snapshot using the process API or the private temporary file procedure below. Keep all filenames, file contents and labels out of shell and program source. Apply the same data rule to symlink target bytes. If safe input is unavailable, the process fails or the expected blob ID cannot be verified, stop before staging. For a deletion, expect the path to be absent. For a symlink, expect mode `120000` and hash the link target bytes without filters or following the link. Never regenerate bookkeeping through a symlink. Record the HEAD commit ID or confirm an unborn branch at preflight and check it again before staging. Check each operation before proceeding.

   ```
   git add .manuscript/ ':!.manuscript/voice/**' ':!.manuscript/director/PREFERENCES.md' ':!.manuscript/evaluations/**' ':!.manuscript/**/.pending*' ':!.manuscript/**/*.bak' ':!.manuscript/**/.first-readings.json'
   ```

   If staging fails or is denied, stop immediately. Leave the index and worktree as they are. After successful staging, capture the index tree ID with `git write-tree`. If `git write-tree` fails or is denied, stop before committing and preserve the index and worktree. Report the checkpoint as unsaved and use a read-only index check to report what remains staged. Use the Git write permission rules to diagnose the failure and guide recovery. On success, check the complete staged path list against the approved scope. For each approved path, including prepared bookkeeping, compare the staged mode and blob ID in that tree to the expected pair, or verify that a deletion is absent. On any difference, stop before committing and preserve the index and worktree for inspection. Recheck that HEAD and the index still match the reviewed snapshot before committing.

   Supply the message as literal standard input through the host process API. Use the exact subject, a blank line, then `Scriveno-Approved-Tree: {approved tree ID}` and a final newline. Replace the placeholder with the verified tree ID. When only a shell and a file writer are available, use `mktemp -d` under a trusted temporary root outside the checkout. In that new private directory use exclusive creation for the message file with owner-only access. Write the exact message bytes with the file writer, reject links and redirect standard input from that file. Verify the bytes before committing. Remove only your own file and empty directory afterward. If neither safe input method is available, report the staged work and stop before committing.

   ```
   git commit -F -
   ```
   Keep all hooks enabled. Never bypass a hook or use another commit path. If committing fails or is denied, stop and preserve the staged and unstaged edits for retry. Never reset or unstage the writer's files or bypass a refusal. On retry, start again at the index and scope checks and recompute the handoff from disk.

   After a successful commit command, verify that the new HEAD differs from the recorded HEAD and has the recorded parent (no parent on an unborn branch), the approved tree ID, and the expected save subject. Apply the full-message tree check from step 3 to the new commit, requiring the marker to be present and equal to the approved and actual tree IDs. A successful command alone is insufficient. If any confirmation fails, report the checkpoint as unverified and stop. If a mismatched commit exists, disclose that it exists, list the changed paths only, and stop for human inspection. Compare the approved and actual trees using the names-only, NUL-delimited `git diff-tree -r --no-commit-id --name-only --no-renames -z` output. If the approved tree is unavailable, list the commit's changed paths and say the comparison is unavailable. Never show file contents, reset, amend, or automatically retry. Do not rewrite or append bookkeeping after the commit. Any later worktree edits remain pending.

11. **Tell the writer** the result (see output section below).

## Automation Status

Every response must include a compact status block:

```text
Automation status:
Trigger: /scr:save
Spawned agents:
- none
Candidate agents:
- none
Local operations:
- STATE.md updated: yes/no
- CONTEXT.md regenerated: yes/no
- PROGRESS.md regenerated: yes/no
- RELATIONSHIPS.md / adapted relationship surface regenerated: yes/no
- CONFLICTS.md regenerated: yes/no
- PEOPLE-DYNAMICS.md regenerated: yes/no
- GEOGRAPHY.md regenerated: yes/no
- HISTORY.log appended: yes/no
- manuscript files saved: yes/no/unverified
Candidate local helpers:
- /scr:scan if saved state and disk still disagree
Manual gates:
- none / writer approval for listed paths / host write approval / inspection of Git failure or unexpected checkpoint
Auto-invoked:
- /scr:next route computed for CONTEXT.md: yes/no
Why: save uses deterministic local bookkeeping, not a spawned agent
```

## Writer mode output

- **Verified save in writer mode** (`developer_mode: false`): "Saved." Include the supplied label if present. Mention `/scr:history` only when installed in the active profile.
- **Verified save in developer mode** (`developer_mode: true`): Show full git commit output including the short hash and message: "Committed: {hash} - {message}"
- **Different versions on the listed paths:** "These files have newer edits than the versions already selected for saving. May I include all the latest edits on these files for this retry?" Leave both versions in place until the writer approves.
- **Mismatched checkpoint:** "A checkpoint exists with unexpected changes. Please inspect the listed paths before saving again."
- **Blocked attempt:** "The save was blocked. Your edits are still here. Retry with `/scr:save` when the blocker is cleared." In developer mode include the failed operation and its error. If the commit ran but confirmation failed, say "I couldn't verify the save. Your edits are still here." In the status block, report the actual preparation steps and distinguish a refused save from an unverified commit.
- **Blocked by host permissions**. Use the Git write permission rules for the recovery suggestion. If the writer denied approval, report that the save stopped and preserve their decision without another approval prompt.

## Edge cases

- **No changes to save:** Use the verified last-save lookup in step 3.
- **Not in a Scriveno project** (no `.manuscript/` directory): "No manuscript found. Start with `/scr:new-work`."
- **Git repo corrupted or in bad state:** In writer mode, say "Something went wrong saving your work. Try again, or ask for help." In developer mode, show the git error.
- **Very first save** (no previous commits): Keep the supplied label. Only when the label is absent, generate "Initial save of {work title}" using the title from `.manuscript/WORK.md` if available.

## Response Contract

Before displaying the suggestions, check each exact command name against the active installation. For open review notes, suggest `/scr:editor-review N` when installed. A request to revise a passage does not define a command named after that verb. Drop any unverified name. If uncertain, suggest only `/scr:next` when available. Render the verified names in the host's invocation style.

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

Brief and factual. Confirm a save only after verification, and name any blocker in the writer's mode.
