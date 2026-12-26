# What progress can a browser share across game addresses?

[Research question][ticket] for [A home for our family’s puzzles][map] · [Astrein at 41f4813][revision]

**The front page can report the last valid save it can read for this puzzle in this browser.** [Astrein saves locally][save] without identifying players or syncing devices. An empty store cannot prove someone never played. [Writes can fail][writes], [browsers can evict data][eviction] and [profiles can have separate stores][profile].

## Direct play offline

After a complete download, a player opens [Astrein][site] directly while offline, finishes, closes the tab and later opens the front page. Assume the same browser profile, a successful save and the same [Berlin puzzle date][glossary].

| HTTPS addresses | What the front page can learn |
| --- | --- |
| Two paths on `astrein.maxbrauer.com` | It can [read the finish][paths] even if closed throughout play. The same applies to `/` and `/astrein/` on a new host for rounds saved **there**. |
| `spiele.maxbrauer.com` and `astrein.maxbrauer.com` | **Unknown** without a handoff. These siblings are [same-site][sites] but [cross-origin][origins]. Even a visit through the front page gives it [no direct access to the result][read]. |

[Local storage, IndexedDB and Cache Storage][store] use [origin-based keys][keys]. Scripts on either path can [overwrite saves][paths] and [delete named caches][cache], even under separate workers. [Storage events][events] and [BroadcastChannel][channel] stay within the origin.

## What Astrein saves

- **Finished.** [Astrein prioritizes][init] a [validated `astrein.result.YYYY-MM-DD`][result] for [today in Berlin][berlin]. Otherwise [replaying `astrein.daily`][valid] can recover a finish [missing from history][warnings].
- **In progress when saved.** The [daily save][daily] holds the puzzle, answers, draft, events, elapsed time and optional letter order. [Opening the board][restore] can [write a save][edit] before play. Only a [valid unfinished round for today][valid] qualifies. An [untouched round has null elapsed time][init].
- **Unknown.** [Blocked storage][local], [invalid records][result] or yesterday’s result say nothing about today. A [failed write can leave a stale score][warnings]. A [Spielzettel link][shared] carries answers without player identity and [opens a separate view][route].

## What opens offline

[Daily play][prepare] [registers a worker][register] that checks `offline.json` and caches the page, assets and `game.json` in [`astrein-game-v2`][offline]. [Interrupted updates preserve a complete prior download][build]. Tests cover [Chromium restarts][test], [later offline puzzles][tested] and [save failure despite offline readiness][failed].

Scope [defaults to the worker’s directory][start], currently `/`. Under `/astrein/` it would exclude the front page at `/` by default. The [longest matching scope][scope] wins for navigation [within one origin][origin]. A root worker could serve several paths. Astrein needs an [active matching worker][fetch] and [cached files][serve]. A first visit to an unprepared front page can still fail offline.

## Possible handoffs between siblings

[Astrein’s worker messages][register] report offline readiness. The [reviewed game][game] implements none of these progress handoffs.

- **Ask after direct play.** An Astrein iframe could read its own earlier save and [reply with date and status via `postMessage`][message]. [Chrome][chrome] and [WebKit][safari] treat a direct same-site embed differently from cross-site frames that can get separate storage. This depends on [framing permission][frame], [scripts and origin access][sandbox] and [cached resources][serve] if offline. [Check exact origins, sender window and data][check]. No reply means unknown.
- **Report on return.** A [link fragment][fragment] only arrives if the player follows that link. A [popup][popup] needs user action and [messaging][message] needs a live recipient. [Phones can discard background tabs without an exit callback][lifecycle]. Direct play can bypass both routes and leave a stale summary.
- **Share a hint during play.** A [parent-domain cookie][cookie] could cover direct visits, but matching requests send it to servers and [siblings can overwrite it][integrity]. It cannot recover [earlier saves][save] by itself.

## Moving Astrein

A path change keeps [storage access][paths] but changes [request URLs][serve]. A new host gets [separate storage][keys] for [saves, caches and worker registrations][store]. A [redirect][redirect] cannot copy them and the [old worker may serve cached HTML first][serve]. Moving drafts or history requires readable old data and explicit transfer, such as a [message from the old page][message] or an export. [Existing QR links][shared] carry one result each.

**Still unverified on phones.** [iOS 26 offers a Home Screen web app][ios] even with [Astrein’s browser manifest][manifest]. [WebKit copies cookies, skips local storage and then isolates app data][install]. This review did not test a sibling frame after an offline restart on iOS Safari or Android Chrome, including switching between a tab and a Home Screen icon.

