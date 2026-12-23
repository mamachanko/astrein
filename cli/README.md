# Read a shared result

Run the [offline example](../README.md#decode-a-share-locally) from the root of
the checkout. The command reads only local files and makes no network requests.

## Inputs

- Pipe one message into `node cli/astrein.ts decode`. Include exactly one
  Berlin puzzle date (`DD.MM.YYYY` or `YYYY-MM-DD`) outside one Braille
  fingerprint. The surrounding wording and field order can change.
- Alternatively use `node cli/astrein.ts decode --date YYYY-MM-DD --fingerprint BLOCK`.
  Quote the complete block as one argument.

Both modes ignore spaces, tabs, CR and LF inside the fingerprint. The first
two nonblank Braille cells identify the edition. Keep all padding and extra rows.

## Local editions

The decoder looks for `~/.astrein/editions/<edition>.json` using the decimal
edition number. Set `ASTREIN_EDITIONS` to use a different directory. For
example, [1.json](../tests/fixtures/editions/1.json) contains the invented
corpus and three eligible boards from the daily draw examples.

Use a UTF-8 JSON object with the following fields.

| Field | Value |
| --- | --- |
| `edition` | Integer from 0 to 65024 matching the filename and fingerprint |
| `draw` | `fmix32-v1` from the [daily draw](../docs/daily-draw.md) |
| `spelling` | `az-v1` for expanded uppercase A–Z spellings |
| `scoring` | `points-v1` for four-letter words worth one, isograms worth ten and other words worth their length |
| `solutionOrder` | `az-v1` for ascending A–Z solution order |
| `codec` | `ordered-v1` for the ordered list encoded as nonblank Braille |
| `corpus` | Array of distinct corpus spellings |
| `pool` | Ordered array of eligible boards, each with seven sorted `letters` in one string and a one-letter `center` |

Keep the exact corpus and pool order for each edition. The decoder trusts
the local data and uses the stored pool directly. Editing the data can
change the result even if the date and fingerprint stay the same.

## Output

The command writes pretty JSON to standard output. Exit 0 means the final
answer was the first to bring the score to 80 or more. Read `puzzleDate`,
`edition`, `letters`, `center`, `score`, `wordCount`, `isogramCount` and
`answers` in discovery order. Each answer gives `word`, `points` and `isogram`.

The message may include totals labelled P, W and I or the German words
Punkte, Wörter and Isogramme. A total that appears once and disagrees
with the calculation adds an entry to `warnings` with `field`, `displayed`
and `calculated`. The decoder reports `displayed` as a number up to
9,007,199,254,740,991 and preserves larger totals as strings of digits.
The calculated values stand. A plausible round cannot establish authenticity
or guarantee the supplied date is correct.

Exit 1 returns an `error` and no answers. Once the edition is known, the
error includes its number. For an unavailable edition, supply the matching
file and retry. The decoder never falls back to another edition.
