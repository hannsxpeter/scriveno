# First-Run Proof

This bundle is the committed proof artifact for Scriveno's first 10 minutes. It pairs the executable `/scr:first-run` command with the terminal-level checks and demo commands a new writer can run.

## What It Proves

- Scriveno has a runtime command for first-run orientation, not only a documentation page.
- The first-run path stays small: check surfaces, create the demo, inspect proof files, ask next, draft unit 5, review unit 5, save the checkpoint.
- The command shapes are explicit for Claude Code, standard slash-command runtimes, and Codex.
- The demo path uses shipped files in `data/demo/.manuscript/`.

## Candidate check on 2026-12-18

The local 5.0 installer upgraded isolated 4.0 Claude Code and Codex full installs with both profiles retained. Each runtime passed smoke with `"expectedCommands": 130`, 130 verified commands and ten agents. Fresh core installs passed with 36 commands each. A separate alias opens the shared router. The unchanged demo still recommended Scene 5 when inspected with the 4.0 installer after the upgrade rehearsal.

The same disposable full-profile upgrade was reversed by restoring just the three owned installation directories from a 4.0 backup. Both restored runtimes passed 4.0 smoke with 127 commands and six agents each. SHA-256 matched for all 15 demo manuscript files before and after the round trip.

An offline consumer of the candidate tarball relocated its project before running smoke, status with `--apply-safe`, sync check, agent inspection and route inspection. Ten command and skill targets reported 36 commands and ten prompts each. Perplexity Desktop reported its setup guide and no native agents. The recommendation was Catch Up and the original demo files were unchanged. See [host exercises](../runtime-parity/README.md) for the narrower evidence from actual writing sessions.

## Transcript: First-Run Guide

The transcripts below were captured with the earlier unscoped package, before the 4.0.0 rename to `@hxp-tools/scriveno`. They are abridged historical excerpts: the command lines now show the scoped name, and 4.0.0 prints additional fields and sections not shown here.

```text
> npx @hxp-tools/scriveno@latest first-run --project .
Scriveno first-run guide
Project: .
Current recommendation: /scr:new-work

Runtime command shapes:
- Claude Code: /scr-first-run, /scr-demo, /scr-next
- Standard slash-command runtimes: /scr:first-run, /scr:demo, /scr:next
- Codex: $scr-first-run, $scr-demo, $scr-next

Recommended first path:
1. /scr:demo
2. cd scriveno-demo
3. /scr:next
4. /scr:draft 5
5. /scr:editor-review 5
6. /scr:save

Proof artifacts:
- docs/quick-proof.md
- docs/starter-sets.md
- data/proof/watchmaker-flow/README.md
- data/proof/voice-dna/README.md
- data/proof/runtime-parity/README.md
```

## Transcript: Runtime Smoke

```text
> npx @hxp-tools/scriveno@latest smoke --json
{
  "ok": true,
  "expectedCommands": 127,
  "expectedAgents": [
    "continuity-checker",
    "drafter",
    "plan-checker",
    "researcher",
    "translator",
    "voice-checker"
  ],
  "runtimes": [
    { "runtime": "claude-code", "ok": true }
  ]
}
```

Smoke scopes itself to the runtimes recorded by the active installer settings. A single-runtime install should show that runtime, not every supported host.

## Transcript: Demo Flow

```text
> /scr:demo
Demo project created at ./scriveno-demo/

> cd scriveno-demo

> /scr:next
Unit 5 has a plan but no draft yet, so /scr:draft 5 is the next best move.

> /scr:draft 5
Loaded STYLE-GUIDE.md and .manuscript/plans/5-the-reunion-PLAN.md.
Drafted unit 5 in the established watchmaker voice.

> /scr:editor-review 5
Reviewed unit 5 for voice, continuity, emotional payoff, and revision needs.

> /scr:save
Saved the demo checkpoint after review.
```

## Related Files

- [docs/quick-proof.md](../../../docs/quick-proof.md)
- [docs/starter-sets.md](../../../docs/starter-sets.md)
- [data/demo/.manuscript/plans/5-the-reunion-PLAN.md](../../demo/.manuscript/plans/5-the-reunion-PLAN.md)
- [data/proof/watchmaker-flow/README.md](../watchmaker-flow/README.md)
- [data/proof/voice-dna/README.md](../voice-dna/README.md)
