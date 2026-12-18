# Publishing Guide

Choose the file your reader or destination asks for. For a read-through, make a review PDF. For a retailer, choose its ebook or print workflow. For an agent, prepare the materials their submission guidelines request.

| Goal | Start here |
|------|------------|
| Give a reader a printable draft | `/scr:export --format pdf --review` |
| Give an editor a Word file | `/scr:export --format docx` |
| Prepare a retail ebook | `/scr:publish --preset kdp-ebook --preflight` for KDP, or choose another destination with `/scr:publish` |
| Build a paperback package | `/scr:publish --preset kdp-paperback --preflight` or `/scr:publish --preset ingram-paperback --preflight` |
| Prepare an agent query | `/scr:publish --preset query-submission --preflight` |

Scriveno prepares local files and a handoff. Review the output, complete any rights, disclosure, and metadata actions, then upload or send the package yourself.

## Prerequisites

Scriveno's export pipeline uses external tools for format conversion. You only need the tools required by your chosen formats.

| Tool | Install | Required For |
|------|---------|-------------|
| **Pandoc** | `brew install pandoc` | DOCX, PDF, EPUB, LaTeX |
| **Typst** | `brew install typst` | PDF generation |
| **Ghostscript** | `brew install ghostscript` | IngramSpark CMYK conversion |
| **Afterwriting** | `npm i -g afterwriting` | Screenplay PDF |
| **Screenplain** | `pip install screenplain` | Final Draft (FDX) export |

Scriveno warns at export time if a required tool is missing and shows the install command for the format you selected.

Markdown and Fountain text exports work with the installed Scriveno command alone. Use `/scr:export --format pdf --review --check` to check format availability and tools before building a review PDF.

## Export Formats

Run `/scr:export` to see formats available for your work type. Run `/scr:export --format <format>` to choose directly. Scriveno assembles eligible front matter, body drafts in outline order, and eligible back matter.

### Core Formats

These cover the most common publishing and review needs.

**Markdown** -- Plain assembled manuscript with no external dependencies.

```
/scr:export --format markdown
```

Output: `.manuscript/output/manuscript.md`

**DOCX (Manuscript Format)** -- Manuscript DOCX assembled through Pandoc. Use this when you need a Word file as the starting point for submissions or further formatting.

```
/scr:export --format docx
```

Output: `.manuscript/output/manuscript.docx`. The shipped path uses Pandoc's default DOCX styling because Scriveno does not bundle a manuscript reference document. If you need standard manuscript formatting, provide your own Pandoc reference document.

**DOCX (Formatted)** uses a separate output filename for a review copy. Supply a Pandoc reference document if you need a particular layout.

```
/scr:export --format docx --formatted
```

Output: `.manuscript/output/manuscript-formatted.docx`. The shipped command path currently uses Pandoc's default DOCX output. If you want a styled review-copy layout, provide your own Pandoc reference document.

**PDF (Manuscript)** -- Standard manuscript-format PDF via the Typst engine.

```
/scr:export --format pdf
```

Output: `.manuscript/output/manuscript.pdf`. Requires Pandoc and Typst.

**PDF (Review Copy)** is formatted for ordinary letter or A4 printing. Use it for a paper read-through or to share with beta readers, editors, and collaborators.

```
/scr:export --format pdf --review
```

Output: `.manuscript/output/manuscript-review.pdf`. Requires Pandoc and Typst. Defaults to letter paper for ordinary printing and can use `review_paper_size: "a4"` in `.manuscript/config.json`. Use this when you want to print or share before publishing.

**PDF (Print-Ready)** creates a book interior with trim, margins, gutters, and page numbers. Check these against your printer’s specifications before upload.

```
/scr:export --format pdf --print-ready
```

Output: `.manuscript/output/manuscript-print.pdf`. Uses the `scriveno-book.typst` template. Default trim size is 6" x 9" -- override via `trim_width` and `trim_height` in `.manuscript/config.json`.

### Ebook

**EPUB 3** is the ebook export. Confirm format and layout requirements for your chosen retailer.

```
/scr:export --format epub
```

Output: `.manuscript/output/manuscript.epub`. Includes table of contents, metadata, and custom CSS styling via `scriveno-epub.css`. If an ebook front cover exists at `.manuscript/build/ebook-cover.jpg` (or `.png`), it's embedded automatically.

