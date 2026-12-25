# Daily draw

An edition carries its number, corpus, ordered pool and draw rule. Build
the pool once from distinct corpus spellings. Each isogram supplies a
candidate set of seven distinct A–Z letters. Check each possible center
separately. Include each eligible pair once. Sort the letters within each
set A–Z, then order the pairs by that string, breaking ties by center A–Z.

## Which puzzles qualify?

All editions require at least 80 points from distinct solution words.
Published edition 0 and the hand-written test edition use that rule
alone. New production editions also require both of the following,
counting only solutions that include the center letter.

- Common words earn at least 160 points under the normal scoring rules.
- At least five solutions are very common short words. They also earn
  points toward the first requirement.

For example, 159 common points and six very common short words fall short,
as do 200 common points and four very common short words. Exactly 160 and
five qualify. The isogram may be rare. All solution words still score,
and a player still finishes at 80 points.

The [frequency snapshot](../corpus/README.md#word-frequency) uses one
occurrence per million for common words and ten per million for very
common short words. Count four or five letters after spelling conversion.
To tune the two eligibility thresholds, edit [eligibility.json](../corpus/eligibility.json)
and run `npm run build`. The draw still gives each eligible pair equal weight.

## fmix32-v1

Use the calendar date in `Europe/Berlin`. A reader must supply a real
calendar date in exactly `YYYY-MM-DD` format. Edition numbers range from
0 through 65,024 because the fingerprint uses two base-255 cells.

Use unsigned 32-bit arithmetic with wraparound and zero-fill right
shifts. For MurmurHash3's `fmix32` finalizer, XOR the value with itself
shifted right 16 bits and multiply by `0x85ebca6b`. Repeat with 13 bits
and `0xc2b2ae35`. Finally XOR the value with itself shifted right 16 bits.

1. Form the seed by reading YYYYMMDD as a decimal integer and adding
   the edition number times `0x9e3779b9`. Start the attempt counter at 0.
2. Compute `fmix32(seed XOR fmix32(attempt))`. The first sample is
   simply `fmix32(seed)` because `fmix32(0)` is zero.
3. For a pool of size N, accept values strictly below the largest
   multiple of N at or below 2³². Otherwise increment the attempt counter
   by one and repeat step 2 with the same seed. This leaves an equal
   number of slots per pair.
4. Take the accepted value modulo N as a zero-based pool index.
   Yesterday's draw has no effect. Consecutive repeats are allowed.

For example, the [local test edition](../web/round/test-edition.ts) has
number 1 and three eligible pairs. On 2026-03-29 the mixed value is
3,377,112,139, giving index 1. The letters are AENRSTW with E required
and 81 available points. The next date selects index 2, the same
letters with S required and 80 points. The browser and Node tests share
[fixed expectations](../tests/daily-examples.ts) for both.

For a retry example, take edition 4 and a pool of 5,000 pairs on
2018-07-21. The first sample, 4,294,965,963, exceeds the cutoff of
4,294,965,000. Attempt 1 gives 2,752,052,690 and selects index 2,690.
The next date, 2018-07-22, selects index 4,990 on its first attempt.

Keep the stored order and rule for older editions. A change to the pool
or draw needs a new edition.
