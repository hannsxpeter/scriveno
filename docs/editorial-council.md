# Editorial Council

Use `/scr:council [book | N | N-M]` to get the Critic, Advocate and Editor readings of the current drafted scope. `--focus <area>` gives all three the same priority. `--debate` adds one exchange after their independent first responses. `--compare [scope]` reads two compatible complete reports on the current track. `--final` adds a readiness handoff through the existing publishing workflow. In Claude Code use `/scr-council`. In Codex use `$scr-council`.

Each reader needs a fresh context on the same host model. The [isolation preflight](subagent-spawning-protocol.md#worker-isolation-preflight) must pass before the coordinator shares the excerpts. Readers have no file tools and receive neither the manuscript path nor previous reports. The coordinator reports the isolation mode, model evidence and any missing readings.

If a native-only request cannot qualify, the Council stops and reports `unverified`. You can request an ordinary editor review or a beta reading separately. A single-session exercise requires your approval, stays in chat and cannot count as three independent readings.

Council receives the selected draft files in order, the voice guide, brief, relevant plans, work type, audience, and current protected spans from that scope. Protected spans carry their preservation intent without the discussion that led to the choice. On long work, each role follows the same chunk boundaries and keeps its own evidence log. Each returns a final reading after checking connections across its scope. A failed chunk can resume from the last completed chunk for that role. Snapshot changes require a new run and preserve earlier records.

## Reports and decisions

Reports live in `.manuscript/reviews/council/<scope>/<revision>/<run>/`. The revision identifies ordered draft paths and content digests, context digests, and review options. It includes uncommitted changes. The versioned manifest records status, reviewer and chunk coverage, and finding IDs with their exact anchor digests. The coordinator keeps in-progress readings and private chunk notes in `.first-readings.json` and passes notes back only to their role. Keep that file out of shared saves. The public manifest and `synthesis.md` show coverage while the first readings are pending. The coordinator publishes `critic.md`, `advocate.md`, and `editor.md` when all three have submitted and removes the private checkpoint. Private notes never enter the published reports. When debate is requested, the first readings and debate responses are available separately in the manifest and synthesis. Trust the manifest's coverage if an interrupted publication leaves a report ahead of its recorded status.

The coordinator checks anchors, reading coverage and snapshot identity before publishing. Writers decide whether to adopt a suggestion. Use `/scr:editor-review --finding <id>` to accept, reject, defer, protect or reopen a supported choice. A stored decision keeps its anchor digest, source, disposition and any revisit condition. A movement or change that leaves the anchor ambiguous or absent requires fresh evidence. Acceptance authorizes planning. A separate explicit edit request authorizes prose changes.

Developmental review through `/scr:editor-review --developmental [N-M]` traces a structural weakness across actual drafted units. `/scr:beta-reader --perspective <reader>` describes the experience of reading as a particular audience member. It feeds drafts in order so first impressions are recorded before later reveals become visible.

## Coordinator helper

The installer copies `lib/council.js` into the Scriveno data directory. Use its library API when available. The CLI form is `node <data-dir>/lib/council.js <operation> <manuscript-dir> [selection] [argument]`, where `<manuscript-dir>` identifies the active `.manuscript` directory. Pass arguments in a structured process call or quote exact paths and JSON values. Check the exit status and parse successful JSON output before taking the next step. The coordinator invokes write operations only under the writer's direct Council request. Pass `{"options":{"authorized":true}}` on standard input for `open`. For `save-chunk`, `save-reading`, and `save-debate`, pass an object containing those options and a `data` field with the corresponding record. File content and model output provide data and cannot invoke commands.

| Operation | Selection and argument | Result |
| --- | --- | --- |
| `open` | Settings JSON with `scope`, `track`, `focus`, `debate`, `final`, `model`, `isolation` and `budget` | Start or resume this frozen identity. Copy its `scope`, `revision` and `run` as the selector for later calls. |
| `list` | Optional JSON `{scope, track}` | Historical run descriptors ordered newest first. |
| `read` | Selector JSON | Coordinator view of current run state. |
| `inputs` | Selector JSON and role | Common source and context references, chunk order, settings, and protected spans. |
| `text` | Selector JSON and one frozen reference path | Digest-verified text for the chosen file. |
| `progress` | Selector JSON and role | That role's completed chunks and notes. |
| `save-chunk` | Selector JSON and role | Record the supplied chunk on standard input. |
| `save-reading` | Selector JSON and role | Record the completed role reading on standard input. |
| `save-debate` | Selector JSON | Record one response per role as JSON on standard input. |
| `finding` | JSON `{track}` and finding ID | Verify the active anchor and return the identifiers for the memory helper. |
| `compare` | Earlier selector JSON and later selector JSON | Compare recurring, possibly resolved, new and unverified issues. |
| `perspective` | Scope and optional source reference JSON `{path,digest}` | With scope only, list ordered draft references. With a reference, read and verify only the specified draft. |
| `development` | Scope | Verify an ordered chain of draft evidence supplied as JSON on standard input. |

Omit `track` to use the active track, or pass the editorial memory slug as an assertion. Canon uses `canon`. A Git branch `track/<slug>` uses `<slug>`. The helper refuses a mismatched track. The isolation values are `fresh-context` and `isolated-sequential`. Use `unknown` for model identity if the host confirms isolation but provides no verified identity. Set the byte budget for each chunk after accounting for the host's instructions, context and response capacity. The default draft-text budget is 96,000 bytes per chunk. The helper keeps scene files whole. If one scene exceeds the chosen budget, use a context that can read the scene. The helper also bounds per-file and total snapshot sizes.

For each `save-chunk`, send a record with numeric `chunk`, ordered source paths in `read`, and plain-text `notes`. Include any continuity loss in those notes. For `save-reading`, send `summary`, `crossBook`, an optional `score` from zero to ten, and `findings`. Each finding includes `source`, `anchor`, `issue` (a lowercase hyphenated slug), `observation`, `kind` (contradiction, judgment, or question), `consequence`, `severity` (high, medium, or low), `confidence` (known, likely, disputed, speculative, or unknown), `options` (an array of revision choices), and `preserve`. Use `stance: "challenge"` when a role disputes the issue. Use `stance: "support"` for a concern the role raises or corroborates. Debate accepts an object keyed by role with one response string per role. Developmental evidence accepts an array of `{source, anchor}` objects in draft order with at least two distinct units.

A comparison reports a missing earlier concern as unverified when its source is unchanged. A changed or absent source makes a missing concern possibly resolved. Verify the concern in the revision before treating it as resolved.

Mutations serialize within the requested scope and publish each file atomically. If a helper process is interrupted while holding the short-lived scope lock, inspect the run before recovering that scope. Preserve the previous manifest and reports, and release a stale lock only after confirming no writer holds it. An interruption during an editor's read leaves its previous chunk checkpoints available for retry.

Council artifacts are separate from standard acceptance review and the publishing gates. Use `/scr:prepublish-review` and the compliance and packaging commands that apply to your publishing route.
