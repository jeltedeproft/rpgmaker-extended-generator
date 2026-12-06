// View and accessibility (View → Accessibility…), as in ColorCraft: light or dark, an accent colour,
// high contrast (with colour pairs of your own), a bigger UI and bold text, left-handed (the
// pictures on the left), seeing the pictures as with colour blindness, and full screen. Kept in
// this browser (localStorage), apart from the setups, so it is the same for every pack.

import { CONTRASTS, hexToRgb, rgbToHex, luminance, contrast, mix, hslToRgb, contrastColours } from './contrast.js';

const KEY = 'pixmix-view';
const DEFAULTS = { theme: 'system', accent: 'purple', accentCustom: '#6b4fd8', contrast: 'off', hcText: '#ffffff', hcSurface: '#000000', size: 1, bold: false, leftHanded: false, vision: 'normal' };

// Accent colours: [hue, saturation] (made lighter on a dark page, darker on a light one).
export const ACCENTS = { purple: ['Purple (standard)', 252, 64], blue: ['Blue', 214, 80], pink: ['Pink', 330, 72], red: ['Red', 356, 72], green: ['Green', 135, 55], orange: ['Orange', 24, 85], custom: ['Choose a colour…'] };
export const VISIONS = { normal: 'Normal vision', protanopia: 'Protanopia (red blind)', deuteranopia: 'Deuteranopia (green blind)', tritanopia: 'Tritanopia (blue blind)' };
// How each sees red, green and blue (rows: the red, green and blue seen).
const VISION_MATRICES = {
  protanopia: [0.567, 0.433, 0, 0.558, 0.442, 0, 0, 0.242, 0.758],
  deuteranopia: [0.625, 0.375, 0, 0.7, 0.3, 0, 0, 0.3, 0.7],
  tritanopia: [0.95, 0.05, 0, 0, 0.433, 0.567, 0, 0.475, 0.525],
};

let view = { ...DEFAULTS };
try { view = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* the standard view */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(view)); } catch { /* not kept */ } };

const root = document.documentElement;
const darkMedia = matchMedia('(prefers-color-scheme: dark)');
const isDark = () => (view.theme === 'system' ? darkMedia.matches : view.theme === 'dark');
const PROPS = ['--accent', '--accent-text', '--bg', '--panel', '--text', '--muted', '--line', '--hover', '--hc-checker-a', '--hc-checker-b'];

function accentColour(dark) {
  if (view.accent === 'custom') return hexToRgb(view.accentCustom) || [107, 79, 216];
  const [, h, s] = ACCENTS[view.accent] || ACCENTS.purple;
  return hslToRgb(h, s, dark ? 72 : 50);
}

/** Puts the view settings on the page. */
export function applyView() {
  const dark = isDark();
  if (view.theme === 'system') delete root.dataset.theme;
  else root.dataset.theme = view.theme;
  for (const p of PROPS) root.style.removeProperty(p);
  // The accent: buttons picked, tabs, marks (the standard purple: the stylesheet's own).
  const accent = accentColour(dark);
  if (view.accent !== 'purple') {
    root.style.setProperty('--accent', rgbToHex(accent));
    root.style.setProperty('--accent-text', luminance(accent) > 0.4 ? '#14121a' : '#ffffff');
  }
  // High contrast: text and lines in one colour on one background; pictures keep their colours.
  const hc = view.contrast !== 'off' && contrastColours(view, dark, accent);
  if (hc) {
    const [text, surface] = hc;
    root.dataset.hc = '';
    for (const [p, c] of [['--bg', surface], ['--panel', surface], ['--text', text], ['--muted', text], ['--line', text],
      ['--hover', mix(surface, text, 0.22)], ['--accent', text], ['--accent-text', surface],
      ['--hc-checker-a', surface], ['--hc-checker-b', mix(surface, text, 0.25)]]) root.style.setProperty(p, rgbToHex(c));
  } else delete root.dataset.hc;
  root.style.zoom = view.size !== 1 ? String(view.size) : '';
  root.style.setProperty('--ui-zoom', String(view.size || 1));
  if (view.bold) root.dataset.bold = '';
  else delete root.dataset.bold;
  if (view.leftHanded) root.dataset.leftHanded = '';
  else delete root.dataset.leftHanded;
  if (view.vision !== 'normal' && VISION_MATRICES[view.vision]) {
    root.dataset.vision = view.vision;
    const m = VISION_MATRICES[view.vision];
    document.getElementById('vision-matrix')?.setAttribute('values', `${m.slice(0, 3).join(' ')} 0 0 ${m.slice(3, 6).join(' ')} 0 0 ${m.slice(6).join(' ')} 0 0 0 0 0 1 0`);
  } else delete root.dataset.vision;
  checkReadable();
}

