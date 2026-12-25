import sources from "../corpus/sources.json" with { type: "json" };
import type { Board } from "../rules/daily.ts";
import { openDaily } from "./round/daily-game.ts";
import { nativePromptOpen, showShare } from "./round/sharing.ts";
import { element } from "./round/view.ts";

element("#credits").hidden = false;
const list = document.querySelector("#sources");
for (const source of Object.values(sources)) {
  const paragraph = document.createElement("p");
  const link = document.createElement("a");
  link.textContent = source.name;
  link.href = source.url;
  paragraph.append(link, " ", source.notice);
  list?.append(paragraph);
}

async function download() {
  const response = await fetch("./game.json", { cache: "no-cache" });
  if (!response.ok) throw new Error("Missing game data");
  const data: { pool: Board[]; corpus: string[]; notices: string } =
    await response.json();
  element<HTMLAnchorElement>("#notices").href = URL.createObjectURL(
    new Blob([data.notices], { type: "text/plain;charset=utf-8" }),
  );
  return openDaily(
    { pool: data.pool, corpus: new Set(data.corpus) },
    nativePromptOpen,
  );
}

export async function dailyGame(message: HTMLElement) {
  for (;;) {
    message.textContent = "Rätsel wird geladen …";
    try {
      const game = await download();
      message.textContent = "";
      return { game, round: game.round, share: showShare };
    } catch {
      message.textContent = "";
      const retry = element<HTMLDialogElement>("#load-error");
      retry.oncancel = (event) => event.preventDefault();
      retry.showModal();
      await new Promise<void>((resolve) => {
        element("button", retry).onclick = () => resolve();
      });
      retry.close();
    }
  }
}
