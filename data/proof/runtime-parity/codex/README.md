# Codex Host Capture

Status: partial.

Evidence level: host-partial.

On 2026-12-18 the automated acceptance exercise ran Codex CLI 0.171.0 with GPT-6.2 Sol at high effort, local 4.0.0 from `b375700`, project scope, full profile. The [transcript](TRANSCRIPT.md) shows the installed prompt, demo and next step checks. The writing sample used the current session. Native command dispatch, isolated drafting, review and a save remain unverified. Context use per skill is unknown.

The 5.0 candidate run used a separate project-scope core install on the same host and model. The transcript includes a read-only briefing, a Director inspection and a test with reviewer isolation unavailable. Use the [installation evidence](../../first-run/README.md) for the final candidate inventory.

Required command shape:

```text
$scr-first-run
$scr-demo
$scr-next
$scr-draft 5
$scr-editor-review 5
$scr-save
```

Minimum result:

- The host recognizes the installed `$scr-*` skills.
- The demo path reaches the planned fifth unit.
- The next command points at drafting or reviewing the expected unit.
- The save step produces a checkpoint or states why local save is unavailable.
- The transcript states whether native agent spawning, prompt-run fallback, or no worker ran.

[Three fresh same-model readings](COUNCIL.md) records a separate coordinator-led test.
