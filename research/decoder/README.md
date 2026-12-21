# Astrein decoder experiment

The Python encoder and an independent Node decoder agreed on **every answer in order for all 77 lengths from 4 to 80** on a puzzle with 5,558 solution words. Both input paths produced the same JSON for correct shares. These are synthetic rounds. No live chat or production decoder was used.

[Copyable shares](shares.md) · [Expected output](trial-examples.json) · [Wayfinder decision](https://github.com/mamachanko/astrein/issues/18)

## Results

All three puzzles have E in the center. Dates and edition 42 are fixtures. The column headed Budget includes two edition cells and the capacity to encode any list through the specified length. Display size rounds up to full seven-cell rows with at least three rows.

| Letters | Solution words | Answers | Points | Budget | Display size |
|---|---:|---:|---:|---:|---:|
| AEINRST | 4,818 | 11 | 83 | 19 | 7 × 3 |
| ABCEHRS | 795 | 15 | 85 | 21 | 7 × 3 |
| ABCEHRS | 795 | 16 | 86 | 22 | 7 × 4 |
| ABCEHRS | 795 | 28 | 85 | 36 | 7 × 6 |
| ABCEHRS | 795 | 80 | 80 | 98 | 7 × 14 |
| EGINRST | 5,558 | 4 | 80 | 9 | 7 × 3 |
| EGINRST | 5,558 | 80 | 80 | 127 | 7 × 19 |

On the 11-answer share, swapping ASTREIN and REITER changed the fingerprint. Both orders decoded correctly with 83 points and two isograms. A share claiming 85 points, 10 words and one isogram returned the actual answers with three warnings.

**Limits of detection.** Changing the date from 21 to 22 December produced a legal 85-point, 14-word round with zero isograms. The displayed totals flagged it. Using 23 December failed round validation. Changing the final cell of the original from ⠢ to ⡄ replaced INTERESSE with INTERNATE and preserved every total. A successful decode checks consistency with the supplied context. It cannot prove the date, authorship or absence of edits.

## What was tested

The experiment models two CLI calls. Either pipe a single share into `astrein decode` or pass `--date YYYY-MM-DD --fingerprint BLOCK`. Require one unambiguous date and block in the piped message. Accept the German DD.MM.YYYY date in a share. Ignore spaces, tabs, LF and CR within the block. The test decoder reads local fixtures only. Downloading, caching and package distribution belong to the [stack discussion](https://github.com/mamachanko/astrein/issues/23).

- On success, print pretty JSON with date, edition, letters, center, calculated score, word count, isogram count, ordered answers with their points and isogram flags, and warnings. Exit 0. Only compare unambiguous displayed totals. Each discrepancy records the field, displayed value and calculated value.
- On failure, print a JSON error without partial answers and exit nonzero. Tests cover missing and ambiguous input, invalid dates, unknown puzzles, unavailable editions, unsupported encoding, invalid characters, length and padding, unfinished rounds and answers after reaching 80.
- The two leading nonblank Braille cells always give the edition as a big-endian base-255 integer. Map digits 0 through 254 to U+2801 through U+28FF. Tests cover identifiers 0, 42 and 65,024. The edition chooses the version of the remaining encoding. The Berlin puzzle date travels separately.
- The trial format sorts solution words in A–Z order and orders lists of distinct words by length, then lexicographically. Reserve rank 0 for the empty list, which cannot be shared. For N words and k answers, add the numbers of ordered lists of lengths 0 through k−1 to the zero-based index within length k. Write the rank in the same alphabet, left-padded with zero digits after the edition. Choose the smallest whole row count, at least three, with room for all ranks through k. No checksum. Reject a noncanonical row count.
- Python counts possible suffixes at each choice. JavaScript uses BigInt to locate the length and recover positions by repeated division from the end. Both use the same local edition data. The game must finish on the first answer reaching 80 or more. Reject a repeated answer when encoding. The rank represents distinct words by construction.

## Repeat the experiment

Requires Python 3.9+ with assertions enabled and Node 24. No package install. Run in this directory.

```sh
python3 exercise.py
```

The standalone run generates synthetic catalogs of the same sizes and makes 198 CLI calls. For the 203-call trial run, supply the [six-source corpus from the sizing experiment](https://github.com/mamachanko/astrein/blob/5ff8252ecedb09a72a83b3ca8d1fab2327d8c8fd/research/fingerprint-sizing/README.md) separately. This regenerates trial-examples.json. The two runs use different words, so they have different fingerprints.

```sh
python3 exercise.py /path/to/corpus.txt
```

The Python driver creates temporary puzzle data, calls the JavaScript experiment as a separate process, compares every answer and total, checks JSON and exit status, then removes the fixture directory. The supplied corpus and generated word lists stay outside Git. Only the trial uses the exact example from the decision ticket and exercises its wrong-date and one-character substitutions.