For platform-aware EPUB builds, use `/scr:build-ebook --platform <platform>`. Shipped platform profiles live under `templates/platforms/` for `kdp`, `ingram`, `apple`, `bn`, `d2d`, `kobo`, `google`, and `smashwords`. The build command validates the platform manifest, confirms EPUB support, and carries the selected platform label plus `epub_variant` into output metadata.

## Canonical Cover Deliverables

Scriveno treats cover files as a separate build contract under `.manuscript/build/`.

| Deliverable | Canonical file | Requirements |
|-------------|----------------|--------------|
| Ebook cover | `.manuscript/build/ebook-cover.jpg` (PNG also accepted) | Front cover only, `1600 x 2560`, RGB, no spine, no back, no bleed |
| Paperback cover | `.manuscript/build/paperback-cover.pdf` | Full wrap, PDF/X-1a:2001, CMYK, 300 DPI, embedded fonts, flattened transparency, `0.125"` bleed |
| Hardcover cover | `.manuscript/build/hardcover-cover.pdf` | Full case wrap, PDF/X-1a:2001, CMYK, 300 DPI, embedded fonts, flattened transparency, board-wrap allowances |

Keep editable source files under `.manuscript/build/source/`.

For paperback and hardcover, treat exact wrap width, spine width, and guide lines as **template-driven** values from the current IngramSpark Cover Template Generator (or the current target-platform equivalent), not static math baked into Scriveno docs.

Use `/scr:cover-art --prompt-only` for a brief to give a designer or image tool. The command can also produce SVG or HTML/CSS cover artwork and use available local tools to convert it. Keep editable sources in `.manuscript/build/source/`. Use `/scr:compliance-check` to review the destination’s current rules for disclosing agent-generated imagery.

If EPUBCheck is available, use it after export and check the result in your target reader or retailer previewer.

### Screenplay Formats

Fountain is available to the script group. FDX is limited to screenplay and TV work.

**Fountain** -- Plain-text screenplay format. No external tools needed -- Scriveno converts your manuscript directly.

```
/scr:export --format fountain
```

Output: `.manuscript/output/screenplay.fountain`. If Afterwriting is installed, Scriveno can also generate a formatted screenplay PDF (`screenplay.pdf`).

**FDX (Final Draft XML)** -- The industry-standard format for screenplay submission. Chains through Fountain as an intermediate step.

```
/scr:export --format fdx
```

Output: `.manuscript/output/screenplay.fdx`. Requires Screenplain.

### Academic

Available for academic and sacred text work types.

**LaTeX** -- LaTeX source file for journal submissions, thesis formatting, or further editing in Overleaf.

```
/scr:export --format latex
```

Output: `.manuscript/output/manuscript.tex`. Uses the `scriveno-academic.latex` template. If a bibliography file exists at `.manuscript/bibliography.bib`, citations are processed automatically with `--citeproc`.

## Platform Packages

Platform packages bundle everything a specific publishing platform needs into a single directory -- interior files, cover specifications, metadata, and checklists.

The lower-level build commands are platform-aware too:

- `/scr:build-ebook --platform <platform>` loads `templates/platforms/{platform}/manifest.yaml`, validates EPUB support, and writes platform metadata.
- `/scr:build-print --platform <platform>` uses print and academic platform profiles for trim-size, page-count, and template routing.

If a project has top-level `platform` in `.manuscript/config.json`, build commands use it when `--platform` is omitted. Otherwise ebook builds default to `kdp`.

### KDP (Kindle Direct Publishing)

**KDP Ebook** uses EPUB. Check the images, alt text, table of contents, and fonts before submission.

```
/scr:export --format epub
```

Use `/scr:build-ebook --platform kdp` for the platform-aware EPUB build, or use the standard export and inspect the result in your target previewer.

**KDP Print** -- Paperback submission package with interior PDF, cover handoff brief, and metadata.

```
/scr:export --format kdp-package
```

Output: `.manuscript/output/kdp-package/` containing:

- `interior.pdf` -- Print-ready interior with your chosen trim size
- `cover-specs.md` -- Canonical print-cover handoff brief pointing at `.manuscript/build/paperback-cover.pdf`
- `kdp-metadata.md` -- Title, author, language, suggested categories and keywords