/** The way out when the colours picked make the page unreadable: a button no setting can restyle. */
function checkReadable() {
  const button = document.getElementById('view-emergency');
  if (!button) return;
  const css = getComputedStyle(root);
  const rgb = (p) => hexToRgb(css.getPropertyValue(p).trim()) || null;
  const text = rgb('--text');
  const bg = rgb('--bg');
  button.hidden = !(text && bg && contrast(text, bg) < 3);
}

export function resetViewColours() {
  Object.assign(view, { theme: DEFAULTS.theme, accent: DEFAULTS.accent, contrast: DEFAULTS.contrast, vision: DEFAULTS.vision });
  save();
  applyView();
  renderViewDialog();
}

function renderViewDialog() {
  const $ = (id) => document.getElementById(id);
  if (!$('view-dialog')) return;
  $('view-theme').value = view.theme;
  $('view-accent').value = view.accent;
  $('view-accent-custom').value = view.accentCustom;
  $('view-accent-custom').hidden = view.accent !== 'custom';
  $('view-contrast').value = view.contrast;
  $('view-hc-text').value = view.hcText;
  $('view-hc-surface').value = view.hcSurface;
  $('view-hc-custom').hidden = view.contrast !== 'custom';
  const pair = hexToRgb(view.hcText) && hexToRgb(view.hcSurface) ? contrast(hexToRgb(view.hcText), hexToRgb(view.hcSurface)) : 0;
  $('view-hc-ratio').textContent = `Contrast ${pair.toFixed(1)} : 1${pair < 7 ? ' (7 : 1 or more reads best)' : ''}`;
  $('view-size').value = String(view.size);
  $('view-bold').checked = view.bold;
  $('view-left').checked = view.leftHanded;
  $('view-vision').value = view.vision;
}

function fill(select, entries) {
  select.replaceChildren(...entries.map(([value, label]) => Object.assign(document.createElement('option'), { value, textContent: label })));
}

function wire() {
  const $ = (id) => document.getElementById(id);
  if (!$('view-dialog')) return;
  fill($('view-accent'), Object.entries(ACCENTS).map(([k, v]) => [k, v[0]]));
  fill($('view-contrast'), Object.entries(CONTRASTS).map(([k, v]) => [k, v[0]]));
  fill($('view-vision'), Object.entries(VISIONS));
  const change = (id, set, event = 'change') => $(id).addEventListener(event, () => { set($(id)); save(); applyView(); renderViewDialog(); });
  change('view-theme', (e) => { view.theme = e.value; });
  change('view-accent', (e) => { view.accent = e.value; });
  change('view-accent-custom', (e) => { view.accentCustom = e.value; }, 'input');
  change('view-contrast', (e) => { view.contrast = e.value; });
  change('view-hc-text', (e) => { view.hcText = e.value; }, 'input');
  change('view-hc-surface', (e) => { view.hcSurface = e.value; }, 'input');
  change('view-size', (e) => { view.size = Number(e.value) || 1; });
  change('view-bold', (e) => { view.bold = e.checked; });
  change('view-left', (e) => { view.leftHanded = e.checked; });
  change('view-vision', (e) => { view.vision = e.value; });
  $('view-reset').addEventListener('click', resetViewColours);
  $('view-emergency').addEventListener('click', resetViewColours);
  $('open-view').addEventListener('click', () => { renderViewDialog(); $('view-dialog').showModal(); });
  const fullscreen = () => { $('view-fullscreen').textContent = document.fullscreenElement ? 'Leave full screen' : 'Full screen'; };
  $('view-fullscreen').addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else root.requestFullscreen?.().catch(() => {});
  });
  document.addEventListener('fullscreenchange', fullscreen);
  darkMedia.addEventListener?.('change', applyView);
}

wire();
applyView();
