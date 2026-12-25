# Spielzettel version 1

A scan opens the static game at `/?runde=1#z=…`. The fragment after `#z=` is
unpadded URL-safe Base64 of a gzip-compressed UTF-8 JSON object. A reader can
reverse those steps offline. Anyone with the picture or link can recover the
answers. The link makes no claim about who played.

## Reading a round offline as Roswitha

Read the QR from the PNG locally and keep the link as data. There is no
need to visit it or download a word list. Check the route version and
decode the fragment as described above. Apply the limits and scoring
rules below. If the picture is unreadable, ask for the original PNG.

Use the original Berlin day, sorted letters and center to group results.
Count a repeat from the same player with the same ordered answers once.
Another player with identical answers counts separately. Ask when the
player is unclear. Keep older games and their standings separate.
Stay spoiler-free until the family is ready to see the words.

Tell the story using only recorded details. With totals alone, describe
how often something happened and leave its timing unknown. Missing details
do not establish a zero. Playing time never affects standings.

## Worked example

This is the 80-point result from 30 March 2026.

```json
{
  "v": 1,
  "date": "2026-03-30",
  "letters": "AENRSTW",
  "center": "S",
  "answers": ["WASSER", "STERNWARTE", "STRASSEN", "TASSEN", "WESEN", "WESTEN", "STERNE", "TASTEN", "NESTER", "TESTEN", "ERNST", "WARTENS"],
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

The required `details` field has three forms.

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
checks whether the entire URL fits the QR. Switch to totals only in the
shared copy, keeping the board and every answer.

See [the record and reader](../rules/spielzettel.ts) and
[the worked example](../tests/spielzettel.ts).
