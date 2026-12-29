// PROTOTYPE. One HTML file with just the card: node inline.prototype.mjs out.html
import { readFileSync, writeFileSync } from "node:fs";
import { build } from "vite";
const { output } = (await build({ configFile: false, logLevel: "error", build: { write: false, cssCodeSplit: false, lib: { entry: "web/proto.ts", formats: ["iife"], name: "proto" } } }))[0];
const js = output.find((f) => f.type === "chunk").code.replaceAll("</script", "<\\/script");
const css = output.filter((f) => f.fileName.endsWith(".css")).map((f) => f.source).join("");
const round = readFileSync("web/round/round.css", "utf8");
const rule = (head) => { const at = round.indexOf(`\n${head} {`); if (at < 0) throw Error(head); return round.slice(at, round.indexOf("\n}", at) + 2); };
const base = [":root", "button", "button:focus-visible", ".accent", "ol", "li:not([hidden])"].map((h) => h === ":root" ? round.slice(0, round.indexOf("\n}") + 2) : rule(h)).join("\n").replace(":root", "main").replace("background: var(--lavender);", "");
writeFileSync(process.argv[2], `<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>${base}${css}
:root{--ink:#193898;--night:#202038;--paper:#fffef9;--red:#fa5e40}
main{max-width:27rem;margin:auto;text-align:center;line-height:1.35}
main h2,#share-finish,#share-help,#today{display:none}
main .comparison{margin:0}
#prototype-bar#prototype-bar{position:static;width:auto;max-width:27rem;margin:0 auto 14px;box-shadow:none}
/* A shortened round: only the rows around an isogram. */
.comparison-header,.comparison-time{display:none}
main .comparison-columns:not([hidden]){border-top:0}
main .comparison-columns>div:first-child>ol>li:not(:nth-child(2),:nth-child(3),:nth-child(4),:nth-child(5)),
main .optimum-column>ol>li:not(:nth-child(7),:nth-child(8)){display:none}
</style><body><main><div id="finish"><h2></h2><div id="comparison-body"><button id="share-finish"></button><div id="share-help"></div><button id="today"></button></div></div></main><script>${js}
document.body.prepend(document.querySelector("#prototype-bar"));</script></body></html>`);
