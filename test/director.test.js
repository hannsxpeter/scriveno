'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { digest, recordDecision } = require('../lib/editorial-memory');
const { inspect, revisionImpact, knowledgeAt, refresh, readAttention, monitor } = require('../lib/story-director');

const demo = path.resolve(__dirname, '../data/demo/.manuscript');

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'scriveno-director-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const manuscript = path.join(root, '.manuscript');
  fs.cpSync(demo, manuscript, { recursive: true });
  return manuscript;
}

const workshop = [
  { id: 'visit', kind: 'fact', key: 'workshop-entry', value: 'Elias entered after the funeral',
    source: 'drafts/body/2-the-workshop-DRAFT.md', anchor: 'After the funeral, after the silence that followed, he had come down here once', method: 'observed' },
  { id: 'opening', kind: 'fact', key: 'workshop-entry', value: 'Elias only entered on Friday',
    source: 'drafts/body/4-the-clock-DRAFT.md', anchor: 'The workshop door opened for the first time in three years', method: 'observed' },
  { id: 'door', kind: 'ambiguity', key: 'door', value: 'The side of the workshop door stays ambiguous.',
    source: 'drafts/body/4-the-clock-DRAFT.md', anchor: 'Elias stood in the doorway.', method: 'inferred' },
];

test('inspection checks sources, keeps intentional ambiguity and applies the relevant decision only', t => {
  const manuscript = fixture(t);
  const options = { observations: workshop };
  const assessment = inspect(manuscript, options);
  const [finding] = assessment.items;
  assert.equal(finding.status, 'open');
  assert.equal(finding.references[0].line, 21);
  assert.equal(finding.references[1].line, 3);
  assert.equal(assessment.knowledge.find(entry => entry.id === 'door').kind, 'ambiguity');
  assert.equal(fs.existsSync(path.join(manuscript, 'director')), false);
  recordDecision(manuscript, { ...finding, digest: finding.passageDigest, command: 'editor-review', findingId: finding.id,
    disposition: 'protect', reason: 'Reader must choose an interpretation.',
  }, { authorized: true });
  fs.appendFileSync(path.join(manuscript, finding.source), '\nUnrelated punctuation.');
  assert.equal(inspect(manuscript, options).items[0].status, 'protect');
  const changed = workshop.map(entry => ({ ...entry }));
  fs.appendFileSync(path.join(manuscript, changed[0].source), '\nElias visited in May.\n');
  changed[0].anchor = 'Elias visited in May.';
  assert.equal(inspect(manuscript, { observations: changed }).items[0].status, 'open');
});

test('reader cutoffs and character knowledge preserve reading order and access', t => {
  const manuscript = fixture(t);
  const observations = [
    { ...workshop[0], id: 'known', kind: 'knowledge', method: 'witnessed', characters: ['Elias'], storyTime: '1992' },
    { ...workshop[0], id: 'private', kind: 'knowledge', method: 'told', characters: ['Petra'], visibility: 'private' },
    { ...workshop[1], id: 'later', kind: 'knowledge', method: 'inferred', characters: ['Elias'], storyTime: '1985' },
  ];
  const result = inspect(manuscript, { observations });
  assert.deepEqual(knowledgeAt(result, { asOf: 2, character: 'Elias' }).map(item => item.id), ['known']);
  assert.deepEqual(knowledgeAt(result, { asOf: 4, character: 'Elias' }).map(item => item.id), ['known', 'later']);
  assert.deepEqual(knowledgeAt(result, { asOf: 4 }).map(item => item.id), ['known', 'later']);
});

test('impact follows changed and missing anchors through dependent sources without changing them', t => {
  const manuscript = fixture(t);
  const old = inspect(manuscript, { observations: workshop });
  const previous = path.join(manuscript, workshop[0].source);
  const newAnchor = 'Elias visited in May.';
  fs.writeFileSync(previous, fs.readFileSync(previous, 'utf8').replace(workshop[0].anchor, newAnchor));
  const before = fs.readFileSync(previous);
  const result = revisionImpact(manuscript, old, { observations: [{ ...workshop[0], anchor: newAnchor }, ...workshop.slice(1)], unit: 2 });
  assert.deepEqual(result.affected.map(row => row.id), ['opening']);
  assert.deepEqual(result.remapped.map(row => row.id), []);
  assert.deepEqual(fs.readFileSync(previous), before);
});

test('refresh applies opt-in events, publishes complete generations and preserves prior output on a forced race', t => {
  const manuscript = fixture(t);
  const configPath = path.join(manuscript, 'config.json');
  const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  const options = { observations: workshop, event: 'save', authorized: true };
  assert.equal(monitor(manuscript, options).action, 'skip');
  assert.throws(() => refresh(manuscript, options), /authorization/i);
  config.director = { mode: 'observer', refresh_on: ['save'] };
  fs.writeFileSync(configPath, JSON.stringify(config));
  assert.equal(monitor(manuscript, options).action, 'inspect');
  assert.equal(fs.existsSync(path.join(manuscript, 'director')), false);
  config.director.mode = 'assisted';
  fs.writeFileSync(configPath, JSON.stringify(config));
  assert.throws(() => refresh(manuscript, { ...options, event: 'catch-up' }), /authorization/i);
  const first = refresh(manuscript, options);
  assert.equal(readAttention(manuscript).generation, first.generation);
  assert.equal(first.items[0].digest, digest(fs.readFileSync(path.join(manuscript, first.items[0].source))));
  assert.equal(monitor(manuscript, options).action, 'skip');
  const indexPath = path.join(manuscript, 'director/attention.json');
  const prior = fs.readFileSync(indexPath);
  assert.throws(() => refresh(manuscript, { ...options, explicit: true, beforePublish() {
    fs.appendFileSync(path.join(manuscript, workshop[0].source), '\nWriter edit.');
    assert.throws(() => refresh(manuscript, { ...options, explicit: true }), /in progress/);
  } }), /changed/);
  assert.deepEqual(fs.readFileSync(indexPath), prior);
  assert.equal(readAttention(manuscript), null);
  config.director.mode = 'off';
  fs.writeFileSync(configPath, JSON.stringify(config));
  assert.equal(monitor(manuscript, options).action, 'skip');
  assert.deepEqual(fs.readFileSync(indexPath), prior);
});

