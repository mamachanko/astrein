# How much space does an Astrein fingerprint need?

**Try seven columns, three rows to start, and add rows when needed.** With two cells each for the edition and error check, three rows fit 99.69% of eligible puzzles at 12 answers, 74.57% at 15 and 19.94% at 20. A fourth row covers every 15-answer case. A fifth covers all but one 20-answer case. Longer rounds still need a way to grow.

These percentages describe puzzles. We have no observations of how many answers the family typically plays. The shape, identifier width, error check and coding method are experimental.

## How to read the figures

Each visible, nonblank Braille character carries one base-255 digit. Two edition cells allow 65,025 identifiers, before any reserved values. Two check cells leave 16 payload cells in a 5 × 4 block and 17 in a 7 × 3 block. The date, displayed score and format version are assumed to travel outside the block. The answer count is recoverable from the payload itself. No space is charged for line breaks or padding to full rows in the cell percentiles.

For each length K, count only puzzles where the first crossing of 80 can happen at K. A fit guarantees enough room for every ordered list through K under the proposed ranking scheme. Failure means the scheme cannot guarantee that length in that space. A particular list might still fit. Percentiles use nearest ranks. Shapes give columns × rows.

| Answers | Puzzles | Median cells | p90 | p95 | p99 | Max | 5 × 4 | 7 × 3 | 7 × 4 | 7 × 5 |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 4 | 101 | 10 | 10 | 11 | 11 | 11 | 100% | 100% | 100% | 100% |
| 10 | 57,847 | 15 | 17 | 17 | 18 | 20 | 100% | 100% | 100% | 100% |
| 12 | 63,601 | 17 | 19 | 20 | 21 | 23 | 97.77% | 99.69% | 100% | 100% |
| 15 | 65,211 | 20 | 23 | 24 | 25 | 28 | 60.67% | 74.57% | 100% | 100% |
| 16 | 65,235 | 21 | 24 | 25 | 26 | 29 | 46.51% | 59.91% | 99.98% | 100% |
| 20 | 65,182 | 25 | 29 | 30 | 32 | 36 | 13.83% | 19.94% | 86.01% | 99.998% |
| 25 | 64,529 | 30 | 35 | 37 | 39 | 43 | 3.10% | 4.68% | 38.31% | 90.86% |
| 80 | 13,622 | 99 | 110 | 113 | 118 | 129 | 0% | 0% | 0% | 0% |

At 20 answers the median needs 4 extra cells over 7 × 3, p95 needs 9 extra and the maximum needs 15 extra. A 32-cell alternative covers 99.56% at 20 answers. A 36-cell budget guarantees every list through 20 on this corpus. There are also 5 puzzles where even the shortest possible finish exceeds the 7 × 3 guarantee, and 14 for 5 × 4.

## Where the two blocks run out

| Answers | Maximum solution words with 5 × 4 | Maximum with 7 × 3 |
|---:|---:|---:|
| 10 | 7,091 | 12,338 |
| 12 | 1,622 | 2,571 |
| 15 | 375 | 540 |
| 16 | 262 | 368 |
| 20 | 93 | 120 |

## Cost of changing the edition identifier

Hold the shape at 7 × 3. One edition cell allows 255 values and three allow 16,581,375. The first row is a control. An extra in-block format cell would have the same space cost as adding an edition cell.

| Edition cells | Check cells | Payload cells | 15 answers | 16 | 20 |
|---:|---:|---:|---:|---:|---:|
| 0 | 2 | 19 | 93.55% | 84.13% | 36.42% |
| 1 | 2 | 18 | 85.95% | 73.03% | 27.66% |
| 2 | 1 | 18 | 85.95% | 73.03% | 27.66% |
| 2 | 2 | 17 | 74.57% | 59.91% | 19.94% |
| 3 | 2 | 16 | 60.67% | 46.51% | 13.83% |

For 5 × 4 subtract one more payload cell. See [full counts](summary.txt) for both schemes across 14–21 payload cells. Check cells are for accidental errors. No transport or error rate was measured.

