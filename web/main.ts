import type { Board } from "../rules/daily.ts";
import type { Source } from "../tools/corpus/notices.ts";
import { openDaily } from "./round/daily-game.ts";
import { nativePromptOpen } from "./round/sharing.ts";
import { refreshed, refreshOnOpening } from "./round/version.ts";
import { element } from "./round/view.ts";

async function download() {
  // A page that just refreshed already has the latest complete download.
  const response = await fetch(
    refreshed ? "./game.json?ready" : "./game.json",
    {
      cache: "no-cache",
    },
  );
  if (!response.ok) throw new Error("Missing game data");
  const data: {
    pool: Board[];
    corpus: string[];
    sources: Record<string, Source>;
    notices: string;
  } = await response.json();
  // Keep the loading message until the new page replaces this one.
  if (await refreshOnOpening()) await new Promise(() => {});
  const game = openDaily(
    { pool: data.pool, corpus: new Set(data.corpus) },
    nativePromptOpen,
  );
  const list = element("#sources");
  for (const source of Object.values(data.sources)) {
    const paragraph = document.createElement("p");
    const link = document.createElement("a");
    link.textContent = source.name;
    link.href = source.url;
    paragraph.append(link, " ", source.notice);
    list.append(paragraph);
  }
  element<HTMLAnchorElement>("#notices").href = URL.createObjectURL(
    new Blob([data.notices], { type: "text/plain;charset=utf-8" }),
  );
  element("#credits").hidden = false;
  return game;
}

export async function dailyGame(message: HTMLElement) {
  for (;;) {
    message.textContent = "Rätsel wird geladen …";
    try {
      const game = await download();
      message.textContent = "";
      return { game, round: game.round };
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
