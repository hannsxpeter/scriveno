# HISTORY.log Protocol

`.manuscript/HISTORY.log` is the project's append-only chronological record of Scriveno commands that mutate state. It is part of the context-integrity layer alongside `STATE.md` (structured snapshot), `RECORD.md` (established content), `.manuscript/CONTEXT.md` (one-page bootstrap), and `.manuscript/PROGRESS.md` (per-unit progress ledger). Where STATE.md records *what is true now* and CONTEXT.md narrates *where you are*, HISTORY.log records *how you got here, in order*.

This document is the single source of truth for the line format. Every command that appends to HISTORY.log must follow this contract.

---

## Where it lives

- Path: `.manuscript/HISTORY.log`
- Committed to git (cross-session recovery is the whole point; do not gitignore)
- Append-only. Commands never rewrite, truncate, rotate or delete the file.

The plan reader inspects up to 10 MiB of active history. Above that limit, it holds an unverified draft handoff. Before manually archiving a large log, verify unresolved plan checks and retain the complete original archive. Preserve the original latest successful plan-check row for each unit in the active log, including any flagged results, in chronological order. If you cannot verify the prior results, keep the draft handoff on hold until you can. Moving a log to an archive does not clear a flagged check.

## Line format

One line per command invocation. UTF-8 text. No trailing whitespace. LF line endings. Pipe-delimited fields, with a single space on each side of every `|` for readability:

```
{ISO_TIMESTAMP} | {COMMAND} | {KEY=VALUE pairs, separated by " | "} | outcome={outcome}
```

### Fields

| Field | Required | Format | Notes |
|-------|----------|--------|-------|
| `ISO_TIMESTAMP` | yes | `2026-05-10T17:14:33Z` (UTC, second precision) | Use UTC always. Local time loses meaning across collaborators. |
| `COMMAND` | yes | `scr:save`, `scr:draft`, `scr:export`, etc. | Always prefix with `scr:`. Use the canonical slash-command name without the leading `/`. |
| Key=value pairs | optional | `unit=12`, `level=balanced`, `format=epub`, `files=12-A-DRAFT.md,12-B-DRAFT.md` | Use lowercase keys. The existing `files` field lists comma-separated filenames with no spaces between items. Quote free-text values containing spaces with double quotes. |
| `outcome` | yes | `outcome=ok`, `outcome=prepared`, `outcome=committed` (legacy save), `outcome=skipped`, `outcome=failed:<reason>` | Last field on the line. The `outcome=` prefix lets `/scr:scan` parse a tail-of-log status quickly. |

For `scr:draft`, keep `unit` and `files`. After verifying each completed file on disk, append one adjacent `file=<manuscript-relative path> | sha256=<raw lowercase SHA-256>` pair per file in writing order, ahead of `outcome`. The digest covers the final file bytes. If a filename contains a comma or a path contains the literal field separator ` | `, omit the receipt fields and retain the legacy action record. Keep older `files` entries readable. A filename can identify the action's recorded scope while the digest proves which version is still present.

For `scr:plan`, include the unit, the number of atomic plans and the check result. A successful planning run can still have a flagged plan. Use the latest check for the same unit. A later `check=READY` clears its flagged result. A save, a check for another unit or an older entry without a check field cannot clear it. Check the current plan and discussion for blocking questions even after a ready result.

### Examples

```
2026-05-10T17:14:33Z | scr:save | message="Saved after drafting Chapter 12" | files=5 | outcome=prepared
2026-05-10T17:18:02Z | scr:draft | unit=13 | files=13-A-DRAFT.md,13-B-DRAFT.md | file=drafts/body/13-A-DRAFT.md | sha256=<sha256-A> | file=drafts/body/13-B-DRAFT.md | sha256=<sha256-B> | outcome=ok
2026-05-10T17:22:45Z | scr:plan | unit=14 | atomic-units=2 | check=1-flagged | outcome=ok
2026-05-10T17:26:00Z | scr:plan | unit=14 | atomic-units=2 | check=READY | outcome=ok
2026-05-10T17:30:11Z | scr:export | format=epub | level=- | outcome=ok
2026-05-10T17:32:08Z | scr:publish | preset=ebook-wide | matter=front:present,back:present | outcome=ok
2026-05-10T17:35:54Z | scr:front-matter | level=balanced | elements=4 | outcome=ok
2026-05-10T17:40:02Z | scr:scan --fix | files=STATE.md,CONTEXT.md | outcome=fixed-2
2026-05-10T17:45:16Z | scr:export | format=pdf | outcome=failed:typst-not-installed
```

