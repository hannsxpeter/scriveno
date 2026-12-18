# Standard Command Runtime Host Capture

Status: partial.

Evidence level: host-partial.

2026-12-18, Scriveno 5.0.0 candidate, project core. The [OpenCode transcript](TRANSCRIPT.md#opencode-command-directory-test-2026-12-18) covers a local Markdown fallback through a real checkpoint. [Native discovery and Next](TRANSCRIPT.md#native-command-discovery-2026-12-18) passed on retest. A complete native first-run through save remains open.

Use these shortcuts in OpenCode. Other standard hosts retain the canonical command shape.

```text
/scr/first-run
/scr/demo
/scr/next
/scr/draft 5
/scr/editor-review 5
/scr/save
```

Minimum result:

- The host recognizes the installed `/scr/*` commands.
- The demo path reaches the planned fifth unit.
- The next command points at drafting or reviewing the expected unit.
- The save step produces a checkpoint or states why local save is unavailable.
- The transcript states whether native agent spawning, prompt-run fallback, or no worker ran.
