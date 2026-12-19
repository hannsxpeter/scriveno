# ![Scriveno](https://raw.githubusercontent.com/hannsxpeter/scriveno/main/assets/hero.svg)

**Scriveno is an AI writing studio for books, scripts, essays and guides.** Bring a single idea, a folder of notes or a half-finished manuscript. You can work out an outline, draft in your own voice, follow a detail across chapters and prepare an edition for readers.

It works inside an AI app you already use, such as Claude Code, Codex or OpenCode. Your drafts, notes and editorial decisions live together in a folder you can open in any text editor.

[Get started](docs/getting-started.md) · [Read a sample scene](data/demo/.manuscript/drafts/body/1-the-letter-DRAFT.md) · [Browse the guides](docs/README.md) · [Release notes](docs/release-notes.md)

## Start writing

Install [Node.js](https://nodejs.org/) and open a terminal in your writing folder. We recommend Node.js 24 for a new setup. Run this line, choose your AI app and open a fresh session in that app.

```sh
npx @hxp-tools/scriveno@latest
```

**Type the next commands in your AI chat.** Choose one column depending on what you have in front of you.

| Where you write | Try a sample | Start from an idea | Bring a draft |
| --- | --- | --- | --- |
| Claude Code | `/scr-demo` | `/scr-new-work` | `/scr-import draft.docx` |
| Codex | `$scr-demo` | `$scr-new-work` | `$scr-import draft.docx` |
| OpenCode | `/scr/demo` | `/scr/new-work` | `/scr/import draft.docx` |
| Apps that use a colon | `/scr:demo` | `/scr:new-work` | `/scr:import draft.docx` |

In [T3 Code](docs/runtime-support.md#t3-code), use the row for your thread's provider. The examples below use the colon spelling. For example, `/scr:next` becomes `/scr-next` in Claude Code, `$scr-next` in Codex and `/scr/next` in OpenCode.

- **A new project** begins with up to three questions. What are you writing? What's it about? What material do you already have?
- **An existing draft** can be a Word document, plain text, Markdown, RTF or a folder of files. Replace `draft.docx` with your own path. Word files need a converter such as Pandoc. Review the proposed chapter breaks and style guide before you continue.
- **The sample** puts a copy of *The Watchmaker's Daughter* in `scriveno-demo`. Open that folder in your app. Four scenes are drafted, [scene two has editorial notes](data/demo/.manuscript/reviews/2-the-workshop-REVIEW.md) and [scene five has a plan](data/demo/.manuscript/plans/5-the-reunion-PLAN.md). Try `/scr:catch-up` to see what you left open.

Prefer to ask in your own words? Try `$scriveno What do we know about Petra?` in Codex or `/scriveno Where did I leave off?` in Claude Code. See [how to ask for help](docs/conversation.md).

### What makes a draft sound like you?

In the [sample exercise](data/proof/voice-dna/README.md), Elias is waiting to meet his daughter. The same brief produced two different openings.

> Elias stood in the apartment feeling nervous about everything that was about to happen.

With a guide that asks for physical detail and restraint, the scene opens differently.

> The clock was on the table again.

[Read the first version](data/proof/voice-dna/UNGUIDED-SAMPLE.md) and [the guided version](data/proof/voice-dna/GUIDED-SAMPLE.md). Which would you keep?

For your own project, use `/scr:profile-writer` to describe your habits or share a sample. Scriveno records choices about rhythm, dialogue, point of view and imagery in `STYLE-GUIDE.md`. Read a short passage with `/scr:voice-test` and tell it what to change. Approve the guide when it sounds right. Each fresh drafting session reads that guide first. [How Voice DNA works](docs/voice-dna.md)

### From an outline to a finished draft

A fresh install includes **36 core commands**. Use the ones that fit the way you work.

| When you want to… | Try this |
| --- | --- |
| Talk through a premise | Explore it with `/scr:discuss`, then sketch the whole work with `/scr:outline`. |
| Write the next scene | Use `/scr:plan 5` for a plan or `/scr:draft 5` if scene five is ready to write. |
| Change a detail | Ask `/scr:director --impact 2` which later passages depend on scene two. You decide what needs changing. |
| Revise a passage | Read `/scr:editor-review 5`, choose specific changes with `/scr:line-edit 5`, then check voice and continuity with `/scr:voice-check` and `/scr:continuity-check`. |
| Put the work away | Use `/scr:save` for a local checkpoint or `/scr:pause-work` for a handoff. Saving uses Git and may require permission. |
| Return after a break | `/scr:catch-up` separates drafts, plans and open decisions. `/scr:next` suggests one step and waits for you. |

**Want three opinions?** Ask `/scr:council 1-4` for a strict Critic, a generous Advocate and a balanced Editor. Each reads the same draft separately using your current model. You see where they agree and where they disagree. If the app can't isolate the readers, you can request an ordinary editorial review instead. A native-only request stops without sending the brief. [How the Council works](docs/editorial-council.md)

**Want to work in batches?** `/scr:cycle 5` takes one section through discussion, drafting, revision and a save. `/scr:autopilot` can cover several sections. In `/scr:settings`, you can opt into recaps, story checks and editorial panels. Required decisions still pause the run. [Choose your checkpoints](docs/workflow-decisions.md)

## More ways to work

The full profile includes **130 writing commands** across **50 work types**. A screenplay uses acts and scenes. A research paper follows its argument. Technical writing can follow a procedure, and sacred commentary can follow the structure of its source. [Find your kind of writing](docs/work-types.md)

Use `/scr:surface list` to compare profiles. To add every command, run `npx @hxp-tools/scriveno@latest --profile full` in your terminal and choose the same app and installation location. Updates keep your selected profile.

- **Build a world or check a source.** Keep people and places consistent with `/scr:build-world`. Review the notes from `/scr:research` before using them in your work. [Story records](docs/story-memory.md)
- **Work with an editor.** Try another ending on a separate revision track with `/scr:track`. Compare it with your manuscript and decide which changes to keep. [Revision tracks](commands/scr/track.md)
- **Translate a book.** For French, add the language with `/scr:translate --add-language fr` and agree on recurring terms with `/scr:translation-glossary fr`. Translate with `/scr:translate fr` and check for shifts in meaning with `/scr:back-translate fr`. Have a fluent reader check the result. [Translation guide](docs/translation.md)
- **Plan the artwork.** Set the look of the book with `/scr:art-direction`. Use `/scr:illustrate-scene` or `/scr:cover-art` to prepare an illustration brief or a cover concept. [Illustration commands](docs/command-reference.md)
- **Share a draft.** Use `/scr:export --format docx` for an editor or `/scr:export --format epub` for an ebook. Some formats need tools such as Pandoc or Typst. [Formats and requirements](docs/publishing.md)
- **Prepare for publication.** Review front and back matter, artwork and permissions. Run `/scr:prepublish-review`, then use `/scr:publish` to prepare files for a printer, retailer or submission. You choose where and when to send or upload them. [Publishing guide](docs/publishing.md)

[All 130 commands](docs/command-reference.md) · [Starter Sets](docs/starter-sets.md) · [Versatility Paths](docs/versatility-paths.md)

## Your files and privacy

Back up the hidden `.manuscript/` folder along with your work. It holds drafts, plans, your style guide, reviews and progress. Your AI app may send material it reads to its model provider. Check its privacy settings before sharing unpublished work or someone else's writing. Review saved history and exported files before sending them to others.

[Provenance hygiene](docs/provenance-hygiene.md) · [Authenticity and AI detectors](docs/authenticity-and-detectors.md) · [Help with saving in Codex](docs/codex-save.md)

<details>
<summary>Supported apps and installation checks</summary>

[Runtime Support](docs/runtime-support.md) covers 11 installer targets, including Cursor, Gemini CLI, GitHub Copilot, Windsurf, Antigravity and Manus Desktop. Perplexity Desktop uses guided setup. The Kimi-compatible generic skill fallback provides instructions for other apps. Features depend on what each app can run. The installer has a compatibility floor of `Node.js >=20.0.0`.

For a read-only report, run `npx @hxp-tools/scriveno@latest status --project .` in your terminal. If you installed the command globally, use `scriveno status --project .`. The [Status CLI](docs/runtime-support.md#shared-auto-invoke-engine) does not mutate files and does not spawn agents by itself. Its “Candidate agents” section shows possible helpers. See [Route Intelligence](docs/route-graph.md), [Auto-Invoke Policy](docs/auto-invoke-policy.md) and [Model Adaptation](docs/model-adaptation.md).

</details>

<details>
<summary>Examples, testing and contributions</summary>

- [Quick Proof](docs/quick-proof.md) walks through the sample. [Proof Artifacts](docs/proof-artifacts.md) and [Proof Badges](docs/proof-badges.md) show what has been tested. The [voice evaluation](data/proof/voice-dna/EVALUATION.md) uses synthetic material. Independent reader and bilingual assessments remain open.
- [Shipped Assets](docs/shipped-assets.md) · [Contributing](docs/contributing.md) · [Release Checklist](docs/release-checklist.md)

</details>

**Version:** 5.0.4 · [Release history](https://github.com/hannsxpeter/scriveno/blob/main/CHANGELOG.md) · [MIT license](LICENSE)
