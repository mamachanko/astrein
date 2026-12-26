# Astrein

[Astrein](https://astrein.maxbrauer.com) is a daily German word game. Use seven
letters to reach 80 points in as few words as possible. The public link
opens today’s puzzle without signing in. Tap the title for help, the Berlin
date, the edition number and the word list credits. Saved results stay
in this browser.

## Share a result

After finishing, tap **Ergebnis teilen**. For a past result, tap the
title, open **Deine Ergebnisse**, choose the date and tap the share icon.
You can review and copy a saved result offline.

**Kopieren** and **Teilen** use the same text. If system sharing is
unavailable, use the copy button. If clipboard access fails, copy the
selected text manually. The link opens today's puzzle. The message keeps
the original Berlin date and score. The fingerprint hides spoilers, but
anyone can [recover the words](#decode-a-share-without-a-checkout).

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
Network URL on the phone. Allow local network access if prompted. Stop the
server when done. If there is no Network URL, check that the computer is
connected to the LAN and that the network allows devices to reach one another.

### Play the daily game

The production preview uses the verified corpus in this checkout, numbered
0 locally. Pages uses the [archived editions](docs/editions.md) and their
assigned numbers. A new corpus first becomes eligible on the Berlin date
after it merges. The browser keeps an open game on its original edition.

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

For today's puzzle from the [test edition](web/round/test-edition.ts),
append `/?daily` to the same server address. The title opens help with
the Berlin puzzle date and required letter. After finishing, open help
again to check the available points and every solution in A–Z order.
The daily preview saves progress in this browser. Reload on the same
Berlin date to resume or see the result. If you play past midnight,
finish the old puzzle or tap **Heute** to move on. Reloading or returning
from another app after midnight opens today's puzzle.

In `/?daily`, [share a result](#share-a-result) as on the public site.
The link opens the public game. Use the [local decoder](#decode-a-share-locally)
with the matching test edition to read the rehearsal message. Keep preview
results separate from public games because local edition numbers can differ.

The [draw rule](docs/daily-draw.md) and [worked examples](tests/daily-examples.ts)
also run in Node.js. Both rehearsals use hand-written examples.

The rehearsal builds into `dist-round/`. Only the production game from
`dist/` is uploaded to Pages. The title, control icons and
lettering on tiles, in the draft and in feedback messages adapt the repository’s
[MIT-licensed round reference](https://github.com/mamachanko/astrein/tree/55af11248c4a47c31abfec97048b41d1da8a8269/round)
under the existing [copyright notice and license](LICENSE). The message
layout and copy and share artwork adapt the
[sharing prototype](https://github.com/mamachanko/astrein/tree/d3020631472bd566f5ea314ec7700bfe5c86aaec/sharing)
under the same license. Other text uses system fonts.

Tap Roswitha for a reply or tap her bubble to dismiss it. The portrait,
replies and transition come from the
[Roswitha study](https://github.com/mamachanko/astrein/blob/d13bacbc89487638276ce39e65a84a3b2f136fb2/roswitha/roswitha.prototype.html).
The self-contained [SVG](web/round/roswitha.svg) includes the study’s
[MIT copyright and permission notice](LICENSE).
The header and favicon share that SVG. After changing it, run
`sh tools/icons.sh` with librsvg’s `rsvg-convert` to refresh the
[home-screen PNGs](web/icons/) under the same license.

## Check a change

Install headless Chromium and WebKit once and again after Playwright upgrades.
On Linux, add `--with-deps` to install the system libraries too. Stop any
running preview first. The last two commands exercise the existing build,
so rebuild after changes or switching commits.

```sh
npx playwright install chromium webkit --only-shell
npm run lint
npm run typecheck
npm run test:unit
npm run build
npm run test:integration
npm run test:e2e
```

Playwright serves the existing production build on 127.0.0.1:4173 and builds
and serves the local rehearsal on 127.0.0.1:4174. The live checks play the
real daily game and skip the local rehearsal and simulated updates.
The HTTP to HTTPS redirect test runs only against Pages. To repeat a
deployment check, check out the deployed commit, build it and run
`ASTREIN_LIVE=1 npm run test:e2e`.

## Decode a share without a checkout

Follow the [decoder guide](cli/README.md) to run `astrein decode` with
npx or install it for offline use. Both use a pinned GitHub Release.
The first result from each edition downloads its puzzle data.

### Handoff for Roswitha

Keep the previous game's scores and statistics separate from Astrein.
For example, an old score of 85 points in nine words stays on record
even when the words are unknown. Leave missing answers unknown.

For Astrein, decode the complete message and use its original Berlin
puzzle date and edition. If the same player sends the
[invented 29 March result](cli/README.md#try-it-with-npx) again on
30 March, count it once on 29 March in edition 0. Another player's
identical result counts separately. Ask when the game, player or
result is unclear.

## Decode a share locally

Use Node.js 24 and the [invented edition](tests/fixtures/editions/1.json) to
recover a complete round offline. Both commands print the same JSON.

```sh
ASTREIN_EDITIONS=tests/fixtures/editions node cli/astrein.ts decode <<'SHARE'
https://astrein.maxbrauer.com
30.03.2026
80P · 12W · 1I
🐾

⠁⠂⠁⠁⠁⠁⠁
⠁⠁⠁⠁⠁⠁⠁
⠁⠁⠁⡉⠉⣶⡿
SHARE

ASTREIN_EDITIONS=tests/fixtures/editions node cli/astrein.ts decode \
  --date 2026-03-30 --fingerprint '⠁⠂⠁⠁⠁⠁⠁⠁⠁⠁⠁⠁⠁⠁⠁⠁⠁⡉⠉⣶⡿'
```

See the [decoder guide](cli/README.md) for the local data format, warnings
and errors. A successful decode checks consistency with the supplied date
and edition. It cannot prove who played or detect every edit.

## Where things go

- `web/` contains the Vite entry page, vanilla TypeScript and CSS.
  `web/round/` contains the shared game, with `rehearsal.ts` and the test
  edition reserved for the separate local preview.
- Keep shared rules in `rules/` independent of browser and Node APIs.
  Node corpus tools live in `tools/corpus/` and the decoder lives in `cli/`.
  See the [glossary](GLOSSARY.md) for shared terms.
- `tests/unit/` checks game rules and indexing behavior. `tests/integration/`
  checks the CLIs and built HTML. `tests/browser/` exercises a fresh browser
  and direct HTTP requests.

The repository and site are public. Keep local credentials, family data,
archives, prototypes and experimental inputs outside the checkout. Review
staged files before pushing. Only `dist/` is uploaded to Pages. Vite's bulk
public-directory copy is disabled. Treat browser imports and `VITE_*`
variables as public. Never put secrets in them.

See [publishing and troubleshooting](docs/publishing.md) for checks, branch
protection, domain setup and recovery.

## Tune daily puzzle eligibility

Edit [the two minimums](corpus/eligibility.json) and run `npm run build`.
The defaults require 160 points from common words and five very common
short words for the chosen center. Leave the snapshot checksum alone.
Run `node -p "require('./dist/editions/0.json').pool.length"` to see how
many puzzles qualify locally. The [draw rules](docs/daily-draw.md) explain
what counts. All solution words still count toward the 80-point goal.

## Refresh the German corpus

Run `npm run corpus:refresh` to rebuild the word list and credits offline.
See [corpus maintenance](corpus/README.md) to add a word or review an update.
The [source review](corpus/SOURCES.md) explains the verified subset.
The code is [MIT licensed](LICENSE). The combined corpus is available under
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) with
[these credits](corpus/CREDITS.txt).
