# Spielzettel

A scan opens the static game at `/?runde=2#z=…` for a comparison or
`/?runde=1#z=…` for an older result. The fragment after `#z=` is unpadded
URL-safe Base64 of a gzip-compressed UTF-8 JSON object. A reader can reverse
those steps offline. Match the route number to the record’s numeric `v`.
Reject other versions and mismatches.

Version 2 requires a complete `optimal` list alongside `answers`. Version 1
omits `optimal` and keeps the same remaining fields. Leave its optimum
unknown. A missing or invalid version 2 example makes the ticket unreadable.

Anyone with the picture or link can recover the words. The link makes no
claim about who played.

## Decision to share one picture

A messenger may drop text sent alongside a picture. The game therefore
prepares a single PNG with readable totals and a QR carrying the round.
The QR uses high error correction (H), a four-module quiet zone and
Roswitha’s portrait in the center. The native share sheet and the download
use the same file, named `Astrein-YYYY-MM-DD.png`.

The game draws the picture as soon as a result is on screen, because Safari
opens the share sheet only during a tap. Tapping the share icon hands over
the finished file. If the browser cannot share files or refuses, the game
downloads the file and shows it under the icon to save by hand.

The finish can share the result from memory even if saving fails. History
shares the stored record without consulting the current dictionary. The
round’s full list of isograms stays in the browser and out of the QR. The
picture, its description and the first view after a scan hide both lists
and all optimal figures.
**Gespielte Wörter** reveals the player’s answers alone.
**Optimale Lösung** reveals the example and its figures together.
Closing it covers the figures again.

## Recorded round details

Record details locally. Keep accepted answers, shuffles, duplicates and
rejected words in order. Only an otherwise valid submission absent from
the round’s dictionary counts as rejected. A short word or one missing
the center earns feedback without a rejection. Keep no rejected spellings,
per-tap times or record of interruptions.

Count visible playing time from the first interaction to the winning
answer. Pause when the puzzle becomes hidden. Resume at the next gameplay
interaction. Time spent away from a visible puzzle still counts. Round
the accumulated duration once to the nearest minute, with a minimum of
one minute. A 23-second finish counts as one minute.

