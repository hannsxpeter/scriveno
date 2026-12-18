# Release Checklist

The maintainer publishes Scriveno locally with npm two-factor authentication. The release uses a reviewed SSH-signed Git commit, a signed annotated tag containing the tarball SHA-256, and the same verified tarball for npm and GitHub.

Run these steps from the repository root in the same shell. Stop if a command fails or a value differs from the reviewed release. Use the same Git, Node.js, and npm installation for candidate packing and verification. Git needs SSH signature support, and verification uses `ssh-keygen` and `tar`.

## 1. Review The Signed Release Commit

Confirm the GitHub repository and current npm version.

```bash
git remote get-url origin
git status --short --branch
npm view @hxp-tools/scriveno version --@hxp-tools:registry=https://registry.npmjs.org/
```

Set the next version in `package.json` and `package-lock.json` and finish the release changes. Use a maintainer SSH signing key and an absolute path to an allowed signers file outside the checkout. Obtain this file through a trusted maintainer channel. It should contain only approved release signing public keys and their principals. Use the same trust file for commit and tag verification.

Stage and inspect the intended changes, then sign the commit. In the examples, `release_signing_key` and `allowed_signers` are the absolute paths selected above.

```bash
version="$(node -p 'require("./package.json").version')"
git diff --cached
git -c gpg.format=ssh -c user.signingkey="$release_signing_key" commit -S -m "Release scriveno $version"
```

Review the signed commit through the normal repository approval process. Record its full commit ID from the approval evidence in `reviewed_commit`. The release checkout and delivery to `main` must use that exact commit. If an amend, rebase, or merge changes the release commit ID, sign and review the resulting commit and rerun the gates.

```bash
test "$(git rev-parse HEAD)" = "$reviewed_commit"
test -z "$(git status --porcelain=v1 --untracked-files=all)"
git -c "gpg.ssh.allowedSignersFile=$allowed_signers" verify-commit "$reviewed_commit"
```

## 2. Run Local Gates

```bash
npm run release:check
npm audit --omit=dev --json
node bin/install.js routes --json
node bin/install.js agents --json
node bin/install.js smoke --json
node bin/install.js sync --check --json
git diff --check
```

Keep the check results with the release notes and bind them to the recorded commit. `npm run release:check` includes the writing policy scan, package inspection, and `npm run pack:repro`.

## 3. Pack And Test The Candidate

Create the candidate in a new private temporary directory outside the checkout. Keep this tarball for signing, verification, and both uploads.

```bash
tag="v$version"
filename="hxp-tools-scriveno-$version.tgz"
release_candidate_root="$(mktemp -d)" &&
tarball="$release_candidate_root/$filename" &&
npm pack --ignore-scripts --offline --pack-destination "$release_candidate_root" &&
chmod a-w "$tarball"
```

Install this exact tarball into a fresh prefix with lifecycle scripts disabled.

```bash
npm install --prefix "$release_candidate_root/consumer" --ignore-scripts --offline --no-audit --no-fund "$tarball" &&
node "$release_candidate_root/consumer/node_modules/@hxp-tools/scriveno/bin/install.js" --version
```

The repository's `test/provenance-consumer.test.js` exercises provenance audit, cleaning, provider fallback, formats, and exit behavior using installed package contents. Install the full profile for all 11 runtime surfaces in an isolated project and a temporary home. Keep the JSON smoke reports with the release evidence. The function runs in a subshell to keep its directory changes local. Each installer and smoke command receives only the current `PATH` and the temporary `HOME`.

```bash
smoke_release_install() (
  install_script="$1"
  smoke_root="$2"
  runtimes="claude-code,cursor,gemini-cli,codex,opencode,copilot,windsurf,antigravity,manus,perplexity-desktop,generic"
  mkdir "$smoke_root" &&
  mkdir "$smoke_root/project" "$smoke_root/home" &&
  cd "$smoke_root/project" &&
  env -i PATH="$PATH" HOME="$smoke_root/home" node "$install_script" --runtimes "$runtimes" --project --profile full --developer --silent &&
  env -i PATH="$PATH" HOME="$smoke_root/home" node "$install_script" smoke --project --json > "$smoke_root/project.json" &&
  cd "$smoke_root/home" &&
  env -i PATH="$PATH" HOME="$smoke_root/home" node "$install_script" --runtimes "$runtimes" --global --profile full --developer --silent &&
  env -i PATH="$PATH" HOME="$smoke_root/home" node "$install_script" smoke --global --json > "$smoke_root/global.json"
)

smoke_release_install "$release_candidate_root/consumer/node_modules/@hxp-tools/scriveno/bin/install.js" \
  "$release_candidate_root/candidate-smoke"
```

## 4. Sign The Tag And Verify The Package

Use a signed annotated tag named for the package version. Its complete message is the literal `SHA256: ` followed by the lowercase digest of the tarball.

```bash
checksum_record="$(shasum -a 256 "$tarball")" &&
git -c gpg.format=ssh -c user.signingkey="$release_signing_key" \
  tag -s -m "SHA256: ${checksum_record%% *}" "$tag" "$reviewed_commit" &&
node scripts/verify-release.js "$reviewed_commit" "$allowed_signers" "$tarball"
```

