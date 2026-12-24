"""Reproduce the build-only word frequency snapshot. See corpus/SOURCES.md."""

import hashlib
import json
import sys
import unicodedata
from pathlib import Path
from zipfile import ZipFile

from wordfreq import get_frequency_dict

dictionary = Path(sys.argv[1])
if hashlib.sha256(dictionary.read_bytes()).hexdigest() != (
    "842e0b2f922e74afbc5961154c6e7935605ac8abbeb8af2fc83e4940db86af52"
):
    raise ValueError("Unexpected morf_dict.zip")

# Each surface form is followed by one or more lemma and tag lines.
# Reject even ambiguous forms if any analysis marks a proper name.
frequencies = get_frequency_dict("de", "large")
recognized = set()
names = set()
with ZipFile(dictionary) as archive, archive.open("DE_morph_dict.txt") as lines:
    for line in lines:
        line = line.strip()
        if b" " not in line:
            word = line.decode().lower()
        elif word in frequencies:
            recognized.add(word)
            if line.rsplit(b" ", 1)[1].split(b",", 1)[0] == b"NNP":
                names.add(word)

corpus = json.loads(Path("corpus/generated.json").read_text())["words"]
common = set()
very_common_short = set()
for word in recognized - names:
    per_million = round(frequencies[word] * 1_000_000, 8)
    if per_million < 1 or not word.isalpha():
        continue
    spelling = unicodedata.normalize("NFC", word).upper()
    spelling = spelling.replace("Ä", "AE").replace("Ö", "OE").replace("Ü", "UE")
    if spelling in corpus:
        common.add(spelling)
        if len(spelling) <= 5 and per_million >= 10:
            very_common_short.add(spelling)

for spelling in sorted(common):
    print(("+" if spelling in very_common_short else "") + spelling)
