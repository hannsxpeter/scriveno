# Route Graph Audit

Scriveno's route graph is generated from `data/CONSTRAINTS.json` and `lib/auto-invoke-engine.js`. It is not a separate hand-maintained registry.

Run the audit with:

```bash
scriveno routes
scriveno routes --json
```

The text report summarizes command count, graph edges, command families, agent-capable routes, local-helper routes, manual-gated routes, read-only routes, and lane counts. The JSON report includes nodes, edges, family membership, and family hubs for host adapters, CI checks, and future visualizations.

## Current Shape

The report includes intent-order edges from `command_intents`, family-member edges from `command_families`, dependency-chain edges from `dependencies.core_chain`, automation lanes and registered priority fixtures.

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

Each family edge points from the hub to a real command. The route graph includes `nodes[].families`, `commandFamilies`, and `family-member` edges so command discovery can stay hub-first while direct specialist commands remain runnable.

## Automation Lanes

Each command receives one lane:

- `read-only`: inspect and recommend
- `local-helper`: deterministic local helper, visible in status
- `agent-ready`: bounded specialist route with known agent prompts
- `agent-or-local`: route may use a specialist or local diagnostic pass
- `mixed`: lifecycle route whose behavior depends on project state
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

Director inspection and `--deep` use read-only diagnostics. `--refresh` is a writer-authorized action. A direct Council review is agent-ready when the host supports isolated readers. `--compare` reads saved reports. When a host cannot isolate readers, show an available ordinary alternative. When a guided host cannot invoke slash commands, provide instructions for opening its command files.

The exercised matrix lives in `test/recommendation-routing.test.js` and the priority fixtures are part of `routes --json`. `test/auto-invoke-engine.test.js` covers the existing routes.

## Cross-Runtime Use

All runtimes use the same route graph audit. Claude Code, Cursor, Gemini CLI, OpenCode, GitHub Copilot, Windsurf, and Antigravity read command files and prompt agents. Codex reads generated `$scr-*` skills plus `.toml` agent metadata. Manus and the generic fallback read bundled skill files. Perplexity Desktop receives guided local-MCP setup. Kimi-style hosts use the generic skill fallback unless a dedicated adapter exists. The graph stays shared even when the host's native spawning behavior and model differ.
