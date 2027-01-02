import { execFileSync } from "node:child_process";
import { createHash, hash } from "node:crypto";
import { createWriteStream, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createInterface } from "node:readline";
import { pipeline } from "node:stream/promises";
import { createGunzip, createGzip } from "node:zlib";
import { corpusSpelling } from "../../rules/spelling.ts";
import { hasGrammar } from "./grammar.ts";
import { evidenceHeader, type Reading } from "./linguistic.ts";
import { CorpusInputError, resolveCorpus, verify } from "./resolve.ts";

const parts: Record<string, string> = {
  NN: "noun",
  V: "verb",
  NNP: "name",
  ADJ: "adj",
  ADV: "adv",
  PREP: "prep",
  INTJ: "intj",
  CONJ: "conj",
  POSTP: "postp",
  PRTKL: "particle",
  VPART: "verb-particle",
  PRP: "pron",
  ART: "article",
  ORD: "ordinal",
  CARD: "cardinal",
  DEMO: "demonstrative",
  PROADV: "pronominal-adverb",
  INDEF: "indefinite",
  POSS: "possessive",
  PREPART: "preposition-article",
  REL: "relative",
  CIRCP: "circumposition",
  WPRO: "interrogative-pronoun",
  WPADV: "interrogative-adverb",
  ZU: "infinitive-marker",
};
const labels: Record<string, string> = {
  "<attr>": "attributive",
  "<noinfl>": "indeclinable",
  "<aux>": "auxiliary",
  nom: "nominative",
  plu: "plural",
  sing: "singular",
  gen: "genitive",
  dat: "dative",
  acc: "accusative",
  "1per": "first-person",
  "2per": "second-person",
  "3per": "third-person",
  pres: "present",
  ind: "indicative",
  subj: "subjunctive",
  imp: "imperative",
  inf: "infinitive",
  ppres: "present-participle",
  ppast: "past-participle",
  pos: "positive",
  comp: "comparative",
  sup: "superlative",
  "<pred>": "predicative",
  "<adv>": "adverbial",
  fem: "feminine",
  neut: "neuter",
  masc: "masculine",
};

function checked(bytes: Buffer, expected: string) {
  if (hash("sha256", bytes) !== expected) throw new Error();
  return bytes;
}

type Sense = {
  tags?: string[];
  form_of?: { word: string }[];
  alt_of?: { word: string }[];
};
type Article = {
  lang_code: string;
  word: string;
  pos: string;
  tags?: string[];
  senses?: Sense[];
  forms?: { form: string; tags?: string[]; source?: string }[];
};

function grammar(tags: string[]) {
  return tags
    .map((tag) => {
      if (
        tag === "participle-2" ||
        (tag === "participle" && tags.includes("perfect"))
      )
        return "past-participle";
      if (
        tag === "participle-1" ||
        (tag === "participle" && tags.includes("present"))
      )
        return "present-participle";
      return tag;
    })
    .sort();
}

type DictionaryInput = {
  directory: string;
  identity: ReturnType<typeof evidenceHeader>;
  spellings: ReadonlySet<string>;
  add: (spelling: string, reading: Reading) => void;
};

function morphology({ directory, identity, spellings, add }: DictionaryInput) {
  const zip = resolve(directory, "morf_dict.zip");
  const dictionary = verify("morphology input", () => {
    checked(readFileSync(zip), identity.morphologyZipSha256);
    const dictionary = execFileSync("unzip", ["-p", zip, "DE_morph_dict.txt"], {
      maxBuffer: 512 * 1024 * 1024,
      stdio: "pipe",
    });
    return checked(dictionary, identity.morphologySha256);
  });
  let surface = "";
  let spelling: string | undefined;
  for (let offset = 0; offset < dictionary.length; ) {
    const end = dictionary.indexOf(10, offset);
    const line = dictionary
      .toString("utf8", offset, end < 0 ? dictionary.length : end)
      .trim();
    offset = end < 0 ? dictionary.length : end + 1;
    const space = line.lastIndexOf(" ");
    if (space < 0) {
      surface = line;
      spelling = corpusSpelling(surface);
      if (spelling && !spellings.has(spelling)) spelling = undefined;
    } else if (spelling) {
      const [pos, ...tags] = line.slice(space + 1).split(",");
      add(spelling, {
        source: "morphology",
        kind: "generated",
        surface,
        headword: line.slice(0, space),
        partOfSpeech: parts[pos] ?? pos,
        features: tags.map((tag) => labels[tag] ?? tag).sort(),
      });
    }
  }
}

