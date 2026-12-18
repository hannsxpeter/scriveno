'use strict';

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { test } = require('node:test');

const helper = path.join(__dirname, 'helpers', 'reader-study.js');
const families = ['fiction', 'memoir', 'technical', 'academic', 'poetry', 'translation'];
const variants = ['baseline', 'candidate', 'unguided'];
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

function run(mode, input, raw = false) {
  return runCli([helper, mode], raw ? input : JSON.stringify(input));
}

function runCli(args, input) {
  const result = spawnSync(process.execPath, args, {
    input, encoding: 'utf8', timeout: 5000,
  });
  assert.ifError(result.error);
  assert.equal(result.signal, null);
  return result;
}

function output(mode, input) {
  const result = run(mode, input);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  return JSON.parse(result.stdout);
}

function rejected(mode, input, message) {
  const result = run(mode, input);
  assert.equal(result.status, 1, result.stderr);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, message);
  assert.doesNotMatch(result.stderr, /private|Synthetic|at .*reader-study\.js/);
}

function study() {
  return {
    priorExamples: ['Synthetic retired example.'],
    slots: families.flatMap(family => [1, 2, 3].map(number => ({
      family,
      writer: `Alias-${number}`,
      consent: true,
      heldOut: true,
      profileApproved: true,
      profileOwner: `Alias-${number}`,
      profileId: `profile-${number}`,
      matched: true,
      brief: `Synthetic ${family} brief ${number}.`,
      settings: { host: 'private-host', model: 'private-model', parameters: { temperature: 0 } },
      samples: {
        baseline: `A brass bell rang by ${family} exhibit ${number}.`,
        candidate: `The brass bell pealed at ${family} exhibit ${number}.`,
        unguided: `Someone rang a brass bell near ${family} exhibit ${number}.`,
      },
    }))),
  };
}

test('template gives three blank slots per family and refuses preparation as-is', () => {
  const template = output('template');
  assert.deepEqual(template, {
    priorExamples: null,
    slots: families.flatMap(family => Array.from({ length: 3 }, () => ({
      family, writer: null, consent: false, heldOut: false, profileApproved: false,
      profileOwner: null, profileId: null, matched: false, brief: null, settings: null,
      samples: { baseline: null, candidate: null, unguided: null },
    }))),
  });
  rejected('prepare', template, /prior examples/i);
  rejected('export', {}, /template, prepare or tally/);
});

test('invalid JSON and UTF-8 produce only a generic diagnostic', () => {
  const malformedJson = '{"brief":"Synthetic private text"';
  const invalidUtf8 = Buffer.from([0x22, 0xff, 0x22]);
  for (const [mode, input] of [['prepare', malformedJson], ['tally', invalidUtf8]]) {
    const result = run(mode, input, true);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.equal(result.stderr, 'Expected one valid UTF-8 JSON input.\n');
  }
});

test('prepare accepts exactly 8 MiB and rejects one extra byte', () => {
  const source = study();
  source.slots[0].brief += ' A cloche à midi.';
  const limit = 8 * 1024 * 1024;
  const padded = Buffer.alloc(limit + 1, 0x20);
  padded.write(JSON.stringify(source), 'utf8');

  const accepted = run('prepare', padded.subarray(0, limit), true);
  assert.equal(accepted.status, 0, accepted.stderr);
  assert.equal(accepted.stderr, '');
  assert.deepEqual(JSON.parse(accepted.stdout).handouts.map(handout => handout.brief),
    source.slots.map(slot => slot.brief));

  const rejected = run('prepare', padded, true);
  assert.equal(rejected.status, 1);
  assert.equal(rejected.stdout, '');
  assert.equal(rejected.stderr, 'Input exceeds 8 MiB.\n');
});

test('prepare preserves brief and draft text, with an opaque round and only reader fields', () => {
  const source = study();
  const { key, handouts } = output('prepare', source);
  assert.match(key.roundId, uuid);
  assert.equal(key.entries.length, 18);
  assert.equal(new Set(handouts.map(handout => handout.handoutId)).size, 18);
  assert.deepEqual(handouts, source.slots.map((slot, index) => {
    const entry = key.entries[index];
    assert.match(entry.handoutId, uuid);
    assert.deepEqual(Object.values(entry.labels).sort(), variants);
    assert.deepEqual(entry, {
      handoutId: entry.handoutId, family: slot.family, writer: slot.writer,
      profileId: slot.profileId, settings: slot.settings, labels: entry.labels,
    });
    return {
      roundId: key.roundId,
      handoutId: entry.handoutId,
      brief: slot.brief,
      samples: Object.fromEntries(['A', 'B', 'C'].map(label => [label, slot.samples[entry.labels[label]]])),
    };
  }));
  assert.doesNotMatch(JSON.stringify(handouts), /baseline|candidate|unguided|Alias-|private-|profile-/);
  assert.notEqual(output('prepare', source).key.roundId, key.roundId);
});

