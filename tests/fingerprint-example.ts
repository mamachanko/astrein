// Computed independently with the Python encoder in research/decoder/exercise.py
// at 3b23dbff. The 80 discoveries are all worth one point.
const letters = "AEINRST";
const alphabet = [...letters];
const short = alphabet.flatMap((a) =>
  alphabet.flatMap((b) => alphabet.map((c) => `E${a}${b}${c}`)),
);
const last = "E".repeat(63);

export const fingerprintExample = {
  letters,
  center: "E",
  corpus: ["STEIRAN", last, ...short.toReversed()],
  short,
  last,
  edition: 65_024,
  words: short.slice(0, 80).reverse(),
  block:
    "⣿⣿⠁⠁⠁⠁⠁⠁⠆⡹⣽⣺⣽⣔⡘⣷⢠⣰⢏⣨⢽⠭⣑⠛⣭⣫⡃⡼⣁⢅⡼⢈⢌⣳⢕⡲⡡⡺⣨⠾⠨⢼⢄⠤⡄⡌⣈⡲⣚⣔⣃⠘⢈⣂⡍⣌⠙⡘⠍⡷⡥⣞⢤⡐⡼⣆⡃⢫⢒⢍⡨⣊⠍⡞⣍⡷⠌⠼⢗⠜⠩⣗⣫⠄⣄⠜⣟⡥⡥⣛⣢",
};
