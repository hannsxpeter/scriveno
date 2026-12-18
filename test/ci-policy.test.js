const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('the release check uses pinned actions, a read-only token and no persisted credentials', () => {
  const workflow = fs.readFileSync(path.join(__dirname, '../.github/workflows/ci.yml'), 'utf8');
  assert.deepEqual(workflow.match(/^ *permissions:.*$/gm), ['permissions:']);
  assert.match(workflow, /^permissions:\n  contents: read\n(?=\n|\S)/m);
  const actions = workflow.split(/^ *-? *uses: */m).slice(1);
  assert.equal(actions.length, 2);
  assert.match(actions[0], /^actions\/checkout@[a-f0-9]{40}(?: +#.*)?\n +with:\n +persist-credentials: false\n/);
  assert.match(actions[1], /^actions\/setup-node@[a-f0-9]{40}(?: +#.*)?\n/);
});
