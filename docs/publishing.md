# Publishing Astrein

## From a pull request to the site

[The Astrein workflow](../.github/workflows/site.yml) runs on pull requests
and again on the merged commit. **Production build** verifies the
[inclusive selection and credits](../corpus/README.md#prepare-the-inclusive-selection)
and builds the [eligible pool](daily-draw.md) with the supported-isogram
requirement. The browser reads all three from
`game.json`. The build records the full Git SHA in `<meta name="revision">`
and lists every emitted asset in the HTML, including lazy imports.
`offline.json` holds SHA-256 digests of the page, assets, worker and game data.

**Production build** uploads only `dist/` as `github-pages`, requesting
30 days of retention for [recovery](restore.md). Integration tests and
Playwright unpack that same artifact. They check the finished bytes,
[PNG sharing](#check-sharing-before-deployment), offline updates and a
local restore. The workflow needs only read access to repository contents.

For [community words](../corpus/README.md#add-a-word) and
[unwanted words](../corpus/README.md#remove-a-word), the build validates
both lists and adds or removes the spellings after the puzzle pool is fixed.
For changes to the underlying sources, [regenerate and review](../corpus/README.md#regenerate-and-review)
the release inputs offline before opening the PR. Compare aggregate totals
and digests without drawing a puzzle. Integration checks verify the reviewed
spellings and ordered pairs separately from both lists.
The untrimmed baseline has its own check. CI needs no private evidence.

Only a passing run on `main` can publish. Runs on `main` queue through
the live check. **Deploy to Pages** checks the head of `main` immediately
before deploying the tested artifact. A newer merge skips publication.
A failed build or test also leaves the previous site in place.

After publication, **Verify public site** opens the HTTPS link in a new
Chromium context, plays a ten-point word on today’s board, checks offline
readiness, the revision, the [version](#which-version-is-running), the exact
offline manifest and the HTTP redirect.
It fetches `/` and every built HTML path directly. The robots meta tag
must be in the HTML head before JavaScript runs. If you add `robots.txt`, ensure crawlers
can fetch the pages and see `noindex`. Anyone with the URL can visit.

## Which version is running

A small last line in the help, in the load error and on the page a Spielzettel
opens names the [version](../GLOSSARY.md#language), for example
**Version 58 · 2af4686**. The number counts the commits on `main`, following
first parents. It goes up with each newer commit that is rolled out and can
skip. Publishing the same commit again keeps its number. The commit is the
start of the full SHA. The build writes the line into the page, so it is there
offline and when the game data fails to load. The
[Spielzettel format](spielzettel.md) has version numbers of its own.

`ASTREIN_ROLLOUT=1` marks a build as a rollout. The workflow sets it for runs
on `main`, and only there. Development servers, local builds and pull requests
say **Testversion · 2af4686** instead. A Testversion can also contain edits
that were never committed.

Counting needs the full Git history, so a rollout build stops in a shallow
clone. A pull request checks only the Testversion. To check the numbered line
before opening one, set `ASTREIN_ROLLOUT=1` for the build and the
[tests](../README.md#check-a-change).

## When players receive a change

A first visit loads the current game. The worker checks for an update
before each new download of game data and again when the player returns or
reconnects. GitHub Pages lets its caches serve files for ten minutes, so
allow that long after a deployment. The worker compares the manifest with
the page’s asset list, then caches changed files and the manifest together
with integrity checks. An interrupted or incomplete replacement leaves the
previous game available offline.

If the update is ready within three seconds of opening the game, the page
refreshes once before it shows the board. A slower download continues for
up to 30 seconds while the player starts. Opening the game again or
reconnecting replaces a download that may have stalled. Once a new version is
ready in an open game, Roswitha says **Neue Version da!** beside a reload icon
and the player decides when to tap it. The offer goes away with the next letter
or after ten seconds. Pressing or selecting the wording holds the offer open.
The ten seconds start again when the player releases the press and clears the
selection. The offer can return when the player comes back or a newer version
is ready.

It stays away while the round is not saved. Even a selected offer disappears
at the start of the last minute of the round’s **puzzle date** and stays away.
A reload could then open the next puzzle and lose an unfinished round. A shared
result shows the same offer above the page to someone who already plays.

Once the update succeeds, a new draw uses the new pool. A started round
keeps its original board and solutions, including after a restore.

## Maintainer setup

These settings live outside Git. Repository administration, access to the
owner's GitHub Pages settings and DNS access for `maxbrauer.com` are needed.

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
- **Build failed** — check changed [corpus inputs](../corpus/README.md),
  the pinned frequency snapshot and eligibility minimums. A missing or
  stale selection stops the build, as does an empty pool. Restore the
  reviewed files together or repeat the review for an intentional change.
  On `main`, a checkout without the full Git history stops it too.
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

Run `npm run build` and `npm run test:e2e -- sharing.spec.ts`
to repeat this check locally. The test uses an invented round and sends
no message.
