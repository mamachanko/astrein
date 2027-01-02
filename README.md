# Astrein

[Astrein](https://astrein.maxbrauer.com) is a daily German word game. Use seven
letters to reach 80 points in as few words as possible. The public link
opens today’s puzzle without signing in. Tap the title for help, the Berlin
date, the word list credits and the [version](docs/publishing.md#which-version-is-running).
Saved results stay in this browser.

## Share a result

After finishing, tap the share icon under your result. For a past result,
tap the title, open **Deine Ergebnisse**, choose the date and tap the same
icon. One tap opens the system share sheet with the **Spielzettel**, even
offline. The sheet shows the picture before you send it. Cancelling leaves
the result as it was. If the browser cannot share files or sharing fails,
the game downloads the PNG and shows it under the icon. Attach the download
yourself, or press and hold the picture to save it.

If the game warns that it couldn't save your result, share it before leaving
the finish screen. You can still save the picture.

Scanning the QR opens a read-only result with the optimum covered.
**Gespielte Wörter** reveals the answers in order. **Optimale Lösung**
reveals one optimal example and its totals. Close it to cover the totals
again. **Spielverlauf** holds the round details. Older tickets have
**Wörter zeigen** and no example.
Looking at a result leaves your own game untouched.
**Anyone with the picture can recover the words and recorded round details.**
See [how Roswitha reads a Spielzettel offline](docs/spielzettel.md).

## From a clean checkout

Use Git, Node.js 24 and npm 11. The tested versions are Node 24.24.0
(`.node-version`) and npm 11.21.3 (`package.json`). Use the committed lockfile
with `npm ci`, just as CI does.

```sh
git clone https://github.com/mamachanko/astrein.git
cd astrein
npm ci
npm run dev
```

Open the Local URL that Vite prints. Stop the server with Ctrl+C.

For a **production preview on a phone**, run `npm run preview`. This builds
the site and serves only `dist/`. On the same trusted Wi-Fi, open the printed
Network URL on the phone. Allow local network access if prompted. The last
line of the help says **Testversion** and names the commit. Stop the
server when done. If there is no Network URL, check that the computer is
connected to the LAN and that the network allows devices to reach one another.

### Play the daily game

Development and production previews use the same verified corpus in
this checkout. Restart the dev server after changing the corpus. Devices
with the same ordered pool draw the same board for a Berlin date. A device
with an older download can draw a different board. Once you start playing,
the board and solution list stay the same through updates. Compare results
by date, sorted letters and center, as described in the
[family standings](GLOSSARY.md#family-standings).

On **localhost** or HTTPS, tap the title and wait for **Offline spielbar**.
Close the browser, stop the server and reopen the same URL in the same profile.
You can play new dates offline as long as the browser retains the files.
Reconnect or reload to retry an interrupted update. A phone using a plain
HTTP Network URL can play online only.

### Rehearse a fixed or invented round

Run `npm run preview:round` and open the printed URL on your computer or
phone. Tap the title for help. This rehearsal uses a small hand-written
word list, with S required. Reload to start over.

For a reproducible finish, enter WASSER, STERNWARTE, STRASSEN, RASEN,
TASSEN, WESEN, WESTEN, STERNE, TASTEN, NESTER, TESTEN and ERNST. From
75 points, STERN finishes at 80 and WARTENS finishes at 85.

For today's puzzle from the [rehearsal pool](web/round/test-data.ts),
append `/?daily` to the same server address. The title opens help with
the Berlin puzzle date and required letter. After finishing, open help
again to check the available points and every solution in A–Z order.
The daily preview saves progress in this browser. Reload on the same
Berlin date to resume or see the result. If you play past midnight,
finish the old puzzle or tap **Heute** to move on. Reloading or returning
from another app after midnight opens today's puzzle.

In `/?daily`, [share a result](#share-a-result) as on the public site.
The QR points back to the preview, so use a server address the receiving
phone can reach. Keep rehearsal results separate from public games.

The [draw rule](docs/daily-draw.md) and [worked examples](tests/daily-examples.ts)
also run in Node.js. Both rehearsals use hand-written examples.

The rehearsal builds into `dist-round/`. Only the production game from
`dist/` is uploaded to Pages. The title, control icons and
lettering on tiles, in the draft and in feedback messages adapt the repository’s
[MIT-licensed round reference](https://github.com/mamachanko/astrein/tree/55af11248c4a47c31abfec97048b41d1da8a8269/round)
under the existing [copyright notice and license](LICENSE). The share icon
adapts the
[sharing prototype](https://github.com/mamachanko/astrein/tree/d3020631472bd566f5ea314ec7700bfe5c86aaec/sharing)
under the same license. Other text uses system fonts.

Tap Roswitha for a reply or tap her bubble to dismiss it. When the bubble
offers a new version, a tap reloads the game instead. The portrait, replies
and transition come from the
[Roswitha study](https://github.com/mamachanko/astrein/blob/d13bacbc89487638276ce39e65a84a3b2f136fb2/roswitha/roswitha.prototype.html).
The self-contained [SVG](web/round/roswitha.svg) includes the study’s
[MIT copyright and permission notice](LICENSE).
The header and favicon share that SVG. After changing it, run
`sh tools/icons.sh` with librsvg’s `rsvg-convert` to refresh the
[home-screen PNGs](web/icons/) under the same license.

## Check a change

The synthetic corpus checks use `zip` and `unzip`. Install headless Chromium
and WebKit once and again after Playwright upgrades.
On Linux, add `--with-deps` to install the system libraries too. Stop any
running preview first. The last two commands exercise the existing build,
so rebuild after changes or switching commits.

```sh
npx playwright install chromium webkit --only-shell
npm run lint
npm run typecheck
npm run test:unit
npm run corpus:refresh -- --check
npm run build
npm run test:integration
npm run test:e2e
```

Playwright serves the existing production build on 127.0.0.1:4173 and builds
and serves the local rehearsal on 127.0.0.1:4174. The live checks play the
real daily game and skip the local rehearsal and simulated updates.
The HTTP to HTTPS redirect test runs only against Pages.

To repeat a deployment check, check out the deployed commit in a clone with
the full history and run

```sh
ASTREIN_ROLLOUT=1 npm run build
ASTREIN_LIVE=1 npm run test:e2e
```

Without `ASTREIN_ROLLOUT=1` the build is a
[Testversion](docs/publishing.md#which-version-is-running) and its manifest
differs from the live one.

### Supplementary iPhone and Signal check

1. Use a trusted HTTPS preview reachable from both devices. Finish a
   synthetic daily round in Safari. Note the date, both sets of totals,
   both word lists in order and the round details. Leave a different
   game with an accepted answer and a partial word on the receiving device.
2. Tap the share icon once. VoiceOver reads it as **Ergebnis teilen**. Check
   that the share sheet opens at once with one picture. Cancel, check that
   the result looks unchanged and tap again. Use Signal’s Note to Self or a
   private test conversation. Check that one picture arrives, that it shows
   the date and player totals only and that both are legible at chat size.
3. Scan the received image with the other phone. Check that the optimum
   is covered and both lists are closed. Open the played list alone, then
   both. Compare the words, points, totals and details with the finish.
   Close the example and check that its totals disappear. Choose **Zum
   eigenen Spiel** and check the draft, score and history.
4. Open the scan afresh and reveal the example first. The played list
   should stay closed. Try [reading the received file offline](docs/spielzettel.md#reading-a-round-offline-as-roswitha).
   If a compressed copy fails to scan, try the original PNG as a file.
5. After a dictionary update, go offline on the sender and save another
   picture from **Deine Ergebnisse**. Check that it carries the original
   lists and details. Reconnect before sending through Signal.

## Where things go

- `web/` contains the Vite entry page, vanilla TypeScript and CSS.
  `web/round/` contains the shared game, with `rehearsal.ts` and
  `test-data.ts` reserved for the separate local preview.
- Keep shared rules in `rules/` independent of browser and Node APIs.
  Node corpus tools live in `tools/corpus/`.
  See the [glossary](GLOSSARY.md) for shared terms.
- `tests/unit/` checks game rules and indexing behavior. `tests/integration/`
  checks the corpus tools, complete static build and recovery safeguards.
  `tests/browser/` exercises a fresh browser and direct HTTP requests.

The repository and site are public. Keep local credentials, family data,
archives, prototypes and experimental inputs outside the checkout. Review
staged files before pushing. Only `dist/` is uploaded to Pages. Vite's bulk
public-directory copy is disabled. Treat browser imports and `VITE_*`
variables as public. Never put secrets in them.

See [publishing and troubleshooting](docs/publishing.md) for checks, branch
protection, domain setup and recovery.

## Which words and puzzles count?

The game uses the [inclusive selection](corpus/README.md#prepare-the-inclusive-selection).
One accepted reading keeps a spelling playable. Bare participles and
uncertain words stay in the game. For [nouns](corpus/README.md#noun-families),
the singular and ordinary plural both count. An extra *n* for the dative
plural needs another reading to qualify. Where dictionaries have no entry, a
[complete adjective family](corpus/README.md#adjective-families) can rule
out a form ending in *-em*. Other endings need individual family review.
Every new daily puzzle has at least one isogram supported as an ordinary
nominative noun, infinitive or base adjective. Every playable isogram earns
ten points.

The [daily draw](docs/daily-draw.md) still requires 160 points from common
words and five very common short words for the chosen center. The
[spoiler-free comparison](docs/corpus-impact.md) shows what changes with
each trim and the isogram requirement. To try different
[minimums](corpus/eligibility.json), keep the frequency checksum and
[repeat the comparison offline](corpus/README.md#regenerate-and-review).
Changing the settings requires a new review before a build can succeed.

## Add a word or refresh the German corpus

For a single spelling, follow [Add a word](corpus/README.md#add-a-word).
Community words count as answers on matching boards. The daily draw
still uses the same reviewed puzzle pool.

`npm run corpus:refresh` rebuilds the untrimmed source list and base credits
offline. Changes to these sources require a
[selection review](corpus/README.md#regenerate-and-review).
Ordinary builds need no private data.

The code is [MIT licensed](LICENSE). The selected database is available
under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
Keep both the [word list notices](corpus/CREDITS.txt) and
[selection credits](tools/corpus/notices.ts). See the
[source review](corpus/SOURCES.md#release-selection) for details.
