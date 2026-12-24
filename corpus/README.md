# Maintain the German corpus

The combined database and maintained additions are available under
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The original
lists keep their own terms. The [MIT license](../LICENSE) covers the code.
Read the [source review](SOURCES.md) before changing any inputs.

## Refresh offline

Run `npm run corpus:refresh` from the repository root. No download is needed.
The importer checks each decompressed input against the SHA-256 in
[sources.json](sources.json). It processes those files and
[additions.txt](additions.txt) together. It writes two files.

- [generated.json](generated.json) contains the input digests and sorted
  spellings. Each entry in `words` lists every contributing source once.
  A spelling stays as long as any source supplies it.
- [CREDITS.txt](CREDITS.txt) contains the attribution, changes and license
  notices. Include this file with the corpus when packaging an edition.
  The game ships each playable edition’s generated spellings and notices.
  Open **Quellen der Wortliste** in the game’s help to read the notices.
  The original dictionary inputs stay out of the game build.

The importer normalizes Unicode to NFC, expands Ä/Ö/Ü/ß to AE/OE/UE/SS in
either case and uppercases the result. It keeps A–Z spellings with at least
four letters and at most seven distinct letters. Letters can repeat without
limit. There are no grammar, familiarity or content filters.

## Add a word

1. Check that the suggestion can be published under CC BY-SA 4.0. Add the
   spelling to `additions.txt`, one word per line in UTF-8 with LF endings.
   Do not copy private messages or unreviewed word lists.
2. Run `npm run corpus:refresh`. Review the printed additions (`+`) and
   removals (`-`). A credit change alone prints no spelling changes.
   For example, Grüße and Gruesse both supply GRUESSE.
3. Review `git diff -- corpus` and submit the input and both generated
   files together in a PR. Run the [repository checks](../README.md#check-a-change).
   The integration job uses `npm run corpus:refresh -- --check` to reproduce
   both outputs without writing to them.

## Update an upstream list

Download the proposed revision outside the checkout. Compare its license,
notices and file format with the review. Verify permission to redistribute
the actual bytes and the combined database. If anything is unclear, leave
that input out and review the resulting spelling loss.

For an approved file, run `gzip -n -9 -c /path/to/words > corpus/inputs/enz.gz`
using the matching source ID. Preserve the original bytes, including line
endings. Use `shasum -a 256 /path/to/words` to pin the uncompressed input.
For OpenThesaurus, extract `openthesaurus.txt` and `LICENSE.txt` from the
same ZIP and keep the latter as `inputs/OpenThesaurus-LICENSE.txt`.

Update the revision, checksums and notices in `sources.json` and the review,
and update the independent expectations in the corpus integration test.
Leave `additions.txt` in place. Follow the same refresh and PR steps above.
