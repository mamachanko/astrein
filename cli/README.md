# Read a shared Astrein result

Use Node.js 24 and npm 11. The decoder comes from a public GitHub Release.
No repository checkout, browser, registry account or token is needed.
Pin the release URL in your script so an update is always deliberate.

## Try it with npx

Run this invented example while connected. The first run downloads the
decoder and the verified archive for edition 0.

```sh
decoder=https://github.com/mamachanko/astrein/releases/download/decoder-v1.0.0/astrein-1.0.0.tgz
npx --yes --package="$decoder" astrein decode <<'SHARE'
https://astrein.maxbrauer.com
29.03.2026
80P · 12W · 1I
🐾

⠁⠁⠁⠁⠁⠁⠁
⠁⠁⠁⠁⠒⣺⣋
⣆⠲⣺⡇⢑⣃⠡
SHARE
```

## Install for offline use

In the same shell, install the pinned decoder while connected.

```sh
npm install --global "$decoder"
```

The first result for each missing edition needs a connection. After the
example above, disconnect and try the same result with explicit flags.

```sh
astrein decode --date 2026-03-29 \
  --fingerprint '⠁⠁⠁⠁⠁⠁⠁⠁⠁⠁⠁⠒⣺⣋⣆⠲⣺⡇⢑⣃⠡'
```

Both runs should report edition 0, 80 points, 12 words and one isogram.
The answers in order are WAGNIS, SINGSANG, SINNIG, WAXINGS, ANANAS,
GASSI, AASIG, INSASSIN, INNINGS, SWINGING, GANGS and SWINGS.

## Inputs

- Pipe one message into `astrein decode`. Include exactly one
  Berlin puzzle date (`DD.MM.YYYY` or `YYYY-MM-DD`) outside one Braille
  fingerprint. The surrounding wording and field order can change.
- Alternatively use `astrein decode --date YYYY-MM-DD --fingerprint BLOCK`.
  Quote the complete block as one argument.

Both modes ignore spaces, tabs, CR and LF inside the fingerprint. The first
two nonblank Braille cells identify the edition. Keep all padding and extra rows.

## Local editions

The decoder looks for `~/.astrein/editions/<edition>.json` using the decimal
edition number. Set `ASTREIN_EDITIONS` to use a different directory for
both reading and saving editions. Keep test editions in a separate directory,
as in the [offline example](https://github.com/mamachanko/astrein#decode-a-share-locally).

If the file is missing, the decoder downloads only that edition and its
SHA-256 checksum from the [permanent GitHub release](https://github.com/mamachanko/astrein/blob/main/docs/editions.md).
Before saving the complete expanded JSON, the decoder verifies the
compressed bytes, edition number, rules and puzzle. It also checks the
order of words and boards and requires source IDs for every word along
with the release notices. Later runs use the saved file without contacting
GitHub, even after npm clears its cache. Each edition keeps its own file,
including when two shares have the same date.

You can also supply your own verified file. For example,
[1.json](https://github.com/mamachanko/astrein/blob/main/tests/fixtures/editions/1.json) contains the invented corpus and
three eligible boards from the daily draw examples.

Use a UTF-8 JSON object with the following fields.

| Field | Value |
| --- | --- |
| `edition` | Integer from 0 to 65024 matching the filename and fingerprint |
| `draw` | `fmix32-v1` from the [daily draw](https://github.com/mamachanko/astrein/blob/main/docs/daily-draw.md) |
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
error includes its number. For example, `{"error":"Edition unavailable","edition":0}`
means the decoder could not read, download, verify or save edition 0. Check
the connection and directory permissions, then retry the same command.
A failed download leaves other editions intact. For `Invalid edition data`,
move the damaged local file aside and retry online. The decoder never
falls back to another edition.

## License

The executable and rules are available under the included MIT license.
Edition files are separate downloads and contain their own source credits
and license notices.
