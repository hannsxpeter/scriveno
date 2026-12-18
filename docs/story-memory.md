# Catch Up, Story Director and editorial memory

`/scr:catch-up` gives a read-only briefing. It checks recent drafts, the saved handoff, review notes, intended work and the writer's record. A handoff can be stale or unverified. Catch Up uses recorded workflow timestamps and content digests to verify change history. A copied file's modification time supplies no editorial evidence. The briefing uses the current draft as the baseline when no reliable comparison exists.

Ordinary review coverage in a writer recap lists the reviewed and missing drafted units under `reviewCoverage`. `inspectionComplete` describes whether the local evidence could be fully inspected. Check `missingUnits` for confirmed gaps and `unverifiedUnits` when review inspection reaches a limit or encounters unreadable or empty reports. Follow the inspection note to check the affected records by unit. `openRevisions` links the Open revisions state field and the reports for named units. Those reports can include legacy root-level editor notes. A reviewed unit can still have pending notes. The helper recognizes explicit revision status and simple TODO or FIXME markers in ordinary reports. When their status and the workflow state disagree, the recap marks the revision status unverified. A dated report can retain earlier recommendations after the writer closes them. For specific findings, counts or decisions, inspect the linked report and current draft. Empty Director or Council lists carry no information about ordinary review status.

`/scr:catch-up --as-of 3 --story` limits the answer to the draft through unit 3 in reading order. Plans, later drafts, private decisions and writer notes remain outside that view. Without a cutoff, a focused recap can cover a character, a promise, recent changes, writer decisions or editorial concerns. `--series` uses explicitly linked members in the current series index. An unavailable listed book stays unavailable until its path and membership can be verified.

`/scr:director` checks cited facts, claims or dependencies. Use `--focus` for a topic, `--impact` to follow a change from one unit, and `--deep` for a larger read-only inspection. The inspection identifies unsupported or ambiguous anchors and leaves creative choices with the writer. Corpus-wide diagnosis and source interpretation depend on the host's reading. The helper verifies the source of each supplied observation and checks structured facts, obligations and current findings. Supply a common `referent` and `storyTime` when both current draft anchors establish the same object, event or rule in the same context. Referent comparison ignores case, surrounding whitespace and Unicode composition. Confirm that the facts are mutually exclusive before calling them contradictory. Similar wording with unclear identity calls for a possible concern. A hypothetical revision can have possible effects. Without a matching prior snapshot, only the current text can be inspected.

## Local files and authority

| Location in the selected manuscript | Content |
| --- | --- |
| `director/DECISIONS.md` | Versioned writer choices in confirmation order. Each row carries the work and track, decision ID, finding ID, disposition, source, relevant SHA-256, timestamp and authorizing command. |
| `director/PREFERENCES.md` | Versioned, explicitly approved project preference history and controls. |
| `director/attention.json` | Last complete authorized refresh. It is current only for a matching work, track and source fingerprint. |
| `director/snapshot-<id>/KNOWLEDGE.md` | Rebuildable source-linked knowledge in the published generation. |
| `director/snapshot-<id>/ATTENTION.md` | Rebuildable findings with evidence and writer disposition. |
| `director/snapshot-<id>/HISTORY.md` | Refreshed sources, outcome and link to the previous completed generation. |

A decision can accept, reject, defer with a revisit condition, protect deliberate material or explicitly reopen a finding. An unstated reason is unknown. A correction records the previous decision ID as `supersedes`. Approval can inform a revision plan. An edit requires a separate scoped instruction. Existing collaboration decisions remain in their proposal records and can be referenced by proposal slug and passage.

The exact cited passage identifies the evidence for a decision. Unrelated changes leave a matching disposition in effect. A changed or ambiguous passage needs review. A multi-source Director finding also fingerprints its related passages. Discussion can use an explicitly confirmed unit-context passage as its evidence. A mere suggestion, proposed preference, speculative comment or silent visit creates no decision. Track merges verify both branches against their common ledger and preserve each work, track and finding chain. Two divergent amendments to one decision require the writer's resolution.

## Local learning

Supply writer-confirmed comparisons against an authorized checkpoint. Show distinct examples and contrary evidence before asking for an approval, correction, narrower scope, rejection or skip. The comparison helper checks the supplied attribution and the current precise anchors. The host must establish attribution and the earlier checkpoint before invoking it. Pause disables a lesson. Forget removes it from active use. Restore reactivates a prior approved version from the local history.

