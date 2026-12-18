const test = require('node:test');
const assert = require('node:assert/strict');
const { waitForRun } = require('../lib/t3-wait');

const receipt = { projectId: 'book', threadId: 'mcp:123', runId: 'run:42' };
const current = { projectId: 'book', threadId: 'mcp:123', latestRunId: 'run:42', status: 'running',
  pendingRequestCount: 0, activeRunId: null };

function probe(states, { timeout = 60 } = {}) {
  const calls = [];
  let now = 0;
  async function run(input = receipt) {
    return waitForRun(input, {
      timeout, baseDir: '/tmp/test space', now: () => now,
      sleep: ms => { now += ms; },
      inspect: args => {
        calls.push(args);
        return { thread: states.shift(), messages: [{ text: 'private manuscript' }] };
      },
    });
  }
  return { calls, run };
}

test('T3 observes only the original thread and run without fetching messages or redispatching', async () => {
  const check = probe([current, { ...current, status: 'completed' }]);
  const result = await check.run();
  assert.equal(result.code, 0);
  assert.match(result.message, /verify/i);
  assert.doesNotMatch(result.message, /private manuscript/);
  assert.equal(check.calls.length, 2);
  for (const args of check.calls) {
    assert.deepEqual(args, ['thread', 'show', '--messages', '0', '--json', '--base-dir', '/tmp/test space', 'mcp:123']);
  }
});

test('T3 wait can resume after a local timeout and never reports a new run as success', async () => {
  const check = probe([current, { ...current, status: 'completed' }], { timeout: 1 });
  assert.equal((await check.run()).code, 124);
  assert.equal((await check.run()).code, 0);
  for (const changed of [{ projectId: 'other' }, { threadId: 'other' }, { latestRunId: 'other' }, { activeRunId: 'other' }]) {
    const changedRun = probe([{ ...current, status: 'completed', ...changed }]);
    await assert.rejects(changedRun.run(), /identity/);
  }
});

test('T3 leaves unanswered requests and failures with the user and rejects malformed receipts', async () => {
  const check = probe([{ ...current, pendingRequestCount: 1 }, { ...current, status: 'failed' }, undefined]);
  assert.equal((await check.run()).code, 2);
  assert.equal((await check.run()).code, 1);
  await assert.rejects(check.run(), /identity/);
  for (const input of [{}, { ...receipt, threadId: '--help' }, { ...receipt, runId: '' }]) {
    await assert.rejects(check.run(input), /receipt/);
  }
  assert.equal(check.calls.length, 3);
});

test('T3 rejects an ambiguous profile and never counts an incomplete status as success', async () => {
  await assert.rejects(waitForRun(receipt, { baseDir: '' }), /profile/);
  for (const changed of [{ pendingRequestCount: undefined }, { pendingRequestCount: -1 },
    { activeRunId: undefined }, { activeRunId: 'run:42' }]) {
    const check = probe([{ ...current, status: 'completed', ...changed }]);
    assert.equal((await check.run()).code, 1);
  }
});

test('the wait CLI reads a receipt from stdin, reports all four outcomes and never starts a turn', {
  skip: process.platform === 'win32' && 'This integration fixture uses a POSIX executable script on PATH.',
}, t => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const { spawnSync } = require('node:child_process');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 't3-wait-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const shim = path.join(dir, 't3');
  fs.writeFileSync(shim, [
    '#!/usr/bin/env node',
    "const fs = require('node:fs');",
    "fs.appendFileSync('calls', JSON.stringify(process.argv.slice(2)) + '\\n');",
    'console.log(process.env.RESULT);',
  ].join('\n'), { mode: 0o700 });
  const completed = { ...current, status: 'completed' };
  const run = (thread, code, args = [], input = JSON.stringify(receipt)) => {
    const result = spawnSync(process.execPath, [require.resolve('../lib/t3-wait'), ...args], {
      input, cwd: dir, encoding: 'utf8', timeout: 6000,
      env: { HOME: dir, PATH: [dir, path.dirname(process.execPath)].join(path.delimiter),
        RESULT: JSON.stringify({ thread, messages: [{ text: 'private manuscript' }] }) },
    });
    assert.ifError(result.error);
    assert.equal(result.status, code, result.stderr);
    assert.doesNotMatch(result.stdout + result.stderr, /private manuscript/);
  };
  run(completed, 1, [], '{private manuscript');
  run(completed, 1, ['--unknown']);
  run(completed, 1, ['--timeout', '0']);
  assert.equal(fs.existsSync(path.join(dir, 'calls')), false);
  const readCalls = () => fs.readFileSync(path.join(dir, 'calls'), 'utf8').trim().split('\n').map(line => JSON.parse(line));
  run(completed, 0, ['--base-dir', dir]);
  assert.equal(readCalls().length, 1);
  run({ ...completed, latestRunId: 'different' }, 1);
  assert.equal(readCalls().length, 2);
  run({ ...current, pendingRequestCount: 1 }, 2);
  assert.equal(readCalls().length, 3);
  run({ ...current, activeRunId: receipt.runId }, 124, ['--timeout', '1']);
  const calls = readCalls();
  const show = ['thread', 'show', '--messages', '0', '--json'];
  assert.deepEqual(calls[0], [...show, '--base-dir', dir, receipt.threadId]);
  assert.ok(calls.length >= 4);
  for (const args of calls.slice(1)) assert.deepEqual(args, [...show, receipt.threadId]);
});