[ticket]: https://github.com/mamachanko/astrein/issues/127
[map]: https://github.com/mamachanko/astrein/issues/122
[revision]: https://github.com/mamachanko/astrein/tree/41f4813f92612be5845042351904e200e7a27728
[save]: https://github.com/mamachanko/astrein/blob/41f4813f92612be5845042351904e200e7a27728/web/round/daily-game.ts#L163-L191
[writes]: https://html.spec.whatwg.org/multipage/webstorage.html#dom-storage-setitem-dev
[eviction]: https://webkit.org/blog/14403/updates-to-storage-policy/
[profile]: https://support.apple.com/en-us/105100
[site]: https://astrein.maxbrauer.com/
[glossary]: https://github.com/mamachanko/astrein/blob/41f4813f92612be5845042351904e200e7a27728/GLOSSARY.md#L7-L11
[paths]: https://html.spec.whatwg.org/multipage/webstorage.html#cross-directory-attacks
[sites]: https://html.spec.whatwg.org/multipage/browsers.html#sites
[origins]: https://html.spec.whatwg.org/multipage/browsers.html#same-origin
[read]: https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Same-origin_policy#cross-origin_data_storage_access
[store]: https://storage.spec.whatwg.org/#storage-endpoints
[keys]: https://storage.spec.whatwg.org/#storage-keys
[cache]: https://www.w3.org/TR/service-workers/#cachestorage-interface
[events]: https://developer.mozilla.org/en-US/docs/Web/API/Window/storage_event
[channel]: https://html.spec.whatwg.org/multipage/web-messaging.html#broadcasting-to-many-ports
[init]: https://github.com/mamachanko/astrein/blob/41f4813f92612be5845042351904e200e7a27728/web/round/daily-game.ts#L98-L121
[result]: https://github.com/mamachanko/astrein/blob/41f4813f92612be5845042351904e200e7a27728/web/round/results.ts#L14-L53
[berlin]: https://github.com/mamachanko/astrein/blob/41f4813f92612be5845042351904e200e7a27728/rules/daily.ts#L96-L108
[valid]: https://github.com/mamachanko/astrein/blob/41f4813f92612be5845042351904e200e7a27728/web/round/daily-game.ts#L51-L96
[warnings]: https://github.com/mamachanko/astrein/blob/41f4813f92612be5845042351904e200e7a27728/tests/browser/round-save.spec.ts#L94-L153
[daily]: https://github.com/mamachanko/astrein/blob/41f4813f92612be5845042351904e200e7a27728/web/round/daily-game.ts#L18-L49
[restore]: https://github.com/mamachanko/astrein/blob/41f4813f92612be5845042351904e200e7a27728/web/round/play.ts#L190-L206
[edit]: https://github.com/mamachanko/astrein/blob/41f4813f92612be5845042351904e200e7a27728/web/round/play.ts#L49-L64
[local]: https://html.spec.whatwg.org/multipage/webstorage.html#dom-localstorage-dev
[shared]: https://github.com/mamachanko/astrein/blob/41f4813f92612be5845042351904e200e7a27728/docs/spielzettel.md#L1-L14
[route]: https://github.com/mamachanko/astrein/blob/41f4813f92612be5845042351904e200e7a27728/web/start.ts#L1-L7
[prepare]: https://github.com/mamachanko/astrein/blob/41f4813f92612be5845042351904e200e7a27728/web/round/play.ts#L300-L310
[register]: https://github.com/mamachanko/astrein/blob/41f4813f92612be5845042351904e200e7a27728/web/round/offline.ts#L1-L35
[offline]: https://github.com/mamachanko/astrein/blob/41f4813f92612be5845042351904e200e7a27728/web/round/offline-worker.ts#L5-L81
[build]: https://github.com/mamachanko/astrein/blob/41f4813f92612be5845042351904e200e7a27728/docs/publishing.md#L31-L39
[test]: https://github.com/mamachanko/astrein/blob/41f4813f92612be5845042351904e200e7a27728/tests/browser/round-offline.spec.ts#L5-L60
[tested]: https://github.com/mamachanko/astrein/blob/41f4813f92612be5845042351904e200e7a27728/tests/browser/offline.spec.ts#L187-L241
[failed]: https://github.com/mamachanko/astrein/blob/41f4813f92612be5845042351904e200e7a27728/tests/browser/round-save.spec.ts#L28-L56
[start]: https://www.w3.org/TR/service-workers/#start-register-algorithm
[scope]: https://www.w3.org/TR/service-workers/#scope-match-algorithm
[origin]: https://www.w3.org/TR/service-workers/#register-algorithm
[fetch]: https://www.w3.org/TR/service-workers/#handle-fetch
[serve]: https://github.com/mamachanko/astrein/blob/41f4813f92612be5845042351904e200e7a27728/web/round/offline-worker.ts#L99-L131
[game]: https://github.com/mamachanko/astrein/tree/41f4813f92612be5845042351904e200e7a27728/web
[message]: https://html.spec.whatwg.org/multipage/web-messaging.html#crossDocumentMessages
[chrome]: https://developer.chrome.com/docs/privacy-security/storage-partitioning#storage_partitioning_on_chained_iframes
[safari]: https://webkit.org/tracking-prevention/
[frame]: https://www.w3.org/TR/CSP3/#directive-frame-ancestors
[sandbox]: https://html.spec.whatwg.org/multipage/iframe-embed-object.html#attr-iframe-sandbox
[check]: https://developer.mozilla.org/en-US/docs/Web/API/Window/postMessage#security_concerns
[fragment]: https://www.rfc-editor.org/rfc/rfc9110.html#section-17.11
[popup]: https://developer.mozilla.org/en-US/docs/Web/API/Window/open#description
[lifecycle]: https://developer.chrome.com/docs/web-platform/page-lifecycle-api#advice-hidden
[cookie]: https://developer.mozilla.org/en-US/docs/Web/API/Document/cookie
[integrity]: https://www.rfc-editor.org/rfc/rfc6265.html#section-8.6
[redirect]: https://www.rfc-editor.org/rfc/rfc9110.html#section-10.2.2
[ios]: https://webkit.org/blog/17333/
[manifest]: https://github.com/mamachanko/astrein/blob/41f4813f92612be5845042351904e200e7a27728/web/icons/astrein.webmanifest#L1-L5
[install]: https://webkit.org/blog/14787/webkit-features-in-safari-17-2/
