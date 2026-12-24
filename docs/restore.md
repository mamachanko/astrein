# Restore a game client

Use [Restore client](../.github/workflows/restore.yml) when a deployed client
breaks play. A failed build leaves the previous site in place. If only a
domain, certificate or archive check failed, start with
[publishing diagnostics](publishing.md#diagnose-a-failure).

## Choose and restore a revision

1. Record the current revision, robots tag and activation plan. These checks
   require no sign-in.

   ```sh
   curl -fsS https://astrein.maxbrauer.com/ | grep -E 'revision|robots'
   curl -fsS https://astrein.maxbrauer.com/activation.json
   ```

2. In [Astrein runs](https://github.com/mamachanko/astrein/actions/workflows/site.yml),
   choose a working deployment from an earlier commit on `main`. Confirm that
   **Production build**, **Deploy to Pages** and **Verify public site** all
   passed. A superseded run can be green with skipped jobs. Copy the full
   40-character commit SHA. Both that run and the one serving the current
   revision must still have their `github-pages` artifacts. New deployments
   request 30 days of retention. For the current revision, a failed public
   check is fine if predeployment verification and deployment succeeded.
3. In [Actions → Restore client](https://github.com/mamachanko/astrein/actions/workflows/restore.yml),
   select **Run workflow**, choose `main`, paste the SHA and run it. This
   deploys if verification passes. The log links to the selected run.
   Recovery shares the publication queue with normal deployments.
4. Wait for **Verify restored public site**. It checks the HTTP redirect,
   HTTPS, anonymous play, offline readiness, crawlable `noindex` HTML,
   client revision and exact manifest. Repeat the commands above. Expect
   the **selected SHA** in the HTML, `noindex` and the original activation
   plan. Actions records the commit running recovery separately.

## What changes

The workflow checks out current `main` for the verification tools. It takes
the selected static client and the deployed client from their respective
Pages artifacts. It checks the deployed client's HTML and asset hashes
against the live manifest. The decoder version comes from the deployed
commit’s package metadata. Recovery checks its immutable GitHub Release,
checksum, npx and offline installation. It never builds an old checkout.

The active and pending editions and the pending date stay unchanged, even if
midnight has passed. Recovery verifies both permanent downloads for each
edition against the tagged inputs and the deployed manifest before rebuilding
`offline.json`. The restored data must match that verified deployment. A
later unpublished word list or decoder version on `main` does not replace
it. Normal builds still check the latest corpus and credits. Recovery has
no permission to edit releases, tags or commits. The [archive](editions.md)
stays available throughout. A newer merge or a changed deployment stops the
restore.

The browser rehearsal uses invented words and dates. The deployed client
writes a completed result, then starts another round. The selected client
must reopen the original fingerprint offline, let the CLI decode it to the
same ordered answers and finish the draft with the same shuffled letter
order on its original edition. No browser is forced to reload. Players
receive the client on a successful update and reopen. Keep their site
data intact.

To practice without publishing, run the [local checks](../README.md#check-a-change).
The integration tests reject unverified artifacts and changed data.
Playwright runs a production build on stale synthetic inputs, checks the
served revision stayed put, retries with corrected data and verifies that
a missing `noindex` triggers the same error as the public check. It repeats
the check after restoring the page. A separate save rehearsal uses two
copies of the local build with different revisions and a small board offset.
To repeat both browser rehearsals after building, run
`npm run test:e2e -- restore.spec.ts`.

## If a check fails

- **Before deployment** — inspect the failed step. Pages keeps serving the
  previous deployment. For an interrupted download, start a fresh run on
  current `main`. Never alter a tag or checksum to pass a check.
- **Deployment or public verification** — the new client may already be live.
  Record the run link and observed SHA, compare the activation and robots
  checks above, and follow [publishing diagnostics](publishing.md#diagnose-a-failure).
  Rerun a transient public check after propagation.
- **No compatible artifact** — recovery stops if either artifact expired,
  the deployed client cannot create the test saves, or changes since the
  selected build touched rules, source credits, startup and sharing, saves
  or offline handling. Even reverted changes could have written a save. Ship a fix on
  current `main` through a PR. Keep readers for every deployed save and rule
  format, preserve the original solutions and fingerprints and add a failing
  example before the fix. Run all six checks. The next merge publishes
  normally, so include the lasting repair before unrelated releases.
- **Broken CLI** — fix it in a PR, bump the patch version and follow
  [Release the decoder](publishing.md#release-the-decoder). Verify the new
  immutable GitHub Release with `npm run verify:decoder`. Leave previous
  tarballs and editions available.
