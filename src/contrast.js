// Colour maths for View → Accessibility (src/view.js): WCAG contrast, readable colours, high
// contrast pairs. No page needed, so it is unit tested.

export const CONTRASTS = {
  off: ['Off'],
  auto: ['Automatic (black on white or white on black)'],
  accent: ['Accent colour'],
  yellowBlack: ['Yellow on black', '#ffff00', '#000000'],
  blackYellow: ['Black on yellow', '#000000', '#ffff00'],
  blueWhite: ['Blue on white', '#000080', '#ffffff'],
  whiteBlue: ['White on blue', '#ffffff', '#000080'],
  custom: ['Chosen colours…'],
};
export const hexToRgb = (hex) => {
  const v = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim())?.[1];
  return v ? [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16)) : null;
};
export const rgbToHex = (rgb) => `#${rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;
const linear = (v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
export const luminance = (rgb) => 0.2126 * linear(rgb[0]) + 0.7152 * linear(rgb[1]) + 0.0722 * linear(rgb[2]);
/** WCAG contrast between two colours (1 to 21). */
export function contrast(a, b) {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
export const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
/** `rgb` moved toward white (on a dark ground) or black (on a light one) until it reaches `ratio`. */
export function readableOn(rgb, ground, ratio = 7) {
  const target = luminance(ground) < 0.5 ? [255, 255, 255] : [0, 0, 0];
  let out = rgb;
  for (let step = 1; step <= 20 && contrast(out, ground) < ratio; step++) out = mix(rgb, target, step / 20);
  return out.map(Math.round);
}
export function hslToRgb(h, s, l) {
  s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  return [0, 8, 4].map((n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)))));
}

/** The text and background colours of a high contrast choice, on a dark or a light page. */
export function contrastColours(v, dark, accent) {
  const black = [0, 0, 0];
  const white = [255, 255, 255];
  if (v.contrast === 'auto') return dark ? [white, black] : [black, white];
  if (v.contrast === 'accent') { const ground = dark ? black : white; return [readableOn(accent, ground, 7), ground]; }
  if (v.contrast === 'custom') return [hexToRgb(v.hcText) || white, hexToRgb(v.hcSurface) || black];
  const pair = CONTRASTS[v.contrast];
  return pair?.[1] ? [hexToRgb(pair[1]), hexToRgb(pair[2])] : null;
}

