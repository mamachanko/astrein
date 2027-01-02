import type { Credit } from "../../rules/game-data.ts";

export type Source = Credit & { sha256: string };

function validCredit(source: Credit) {
  return (
    typeof source?.name === "string" &&
    source.name.trim() !== "" &&
    typeof source.notice === "string" &&
    source.notice.trim() !== "" &&
    typeof source.url === "string" &&
    /^https:\/\/\S+$/.test(source.url) &&
    URL.canParse(source.url)
  );
}

export function publicCredits(credits: Readonly<Record<string, Credit>>) {
  return Object.fromEntries(
    Object.entries(credits).map(([id, source]) => {
      if (!validCredit(source)) throw new Error("Invalid source credit.");
      const { name, url, notice } = source;
      return [id, { name, url, notice }];
    }),
  );
}

export function notices(
  sources: Record<string, Source>,
  additionsHash: string,
) {
  const inputs = Object.entries(sources).map(([id, source]) => {
    if (!validCredit(source)) {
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

export const communityNotice =
  "\ncommunity.txt\nZusätzliche Spielwörter der Mitwirkenden von Astrein, CC BY-SA 4.0. Diese Ergänzungen zählen nur als Lösungen und ändern die Rätselauswahl nicht.\n";

export const unwantedNotice =
  "\nunwanted.txt\nDiese Wörter nimmt Astrein aus dem Spiel, zum Beispiel herabwürdigende Bezeichnungen. Die Rätselauswahl ändert sich dadurch nicht.\n";

export const selectionCredits: Record<string, Credit> = {
  morphology: {
    name: "German Morphological Dictionaries",
    url: "https://github.com/DuyguA/german-morph-dictionaries/tree/1780890c0fd25a989201c96000af323cd201fa5c",
    notice:
      "von Duygu Altinok (CC BY-SA 4.0). Astrein prüft damit Wortformen und die Auswahl häufiger Wörter.",
  },
  wiktionary: {
    name: "Deutschsprachiges Wiktionary",
    url: "https://de.wiktionary.org/",
    notice:
      "von den Mitwirkenden des Wiktionarys (CC BY-SA 4.0), ausgewertet mit Wiktextract von Tatu Ylonen und Mitwirkenden über Kaikki.org. Astrein nutzt grammatische Angaben zur Wortauswahl.",
  },
  wordfreq: {
    name: "wordfreq 3.1.1",
    url: "https://github.com/rspeer/wordfreq#license",
    notice:
      "von Robyn Speer (Daten unter CC BY-SA 4.0). Für die Rätselauswahl nutzt Astrein Häufigkeitsstufen. Quellen sind die frei verfügbaren SUBTLEX-Daten von Marc Brysbaert und anderen, OpenSubtitles, Google Books Ngrams, Wikipedia, University of Leeds Centre for Translation Studies und ParaCrawl.",
  },
};

export const selectionNotices = `
Wort- und Rätselauswahl

Astrein streicht eine Schreibweise nur, wenn alle Belege gegen sie sprechen. Bei Adjektiven können vollständige Formenreihen auf eine gebeugte Form hinweisen. Bei Substantiven zählen Einzahl und gewöhnliche Mehrzahl. Die zusätzliche Endung im Dativ der Mehrzahl genügt allein nicht für ein weiteres Spielwort. Bei unklarer Beleglage bleibt die Schreibweise erhalten. Auch einfache Partizipien bleiben im Spiel. Jedes Rätsel enthält mindestens ein Isogramm, das als gewöhnliches Substantiv im Nominativ, als Infinitiv oder als Adjektiv in der Grundform belegt ist. Die Wörter stammen ausschließlich aus der zusammengeführten Liste. Die Auswahl steht unter CC BY-SA 4.0, ohne Gewähr.
https://creativecommons.org/licenses/by-sa/4.0/

${Object.values(selectionCredits)
  .map(({ name, url, notice }) => `${name}\n${notice}\n${url}`)
  .join("\n\n")}

Wiktionary-Datenstand vom 1. Dezember 2026, Wiktextract 859b685
https://kaikki.org/dewiktionary/rawdata.html
https://github.com/tatuylonen/wiktextract/commit/859b68591078534f3e7b198e80e770f53e023709
https://books.google.com/ngrams
https://www.opensubtitles.org/
http://crr.ugent.be/programs-data/subtitle-frequencies
`;
