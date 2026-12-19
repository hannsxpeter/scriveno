# Translation Guide

Start with a complete source draft and a substantive `STYLE-GUIDE.md`. Translate one language first, approve its terminology and voice, and review the results before building translated editions.

## Translation approach

Scriveno translates atomic units in manuscript order, using a fresh context for each one. It passes the approved target-language profile first, followed by your source voice guide, the current source passage and relevant glossary, character and translation memory excerpts. The target profile captures how the voice should sound in the chosen language and register. The source guide carries your authorial intent into the translation.

## Getting Started with Translation

### Step 1: Add a Target Language

Configure the language you want to translate into:

```
/scr:translate --add-language fr
```

This adds French to `translation.target_languages` in `.manuscript/config.json`.

Check your configured languages anytime:

```
/scr:translate --languages
```

### Step 2: Create a Glossary

Before translating, set up a glossary for consistent terminology:

```
/scr:translation-glossary fr
```

Scriveno suggests translations for character names, invented terms, recurring phrases, and other terminology. Review and approve renderings before translating. To establish a target voice, open the profile for the language and register, then approve the proposed diff.

```
/scr:translation-glossary fr --voice default
```

Term approval and target voice approval are separate. See [Voice DNA](voice-dna.md) for profile and review details.

### Step 3: Translate

Translate your manuscript:

```
/scr:translate fr
```

Translations are written to `.manuscript/translation/{lang}/drafts/{unit}-DRAFT.md`. If an existing translation would change, Scriveno shows a diff and waits for replacement approval. An explicitly requested `--register <name>` needs an approved profile for that language and register. With only the source guide available, a run can use provisional voice direction and report target register review as unverified.

To translate all configured languages:

```
/scr:translate --all
```

To resume from a specific unit, use its ID from your outline. For example, if the ID is `chapter-3-scene-1`, run the following.

```
/scr:translate fr --from chapter-3-scene-1
```

When the immediately preceding translation has a verification record for the current source, target, language, register and approved target profile, Scriveno supplies its last 200 words to the translator. The same check applies on resume. A changed target profile invalidates that record. Earlier drafts without a record, changed text and missing predecessors are reported as gaps in continuity.

### Step 4: Verify Quality

Run back-translation to check for meaning drift:

```
/scr:back-translate fr
```

