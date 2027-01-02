# Maintain the German corpus

The combined database and maintained additions are available under
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The original
lists keep their own terms. The [MIT license](../LICENSE) covers the code.
Read the [source review](SOURCES.md) before changing any inputs.

## Prepare the inclusive selection

Production and development use the inclusive trim with the supported-isogram
requirement. The untrimmed source union remains the comparison baseline.
Fresh draws use the installed selection. Started rounds retain their original
solutions, and saved results keep the details recorded at the time.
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
  `linguistic.ts`, `policy.ts`, `family-sources.ts`, `adjectives.ts`,
  `nouns.ts` and `grammar.ts`, in that order. Even a formatting change to
  those files requires review.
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
The [adjective review](#adjective-families) reduced the initial 206,311
spellings to 205,870. The [noun review](#noun-families) reduced that to
205,784 before community additions and exclusions. The 3,395
supported sets before qualification and the 9,121 eligible pairs across
1,848 sets stayed the same.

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
   independent [download expectations](../tests/integration/site.test.ts)
   from `inclusiveSelection`, the inclusive vocabulary count and
   `puzzles.pools.inclusiveTrial`. Update the separate
   [comparison expectations](../tests/integration/comparison.test.ts)
   from `membership` and `baseline` if the reference changes. Never take
   expected digests from the candidate game. Commit both selection files
   with the reviewed input changes.
4. Run the [repository checks](../README.md#check-a-change). To verify the
   production game data alone with no access to the private cache or
   network, run

```sh
node --permission --allow-fs-read=tools --allow-fs-read=rules \
  --allow-fs-read=corpus --input-type=module <<'JS'
import { verifiedGame } from "./tools/site.ts";
const { corpus, pool } = JSON.parse(verifiedGame());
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

The baseline counts distinct source spellings, seven-letter sets with
at least one eligible center, and eligible pairs of letters and center.
A set with two qualifying centers counts once in the second total and
twice in the third.

The report records the settings and SHA-256 digests of `generated.json`
(which includes each source and additions digest), `CREDITS.txt` and
`familiarity.txt`. The two `membership` digests cover all sorted baseline
spellings and ordered pairs before either policy applies, each encoded with
`JSON.stringify`. Integration tests check these against the pre-adoption
reference. The download has separate digests from `inclusiveSelection`.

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
one, any remaining uncertainty keeps the spelling provisional. When there
are no readings, both trims check [adjective families](#adjective-families)
before keeping a spelling as provisional.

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
- A [noun family](#noun-families) can identify a generated plural that
  repeats the dative plural of another noun.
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

### Adjective families

A player who finds a base adjective can sometimes score repeatedly by
adding endings. Removing all five endings can also cost players ordinary
words with the same spelling. In a check of 4,254 comparable families with
dictionary coverage, only two *-em* forms had an accepted reading, while
3,166 families had an accepted reading for at least one ending. This is
why the automatic rule covers only *-em*. It can still miss a genuine word.

The [family check](../tools/corpus/adjectives.ts) requires all of the following.

- One list (`enz` or `letterpress`) contains the lowercase base and all five
  forms with *-e*, *-em*, *-en*, *-er* and *-es*.
- All six spellings fit the game, have no dictionary readings and each
  comes from a single original spelling across all inputs after NFC
  normalization. A second capitalization or umlaut spelling stops the check.
- No inflected form is itself a base of another complete family or an
  OpenThesaurus entry. Neither list shows any of the comparison forms
  checked in the code, even among words outside the game's letter limits.

Keep the base. Exclude all five endings only for a separately reviewed
base, currently [*zonar*](https://www.verbformen.de/deklination/adjektive/zonar.htm).
The declension table lists all five forms and rules out a comparative,
so *zonarer* has no competing comparative use. Record the lowercase
base, reason and supporting source in `adjectives.ts`,
then [regenerate and review](#regenerate-and-review). The same checks apply
to reviewed bases, so new evidence can suspend the entire inference.

The dictionary gap stays visible in `coverage`. Of 49,083 spellings with
no readings, 441 now count under `excludedByReason.inferredAdjectiveEnding`
and 48,642 remain provisional. A private lookup shows the inferred base
in `lookup.inferredAdjective` and the decision in `lookup.interpretations`.

### Noun families

*Männerarm* and *Männerarme* both count. The extra *n* in *mit Männerarmen*
marks the dative plural. A generated reading also treats *Männerarme* as
a separate noun and *Männerarmen* as its ordinary plural. Both trims
[check the family](../tools/corpus/nouns.ts) before discounting that reading.

- Require three distinct playable forms together in Enzenberger or
  Letterpress. Compare source forms, dictionary surfaces and headwords
  in NFC. Every source must agree on capitalization and umlauts.
- Require accepted nominative readings for the singular and ordinary
  plural of the same noun, plus its dative plural on the longer form.
  Use the recorded plural even when its vowel changes. An unrelated
  reading or a discounted plural cannot establish the family. If more
  than one noun qualifies, keep the longer spelling.
- The generated noun must take the ordinary plural as its headword and
  add *n* for the weak nominative plural with unspecified gender.
- Set aside just that reading and repeat the inclusive decision. Stop if
  any accepted or unresolved alternative remains, or if Wiktionary has
  evidence beyond the same noun’s dative plural. A dative tagged with
  any other case also protects the spelling.

Of 290 matches, other evidence protected 201. The [policy](../tools/corpus/policy.ts)
keeps three of the remaining 89 candidates after individual review.

- *Datenarmen* can refer to [groups with little access to data](https://majournals.bib.uni-mannheim.de/diskurse-digital/article/download/106/58/#page=62).
- *Vorarmen* also occurs as a [historical verb](https://tinybooks.ca/book/mittelniederdeutsches-handworterbuch-lubben).
- *Fernsteinen* remains provisional because the proposed noun family
  could not be independently confirmed.

These exceptions apply only to this inference. The private
`lookup.nounFamily` explains each match and its outcome. When a generated
plural fails a prerequisite, `matched` is false and `reason` identifies
the obstacle, such as `ambiguousSpelling`, `incompleteFamily` or
`missingNominativePlural`. These cases stay outside the match count.
The raw readings and dictionary coverage remain intact. Check `vocabulary.nounFamilies`
on both [regeneration runs](#regenerate-and-review). Each SHA-256 covers
the JSON array of sorted Astrein spellings. Investigate any membership
change and review the exceptions again before accepting new inputs.

| Set | Count | SHA-256 |
| --- | ---: | --- |
| Candidates | 89 | `e07776fce3bdbdb030ff31ae85e6b4525dfd0afc6b0a0865e6476799d6a4af2f` |
| Removed | 86 | `ac2708a8d50aeeca44caea940e573690a431f39a51fe1f6da1dd68f9ffee624c` |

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
isogram still earns ten points. Production uses `inclusiveTrial`.
The other five pools remain available for comparison.

Each row of `puzzles.comparisons` compares a source pool (`from`) with a
destination (`to`). The pairs eligible in both count as `retained`. Add
`lost` to recover the source size or `gained` to recover the destination
size. For each lost pair, `overlappingFailures` counts every destination
check it fails. A pair can lose its only isogram and fall below both
familiarity minimums at once. Count it once in `lost`. Missing positive
support matters only when the destination applies the trial.

### Reproduce the impact report

The [original measurements](../docs/corpus-impact.md) used the comparison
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
Run offline in a shell with `shasum` and `cmp`. This checks the selected
download and prints report digests with and without the selection field.
Use revision `c06cbcc` to reproduce the adoption results before the
adjective review and `deaad4b` to reproduce that review before the noun change.

```sh
set -e
cache="$HOME/.cache/astrein/linguistic-202612"
out=$(mktemp -d)
npm run build
shasum -a 256 dist/game.json corpus/*.json corpus/*.txt corpus/selection.bin corpus/inputs/* \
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
const {inclusiveSelection, ...original} = require(process.argv[2]);
const {corpus, pool} = require("./dist/game.json");
const words = file => require("node:fs").readFileSync(file, "utf8").split("\n").filter(Boolean);
const community = new Set(words("corpus/community.txt"));
const unwanted = words("corpus/unwanted.txt");
const reviewed = corpus.filter(word => !community.has(word)).concat(unwanted).sort();
const digest = value => hash("sha256", JSON.stringify(value));
if (digest(reviewed) !== inclusiveSelection.spellingsSha256 ||
    corpus.length !== reviewed.length + community.size - unwanted.length ||
    digest(pool) !== inclusiveSelection.eligiblePairsSha256)
  throw Error("Inclusive selection differs from the build.");
console.log("Both memberships match.");
console.log(hash("sha256", JSON.stringify(original, null, 2) + "\n"));
JS
```

The current policy produces report SHA-256
`59f70048f7fca34b2b933a704a7403c2e68e5090b18bf14a20a27262fc8c54d8`.
Only the policy digest changed since the combined adjective and noun
review at `7d17607`, which produced report SHA-256
`c069cf41dfa34f9d60c70d05a0a5054462480dc610d5b144fe9dd02b5a739177`.
The adjective review produced report SHA-256
`09fcc91301076d279d3e54010e0c5983ed4c7debb3c3652b569e1fee02a4594f`.
The earlier adoption replay matched byte for byte, with report SHA-256
`eb96d36f42a123196da3bc0b9cb91e8551a7f9a1938525cff9a7105b04a4ee86`.
The original report had SHA-256
`b186e52d760976d19bc534b4c4693ffba5c44ea7fce17885035bc40033b03441`.
The adoption report added `inclusiveSelection`. Removing that field
and writing the JSON with two-space indentation and a final LF reproduces
the original digest on the same inputs.
The original build used the baseline. The adoption build matches both
inclusive digests. Each checksum identifies one run configuration. After an
update, compare the input digests and settings before interpreting new counts.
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
  notices for the source union. The build combines these with the
  [selection notices](../tools/corpus/notices.ts), selected spellings and
  eligible pool in `game.json`.
  Open **Quellen der Wortliste** in the game’s help to read the notices.
  The original dictionary inputs stay out of the game build.

The importer normalizes Unicode to NFC, expands Ä/Ö/Ü/ß to AE/OE/UE/SS in
either case and uppercases the result. It keeps A–Z spellings with at least
four letters and at most seven distinct letters. Letters can repeat without
limit. This step produces the untrimmed baseline. The
[inclusive selection](#prepare-the-inclusive-selection) then filters it
for play.

## Word frequency

The pool for the [daily draw](../docs/daily-draw.md) uses a fixed
[frequency snapshot](familiarity.txt) to decide which puzzles qualify.
Each line names a common spelling. A leading `+` marks a very common
short word. Only spellings in the selection count. A selected word
can be played after a complete update even without a frequency classification.

The snapshot uses German wordfreq 3.1.1 estimates and the German
Morphological Dictionaries. Require a dictionary entry and exclude forms
with any proper-name analysis. Keep forms occurring at least once per
million words. After Astrein spelling conversion, mark four- and five-letter
words occurring at least ten times per million. If spellings coincide,
use the highest qualifying frequency. These estimates help select puzzles.
They never change what a player can submit.

[eligibility.json](eligibility.json) pins the snapshot and sets two minimums
for each center. A very common short solution counts toward both the common
point total and the short word count. With minimums of 160 points and five
words the untrimmed baseline yielded 24,714 pairs. The inclusive trim
now leaves 15,785, of which 9,121 met the supported-isogram rule. Changing either
minimum requires a [new selection review](#regenerate-and-review).

Building a pool with the checked-in snapshot works offline.
See [the source notes](SOURCES.md#puzzle-eligibility) for provenance and
regeneration.

## Add a word

1. Check that the spelling can be published under CC BY-SA 4.0. Include
   only the spelling. Keep personal details and private messages out of
   the file and pull request.
2. Append one line to [community.txt](community.txt). Use uppercase A–Z,
   spelling Ä, Ö, Ü and ß as AE, OE, UE and SS. Use at least four letters
   and at most seven distinct letters. End each line with LF. The file
   can be empty. Blank lines, comments and duplicates fail the build.
3. Run `npm run build` and `npm run test:integration`. Submit just
   `corpus/community.txt`. This path needs no dictionary snapshot or refresh.

The build verifies the reviewed selection and puzzle pool first. It then
adds community words to the sorted playable list and credits them in
`game.json`. A spelling excluded by the linguistic filter can be added here.
A spelling already in the game cannot. If a later selection includes a
community word, remove its redundant line in that selection update.

Community words count on matching boards, including for scoring and the
optimum. They never qualify a board or center. Started rounds retain their
original solutions.

## Remove a word

List words nobody should meet in the game in [unwanted.txt](unwanted.txt).
It started with slurs and other demeaning names for people. Ordinary swear
words stay. The game treats an unwanted word like any word it doesn't know
and never shows it in the optimum or among the isograms.

1. Append one line per spelling in the same format as community.txt.
   Each line removes exactly that spelling. Look for plurals, feminine
   forms and compounds and name them in the pull request.
2. Run `npm run build` and `npm run test:integration`. Submit just
   `corpus/unwanted.txt`. This path needs no dictionary snapshot or refresh.

The build removes the words after verifying the reviewed selection and
puzzle pool. It fails in these cases.

- **The word is outside the reviewed selection.** Check the spelling. To
  withdraw a community word, delete its line from community.txt instead.
- **A board would lose its only isogram or fall below 80 points.** The
  message names no word or board, to avoid spoilers. Keep the word or
  [review a new selection](#regenerate-and-review).

Every board stays in the draw, because a smaller pool would change almost
every date's puzzle. A board can therefore end up just below the familiarity
minimums. Started rounds retain their original solutions. If a later
selection drops an unwanted word, remove its redundant line in that update.

The source lists, the frequency snapshot and earlier releases still contain
these spellings. To bring a word back, delete its line.

## Change the source union

Use this path when a spelling should go through linguistic selection.

1. Check that the suggestion can be published under CC BY-SA 4.0. Add the
   spelling to `additions.txt`, one word per line in UTF-8 with LF endings.
   Do not copy private messages or unreviewed word lists.
2. Run `npm run corpus:refresh`. Review the printed additions (`+`) and
   removals (`-`). A credit change alone prints no spelling changes.
   For example, Grüße and Gruesse both supply GRUESSE.
3. [Regenerate and review](#regenerate-and-review) the release selection.
   Submit the changed input, refreshed baseline and reviewed selection
   together. Run the [repository checks](../README.md#check-a-change).
   `npm run corpus:refresh -- --check` verifies the two baseline files.
   The production build and integration checks verify the selection.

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
