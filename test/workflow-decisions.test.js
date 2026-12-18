'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { decideCheckpoint } = require('../lib/workflow-decisions');
const defaults = require('../templates/config.json');

const enabled = {
  ...defaults,
  autopilot: { catch_up_on_resume: true, director_before_plan: true, council_at: 'both' },
  director: { mode: 'assisted', refresh_on: ['draft', 'save'] },
};
const run = {
  workflow: 'autopilot', authorized: true, availableCommandKeys: ['catch-up', 'director', 'council'],
  sameModel: true, isolated: true, unit: 3, changed: true, snapshot: 'current',
  ordinaryReview: true, status: 'absent', gates: 'clear',
};
function decide(event, options = {}, config = enabled) {
  return decideCheckpoint(config, { ...run, event, ...options });
}

test('upgrades, suggestions and full-auto never opt a writer in', () => {
  for (const event of ['resume', 'before-plan', 'reviewed', 'completed', 'save']) {
    for (const config of [{}, defaults, { autopilot: { enabled: true, profile: 'full-auto' } }]) {
      assert.equal(decide(event, {}, config).action, 'skip');
    }
    for (const workflow of ['status', 'next', 'apply-safe', 'progress', 'publish', 'translate', 'do']) {
      assert.equal(decide(event, { workflow }).action, 'skip');
    }
    assert.equal(decide(event, { authorized: false }).action, 'skip');
  }
});

test('all autopilot profiles separate recap, diagnosis, approved refresh and editorial work', () => {
  for (const profile of ['guided', 'supervised', 'full-auto']) {
    const runAs = (event, options) => decide(event, options, {
      ...enabled, autopilot: { ...enabled.autopilot, profile },
    });
    assert.equal(runAs('resume').command, '/scr:catch-up');
    assert.equal(runAs('resume', { seen: true }).action, 'skip');
    assert.equal(runAs('before-plan').command, '/scr:director');
    assert.equal(runAs('draft').command, '/scr:director --refresh');
    assert.equal(runAs('reviewed').command, '/scr:council 3');
    assert.equal(runAs('completed', { scope: 'book' }).command, '/scr:council book');
    for (const gates of ['writer', 'voice', 'continuity', 'publication', undefined]) {
      assert.equal(runAs('reviewed', { gates }).action, 'pause');
    }
    assert.equal(runAs('reviewed', { status: 'complete' }).action, 'skip');
    assert.equal(runAs('reviewed', { status: 'partial' }).action, 'pause');
  }
});

test('scope, evidence and capability failures cannot start or expand a panel', () => {
  for (const missing of [{ unit: -1 }, { unit: '1 --final' }, { availableCommandKeys: [] },
    { ordinaryReview: false }, { snapshot: 'stale' }, { isolated: false }, { sameModel: undefined },
    { status: undefined }, { status: 'changed' }]) {
    assert.equal(decide('reviewed', missing).action, 'pause');
  }
  for (const scope of ['1-3', 'unit', undefined]) {
    assert.equal(decide('completed', { scope }).action, 'pause');
  }
  assert.equal(decide('before-plan', { changed: undefined }).action, 'pause');
  assert.equal(decide('completed', { workflow: 'cycle' }).action, 'skip');
  assert.equal(decide('reviewed', { workflow: 'cycle' }).command, '/scr:council 3');
  assert.equal(decide('reviewed', {}, { autopilot: { council_at: 'book' } }).action, 'skip');
  assert.equal(decide('reviewed', { nested: true }).action, 'skip');
  assert.equal(decide('completed', { seen: true }).action, 'skip');
});

test('only a changed, authorized event may maintain derived indexes and never inside autosave', () => {
  for (const event of ['save', 'draft']) {
    for (const mode of ['off', 'observer', 'learning', 'assisted']) {
      const config = { director: { mode, refresh_on: ['draft'] } };
      const result = decide(event, { workflow: 'direct' }, config);
      assert.equal(result.command === '/scr:director --refresh', mode === 'assisted' && event === 'draft');
      assert.equal(decide(event, { changed: false }, config).action, 'skip');
    }
    assert.equal(decide(event, { nested: true }).action, 'skip');
    assert.equal(decide(event, { snapshot: 'unknown' }).action, 'pause');
  }
  assert.equal(decide('catch-up', { workflow: 'direct' }).action, 'inspect');
  assert.equal(decide('save', { availableCommandKeys: [] }).action, 'pause');
  assert.equal(decide('unknown').action, 'skip');
});

test('every profile offers the three commands with host-neutral routes and packaged prompts', () => {
  const { command_families, command_intents, commands } = require('../data/CONSTRAINTS.json');
  const { AGENT_NAMES, SURFACE_PROFILES, resolveProfileCommandKeys } = require('../lib/installer-runtime-registry');
  const files = require('../package.json').files;
  for (const [name, family, intent] of [['catch-up', 'session', 'navigate'],
    ['director', 'structure', 'world'], ['council', 'review', 'revise']]) {
    assert.deepEqual(commands[name].available, ['all']);
    assert.ok(command_families[family].commands.includes(name));
    assert.ok(command_intents[intent].includes(name));
    for (const key of Object.keys(SURFACE_PROFILES)) assert.ok(resolveProfileCommandKeys(key).has(name));
  }
  for (const agent of ['editorial-critic', 'editorial-advocate', 'editorial-editor', 'story-director']) {
    assert.ok(AGENT_NAMES.includes(agent));
    assert.ok(files.includes('agents/' + agent + '.md'));
  }
});
