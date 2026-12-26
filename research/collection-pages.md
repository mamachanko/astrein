# Which layouts can GitHub Pages publish and restore?

**Pages replaces one site per deployment.** GitHub allows [one project site per repository][sites]. The [deployment API][api] takes an artifact from that repository and has no directory target.

**Assumptions.** The examples use public sites owned by `mamachanko`. `spiele.maxbrauer.com` and `zwei` are placeholders. I did not check whether the user site or example hosts are available.

## A front page and two games

| Visitor addresses | Publishing repositories | What rolls back |
| --- | --- | --- |
| `spiele.maxbrauer.com/`, `/astrein/` and `/zwei/` | **One.** Publish a [root entry page][entry] and [a directory][files] with its own `index.html` for each game. | [All three together][api]. Reverting just Astrein requires a new combined artifact retaining the other two versions. |
| Same paths, independent releases | **Three.** The [user site][sites] in `mamachanko.github.io` takes the custom domain. Public projects at `mamachanko.github.io/<repo>/` [inherit the host at `/<repo>/`][inherit] unless they set their own domain. | [Each site separately][api]. Inheritance affects other public projects too. [Astrein’s own domain][domain] overrides it. |
| Sibling hosts `spiele`, `astrein` and `zwei` under `maxbrauer.com` | **Three.** Each repository has a [distinct custom domain][setting]. The front page links directly to the game roots. | [Each site separately][api]. [Astrein][game] keeps its bookmarks and QR destinations. |

The [account’s single user site][sites] provides [repository-name routing][inherit]. Serving independent sites at arbitrary paths under a project’s own domain would require a proxy in front of [static Pages hosting][static] or another host.

For each custom subdomain, GitHub [recommends verification][verify]. [Save the host in Pages before pointing its DNS CNAME][dns] to `mamachanko.github.io` without a path. [Custom workflows ignore `CNAME` files][dns]. [DNS checks and certificate issuance][tls] precede HTTPS enforcement. [Inherited paths][inherit] share one host.

## Source can live separately

[Actions can combine multiple repositories][checkout] into one site. One source repository can also feed three sites and publish one of them. Each publisher can [check out a source commit][ref], build its part and [deploy its own artifact][workflow]. Each site needs its own recovery process linking source commits to deployment runs. [Astrein currently looks up both in one repository][lookup].

Each publisher can [run manually][manual]. [Automated dispatch][dispatch] needs Actions write access to the target. The [default token][token] covers only its own repository. [Private source elsewhere][private] needs separate read access.

## How Astrein recovers today

- [Publication][publish] tests one `dist/` artifact and requests 30 days’ retention. Only a [passing build at the tip of `main`][deploy] deploys. A [failed live check][live] can leave the new game online.
- [Manual restore][restore] queues alongside publication on `main`. It needs the retained artifacts for the live build and an older verified commit on `main`’s first-parent history. It [checks hashes and rehearses offline play with saved rounds][rehearse], then [rechecks production and `main`, republishes the older files and tests live][redeploy]. Expiry or incompatible changes [stop recovery][repair].
- [Asset URLs][base] and [worker registration][worker] are relative. Moving under `/astrein/` still affects [root-based live checks][checks] and recovery’s assumptions about [the host][host] and [one complete game per artifact][stage].

## Bookmarks and Spielzettel

A [Spielzettel scan][slip] opens `https://astrein.maxbrauer.com/?runde=1#z=…`. The [query selects the reader][route], which [decodes the fragment][reader] to show a [read-only result][readOnly]. New codes use the [current page][print], so longer paths can [force totals instead of the full event sequence][capacity].

If Astrein moves, bookmarks and scans still need the old HTTPS host. A [separate Pages site][domains] at that address could [forward visitors][replace] to the new game path with both query and fragment. An external HTTP redirect can keep `?runde=1` and omit the fragment from `Location`. The [server never receives the fragment][fragment] and the [browser then carries it across][redirect].

