# Daily draw

Build the pool once from the [inclusive selection](../corpus/README.md#prepare-the-inclusive-selection).
Every surviving spelling counts, including bare participles and words
with incomplete evidence. Each isogram supplies a
candidate set of seven distinct A–Z letters. Check each possible center
separately. Include each eligible pair once. Sort the letters within each
set A–Z, then order the pairs by that string, breaking ties by center A–Z.

The build adds [community words](../corpus/README.md#add-a-word) after
verifying this pool. They can supply additional solutions to an existing
board without changing the order or eligibility of the boards.
It then takes out [unwanted words](../corpus/README.md#remove-a-word).
Every board stays in the pool, even if a removal leaves it just below the
familiarity minimums. The build fails if a board would lose its last isogram
or fall below 80 points.

## Which puzzles qualify?

Each pair needs at least 80 points from distinct solution words. The
hand-written rehearsal pool uses this rule alone. The public game also
requires a **supported isogram** among those solutions. At least one
isogram must have evidence for an ordinary noun in the nominative singular
or plural, an infinitive or a base adjective. A name, abbreviation, bare
participle or unknown spelling alone cannot qualify the set. A second,
qualifying reading of the same spelling can.

For each center, count only the surviving solutions containing that letter.

- Common words earn at least 160 points under the normal scoring rules.
- At least five solutions are very common short words. They also earn
  points toward the first requirement.

For example, 159 common points and six very common short words fall short,
as do 200 common points and four very common short words. Exactly 160 and
five meet the familiarity requirements. The supported isogram may be rare.
Every playable isogram scores ten points, including those without support.
All solutions remain available for play and the optimum. A player still
finishes at 80 points.

The [frequency snapshot](../corpus/README.md#word-frequency) uses one
occurrence per million for common words and ten per million for very
common short words. Count four or five letters after spelling conversion.
To tune the two eligibility thresholds, edit [eligibility.json](../corpus/eligibility.json)
and [regenerate and review the selection](../corpus/README.md#regenerate-and-review).
The draw gives each eligible pair equal weight.

## Choosing a board

Use the calendar date in `Europe/Berlin` in `YYYY-MM-DD` format. On a
given date every device with the same ordered pool draws the same board.
An offline device uses its last complete download and may draw another
board. After the first interaction the game keeps the original board,
date and solution list through updates. A player can finish after
Berlin midnight or switch to the new puzzle. Reloading opens today's
puzzle.

Use unsigned 32-bit arithmetic with wraparound and zero-fill right
shifts. For MurmurHash3's `fmix32` finalizer, XOR the value with itself
shifted right 16 bits and multiply by `0x85ebca6b`. Repeat with 13 bits
and `0xc2b2ae35`. Finally XOR the value with itself shifted right 16 bits.

1. Read YYYYMMDD as a decimal integer for the seed. Start the attempt
   counter at 0.
2. Compute `fmix32(seed XOR fmix32(attempt))`. The first sample is
   simply `fmix32(seed)` because `fmix32(0)` is zero.
3. For a pool of size N, accept values strictly below the largest
   multiple of N at or below 2³². Otherwise increment the attempt counter
   by one and repeat step 2 with the same seed. This leaves an equal
   number of slots per pair.
4. Take the accepted value modulo N as a zero-based pool index.
   Yesterday's draw has no effect. Consecutive repeats are allowed.

The [rehearsal pool](../web/round/test-data.ts) has three pairs. On
2026-03-29 the mixed value is 2,227,160,824, giving index 1. The letters
are AENRSTW with E required and 81 available points. On 2026-04-10 the
mixed value is 3,803,334,518, giving index 2. The same letters now require
S and offer 80 points. The browser and Node tests share
[fixed expectations](../tests/daily-examples.ts) for both.

For a retry example, take a pool of 100,000 pairs on 2483-10-18. The first
sample, 4,294,924,556, exceeds the cutoff of 4,294,900,000. Attempt 1
gives 3,125,233,846 and selects index 33,846. The next date, 2483-10-19,
selects index 5,718 on its first attempt.

## Why the result keeps its original example

A dictionary update can add a shorter way to reach 80 or remove a word
that made a perfect round possible. At the winning answer, Astrein saves
one [optimal solution](../GLOSSARY.md#language) from that round’s solution
words, separate from the player’s ordered answers. Reopening or sharing
the result uses those saved lists to calculate both sets of totals.
Astrein leaves the optimum unknown for older results without an example.
