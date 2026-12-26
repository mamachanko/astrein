import {
  countEvents,
  validateSpielzettel,
  type Spielzettel,
} from "../../rules/spielzettel.ts";

const maxSpielzettelBytes = 65536;

async function encode(record: Spielzettel, page: string) {
  const json = new Blob([JSON.stringify(record)]);
  if (json.size > maxSpielzettelBytes) return;
  const gzip = json.stream().pipeThrough(new CompressionStream("gzip"));
  const bytes = new Uint8Array(await new Response(gzip).arrayBuffer());
  const data = btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
  return new URL(`?runde=${record.v}#z=${data}`, page).href;
}

// Version 40 at high error correction holds 1273 bytes in QR byte mode.
// Both URL serialization and the unpadded Base64url fragment are ASCII.
const maxUrlLength = 1273;

export async function spielzettelUrl(record: Spielzettel, page: string) {
  const full = await encode(record, page);
  if (full && full.length <= maxUrlLength) return full;
  const { details } = record;
  if (details && "events" in details) {
    const counts = countEvents(details.events);
    const compact = await encode(
      { ...record, details: { minutes: details.minutes, counts } },
      page,
    );
    if (compact && compact.length <= maxUrlLength) return compact;
  }
  throw new Error("Spielzettel too large for QR code");
}

export async function readSpielzettel(hash: string) {
  if (hash.length > 4096 + 3 || !/^#z=[A-Za-z0-9_-]+$/.test(hash)) return;
  try {
    const binary = atob(
      hash.slice(3).replaceAll("-", "+").replaceAll("_", "/"),
    );
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    const stream = new Blob([bytes])
      .stream()
      .pipeThrough(new DecompressionStream("gzip"));
    const json = new Uint8Array(maxSpielzettelBytes);
    let used = 0;
    for await (const chunk of stream) {
      if (used + chunk.length > json.length) return;
      json.set(chunk, used);
      used += chunk.length;
    }
    const text = new TextDecoder("utf-8", { fatal: true }).decode(
      json.subarray(0, used),
    );
    return validateSpielzettel(JSON.parse(text));
  } catch {
    // Invalid Base64, gzip, UTF-8 and JSON all mean an unreadable link.
    return;
  }
}
