# Getting started with Scriveno

Scriveno helps you plan, draft, revise, and finish a piece of writing inside an AI app that can work with files. Try the sample story first if you'd like to see how it works. [Quick Proof](quick-proof.md)

## Install Scriveno

You need an AI app such as Claude Code, Codex, or OpenCode, and Node.js >=20.0.0 for the installer. For a new installation, use a currently supported LTS release such as Node.js 24.

Run this in your terminal.

```sh
npx @hxp-tools/scriveno@latest
```

The installer asks which AI app you use, whether to install for all your projects or just the current folder, and whether to show Writer or Developer output. If you use T3 Code, select T3 Code and then the provider your thread uses. Open a new session in your writing folder after installing. If you chose a project-only installation, open the folder you installed into. Writer mode uses plain language and shows the choices you need to make. It still uses local version tracking when you save.

Fresh installs start with core commands, including the demo, import, voice setup, planning, drafting, review, and save. Updates keep the existing command selection. To see all commands on a new install, run `npx @hxp-tools/scriveno@latest --profile full` instead. You can change the selection later with the `surface` command. [Starter Sets](starter-sets.md#choose-which-commands-you-see)

## Find your command spelling

Enter writing commands in your AI app's chat. This guide uses names such as `new-work` and `next`. Use the spelling for your app.

| AI app | Start a project | Ask what to do next |
| --- | --- | --- |
| Claude Code | `/scr-new-work` | `/scr-next` |
| Codex | `$scr-new-work` | `$scr-next` |
| OpenCode | `/scr/new-work` | `/scr/next` |
| Other slash-command targets | `/scr:new-work` | `/scr:next` |
| T3 Code | Use the spelling for your thread's provider | Use the spelling for your thread's provider |

Perplexity Desktop uses guided connector setup. Manus Desktop and the generic target use a bundle of instructions. The installer targets differ in what they can run. Check the supported setup and the evidence for your app. [Runtime Support](runtime-support.md)

You can also ask in your own words. In Claude Code, try `/scriveno What should I do next?`. In Codex, try `$scriveno What should I do next?`. [Conversation guide](conversation.md)

## Start a project or bring a draft

Open the folder you want to use for your work. Scriveno adapts its outline and vocabulary to [50 work types](work-types.md).

- **Starting a new piece?** Run `new-work`. Scriveno asks up to three questions about what you're writing, the premise or research question, and any material you already have. A sentence is enough to get started. `new-work --type runbook` supplies the work type in advance, and `--quick` uses defaults for the premise and existing material questions.
- **Bringing a manuscript?** Start with `import <path>`. Use a local Word, Markdown, plain text, or RTF file, or a folder containing those files. For a Google Doc, download a local copy first. Word import uses a tool such as Pandoc to read the text. Scriveno divides the text into drafts and proposes a style guide and project notes. Check the suggested breaks, style, and any details it marks for your confirmation.

Your project lives in the hidden `.manuscript/` folder. It holds your outline, drafts, review notes, style guide, and progress. Other files depend on what you're writing. A runbook can track procedures and systems. A screenplay can track acts and scenes. Your original import stays separate from the drafts Scriveno creates.

Choose what you share with your AI app. Project files live in your writing folder, and text that your app reads may be sent to its model provider under that provider's settings. You can describe your style if you'd prefer to keep your writing samples out of the session. Check any files you plan to share, including saved history and exports. [Voice guide](voice-dna.md#profiles-and-guide-history)

## Set up your voice and draft

1. Run `profile-writer` to build a style guide from a conversation, or use `profile-writer --analyze <file>` with a sample of your writing. Review the proposed changes and approve the ones you want. If you imported a draft, start by reviewing its proposed guide.
2. Run `voice-test` once the guide contains real preferences. Read the short sample and say what sounds right or what needs adjustment. Approve a sample that feels right so Scriveno can use that guide for drafting.
3. Use `discuss` to talk through the next section when you want a sounding board. Use `plan` to outline that section and `draft` when you're ready for prose. Scriveno uses your style guide first and asks for an isolated drafting session where the app supports one. It tells you when a required check or separate session is unavailable.
4. Run `editor-review` to get revision notes. Choose what to revise, then use `save` to keep a local version you can return to. Saving uses Git and depends on the app's local write permissions. [Saving in Codex](codex-save.md)

Run `next` whenever you're unsure how to continue. It reads the project and suggests a next step. You can also check project status from a terminal with `npx @hxp-tools/scriveno@latest status --project .`. A later session can pick up the same files from your writing folder.

If you installed the command globally, you can also use `scriveno status --project .`. The report lists candidate agents, candidate local helpers, and manual gates. These tell you which checks are available and which decisions need you. The status command does not mutate files or spawn agents by itself. [Auto-Invoke Policy](auto-invoke-policy.md)

## Keep going

Here are a few ways to continue with the full profile in Claude Code. Use the spelling for your app.

- **World and research** -- `/scr-build-world`, `/scr-new-place`, `/scr-geography-map`, `/scr-research`
- **Collaboration** -- `/scr-track` for revision tracks (`create`, `compare`, `merge`, `propose`)
- **Versions** -- `/scr-save`, `/scr-history`, `/scr-versions`, `/scr-compare`
- **Publishing** -- `/scr-front-matter`, `/scr-back-matter`, `/scr-prepublish-review`, `/scr-publish`, `/scr-export`, `/scr-cover-art`, `/scr-blurb`

## Further reading

- Find short routes for editing, research, illustration, translation, and publishing. [Starter Sets](starter-sets.md)
- See how the steps change for technical guides, sacred commentary, and scripts. [Versatility Paths](versatility-paths.md)
- Find command options and examples. [Command Reference](command-reference.md)
- Read the shipped samples and recorded walkthroughs. [Proof Artifacts](proof-artifacts.md)
