# Voice DNA evaluation for the 5.0 candidate

Recorded 2026-12-18. The demos exercise the workflow. The held-out reader study has zero observations so far. There is no measured advantage over 4.0 or bilingual quality verdict. The [20-chapter exercise](#the-last-wash-2026-12-18) measures one short synthetic story.

## What we exercised

| Question | Evidence | Limit |
| --- | --- | --- |
| Can two real hosts use the guide on the same brief? | [Claude Code](../runtime-parity/claude-code/TRANSCRIPT.md) and [Codex](../runtime-parity/codex/TRANSCRIPT.md) used the Watchmaker demo, Scene 4 and the Scene 5 plan. The baseline used 4.0.0 at `b375700`. | Same-session samples on a public demo. No blind judgment. Per-task model token use is unknown. |
| How much repeated instruction text was removed? | A paired Codex rendering of the 127 inherited commands changed only the shared closeout instructions. 119 files shrank. Total bytes fell from 1,261,229 to 1,083,654. The draft command went from 11,562 to 10,065 bytes. | This measures one extraction in isolation. The final roster, task-specific changes, loaded sources and model context costs differ. |
| Can a reviewer trace advice to the text? | [Three manually coordinated readings](../runtime-parity/codex/COUNCIL.md) of four draft files on one model. A separate synthetic 20-unit interruption exercise checks coverage and resumption. | The 20-unit fixture has no reader judgment. |
| Can a session keep different registers separate? | A temporary copy used a Scene 5 sample and French and Japanese formal targets. The source guide and names remained unchanged. Two first-sentence renderings were inspected for plumbing. A local Pandoc DOCX round trip recovered the draft text. | Short examples have no qualified reader verdict. This was a converter check, with no publishing step. |
| Can the scoring tools handle edge cases? | Run `node --test test/voice-evaluation.test.js test/voice-policy.test.js test/voice-workflows.test.js`. The aligned-word fixture keeps 2 of 4 words, cuts 2 and inserts 2. It flags possible movement. | Fixture values have no bearing on a writer's preferred style. The roughness, swapped-guide and phrase-copy controls need a human review too. |

## Protocol registered before enrolling readers

1. Freeze 18 unseen briefs, three each for fiction, memoir, technical work, academic work, poetry and translation. Include at least three consenting writers overall. Use one writer's own approved profile per brief. Hold the test passages out of all profiles, examples and tuning. Exclude unapproved, duplicated and unattributed material. Record the reason and replacement before unblinding.
2. For each brief generate three comparable drafts on the same host and model settings. Give the unguided version the brief alone. Use the frozen 4.0 and candidate instructions for the other two. Match source facts and length. Record host, settings, input identities and coverage. Keep the label key from `blindSamples` separate from the randomized handout. Audit controls for copied text, a swapped guide, a phrase list and deliberate fragments separately.
3. Ask the writer to judge resemblance and usefulness separately and identify what they would preserve. Record a tie or uncertainty explicitly. Have a second reader check factual integrity, character knowledge, meaning and intentional roughness. Require qualified bilingual review of French and Japanese pairs for meaning, register, names and term choices. Record disputed items as unresolved until adjudicated.
4. In a separate continuous 20-chapter run, sample chapters 1, 2, 10, 11, 19 and 20. Check repetitive language, changes in voice, character knowledge and lost setups. Repeat affected passages after a selective edit and in translation. Report any omissions or interrupted coverage.
5. For attributable, writer-approved before and after pairs, divide unchanged aligned words by original words. Leave an empty denominator unknown. Report cuts, insertions, possible moves, collaboration, meaning corrections, edit time and writer satisfaction alongside retention. Keep the raw passages and identity key private.
6. Publish counts by family and writer, ties, unsure votes, missing reviews and uncertainty. Treat the small, repeated-writer sample as exploratory. Require more blinded resemblance wins than losses over 4.0, no hidden family decline and zero unresolved critical meaning or continuity errors before considering an improvement claim. Weak evidence leaves the prior voice default in place. No threshold can approve learning or overwrite the guide.

## The Last Wash, 2026-12-18

This is a public regression exercise. Exclude all its text from the blind study. The baseline source was `b375700`. The packaged 5.0 drafting and translation prompts were from `fc2e0df`. No consented writer was enrolled and no preference vote was recorded. The voice default stays unchanged.

### One continuous story

Codex CLI 0.171.0 ran the drafter prompt on GPT-6.2 Sol at medium effort. Each of the 20 short chapters received the same synthetic guide first, a single scene plan, the preceding planned beats, and up to 200 words of the actual previous chapter. All 20 session identifiers were distinct. The input audit checked those prefixes, tails and completed text responses. This exercised isolated prompt runs directly. The guide was synthetic and uncalibrated. The normal drafting command would pause on that guide. No unattended Autopilot or human approval is implied.

The original story has 3,844 whitespace-delimited words. The sample below counts sentence boundaries at terminal punctuation followed by whitespace or the end of the sample, allowing a closing quote.

| Chapters | Words | Sentences | Words per sentence |
| --- | ---: | ---: | ---: |
| 1 and 2 | 371 | 35 | 10.6 |
| 10 and 11 | 382 | 43 | 8.9 |
| 19 and 20 | 390 | 41 | 9.5 |

Thirteen chapters open with Mina's name. The guide favors short, concrete action, but the repeated openings and hand movements deserve a reader's attention. The phrase “the brass token” occurs 25 times, partly because the guide requires the term. Quotation marks alternate between curly and straight. These observations describe one short exercise. They cannot establish sustained quality over a full-length novel.

Two fresh, tool-disabled Claude Code 2.1.348 continuity readings on Sonnet 5.5 checked the story. In Chapter 2 Mina hides the token from Tom. She shows it to him in Chapter 10 and shows him the ticket in Chapter 14. The Director replay supplies those grounded observations explicitly and checks access before and after disclosure.

- A selective change in Chapter 10 specifies the last towel. The standalone fragment “Too wide.” stays untouched. The first reading flagged a likely lost setup. The towel was left on the sill but later appeared in the basket.
- In Chapter 17 the test editor replaced three sentences to show Mina fetching it. The next reading found the route coherent and raised a remaining question about an unpicked seam later called a tear. The original text, both edits and the later wording remain available for inspection. The separate safety tests cover stale selection refusal.
- One reviewer treated the unexplained water sound as unresolved despite the dryer discovery in Chapter 7. Check the text before adopting a suggestion. Automated readings supply leads and cannot clear a human quality gate.

### Two literary registers

In 18 fresh translation sessions the same Codex model received the selected target profile before the source guide, the installed translator role and one passage. Each language covered 1, 2, 10, 11, 17, 19 and 20 plus the two revisions. The French profile asks for literary past narration and informal sibling speech. The Japanese profile asks for plain narration, natural subject omission and informal dialogue.

The replay checks the approved equivalents of “brass token” and “blue ticket” where present, names, paragraph counts, updated wording, agreement between glossary and memory, rejection of a conflicting term and unchanged source guidance. All nine cases per language passed those mechanical checks. Qualified readers must still assess meaning, register, names and terminology against each source. The two Chapter 10 versions also deserve a check for unintended shifts outside the revised sentence.

Pandoc 3.12.1 converted the revised story, the five-scene Watchmaker demo and seven selected passages in each target language to DOCX and EPUB. All eight outputs retained each checked prose line after round trip to plain text, normalizing Unicode and ignoring spacing, case and punctuation. This tests text recovery only. Layout, accessibility, retail acceptance and human translation quality are separate checks.

### Reproduction and private study

In the source checkout run `node --test test/long-form-replay.test.js test/reader-study.test.js test/voice-evaluation.test.js`. The frozen fixture lives at `test/fixtures/last-wash.json` and includes the guide, plans, passages and input hashes. The tests replay the observed outputs without contacting models. The fixture and study tools are outside the npm package.

Use `test/helpers/reader-study.md` from the checkout to prepare individual randomized handouts and tally responses. A rehearsal with 18 invented briefs and 36 generated ballots checked the full path. It contributes zero observations to the study. Record eligibility, processing permissions, actual reader notes, adjudication and any approved revision pairs privately. The tool accepts operator attestations and checks for literal overlap. It cannot verify consent, detect every identifying detail or replace reader judgment.
