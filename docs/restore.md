# Restore a complete game

Use [Restore game](../.github/workflows/restore.yml) when a deployment breaks
play. This replaces the whole site, including the word list and eligible
puzzles. A failed build leaves the previous site in place. For a domain or
certificate failure, start with [publishing diagnostics](publishing.md#diagnose-a-failure).

## Choose and restore a revision

1. Record the current revision, robots tag and manifest digest.

   ```sh
   curl -fsS https://astrein.maxbrauer.com/index.html | grep -E 'revision|robots'
   curl -fsS https://astrein.maxbrauer.com/offline.json | shasum -a 256
   ```

2. In [Astrein runs](https://github.com/mamachanko/astrein/actions/workflows/site.yml),
   choose a working deployment from an earlier commit on the first-parent
   history of `main`. Confirm that all checks, **Production build**,
   **Deploy to Pages** and **Verify public site** passed. A superseded
   run can be green with skipped jobs. Copy the full 40-character commit SHA.
   Both that run and the one serving the current revision must still have
   their `github-pages` artifacts. Normal deployments request 30 days of
   retention. For the current revision, the public check may have failed
   if all checks before deployment and the deployment itself succeeded.
3. In [Actions → Restore game](https://github.com/mamachanko/astrein/actions/workflows/restore.yml),
   choose **Run workflow** on `main` and enter the SHA. **This deploys if
   verification passes.** The log identifies both runs. Recovery shares
   the Pages queue with normal deployments.
4. Wait for **Verify restored public site**. It checks the HTTP redirect,
   HTTPS, anonymous play, offline readiness, crawlable `noindex` HTML,
   revision and exact manifest. Repeat the commands above. Expect the
   selected SHA and that artifact’s manifest. Actions records the commit
   running recovery separately.
5. Read the [version](publishing.md#which-version-is-running) at the end of
   the help. A restored game shows the number it was first rolled out with.
   Recovery leaves this line unchecked, because the earliest builds have none.

## What verification covers

Current `main` supplies the verification tools. Recovery reads both retained
artifacts, verifies their revisions and file hashes, then compares the
deployed HTML and manifest with the live site. It runs the site checks on
the selected game. The browser uses the deployed game to finish one round,
then starts a second, types a draft and shuffles the letters. After switching
to the selected game, it reloads offline, checks the draft and order, opens
the older result and shares the Spielzettel. It must finish the saved
round with the original solutions and play the next day from the restored
game’s own data.

Only then does recovery upload the selected files unchanged. It rechecks
the live HTML and manifest and the head of `main` immediately before
deployment. Players [receive the replacement](publishing.md#when-players-receive-a-change)
like any other deployment, even though its version number is lower. Keep their
site data intact.

## Practice locally

After the [local build](../README.md#check-a-change), run

```sh
node --test tests/integration/restore.test.ts tests/integration/site.test.ts
npm run test:e2e -- restore.spec.ts
```

The integration tests simulate Actions and live responses. They reject
unverified runs, expired artifacts, changed deployments and missing or
corrupt files. Playwright simulates a newer deployment on a private copy
and restores the actual build. It also checks that a failed build leaves
the served revision intact and that recovery clears a missing robots tag.

To rehearse with two unpacked Pages artifacts, put the target in `dist/`
and the deployed site in `.rehearsal/newer/`. From a checkout with the
test dependencies and Chromium installed, run

```sh
export ASTREIN_RESTORE='target-sha'
export ASTREIN_DEPLOYED='deployed-sha'
node --test tests/integration/site.test.ts
npm run test:e2e -- --project site
unset ASTREIN_RESTORE ASTREIN_DEPLOYED
```

Use the full SHAs from each artifact’s HTML. A mismatched deployed SHA
should fail the rehearsal. These commands do not publish anything.

## If a check fails

- **Before deployment** — Pages keeps serving the previous deployment.
  If a download was interrupted or the site changed, start a fresh run
  from current `main`.
- **Deployment or public verification** — the selected game may already
  be live. Record the run link and observed SHA, repeat the checks above
  and follow [publishing diagnostics](publishing.md#diagnose-a-failure).
  Rerun a transient public check after propagation.
- **No compatible artifact** — recovery stops if either artifact expired,
  rehearsal failed, or changes since the selected build touched rules,
  startup, sharing, saves or offline handling. Even reverted changes could
  have written a save. Ship a compatible fix through a PR on current
  `main`. Preserve original solutions and results. The next merge publishes
  normally, so include the lasting repair before unrelated releases.