**Print-cover geometry:** Use the current platform template generator for exact wrap width, spine width, bleed, and safe zones. Scriveno's package tells you which canonical build asset to supply; it does not treat hard-coded paper-factor math as the final source of truth for print covers.

**Supported trim sizes:** 5" x 8", 5.25" x 8", 5.5" x 8.5", 6" x 9", and others. Set `trim_width` and `trim_height` in `.manuscript/config.json`.

### IngramSpark

Prepare a CMYK interior and accompanying handoff files for IngramSpark.

```
/scr:export --format ingram-package
```

Output: `.manuscript/output/ingram-package/` containing:

- `manuscript-cmyk.pdf` -- Interior converted to CMYK color space via Ghostscript
- `cover-specs.md` -- Full-wrap cover handoff brief pointing at `.manuscript/build/paperback-cover.pdf`
- `ingram-metadata.md` -- Publishing metadata for IngramSpark

The conversion targets CMYK PDF/X-1a. Before submission, confirm the output’s conformance, embedded fonts, resolution, and color. Get exact print-cover geometry from the platform’s current cover template.

### Submission and Query Packages

**Query Package** combines a query letter, synopsis, and sample chapters in one DOCX. Check the agent’s requested sample length, formatting, and delivery method.

```
/scr:export --format query-package
```

Output: `.manuscript/output/query-package/` containing `query-letter.md`, `synopsis.md`, `sample-chapters.md` (first 3 chapters), and a combined `query-package.docx`. If the query letter or synopsis don't exist yet, Scriveno tells you which commands to run (`/scr:query-letter`, `/scr:synopsis`).

**Submission Package** -- Full manuscript submission for agents or publishers who request the complete work.

```
/scr:export --format submission-package
```

Prepare the full DOCX, synopsis, query letter for adapting into a cover letter, and author bio. The command collects available materials under `.manuscript/output/submission-package/` and writes `submission-checklist.md`. Verify that every file the recipient asks for is present and formatted as requested.

For a freshness check before packaging, use `/scr:publish --preset submission-package`. Scriveno compares the Word manuscript with the included drafts and front and back matter. It also checks each file in an existing submission package against its source. If a file is out of date or Scriveno cannot confirm that it is current, it pauses so you can choose whether to rebuild or reuse it. An unattended run waits for your decision. You send the finished package yourself.

## Publish Wizard

The publish wizard chains multiple export and build commands into a single workflow based on your publishing destination.

Publishing boundary:

- `/scr:publish`: destination wizard and sequencing.
- `/scr:export`: one-off format output.
- `/scr:build-ebook`, `/scr:build-print`, `/scr:build-smashwords`, and `/scr:build-poetry-submission`: final package builders for a specific channel or format.
- `/scr:front-matter` and `/scr:back-matter`: content creation before packaging.
- `/scr:prepublish-review`: final editorial gate.
- `/scr:provenance-check`: optional read-only audit of invisible markers, metadata, and provenance manifests.
- `/scr:provenance-clean`: optional dry-run cleanup plan that writes cleaned copies only after `--apply`.

```
/scr:publish
```

The interactive wizard asks what you want to do and checks the prerequisites for that destination. Use `--preflight` to check readiness and tools before any deliverables are written. Use `/scr:front-matter` and `/scr:back-matter` to complete missing matter.

### Presets

Choose a preset directly. Academic presets may ask for the required wrapper if it is missing from your project.

```
/scr:publish --preset kdp-paperback
```

| Preset | What It Does |
|--------|-------------|
| `kdp-paperback` | Print-ready PDF + KDP package with cover specs |
| `kdp-ebook` | EPUB with KDP-compatible CSS and metadata |
| `query-submission` | Query letter + synopsis + sample chapters as DOCX |
| `ebook-wide` | EPUB and manuscript PDF for wide distribution |
| `ingram-paperback` | CMYK PDF/X-1a + IngramSpark package |
| `academic-submission` | Build with the selected academic wrapper |
| `thesis-defense` | Thesis or dissertation build with the selected academic wrapper |
| `screenplay-query` | Fountain, FDX, and the query package. Fountain can also produce a PDF when Afterwriting is installed |
| `submission-package` | Full manuscript DOCX and supporting materials |
| `share-pdf` | Printable review PDF |
| `share-docx` | DOCX for sharing |
| `share-epub` | Standalone EPUB for sharing |
| `share-bundle` | Review PDF, DOCX, and EPUB where available |
| `all-formats` | Markdown, DOCX, PDF, and EPUB where available |

