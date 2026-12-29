export function rateFor(denominator: number) {
  return (count: number) => ({
    count,
    percent: denominator
      ? Number(((100 * count) / denominator).toFixed(2))
      : null,
  });
}
