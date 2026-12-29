# German word sources

Review of 23 December 2026. All SHA-256 values refer to the named file
before local compression. [sources.json](sources.json) pins the three
published inputs and [CREDITS.txt](CREDITS.txt) records their authors,
terms, modifications and digests for reuse. The [release selection](#release-selection)
adds the linguistic and frequency credits required for the game.

## Included

| Input | Bytes | Eligible spellings | Rights and notices |
| --- | ---: | ---: | --- |
| [enz / words](https://github.com/enz/german-wordlist/blob/1071d87d9535b57b80ec076c699f2578a28ee9dc/words) | 8,644,058 | 231,302 | Markus Enzenberger and contributors. [COPYING](https://github.com/enz/german-wordlist/blob/1071d87d9535b57b80ec076c699f2578a28ee9dc/COPYING) applies CC0 1.0. |
| [Letterpress / Words/de.txt](https://github.com/lorenbrichter/Words/blob/f4976d6a6d34beb431dec8d4b443a138f4dc8bee/Words/de.txt) | 25,867,742 | 218,421 | Loren Brichter and contributors. [LICENSE](https://github.com/lorenbrichter/Words/blob/f4976d6a6d34beb431dec8d4b443a138f4dc8bee/LICENSE) applies CC0 1.0. [superpixel imported](https://github.com/lorenbrichter/Words/commit/999fb1366a7ba7d9201e437dc76c24a370fd3a51) Jan Schreiber’s public-domain [Free German Dictionary](https://sourceforge.net/projects/germandict/) as UTF-8 without a BOM. |
| [OpenThesaurus / openthesaurus.txt](https://www.openthesaurus.de/about/download) | 4,088,203 | 33,871 | Copyright (C) 2003-2025 Daniel Naber and community contributions. The [bundled license](inputs/OpenThesaurus-LICENSE.txt) offers CC BY-SA 4.0 or LGPL. We chose CC BY-SA 4.0. |

Both CC0 files contain one word per line and no additional notices.
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) permits copying,
adaptation and redistribution. The original dedications remain in effect.

The [OpenThesaurus ZIP](https://www.openthesaurus.de/export/OpenThesaurus-Textversion.zip)
changes regularly. This copy was generated on 22 December 2026 at 23:20.
SHA-256 of the 1,597,831-byte ZIP was
`28f82dc224da407438e2d1f593e411f0a37b091d98b37abc9b7374fc0cac4c84`.
The text header describes LGPL 2.1 or later. Both the download page and
the ZIP’s 45,806-byte LICENSE.txt explicitly allow the CC alternative
(SHA-256 `fd28677eb778dba20621057ee59119538fcb73a03ee0b30bb37da57a60ca16e5`).
Retain the link, copyright, warranty disclaimer and choice of license.
Skip comment lines, split on semicolons, remove parenthetical annotations
and trim surrounding spaces before applying the common spelling rules.

[CC BY-SA 4.0 sections 3 and 4](https://creativecommons.org/licenses/by-sa/4.0/legalcode.en)
permit adapting and sharing the database with attribution and ShareAlike.
Astrein applies the same license to the combination and its additions.
Keep all source IDs after deduplication and supply the notices with the data.

## Excluded after review

At the December 23 review the three verified lists and maintained additions
gave **325,660** spellings. Applying the same spelling rules to all six
public candidates would give 416,630. The counts below compare each candidate individually
with the verified set. They overlap, leaving 90,970 distinct spellings out.
No rows from these candidates are included.

### German Wiktionary via Kaikki

German Wiktionary contributors, extracted by Tatu Ylonen’s Wiktextract
and contributors. The [raw export](https://kaikki.org/dewiktionary/rawdata.html)
of the 1 December 2026 dump was extracted on 18 December with
[Wiktextract 859b685](https://github.com/tatuylonen/wiktextract/commit/859b68591078534f3e7b198e80e770f53e023709).
[raw-wiktextract-data.jsonl.gz](https://kaikki.org/dewiktionary/raw-wiktextract-data.jsonl.gz)
was 313,595,390 bytes, SHA-256
`509e57bd4a92ae2ff7723634bb38d988d3ca86f7d490495b9ffe241aed27a474`.
For `lang_code` equal to `de`, headwords and explicit `forms[].form`
gave 254,098 eligible spellings, **63,976** absent.

[Kaikki](https://kaikki.org/dewiktionary/) passes through Wiktionary’s
CC BY-SA and GFDL terms. [Wikimedia section 7](https://foundation.wikimedia.org/wiki/Policy:Terms_of_Use/en#7._Licensing_of_Content)
allows article URLs for attribution and also requires retaining visible
additional credits for imported material. The JSON includes some separate
`Flexion:` page references but no reliable record of those notices. Before
inclusion, verify the original pages, preserve applicable notices and map
every contributing page to its spelling before normalization.

### German Nouns

Gregor Weichbrodt’s [german_nouns/nouns.csv](https://github.com/gambolputty/german-nouns/blob/da71a2bc519b952b28c9b0b80971cff6efb508f6/german_nouns/nouns.csv)
was 20,194,356 bytes, SHA-256
`7b34ca76bb753fa5d3d2b683ecc987824ae874b375ac999a797074fafba2768e`.
Lemmas and declension columns gave 74,080 eligible spellings, **7,490** absent.
The [license](https://github.com/gambolputty/german-nouns/blob/da71a2bc519b952b28c9b0b80971cff6efb508f6/LICENSE)
is CC BY-SA 4.0. The [extractor](https://github.com/gambolputty/german-nouns/blob/da71a2bc519b952b28c9b0b80971cff6efb508f6/german_nouns/parse_dump/__main__.py)
keeps the lemma and inflections but drops the original Wiktionary page
title and notices. Verify source pages and contributor attribution first.

### German Morphological Dictionaries

Duygu Altinok’s [morf_dict.zip](https://github.com/DuyguA/german-morph-dictionaries/blob/1780890c0fd25a989201c96000af323cd201fa5c/morf_dict.zip)
was 37,769,545 bytes, SHA-256
`842e0b2f922e74afbc5961154c6e7935605ac8abbeb8af2fc83e4940db86af52`.
Its DE_morph_dict.txt was 356,113,891 bytes, SHA-256
`b15b4c89e9f68cce2b2bd7226545332b9b7c018eb3d852d874ba2136f240e730`.
The surface-form lines, excluding analyses and the separate experimental
archive, gave 254,205 eligible spellings, **32,501** absent.
The [license change](https://github.com/DuyguA/german-morph-dictionaries/commit/1780890c0fd25a989201c96000af323cd201fa5c)
says CC BY-SA 4.0 while the [README](https://github.com/DuyguA/german-morph-dictionaries/blob/1780890c0fd25a989201c96000af323cd201fa5c/README.md#license)
says MIT. The ZIP contains no separate notice. The
[author clarified on 29 April 2026](https://github.com/DuyguA/german-morph-dictionaries/issues/2#issuecomment-4344414172)
that the MIT reference was a mistake for datasets. The
[pinned license](https://github.com/DuyguA/german-morph-dictionaries/blob/1780890c0fd25a989201c96000af323cd201fa5c/LICENSE)
is CC BY-SA 4.0.

## Local linguistic evidence

The [offline coverage comparison](README.md#measure-linguistic-coverage)
uses the two archives described under [German Morphological Dictionaries](#german-morphological-dictionaries)
and [German Wiktionary via Kaikki](#german-wiktionary-via-kaikki). The
[manifest](linguistic.json) pins both archives, the extracted morphology
file and the uncompressed local snapshot. Neither these dictionaries nor
the derived readings are distributed with Astrein. Keep the data private
pending review of individual page credits and imported material.

Credit Duygu Altinok, German Wiktionary contributors, Tatu Ylonen and
Wiktextract contributors, and the [Astrein sources](CREDITS.txt). Keep
these notices and the [CC BY-SA 4.0 terms](https://creativecommons.org/licenses/by-sa/4.0/)
with the local adaptation. For each Wiktionary contribution, `pages` records
the article and any explicit source such as a separate flexion page.
Append each URL-encoded title (spaces as underscores) to
`https://de.wiktionary.org/wiki/` for the article and its contributor history.

The [generator](../tools/corpus/evidence.ts) joins original surfaces to
existing playable spellings and translates grammatical labels. It preserves
distinct generated analyses, lexical entries, sense-specific inflections,
variant links, gender counterpart links and paradigm forms. A counterpart
keeps the linking article in `pages`. It supplies no inflection of that
article's headword. An explicitly tagged superlative with
*am* also supplies evidence for the part entered without *am*. Headwords
remain in their original spelling even outside the playable vocabulary.
Identical evidence with the same provenance is stored once. No definitions,
new playable words or puzzle information are added.

## Puzzle eligibility

The [frequency snapshot](familiarity.txt) classifies existing Astrein
spellings for [puzzle eligibility](README.md#word-frequency).
It adds no spellings to the corpus. The initial snapshot contains 17,842
common words, including 1,188 very common short words. The client receives
only the resulting pool alongside its usual corpus and credits.

The snapshot uses the [source union](README.md#refresh-offline) and Robyn Speer's
[wordfreq 3.1.1](https://pypi.org/project/wordfreq/3.1.1/) German frequency
estimates. Credit the [freely available SUBTLEX data](http://crr.ugent.be/programs-data/subtitle-frequencies)
by Marc Brysbaert and colleagues, [OpenSubtitles](https://www.opensubtitles.org/),
[Google Books Ngrams](https://books.google.com/ngrams), Wikipedia, the
University of Leeds Centre for Translation Studies and ParaCrawl.
See [wordfreq's source notices](https://github.com/rspeer/wordfreq#license).
The derived snapshot is available under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

Use Duygu Altinok's [German Morphological Dictionaries](#german-morphological-dictionaries)
as a lookup to exclude unknown forms and forms tagged `NNP`. The snapshot
contains only Astrein spellings and the short-word markers. The dictionary
analyses and raw frequencies stay out of the repository.

To reproduce the snapshot, download the pinned `morf_dict.zip` above.
From the project root, run the following with [uv](https://docs.astral.sh/uv/).
Only snapshot regeneration needs Python and wordfreq.

```sh
uv run --no-project --python 3.12 --with wordfreq==3.1.1 python tools/corpus/familiarity.py /path/to/morf_dict.zip > /tmp/astrein-familiarity.txt
diff -u corpus/familiarity.txt /tmp/astrein-familiarity.txt
shasum -a 256 /tmp/astrein-familiarity.txt
```

For an intentional update, review the differences, replace the snapshot
and set `familiaritySha256` in [eligibility.json](eligibility.json) to
the new digest. Changing either puzzle minimum leaves the digest alone.
Both kinds of change require a [new selection review](README.md#regenerate-and-review).

## Release selection

Review of 29 December 2026 for the [inclusive release inputs](README.md#prepare-the-inclusive-selection).
Distribute the selection and selected database under
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/legalcode.en#s3).
Retain the original dedications, attribution, changes and warranty notices
in [CREDITS.txt](CREDITS.txt) together with the
[selection credits and notices](../tools/corpus/notices.ts). The resolver
combines both for the game. The downloadable notices include the license
URL and identify the selection process. The display credits also identify
the linguistic and frequency sources.

- Every spelling comes from the independently licensed [published
  inputs](#included) or Astrein's additions. The first mask selects from
  that existing list after all alternative readings have been considered.
  The second records whether any surviving anagram supports a set. It
  does not say which word, source or reading supplied that support.
  The review file contains settings and digests. The game receives the
  surviving spellings, eligible pairs and notices. No new forms are imported.
- Treat the selection as a database adaptation. [Sections 3 and 4 of
  CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/legalcode.en#s4)
  cover attribution, ShareAlike and database rights. Use the same license
  for the combined result, including the contribution from Duygu Altinok's
  [pinned morphology dataset](#german-morphological-dictionaries).
  Preserve the [wordfreq and upstream credits](#puzzle-eligibility),
  including OpenSubtitles and the freely available SUBTLEX data.
- Credit German Wiktionary contributors and the extraction by Tatu Ylonen
  and Wiktextract contributors via [Kaikki](https://kaikki.org/dewiktionary/)
  for the grammatical checks. The two masks express Astrein's decisions
  over independently supplied spellings and sets. They convey no article
  text, tables, links, literal tags or dictionary entries. This review
  relies on that distinction. [Wikimedia's reuse terms](https://foundation.wikimedia.org/wiki/Policy:Terms_of_Use/en#7._Licensing_of_Content)
  for article text include contributor attribution and additional notices
  on imported material. General project credit cannot replace those notices
  for copied text. The [earlier exclusion](#german-wiktionary-via-kaikki)
  still applies to direct imports. Keep archives, readings, page mappings
  and individual lookups private. Revisit permissions before changing the
  output to include any source material.
