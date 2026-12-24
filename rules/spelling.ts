export function corpusSpelling(word: string) {
  const spelling = word
    .normalize("NFC")
    .replaceAll(/[Ää]/g, "AE")
    .replaceAll(/[Öö]/g, "OE")
    .replaceAll(/[Üü]/g, "UE")
    .replaceAll(/[ßẞ]/g, "SS")
    .toUpperCase();
  if (/^[A-Z]{4,}$/.test(spelling) && new Set(spelling).size <= 7)
    return spelling;
}
