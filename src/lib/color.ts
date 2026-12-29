const DEFAULT_INK_DARK = '#0B0B0D';
const DEFAULT_INK_LIGHT = '#F4F3EF';

function parseHexChannels(hex: string): [number, number, number] | null {
  const clean = hex.replace('#', '').trim();
  if (clean.length !== 6) return null;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
  return [r, g, b];
}

export function hexToRgbTriplet(hex: string): string {
  const rgb = parseHexChannels(hex);
  if (!rgb) return '11 11 13';
  return `${rgb[0]} ${rgb[1]} ${rgb[2]}`;
}

export function getContrastingInk(hex: string): string {
  const rgb = parseHexChannels(hex);
  if (!rgb) return DEFAULT_INK_DARK;
  const toLinear = (c: number): number => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const luminance = 0.2126 * toLinear(rgb[0]) + 0.7152 * toLinear(rgb[1]) + 0.0722 * toLinear(rgb[2]);
  return luminance > 0.42 ? DEFAULT_INK_DARK : DEFAULT_INK_LIGHT;
}