This translates the French text back into the configured source language and compares it with the original. Have a qualified target-language reader review the edition before release. See the [Quality Verification](#quality-verification) section for details.

## Glossary Management

Glossaries ensure that character names, place names, and invented terms are translated consistently throughout the manuscript. The translator agent checks the glossary for every unit -- inconsistent terminology across a translated manuscript destroys reader trust.

Glossaries are stored as readable markdown tables at `.manuscript/translation/GLOSSARY-{lang}.md`.

### Creating a Glossary

```
/scr:translation-glossary fr
```

Scriveno extracts terms from your manuscript and generates an initial glossary with suggested translations. Terms are organized by category:

| Category | What It Covers |
|----------|---------------|
| `character_name` | Character names, nicknames, aliases |
| `place_name` | Locations, realms, geographical features |
| `invented_term` | Made-up words, neologisms, world-specific vocabulary |
| `title_honorific` | Titles, ranks, forms of address |
| `recurring_phrase` | Phrases that appear multiple times with specific meaning |
| `cultural_reference` | Setting-specific cultural elements |
| `brand_name` | Proper nouns, organization names |

### Name Handling

Set `translation.name_handling` in `.manuscript/config.json` to choose how names are handled.

- **`keep_original`** -- Keep the original spelling. If the scripts differ, add transliteration in the glossary notes.
- **`transliterate`** -- Render names in the target script.
- **`localize`** -- Names are given culturally equivalent forms (e.g., John becomes Jean in French).

### Adding and Editing Terms

Add a single term:

```
/scr:translation-glossary fr --add "chronoshifter" --translation "chronodecaleur" --category invented_term
```

Bulk import terms:

```
/scr:translation-glossary fr --import
```

Review the glossary for missing terms and inconsistencies:

```
/scr:translation-glossary fr --review
```

Review mode flags missing terms and possible inconsistencies. Resolve conflicts between approved glossary entries, series terms, and translation memory before translating affected units.

## Translation Memory

Translation memory (TM) stores aligned source-target segment pairs from completed translations. When the translator agent works on a new unit, relevant TM segments are loaded into its context so it can reuse approved translations for recurring descriptions, dialogue tags, and narrative patterns.

The TM is stored at `.manuscript/translation/translation-memory.json`.

### When Translation Memory Matters

- **Sacred texts** -- Canonical terms and liturgical phrases must be translated identically every time
- **Series** -- Character names, place names, and invented terms need consistency across volumes
- **Technical writing** -- Terminology consistency is essential for clarity

### Building Translation Memory

After completing a translation, build the TM from your approved translations:

```
/scr:translation-memory fr --build
```

Scriveno aligns source and target segments at the paragraph and sentence level, assigns confidence scores (1.0 for exact alignment, down to 0.3 for fuzzy matches), and deduplicates.

### Translation Memory Commands

```
/scr:translation-memory fr              # Show stats (or build if none exists)
/scr:translation-memory fr --build      # Build/rebuild from completed translations
/scr:translation-memory fr --stats      # Show segment counts and coverage
/scr:translation-memory fr --export     # Export as TMX for external CAT tools
/scr:translation-memory fr --clear      # Clear TM for a language (with confirmation)
```

The TMX export produces industry-standard Translation Memory eXchange format compatible with SDL Trados, MemoQ, OmegaT, and other computer-assisted translation tools.

## Cultural Adaptation

Run cultural adaptation to find localization decisions involving idioms, humor, customs, and other references readers may interpret differently.

```
/scr:cultural-adaptation fr
```

The cultural adaptation review scans your translated text across 9 categories:

| Category | Severity | Examples |
|----------|----------|---------|
| **Idiom** | High | "Break a leg" translated literally instead of using a target-language equivalent |
| **Humor** | High | Jokes relying on source-language wordplay or cultural knowledge |
| **Politeness** | High | Wrong T-V distinction (tu/vous), inappropriate honorific levels |
| **Custom** | Medium | Holidays, greeting conventions, dining etiquette |
| **Measurement** | Medium | Imperial units preserved without metric conversion |
| **Currency** | Medium | Dollar amounts without localization context |
| **Name order** | Medium | Family name first/last conventions (important for Japanese, Chinese, Korean, Hungarian) |
| **Food** | Low | Cultural food references (Thanksgiving turkey, fish and chips) |
| **Punctuation** | Low | Quotation mark style, decimal separators, spacing conventions |

Filter by severity or scope to a specific unit:

```
/scr:cultural-adaptation fr --severity high
/scr:cultural-adaptation fr --unit chapter-2-scene-1
/scr:cultural-adaptation fr --report
```

The `--report` flag generates a standalone report at `.manuscript/translation/{lang}/CULTURAL-ADAPTATION-REPORT.md`.

## Quality Verification

Back-translation is the primary quality verification tool. It translates the translated text back to the source language and shows a side-by-side comparison with drift annotations.

```
/scr:back-translate fr
```

### How It Works

1. The blind meaning reviewer receives only the translated text and the language to back-translate into.
2. After that result is sealed, the coordinator opens the original, compares the texts and annotates each segment for drift.
3. The target style reviewer checks the translated text in a separate fresh context with its approved target profile loaded first.
4. The coordinator reports the two reviews separately. Missing inputs or unavailable isolation leave the affected review unverified.

### Drift Markers

| Marker | Meaning |
|--------|---------|
| **[OK]** | Meaning preserved -- wording may differ but intent is the same |
| **[DRIFT: meaning shift]** | Factual content, intent, or implication changed |
| **[DRIFT: tone shift]** | Emotional register changed (more formal, less urgent, different mood) |
| **[DRIFT: omission]** | Something from the original is missing |
| **[DRIFT: addition]** | Something not in the original was added |

### Fidelity Assessment

The translator receives a labeled current source and, when available, a separate previous translation for continuity. Before saving, Scriveno checks for stale inputs and copies of the entire previous translation or its last 200 words, even without a glossary. A repeated source can reuse the full verified translation only while the preceding unit’s verification record is current. The check ignores whitespace differences and repeats when recording the saved draft.

This check cannot detect a paraphrased scene or a subtle change of meaning. Compare each passage with the current source in both directions. If two scenes share a setting, check what changed, down to who picked up an object, which hand they used and how they addressed the other person. Watch for invented details as well as omissions.

Use the fidelity report to find units to review. Check names, quotations, numbers, units, qualifiers, negation, and omissions even when the report scores highly. Confirm that the same characters perform decisive actions in the same sequence and with the same results. Review cadence, speaker voice, and register separately.

Scope to a specific unit or generate a full report:

```
/scr:back-translate fr --unit chapter-3
/scr:back-translate fr --report
```

A complete, verified run with `--report` writes `BACK-TRANSLATION-REPORT.md` under the target language. A scoped, incomplete or blocked review writes `BACK-TRANSLATION-REVIEW.md` and leaves the full-language report unchanged.

## RTL and CJK Support

Scriveno handles right-to-left and CJK (Chinese, Japanese, Korean) scripts throughout the pipeline.

### Right-to-Left Languages

RTL languages (Arabic, Hebrew, Persian, Urdu) receive special handling:

- **Text direction** -- Export commands pass the Pandoc `dir` variable (`dir=rtl`); the Typst interior templates read that `dir` variable to orient text
- **Template adjustments** -- The Typst interior templates honor RTL: the book template reverses inside/outside margins for RTL binding, and the stageplay template flips its binding margin and page-number alignment. The chapbook and picturebook templates set text direction from the `dir` variable.
- **Font requirements** -- RTL exports need fonts with Arabic/Hebrew glyph support. Scriveno uses system-available fonts by default; specify custom fonts in `.manuscript/config.json`
- **Punctuation** -- Quotation marks use the appropriate convention (e.g., French-style guillemets for Arabic)

### CJK Languages

CJK languages (Chinese, Japanese, Korean) receive:

- **Line breaking** -- CJK-aware line breaking rules (no break within words, proper kinsoku shori for Japanese)
- **Font handling** -- CJK exports use appropriate CJK fonts with correct glyph coverage
- **Spacing** -- No inter-word spaces (CJK convention), proper spacing between CJK and Latin characters
- **Quotation marks** -- Corner brackets are used by default

### Script Detection

Scriveno auto-detects script direction from the language code:

- **RTL:** `ar`, `he`, `fa`, `ur`, `yi`, `ps`, `sd`
- **CJK:** `zh`, `ja`, `ko`
- **LTR:** All other languages

Check the rendered file for font coverage, text direction, line breaks, and navigation before sharing or publishing.

## Multi-Language Publishing

After translating, export your manuscript in all target languages and formats:

```
/scr:multi-publish --languages fr,de,ja --format epub
```

Multi-publish assembles local files for translated editions. Review the localized matter, cover and metadata for each language before distribution.

- **Localized front matter** -- Translated title page, copyright page (with translation credit), dedication, and table of contents
- **Localized back matter** -- Translated author bio, acknowledgments, and auto-generated translator's note
- **Language-specific formatting** -- Correct quotation marks, punctuation spacing, number formatting, and text direction
- **Per-language output** -- Each language gets its own directory: `.manuscript/output/translations/{lang}/`

### Multi-Publish Options

```
/scr:multi-publish --languages fr,de       # Specific languages, interactive format selection
/scr:multi-publish --all-languages          # All configured languages
/scr:multi-publish --format pdf             # Specific format for all languages
/scr:multi-publish --all-languages --all-formats  # Everything
```

For KDP or IngramSpark packages in translated editions, multi-publish creates language-specific packages with translated metadata and localized cover specifications.

## Autopilot Translation

Choose target languages explicitly to start the translation pipeline. With neither language flag, autopilot asks you to select or confirm the configured languages.

```
/scr:autopilot-translate --languages fr,de,ja
```

The autopilot pipeline per language:

1. **Glossary** -- Creates the glossary if it doesn't exist
2. **Translate** produces the units in order, with a fresh context for each and a verified predecessor tail when available
3. **Translation Memory** -- Builds TM from completed translations
4. **Cultural Adaptation** -- Flags culturally sensitive content
5. **Back-Translate** runs both reviews and saves the full-language report when both verify the complete scope. Unverified units or unresolved decisions pause that language before export
6. **Multi-publish** prepares local files in available formats. Use `--skip-publish` to stop after review

### Autopilot Options

```
/scr:autopilot-translate --all-languages       # Translate all configured languages
/scr:autopilot-translate --languages ar --skip-publish   # Translate without exporting
/scr:autopilot-translate --languages fr --skip-adaptation  # Skip cultural adaptation
/scr:autopilot-translate --resume              # Resume interrupted pipeline
```

Autopilot tracks progress in STATE.md so you can resume where you left off after interruption. Each language is independent -- if Arabic completed phases 1-3 and French completed 1-5, resuming picks up each language at its next phase.

## Sacred Text Translation

Sacred texts receive special translation handling with additional controls for theological precision:

- **Translation philosophy** -- Choose between formal equivalence (word-for-word), dynamic equivalence (thought-for-thought), paraphrase (modern accessibility), or interlinear (scholarly word-by-word alignment)
- **Canonical alignment** -- Match vocabulary to a canonical translation (KJV, NRSV, Sahih International, etc.)
- **Preserved source terms** -- Terms like YHWH, hesed, dharma, or taqwa are never translated -- they appear in the source language with transliteration and footnotes
- **Liturgical preservation** -- Maintains rhythmic and musical qualities for passages meant to be read aloud or chanted

Configure sacred translation settings as top-level keys in `.manuscript/config.json`. The most relevant keys are `tradition`, `translation_philosophy`, `canonical_alignment`, `preserve_source_terms`, and `transliteration_style`. Existing projects with a nested `sacred` object are still accepted as legacy input, but new projects use the top-level shape. See the [Sacred Text Guide](sacred-texts.md) for work types, registers, and commands.

## See Also

- [Getting Started](getting-started.md) -- Installation and first project
- [Command Reference](command-reference.md) -- Full list of translation commands
- [Publishing Guide](publishing.md) -- Exporting and publishing your manuscript
