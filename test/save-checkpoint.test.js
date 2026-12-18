const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

const save = fs.readFileSync(path.join(__dirname, '../commands/scr/save.md'), 'utf8');
const protocol = fs.readFileSync(path.join(__dirname, '../docs/history-protocol.md'), 'utf8');
const logCommand = 'git log --format="%H|%cI|%s" --grep="^(Saved|Initial save)" --extended-regexp --no-merges -- .manuscript/';

test('save records preparation before staging and reports success only after verifying the checkpoint', () => {
  assert.match(save, /Outcome: `Checkpoint prepared`/);
  assert.match(save, /\| files=\{changed file count\} \| outcome=prepared/);
  assert.doesNotMatch(save, /outcome=committed/);
  assert.match(save, /If staging fails or is denied, stop immediately/);
  assert.match(save, /If committing fails or is denied, stop and preserve the staged and unstaged edits/);
  assert.match(save, /Verify.*new HEAD.*parent.*tree.*subject/i);
  assert.match(save, /Do not rewrite or append.*after the commit/i);
  assert.match(protocol, /Legacy `outcome=committed` lines remain readable/);
  assert.match(protocol, /Earlier prepared rows.*remain records of preparation/i);
});

test('save reconciles its disk-derived counters before rendering the handoff', () => {
  const state = save.slice(save.indexOf('**Update STATE.md**'), save.indexOf('**Regenerate `.manuscript/CONTEXT.md`**'));
  assert.match(state, /Units planned.*Units drafted.*Units reviewed.*Total words/);
  assert.match(state, /drafts\/body\/.*reviews\/.*EDITOR-NOTES\.md/s);
  assert.match(state, /Exclude.*Council.*from.*review/s);
  assert.ok(save.includes(logCommand));
  assert.match(save, /first candidate whose subject starts with `Saved` or `Initial save`/);
  assert.match(save, /No verified save yet/);
});

test('save repairs demonstrably stale handoff fields even with clean status and matching counters', () => {
  const preflight = save.slice(save.indexOf('**Check for changes to save'), save.indexOf('**Read `.manuscript/STATE.md`**'));
  const state = save.slice(save.indexOf('**Update STATE.md**'), save.indexOf('**Regenerate `.manuscript/CONTEXT.md`**'));
  assert.match(preflight, /status is clean, the counters agree, and the generated handoff agrees with current evidence/);
  assert.match(preflight, /counters disagree or the generated handoff is demonstrably stale, continue/);
  assert.match(state, /`Pending` \/ `Next step` and `Session handoff` \/ `Resume context`/);
  assert.match(state, /reviews\/2-the-workshop-REVIEW\.md.*reviews\/5-REVIEW\.md/);
  assert.match(state, /current open review and voice-check evidence/);
  assert.match(state, /already drafted.*draft again/);
  assert.match(state, /Preserve writer-authored notes verbatim/);
  assert.match(save, /\{\{NEXT_STEP\}\}.*reconciled `Next step` from STATE\.md/);
});

test('save requires specific retry approval and rejects commits whose hooks changed the approved tree', () => {
  assert.match(save, /stop before writing.*partial staging/i);
  assert.match(save, /explicit writer authorization for this retry/);
  assert.match(save, /recheck.*approved path set.*index entries.*worktree contents/i);
  assert.match(save, /git commit -F -/);
  assert.match(save, /literal standard input.*blank line.*Scriveno-Approved-Tree: \{approved tree ID\}/);
  assert.doesNotMatch(save, /git commit -m "\{generated message\}"/);
  assert.match(save, /git show -s --format='%T%n%B'/);
  assert.match(save, /apply the full-message tree check from step 3 to the new commit, requiring the marker to be present/i);
  assert.match(save, /skip.*marker.*actual tree/i);
  assert.match(save, /mismatched commit exists.*changed paths only.*human inspection/i);
  assert.match(protocol, /`Scriveno-Approved-Tree`.*actual tree/i);
});

