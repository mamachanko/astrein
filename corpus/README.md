# Maintain the German corpus

The combined database and maintained additions are available under
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The original
lists keep their own terms. The [MIT license](../LICENSE) covers the code.
Read the [source review](SOURCES.md) before changing any inputs.

## Compare the current corpus offline

Run `npm run --silent corpus:compare` from the repository root for a JSON
baseline. It verifies the same sources, additions, generated spellings,
credits and frequency snapshot as the game build. It reads local files
without refreshing them, drawing a puzzle or writing game data. Missing
or inconsistent inputs stop the run.

The baseline counts distinct playable spellings, seven-letter sets with
at least one eligible center, and eligible pairs of letters and center.
A set with two qualifying centers counts once in the second total and
twice in the third.

The report records the settings and SHA-256 digests of `generated.json`
(which includes each source and additions digest), `CREDITS.txt` and
`familiarity.txt`. The two membership digests cover the complete sorted
`corpus` and `pool` arrays, each encoded with `JSON.stringify`. The
integration test checks them against the built game without printing
spellings or boards.

## Refresh offline

Run `npm run corpus:refresh` from the repository root. No download is needed.
The importer checks each decompressed input against the SHA-256 in
[sources.json](sources.json). It processes those files and
[additions.txt](additions.txt) together. It writes two files.

- [generated.json](generated.json) contains the input digests and sorted
  spellings. Each entry in `words` lists every contributing source once.
  A spelling stays as long as any source supplies it.
- [CREDITS.txt](CREDITS.txt) contains the attribution, changes and license
  notices. The build includes these notices alongside the generated
  spellings and eligible pool in `game.json`.
  Open **Quellen der Wortliste** in the game’s help to read the notices.
  The original dictionary inputs stay out of the game build.

The importer normalizes Unicode to NFC, expands Ä/Ö/Ü/ß to AE/OE/UE/SS in
either case and uppercases the result. It keeps A–Z spellings with at least
four letters and at most seven distinct letters. Letters can repeat without
limit. There are no grammar, familiarity or content filters on accepted words.

## Word frequency

The candidate pool for the [daily draw](../docs/daily-draw.md) uses a fixed
[frequency snapshot](familiarity.txt) to decide which puzzles qualify.
Each line names a common spelling. A leading `+` marks a very common
short word. Only spellings still present in the corpus count. New words
are playable in new draws after a complete update, even if they have no
frequency classification.

The snapshot uses German wordfreq 3.1.1 estimates and the German
Morphological Dictionaries. Require a dictionary entry and exclude forms
with any proper-name analysis. Keep forms occurring at least once per
million words. After Astrein spelling conversion, mark four- and five-letter
words occurring at least ten times per million. If spellings coincide,
use the highest qualifying frequency. These estimates help select puzzles.
They never change what a player can submit.

[eligibility.json](eligibility.json) pins the snapshot and sets two minimums
for each center. A very common short solution counts toward both the common
point total and the short word count. The original corpus with this
snapshot and minimums of 160 points and five words yielded 24,714 pairs.
The count can change when tuning either minimum.

Building a pool with the checked-in snapshot works offline.
See [the source notes](SOURCES.md#puzzle-eligibility) for provenance and
regeneration.

## Add a word

1. Check that the suggestion can be published under CC BY-SA 4.0. Add the
   spelling to `additions.txt`, one word per line in UTF-8 with LF endings.
   Do not copy private messages or unreviewed word lists.
2. Run `npm run corpus:refresh`. Review the printed additions (`+`) and
   removals (`-`). A credit change alone prints no spelling changes.
   For example, Grüße and Gruesse both supply GRUESSE.
3. Review `git diff -- corpus` and submit the input and both generated
   files together in a PR. Run the [repository checks](../README.md#check-a-change).
   The integration job uses `npm run corpus:refresh -- --check` to reproduce
   both outputs without writing to them.

## Update an upstream list

Download the proposed revision outside the checkout. Compare its license,
notices and file format with the review. Verify permission to redistribute
the actual bytes and the combined database. If anything is unclear, leave
that input out and review the resulting spelling loss.

For an approved file, run `gzip -n -9 -c /path/to/words > corpus/inputs/enz.gz`
using the matching source ID. Preserve the original bytes, including line
endings. Use `shasum -a 256 /path/to/words` to pin the uncompressed input.
For OpenThesaurus, extract `openthesaurus.txt` and `LICENSE.txt` from the
same ZIP and keep the latter as `inputs/OpenThesaurus-LICENSE.txt`.

Update the revision, checksums and notices in `sources.json` and the review,
and update the independent expectations in the corpus integration test.
Leave `additions.txt` in place. Follow the same refresh and PR steps above.
