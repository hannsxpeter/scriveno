'use strict';

// A local wait expiring says nothing about the provider's write or its result.
// This helper may only inspect a receipt from "t3 thread start --json".
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { setTimeout: sleep } = require('node:timers/promises');
const exec = promisify(execFile);

async function inspect(args, timeout) {
  const { stdout } = await exec('t3', args, { timeout, maxBuffer: 1024 * 1024 });
  return JSON.parse(stdout);
}

async function waitForRun(receipt, options = {}) {
  const { projectId, threadId, runId } = receipt || {};
  const timeout = options.timeout ?? 1800;
  if (![projectId, threadId, runId].every(id =>
    typeof id === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9:._%-]{0,511}$/.test(id))) {
    throw new Error('Expected an original T3 JSON receipt with projectId, threadId and runId.');
  }
  if (!Number.isSafeInteger(timeout) || timeout < 1 || timeout > 86400) {
    throw new Error('Use a timeout between 1 and 86400 seconds.');
  }
  const args = ['thread', 'show', '--messages', '0', '--json'];
  if (options.baseDir !== undefined) {
    if (typeof options.baseDir !== 'string' || !options.baseDir.trim() || options.baseDir.startsWith('-')) {
      throw new Error('Specify a valid T3 profile directory.');
    }
    args.push('--base-dir', options.baseDir);
  }
  args.push(threadId);

  const clock = options.now || (() => performance.now());
  const end = clock() + timeout * 1000;
  let delay = 2000;
  while (clock() < end) {
    let response;
    try {
      response = await (options.inspect || inspect)(args, Math.max(1, Math.min(15000, Math.ceil(end - clock()))));
    } catch {
      if (clock() >= end) break;
      throw new Error('Cannot inspect T3. Check the service and retry this receipt. Do not resubmit the command.');
    }
    const thread = response?.thread;
    if (thread?.projectId !== projectId || thread.threadId !== threadId || thread.latestRunId !== runId ||
        (thread.activeRunId && thread.activeRunId !== runId)) {
      throw new Error('T3 project, thread or run identity changed. Inspect the original thread before continuing.');
    }
    if (!Number.isSafeInteger(thread.pendingRequestCount) || thread.pendingRequestCount < 0) {
      return { code: 1, message: 'Missing or invalid request count. Inspect the original T3 thread.' };
    }
    if (thread.pendingRequestCount > 0) {
      return { code: 2, message: 'A request is waiting in T3. Review it in the original thread.' };
    }
    if (thread.status === 'completed' && thread.activeRunId === null) {
      return { code: 0, message: 'The original T3 run completed. Verify its reported outcome and files before continuing.' };
    }
    if (!['running', 'queued', 'starting'].includes(thread.status)) {
      return { code: 1, message: 'Completion unconfirmed. Inspect the original T3 thread before continuing.' };
    }
    await (options.sleep || sleep)(Math.max(0, Math.min(delay, end - clock())));
    delay = Math.min(delay * 2, 15000);
  }
  return { code: 124, message: 'Local wait expired. The run may still be active. Reuse the receipt without resubmitting.' };
}

async function main() {
  const { parseArgs } = require('node:util');
  const { values } = parseArgs({ options: { 'base-dir': { type: 'string' }, timeout: { type: 'string' } } });
  const receipt = JSON.parse(require('node:fs').readFileSync(0, 'utf8'));
  const result = await waitForRun(receipt, {
    baseDir: values['base-dir'], timeout: values.timeout === undefined ? undefined : Number(values.timeout),
  });
  console.log(result.message);
  process.exitCode = result.code;
}

if (require.main === module) main().catch(error => {
  console.error(error instanceof SyntaxError || error.code ? 'Invalid T3 options or JSON receipt.' : error.message);
  process.exitCode = 1;
});

module.exports = { waitForRun };
