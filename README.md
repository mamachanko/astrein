# Astrein

[Astrein](https://astrein.maxbrauer.com) is a daily German word game. Use seven
letters to reach 80 points in as few words as possible. The public link
opens today’s puzzle without signing in. Tap the title for help, the Berlin
date, the edition number and the word list credits. Results stay on this
device. Public sharing is disabled until the published decoder is verified.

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

After your first daily finish, tap the title and **Deine Ergebnisse**.
Choose a completed date to review the score, answers and fingerprint.
The history stays in this browser and works offline. Close the result
and help to continue your current draft.

In `/?daily`, tap **Ergebnis teilen** after finishing, or the share icon
beside **Deine Ergebnisse** for the selected date. In **Dein Ergebnis**,
the left button copies the message and the right button opens system
sharing where available. If clipboard access fails, copy the selected
text manually. The link opens the public site. Use the
[local decoder](#decode-a-share-locally) with the matching test edition
to read the message. Anyone with that edition can recover the words.

The [draw rule](docs/daily-draw.md) and [worked examples](tests/daily-examples.ts)
also run in Node.js. Both rehearsals use hand-written examples.

The rehearsal builds into `dist-round/`. Only the production game from
`dist/` is uploaded to Pages. The title, control icons and
lettering on tiles and feedback messages adapt the repository’s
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

## Check a change

Install the headless Chromium build once and again after Playwright upgrades.
On Linux, add `--with-deps` to install the system libraries too. Stop any
running preview first. The last two commands exercise the existing build,
so rebuild after changes or switching commits.

```sh
npx playwright install chromium --only-shell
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

## Refresh the German corpus

Run `npm run corpus:refresh` to rebuild the word list and credits offline.
See [corpus maintenance](corpus/README.md) to add a word or review an update.
The [source review](corpus/SOURCES.md) explains the verified subset.
The code is [MIT licensed](LICENSE). The combined corpus is available under
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) with
[these credits](corpus/CREDITS.txt).
