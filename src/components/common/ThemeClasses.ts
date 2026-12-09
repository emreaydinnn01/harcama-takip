/**
 * Token-driven chart & categorical swatch palette derived strictly from
 * Hallmark Furrow tokens (zero literal hex values outside tokens.css).
 */
export const FURROW_SERIES_TOKENS = [
  'var(--color-accent)',
  'var(--color-ink)',
  'var(--color-green)',
  'var(--color-water)',
  'var(--color-contour)',
  'var(--color-muted)',
  'var(--color-ink-2)',
  'var(--color-grid-strong)',
] as const;

export function getSeriesToken(index: number): string {
  return FURROW_SERIES_TOKENS[index % FURROW_SERIES_TOKENS.length];
}
