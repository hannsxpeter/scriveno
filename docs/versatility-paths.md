# Versatility Paths

Use these examples for projects where the plan needs to do something specific, such as teach a procedure, organize a commentary, or guide an illustrator. The command examples use `/scr:` spelling. Translate that spelling for your AI app as needed. [Getting started](getting-started.md#find-your-command-spelling)

## Long fiction

The [watchmaker demo](quick-proof.md) walks through a complete scene from plan to draft and review. For your own story, run `/scr:new-work` and choose a novel or short story. A plan can give the point of view, the change the scene needs to make, and what should carry into the next scene. Use `/scr:editor-review` for notes and `/scr:save` to keep a checkpoint. [Recorded watchmaker walkthrough](../data/proof/watchmaker-flow/README.md)

## Runbook or technical guide

Start with `/scr:new-work --type runbook`. Describe the reader and what they need to accomplish in `/scr:discuss`. Before drafting, use `/scr:plan` to put prerequisites, steps, verification, and recovery in order. Read the draft against the actual system and use `/scr:editor-review` to look for missing assumptions or unclear steps. [Technical example](../data/proof/technical-flow/README.md)

## Sacred commentary

Start with `/scr:new-work --type commentary`. Name the tradition, the passage you're addressing, and the sources you want to draw on. The specialist profile includes `/scr:sacred:source-tracking`, `/scr:sacred:concordance`, and `/scr:sacred:cross-reference`. Once you've planned and drafted a passage, use `/scr:sacred:doctrinal-check` to identify consistency questions for review alongside your sources. [Commentary example](../data/proof/sacred-flow/README.md) · [Sacred text guide](sacred-texts.md)

## Screenplay or comic

Start with `/scr:new-work --type screenplay` or `/scr:new-work --type comic`. Use `/scr:plan` and `/scr:draft` to shape a scene or sequence. The writing profile includes `/scr:dialogue-audit` for speaking voices. The specialist profile includes `/scr:art-direction`, `/scr:panel-layout`, `/scr:storyboard`, and `/scr:character-ref` for preparing visuals. [Visual example](../data/proof/visual-flow/README.md) · [Work types](work-types.md)

## Translation and publishing

From an existing draft, set terms with `/scr:translation-glossary` and save recurring decisions with `/scr:translation-memory`. Use `/scr:translate` for the passages you choose. Check references and idioms with `/scr:cultural-adaptation` and compare meaning with `/scr:back-translate`. These commands use the translation profile. [Translation guide](translation.md)

For publication, use `/scr:front-matter` and `/scr:back-matter` to prepare the pages your edition needs. The publishing profile includes `/scr:prepublish-review`, `/scr:publish`, and builders for ebook and print packages. File conversion depends on the format and tools available to your app. Use the full command profile if you need translation, publishing, and cover art in the same project. [Publishing guide](publishing.md) · [Translation and publishing example](../data/proof/translation-publishing-flow/README.md)

Each linked example includes a project snapshot, a plan, and a draft or output you can inspect. For tested app behavior, see [Runtime Support](runtime-support.md).
