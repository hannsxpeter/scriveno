# Runtime Support

This guide lists the Node.js baseline, installer paths and recorded host evidence.

## Node.js Baseline

Scriveno's installer compatibility floor is `Node.js >=20.0.0`. For new installs, prefer a currently supported LTS release such as Node.js 24. Node.js 20 reached end of life on 2026-04-30, so it remains a compatibility floor, not the recommended fresh-install target.

Scriveno is published as `@hxp-tools/scriveno`. The earlier unscoped `scriveno` package was unpublished on 2026-11-23, so use the scoped name in every `npx` and `npm` command.

Node is required for:

- running `npx @hxp-tools/scriveno@latest`
- executing `bin/install.js`
- running `npx @hxp-tools/scriveno@latest status --project .`
- running `npx @hxp-tools/scriveno@latest status --project . --apply-safe`
- running `npx @hxp-tools/scriveno@latest sync --check`, `npx @hxp-tools/scriveno@latest smoke`, `npx @hxp-tools/scriveno@latest agents`, and `npx @hxp-tools/scriveno@latest routes`
- running `npx @hxp-tools/scriveno@latest provenance-check` and `npx @hxp-tools/scriveno@latest provenance-clean`
- executing the shared auto-invoke status engine at `lib/auto-invoke-engine.js`
- executing the provenance helpers under `lib/provenance-*.js`
- running the repo's JavaScript test suite

Release checks run on Node 20 and Node 24 in CI. They cover the dependency-free test suite, policy scan, installed-package provenance consumer, deterministic two-pack comparison, and package contents. This is release check evidence for the supported Node floor and recommended LTS, not host-runtime parity evidence.

Node is not required for a host to read Scriveno's markdown command contracts. It is required for the public installer, status, synchronization, smoke, route, provenance audit, and provenance cleaning CLI paths. Runtimes that can run local shell commands can call those helpers directly; runtimes that cannot should follow the installed command text and report the unavailable executable lane instead of claiming it ran.

## Evidence Levels

- **Installer registry**: the runtime appears in `lib/installer-runtime-registry.js` with its label, install type, detection rule and paths.
- **Registry-tested**: `test/installer.test.js` asserts the runtime key exists and that its install properties match the expected `commands` or `skills` strategy.
- **Guided setup assets**: the installer writes setup files or connector recipes for a documented runtime surface instead of copying slash-command files.
- **Repo-documented**: the install strategy and detection behavior are described in project docs such as [Architecture](architecture.md).
- **Host-runtime parity**: end-to-end proof that the installed command surface behaves equivalently inside the host agent. Scriveno does not currently ship this proof for any runtime in the repo.
- **Host-capture-ready**: a target runtime has a reserved capture directory, expected command shape, and required artifacts listed in `data/proof/runtime-parity/capture-status.json`.

## Support Levels

- **Primary reference runtime**: the runtime used as Scriveno's primary example when docs need one concrete reference environment.
- **Standard installer target**: the installer ships a first-class command-directory target for this runtime, with registry and path-shape evidence in the repo.
- **Skills installer target**: the installer generates a bundled manifest for Manus and Generic or per-command skills for Codex.
- **Guided desktop MCP target**: the installer ships setup assets and connector recipes for a documented desktop local-MCP surface rather than a writable command directory.
- **Generic skills fallback**: a catch-all manifest target for platforms without a dedicated runtime adapter.

## Verification Status

- **Registry-tested**: installer registry shape is covered by automated tests.
- **Repo-documented**: detection and install strategy are documented in the repo.
- **Install-surface tested**: automated tests run the installer logic for representative targets and assert command files, agent prompts, and runtime-specific metadata or manifests are written in the expected place.
- **No host-runtime parity verification yet**: Scriveno does not currently ship an end-to-end verification artifact for behavior inside the host runtime.

## Runtime Compatibility Matrix

