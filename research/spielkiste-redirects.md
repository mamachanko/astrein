# Spielkiste redirects and old Spielzettel

[Can GitHub Pages and Namecheap keep Spielkiste’s redirects and old QR codes working?](https://github.com/mamachanko/astrein/issues/190) · 2 January 2027 · [source reviewed](https://github.com/mamachanko/astrein/tree/9b0d08d931495b3b209ad28ff1aed3cb775738c4)

**Yes, with browser redirects.** [Pages serves static files and allows one project site per repository](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages).
Its [custom domain and automatic www pairing](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/troubleshooting-custom-domains-and-github-pages)
cannot cover three sibling names. A Pages-only layout uses three publishing repositories. The example below keeps the existing site attached to its domain. The choice of where to keep the game sources and what to rename remains open.

| Host under `maxbrauer.com` | What to publish |
| --- | --- |
| `spielkiste` | One new site with the front page at `/`, the complete [relative build](../vite.config.ts) at `/astrein/` and other games in sibling directories. |
| `spiele` | A second new site forwarding to `https://spielkiste.maxbrauer.com/`. |
| `astrein` | Keep the current repository and domain. Replace the root game with the routing page below and retain a worker update. |

Give both forwarding sites an index and a [custom 404 page](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-custom-404-page-for-your-github-pages-site)
for stray paths. Include a visible link. These return HTML (200 or 404). For actual
HTTP redirects, use a TLS-capable host with routing rules for the two aliases.

## DNS and HTTPS

Both [Namecheap BasicDNS](https://www.namecheap.com/support/knowledgebase/article.aspx/923/10/what-is-your-basicdns/)
authorities answered identically. Repeat `dig @dns1.registrar-servers.com astrein.maxbrauer.com CNAME +norecurse`
for each host and `dns2.registrar-servers.com`. Only `astrein` pointed to
`mamachanko.github.io.`. Both new names returned NXDOMAIN.
The [Pages API](https://api.github.com/repos/mamachanko/astrein/pages) reported an approved
certificate and HTTPS enforcement. HTTP redirected with 301 and [HTTPS](https://astrein.maxbrauer.com/) returned 200.

1. [Verify ownership](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/verifying-your-custom-domain-for-github-pages)
   with GitHub’s TXT challenge for the apex or each new name. Retain the records.
2. [Save each custom domain in Pages before pointing DNS](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site#configuring-a-subdomain).
   Actions ignores a CNAME file. In Namecheap Advanced DNS add CNAME hosts
   `spielkiste` and `spiele`, each targeting `mamachanko.github.io.` without a path.
   Keep `astrein` unchanged. Allow for propagation and certificate issuance, then enforce HTTPS and test all three names.
3. Skip Namecheap URL Redirect. [HTTPS requires certificates at both ends](https://www.namecheap.com/support/knowledgebase/article.aspx/385/2237/how-to-set-up-a-url-redirect-for-a-domain/).
   [Passing query parameters](https://www.namecheap.com/support/knowledgebase/article.aspx/10043/2237/url-redirect-with-parameters/)
   gives no documented way to select a different destination by round.

## Preserve both scans

On the old Astrein index use [location.replace](https://developer.mozilla.org/en-US/docs/Web/API/Location/replace)
with a fixed destination. Ordinary visits go home.

```js
const home = "https://spielkiste.maxbrauer.com/";
const { search, hash } = location;
location.replace(search === "?runde=1" || search === "?runde=2"
  ? home + "astrein/" + search + hash
  : home);
```

The [shipped links](../docs/spielzettel.md) become `/astrein/?runde=1#z=…` and
`/astrein/?runde=2#z=…`. The [reader](../web/round/shared.ts#L45-L60) checks the version against the payload.
Keep the fragment opaque. [Servers never receive it](https://developer.mozilla.org/en-US/docs/Web/URI/Reference/Fragment).
For a 3xx, explicitly preserve the query and omit the fragment from
`Location` so [the browser inherits it](https://www.rfc-editor.org/rfc/rfc9110.html#section-10.2.2).

## Before switching

The [old worker](../web/round/offline-worker.ts#L117-L148) can serve cached HTML even for scans.
Stage a [pass-through update](https://developer.chrome.com/docs/workbox/remove-buggy-service-workers/)
at the [same URL](../web/round/offline.ts#L17-L20) `/offline-worker.js` with
`skipWaiting()` and no fetch handler. Keep serving it for late returns.
An offline or first controlled visit can still show the old game until an online update and revisit.
[Scope the new worker](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerContainer/register) to `/astrein/`.
[Saved rounds](../web/round/results.ts) stay on the [old origin](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage).

In Chromium and WebKit, ordinary visits to both forwarding sites reached the front page in a local simulation. We generated and scanned PNGs with the [first printer](https://github.com/mamachanko/astrein/blob/3b3a6f2/web/round/print.ts) and the [current printer](../web/round/print.ts), using [invented results](../tests/spielzettel.ts) at both `/` and `/index.html`. All 12 scans opened a read-only result under `/astrein/`, preserved the complete record and linked back to that game. The test intercepted requests locally, used the rehearsal build and disabled service workers. The new prefix costs 11 bytes
against the 1,273-byte limit for newly generated QR codes. Before replacing the old game,
test [PNG scans](../tests/browser/sharing.spec.ts) including capacity limits, both result views,
ordinary visits, subpath assets and offline play in clean and [previously controlled browsers](../tests/browser/offline.spec.ts).
Check TLS and HTTP upgrades separately. No new certificates, live redirects or worker upgrades were tested.
