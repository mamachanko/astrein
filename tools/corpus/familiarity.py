"""Reproduce the build-only word frequency snapshot. See corpus/SOURCES.md."""

import hashlib
import json
import subprocess
import sys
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

common = {}
for word in recognized - names:
    per_million = round(frequencies[word] * 1_000_000, 8)
    if per_million >= 1 and word.isalpha():
        common[word] = per_million

subprocess.run(
    ["node", Path(__file__).with_suffix(".ts")],
    input=json.dumps(common).encode(),
    check=True,
)
