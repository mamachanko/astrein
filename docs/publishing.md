# Publishing Astrein

## From a pull request to the site

[The Astrein workflow](../.github/workflows/site.yml) runs on pull requests
and again on the merged commit. The build inserts the full Git SHA in
`<meta name="revision">` and archives only `dist/`. Integration tests and
Playwright unpack that candidate build. PRs have no deployment step
with write access.

Only a passing run on `main` can publish. Runs on `main` queue through
the live check. **Publish and verify edition** archives the verified corpus
and supplies [the active and pending editions](editions.md#when-a-change-reaches-players)
from verified downloads. **Verify the archived game before deployment**
tests the final Pages artifact, including [PNG sharing](#check-sharing-before-deployment).
Only then can **Deploy to Pages** run.
The workflow checks the head of `main` before starting the archive,
immediately before publishing a draft and before deploying to Pages.
If a newer merge has landed at any of those checks, the run skips
deployment. A build or test failure also leaves the previous site in place.

After publication, **Verify public site** opens the HTTPS link in a new
Chromium context, plays a ten-point word on today’s board, checks offline
readiness, the revision and the HTTP redirect, and fetches
`/` and every built HTML path directly. The robots meta tag must be in the
HTML head before JavaScript runs. If you add `robots.txt`, ensure crawlers
can fetch the pages and see `noindex`. Anyone with the URL can visit.

## Maintainer setup

These settings live outside Git. Repository administration, access to the
owner's GitHub Pages settings and DNS access for `maxbrauer.com` are needed.

Before merging edition publication, enable [immutable releases](editions.md#before-the-first-merge).
Only the edition publication job needs contents write access.

1. Enable GitHub Actions. Run the workflow on a PR to register the job
   names. In **Settings → Rules → Rulesets**, target the default branch
   with an active ruleset. Require an up-to-date PR with zero approvals,
   no bypass actors and these GitHub Actions checks — **Lint**, **Type check**,
   **Unit tests**, **Integration tests**, **Playwright** and **Production build**.
   Block force pushes and deletion. Keep job names in sync with the ruleset.
2. In [the owner's Pages settings](https://github.com/settings/pages),
   [verify the domain](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/verifying-your-custom-domain-for-github-pages)
   `astrein.maxbrauer.com`. Add the TXT challenge at
   `_github-pages-challenge-mamachanko.astrein` in the `maxbrauer.com` zone.
   Check its value with the command below, select **Verify** and retain the record.
3. In [repository Pages settings](https://github.com/mamachanko/astrein/settings/pages),
   choose **GitHub Actions** and save **astrein.maxbrauer.com** as the custom
   domain. Restrict deployments to the `github-pages` environment to `main`.
   Only the deployment job needs Pages write and OIDC token permissions.
4. After saving the domain, set the DNS CNAME for `astrein` to
   `mamachanko.github.io.` with no path. Check for conflicting records at
   that host. Wait for the Pages DNS check and certificate to complete,
   enable **Enforce HTTPS** and verify the link without signing in.
   See [GitHub's custom domain guide](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site).

## Diagnose a failure

Open the [Actions run](https://github.com/mamachanko/astrein/actions/workflows/site.yml)
and start with the first failed job. The run reports deployment and live
check failures separately.

- **PR blocked** — bring the branch up to date, check the six job names
  and run the [local commands](../README.md#check-a-change). Build before
  running the integration and browser tests.
- **Archive failed** — follow [edition recovery](editions.md#publication-and-recovery).
  Pages keeps serving the previous deployment.
- **Deployment failed** — check the Pages source, environment branch policy,
  workflow permissions and the `github-pages` artifact. For a transient
  failure or an expired artifact, run **Astrein → Run workflow** on current
  `main` to build, test and publish again.
- **Public check failed** — publication may already have succeeded. Check
  DNS, the certificate, the redirect and the revision below. Compare the SHA
  to the run's commit. Rerun the failed job after DNS or certificate changes
  have propagated. For a broken client, [restore a verified build](restore.md)
  or ship a compatible fix through a PR.

```sh
dig +short TXT _github-pages-challenge-mamachanko.astrein.maxbrauer.com
dig +short CNAME astrein.maxbrauer.com
curl -I http://astrein.maxbrauer.com/
curl -fsS https://astrein.maxbrauer.com/ | grep -E 'revision|robots'
```

Expect the CNAME above, a redirect to HTTPS, a valid certificate, the
deployed commit and `noindex`. To verify that a failed build preserved
the site, compare the live revision before and after the failed run and
check that **Deploy to Pages** was skipped.

## Check sharing before deployment

The [browser check](../tests/browser/sharing.spec.ts) plays a sample round
and captures the file passed to the system share sheet. It scans the PNG
at full and chat sizes and opens the recovered link in a second browser
with an unfinished round. The recipient can reveal the ordered answers
without disturbing their own game. After a simulated corpus change, the
sender goes offline and shares the same result from history. The test
compares the recovered [Spielzettel](spielzettel.md) each time.

Run `npm run build` and `npm run test:e2e -- --project site sharing.spec.ts`
to repeat this check locally. The test uses an invented round and sends
no message.