[sites]: https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages#types-of-github-pages-sites
[api]: https://docs.github.com/en/rest/pages/pages#create-a-github-pages-deployment--parameters
[entry]: https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site#creating-your-site
[files]: https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site#next-steps
[inherit]: https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/about-custom-domains-and-github-pages#using-a-custom-domain-across-multiple-repositories
[domain]: https://github.com/mamachanko/astrein/blob/41f4813f92612be5845042351904e200e7a27728/docs/publishing.md?plain=1#L52-L65
[setting]: https://docs.github.com/en/rest/pages/pages#update-information-about-a-github-pages-site
[game]: https://astrein.maxbrauer.com/
[static]: https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site#static-site-generators
[verify]: https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site#about-custom-domain-configuration
[dns]: https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site#configuring-a-subdomain
[tls]: https://docs.github.com/en/pages/getting-started-with-github-pages/securing-your-github-pages-site-with-https#troubleshooting-certificate-provisioning-certificate-not-yet-created-error
[checkout]: https://github.com/actions/checkout#checkout-multiple-repos-side-by-side
[ref]: https://github.com/actions/checkout/blob/main/action.yml#L3-L11
[workflow]: https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages#deploying-github-pages-artifacts
[lookup]: https://github.com/mamachanko/astrein/blob/41f4813f92612be5845042351904e200e7a27728/tools/restore.ts#L60-L79
[manual]: https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow
[dispatch]: https://docs.github.com/en/rest/actions/workflows#create-a-workflow-dispatch-event
[token]: https://docs.github.com/en/actions/concepts/security/github_token#about-the-github_token
[private]: https://github.com/actions/checkout#checkout-multiple-repos-private
[publish]: https://github.com/mamachanko/astrein/blob/41f4813f92612be5845042351904e200e7a27728/.github/workflows/site.yml#L41-L77
[deploy]: https://github.com/mamachanko/astrein/blob/41f4813f92612be5845042351904e200e7a27728/.github/workflows/site.yml#L79-L122
[live]: https://github.com/mamachanko/astrein/blob/41f4813f92612be5845042351904e200e7a27728/docs/publishing.md?plain=1#L67-L87
[restore]: https://github.com/mamachanko/astrein/blob/41f4813f92612be5845042351904e200e7a27728/docs/restore.md?plain=1#L17-L34
[rehearse]: https://github.com/mamachanko/astrein/blob/41f4813f92612be5845042351904e200e7a27728/docs/restore.md?plain=1#L36-L51
[redeploy]: https://github.com/mamachanko/astrein/blob/41f4813f92612be5845042351904e200e7a27728/.github/workflows/restore.yml#L85-L132
[repair]: https://github.com/mamachanko/astrein/blob/41f4813f92612be5845042351904e200e7a27728/docs/restore.md?plain=1#L83-L97
[base]: https://github.com/mamachanko/astrein/blob/41f4813f92612be5845042351904e200e7a27728/vite.config.ts#L37-L47
[worker]: https://github.com/mamachanko/astrein/blob/41f4813f92612be5845042351904e200e7a27728/web/round/offline.ts#L11-L15
[checks]: https://github.com/mamachanko/astrein/blob/41f4813f92612be5845042351904e200e7a27728/tests/browser/open.spec.ts#L57-L79
[host]: https://github.com/mamachanko/astrein/blob/41f4813f92612be5845042351904e200e7a27728/tools/restore.ts#L120-L144
[stage]: https://github.com/mamachanko/astrein/blob/41f4813f92612be5845042351904e200e7a27728/tools/restore.ts#L146-L193
[slip]: https://github.com/mamachanko/astrein/blob/41f4813f92612be5845042351904e200e7a27728/docs/spielzettel.md?plain=1#L1-L14
[route]: https://github.com/mamachanko/astrein/blob/41f4813f92612be5845042351904e200e7a27728/web/start.ts#L1-L7
[reader]: https://github.com/mamachanko/astrein/blob/41f4813f92612be5845042351904e200e7a27728/web/round/shared.ts#L27-L47
[readOnly]: https://github.com/mamachanko/astrein/blob/41f4813f92612be5845042351904e200e7a27728/tests/browser/spielzettel.spec.ts#L10-L77
[print]: https://github.com/mamachanko/astrein/blob/41f4813f92612be5845042351904e200e7a27728/web/round/print.ts#L69-L81
[capacity]: https://github.com/mamachanko/astrein/blob/41f4813f92612be5845042351904e200e7a27728/tests/unit/spielzettel-url.test.ts#L20-L60
[domains]: https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/troubleshooting-custom-domains-and-github-pages#cname-errors
[replace]: https://html.spec.whatwg.org/multipage/nav-history-apis.html#dom-location-replace
[fragment]: https://www.rfc-editor.org/rfc/rfc3986.html#section-3.5
[redirect]: https://www.rfc-editor.org/rfc/rfc9110.html#section-10.2.2