test('changing the shuffle draw changes both the private labels and handout texts', () => {
  const source = study();
  const shim = `
    const firstDraw = Number(process.argv.pop());
    require('node:crypto').randomInt = maximum => maximum === 3 ? firstDraw : 0;
    require(process.argv[1]);
  `;
  const permutations = [
    { A: 'candidate', B: 'unguided', C: 'baseline' },
    { A: 'unguided', B: 'baseline', C: 'candidate' },
  ];
  for (const [draw, expected] of permutations.entries()) {
    const result = runCli(['-e', shim, helper, 'prepare', String(draw)], JSON.stringify(source));
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stderr, '');
    const { key, handouts } = JSON.parse(result.stdout);
    assert.deepEqual(key.entries.map(entry => entry.labels), source.slots.map(() => expected));
    assert.deepEqual(handouts.map(handout => handout.samples), source.slots.map(({ samples }) => ({
      A: samples[expected.A], B: samples[expected.B], C: samples[expected.C],
    })));
  }
});

test('prepare rejects incomplete, leaked, reused and unbalanced inputs', () => {
  const cases = [
    [input => { input.priorExamples = [' ']; }, /prior examples/i],
    [input => { input.slots[0].consent = 'true'; }, /consent/i],
    [input => { input.slots[0].heldOut = false; }, /held.out/i],
    [input => { input.slots[0].profileApproved = false; }, /approved profile/i],
    [input => { input.slots[0].profileOwner = 'Alias-2'; }, /approved profile/i],
    [input => { input.slots[0].profileId = 'profile-2'; }, /profile owner/i],
    [input => { input.slots[0].writer = 'someone@example.test'; }, /pseudonym/i],
    [input => { for (const slot of input.slots) {
      slot.writer = slot.profileOwner = 'Only-One';
    } }, /three writers/i],
    [input => { input.slots[0].matched = false; }, /matched/i],
    [input => { input.slots[0].settings.host = ''; }, /settings/i],
    [input => { input.slots[0].settings.parameters = []; }, /settings/i],
    [input => { input.slots[0].brief = ' '; }, /brief/i],
    [input => { delete input.slots[0].samples.candidate; }, /samples/i],
    [input => { input.slots[0].samples.candidate = { text: 'a', model: 'b' }; }, /sample/i],
    [input => { input.slots[0].samples.candidate = 'Candidate: Here is the text.'; }, /variant label/i],
    [input => { input.slots[0].samples.baseline = '**Baseline:** Here is the text.'; }, /variant label/i],
    [input => { input.slots[0].brief += ' SYNTHETIC  RETIRED example.'; }, /known example/i],
    [input => { input.slots[0].samples.candidate += ' Synthetic retired example.'; }, /known example/i],
    [input => { input.slots[1].brief = input.slots[0].brief.toUpperCase(); }, /duplicate/i],
    [input => { input.slots[1].samples.candidate = ` ${input.slots[0].samples.baseline} `; }, /duplicate/i],
    [input => { input.slots[0].samples.candidate = input.slots[0].samples.baseline; }, /duplicate/i],
    [input => { input.slots.pop(); }, /18 slots/i],
    [input => { input.slots[0].family = 'poetry'; }, /three slots.*family/i],
    [input => { input.slots[0].family = 'journalism'; }, /family/i],
  ];
  for (const [change, message] of cases) {
    const input = study();
    change(input);
    rejected('prepare', input, message);
  }
});

function ballot(entry, roundId, fields) {
  return { roundId, handoutId: entry.handoutId, ...fields };
}

