# Standard Command Runtime Host Capture

Status: partial.

Evidence level: host-partial.

[OpenCode transcript](TRANSCRIPT.md) covers a read-only recommendation in a prepared demo. For the full scenario, follow the [capture protocol](../HOST-CAPTURE-PROTOCOL.md).

Required command shape:

```text
/scr:first-run
/scr:demo
/scr:next
/scr:draft 5
/scr:editor-review 5
/scr:save
```

Minimum result:

- The host recognizes the installed `/scr:*` commands.
- The demo path reaches the planned fifth unit.
- The next command points at drafting or reviewing the expected unit.
- The save step produces a checkpoint or states why local save is unavailable.
- The transcript states whether native agent spawning, prompt-run fallback, or no worker ran.
