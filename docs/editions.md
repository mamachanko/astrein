# Permanent editions

An edition fixes the words, eligible boards and rules that give a shared
fingerprint its meaning. Each number from 0 through 65,024 fits in the
first two base-255 cells. Reservations start at 0.

## Before the first merge

A repository administrator must enable **Settings → Releases → Enable
release immutability** before merging the publishing workflow. GitHub only
applies [the setting](https://docs.github.com/en/code-security/how-tos/secure-your-supply-chain/establish-provenance-and-integrity/prevent-release-changes)
to future releases. The workflow token can write contents but has no
[administration access](https://docs.github.com/en/rest/repos/repos#check-if-immutable-releases-are-enabled-for-a-repository).
The job checks the published release's own `immutable` flag. If the setting
is off, a mutable release can be created and the Pages deployment will stop.

## Reproduce a shared puzzle

Use the original Berlin puzzle date and the decimal edition from the
fingerprint. For example, after edition 0 has shipped, run this from a
checkout with Node.js 24.

```sh
node tools/editions/read.ts 0 2026-03-29
```

This downloads the numbered archive and checksum without credentials.
It verifies the compressed bytes and edition, checks rule support and
prints the letters, center, total available points and every solution in
A–Z order. An unavailable edition fails. The reader never switches to a
different one.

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

The [decoder](../cli/README.md#local-editions) automatically fetches and
verifies a missing edition the first time it reads a result. To prepare
another device for offline use, copy the verified, expanded `N.json` to
that device's local editions directory.

The [first rules](../rules/v1.json) are `draw: fmix32-v1`, `spelling: az-v1`, `scoring: points-v1`,
`solutionOrder: az-v1` and `codec: ordered-v1`. When changing a rule, give
it a new identifier and retain the old implementation and test vectors.
Extend [the reader](../tools/editions/read.ts) to select the matching
rules. Always use the pool in the archive when reading a result.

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
   the full edition and a fixed historical draw, including all ordered
   solutions, to the local build. Only then does the job output the verified
   edition for Pages. The landing page still ships without the game corpus.

For a transient failure, rerun **Astrein** on current `main`. For a digest
mismatch or mutable release, stop and inspect the failed run, tag and
assets. Preserve the number and all historical releases. Correct the
input or rules in a PR before publishing a replacement. A client rollback
uses a compatible build and leaves the archive intact.

Run `npm run test:integration` after `npm run build` for the offline
archive build and local publication tests. No GitHub writes are needed.