test('tally counts all pairs, ties, uncertainty and both types of missing review', () => {
  const { key } = output('prepare', study());
  const { roundId } = key;
  const [first, second, third] = key.entries;
  const label = (entry, variant) => Object.keys(entry.labels).find(id => entry.labels[id] === variant);
  const rank = (entry, ...groups) => groups.map(group => group.map(variant => label(entry, variant)));
  const ballots = [
    ballot(first, roundId, {
      role: 'writer',
      resemblance: rank(first, ['candidate', 'baseline'], ['unguided']),
      usefulness: rank(first, ['unguided'], ['baseline'], ['candidate']),
      preserve: 'Synthetic note.',
    }),
    ballot(second, roundId, {
      role: 'writer', resemblance: 'unsure', usefulness: rank(second, variants),
    }),
    ballot(first, roundId, { role: 'secondary', critical: 2 }),
    ballot(second, roundId, { role: 'secondary', critical: null }),
    ballot(third, roundId, { role: 'secondary', critical: 0 }),
  ];
  const summary = output('tally', { roundId, key, ballots });
  assert.deepEqual(Object.keys(summary), ['overall', 'byFamily', 'byWriter']);
  assert.deepEqual(Object.keys(summary.byFamily), families);
  assert.deepEqual(Object.keys(summary.byWriter), ['Alias-1', 'Alias-2', 'Alias-3']);
  assert.deepEqual(summary.byFamily.fiction, {
    slots: 3, writer: { received: 2, missing: 1 }, secondary: { received: 3, missing: 0 },
    critical: { unresolved: 2, missing: 1 },
    resemblance: {
      'candidate:baseline': { first: 0, second: 0, tie: 1, unsure: 1 },
      'candidate:unguided': { first: 1, second: 0, tie: 0, unsure: 1 },
      'baseline:unguided': { first: 1, second: 0, tie: 0, unsure: 1 },
    },
    usefulness: {
      'candidate:baseline': { first: 0, second: 1, tie: 1, unsure: 0 },
      'candidate:unguided': { first: 0, second: 1, tie: 1, unsure: 0 },
      'baseline:unguided': { first: 0, second: 1, tie: 1, unsure: 0 },
    },
  });
  assert.deepEqual(summary.overall.writer, { received: 2, missing: 16 });
  assert.deepEqual(summary.overall.secondary, { received: 3, missing: 15 });
  assert.deepEqual(summary.overall.critical, { unresolved: 2, missing: 16 });
  assert.deepEqual(summary.byWriter['Alias-1'].critical, { unresolved: 2, missing: 5 });
  assert.deepEqual(summary.byWriter['Alias-3'].writer, { received: 0, missing: 6 });
  assert.deepEqual(summary.byWriter['Alias-3'].critical, { unresolved: 0, missing: 5 });
  assert.deepEqual(summary.byFamily.translation.secondary, { received: 0, missing: 3 });
  assert.doesNotMatch(JSON.stringify(summary), /Synthetic|private-|profile-|handoutId/);
  assert.deepEqual(output('tally', { roundId, key, ballots: [] }).overall.critical, { unresolved: 0, missing: 18 });
});

test('tally rejects malformed, repeated and cross-round ballots and keys', () => {
  const { key } = output('prepare', study());
  const other = output('prepare', study()).key;
  const valid = {
    roundId: key.roundId, key,
    ballots: [ballot(key.entries[0], key.roundId, {
      role: 'writer', resemblance: [['A'], ['B'], ['C']], usefulness: 'unsure',
    })],
  };
  const cases = [
    [input => { input.key = other; }, /round/i],
    [input => { input.key.entries[1].handoutId = input.key.entries[0].handoutId; }, /duplicate/i],
    [input => { input.key.entries[0].labels.B = input.key.entries[0].labels.A; }, /key labels/i],
    [input => { input.key.entries[0].handoutId = 'bad-id'; }, /handout ID/i],
    [input => { input.ballots[0].roundId = other.roundId; }, /round/i],
    [input => { input.ballots[0].handoutId = other.entries[0].handoutId; }, /handout ID/i],
    [input => { input.ballots.push(input.ballots[0]); }, /duplicate/i],
    [input => { input.ballots[0].role = 'expert'; }, /role/i],
    [input => { input.ballots[0].voterName = 'Synthetic contact'; }, /writer ballot/i],
    [input => { input.ballots[0].resemblance = [['A'], ['A', 'C']]; }, /ranking/i],
    [input => { input.ballots[0].resemblance = [['A', 'B']]; }, /ranking/i],
    [input => { input.ballots[0].resemblance = [['A'], [], ['B', 'C']]; }, /ranking/i],
    [input => { input.ballots[0].usefulness = [['candidate', 'baseline', 'unguided']]; }, /ranking/i],
    [input => { input.ballots[0] = ballot(key.entries[0], key.roundId, { role: 'secondary', critical: -1 }); }, /critical/i],
    [input => { input.ballots[0] = ballot(key.entries[0], key.roundId, { role: 'secondary' }); }, /critical/i],
    [input => { input.ballots = key.entries.slice(0, 2).map(entry => ballot(entry, key.roundId, {
      role: 'secondary', critical: Number.MAX_SAFE_INTEGER,
    })); }, /critical/i],
  ];
  for (const [change, message] of cases) {
    const input = structuredClone(valid);
    change(input);
    rejected('tally', input, message);
  }
});
