# Route Graph Audit

Scriveno generates its route graph from `data/CONSTRAINTS.json` and `lib/auto-invoke-engine.js`.

Run the audit with:

```bash
scriveno routes
scriveno routes --json
```

The text report summarizes command count, graph edges, command families, agent-capable routes, local-helper routes, manual-gated routes, read-only routes, and lane counts. The JSON report includes nodes, edges, family membership, family hubs, and worker candidates.

## Current Shape

The report includes intent-order edges from `command_intents`, family-member edges from `command_families`, family-discovery edges from Help, dependency-chain edges from `dependencies.core_chain`, automation lanes, and registered priority fixtures.

## Command Families

`command_intents` remains the main lifecycle spine. `command_families` is the secondary discovery layer for specialist workflows that should stay available without bloating the default help view.

Current family hubs:

- Structure: `/scr:outline`
- Art: `/scr:art-direction`
- Session: `/scr:save`
- Sacred: `/scr:sacred:source-tracking`
- Submission: `/scr:publish`
- Publishing: `/scr:publish`
- World: `/scr:build-world`
- Collaboration: `/scr:track`
- Command Surface: `/scr:surface`
- Review: `/scr:editor-review`
- Automation: `/scr:do`

Each `family-member` edge points from the hub to a runnable family command. A `family-discovery` edge links `/scr:help` to each available hub because Help offers those entry points when the writer asks for a specialist workflow. Sacred commands remain subject to the active work type and tradition.

## Automation Lanes

Each command receives a default lane. `nodes[].agents` lists the default worker candidates. When flags change the policy, `nodes[].modes` lists the corresponding command form, lane, level, reason, and candidates. The agent-capable total includes commands with an agent-capable default lane or a mode that adds candidates.

- `read-only`: inspect and recommend
- `local-helper`: deterministic local helper, visible in status
- `agent-ready`: bounded specialist route with installed prompts or command-local worker roles
- `agent-or-local`: route may use a specialist or local diagnostic pass
- `mixed`: route that handles multiple steps, such as Quick Write drafting and saving in the current conversation
- `manual-gated`: writer-owned action that must stay explicit

## Recommendation priority

`status`, `next`, `progress` and command closeouts inspect existing evidence and suggest a route. The host owns direct invocation. JSON preserves the canonical `recommendation.command`, `reason` and the ordered string `alternatives`. Specialized routes can also report `reasonCode`, `scope` and project-relative `evidence`. A read-only recommendation can describe an agent-ready action or manual gate, and reports that no agents ran.

| Priority | Evidence and route |
| --- | --- |
| 1 | Missing project, failed command, stale state or context. Use the appropriate setup, troubleshoot, scan or save route. |
| 2 | A revision decision, voice profile or calibration is due. Keep the existing prerequisite. |
| 3 | Translation or publication gates are active. Verify the translation, close the editorial or compliance gate, or refresh the export. |
| 4 | An explicit dated handoff is at least seven days old, or a draft milestone followed the handoff. Suggest Catch Up while the current conversation has yet to see a recap. |
| 5 | A current sourced finding affects the next planned unit. Suggest Director for inspection. |
| 6 | Ordinary review or drafting is due. Offer still relevant evidence-based alternatives. |
| 7 | A reviewed milestone is ready for independent readings, or a matching partial panel needs recovery. Suggest Council in the smallest eligible scope. Offer comparison only for compatible completed readings. Route open findings through editor review. |
| 8 | Continue the existing lifecycle. |

The engine filters by work type, known installed commands, host capability and the trigger. The caller can supply `shownCommands` to suppress Catch Up within the current conversation and `now` to replay a fixed clock. Remembering a suggestion requires no project write. A stateless process can repeat its recommendation.

Director inspection runs in the current conversation. `--deep` adds a read-only Story Director candidate. `--refresh` is a writer-authorized action. Scan runs deterministic checks and adds read-only auditors with `--deep`. An unrelated drafting candidate does not change the reported Scan mode. Quick Write drafts in the current conversation in every mode. `--research` adds research, and `--full` adds research plus continuity and voice checks.

Translation verification uses separate blind meaning and target style reviews. For a language with translated drafts, the engine treats its full-language report as due if it is missing, unreadable, older than the source or translated drafts, or explicitly partial, blocked, or unverified. A current legacy full-language report without a review status still counts. Scoped reports have their own path and leave the full-language report unchanged.

A direct Council review is agent-ready when the host supports isolated readers. `--compare` reads saved reports. When a host cannot isolate readers, show an available ordinary alternative. When a guided host cannot invoke slash commands, provide instructions for opening its command files.

`test/recommendation-routing.test.js` covers recommendation priority. `test/agent-routes.test.js` covers mode-specific workers, host filtering, and graph connectivity. The priority fixtures are part of `routes --json`.

## Cross-Runtime Use

The audit uses canonical IDs such as `/scr:next`. The active profile determines which suggestions are available on disk, and the runtime renderer adapts those IDs for the host. See [Runtime Support](runtime-support.md#first-run-command-shapes) for invocation forms.