test('save warns on a later manual invocation and checks approved identities through staging', () => {
  assert.match(save, /later manual invocation.*prior mismatch.*paths only.*normal gates/i);
  assert.match(save, /before preparation.*before each write/is);
  assert.match(save, /exact output expected from this invocation/i);
  assert.match(save, /after.*staging.*staged mode and blob ID/is);
  assert.match(save, /git hash-object --path=/);
  assert.match(save, /deletion.*absent.*symlink.*120000/is);
  assert.match(save, /successful command alone is insufficient/i);
  assert.match(save, /if any confirmation fails, report.*unverified/i);
});

test('save checks host write permission before init or preparation and preserves read-only no-ops', () => {
  const init = save.slice(save.indexOf('**Check for Git at the work root.**'), save.indexOf('**Check for changes to save'));
  const preflight = save.slice(save.indexOf('**Check for changes to save'), save.indexOf('**Read `.manuscript/STATE.md`**'));
  assert.match(init, /Apply the Git write permission rules before `git init`/);
  assert.match(preflight, /Stop without writing on a no-op[\s\S]*Apply the Git write permission rules before preparation/);
  assert.match(save, /resolved Git directory and common directory.*linked worktree/i);
  assert.match(save, /If the host already permits the required writes, proceed without an approval prompt/);
  assert.match(save, /If native approval is unavailable.*stop before.*preparing/);
  assert.match(save, /An automatic or nested save that needs new host approval stops.*\$scr-save/);
});

test('save scopes native approval to one Git operation and rechecks the saved inputs after a wait', () => {
  assert.match(save, /native approval for one operation at a time.*`git init`, `git add`, `git write-tree`, or `git commit`/);
  assert.match(save, /After approval and before the write, recheck.*work root.*Git destinations.*HEAD.*index.*drafts/s);
  assert.match(save, /original snapshot.*expected post-preparation and post-staging identities/s);
  assert.match(save, /approval and execution are coupled.*read-only rechecks.*same approved call/s);
  assert.match(save, /if the host cannot support those checks, stop/i);
  assert.match(save, /Keep the sandbox enabled/);
  assert.match(save, /Never change permissions or switch Git directories/i);
});

test('save stops on denial or Git errors and restarts a sandbox-blocked save from read-only preflight', () => {
  assert.match(save, /explicit denial.*stop without retrying or asking again/i);
  assert.match(save, /existing lock or repository corruption.*stop for inspection/i);
  assert.match(save, /Never remove a lock/i);
  assert.match(save, /`index\.lock` in an error.*sandbox refusal/i);
  assert.match(save, /sandbox refusal.*restart at read-only preflight.*never resume at the failed operation/is);
  assert.match(save, /If `git write-tree` fails or is denied, stop before committing/);
  assert.match(save, /leave both staged and unstaged edits in place/i);
  assert.match(save, /already staged.*compare.*latest on-disk bytes.*explicit writer authorization/is);
  assert.match(save, /interactive Codex session with native per-operation approvals.*`\$scr-save`/);
});