Include these details automatically. Preserve the full local sequence
even when the shared copy needs totals to fit. An unknown count cannot
earn a trophy for recording zero. A more detailed reshare can fill gaps
without adding a win. See the [family standings](../GLOSSARY.md#family-standings).

## Reading a round offline as Roswitha

Read the QR from the PNG locally and keep the link as data. There is no
need to visit it or download a word list. In this checkout, parse the URL
with `new URL(text)` and call
[`await readSpielzettel(url.hash)`](../web/round/spielzettel-url.ts).
Check that `?runde=` matches the returned `record.v`. Ask for the original PNG if
the scan fails or the record is invalid. Ask who played if that is unclear.

Keep three things separate in the [worked example](#worked-example).

- `answers` are the player’s discoveries in order. Only these earn points,
  wins and word trophies.
- `optimal` is one example from that round’s dictionary. A perfect round
  matches its word count, points and isogram count, even with other words.
  Leave a version 1 benchmark unknown, even if another player sent an example.
- `record.details` describes play. With counts alone, leave the order
  unknown. Missing details never establish a zero. Time has no effect on rank.

### When to reveal the solution

Group results by the original Berlin date, seven letters sorted A–Z and
center letter. Keep a separate list of expected players for each puzzle.
Count the same player’s ordered answers once, even after a reshare. Two
players with identical answers each count.

**Zwischenstand** — While anyone is missing, give only provisional
standings from played totals. Withhold words, clues, illustrations, the
minimum, perfect-round verdicts and the family solution. Silence, Berlin
midnight and someone privately uncovering a solution change nothing.

**Endstand** — Once every expected player has submitted or explicitly
opted out for that puzzle, make two separate comparisons. In each, prefer
fewer words, then more points including overshoot, then more isograms.

1. Rank the players by their actual finishes. Each tied leader earns one
   full win. Award trophies only for recorded play.
2. Choose the strongest complete submitted example and show it in its
   original order. If tied, either example works. Never pool words across
   dictionaries. If none was supplied, leave the family solution unknown.
   Explain differences that affect the recap and preserve each player’s
   verdict against their own benchmark.

## Worked example

This example for 30 March 2026 uses a small word list. The player reached
80 points with 12 words and one isogram.

```json
{
  "v": 2,
  "date": "2026-03-30",
  "letters": "AENRSTW",
  "center": "S",
  "answers": ["WASSER", "STERNWARTE", "STRASSEN", "TASSEN", "WESEN", "WESTEN", "STERNE", "TASTEN", "NESTER", "TESTEN", "ERNST", "WARTENS"],
  "optimal": ["STRASSENRENNEN", "WASSERSTRASSE", "RASTSTAETTEN", "WESTERNSTARS", "WARNEST", "WARTENS", "ENTERTASTE"],
  "details": { "minutes": 7, "events": "MAMARADAMARAMAMADARADAMA" }
}
```

The date is the round’s original Berlin day. The seven distinct uppercase
A–Z letters are sorted. Each answer uses only those letters, includes the
center and has at least four letters. Replay the unique answers in order,
accepting the sender’s dictionary decisions. Four-letter words score one
point. Using all seven letters exactly once scores ten points and counts as
an isogram. Other words score their length. Keep every point. Only the last
answer may bring the score to 80 or above.

Replay `optimal` separately from zero under the same rules. Each list has
at most 80 words. A word can occur once in each, as WARTENS does here. The
writer selects words by descending points, then prefers isograms at equal
points, then sorts ties A–Z. Preserve that order. In this example the first
six words earn 14 + 13 + 12 + 12 + 10 + 10 = 71 points. ENTERTASTE brings
the total to 81 with seven words and two isograms, WARNEST and WARTENS.

To check version 2, take the distinct words from both lists on this ticket
alone. Apply the writer’s ordering and stop as soon as the total reaches 80.
Reject the ticket unless that sequence matches `optimal` word for word. Even
two tied lists can contain enough different high-scoring words to make a
stronger finish. The player’s answers stay in discovery order and can earn
a perfect round with different words. Without the original dictionary the
reader cannot prove membership or global optimality. Never use another
ticket or a new dictionary for this check.

The required `details` field describes the player alone and has three forms.

- With `events`, each A consumes the next answer. M means shuffle, D means
  duplicate and R means rejected word. D requires a previous answer. The
  sequence ends with the winning A.
- If the exact sequence cannot fit, use totals. For this example the field
  becomes `{"minutes":7,"counts":{"shuffles":6,"duplicates":3,"rejected":3}}`.
  Zero is a recorded count. The order is unknown.
- With `null`, playing time and all counts are unknown.

Minutes are rounded once from total visible playing time and have a minimum
of one. Counts are nonnegative integers. The reader accepts up to 4,096
Base64 characters and 65,536 bytes of decompressed JSON. The writer also
checks whether the entire URL fits the 1,273-byte QR limit. Switch to totals
only in the shared copy when necessary, keeping minutes, the board and both
complete lists. If that still cannot fit, report a sharing failure.

See [the record and reader](../rules/spielzettel.ts) and
[the worked example](../tests/spielzettel.ts).

## Rehearse a fictional family recap

Expect Ada, Ben, Cleo and Dana for 30 March 2026, AENRSTW, center S.
Use the [synthetic records](../tests/spielzettel.ts) offline. From the
checkout, check the records and both comparisons with Node.js 24.

```sh
node --test --test-name-pattern 'family recap' tests/unit/spielzettel.test.ts
```

Walk through the messages in order. Check what the group can hear after
each step.

1. Ada submits the worked example (`comparisonSpielzettel`). Ben submits
   `olderDictionarySpielzettel` twice. Cleo submits Ben’s same sequence
   of answers on a version 1 ticket with `details: null` and no `optimal`.
   Count three players. Dana has yet to reply.
2. Ada uncovers the example privately. Midnight passes. The group still
   hears only **Zwischenstand** — “Ben und Cleo führen mit je 8 Wörtern,
   87 Punkten und 2 Isogrammen. Ada hat 12 Wörter, 80 Punkte und 1 Isogramm.
   Dana fehlt noch.”
3. Dana explicitly sits out this puzzle. At the **Endstand**, Ben and Cleo
   each earn one win. Ada alone earns the exact-80 trophy. Nobody played
   STRASSENRENNEN, so nobody gets credit for finding it.
4. Read out Ada’s complete `optimal` list above. Its seven words, 81 points
   and two isograms beat Ben’s eight-word example despite his higher score.
   In this scenario Ben’s older dictionary lacked STRASSENRENNEN. His
   eight words matched all three figures on his ticket, so he played perfectly.
   Cleo’s benchmark stays unknown. Check that the reveal changes no wins,
   trophies or answer lists.
