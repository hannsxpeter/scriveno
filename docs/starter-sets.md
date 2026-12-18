# Starter Sets

Choose the few commands that fit your next step. When you're unsure, `/scr:next` reads the project and recommends an action. The examples use `/scr:` spelling. Claude Code uses `/scr-`, Codex uses `$scr-`, and OpenCode uses `/scr/`. T3 Code follows your thread's provider. [Getting started](getting-started.md#find-your-command-spelling)

## Try the demo

Open `/scr:first-run` for the walkthrough or use `/scr:demo` to copy the watchmaker story. In the demo folder, run `/scr:next`, `/scr:draft 5`, `/scr:editor-review 5`, and `/scr:save` in order. [Quick Proof](quick-proof.md)

## Draft a book

1. Use `/scr:new-work` to start or `/scr:import` to bring a draft.
2. Build or refine the style guide with `/scr:profile-writer`. Read and approve a sample with `/scr:voice-test`.
3. Talk through a scene with `/scr:discuss`, outline it with `/scr:plan`, and write it with `/scr:draft`.
4. Read the notes from `/scr:editor-review`. Make the revisions you want and use `/scr:save` to keep a checkpoint.

## Polish a manuscript

Use `/scr:continuity-check` for contradictions, `/scr:voice-check` for departures from your style guide, and `/scr:pacing-analysis` for how the work moves. Apply sentence-level changes with `/scr:line-edit`. The writing profile adds `/scr:copy-edit`, `/scr:polish`, `/scr:history`, and `/scr:compare`.

## Build a world and research

Start with `/scr:new-character` when you need a cast entry. The writing profile adds `/scr:build-world`, `/scr:new-place`, `/scr:new-people`, and `/scr:geography-map`. The specialist profile adds `/scr:research` for sourced notes you can review before applying them to the work.

## Publish an ebook

The publishing profile adds destination, export, and packaging commands. Start with `/scr:front-matter` and `/scr:back-matter` to prepare the material that fits the current work type. Write the description with `/scr:blurb` and run `/scr:prepublish-review` for final editorial notes. Use `/scr:publish` to choose a destination, see missing material, and follow the checks for that destination. Publishing includes existing front and back matter without drafting it. Writing new material stays in dedicated commands. `/scr:build-ebook` builds the package. `/scr:export` creates a file for a specific format. Cover art commands are in the specialist profile. [Publishing guide](publishing.md)

## Translate a work

The translation profile adds `/scr:translation-glossary` for recurring terms and `/scr:translation-memory` for approved decisions. Use `/scr:translate` after setting up the glossary. Try `/scr:cultural-adaptation` for idioms and references and `/scr:back-translate` to check meaning. [Translation guide](translation.md)

## Build sacred commentary

Choose a commentary or another sacred work type in `/scr:new-work`. The specialist profile adds `/scr:sacred:source-tracking` for source notes, `/scr:sacred:concordance` for linking terms to passages, and `/scr:sacred:cross-reference` for related passages. After you draft a section, use `/scr:sacred:doctrinal-check` to flag points for your review. [Sacred text guide](sacred-texts.md)

## Return to a manuscript

Use `/scr:resume-work` or `/scr:catch-up` after time away. `/scr:health` looks for missing files and outdated project records. `/scr:scan` checks what is on disk. If you're weighing a change, try `/scr:director --impact 2` for scene or chapter two or `/scr:council 1-4` for several editorial readings. Use `/scr:settings` to see which optional checks can run during later work.

## Choose which commands you see

A fresh install starts with core commands. Writing, publishing, translation, and specialist profiles add commands for their respective tasks. Use the full profile when your project draws on several groups. Changing the profile leaves your manuscript in place.

Run `/scr:surface status` to see the current profile, or `/scr:surface list` to see the options. Preview a change with `/scr:surface profile full --dry-run`. Follow the output to update the installation for your app and folder. [Command reference](command-reference.md)

For examples that combine these steps in different kinds of writing, see [Versatility Paths](versatility-paths.md).