Approved preferences are scoped to writer, series, book, character, chapter or scene within the selected work and track. A more specific applicable preference wins. When two intersecting scopes disagree, surface the conflict for the writer. Explicit instructions govern the current task and the approved style guide governs drafting. Propose a style-guide amendment if a preference would conflict with it. Keep project-specific lessons local and ask before sharing them with another project.

## Director mode

- `off` leaves lifecycle monitoring disabled. The writer can still request direct inspection.
- `observer` compares local evidence at relevant lifecycle events and presents findings without writes.
- `learning` allows proposals based on writer-confirmed corrections. A proposal remains in chat until the writer acts.
- `assisted` permits refresh on writer-enabled changes named in `director.refresh_on`. Supported events are `draft`, `revision`, `review`, `save` and `completion`. Before-plan and Catch Up stay read-only.

The host resolves the active track, suppresses suggestions according to `director.suggestions`, and calls monitoring once per verified workflow event. It can pass the last observed revision in the current conversation to skip unchanged read-only visits. A refresh checks that the input revision is current and publishes the generation and its attention pointer separately. Readers use the attention pointer to find a complete generation. An abandoned pending directory or an unreferenced generation may indicate an incomplete publish. A successful refresh retains the last five generated snapshots in its verified lineage. Older snapshots are removed only when every file matches the published digests and the folder contains exactly the generated files. Changed snapshots, unfamiliar files, and old generations without fingerprints are preserved. An existing `director/.lock` stops other writers. If a process was interrupted, verify no refresh or editorial record operation is still active before removing the empty stale lock and retrying. Confirm new evidence in a fresh inspection before repeating an authorized refresh.

A normal Git save or track merge can carry decisions and cached indexes, including their source links or short anchors, into project history. Profile and guide version folders, unshared preferences, private evaluations, unfinished runs and backups remain local by default. Check the staged records before sharing the repository. Scriveno's export pipelines consume manuscript inputs. Maintain private examples or preferences outside a shared project if you want them to stay private.

## Checkpoint evidence

Legacy handoffs can establish what the workflow reported, with current draft freshness unverified. A checkpoint can verify all drafted files by storing a Markdown `Draft fingerprint` field in `CONTEXT.md` or `STATE.md`. Use the read-only `catch-up.js draft-fingerprint` helper. It reports a null fingerprint when a recorded draft is missing, a draft is empty, or the available evidence changes or exceeds the source budget. Its raw SHA-256 covers an ordered JSON list of each project-relative draft path and its current raw file SHA-256. A recorded change can include the project-relative `file` and raw `sha256` digest in a successful draft or revision history entry. Catch Up compares these fields with the current file bytes and falls back to the available history and draft baseline when it has no match.

## Installed helpers

Use the selected project root as the working directory. Installed helpers are in the host's Scriveno data directory. Pass JSON on stdin and read JSON on stdout. Keep evidence strings out of the shell command.

- `catch-up.js recap` accepts `view`, `topic`, `asOf`, `track` and an optional set of verified series links.
- `story-director.js inspect` accepts `observations`, `findings`, `focus` and `track`. Use `monitor` with the host's verified event and `refresh` with the matching authorization and source revision. For impact, pass the prior inspection as `previous` and the current inspection input with the changed unit as `options`.
- `editorial-memory.js record-decision` accepts `decision` and `options`. The coordinating command supplies `options.authorized` only after direct confirmation. Decision fields are `findingId`, `digest`, `disposition`, `source`, `anchor`, optional `unit`, `reason`, `revisit`, `supersedes`, `collaboration`, and `command` of `discuss` or `editor-review`. Multi-source findings can include the verified `references` and their `evidenceDigest`.
- `editorial-memory.js propose-lessons` accepts `examples` and `options.scope`. Each example has an `id`, `rule`, `preference`, confirmed `origin`, `discovery` of `checkpoint-comparison`, `stance`, and `before` and `after` references with exact anchors and digests. Use `record-preference` with a writer-confirmed `preference` payload and authorized `options`. Set `action` to `approve`, `reject`, `pause`, `forget` or `restore`. Use `effective-preferences` with the requested `scope` and any explicit current instructions.
