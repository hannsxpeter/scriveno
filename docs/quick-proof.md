# Quick Proof

Try Scriveno on a short story about a retired watchmaker who receives a letter from a daughter he never knew. The demo includes four drafted scenes, an editor's review of scene two, a populated style guide, and a plan for scene five. You can read the files here or try the commands yourself.

## Try the watchmaker demo

Install Scriveno if you haven't already. Use a spare folder so the demo sits apart from your writing. The getting started guide explains installation scopes and command spelling. [Getting started](getting-started.md)

```sh
npx @hxp-tools/scriveno@latest
```

Open the folder in your AI app. Run the first-run command for a walkthrough and the demo command to copy the sample files to `scriveno-demo/`. Then make that new folder your working folder before asking for the next step. With a project-only install, make sure your app can still see the installed commands when opening the demo. A global install makes the commands available in both folders.

| AI app | See the steps | Copy the demo | Ask what's next |
| --- | --- | --- | --- |
| Claude Code | `/scr-first-run` | `/scr-demo` | `/scr-next` |
| Codex | `$scr-first-run` | `$scr-demo` | `$scr-next` |
| OpenCode | `/scr/first-run` | `/scr/demo` | `/scr/next` |
| Other slash-command targets | `/scr:first-run` | `/scr:demo` | `/scr:next` |

Before drafting, read the [opening scene](../data/demo/.manuscript/drafts/body/1-the-letter-DRAFT.md), the [style guide](../data/demo/.manuscript/STYLE-GUIDE.md), or the [plan for scene five](../data/demo/.manuscript/plans/5-the-reunion-PLAN.md).

Run the commands one at a time. Read the new draft and review before you save a checkpoint.

| AI app | Draft scene five | Review it | Save a local checkpoint |
| --- | --- | --- | --- |
| Claude Code | `/scr-draft 5` | `/scr-editor-review 5` | `/scr-save` |
| Codex | `$scr-draft 5` | `$scr-editor-review 5` | `$scr-save` |
| OpenCode | `/scr/draft 5` | `/scr/editor-review 5` | `/scr/save` |
| Other slash-command targets | `/scr:draft 5` | `/scr:editor-review 5` | `/scr:save` |

T3 Code follows your thread's provider. Claude Code is the primary reference runtime. Check which operations have been verified in your app and where to find guided setup instructions. [Runtime Support](runtime-support.md) If Codex can write the draft but needs separate permission to create a checkpoint, see [Saving in Codex](codex-save.md).

The demo is yours to keep. To remove it, go back to its parent folder and run the demo command with `--clear`. Scriveno asks before deleting the demo folder and any changes you made there.

## Read the samples

- Compare the [unguided draft](../data/proof/voice-dna/UNGUIDED-SAMPLE.md) and the [draft with a style guide](../data/proof/voice-dna/GUIDED-SAMPLE.md). Both use the same brief. [Voice comparison notes](../data/proof/voice-dna/README.md)
- Read the [editor's notes on scene two](../data/demo/.manuscript/reviews/2-the-workshop-REVIEW.md) and the [recorded watchmaker walkthrough](../data/proof/watchmaker-flow/README.md).
- See the [first-run transcripts](../data/proof/first-run/README.md) and [recorded results by AI app](../data/proof/runtime-parity/README.md).

## Check the installation in your terminal

The first command shows the suggested walkthrough. The second checks installed files and reports what it finds. Running them leaves the manuscript files alone. Whether your AI app can discover and run the commands depends on the app.

```sh
npx @hxp-tools/scriveno@latest first-run --project .
npx @hxp-tools/scriveno@latest smoke --json
```

For your own manuscript, see [Getting Started](getting-started.md) and [Starter Sets](starter-sets.md). For examples in other kinds of writing, see [Versatility Paths](versatility-paths.md).
