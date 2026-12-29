import type { Credit } from "../../rules/game-data.ts";

export type Source = Credit & { sha256: string };

export function notices(
  sources: Record<string, Source>,
  additionsHash: string,
) {
  const inputs = Object.entries(sources).map(([id, source]) => {
    if (
      !source.name?.trim() ||
      !source.notice?.trim() ||
      !source.url?.startsWith("https://")
    ) {
      throw new Error(
        `${id} must have a name, notice and source URL in corpus/sources.json.`,
      );
    }
    return [
      `${source.name} (${id})`,
      source.notice,
      source.url,
      `SHA-256 ${source.sha256}`,
    ].join("\n");
  });
  return `Astrein – Quellen der Wortliste

Die zusammengeführte Wortliste steht unter CC BY-SA 4.0.
https://creativecommons.org/licenses/by-sa/4.0/
Die ursprünglichen Listen behalten ihre Lizenzen. Für den Programmcode gilt die MIT-Lizenz.

Astrein vereinheitlicht die Schreibweise (Unicode NFC), schreibt Ä als AE, Ö als OE, Ü als UE und ß als SS und verwendet Großbuchstaben. Nur Wörter aus A bis Z mit mindestens vier Buchstaben und höchstens sieben verschiedenen Buchstaben bleiben erhalten. Gleiche Schreibweisen erscheinen in der alphabetischen Liste nur einmal, mit allen Quellen.

additions.txt
Ergänzungen der Mitwirkenden von Astrein, CC BY-SA 4.0.
SHA-256 ${additionsHash}

${inputs.join("\n\n")}

CC0 1.0
https://creativecommons.org/publicdomain/zero/1.0/
`;
}