Run all available presets at once:

```
/scr:publish --all
```

## Autopilot Publishing

Autopilot publishing runs quality checks, prepares supporting materials, and builds local output for the requested preset. Run `/scr:autopilot --matter balanced`, `/scr:front-matter`, or `/scr:back-matter` before packaging if you need to add matter.

```
/scr:autopilot-publish --preset kdp-paperback
```

The autopilot pipeline:

1. **Quality checks** report voice or continuity issues and gaps in the draft. These findings are advisory.
2. **Platform compliance** can stop a platform-facing build. A `STOP` verdict blocks it. Review any required actions or unverified findings before upload.
3. **Prerequisites** -- Auto-generates missing non-matter prerequisites such as blurb, synopsis, or query letter when needed by your preset. Front matter and back matter stay in their dedicated commands.
4. **Export** -- Runs the preset pipeline and reports progress.
5. **Report** -- Shows everything that happened: quality scores, generated prerequisites, exported files, and any errors with fix instructions.

Autopilot requires `--preset <preset>`. Use the interactive `/scr:publish` wizard when you want to choose a destination or check readiness before building.

## Pre-Publish Checklist

Before exporting, run these commands to make sure your manuscript is ready:

**Prepublish review** -- Final editorial go/no-go before technical packaging:

```
/scr:prepublish-review
```

Use `--preset <preset>` when you already know the target destination, and `--strict` when you want major issues treated as stop conditions.

**Provenance hygiene** -- Optional artifact audit before upload or distribution:

```
/scr:provenance-check output
/scr:provenance-clean output
```

The first command writes a read-only evidence report. The second previews cleanup and requires `--apply` before writing cleaned copies. Missing provenance evidence does not block publishing, and removing metadata does not change creation history or any AI-content disclosure, copyright, licensing, or attribution duty.

**Platform compliance** -- Policy, copyright, and AI-disclosure gate for retail destinations:

```
/scr:compliance-check --platform kdp-ebook
```

Fetches the current official platform policies (KDP content and metadata guidelines, IngramSpark file requirements, and other retailers as targeted), inventories quoted material, cover and font licensing, and public-domain posture, and writes `.manuscript/reviews/PLATFORM-COMPLIANCE.md` with per-platform verdicts plus the exact upload-screen answers (AI-disclosure boxes, series fields, safe keywords). Policies change without notice, so the command verifies live pages instead of trusting remembered rules.

**Manuscript statistics** -- Check your word count, page estimate, and draft completion:

```
/scr:manuscript-stats
```

Use `--detail` for a per-chapter breakdown. Estimated page count uses the standard 250 words per page.

**Polish** -- Final quality pass over the manuscript:

```
/scr:polish
```

**Voice check** -- Verify voice consistency across the manuscript:

```
/scr:voice-check
```

## Template Customization

Scriveno ships with templates that control the look of your exported files. You can customize them to match your preferences or publisher requirements.

| Template | Location | Controls |
|----------|----------|----------|
| `scriveno-book.typst` | active shared data directory, `export-templates/` | Book interior PDF layout: trim size, margins, headers, page numbers |
| `scriveno-epub.css` | active shared data directory, `export-templates/` | EPUB ebook styling and KDP compatibility |
| `scriveno-academic.latex` | active shared data directory, `export-templates/` | Academic paper and thesis formatting |

Export commands resolve templates from `.scriveno/data/export-templates/` for project installs, `$HOME/.scriveno/data/export-templates/` for global installs, then the repository `data/export-templates/` during development. To customize a template, edit the active installed copy for the runtime scope you are using. The Typst template supports variable overrides for trim size and margins through the export command's flags.

## See Also

- [Getting Started](getting-started.md) -- Installation and first project
- [Command Reference](command-reference.md) -- Full list of export and publish commands
- [Provenance Hygiene](provenance-hygiene.md) -- Read-only audits, safe cleaned copies, optional tools, and residual risk
- [Translation Guide](translation.md) -- Translating your manuscript for international publication
