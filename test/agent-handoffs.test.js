const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const root = path.resolve(__dirname, '..');

function read(file) {
  return fs.readFileSync(path.join(root, file), 'utf8');
}

test('draft hands off one file write and returns metadata separately', () => {
  const draft = read('commands/scr/draft.md');
  const drafter = read('agents/drafter.md');

  assert.match(draft, /The drafter alone writes the assigned draft file/);
  assert.match(draft, /coordinator verifies the file on disk/);
  assert.doesNotMatch(draft, /\*\*Save drafted output\*\*/);
  assert.match(drafter, /Return the written path.*nudges/);
  assert.doesNotMatch(drafter, /Return the drafted prose|Suggest: \/scr:/);
});

test('draft checks plan handoff state before resuming missing atomic units', () => {
  const draft = read('commands/scr/draft.md');

  assert.match(draft, /lowest-numbered planned unit with at least one missing atomic draft/);
  assert.match(draft, /Never overwrite an existing draft/);
  assert.match(draft, /HISTORY\.log.*latest.*scr:plan.*exact unit/);
  assert.match(draft, /check=<count>-flagged/);
  assert.match(draft, /check=READY.*clears/);
  assert.match(draft, /QUESTION: Blocking.*\{N\}-CONTEXT\.md/);
  assert.match(draft, /Before invoking the drafter/);
});

test('draft research goes through the coordinator with a bounded request', () => {
  const draft = read('commands/scr/draft.md');
  const drafter = read('agents/drafter.md');
  const researcher = read('agents/researcher.md');

  assert.match(drafter, /RESEARCH NEEDED: <question>.*<why it matters>.*<existing evidence>/);
  assert.match(drafter, /Leave the draft unwritten/);
  assert.match(draft, /coordinator invokes the installed `researcher\.md`/);
  assert.match(draft, /Before external lookup, verify.*authorization/);
  assert.match(draft, /fresh drafter context.*STYLE-GUIDE\.md first/);
  assert.match(draft, /installed command surface.*touch commands/);
  assert.doesNotMatch(researcher, /invoked by the drafter agent/);
});

test('back-translation keeps its source-blind and target style inputs separate', () => {
  const command = read('commands/scr/back-translate.md');

  assert.match(command, /blind meaning reviewer.*fresh isolated context/);
  assert.match(command, /Supply only the translated text and the source language code/);
  assert.match(command, /After sealing the back-translation.*load the original source text/);
  assert.match(command, /target style reviewer.*separate fresh context/);
  assert.match(command, /Supply the approved target profile first/);
  assert.match(command, /If isolation is unavailable.*unverified/);
  assert.doesNotMatch(command, /performed by you .* in-context|agents\/translator\.md/);
});

test('back-translation only advances a language after complete verified review', () => {
  const command = read('commands/scr/back-translate.md');
  const autopilot = read('commands/scr/autopilot-translate.md');

  assert.match(command, /Write.*BACK-TRANSLATION-REPORT\.md.*only when every unit.*both reviews/);
  assert.match(command, /Scoped.*BACK-TRANSLATION-REVIEW\.md/);
  assert.match(autopilot, /Run `\/scr:back-translate \{lang\} --report`/);
  assert.match(autopilot, /leave phase 5 incomplete.*skip phase 6 for that language/);
});

test('quick-write opts into the named specialists without delegating drafting', () => {
  const quickWrite = read('commands/scr/quick-write.md');

  assert.match(quickWrite, /With either `--research` or `--full`.*installed `researcher\.md`/);
  assert.match(quickWrite, /drafts in the current conversation context/);
  assert.match(quickWrite, /With `--full`.*installed `continuity-checker\.md`.*`voice-checker\.md`.*fresh context/);
  assert.match(quickWrite, /In default mode, report no spawned agents/);
});

test('Director delegates only an explicit deep inspection', () => {
  const director = read('commands/scr/director.md');

  assert.match(director, /Ordinary inspection and Observer events launch no additional workers/);
  assert.match(director, /explicit `--deep`.*installed `story-director`.*read-only/);
  assert.match(director, /isolated prompt-run fallback/);
});

for (const name of ['cycle', 'autopilot']) {
  test(`${name} cannot skip an unfinished draft handoff`, () => {
    const command = read(`commands/scr/${name}.md`);

    assert.match(command, /\`--from\`.*scope/);
    assert.match(command, /check draft coverage.*unresolved plan checks/);
    assert.match(command, /pause.*out of scope/);
  });
}

test('explicit draft revision previews a scoped edit before the coordinator writes', () => {
  const draft = read('commands/scr/draft.md');
  const drafter = read('agents/drafter.md');

  assert.match(draft, /argument-hint: .*\[--revise\]/);
  assert.match(draft, /\`\/scr:draft N --revise\`/);
  assert.match(draft, /refuse to edit a submitted unit/);
  assert.match(draft, /Require the writer.*approve the exact diff and named file/);
  assert.match(draft, /recheck.*guide.*plan.*draft bytes/);
  assert.match(draft, /recoverable copy.*original bytes/);
  assert.match(draft, /Run a fresh voice comparison.*after applying the edit/);
  assert.match(drafter, /In revision mode.*return exact anchors and replacements/);
  assert.match(drafter, /In revision mode.*Leave all files as they are/);
});

test('Cycle and Autopilot revise through the explicit Draft path', () => {
  for (const name of ['cycle', 'autopilot']) {
    const command = read(`commands/scr/${name}.md`);

    assert.match(command, /revise.*\`\/scr:draft N --revise\`/);
    assert.match(command, /keep the draft stage pending.*fresh voice decision/i);
  }
});

test('Draft ignores failed or unchecked planning runs when reading check results', () => {
  const draft = read('commands/scr/draft.md');

  assert.match(draft, /latest successful checked \`scr:plan\` row for this exact unit/);
  assert.match(draft, /Consider only \`outcome=ok\` rows with/);
  assert.doesNotMatch(draft, /blocks drafting even if the row has/);
});

test('the Research and Plan coordinators communicate authorized lookup scope', () => {
  const research = read('commands/scr/research.md');
  const plan = read('commands/scr/plan.md');

  assert.match(research, /explicit \`\/scr:research\` request authorizes public-source lookup within the requested topic/);
  assert.match(research, /worker brief.*authorized sources and tools/);
  assert.match(plan, /research-gap worker.*authorized sources and tools/);
  assert.match(plan, /local evidence only.*when no external lookup is authorized/);
});
