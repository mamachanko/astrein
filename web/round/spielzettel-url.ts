import {
  countEvents,
  maxSpielzettelBytes,
  type Spielzettel,
} from "../../rules/spielzettel.ts";

async function encode(record: Spielzettel, page: string) {
  const json = new Blob([JSON.stringify(record)]);
  if (json.size > maxSpielzettelBytes) return;
  const gzip = json.stream().pipeThrough(new CompressionStream("gzip"));
  const bytes = new Uint8Array(await new Response(gzip).arrayBuffer());
  const data = btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
  return new URL(`?runde=1#z=${data}`, page).href;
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
