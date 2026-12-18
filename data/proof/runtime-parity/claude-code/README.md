# Claude Code Host Capture

Status: captured.

Evidence level: host-captured.

2026-12-18, Scriveno 5.0.0 candidate, project core. The [six-command capture](TRANSCRIPT.md#six-command-capture-and-checkpoint-recovery-2026-12-18) covers native prompts, manual review, blocked staging and verified local recovery. A [separate Council](COUNCIL.md) used three fresh, tool-disabled sessions. The draft in the command sequence used a same-session fallback with an unverified voice check. Native drafter spawning remains unverified.

Required command shape:

```text
/scr-first-run
/scr-demo
/scr-next
/scr-draft 5
/scr-editor-review 5
/scr-save
```

Minimum result:

- The host recognizes the installed `/scr-*` commands.
- The demo path reaches the planned fifth unit.
- The next command points at drafting or reviewing the expected unit.
- The save step produces a checkpoint or states why local save is unavailable.
- The transcript states whether native agent spawning, prompt-run fallback, or no worker ran.