## Which puzzles were measured?

We used the [six-source trial](https://github.com/mamachanko/astrein/issues/15#issuecomment-7811854974) of 416,562 distinct spellings. Inputs were NFC-normalized, expanded Ä/Ö/Ü/ß to AE/OE/UE/SS, uppercased, restricted to A–Z with length at least four and at most seven distinct letters, then deduplicated and sorted. The LF-terminated input has SHA-256 `ec92d0e429d6a5640e2e5718e54908b0c3565c031de759edef782bbfdd339f3d`.

All 9,464 letter sets with an isogram × seven centers give 66,248 candidates. We kept the 65,479 with at least 80 points available, weighted equally before scheduling or a repeat filter. A solution word must use the center. A four-letter word scores 1, an isogram 10, all others their length. Each word can count once. No finish in one to three answers was possible.

| Per puzzle | Min | Median | p90 | p95 | p99 | Max |
|---|---:|---:|---:|---:|---:|---:|
| Solution words | 12 | 286 | 929 | 1,240 | 1,955 | 5,558 |
| Fewest answers to finish | 4 | 8 | 11 | 12 | 14 | 41 |
| Most answers to finish | 12 | 60 | 80 | 80 | 80 | 80 |
| 5 × 4 capacity in answers, capped at longest finish | 10 | 15 | 21 | 23 | 27 | 33 |
| 7 × 3 capacity in answers, capped at longest finish | 10 | 16 | 22 | 24 | 29 | 35 |
| Cells for every finish, proposed scheme | 8 | 65 | 100 | 105 | 113 | 129 |
| Cells for every finish, counting legal rounds only | 8 | 43 | 61 | 65 | 69 | 76 |

## Why the totals differ

The proposed scheme reserves space for every ordered list of distinct words up to K. For N solution words, sum `N! / (N-j)!` over j from 0 to K. Find the smallest d with 255 raised to d at least this sum, then add four cells. This counts some lists that cannot finish at K. Rank by length and then by the position of each word among remaining words.

For comparison we also counted **exactly** the lists that first cross 80 on the last answer. Let U(k) count ordered k-word lists worth less than 80. The number of valid finishes of length k is `U(k-1) × (N-k+1) − U(k)`. Every extension of an unfinished list either ends the game or stays unfinished. We count subsets by score and length and multiply by the number of orders. Independent checks use descending and ascending point order for the shortest and longest possible finishes.

Counting only legal finishes through K gives an ideal fixed-width bound with the same overhead and no use of score or length as side information. It would raise 7 × 3 coverage at 15 answers to 80.72% and at 20 to 24.51%. The worst 20-answer puzzle would need 31 cells and the worst across all lengths 76. These are counts, without an implemented scoring-dependent codec. Both approaches need overflow.

## Reproduce

Python 3.9+ with standard library only. Supply the trial corpus separately. The scripts publish no word lists or player data. Exact reproduction requires the same normalized corpus.

```sh
python3 check.py
python3 sizing.py /path/to/corpus.txt > measured.csv
python3 summarize.py measured.csv > summary.txt
python3 examples.py /path/to/corpus.txt > examples.txt
```

[Checks](check.py) compare the counts with exhaustive permutations, a separate subset calculation, all-one-point cases and known capacity boundaries. [Synthetic examples](examples.txt) use one 795-word puzzle, edition 42 and an illustrative two-cell error check. Each round reaches 79 before its final point. The script encodes, decodes and checks exact order at 12, 16, 20 and 80 answers. It also checks that changing order changes the fingerprint. No Signal messages or observed family results were used.

The disposable CSV gives one row per puzzle. For any feasible K, add four to `simpleK` or `validK` for the total, then subtract 20 or 21 to find excess cells. See [the sizing question](https://github.com/mamachanko/astrein/issues/17) and [the historical result decision](https://github.com/mamachanko/astrein/issues/16#issuecomment-7907225271).
