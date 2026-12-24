import { hash } from "node:crypto";
import { gzipSync } from "node:zlib";

// Preload only in CLI subprocesses. Unexpected requests fail the stderr check,
// even if the decoder handles a network error or ignores a background request.
const { TEST_RELEASE, TEST_EDITION, TEST_FAULT } = process.env;
const name = `${TEST_EDITION}.json.gz`;
const url = `https://github.com/mamachanko/astrein/releases/download/edition-${TEST_EDITION}/${name}`;

globalThis.fetch = async (input, init) => {
  const request = new Request(input, init);
  if (
    !TEST_EDITION ||
    request.method !== "GET" ||
    request.headers.has("authorization") ||
    (request.url !== url && request.url !== `${url}.sha256`)
  ) {
    console.error(`Unexpected request for ${request.url}`);
    return new Response(null, { status: 404 });
  }
  if (!TEST_RELEASE) return new Response(null, { status: 404 });
  const bytes = gzipSync(TEST_RELEASE);
  if (request.url === `${url}.sha256`) {
    const digest =
      TEST_FAULT === "checksum" ? "0".repeat(64) : hash("sha256", bytes);
    return new Response(`${digest}  ${name}\n`);
  }
  if (TEST_FAULT === "interrupt") {
    return new Response(
      new ReadableStream({
        start(controller) {
          controller.enqueue(bytes.subarray(0, 10));
        },
        pull(controller) {
          controller.error(new Error("Disconnected"));
        },
      }),
    );
  }
  return new Response(new Uint8Array(bytes), {
    status: TEST_FAULT === "partial" ? 206 : 200,
  });
};
