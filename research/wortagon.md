# How a Wortagon round works

**Reach at least 80 points in as few accepted words as possible.** The daily *Top-Score* is the minimum number of words that can do it. A finish in nine words against a minimum of seven earns **+2**, meaning two words over the optimum. The [tutorial][play] and [statistics][stats] settle the ambiguity in the [publisher’s overview][overview], which describes finding as many words as possible.

## What counts

- Each day has a numbered puzzle with seven letters. Every word must include the center letter. Letters can repeat freely. Shuffling rearranges only the outer six. Players can type or tap, submit, and review their finds newest first, alphabetically or by points. [Tutorial][play] · [Browser client][client]
- The [rules][help] specify German nouns in the nominative, including plurals, and verbs in the infinitive. They exclude proper names, insults and regional terms. The publisher acknowledges gaps in its dictionary. The [client][client] accepts 4–20 letters, checks the puzzle’s answer list and rejects repeats. Rejected guesses cost neither points nor words.

| Accepted word | Points |
| --- | ---: |
| Four letters | 1 |
| Five or more letters, except the case below | Word length |
| All seven letters exactly once (an *Isogramm*) | 10 total |

Every puzzle guarantees at least one isogram. The [FAQ][help] says ten **extra** points, and the [tutorial][play] omits the once-only condition. The [client’s scoring function][client] awards ten **total** for seven distinct letters. An eight-letter word covering all seven scores eight. Finding an isogram is optional.

## Finishing and sharing

- **During play**, the client saves accepted words by date in the browser. The [statistics view][stats] shows the live word count and hides the minimum until completion. An unfinished puzzle can be resumed. [Client][client]
- **At the first total of 80 or more**, the client keeps the full sum, disables further entries and opens statistics. The finished board reveals the designated isogram and counts down to local midnight. Results are grouped by distance from the minimum, from a perfect match through +5 and then 6+. [Client][client] · [Statistics][stats]
- **Sharing** is available from the finished board and statistics. The client offers device sharing or clipboard copy. The text includes the puzzle number, actual points, word count, optional Top-Score marker and isogram count, a letter diagram and the game address and name. The six outer letters are shuffled when composing the message, so a repeat share can look different. It carries neither the answers nor their discovery order. [Client][client]
- **Earlier puzzles** require a free account in the [archive][help]. For solved puzzles, the [client][client] displays the player’s words and relevant top-scoring answers and offers copy or supported sharing again.

## Implication for Astrein

If Astrein adopts this objective, a valid short answer can hurt a competitive result. At 75 points, a five-letter word finishes immediately. Playing a four-letter word first leaves the player at 76 and costs another submission.

Two players can reach the same total with the same words in different orders. Wortagon shares the same figures for both. Astrein’s proposed [fingerprint](../GLOSSARY.md) would distinguish those paths.

Checked 2026-12-17 against Tagesspiegel’s public pages and the [browser build][client] linked by the [game][play]. Completion, persistence and sharing are findings from the published client. No signed-in archive, live share or server-side validation was tested.

[play]: https://wortagon.tagesspiegel.de/
[stats]: https://wortagon.tagesspiegel.de/statistiken
[help]: https://wortagon.tagesspiegel.de/hilfe
[overview]: https://www.tagesspiegel.de/gesellschaft/panorama/spelling-bee-auf-deutsch-jetzt-wortagon-beim-tagesspiegel-spielen-12321086.html
[client]: https://fls-a0872a18-c2ae-4c39-b59f-2b63c3ad4de4.laravel.cloud/019c1c20-2e3e-723a-b1d7-63876d0e29f4/assets/app-CQUdbSLQ.js
