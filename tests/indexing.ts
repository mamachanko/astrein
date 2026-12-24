import { parse } from "parse5";

export function hasNoindex(html: string): boolean {
  const root = parse(html).childNodes.find((node) => node.nodeName === "html");
  if (!root || !("tagName" in root)) return false;

  const head = root.childNodes.find((node) => node.nodeName === "head");
  if (!head || !("tagName" in head)) return false;

  return head.childNodes.some((node) => {
    if (!("tagName" in node) || node.tagName !== "meta") return false;
    const attrs = Object.fromEntries(
      node.attrs.map(({ name, value }) => [name, value]),
    );
    return attrs.name === "robots" && attrs.content === "noindex";
  });
}

export function checkNoindex(html: string, page: string) {
  if (!hasNoindex(html)) throw new Error(`Missing noindex in ${page}`);
}
