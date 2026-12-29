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

### Measure linguistic coverage

Coverage requires a private snapshot. The build, refresh and baseline above
work without it. Keep the two [reviewed inputs](SOURCES.md#local-linguistic-evidence)
outside the checkout in one directory as `morf_dict.zip` and `de.jsonl.gz`.
Use the exact bytes in [linguistic.json](linguistic.json). The Kaikki URL
changes in place, so retain the original download. From the project root
with Node 24 and `unzip` installed, run the following offline.

```sh
cache="$HOME/.cache/astrein/linguistic-202612"
npm run --silent corpus:evidence -- "$cache" "$cache/readings.gz"
npm run --silent corpus:compare -- --evidence "$cache/readings.gz"
```

The first command verifies the two archives, the morphology member and the
game inputs. It creates a new file without overwriting an existing one and
prints the uncompressed SHA-256. Run it once per revision. The comparison
checks that digest against `evidenceSha256`, then verifies the schema,
source identities and corpus digest in the snapshot header. A mismatch or
missing input stops the run. Reuse the snapshot across worktrees with the
same pins and corpus. For an intentional update, review the new source terms
and hashes, regenerate to a fresh path, and review the new digest and
aggregate coverage before committing updated pins. Keep all data local.

Each rate uses all distinct input spellings as its denominator and rounds
to two decimal places. A zero denominator gives `null`. The partition counts
each spelling once.

- **Analysed** means at least one identified part of speech with more
  evidence than a variant link or an unqualified form-of reference.
  This measures evidence availability. It does not decide playability.
- **Unresolved only** means every match is inconclusive on that definition.
- **Missing** means neither dictionary supplied a reading.

The overlapping counts include raw matches from each dictionary and their
intersection. Multiple readings means different headwords, parts of speech,
cases, numbers, verb forms or degrees of comparison. Register and provenance
alone do not distinguish readings. Several readings can share a headword.
Missing headword includes any unidentified headword and all missing entries.
Unresolved reading counts spellings with any inconclusive match, even beside
an informative reading. Silence from one dictionary adds no reading.

For a deliberate local lookup, supply a single spelling you already know.
The output includes each contributing form and corpus source ID, familiarity,
readings, headword candidates, article titles and uncertainties. Keep the
output private. Lookups never select a puzzle.

```sh
npm run --silent corpus:compare -- --evidence "$cache/readings.gz" --lookup "$spelling"
```

### Compare vocabulary under both trims

The same comparison with `--evidence` reports `vocabulary`. Both trims start
from the verified spellings. Neither generates forms or changes the game.
The only difference is the treatment of bare verbal participles. The
inclusive trim keeps those readings provisional. The stricter trim excludes
them. A lookup shows both decisions, the reasons on each side and the
headwords behind them in `interpretations`.

Each partition uses the untrimmed spelling count as its denominator. One
accepted reading wins across all original forms and dictionaries. Without
one, any remaining uncertainty keeps the spelling provisional. Only
spellings with exclusively excluded readings are lost.

- Keep nominative nouns, including plurals and established substantivised
  forms, infinitives, base adjectives, comparatives, the superlative with
  *am* and independent adverbs. Names, abbreviations, spelling variants and
  other lexical entries can qualify regardless of register or frequency.
- Exclude oblique cases, finite verbs, declined adjectives and participles,
  and explicitly identified Roman numerals. Letter patterns and endings
  alone establish nothing. A declined participle labelled only as an
  adjective contributes to the declined adjective count.
- For the pinned morphology, a lone superlative degree marks the *am*
  form. Predicative and adverbial superlative stems alone do not. Dictionary
  tables can supply the tagged *am* construction directly.
- The morphology routinely supplies positive adjective readings and
  neuter singular nouns for bare participles. The comparison discounts
  these same-surface copies. It also discounts generated noun readings
  mirroring an adjective's grammatical features in a weak or strong
  declension, unless independently corroborated. A weak label by itself
  never disqualifies a noun. These are evidence judgments and can miss
  genuine homographs. Independent dictionary entries still count.
- A bare variant link in a table supplies no independent grammatical
  reading. A tense-only form reference can repeat a tagged participle of
  the same verb. The lookup preserves the raw evidence even when such a
  reference contributes no separate interpretation.

`savedByAlternative` counts accepted spellings with at least one excluded
reading, including nouns whose nominative coincides with another case.
`excludedByReason` and `provisionalByReason` count only spellings in the
corresponding partition, once per reason present. Reasons overlap.
`deliberatelyProvisional` counts only spellings kept provisionally solely
because of the participle policy. Missing evidence and unresolved readings
remain gaps in both trims. Each loss percentage uses the untrimmed size of
its own group of common words, very common short words or isograms.

### Compare puzzle supply

With evidence, `puzzles.pools` counts eligible letter sets and pairs for
the baseline and each trim. Each uses the game's eligibility calculation
with the same frequency snapshot and settings. Only distinct solutions
containing the center contribute to the 80-point target, 160 common points
and five very common short words.

The three `Trial` pools add one requirement. At least one isogram needs
an accepted ordinary noun reading (singular or plural), infinitive or base
adjective. It can be rare. Every playable isogram still earns ten points.
The trial changes eligibility only in this comparison.

Each row of `puzzles.comparisons` compares a source pool (`from`) with a
destination (`to`). The pairs eligible in both count as `retained`. Add
`lost` to recover the source size or `gained` to recover the destination
size. For each lost pair, `overlappingFailures` counts every destination
check it fails. A pair can lose its only isogram and fall below both
familiarity minimums at once. Count it once in `lost`. Missing positive
support matters only when the destination applies the trial.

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
