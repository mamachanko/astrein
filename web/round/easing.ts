export function clamp(value: number) {
  return Math.max(0, Math.min(1, value));
}

export function easeOut(value: number) {
  return 1 - (1 - clamp(value)) ** 3;
}

export function easeInOut(value: number) {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
}