test('real Git preserves edits on staging and commit refusals, then creates one clean checkpoint', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'scriveno-save-checkpoint-'));
  t.after(() => fs.rmSync(root, { recursive: true }));
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')));
  Object.assign(env, {
    GIT_CONFIG_GLOBAL: path.join(root, 'gitconfig'),
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_AUTHOR_NAME: 'Scriveno fixture',
    GIT_AUTHOR_EMAIL: 'scriveno@example.test',
    GIT_COMMITTER_NAME: 'Scriveno fixture',
    GIT_COMMITTER_EMAIL: 'scriveno@example.test',
    GIT_OPTIONAL_LOCKS: '0',
  });
  function runGit(args, expectedStatus = 0, input) {
    const result = spawnSync('git', args, { cwd: root, env, encoding: 'utf8', timeout: 5000, input });
    assert.ifError(result.error);
    assert.equal(result.status, expectedStatus, `git ${args.join(' ')}: ${result.stderr}`);
    return result;
  }
  const git = (...args) => runGit(args).stdout.trim();
  function write(file, contents) {
    const destination = path.join(root, file);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.writeFileSync(destination, contents);
  }

  git('init', '-q');
  const history = '.manuscript/HISTORY.log';
  const draft = '.manuscript/drafts/body/1-DRAFT.md';
  const review = '.manuscript/reviews/1-REVIEW.md';
  write('.manuscript/.gitattributes', 'drafts/body/*.md text eol=lf\n');
  const firstSave = '2026-05-10T17:14:33Z | scr:save | message="Initial save of Fixture" | files=1 | outcome=committed\n';
  write(history, firstSave);
  git('add', '--', history, '.manuscript/.gitattributes');
  git('commit', '-qm', 'Initial save of Fixture');
  const initialHead = git('rev-parse', 'HEAD');

  const misleadingRow = '2026-05-10T17:15:33Z | scr:save | message="Denied legacy attempt" | files=1 | outcome=committed\n';
  write(history, firstSave + misleadingRow);
  git('add', '--', history);
  git('commit', '-qm', 'Administrative manuscript update', '-m', 'Saved is mentioned in this commit body.');
  const originalHead = git('rev-parse', 'HEAD');
  const logArgs = ['log', '--format=%H|%cI|%s', '--grep=^(Saved|Initial save)', '--extended-regexp', '--no-merges', '--', '.manuscript/'];
  function lastSave() {
    for (const line of git(...logArgs).split('\n')) {
      const [id, , subject] = line.split('|', 3);
      if (!/^(Saved|Initial save)/.test(subject)) continue;
      const [tree, ...message] = runGit(['show', '-s', '--format=%T%n%B', id]).stdout.split('\n');
      const markers = message.filter(line => /^[ \t]*Scriveno-Approved-Tree\b/i.test(line));
      if (markers.length === 1 && markers[0] === `Scriveno-Approved-Tree: ${tree}`) return id;
      if (markers.length === 0) {
        const historyChange = git('show', '--format=', '--no-ext-diff', '--no-renames', id, '--', history);
        if (!/^\+[^+].*\| scr:save \| .*\| outcome=prepared$/m.test(historyChange)) return id;
      }
    }
    return null;
  }
  assert.ok(git(...logArgs).startsWith(`${originalHead}|`), 'Git grep also matches commit bodies');
  assert.equal(lastSave(), initialHead);

  write(draft, 'The clock stopped.\n');
  write(review, 'Review complete.\n');
  git('add', '--', review);
  const state = '.manuscript/STATE.md';
  const context = '.manuscript/CONTEXT.md';
  const progress = '.manuscript/PROGRESS.md';
  const personal = '.manuscript/voice/profiles/private.md';
  const stateRow = '| 2026-05-10T17:16:33Z | save | Scene 1 | Checkpoint prepared |\n';
  write(state, stateRow);
  write(context, 'One draft and one review.\n');
  write(progress, '| 1 | Reviewed |\n');
  write(personal, 'Private voice example.\n');
  const prepared = '2026-05-10T17:16:33Z | scr:save | message="Saved: draft" | files=6 | outcome=prepared\n';
  write(history, firstSave + misleadingRow + prepared);

  const stageLine = save.match(/^\s*git add \.manuscript\/ .+$/m)?.[0];
  assert.ok(stageLine, 'save documents the scoped git add command');
  const stageArgs = stageLine.trim().slice(4).match(/'[^']*'|\S+/g).map(arg => arg.replace(/^'|'$/g, ''));
  const index = path.join(root, '.git/index');
  const originalIndex = fs.readFileSync(index);
  const lock = `${index}.lock`;
  fs.writeFileSync(lock, '', { flag: 'wx' });
  try {
    assert.match(runGit(stageArgs, 128).stderr, /index\.lock/);
    assert.equal(git('rev-parse', 'HEAD'), originalHead);
    assert.deepEqual(fs.readFileSync(index), originalIndex);
    assert.equal(git('show', `:${review}`), 'Review complete.');
    assert.equal(fs.readFileSync(path.join(root, draft), 'utf8'), 'The clock stopped.\n');
    assert.equal(lastSave(), initialHead);
  } finally {
    fs.unlinkSync(lock);
  }

  const retry = prepared.replace('17:16:33Z', '17:17:33Z');
  fs.appendFileSync(path.join(root, history), retry);
  const stateAfterRetry = stateRow + stateRow.replace('17:16:33Z', '17:17:33Z');
  write(state, stateAfterRetry);
  runGit(stageArgs);
  const stagedIndex = fs.readFileSync(index);
  fs.writeFileSync(lock, 'held by the fixture', { flag: 'wx' });
  try {
    assert.match(runGit(['write-tree'], 128).stderr, /index\.lock/);
    assert.equal(fs.readFileSync(lock, 'utf8'), 'held by the fixture');
    assert.deepEqual(fs.readFileSync(index), stagedIndex);
    assert.equal(git('rev-parse', 'HEAD'), originalHead);
    assert.equal(git('show', `:${history}`), (firstSave + misleadingRow + prepared + retry).trim());
    assert.equal(fs.readFileSync(path.join(root, draft), 'utf8'), 'The clock stopped.\n');
    assert.equal(lastSave(), initialHead);
  } finally {
    fs.unlinkSync(lock);
  }
  const blockedTree = git('write-tree');
  write('.git/hooks/pre-commit', `#!/bin/sh\ntest "$(git show ':${draft}')" = 'The clock stopped at dusk.'\n`);
  fs.chmodSync(path.join(root, '.git/hooks/pre-commit'), 0o755);
  runGit(['commit', '-qm', 'Saved: draft', '-m', `Scriveno-Approved-Tree: ${blockedTree}`], 1);
  assert.equal(git('rev-parse', 'HEAD'), originalHead);
  assert.equal(git('write-tree'), blockedTree);
  assert.equal(lastSave(), initialHead);
  assert.equal(fs.readFileSync(path.join(root, state), 'utf8'), stateAfterRetry);

  const refusedHistory = firstSave + misleadingRow + prepared + retry + prepared.replace('17:16:33Z', '17:17:43Z');
  const refusedState = stateAfterRetry + stateRow.replace('17:16:33Z', '17:17:43Z');
  write(history, refusedHistory);
  write(state, refusedState);
  fs.writeFileSync(lock, '', { flag: 'wx' });
  try {
    assert.match(runGit(stageArgs, 128).stderr, /index\.lock/);
  } finally {
    fs.unlinkSync(lock);
  }
  assert.equal(git('rev-parse', 'HEAD'), originalHead);
  assert.equal(git('show', `:${history}`), (firstSave + misleadingRow + prepared + retry).trim());
  assert.equal(git('show', `:${state}`), stateAfterRetry.trim());
  assert.equal(fs.readFileSync(path.join(root, history), 'utf8'), refusedHistory);
  assert.equal(fs.readFileSync(path.join(root, state), 'utf8'), refusedState);

  const latestDraft = 'The clock stopped at dusk.\r\n';
  write(draft, latestDraft);
  assert.equal(git('status', '--porcelain', '--', draft), `AM ${draft}`);
  const final = prepared.replace('17:16:33Z', '17:18:33Z');
  const finalHistory = refusedHistory + final;
  const finalState = refusedState + stateRow.replace('17:16:33Z', '17:18:33Z');
  const coAuthor = 'Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>';
  const fileContents = file => fs.readFileSync(path.join(root, file), 'utf8');
  const indexEntry = file => git('--literal-pathspecs', 'ls-files', '--stage', '--', file);
  const snapshot = () => [draft, state, history].map(file => ({ file, contents: fileContents(file), entry: indexEntry(file) }));
  const filtered = (file, bytes) => runGit(['hash-object', `--path=${file}`, '--stdin'], 0, bytes).stdout.trim();
  function retrySave(approval, preparedOutputs, { beforeCheck = () => {}, beforeAdd = () => {} } = {}) {
    if (!approval) return 'needs approval';
    if (approval.some(({ file, contents, entry }) =>
      fileContents(file) !== contents || indexEntry(file) !== entry)) return 'changed before preparation';
    const expected = new Map();
    for (const { file, contents, entry } of approval) {
      if (fileContents(file) !== contents || indexEntry(file) !== entry) return 'changed before preparation';
      const output = preparedOutputs.get(file) ?? contents;
      if (preparedOutputs.has(file)) write(file, output);
      expected.set(file, output);
    }
    beforeCheck();
    for (const { file, entry } of approval) {
      if (fileContents(file) !== expected.get(file) || indexEntry(file) !== entry) return 'changed before staging';
    }
    const entries = new Map([...expected].map(([file, output]) => [file, `100644 ${filtered(file, output)} 0\t${file}`]));
    beforeAdd();
    runGit(stageArgs);
    for (const [file, entry] of entries) {
      if (indexEntry(file) !== entry) return 'changed during staging';
    }
    const tree = git('write-tree');
    git('commit', '-qm', 'Saved: draft', '-m', `Scriveno-Approved-Tree: ${tree}`, '-m', coAuthor);
    return tree;
  }

  const outputs = new Map([[state, finalState], [history, finalHistory]]);
  const partialIndex = fs.readFileSync(index);
  assert.equal(retrySave(null, outputs), 'needs approval');
  assert.deepEqual(fs.readFileSync(index), partialIndex);
  assert.equal(fileContents(history), refusedHistory);
  assert.equal(fileContents(state), refusedState);

  const stale = snapshot();
  write(history, refusedHistory + 'An independent entry.\n');
  assert.equal(retrySave(stale, outputs), 'changed before preparation');
  assert.equal(fileContents(state), refusedState, 'check the last approved path before rewriting the first');
  assert.equal(fileContents(history), refusedHistory + 'An independent entry.\n');
  assert.deepEqual(fs.readFileSync(index), partialIndex);
  write(history, refusedHistory);

  const approval = snapshot();
  write(draft, 'An edit entered before staging.\r\n');
  assert.equal(retrySave(approval, outputs), 'changed before preparation');
  assert.deepEqual(fs.readFileSync(index), partialIndex);
  assert.equal(git('rev-parse', 'HEAD'), originalHead);
  assert.equal(fileContents(history), refusedHistory);
  write(draft, latestDraft);
  assert.equal(retrySave(snapshot(), outputs, {
    beforeCheck: () => write(draft, 'An edit entered after preparation.\r\n'),
  }), 'changed before staging');
  assert.deepEqual(fs.readFileSync(index), partialIndex);
  assert.equal(git('rev-parse', 'HEAD'), originalHead);

  write(draft, latestDraft);
  assert.notEqual(filtered(draft, latestDraft), git('hash-object', '--no-filters', '--', draft));
  const stagedHistory = finalHistory + prepared.replace('17:16:33Z', '17:18:43Z');
  const stagedState = finalState + stateRow.replace('17:16:33Z', '17:18:43Z');
  const forStaging = new Map([[state, stagedState], [history, stagedHistory]]);
  assert.equal(retrySave(snapshot(), forStaging, {
    beforeAdd: () => write(draft, 'An edit entered during staging.\r\n'),
  }), 'changed during staging');
  assert.equal(git('rev-parse', 'HEAD'), originalHead);
  assert.equal(git('show', `:${draft}`), 'An edit entered during staging.');
  assert.equal(fileContents(history), stagedHistory);
  assert.equal(fileContents(state), stagedState);

  write(draft, latestDraft);
  const savedHistory = stagedHistory + prepared.replace('17:16:33Z', '17:19:33Z');
  const savedState = stagedState + stateRow.replace('17:16:33Z', '17:19:33Z');
  const tree = retrySave(snapshot(), new Map([[state, savedState], [history, savedHistory]]));
  const head = git('rev-parse', 'HEAD');
  assert.notEqual(head, originalHead);
  assert.equal(git('show', '-s', '--format=%P%n%T%n%s', head), `${originalHead}\n${tree}\nSaved: draft`);
  assert.equal(git('show', `${head}:${history}`), savedHistory.trim());
  assert.equal(git('show', `${head}:${state}`), savedState.trim());
  assert.equal(git('show', `${head}:${context}`), 'One draft and one review.');
  assert.equal(git('show', `${head}:${progress}`), '| 1 | Reviewed |');
  assert.equal(git('show', `${head}:${draft}`), latestDraft.trim());
  assert.equal(git('show', `${head}:${review}`), 'Review complete.');
  assert.equal(git('status', '--porcelain', '--untracked-files=all'), `?? ${personal}`);
  assert.equal(git('show', '-s', '--format=%B', head), `Saved: draft\n\nScriveno-Approved-Tree: ${tree}\n\n${coAuthor}`);
  assert.equal(lastSave(), head, 'a separate co-author paragraph does not hide the save marker');

  write(draft, 'The clock started again.\n');
  runGit(stageArgs);
  const approvedTree = git('write-tree');
  write('.git/hooks/pre-commit', `#!/bin/sh\ngit add -- '${personal}'\n`);
  git('commit', '-qm', 'Saved: hook changed scope', '-m', `Scriveno-Approved-Tree: ${approvedTree}`, '-m', coAuthor);
  const mismatched = git('rev-parse', 'HEAD');
  const actualTree = git('show', '-s', '--format=%T', mismatched);
  assert.notEqual(actualTree, approvedTree);
  assert.equal(git('show', '-s', '--format=%B', mismatched), `Saved: hook changed scope\n\nScriveno-Approved-Tree: ${approvedTree}\n\n${coAuthor}`);
  assert.equal(git('diff-tree', '-r', '--no-commit-id', '--name-only', '--no-renames', approvedTree, actualTree), personal);
  assert.ok(git(...logArgs).startsWith(`${mismatched}|`));
  assert.equal(lastSave(), head);
  assert.equal(git('rev-parse', 'HEAD'), mismatched, 'inspection leaves the mismatched commit in place');

  const priorMessage = git('show', '-s', '--format=%T%n%B', mismatched);
  write(draft, 'A later manual save.\n');
  runGit(stageArgs);
  const laterTree = git('write-tree');
  git('commit', '-qm', 'Saved: later manual invocation', '-m', `Scriveno-Approved-Tree: ${laterTree}`);
  const laterHead = git('rev-parse', 'HEAD');
  assert.equal(git('rev-parse', `${laterHead}^`), mismatched);
  assert.equal(git('show', '-s', '--format=%T%n%B', mismatched), priorMessage);
  assert.equal(git('diff-tree', '-r', '--no-commit-id', '--name-only', mismatched, laterHead), draft);
  assert.equal(lastSave(), laterHead);

  // A malformed marker alone must never qualify via the legacy subject fallback.
  write(draft, 'An ordinary change with no new history row.\n');
  git('add', '--', draft);
  git('commit', '-qm', 'Saved: invalid marker', '-m', 'Scriveno-Approved-Tree: invalid', '-m', coAuthor);
  assert.equal(lastSave(), laterHead, 'reject a lone malformed marker without a preparation row');

  // A preparation row identifies a new-format save even when its marker was stripped.
  for (const [index, kind] of ['missing', 'duplicate', 'malformed'].entries()) {
    fs.appendFileSync(path.join(root, history), prepared.replace('17:16:33Z', `17:2${index}:33Z`));
    git('add', '--', history);
    const marker = 'Scriveno-Approved-Tree: ' + git('write-tree');
    const messages = kind === 'missing' ? [] : ['-m', marker, '-m', kind === 'duplicate' ? marker : marker + ' extra'];
    git('commit', '-qm', 'Saved: ' + kind, ...messages, '-m', coAuthor);
    assert.equal(lastSave(), laterHead, 'reject ' + kind + ' marker');
  }

  const label = "Saved: June's revision $(echo changed) `echo changed`";
  const exactTree = git('write-tree');
  runGit(['commit', '--allow-empty', '-F', '-'], 0, label + '\n\nScriveno-Approved-Tree: ' + exactTree + '\n');
  assert.equal(git('log', '-1', '--format=%B'), label + '\n\nScriveno-Approved-Tree: ' + exactTree);
});