## Which commands append

These commands **must** append a line on every invocation that mutates state:

- `/scr:save`
- `/scr:draft`
- `/scr:plan`
- `/scr:export`
- `/scr:publish`
- `/scr:front-matter`
- `/scr:back-matter`
- `/scr:pause-work`
- `/scr:resume-work`
- `/scr:scan --fix`

Other state-mutating commands **may** append a line; this list is the minimum. Read-only commands (`/scr:progress`, `/scr:history`, `/scr:next` when it does not invoke another command) do not append. When `/scr:next` routes to a state-mutating command, the routed command is responsible for the entry, not `/scr:next` itself.

## How to append

```bash
echo "{ISO_TIMESTAMP} | {COMMAND} | {fields} | outcome={outcome}" >> .manuscript/HISTORY.log
```

Generate the timestamp with one of:

```bash
date -u +%Y-%m-%dT%H:%M:%SZ
```

Create the file if it does not exist:

```bash
touch .manuscript/HISTORY.log
```

For a new save message, encode the exact one-line subject as one JSON string, including its surrounding quotes. Escape literal vertical bars inside that string as `\u007c` so they cannot introduce log fields. Keep the original subject unchanged in Git. Readers can split the row on ` | ` before decoding the message string. Keep older rows intact.

```text
2026-05-10T17:14:33Z | scr:save | message="Saved: June's \"winter\" \u007c outcome=ok \u007c draft\\2" | files=5 | outcome=prepared
```

For `/scr:save`, append `outcome=prepared` **before** `git add`, alongside a `Checkpoint prepared` STATE.md action. The line records the intended commit message and the number of changed paths in save scope. The resulting commit includes that line if the save succeeds. Keep the log append-only on failure and retry, and leave bookkeeping untouched after the commit. Earlier prepared rows carried into a later save remain records of preparation.

Legacy `outcome=committed` lines remain readable. A save row, even one present in a later commit, gives no evidence that its own attempt succeeded. Use the verified Git checkpoint for a save result and the save commit history for the last-save date. A no-op save writes no entry.

New `/scr:save` commits carry one `Scriveno-Approved-Tree` marker recording the reviewed index tree. Verify it against the actual tree after the commit and when `/scr:save` looks up a prior checkpoint. Count marker lines across the full message using `^[ \t]*Scriveno-Approved-Tree\b` case-insensitively, as in `/scr:save`. When any are present, require exactly one detected marker line. It must read `Scriveno-Approved-Tree: <full object ID>` exactly. Reject duplicate or malformed markers. Separate paragraphs such as `Co-Authored-By` are allowed after the marker. An absent marker permits the legacy save subject rule only if the commit added no prepared save row. A mismatched commit exists in Git but does not qualify as a verified save. Report the changed paths only and leave the commit in place for inspection.

## Handoff order

A save, pause or resume can append its bookkeeping entry after composing `CONTEXT.md`. For Catch Up, these entries mark session boundaries. They supply no evidence of a newer manuscript change. Later substantive actions and a mismatch in the recorded draft fingerprint can establish stale context.

## Reading HISTORY.log

`/scr:scan` parses the last 50 lines on every run to detect malformed entries.

`.manuscript/CONTEXT.md` shows the last 5 entries as the "Recent activity" table. The CONTEXT.md regenerator (in `/scr:save`, `/scr:pause-work`, `/scr:resume-work`) reads HISTORY.log directly for that table. Render a prepared save as checkpoint preparation and a legacy save row as recorded activity with unverified save status. Apply the same rule to the recent activity in `PROGRESS.md` when regenerating it.

`/scr:history` continues to show git-save history (writer-friendly version log). It does not read HISTORY.log -- the two surfaces are intentionally separate. Writers see saves; HISTORY.log is the AI-readable audit trail.

## Why pipe-delimited and not JSON Lines

JSON is more rigorously parseable but harder to scan visually. Pipe-delimited with a fixed prefix (`{timestamp} | scr:{command}`) is grepable at a glance, lets a writer open the file in any text editor and orient instantly, and stays readable in a `tail -f` window during long sessions. The format is regular enough that any future tooling can parse it with one regex.

## Why append-only and not a database

Scriveno's architecture rule is no compiled code, no runtime dependencies. A flat append-only log preserves that. Writers can `cat`, `grep`, and `tail` it. Git already provides durable storage, blame, and rewind. There is no parallel infrastructure to maintain.
