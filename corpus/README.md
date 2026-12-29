# Maintain the German corpus

The combined database and maintained additions are available under
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The original
lists keep their own terms. The [MIT license](../LICENSE) covers the code.
Read the [source review](SOURCES.md) before changing any inputs.

## Prepare the inclusive selection

The release candidate uses the inclusive trim with the supported-isogram
requirement. Production still uses the untrimmed baseline until adoption.
[Redistribution review](SOURCES.md#release-selection) covers the exact
material to commit. Ordinary builds and integration checks need only the
checkout and installed dependencies.

Two files travel together.

- [selection.json](selection.json) records the reviewed comparison's
  `inclusiveSelection`. It pins the generated source union (including
  additions), base and selection notices, frequency snapshot, minimums,
  evidence manifest and policy. The manifest digest covers the parsed
  [linguistic.json](linguistic.json) serialized with `JSON.stringify`. The
  policy digest covers the JSON array of the LF-normalized source texts of
  `linguistic.ts` and `policy.ts`, in that order. Even a formatting change
  to those files requires review.
- `selection.bin` contains two consecutive bit masks. The first selects
  playable spellings in the verified union's A–Z order. The second selects
  supported sets in order of first appearance among surviving isograms,
  grouping anagrams by sorted letters. Each mask starts at the low bit of
  a fresh byte. Unused high bits must be zero. No dictionary row, spelling,
  individual isogram label or board is stored in this file.

The [release resolver](../tools/corpus/selection.ts) checks both masks
against the comparison's SHA-256 digests of the complete sorted spelling
and supported-set arrays and the ordered eligible pairs. Each digest uses
`JSON.stringify`. The comparison filters its inclusive pool for supported
sets after qualification. The builder applies the support requirement
during qualification. A mismatch stops resolution without printing examples.
The initial candidate has 206,311 spellings, 3,395 supported sets before
qualification and 9,121 eligible pairs across 1,848 sets.

### Regenerate and review

1. Review licenses and update the [source union](#refresh-offline) and
   [frequency snapshot](#word-frequency) as needed. A changed union or
   dictionary requires a [fresh private snapshot](#measure-linguistic-coverage).
   Keep the old snapshot to reproduce the previous comparison.
2. Run the following from the repository root with Node 24. Keep all
   evidence local. The comparison prints aggregates and digests only.
   The selection command replaces only `corpus/selection.bin`.

```sh
set -e
cache="$HOME/.cache/astrein/linguistic-202612"
out=$(mktemp -d)
for run in first second; do
  node --permission '--allow-fs-read=*' tools/corpus/compare.ts \
    --evidence "$cache/readings-v2.gz" > "$out/$run.json"
  npm run --silent corpus:select -- "$cache/readings-v2.gz"
  cp corpus/selection.bin "$out/$run.bin"
done
cmp "$out/first.json" "$out/second.json"
cmp "$out/first.bin" "$out/second.bin"
node -p 'JSON.stringify(require(process.argv[1]).inclusiveSelection, null, 2)' \
  "$out/first.json" > "$out/selection.json"
diff -u corpus/selection.json "$out/selection.json"
```

3. A difference stops the script for review. Check provenance, policy,
   coverage, losses, pool transitions and credits before accepting a change.
   Keep the baseline and both trims available. For an approved revision,
   copy the reviewed `$out/selection.json` into `corpus/` and update the
   independent [game-data expectations](../tests/integration/selection.test.ts)
   from the comparison. Never take expected digests from the candidate game.
   Commit both selection files with the reviewed input changes.
4. Run the [repository checks](../README.md#check-a-change). To verify the
   candidate alone with no access to the private cache or network, run

```sh
node --permission --allow-fs-read=tools --allow-fs-read=rules \
  --allow-fs-read=corpus --input-type=module <<'JS'
import { gameData } from "./tools/site.ts";
import { resolveRelease } from "./tools/corpus/selection.ts";
const { corpus, pool } = gameData(resolveRelease());
console.log(corpus.length, pool.length, new Set(pool.map(p => p.letters)).size);
JS
```

## Compare the current corpus offline

Start with the [spoiler-free findings](../docs/corpus-impact.md) or
[repeat the full comparison](#reproduce-the-impact-report).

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
npm run --silent corpus:evidence -- "$cache" "$cache/readings-v2.gz"
npm run --silent corpus:compare -- --evidence "$cache/readings-v2.gz"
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

- **Analysed** means at least one identified part of speech backed by a
  lexical entry, generated analysis, paradigm or grammatically qualified
  link. A nominative plural counts even on a variant. A bare variant or
  form-of link with only a register label is inconclusive. This measures
  evidence availability. It does not decide playability.
- **Unresolved only** means every match is inconclusive on that definition.
- **Missing** means neither dictionary supplied a reading.

The overlapping counts include raw matches from each dictionary and their
intersection. Multiple readings means different headwords, parts of speech,
cases, numbers, verb forms (including subjunctive I and II) or degrees of
comparison. Register and provenance alone do not distinguish readings.
Several readings can share a headword.
Missing headword includes any unidentified headword and all missing entries.
Unresolved reading counts spellings with any inconclusive match, even beside
an informative reading. Silence from one dictionary adds no reading.

In a noun or name table, a different form marked masculine or feminine
without inflection tags can link to a gender counterpart. The lookup
keeps the article and source pages. If a lexical entry or generated
analysis identifies that exact headword and part of speech, the link adds
no competing family or extra reading. Otherwise the headword stays open.
This is a heuristic. Incomplete tags can hide genuine inflections.
Forms with explicit case or number keep the table's headword.

For a deliberate local lookup, supply a single spelling you already know.
The output includes each contributing form and corpus source ID, familiarity,
readings, headword candidates, article titles and uncertainties. Keep the
output private. Lookups never select a puzzle.

```sh
npm run --silent corpus:compare -- --evidence "$cache/readings-v2.gz" --lookup "$spelling"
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
  and explicitly identified Roman numerals. A case governed by a preposition
  describes its complement. Letter patterns and endings alone establish
  nothing. A declined participle labelled only as an adjective contributes
  to the declined adjective count.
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
  reading. An independent spelling variant can qualify on its own, but
  explicit grammar still applies to variants in entries and tables.
  A tense-only form reference can repeat a tagged participle of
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
adjective. It can be rare. A noun tagged `name` or `proper-noun` counts
as a name and cannot supply that support on its own. Every playable
isogram still earns ten points. The trial changes eligibility only in
this comparison.

Each row of `puzzles.comparisons` compares a source pool (`from`) with a
destination (`to`). The pairs eligible in both count as `retained`. Add
`lost` to recover the source size or `gained` to recover the destination
size. For each lost pair, `overlappingFailures` counts every destination
check it fails. A pair can lose its only isogram and fall below both
familiarity minimums at once. Count it once in `lost`. Missing positive
support matters only when the destination applies the trial.

### Reproduce the impact report

The [published measurements](../docs/corpus-impact.md) used the comparison
at `dc5b00af8d95d296f1167142cdcefdb653cd24a7`, Node 24.24.0 and npm 11.21.3.
Use that revision's [source pins](sources.json), maintained additions,
[frequency settings](eligibility.json) and [evidence pins](linguistic.json).
The evidence combines German Morphological Dictionaries `1780890` with
Kaikki's December 2026 German Wiktionary export (Wiktextract `859b685`).
The report records full digests in `inputs` and `linguistic`, the scoring
and eligibility minimums in `settings`, both participle choices in
`vocabulary` and the isogram definition in `puzzles.trial`.

Install dependencies once with `npm ci`. Use the verified private snapshot
or [generate it from the pinned archives](#measure-linguistic-coverage).
Keep the archives, readings and any individual lookups outside the checkout.
Historical Wortagon material stays private and is never needed.
From the repository root, run offline in a shell with `shasum` and `cmp`.

```sh
set -e
cache="$HOME/.cache/astrein/linguistic-202612"
out=$(mktemp -d)
npm run build
shasum -a 256 dist/game.json corpus/*.json corpus/*.txt corpus/inputs/* \
  "$cache/readings-v2.gz" > "$out/before.sha"
for run in first second; do
  node --permission '--allow-fs-read=*' tools/corpus/compare.ts \
    --evidence "$cache/readings-v2.gz" > "$out/$run.json"
done
cmp "$out/first.json" "$out/second.json"
shasum -a 256 -c "$out/before.sha"
shasum -a 256 "$out/first.json"
node - "$out/first.json" <<'JS'
const {hash} = require("node:crypto");
const {membership} = require(process.argv[2]);
const {corpus, pool} = require("./dist/game.json");
const digest = value => hash("sha256", JSON.stringify(value));
if (digest(corpus) !== membership.spellingsSha256 ||
    digest(pool) !== membership.eligiblePairsSha256)
  throw Error("Baseline membership differs from the build.");
console.log("Both memberships match.");
JS
```

At that revision both runs matched byte for byte, with report SHA-256
`b186e52d760976d19bc534b4c4693ffba5c44ea7fce17885035bc40033b03441`.
The current evidence report adds `inclusiveSelection`. Removing that field
and writing the JSON with two-space indentation and a final LF reproduces
the original digest on the same inputs.
Both baseline arrays matched the build, and the inputs and game data were
unchanged. This checksum identifies one run configuration. After an update,
compare the input digests and settings before interpreting new counts.
The [integration checks](../README.md#check-a-change) exercise normal output,
failure diagnostics and ties with invented evidence. They need `zip` and
`unzip` but no private data.

### Read the detailed results

`finishes.pools` and `families.pools` cover entire pools. Each
`comparisons` entry measures both sides on the same retained pairs.
Percentages use the enclosing denominator and round to two decimals.
Empty comparisons have zero counts and unavailable (`null`) rates and means.
All nine intersections here were nonempty.

- `finishes` gives totals, means and changes in both directions. Dependence
  counts the first loss after removing one category of answers. Failing to
  reach 80 comes first, then needing more words, scoring less or using fewer
  isograms. An equal replacement always suffices.
- `families` keeps every possible original headword for a surviving spelling,
  even from a competing reading. A missing headword remains open.
  `optimalCandidates` restricts ambiguity and gap counts to answers that
  could appear in some optimum, including exact ties at the cutoff.
- `singleHeadword` requires one identifiable headword whose unambiguous forms
  suffice. It is impossible if even assigning all compatible and unknown
  forms to one headword falls short. `variedOptimum` is demonstrated if
  every assignment allows some tied optimum with at most two answers per
  headword. It is impossible if none do, even allowing each gap a separate
  headword. All other outcomes are uncertain. Neither test affects selection.
- Read `families.comparisons[].transitions` by question, then outcome before,
  then outcome after. Each cell counts shared puzzles. The row and column
  totals recover the corresponding before and after counts.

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
