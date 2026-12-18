# Saving in a Codex workspace

Codex workspace permissions can allow manuscript edits while protecting Git metadata. This also applies when a linked worktree keeps that metadata outside the manuscript root. A save that finds no changes can report the last verified checkpoint with read-only access.

If `$scr-save` reports that Git writes need approval and the current session cannot ask, start an interactive Codex session from the same manuscript root with the workspace profile and on-request approvals.

```sh
codex --sandbox workspace-write --ask-for-approval on-request
```

Run `$scr-save` again with the same optional message. Review each native approval for the local operation and project shown. The save rechecks its scope and inputs after each approval before writing. A denial ends the attempt.

If an earlier save stopped after staging, leave the staged files and the drafts on disk. Run the full `$scr-save` command in the session above. It compares the selected versions with current drafts and bookkeeping. If they differ, it lists the affected paths and asks before including the latest edits. Earlier preparation records stay in the log. Only a verified new checkpoint counts as a save.

If Git reports an actual lock or repository damage, stop for inspection and leave the lock in place. An error mentioning `index.lock` can also indicate a permission problem. See the [Codex permissions guide](https://developers.openai.com/codex/permissions/).

## Optional profile for a trusted local book

A maintainer who controls the session can opt into a [named Codex permission profile](https://developers.openai.com/codex/permissions/) before starting work. The interactive approval path above stays the default advice. Scriveno never edits this configuration. This profile lets **any command in the active session** change the named repository's index, history and branches. Only use it for a trusted checkout with trusted Git hooks.

We tested this layout with Codex CLI 0.171.0 on macOS in an existing ordinary checkout outside temporary directories. Run these read-only checks from the book's root.

```sh
git rev-parse --show-toplevel
git rev-parse --absolute-git-dir
git rev-parse --path-format=absolute --git-common-dir
```

The last two paths must each equal the first path with `/.git` appended. Check that `.git` is a real directory in the book's root. Use per-operation approvals for linked worktrees, submodules, redirected Git storage, managed permissions or any unexpected result.

For a session that supports named profiles, the operator can add this inactive example to the user Codex configuration, replacing every `/books/novel/.git` with the verified absolute directory. Keep the default profile unchanged.

```toml
[permissions.scriveno_book]
extends = ":workspace"

[permissions.scriveno_book.filesystem]
"/books/novel/.git/index" = "write"
"/books/novel/.git/index.lock" = "write"
"/books/novel/.git/HEAD.lock" = "write"
"/books/novel/.git/packed-refs.lock" = "write"
"/books/novel/.git/AUTO_MERGE.lock" = "write"
"/books/novel/.git/objects" = "write"
"/books/novel/.git/refs/heads" = "write"
"/books/novel/.git/logs" = "write"
"/books/novel/.git/COMMIT_EDITMSG" = "write"
```

From that book's root, select it for one session.

```sh
codex -c 'default_permissions="scriveno_book"' --ask-for-approval on-request
```

Check the active permissions before saving. Legacy sandbox settings can override the profile, so keep this invocation separate from the earlier `--sandbox` example. If additional paths are requested, stop and inspect the reason. End the session to return to the normal launch settings.