| Runtime | Install Type | Install Path Shape | Repo Evidence | Support Level | Verification Status |
|---------|--------------|--------------------|---------------|---------------|---------------------|
| Claude Code | commands | `~/.claude/commands/scr-*.md` + `~/.claude/agents` or `.claude/commands/scr-*.md` + `.claude/agents` | Installer registry, registry-tested, install-surface tested, repo-documented | Primary reference runtime | Registry-tested; install-surface tested; repo-documented; no host-runtime parity verification yet |
| Cursor | commands | `~/.cursor/commands/scr` + `~/.cursor/agents` or `.cursor/commands/scr` + `.cursor/agents` | Installer registry, registry-tested, install-surface tested, repo-documented | Standard installer target | Registry-tested; install-surface tested; repo-documented; no host-runtime parity verification yet |
| Gemini CLI | commands | `~/.gemini/commands/scr` + `~/.gemini/agents` or `.gemini/commands/scr` + `.gemini/agents` | Installer registry, registry-tested, install-surface tested, repo-documented | Standard installer target | Registry-tested; install-surface tested; repo-documented; no host-runtime parity verification yet |
| Codex | skills | `~/.codex/skills/scr-*` or `.codex/skills/scr-*` (with mirrored command files in `~/.codex/commands/scr` or `.codex/commands/scr`, plus agent prompts and `.toml` metadata in `~/.codex/agents` or `.codex/agents`) | Installer registry, registry-tested, install-surface tested, repo-documented | Skills installer target | Registry-tested; install-surface tested; repo-documented; no host-runtime parity verification yet |
| OpenCode | commands | `~/.config/opencode/commands/scr` + `~/.config/opencode/agents` or `.opencode/commands/scr` + `.opencode/agents` | Installer registry, registry-tested, install-surface tested, repo-documented | Standard installer target | Registry-tested; install-surface tested; repo-documented; no host-runtime parity verification yet |
| GitHub Copilot | commands | `~/.github/commands/scr` + `~/.github/agents` or `.github/commands/scr` + `.github/agents` | Installer registry, registry-tested, install-surface tested, repo-documented | Standard installer target | Registry-tested; install-surface tested; repo-documented; no host-runtime parity verification yet |
| Windsurf | commands | `~/.windsurf/commands/scr` + `~/.windsurf/agents` or `.windsurf/commands/scr` + `.windsurf/agents` | Installer registry, registry-tested, install-surface tested, repo-documented | Standard installer target | Registry-tested; install-surface tested; repo-documented; no host-runtime parity verification yet |
| Antigravity | commands | `~/.gemini/antigravity/commands/scr` + `~/.gemini/antigravity/agents` or `.gemini/antigravity/commands/scr` + `.gemini/antigravity/agents` | Installer registry, registry-tested, install-surface tested, repo-documented | Standard installer target | Registry-tested; install-surface tested; repo-documented; no host-runtime parity verification yet |
| Manus Desktop | skills | `~/.manus/skills/scriveno/SKILL.md` or `.manus/skills/scriveno/SKILL.md`, with mirrored `commands/scr/` and `agents/` inside the skill bundle | Installer registry, registry-tested, install-surface tested, repo-documented | Skills installer target | Registry-tested; install-surface tested; repo-documented; no host-runtime parity verification yet |
| Perplexity Desktop | guided-mcp | `~/.scriveno/perplexity/SETUP.md` or `.scriveno/perplexity/SETUP.md` plus Perplexity Desktop Connectors setup | Installer registry, registry-tested, guided setup assets, repo-documented | Guided desktop MCP target | Registry-tested; repo-documented; no host-runtime parity verification yet |
| Generic (SKILL.md) | skills | `~/.scriveno/skills/SKILL.md` or `.scriveno/skills/SKILL.md`, with mirrored `commands/scr/` and `agents/` inside the skill bundle | Installer registry, registry-tested, install-surface tested | Generic skills fallback | Registry-tested; install-surface tested; no host-runtime parity verification yet |

## T3 Code

