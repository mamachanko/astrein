const route = new URLSearchParams(location.search).get("runde");
if (route === null) {
  await import("./round/play.ts");
} else {
  const { showSharedRound } = await import("./round/shared.ts");
  await showSharedRound(route);
}
