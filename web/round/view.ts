export function element<T extends Element = HTMLElement>(
  selector: string,
  root: ParentNode = document,
) {
  const match = root.querySelector<T>(selector);
  if (!match) throw new Error(`Missing round element: ${selector}`);
  return match;
}

export function germanDate(date: string) {
  return date.split("-").reverse().join(".");
}
