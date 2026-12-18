'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { collectAgentEntries, generateCodexAgentMetadata } = require('../bin/install');

test('all three readers have read-only prompts and Codex sandbox metadata', () => {
  const readers = collectAgentEntries().filter(({ name }) => name.startsWith('editorial-'));
  assert.equal(readers.length, 3);
  for (const entry of readers) {
    assert.match(generateCodexAgentMetadata(entry), /^sandbox_mode = "read-only"$/m);
    assert.match(entry.content.split('\n---')[0], /^tools: Read$/m);
  }
});
