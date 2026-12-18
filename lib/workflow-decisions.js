'use strict';

// A host supplies a verified event for a writer-authorized run. This planner
// never calls commands, touches the manuscript or accepts a recommendation.
const writes = new Set(['draft', 'revision', 'review', 'save', 'completion']);
const modes = new Set(['observer', 'learning', 'assisted']);

function decideCheckpoint(config, input) {
  const { workflow, event, unit, availableCommandKeys } = input;
  const options = config?.autopilot || {};
  const director = config?.director || {};
  const skip = reason => ({ action: 'skip', reason });
  const pause = reason => ({ action: 'pause', reason });
  const run = (name, args = '') => {
    if (!Array.isArray(availableCommandKeys) || !availableCommandKeys.includes(name)) {
      return pause('command-unavailable');
    }
    return { action: 'run', command: '/scr:' + name + args, reason: event };
  };

  if (!['autopilot', 'cycle', 'direct'].includes(workflow) || input.authorized !== true) {
    return skip('outside-authorized-run');
  }
  if (input.nested || input.seen) return skip('already-handled');
  if (input.gates !== 'clear') return pause('workflow-gate');

  if (event === 'resume') {
    return workflow === 'autopilot' && options.catch_up_on_resume === true
      ? run('catch-up') : skip('recap-off');
  }

  if (event === 'reviewed' || event === 'completed') {
    const book = event === 'completed';
    if (workflow === 'direct' || (book && workflow !== 'autopilot')
      || ![book ? 'book' : 'unit', 'both'].includes(options.council_at)) return skip('panel-off');
    if (book && input.scope !== 'book') return pause('confirm-whole-book-scope');
    if (!book && (!Number.isSafeInteger(unit) || unit < 1)) return pause('invalid-unit');
    if (input.ordinaryReview !== true || input.snapshot !== 'current') return pause('review-required');
    if (input.status === 'complete') return skip('already-reviewed');
    if (input.status !== 'absent') return pause('confirm-retry-or-revision');
    if (input.sameModel !== true || input.isolated !== true) return pause('independent-readings-unavailable');
    return run('council', book ? ' book' : ' ' + unit);
  }

  if (event === 'before-plan' && workflow !== 'direct' && options.director_before_plan === true) {
    if (input.changed === false) return skip('unchanged');
    return input.changed === true ? run('director') : pause('verify-changes');
  }
  if (!modes.has(director.mode) || input.changed !== true) return skip('monitoring-off-or-unchanged');
  if (!writes.has(event) && event !== 'catch-up' && event !== 'before-plan') return skip('unknown-event');
  if (writes.has(event) && director.mode === 'assisted'
    && Array.isArray(director.refresh_on) && director.refresh_on.includes(event)) {
    if (input.snapshot !== 'current') return pause('verify-snapshot');
    return run('director', ' --refresh');
  }
  return { action: 'inspect', reason: 'local-read-only' };
}

module.exports = { decideCheckpoint };

if (require.main === module) {
  const fs = require('node:fs');
  try {
    const event = JSON.parse(fs.readFileSync(0, 'utf8'));
    const config = JSON.parse(fs.readFileSync('.manuscript/config.json', 'utf8'));
    console.log(JSON.stringify(decideCheckpoint(config, event)));
  } catch {
    console.error('Cannot verify checkpoint. Check the event JSON and project settings.');
    process.exitCode = 1;
  }
}
