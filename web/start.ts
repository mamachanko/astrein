const params = new URLSearchParams(location.search);
const route = params.get("runde");
if (params.has("variant")) {
  await import("./proto.ts");
} else if (route === null) {
  await import("./round/play.ts");
} else {
  const { showSharedRound } = await import("./round/shared.ts");
  await showSharedRound(route);
}
