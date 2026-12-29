import { isIsogram } from "../../rules/round.ts";

export type Selection = Readonly<{
  spellings: ReadonlySet<string>;
  supportedIsogramSets: ReadonlySet<string>;
}>;

function isogramSets(spellings: ReadonlySet<string>) {
  const keys = new Set<string>();
  for (const word of spellings)
    if (isIsogram(word)) keys.add([...word].sort().join(""));
  return keys;
}

function byteLength(size: number) {
  return Math.ceil(size / 8);
}

function byteIndex(index: number) {
  return index >> 3;
}

function bit(index: number) {
  return 1 << (index % 8);
}

function mask(values: ReadonlySet<string>, selected: ReadonlySet<string>) {
  const bits = Buffer.alloc(byteLength(values.size));
  let i = 0;
  for (const value of values) {
    if (selected.has(value)) bits[byteIndex(i)] |= bit(i);
    i++;
  }
  return bits;
}

function selected(values: ReadonlySet<string>, bits: Buffer) {
  if (
    bits.length !== byteLength(values.size) ||
    (values.size % 8 && bits[bits.length - 1] >> (values.size % 8))
  )
    throw new Error();
  const result = new Set<string>();
  let i = 0;
  for (const value of values) {
    if (bits[byteIndex(i)] & bit(i)) result.add(value);
    i++;
  }
  return result;
}

export function encodeSelection(
  union: ReadonlySet<string>,
  { spellings, supportedIsogramSets }: Selection,
) {
  return Buffer.concat([
    mask(union, spellings),
    mask(isogramSets(spellings), supportedIsogramSets),
  ]);
}

export function decodeSelection(
  union: ReadonlySet<string>,
  bytes: Buffer,
): Selection {
  const start = byteLength(union.size);
  const spellings = selected(union, bytes.subarray(0, start));
  const supportedIsogramSets = selected(
    isogramSets(spellings),
    bytes.subarray(start),
  );
  return { spellings, supportedIsogramSets };
}
