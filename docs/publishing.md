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
from verified downloads. **Publish and verify decoder** checks the public
GitHub Release. **Verify the archived game before deployment** requires
both publications and tests the final Pages artifact, including the
[exact copied message](#check-sharing-before-deployment). Only then can
**Deploy to Pages** run.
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
Only the edition and decoder publication jobs need contents write access.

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

## Release the decoder

Keep [immutable releases](editions.md#before-the-first-merge) enabled.
GitHub Actions uses its built-in repository token. Readers install from
a public GitHub Release, so no npm registry setup or credentials are needed.

1. For a code or package change, bump the stable semantic version in
   [cli/package.json](../cli/package.json) and update the URL in the
   [guide](../cli/README.md). For example, ship a correction to 1.0.0 as
   1.0.1. Preserve all earlier releases. A compatible corpus change leaves
   the package untouched.
2. Run `npm run pack:decoder` and inspect the archive under `dist-decoder/`
   with `tar -tvf dist-decoder/astrein-1.0.0.tgz` using the proposed version.
   Review the generated JavaScript and guide. Only the executable, manifest,
   guide and MIT notice belong there. Keep edition data, credentials and
   personal material out. The root package stays private.
3. Run the [six checks](../README.md#check-a-change). Integration tests
   compare two clean builds and run npx and an installed command against
   a local fixture outside the checkout. After checks and edition publication
   on `main`, **Publish and verify decoder** takes the tested tarball from
   the integration job and verifies both draft assets before publishing
   `decoder-v1.0.0/astrein-1.0.0.tgz` and its `.sha256` file for that version.
   The job rechecks the head of `main` and confirms release immutability.
4. The job compares the anonymous download to the tested bytes. It runs
   `npm run verify:decoder` to check the published package from a fresh home
   with the [invented edition 0 share](../cli/README.md#try-it-with-npx).
   The command verifies the checksum, runs npx, installs the package, clears
   npm's cache and repeats the decode with network fetches disabled.
   A mismatch in the date, puzzle, totals or any ordered answer fails the job.

Run `npm run verify:decoder` from the checkout to repeat the public check
without publishing anything.

For an interrupted publication, rerun **Astrein** on current `main`.
Identical bytes resume the matching draft or verify the existing release.
A changed tarball under an existing version fails. Investigate unexpected
differences or a bad checksum before bumping the version in a corrective PR.
Never replace historical assets or move their tags.

## Check sharing before deployment

On each release the [browser check](../tests/browser/sharing.spec.ts)
plays an invented round from archived edition 0. It compares the copied
message with the fixed example in the guide and adds a spelling that
shifts the solution order in a simulated replacement. It disconnects
the browser and opens the original result from history. Copy and
simulated system sharing must reproduce the message without a network
request. No message is sent. After deployment, the live check opens
that same HTTPS link in a clean browser and plays today's puzzle.

The published CLI reads the exact copy through npx and the later copy
through an offline installation. Both must match the independently
checked date, edition, puzzle, ordered words, points, flags and totals.
The check also plays a past date with each active and pending edition
in the final artifact and submits those copies to the published decoder.

To repeat this check online, unpack the final `github-pages` artifact for
the commit under test into `dist/` and run the following command.

```sh
ASTREIN_VERIFY_SHARING=1 npm run test:e2e -- --project site
```

Local builds use number 0 for the checkout's corpus. Their messages may
require different data from the published archive. The ordinary PR checks
use local fixtures and do not require a published candidate.

Before changing the format, add a fixed example with independent expected
answers to [the verification](../tools/decoder/verify.ts) and play that
example in the browser check. Keep earlier examples. If the package,
archive or a decode fails verification, Pages keeps the previous client.
Fix the incompatibility through a PR and rerun the workflow.