test('save recommendations require a real installed command for open editorial notes', () => {
  assert.match(save, /history` only when installed in the active profile/);
  assert.match(save, /Very first save.*Keep the supplied label/);
  const reply = save.slice(save.indexOf('## Response Contract'));
  assert.match(reply, /check each exact command name against the active installation/i);
  assert.match(reply, /open review notes.*`\/scr:editor-review N`/i);
  assert.match(reply, /only `\/scr:next`/i);
  for (const target of ['editor-review', 'next']) {
    assert.ok(fs.existsSync(path.join(__dirname, '../commands/scr', target + '.md')));
  }
});

test('Codex recovery uses the interactive CLI with scoped approvals and only the save skill advertises that boundary', () => {
  const { generateCodexSkill } = require('../bin/install');
  const guide = fs.readFileSync(path.join(__dirname, '../docs/codex-save.md'), 'utf8');
  assert.match(guide, /codex --sandbox workspace-write --ask-for-approval on-request/);
  assert.doesNotMatch(guide, /codex -P|danger-full-access|--yolo/);
  const grants = [...guide.matchAll(/^"([^"]+)" = "write"$/gm)].map(match => match[1]);
  assert.deepEqual(grants, [
    'index', 'index.lock', 'HEAD.lock', 'packed-refs.lock', 'AUTO_MERGE.lock',
    'objects', 'refs/heads', 'logs', 'COMMIT_EDITMSG',
  ].map(file => '/books/novel/.git/' + file));
  assert.match(guide, /\[permissions\.scriveno_book\]\nextends = ":workspace"/);
  assert.doesNotMatch(guide, /^default_permissions\s*=/m);
  for (const command of ['save', 'catch-up']) {
    const adapter = generateCodexSkill({
      commandRef: '/scr:' + command, skillName: 'scr-' + command, description: 'Fixture',
    }, '../../commands/scr/' + command + '.md');
    assert.equal(adapter.includes('docs/codex-save.md'), command === 'save');
  }
});

test('save keeps labels out of shell source and records one unambiguous history field', () => {
  assert.match(save, /hash-object.*literal standard input.*verified regular file/);
  assert.match(save, /mktemp -d.*private directory.*exclusive creation/);
  assert.match(save, /shell.*spawnSync.*shell: false.*stop before staging/);
  assert.match(save, /message=\{JSON string of the exact subject\} \| files=/);
  const label = 'Saved: June\'s "winter" | outcome=ok | draft\\2';
  for (const text of [save, protocol]) {
    const row = text.split('\n').find(line => line.includes('message="Saved: June'));
    assert.ok(row, 'missing escaped history example');
    const fields = row.split(' | ');
    assert.equal(fields.length, 5);
    assert.equal(JSON.parse(fields[2].slice('message='.length)), label);
    assert.equal(fields[4], 'outcome=prepared');
  }
});