The verifier checks that the full checkout is clean and at the reviewed commit, both signatures against the allowed signers file, the tag name and direct target, and the signed checksum. It independently packs the reviewed Git objects in a temporary directory with lifecycle scripts and network access to npm disabled. Ignored local files and local Git archive attributes cannot enter that comparison. Successful output identifies the commit, tag object, filename, and SHA-256.

## 5. Push The Verified Git Objects

After satisfying the repository's delivery gates, check the reviewed commit against the current remote `main` tip using a checkout with full history. If `main` already contains the reviewed commit, push the verified tag only. If the reviewed commit is ahead, push it and the tag atomically as a fast-forward. A divergent branch or a failed fetch stops delivery. If `main` advances during the push, rerun this block to refresh the ancestry check. Keep the verified tag object ID for the GitHub upload.

```bash
verification="$(node scripts/verify-release.js "$reviewed_commit" "$allowed_signers" "$tarball")" &&
tag_object="$(node -p 'JSON.parse(process.argv[1]).tagObject' "$verification")" &&
test "$(git rev-parse --is-shallow-repository)" = false &&
main_ref="$(git ls-remote --exit-code --refs origin refs/heads/main)" &&
main_tip="${main_ref%%[[:space:]]*}" &&
git fetch --no-tags --no-write-fetch-head origin "$main_tip" &&
if git merge-base --is-ancestor "$reviewed_commit" "$main_tip"; then
  git push origin "$tag_object:refs/tags/$tag"
else
  ancestry_status=$?
  test "$ancestry_status" -eq 1 &&
  git merge-base --is-ancestor "$main_tip" "$reviewed_commit" &&
  git push --atomic origin "$reviewed_commit:refs/heads/main" "$tag_object:refs/tags/$tag"
fi
```

## 6. Publish The Verified Tarball To npm

Run the verification and upload together. Complete the maintainer's npm two-factor authentication prompt.

```bash
node scripts/verify-release.js "$reviewed_commit" "$allowed_signers" "$tarball" &&
npm publish "$tarball" --ignore-scripts --access public --@hxp-tools:registry=https://registry.npmjs.org/
```

## 7. Create The GitHub Release

Save the release notes at `$release_candidate_root/release-notes.md`. Summarize the user-facing changes and checks, and include the reviewed commit ID. Attach the same tarball alongside its SHA-256 in a `SHA256SUMS` file. Check the pushed tag object ID before creating the release.

```bash
remote_tag="$(git ls-remote --exit-code --refs origin "refs/tags/$tag")" &&
test "${remote_tag%%[[:space:]]*}" = "$tag_object" &&
verification="$(node scripts/verify-release.js "$reviewed_commit" "$allowed_signers" "$tarball")" &&
test "$(node -p 'JSON.parse(process.argv[1]).tagObject' "$verification")" = "$tag_object" &&
verified_sha256="$(node -p 'JSON.parse(process.argv[1]).sha256' "$verification")" &&
printf '%s  %s\n' "$verified_sha256" "$filename" > "$release_candidate_root/SHA256SUMS" &&
gh release create "$tag" "$tarball" "$release_candidate_root/SHA256SUMS" \
  --repo hannsxpeter/scriveno --verify-tag --title "Scriveno $version" \
  --notes-file "$release_candidate_root/release-notes.md"
```

## 8. Verify The Published Bytes

Download both published copies into the isolated directory and compare them to the verified tarball.

```bash
mkdir "$release_candidate_root/npm" "$release_candidate_root/github" &&
npm pack "@hxp-tools/scriveno@$version" --ignore-scripts --@hxp-tools:registry=https://registry.npmjs.org/ \
  --cache "$release_candidate_root/registry-cache" --pack-destination "$release_candidate_root/npm" &&
gh release download "$tag" --repo hannsxpeter/scriveno --pattern "$filename" --dir "$release_candidate_root/github" &&
cmp "$tarball" "$release_candidate_root/npm/$filename" &&
cmp "$tarball" "$release_candidate_root/github/$filename"
```

Install the verified registry copy into a fresh prefix. Repeat the all-runtime smoke checks and confirm that npm latest points to this release.

```bash
npm install --prefix "$release_candidate_root/published-consumer" --ignore-scripts --offline --no-audit --no-fund "$release_candidate_root/npm/$filename" &&
node "$release_candidate_root/published-consumer/node_modules/@hxp-tools/scriveno/bin/install.js" --version &&
smoke_release_install "$release_candidate_root/published-consumer/node_modules/@hxp-tools/scriveno/bin/install.js" \
  "$release_candidate_root/published-smoke" &&
test "$(npm view @hxp-tools/scriveno version --@hxp-tools:registry=https://registry.npmjs.org/)" = "$version" &&
git status --short --branch
```

Consumers can use `verify-release.js` from a trusted checkout of the release commit with an independently trusted allowed signers file, the fetched release tag, and either downloaded tarball.
