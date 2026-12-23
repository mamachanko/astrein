# Astrein

[Astrein](https://astrein.maxbrauer.com) is a daily German word game. Use seven
letters to reach 80 points in as few words as possible. The opening page
introduces the game while play is in development.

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

Playwright starts its own production preview on 127.0.0.1:4173. The HTTP to
HTTPS redirect test runs only against Pages. To repeat a deployment check,
check out the deployed commit, build it and run `ASTREIN_LIVE=1 npm run test:e2e`.

## Where things go

- `web/` contains the Vite entry page, vanilla TypeScript and CSS. The
  wordmark adapts [the round reference](https://github.com/mamachanko/astrein/tree/55af11248c4a47c31abfec97048b41d1da8a8269/round).
- Keep future shared rules in `rules/` independent of browser and Node APIs.
  Add Node corpus tooling in `tools/corpus/` and the decoder in `cli/` as
  those features arrive. See the [glossary](GLOSSARY.md) for shared terms.
- `tests/unit/` checks indexing behavior, `tests/integration/` inspects the
  built HTML and `tests/browser/` exercises a fresh browser and direct HTTP requests.

The repository and site are public. Keep local credentials, family data,
archives, prototypes and experimental inputs outside the checkout. Review
staged files before pushing. Only `dist/` is uploaded to Pages. Vite's bulk
public-directory copy is disabled. Treat browser imports and `VITE_*`
variables as public. Never put secrets in them.

See [publishing and troubleshooting](docs/publishing.md) for checks, branch
protection, domain setup and recovery.

## Refresh the example corpus

Run `npm run corpus:refresh` to rebuild the invented examples and see which
spellings changed. See [corpus maintenance](corpus/README.md) for adding a
word, reviewing source credits and reproducing the CI check.
