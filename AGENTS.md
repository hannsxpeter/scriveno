## Project

**Scriveno**

Scriveno is an AI writing studio for books, scripts, essays and guides. Writers can bring an idea or a manuscript, develop a voice guide, plan and draft, check continuity, revise with editorial feedback, translate and prepare files for publication. It supports 50 work types with their own vocabulary and structure. Use chapters for a novel, acts for a screenplay and procedures for a runbook. See [the guides](docs/README.md) for the full workflow.

**Core value** Preserve the writer's voice. Every drafter reads the writer's approved `STYLE-GUIDE.md` first, in fresh context for each unit. A score never replaces the writer's judgment.

### Constraints

- **Architecture**: Must remain a pure skill/command system -- no compiled code, no runtime dependencies beyond Node.js for the installer
- **Voice fidelity**: Every feature must preserve the Voice DNA pipeline -- fresh context per atomic unit, STYLE-GUIDE.md loaded first
- **Backward compatibility**: Existing commands and templates must continue working as new features are added
- **Plan authority**: If a command file contradicts the product plan, fix the command -- plan is canonical (section 15 for command specs)
- **Progressive disclosure**: Onboarding asks 3 questions max; depth is optional and additive
- **Runtime credibility**: `>=20.0.0` is the installer compatibility floor. For new installs, prefer a currently supported LTS such as Node.js 24. `docs/runtime-support.md` is the canonical runtime matrix, and installer targets are not interchangeable proof of host-runtime parity.

## Architecture

Use [the architecture guide](docs/architecture.md) for the installer, command files and shared helpers. The command inventory, work types and format availability live in `data/CONSTRAINTS.json`. Check examples against the installed profile. The default core profile is a subset of the full catalog. [Runtime Support](docs/runtime-support.md) distinguishes installation checks from live workflows. An installer target alone does not establish host-runtime parity.

### Export tools

Keep Scriveno dependency-free. Use external tools for conversion and explain missing prerequisites before starting work. Check [the publishing guide](docs/publishing.md) and the selected export command for actual requirements.

- Use Pandoc for document conversion, including EPUB, DOCX and LaTeX source. Use Typst for book interiors and XeLaTeX where the academic format requires it.
- Check the actual platform profile for trim, bleed, cover and output requirements. Ghostscript and ImageMagick handle specific PDF and image tasks. Afterwriting and Screenplain support screenplay conversions.
- Keep Calibre, custom EPUB generators, wkhtmltopdf, Asciidoctor and WeasyPrint out of the standard book workflow. Keep LaTeX optional for ordinary book projects.

### Illustration and translation

Illustration commands prepare prompts or help build original SVG or HTML/CSS artwork using available local tools. Agent-created artwork counts as AI-generated for the disclosure review. Check the destination's current requirements before publication. No image API ships with Scriveno. Keep automatic paid image generation and unofficial integrations out of the workflow.

Translation uses the translator prompt, the approved voice guide, the glossary and project decisions. No translation API ships with Scriveno. Follow [the translation guide](docs/translation.md) for terminology, review and approval. Confirm current provider capabilities and pricing before proposing integrations.

## npm publishing

- Use `npx @hxp-tools/scriveno@latest` for installation. Node 20 is a compatibility floor. Prefer a currently supported LTS for new installs.
- CI runs release checks, but publishing is still manual. Follow [the release checklist](docs/release-checklist.md) for versioning, the lockfile, commit and tag signatures, verification and publication.
- Inspect `npm pack --dry-run` before every publication. Use local npm publishing with 2FA. Keep credentials short-lived and narrowly scoped. Never use classic tokens or put credentials in the repository.
- [Shipped assets](docs/shipped-assets.md) lists the files to compare against the package.

## Currently Shipped Export Templates
The standard templates live in `data/export-templates/`. See `docs/shipped-assets.md` for the full inventory of bundled templates.

| Template | Format | Purpose |
|----------|--------|---------|
| `scriveno-book.typst` | Typst template | Book interior PDF (trim sizes, margins, headers, page numbers) |
| `scriveno-epub.css` | CSS | EPUB styling (clean, readable, KDP-compatible) |
| `scriveno-academic.latex` | LaTeX template | Academic paper/thesis formatting |

See [the full inventory](docs/shipped-assets.md) for the other templates, including stageplay, chapbook, picturebook, academic and fixed-layout EPUB assets.

## Planned Export Templates
| Template | Format | Purpose |
|----------|--------|---------|
| `scriveno-manuscript.docx` | DOCX reference doc | Standard manuscript format (12pt Courier, double-spaced, 1" margins) |
| `scriveno-formatted.docx` | DOCX reference doc | Designed/formatted DOCX for review copies |
| `scriveno-kdp-cover.typst` | Typst template | KDP cover with calculated spine width |
| `scriveno-ingram-cover.typst` | Typst template | IngramSpark full-wrap cover |
## Checks

- **Fast** Run `node --test test/commands.test.js test/constraints.test.js test/auto-invoke-engine.test.js` for command and routing work. Run `npm run policy:check` for documentation and prompts.
- **Full** Run `npm test` and `npm run policy:check`. For a release candidate, `npm run release:check` includes both checks and the package checks. Follow `docs/release-checklist.md` for the remaining release steps.

<!-- godpowers:begin -->
## Godpowers

Project state lives in `.godpowers/` (STATE.md, PLAN.md, DECISIONS.md). Before calling code work done,
run `npx -y @hxp-tools/godpowers@7 verify "<check command>"`. `/god` shows the next step.
<!-- godpowers:end -->