test('reader forms use applicable models and a hypothetical date change remains in chat', t => {
  const manuscript = fixture(t);
  const configFile = path.join(manuscript, 'config.json');
  const config = JSON.parse(fs.readFileSync(configFile, 'utf8'));
  fs.writeFileSync(configFile, JSON.stringify({ ...config, work_type: 'runbook', group: 'technical_writing' }));
  const before = fs.readFileSync(path.join(manuscript, workshop[0].source));
  const observations = workshop.map(item => ({ ...item, kind: 'timeline', storyTime: 'Friday' }));
  const prior = inspect(manuscript, { observations });
  assert.equal(prior.vocabulary, 'procedural dependencies');
  const preview = revisionImpact(manuscript, prior, {
    observations, unit: 2, proposed: [{ id: 'visit', value: 'Elias entered the workshop on Thursday', storyTime: 'Thursday' }],
  });
  assert.equal(preview.changed[0].after.value, 'Elias entered the workshop on Thursday');
  assert.equal(preview.changed[0].hypothetical, true);
  assert.deepEqual(preview.affected.map(item => item.id), ['opening']);
  assert.deepEqual(fs.readFileSync(path.join(manuscript, workshop[0].source)), before);
  fs.writeFileSync(configFile, JSON.stringify({ ...config, work_type: 'poetry_collection', group: 'poetry' }));
  const poetry = inspect(manuscript, { observations });
  assert.equal(poetry.vocabulary, 'images and form');
  assert.deepEqual(poetry.items, []);
});

test('setup windows flag planted promises and a split remaps only a single exact anchor', t => {
  const manuscript = fixture(t);
  const record = path.join(manuscript, 'RECORD.md');
  fs.writeFileSync(record, '## Promises and payoffs\n\n| promise | Carry the clock | Scene 2 | Scene 4 | planted |\n| promise | Side door | Scene 2 | Scene 3 | abandoned |\n');
  const prior = inspect(manuscript, { observations: workshop });
  assert.deepEqual(prior.items.filter(item => item.kind === 'promise').map(item => item.summary), [
    'Carry the clock reached its recorded payoff window.',
  ]);
  const original = path.join(manuscript, workshop[0].source);
  fs.writeFileSync(original, fs.readFileSync(original, 'utf8').replace(workshop[0].anchor, 'Elias remembered the funeral.'));
  const split = 'drafts/body/5-split-DRAFT.md';
  fs.writeFileSync(path.join(manuscript, split), workshop[0].anchor + '\n');
  let impact = revisionImpact(manuscript, prior, { observations: workshop.slice(1), unit: 2 });
  assert.equal(impact.remapped[0].source.source, split);
  fs.writeFileSync(path.join(manuscript, 'drafts/body/6-copy-DRAFT.md'), workshop[0].anchor + '\n');
  impact = revisionImpact(manuscript, prior, { observations: workshop.slice(1), unit: 2 });
  assert.equal(impact.uncertain[0].id, 'visit');
});

test('Council attention uses supporting observations and excludes challenge-only groups', () => {
  const { supportedCouncilObservation } = require('../lib/story-director');
  assert.equal(supportedCouncilObservation({ perspectives: [
    { severity: 'high', stance: 'challenge', observation: 'Leave it ambiguous.' },
    { severity: 'low', stance: 'support', observation: 'Clarify the timeline.' },
  ] }), 'Clarify the timeline.');
  assert.equal(supportedCouncilObservation({ perspectives: [
    { severity: 'high', stance: 'challenge', observation: 'Leave it ambiguous.' },
  ] }), null);
});

test('Director rotates only verified generated snapshots and leaves unknown content alone', t => {
  const manuscript = fixture(t);
  const options = { authorized: true, explicit: true };
  const first = refresh(manuscript, options);
  const directory = path.join(manuscript, 'director');
  const extra = path.join(directory, 'snapshot-' + first.generation, 'My notes.md');
  const foreign = path.join(directory, 'snapshot-abcdef12-1234-1234-1234-123456789abc');
  fs.writeFileSync(extra, 'Keep these notes.');
  fs.mkdirSync(foreign);
  let latest;
  for (let i = 0; i < 8; i++) latest = refresh(manuscript, options);
  const snapshots = fs.readdirSync(directory).filter(name => name.startsWith('snapshot-'));
  assert.equal(snapshots.length, 7);
  assert.deepEqual(latest.retained.map(row => row.generation).sort(),
    snapshots.filter(name => name !== path.basename(foreign) && name !== 'snapshot-' + first.generation)
      .map(name => name.slice('snapshot-'.length)).sort());
  assert.equal(readAttention(manuscript).generation, latest.generation);
  assert.equal(fs.readFileSync(extra, 'utf8'), 'Keep these notes.');
});
