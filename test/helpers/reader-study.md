# Local reader study

This checkout-only helper supports sections 1, 2, 3 and 6 of the [registered Voice DNA protocol](../../data/proof/voice-dna/EVALUATION.md). It uses Node.js 20 or later and accepts one UTF-8 JSON value (up to 8 MiB) on stdin in `prepare` and `tally`. `template` takes no input. The helper writes JSON to stdout and never writes files itself. Invalid input exits with status 1 and a diagnostic on stderr.

## Prepare and extract a handout

Run the examples from the checkout root. They use invented text and a private temporary directory outside the repo. Keep the bundle, inputs and ballots in private storage. **Share only the extracted individual handout intended for each reader.** The bundle contains the answer key alongside all 18 handouts.

```sh
set -eu
umask 077
study_dir="$(mktemp -d "${TMPDIR:-/tmp}/scriveno-reader-study.XXXXXXXX")"
node test/helpers/reader-study.js template > "$study_dir/template.json"

node - "$study_dir/template.json" > "$study_dir/slots.json" <<'JS'
const { readFileSync } = require('node:fs');
const study = JSON.parse(readFileSync(process.argv[2], 'utf8'));
study.priorExamples = ['The lantern burned out on Tuesday.'];
for (const [index, slot] of study.slots.entries()) {
  const number = index + 1;
  const alias = `alias-${index % 3 + 1}`;
  Object.assign(slot, {
    writer: alias,
    consent: true,
    heldOut: true,
    profileApproved: true,
    profileOwner: alias,
    profileId: `synthetic-profile-${alias}`,
    matched: true,
    brief: `Describe the bell ringing at ${slot.family} exhibit ${number}.`,
    settings: { host: 'synthetic-host', model: 'synthetic-model', parameters: { temperature: 0 } },
    samples: {
      baseline: `A brass bell rang by exhibit ${number}.`,
      candidate: `The brass bell pealed at exhibit ${number}.`,
      unguided: `Someone rang a brass bell near exhibit ${number}.`,
    },
  });
}
console.log(JSON.stringify(study));
JS

node test/helpers/reader-study.js prepare < "$study_dir/slots.json" > "$study_dir/bundle.json"
node -e 'const b = require(process.argv[1]); console.log(JSON.stringify(b.handouts[0], null, 2));' \
  "$study_dir/bundle.json" > "$study_dir/handout-01.json"
```

For a study round, fill the template only after freezing the 18 unseen briefs. Use at least three consenting writers and one approved profile owned by the named pseudonym on each slot. Use consistent aliases with 1 to 64 ASCII letters, digits, underscores or hyphens, starting with a letter or digit. Use a stable private identifier for each profile. Supply the prior examples as strings. Use `[]` only after confirming there are none. The helper checks normalized exact duplicates and literal overlap with supplied examples. Record exclusions and replacements before unblinding.

`settings` records the shared host, model and parameters for a slot. Set `matched` only after confirming the three drafts used those settings and the same brief, source facts and comparable length. Use the brief alone for `unguided`, the frozen 4.0 instructions for `baseline`, and candidate instructions for `candidate`. Keep the frozen files and their input identities with the private records. Permission, ownership, holdout status and matched generation are operator attestations.

Keep the original bundle for the round. Each `prepare` run generates new IDs and randomized A/B/C assignments using `blindSamples`. Each handout carries the opaque round and handout IDs, brief and three texts. Inspect each extracted handout before sharing for identifying details and in-band clues such as prompt residue or version labels. The helper copies the prose, rejects simple variant headings and excludes structured private fields. It cannot anonymize free text or verify provenance.

## Record ballots and tally

Use the IDs from the individual handout. One writer ballot and one secondary ballot may be entered for each handout. Leave identity and contact fields out. Use ordered groups of blind labels on the writer ballot, best first, with A, B and C appearing exactly once per ranking. For example, `[["A","B"],["C"]]` ties A and B above C, and `[["A","B","C"]]` ties all three. Use the string `"unsure"` for uncertainty about either ranking. Ask what the writer would preserve and keep any response in the optional private `preserve` field.

Have the secondary reader check factual integrity, character knowledge, meaning and intentional roughness. Enter the unresolved critical count for that brief, using `0` for a completed check with no unresolved critical items and `null` if the count is missing. Leave entirely missing ballots out of the array. Keep private notes on disputes and adjudication. Apply the protocol's qualified bilingual review separately for French and Japanese.

This example uses the exact IDs from the first synthetic handout and tallies two example ballots.

```sh
node - "$study_dir/bundle.json" "$study_dir/handout-01.json" > "$study_dir/votes.json" <<'JS'
const bundle = require(process.argv[2]);
const { roundId, handoutId } = require(process.argv[3]);
const ballots = [
  { roundId, handoutId, role: 'writer', resemblance: [['A', 'B'], ['C']], usefulness: 'unsure', preserve: 'Bell image.' },
  { roundId, handoutId, role: 'secondary', critical: null },
];
console.log(JSON.stringify({ roundId, key: bundle.key, ballots }));
JS

node test/helpers/reader-study.js tally < "$study_dir/votes.json" > "$study_dir/counts.json"
```

The report includes overall, family and pseudonymous writer counts. Each dimension gives the vote count for both drafts in each pair, in key order (`first` and `second`), plus `tie` and `unsure`. An unsure ranking counts as unsure for each pair. Absent writer ballots appear under `writer.missing` and contribute no pair votes. A missing secondary ballot or a `null` count contributes to `critical.missing`. `critical.unresolved` sums available counts, so interpret zero together with missing coverage.

Use the counts as exploratory evidence under the registered protocol. The helper issues no verdict, estimates no statistical uncertainty, establishes no reader qualification and makes no changes to a writer's profile or defaults.
