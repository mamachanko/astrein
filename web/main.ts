import sources from "../corpus/sources.json" with { type: "json" };
import { berlinDate, type PuzzleData } from "../rules/daily.ts";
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
  const plan = await fetch("./activation.json", { cache: "no-cache" });
  if (!plan.ok) throw new Error("Missing activation");
  const { active, pending } = await plan.json();
  const current = () =>
    pending && pending.from <= berlinDate(new Date())
      ? pending.edition
      : active;
  for (;;) {
    const number = current();
    const response = await fetch(`./editions/${number}.json`);
    const data: Omit<PuzzleData, "corpus"> & {
      edition: number;
      corpus: string[];
      notices: string;
    } = await response.json();
    if (!response.ok || data.edition !== number)
      throw new Error("Wrong edition");
    if (number !== current()) continue;
    element<HTMLAnchorElement>("#notices").href = URL.createObjectURL(
      new Blob([data.notices], { type: "text/plain;charset=utf-8" }),
    );
    return openDaily(
      { pool: data.pool, corpus: new Set(data.corpus) },
      nativePromptOpen,
    );
  }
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
