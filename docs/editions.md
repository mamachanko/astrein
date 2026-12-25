# Permanent editions

An edition fixes the words, eligible boards and rules used for play.
Reservations start at 0 and end at 65,024.

## Before the first merge

A repository administrator must enable **Settings → Releases → Enable
release immutability** before merging the publishing workflow. GitHub only
applies [the setting](https://docs.github.com/en/code-security/how-tos/secure-your-supply-chain/establish-provenance-and-integrity/prevent-release-changes)
to future releases. The workflow token can write contents but has no
[administration access](https://docs.github.com/en/rest/repos/repos#check-if-immutable-releases-are-enabled-for-a-repository).
The job checks the published release's own `immutable` flag. If the setting
is off, a mutable release can be created and the Pages deployment will stop.

## Archive contents

For decimal number `N`, use the permanent files below. Replace every
`N` with that number without leading zeros.

```text
https://github.com/mamachanko/astrein/releases/download/edition-N/N.json.gz
https://github.com/mamachanko/astrein/releases/download/edition-N/N.json.gz.sha256
```

The SHA-256 file uses the usual two spaces before the filename. The
gzip file expands to UTF-8 `N.json`. Its `edition` is numeric. The
`corpus` array holds distinct spellings in A–Z order. Each `sources[i]`
lists all source IDs for `corpus[i]`. The `notices` string contains the
[credits](../corpus/CREDITS.txt). Each `pool` entry contains `letters`
and `center` in the [documented order](daily-draw.md).

## Publication and recovery

The [Astrein workflow](../.github/workflows/site.yml) queues whole runs on
`main`. Keep that queue around both publication and deployment. It prevents
two publishers looking for identical input between tag reservation and draft
creation. PRs run the release tests with an in-memory GitHub substitute.

1. After all checks pass, the current head of `main` reproduces the reviewed
   corpus and credits offline. It builds the ordered pool and hashes the
   unnumbered JSON, including the rule identifiers and notices. A visual
   change leaves the hash alone. This input hash identifies matching drafts
   and releases. The separate download checksum covers the numbered gzip.
2. The publisher searches all pages of releases with authentication so it
   can resume drafts. For new input, it atomically creates the next
   `edition-N` tag above every reserved or released number. Only decimal
   numbers without leading zeros count. A collision stops the run. A tag
   left without a draft consumes its number. Gaps stay empty.
3. Before publishing, the job reads back both draft assets with
   authentication and verifies their digests and contents. A retry supplies
   missing files and can discard an empty GitHub `starter` upload. It never
   replaces an uploaded file or edits a published release.
4. Immediately before publishing the draft, the job checks `main` again.
   If a newer merge has landed, the draft stays private and Pages skips
   deployment. A current build with identical inputs can resume that draft.
   New inputs get a separate number.
5. Before each deployment, including a retry or client revert, the job checks
   immutability and fetches both permanent files anonymously. It compares
   the full edition to the local build. For each playable edition, the job
   rebuilds the pool from the generated words at its tag and checks the sources,
   notices and rule identifiers from that commit. It uses the current reader
   and never runs code from the tag.

## When a change reaches players

The archive job reads the full first-parent history of `main`. It matches
the generated corpus, credits, eligibility inputs and rule identifiers
from published edition tags against merges that changed those inputs.
Commits that predate `rules/v1.json` use the original v1 identifiers.
Keep this history intact. When adding a rule version, update the input
paths in [activation.ts](../tools/editions/activation.ts) alongside the
reader and preserve the original identifiers. A visual change and a retry
both keep the original activation date while the inputs stay unchanged.
If unpublished inputs are superseded and later restored, the restoration
starts a new wait until the following Berlin date.

The [eligibility thresholds](daily-draw.md#which-puzzles-qualify) and word
frequency snapshot belong to the edition that used them. When verifying
a release, rebuild its pool using those inputs at its tag. Tags from before
the frequency checks use the original 80-point rule. Changing the thresholds
alone can create a new edition even when the corpus stays identical.

The initial edition starts the game. A later change becomes eligible at
Berlin midnight after its merge. For example, two Monday merges leave
Monday’s puzzle alone. A phone that downloads both updates uses the last
one on Tuesday. If the second download fails, the first complete version
still works. A Tuesday publication of Monday’s change is already eligible.

The candidate build uses the current verified inputs as edition 0 locally.
After the checks pass, the archive job verifies the permanent downloads of
both the active edition and any pending replacement. It supplies
`activation.json` and `editions/N.json` to the same tested client and
recomputes the checksums in `offline.json`. The client needs the words,
pool, draw identifier and notices. Full provenance stays in the archive.
The final artifact passes integration and site browser tests before Pages
can publish it.

The browser checks for changes when opening the game, regaining focus
or reconnecting. The worker stores changed files together after verifying
their checksums. An incomplete download leaves the previous working game
available. No worker forces a reload or expires a cache. New rounds use
the eligible edition from the latest complete download. The saved round
keeps its own solutions, and past results keep their original boards and answers.

For a transient failure, rerun **Astrein** on current `main`. For a digest
mismatch or mutable release, stop and inspect the failed run, tag and
assets. Preserve the number and all historical releases. Correct the
input or rules in a PR before publishing a replacement. A client rollback
uses a compatible build and leaves the archive intact.

Run `npm run test:integration` after `npm run build` for the offline
archive build and local publication tests. No GitHub writes are needed.