Select the provider used by the thread. T3 Code [gets its commands and skills from the selected environment and provider](https://t3.codes/docs/composer). Scriveno installs into that provider's existing locations. Each installation belongs to the selected provider, and sign-in and provider settings stay in T3 Code.

Run these examples from the book's working directory using the 5.0 `scriveno` binary. While testing an unpublished checkout, replace `scriveno` with `node "/absolute/path/to/scriveno/bin/install.js"`.

```sh
scriveno --project --runtime t3code --t3-provider codex --dry-run
scriveno --project --runtime t3code --t3-provider codex
scriveno smoke --project "$PWD" --runtime t3code --t3-provider codex
scriveno status --project "$PWD" --runtime t3code --t3-provider codex
```

| Provider flag | Start in the thread | Project file to check |
|---|---|---|
| `codex` | `$scr-next` | `.codex/skills/scr-next/SKILL.md` |
| `claude-code` or `claude` | `/scr-next` | `.claude/commands/scr-next.md` |
| `opencode` | `/scr/next` | `.opencode/commands/scr/next.md` |

The interactive installer asks for a provider. On the command line, `--runtime t3code` (also `t3-code`) defaults to Codex. Specify the provider explicitly when switching. An implicit selection that would displace another installation stops. Use `--runtimes t3code,claude-code --t3-provider codex` to keep both in one install. Each provider gets one copy and owns its own profile. The CLI records the concrete runtime in settings and exposes the selected provider and first command in T3 JSON output.

Open a new thread in the installed worktree. Use the provider's shortcut or ask it to read the file shown above when its picker is unavailable. For a different worktree, check the installation there or use a global install. If a provider is disabled, first choose an enabled provider in T3 Code. The host controls worker isolation and write approvals. Next remains read-only. [Recover a blocked Codex save](codex-save.md) in the same worktree.

In the T3 desktop picker with Claude Code, search for `/scr-catch`, `/scr-director` or `/scr-council`. With OpenCode, project and global entries can appear together. Search for `/scrcatch`, `/scrdirector` or `/scrcouncil` and select the matching **command**. The actual invocations are `/scr/catch-up`, `/scr/director` and `/scr/council`. Searching just for `/catch-up` may select a different skill. Run local helpers from the book's root. With OpenCode Save, keep the optional label on the command line and put instructions on the following lines.

### Waiting for a long T3 run

The wait helper requires a directly executable `t3` on PATH. It was exercised with T3 Code 0.1.11 on macOS. A Windows installation with only a `.cmd` wrapper can use the original T3 thread to follow progress. If you use the optional T3 CLI, save the receipt when starting a new request. Choose the enabled provider instance, model and option for the thread. In the [tested environment](../data/proof/runtime-parity/t3-code/README.md) the Claude instance was `claudeAgent` and the installer flag was `--t3-provider claude-code`. The example assumes you have set `provider`, `model`, `option` and `request`. Keep the receipt private.

```sh
receipt="$(mktemp)" &&
  printf 'Keep this receipt %s\n' "$receipt" &&
  t3 thread start --provider "$provider" --model "$model" --option "$option" --json . "$request" > "$receipt" &&
  node .scriveno/lib/t3-wait.js < "$receipt"
```

To resume waiting, run only `node .scriveno/lib/t3-wait.js < "$receipt"`. A global installation uses `~/.scriveno/lib/t3-wait.js`. For a separate T3 profile, pass the same `--base-dir <directory>` to both commands. The helper polls `thread show --messages 0` for the saved project, thread and run. It never starts another turn, grants approval or retries a write. Use `--timeout <seconds>` to change the local 1,800-second limit.

| Exit | What to do |
| --- | --- |
| 0 | The original run finished. Read its result and verify any checkpoint or files before continuing. |
| 1 | Completion is unverified. Inspect the original thread and the saved IDs. |
| 2 | A request needs your attention in T3. |
| 124 | Waiting expired locally. Use the same receipt to check again. |

## OpenCode discovery

[OpenCode commands](https://opencode.ai/docs/commands/) live under `.opencode/commands/scr` in a project or `~/.config/opencode/commands/scr` globally. Open the correct project and let the host finish loading. Look for `/scr/next`, `/scr/catch-up` and `/scr/director`. Nested names use slashes throughout, for example `/scr/sacred/source-tracking` in the full profile. Status, help and recommendations use those spellings. Project records and JSON keep canonical IDs such as `/scr:next`.

For an older **project** installation under `.config/opencode`, preview a repair in the book's root. Inspect the listed changes before applying them.

```sh
scriveno sync --repair --runtime opencode --project "$PWD"
scriveno sync --repair --runtime opencode --project "$PWD" --apply
scriveno smoke --runtime opencode --project "$PWD"
```

A valid older profile is reused. If records disagree, select the intended `--profile` explicitly. The old directory stays in place. Back up and reconcile any conflicting files shown by the preview. Restart OpenCode in the same root and check the menu again. A running T3 provider can keep its old command text even in a new thread. After updating, let active work finish, restart the provider and check the project file again. If it still uses an older prompt, ask it to read the file directly. Smoke checks the files on disk. Actual discovery requires the running host.

## Agent Surface By Runtime

- Claude Code installs flat command files such as `scr-sync.md` plus agent prompts in its `agents` directory. It does not receive Codex `.toml` metadata.
- Cursor, Gemini CLI, OpenCode, GitHub Copilot, Windsurf, and Antigravity install nested command directories plus agent prompts in their runtime-specific `agents` directory. They do not receive Codex `.toml` metadata.
- Codex installs per-command skills, mirrored command files, agent prompts, and `.toml` metadata because Codex uses that metadata to expose agents.
- Manus Desktop and the generic skills fallback install a manifest `SKILL.md`, mirrored command files, and agent prompts inside the skill bundle.
- Perplexity Desktop receives setup assets for a local-MCP connector. It does not receive writable command or agent prompt directories from the installer.

The host chooses its model and controls the worker API. Installed worker-bearing commands require a [worker isolation preflight](subagent-spawning-protocol.md#worker-isolation-preflight) before dispatch. It checks that the launch confines both task context and file and tool access. Claude Code's native `Agent` qualifies only through the [`claude-2.1.353-agents-file`](subagent-spawning-protocol.md#native-agents-file-profile) profile, launched and validated by a trusted host. In-project and interactive launches, plan and acceptEdits modes, T3 Code, other versions and untested modes stay ineligible. This profile does not establish parity for other hosts, versions or modes. Otherwise use a verified separate session, except for a native-only request, which stops unverified. If no launch can enforce the boundary, report the pass as unverified.

Kimi and other unlisted hosts use the generic `SKILL.md` surface. Commands report whether a verified native worker or separate prompt run supplied a result, or whether no worker ran. `test/worker-isolation.test.js` checks how the installer delivers the preflight. Verification of the host boundary happens at launch.

See [Model Adaptation](model-adaptation.md) for context settings and worker behavior across hosts.

## First-Run Command Shapes

Scriveno docs use `/scr:*` as the shared command id format unless a host-specific example is needed. Installed command surfaces differ by runtime:

- Claude Code: `/scr-first-run`, `/scr-demo`, `/scr-new-work`, `/scr-next`
- OpenCode uses `/scr/first-run`, `/scr/demo`, `/scr/new-work` and `/scr/next`.
- T3 Code follows its selected provider.
- Standard command-directory runtimes: `/scr:first-run`, `/scr:demo`, `/scr:new-work`, `/scr:next`
- Codex: `$scr-first-run`, `$scr-demo`, `$scr-new-work`, `$scr-next`
- Generic skills: read `SKILL.md`, then run the matching file from `commands/scr/`
- Guided targets: follow the generated setup instructions and connector recipe

Use [Quick Proof](quick-proof.md) for a walkthrough with the sample story and [Starter Sets](starter-sets.md) for goal-based command paths.
Use [Runtime Parity Evidence](../data/proof/runtime-parity/README.md) for the committed boundary between install-surface proof and host-runtime parity proof. Use [Host Runtime Capture Protocol](../data/proof/runtime-parity/HOST-CAPTURE-PROTOCOL.md) when recording actual host transcripts or screenshots.
Use [Proof Badges](proof-badges.md) for the evidence-level vocabulary behind these claims.

## Shared Auto-Invoke Engine

Every install target receives the same read-only status engine through Scriveno's shared asset directory:

- global installs: `~/.scriveno/lib/auto-invoke-engine.js`
- project installs: `.scriveno/lib/auto-invoke-engine.js`
- source checkouts: `lib/auto-invoke-engine.js`

The same shared asset directory receives `templates/`, `data/`, `lib/`, and `docs/`, including `docs/model-adaptation.md`, `docs/subagent-spawning-protocol.md`, and `docs/drafter-quality.md`. Runtime-specific command surfaces can therefore point to one installed adaptation contract instead of duplicating model guidance in every command.
The runtime smoke check verifies the shared model adaptation docs under `.scriveno/docs/` for the active install scope.

The engine computes proactive state from disk evidence: missing or stale context, plan and draft coverage, unresolved review files, unresolved notes, revision proposals, translation work, publishing prerequisites, stale exports, missing history, and the recommended next command. It does not mutate manuscript files and does not spawn agents. Host commands such as `/scr:next`, `/scr:progress`, `/scr:session-report`, and `/scr:sync` should call it first when local command execution is available, then fall back to their embedded markdown logic when the host cannot run Node.

The public CLI entrypoint is:

```bash
npx @hxp-tools/scriveno@latest status --project .
npx @hxp-tools/scriveno@latest status . --json
npx @hxp-tools/scriveno@latest status --project . --apply-safe
```

After `npm i -g @hxp-tools/scriveno`, you may use the shorter `scriveno status --project .` form. If you only ran `npx @hxp-tools/scriveno@latest`, keep using `npx @hxp-tools/scriveno@latest <command>` for terminal checks.

The JSON form is intended for CI, host adapters, and future runtime smoke tests.

Status output uses the same route-intelligence shape across runtimes: `Candidate agents`, `Candidate local helpers`, and `Manual gates`. That keeps Claude Code, Codex, Cursor, Gemini CLI, OpenCode, GitHub Copilot, Windsurf, Antigravity, Manus, Perplexity Desktop, Kimi-compatible generic skill hosts, and generic skill installs aligned even when their native spawning mechanisms differ.

## Runtime Smoke and Agent Checks

Run the runtime audits through the package CLI.

```bash
npx @hxp-tools/scriveno@latest sync --check
npx @hxp-tools/scriveno@latest smoke --json
npx @hxp-tools/scriveno@latest agents --json
npx @hxp-tools/scriveno@latest routes --json
```

Runtime audits use the active project scope when a project installation is present. Select one explicitly with `smoke --runtime codex --project "$PWD"` or `smoke --runtime codex --global`. The report lists recorded and discovered runtimes for the chosen scope. A missing project file fails even when a global copy exists. Codex resolves mirrored commands relative to each installed `SKILL.md`, so moving a project or isolated home preserves those links.

On POSIX systems, global installs accept one symlink at a runtime base such as `~/.claude`, `~/.codex`, or `~/.scriveno` when the current user owns both the link and the destination directory. OpenCode can use a single link at either `~/.config` or `~/.config/opencode`. A linked base must point directly to a directory. Project install paths and paths below the linked base require ordinary directories and files.

Smoke verifies the selected profile's command IDs, owned-file manifest, linked skills, expected agent prompts and matching Codex metadata. Guided setup checks cover the Perplexity guide and connector recipes. Shared engine files and model adaptation docs are checked in the same scope. Unrelated files do not contribute to pass counts. Smoke returns exit status 1 when any selected installation needs attention.

To repair a scoped installation with the current local package, run `scriveno sync --repair --runtime codex --project "$PWD"` and review the reported changes. Run the same command with `--apply` to apply the repair and check the result. Installs and repairs retain backups of edited managed files and older files whose original contents cannot be verified. Once a change succeeds, redundant rollback copies that match the prior installed manifest are removed. Supply `--profile <key>` explicitly to recover unknown or conflicting profile markers. Repair preserves settings, custom files and other runtimes' command files. The shared worker protocol is used by all runtimes in the selected scope. Repair refreshes an outdated copy and backs it up, even when smoke found the file present. Review that shared change along with the selected runtime's files. Unowned files at managed command paths block repair.

`npx @hxp-tools/scriveno@latest agents` checks installed prompts and reports the host's available setup, including Codex metadata, bundled prompts or guided setup. It cannot verify a worker's context or permissions. Check the [verified launch list](subagent-spawning-protocol.md#verified-launch-list) before sending a brief.

`npx @hxp-tools/scriveno@latest routes` audits the command graph and automation lanes from `data/CONSTRAINTS.json`. It is useful when adding commands because it surfaces whether a route is read-only, local-helper, agent-ready, agent-or-local, mixed, or manual-gated.

## What Scriveno Proves Today

Scriveno currently proves all of the following in-repo:

- a named installer target exists for each runtime listed above
- each target has a declared install strategy (`commands`, `skills`, or `guided-mcp`)
- each target has expected install-path properties in the installer registry
- the runtime registry shape is covered by automated installer tests
- representative install surfaces are covered for Claude Code, standard command-directory runtimes, Codex, Manus Desktop, and the generic skills fallback
- the high-level install strategies and detection rules are documented in [Architecture](architecture.md)

Scriveno does not currently prove:

- end-to-end host-runtime parity across every listed runtime
- that every runtime behaves identically once commands are installed
- dedicated smoke-test artifacts for each runtime environment

That distinction is intentional. Installer-path coverage and guided setup assets are valuable, but they are not the same thing as verified runtime parity.

## Host Capture Queue

Follow [capture status](../data/proof/runtime-parity/capture-status.json) for three host scenarios.

1. Claude Code, because it is the primary reference runtime.
2. Codex, because it uses the generated `$scr-*` skills and agent metadata path.
3. One command-directory host. OpenCode uses nested `/scr/next` for Next. The other standard targets use `/scr:next`.

Claude Code has a native command capture with checkpoint recovery. Its isolated Council was coordinated separately. Codex completed a typed save with scoped Git access and stopped cleanly when permission was unavailable. OpenCode 2.3.2 registered the core and full profiles and dispatched Next. [T3 Code threads](../data/proof/runtime-parity/t3-code/TRANSCRIPT.md) used the Codex Catch Up skill and expanded project commands in Claude Code and OpenCode. The writing checks used separately coordinated threads. The [live retest](../data/proof/runtime-parity/t3-code/TRANSCRIPT.md#retest-after-the-corrections) distinguished drafts without reviews from reviewed drafts with open notes. The two desktop pickers exposed all three new commands. Use the installed Markdown prompts with explicit project paths when shortcuts are unavailable. Full parity still requires isolated work and reliable native dispatch, review and save across hosts.

## See Also

- [Getting Started](getting-started.md) -- install flow and first-run expectations
- [Quick Proof](quick-proof.md) -- first-run proof path and runtime command shapes
- [Proof Badges](proof-badges.md) -- evidence levels for major claims
- [Starter Sets](starter-sets.md) -- small command sets by writing goal
- [Model Adaptation](model-adaptation.md) -- model-owned behavior, host-specific surfaces, and shared adaptation rules
- [Shipped Assets](shipped-assets.md) -- trust-critical files that ship with the package
- [Release Notes](release-notes.md) -- latest package-level summary