function tableKind(
  pos: string,
  features: string[],
  form: string,
  word: string,
) {
  if (features.includes("variant") || features.includes("alternative"))
    return "variant";
  if (
    (pos === "noun" || pos === "name") &&
    form !== word &&
    (features.includes("feminine") || features.includes("masculine")) &&
    !hasGrammar(features)
  )
    return "counterpart";
  return "paradigm";
}

async function wiktionary({
  directory,
  identity,
  spellings,
  add,
}: DictionaryInput) {
  const wiki = verify("Wiktionary input", () =>
    checked(
      readFileSync(resolve(directory, "de.jsonl.gz")),
      identity.wiktionarySha256,
    ),
  );
  const input = createGunzip();
  const articles = createInterface({ input });
  input.end(wiki);
  for await (const line of articles) {
    const article: Article = JSON.parse(line);
    if (article.lang_code !== "de") continue;
    const { word, pos, tags = [] } = article;
    const key = corpusSpelling(word);
    if (key && spellings.has(key)) {
      for (const sense of article.senses?.length ? article.senses : [{}]) {
        const features = grammar([
          ...new Set([...tags, ...(sense.tags ?? [])]),
        ]);
        const kind =
          sense.form_of || features.includes("form-of")
            ? "inflection"
            : sense.alt_of ||
                features.includes("variant") ||
                features.includes("alternative")
              ? "variant"
              : "lexical";
        const links = sense.form_of ?? sense.alt_of;
        const heads = links?.length
          ? links.map((link) => link.word)
          : [kind === "inflection" ? null : word];
        for (const headword of heads) {
          add(key, {
            source: "wiktionary",
            kind,
            surface: word,
            headword,
            partOfSpeech: pos,
            features,
            pages: [word],
          });
        }
      }
    }
    for (const { form, tags: features = [], source } of article.forms ?? []) {
      const am =
        pos === "adj" &&
        features.includes("superlative") &&
        form.startsWith("am ");
      const match = corpusSpelling(am ? form.slice(3) : form);
      if (!match || !spellings.has(match)) continue;
      const kind = tableKind(pos, features, form, word);
      add(match, {
        source: "wiktionary",
        kind,
        surface: form,
        headword: kind === "counterpart" ? null : word,
        partOfSpeech: pos,
        features: grammar(am ? ["am-superlative", ...features] : features),
        pages: source ? [word, source] : [word],
      });
    }
  }
}

async function generate(directory: string, output: string) {
  const corpus = resolveCorpus();
  const identity = evidenceHeader(corpus);
  const rows = new Map<string, Set<string>>();
  function add(spelling: string, reading: Reading) {
    let row = rows.get(spelling);
    if (!row) {
      row = new Set();
      rows.set(spelling, row);
    }
    row.add(JSON.stringify(reading));
  }
  const input = { directory, identity, spellings: corpus.spellings, add };
  morphology(input);
  await wiktionary(input);
  const digest = createHash("sha256");
  function* lines() {
    yield `${JSON.stringify(identity)}\n`;
    for (const word of corpus.spellings) {
      const row = rows.get(word) ?? [];
      yield `["${word}",[${[...row].join(",")}]]\n`;
    }
  }
  function* checksummed() {
    for (const line of lines()) {
      digest.update(line);
      yield line;
    }
  }
  await pipeline(
    checksummed(),
    createGzip(),
    createWriteStream(output, { flags: "wx", mode: 0o600 }),
  );
  console.log(digest.digest("hex"));
}

try {
  await generate(process.argv[2], process.argv[3]);
} catch (error) {
  console.error(
    error instanceof CorpusInputError
      ? error.message
      : "Cannot prepare linguistic evidence.",
  );
  process.exitCode = 1;
}
