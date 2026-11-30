// Asset types: RPG Maker pictures other than characters (icons, faces, balloons, tiles, window
// skins, backgrounds...), built from parts like a character (sheet "PIC": pictures you assign as
// Asset parts) and changed like one (recolour, split, move). Each type knows its grid in each
// engine, so it can be converted between them (MV/MZ 32 px icons to VX Ace 24 px...).
// Pure: no DOM. Sizes: the MZ help (01_11_01) for MV/MZ; VX Ace, XP and 2000/2003 from their
// standard layouts (not checked against every RTP).

import { createImage } from './recolor.js';

/** Engines, in the order offered. MV and MZ share their sizes. */
export const ENGINES = { MZ: 'MV / MZ', VXA: 'VX / VX Ace', XP: 'XP', RM2K: '2000 / 2003' };

/**
 * Per type: label, the img folder it goes in, and per engine the cell size (cw x ch), columns and
 * rows (rows 0: as many as the picture has), or `any: true` (one picture of any size), or a whole
 * picture size (w x h).
 */
export const ASSET_TYPES = {
  iconset: { label: 'IconSet (icons)', folder: 'img/system/IconSet.png', note: 'icons in rows of 16',
    engines: { MZ: { cw: 32, ch: 32, cols: 16, rows: 0 }, VXA: { cw: 24, ch: 24, cols: 16, rows: 0 }, XP: { cw: 24, ch: 24, cols: 1, rows: 1 } } },
  faces: { label: 'Faces', folder: 'img/faces', note: '8 faces, 4 across and 2 down',
    engines: { MZ: { cw: 144, ch: 144, cols: 4, rows: 2 }, VXA: { cw: 96, ch: 96, cols: 4, rows: 2 }, RM2K: { cw: 48, ch: 48, cols: 4, rows: 4 } } },
  balloon: { label: 'Balloon (speech balloons)', folder: 'img/system/Balloon.png', note: '8 frames across, one balloon per row',
    engines: { MZ: { cw: 48, ch: 48, cols: 8, rows: 15 }, VXA: { cw: 32, ch: 32, cols: 8, rows: 10 } } },
  states: { label: 'States (side-view state icons)', folder: 'img/system/States.png', note: '8 frames across, one state per row',
    engines: { MZ: { cw: 96, ch: 96, cols: 8, rows: 0 } } },
  weapons: { label: 'Weapons (side-view attacks)', folder: 'img/system/Weapons1.png', note: '3 frames per weapon, 2 weapons across, 6 down',
    engines: { MZ: { cw: 96, ch: 64, cols: 6, rows: 6 } } },
  enemy: { label: 'Enemy', folder: 'img/enemies or img/sv_enemies', note: 'one picture, any size (even widths draw sharpest)',
    engines: { MZ: { any: true }, VXA: { any: true }, XP: { any: true }, RM2K: { any: true } } },
  tilesBE: { label: 'Tileset B–E (upper layer)', folder: 'img/tilesets', note: '16 x 16 tiles; leave the top-left tile of B empty',
    engines: { MZ: { cw: 48, ch: 48, cols: 16, rows: 16 }, VXA: { cw: 32, ch: 32, cols: 16, rows: 16 } } },
  tilesA5: { label: 'Tileset A5 (plain floor tiles)', folder: 'img/tilesets', note: '8 x 16 tiles',
    engines: { MZ: { cw: 48, ch: 48, cols: 8, rows: 16 }, VXA: { cw: 32, ch: 32, cols: 8, rows: 16 } } },
  window: { label: 'Window skin', folder: 'img/system/Window.png', note: 'background, frame, cursor, arrows and text colours',
    engines: { MZ: { w: 192, h: 192 }, VXA: { w: 128, h: 128 } } },
  battleback: { label: 'Battleback', folder: 'img/battlebacks1 (floor) and battlebacks2 (walls)', note: 'floor and walls as two parts; front view shows the top, side view the bottom',
    engines: { MZ: { w: 1000, h: 740 }, VXA: { w: 640, h: 480 } } },
  parallax: { label: 'Parallax (looping background)', folder: 'img/parallaxes', note: 'any size; its edges must join up to loop',
    engines: { MZ: { any: true }, VXA: { any: true }, XP: { any: true }, RM2K: { any: true } } },
  title: { label: 'Title screen', folder: 'img/titles1 (background) and titles2 (frame)', note: 'background and frame as two parts',
    engines: { MZ: { w: 816, h: 624 }, VXA: { w: 544, h: 416 }, XP: { w: 640, h: 480 }, RM2K: { w: 320, h: 240 } } },
  picture: { label: 'Picture (any)', folder: 'img/pictures', note: 'any size',
    engines: { MZ: { any: true }, VXA: { any: true }, XP: { any: true }, RM2K: { any: true } } },
};

/** The grid of an asset type in an engine, for a picture of this size: {w, h, cols, rows} of its cells. */
export function assetGrid(type, engine, width, height) {
  const e = ASSET_TYPES[type]?.engines?.[engine];
  if (!e || e.any || !width || !height) return { w: width, h: height, cols: 1, rows: 1 };
  if (e.w) return { w: e.w, h: e.h, cols: 1, rows: 1 };
  const cols = Math.max(1, Math.min(e.cols, Math.floor(width / e.cw) || 1));
  return { w: e.cw, h: e.ch, cols, rows: Math.max(1, Math.floor(height / e.ch) || 1) };
}

/** A picture resized for pixel art: grown by whole pixels (nearest), then shrunk by averaging. */
export function resizePixels(image, w, h) {
  if (image.width === w && image.height === h) return image;
  // Grow to a whole multiple at least as big, so shrinking averages whole pixels.
  const k = Math.max(1, Math.ceil(Math.max(w / image.width, h / image.height)));
  let src = image;
  if (k > 1) {
    src = createImage(image.width * k, image.height * k);
    for (let y = 0; y < src.height; y++) {
      for (let x = 0; x < src.width; x++) {
        const i = ((Math.floor(y / k) * image.width) + Math.floor(x / k)) * 4;
        src.data.set(image.data.subarray(i, i + 4), (y * src.width + x) * 4);
      }
    }
  }
  if (src.width === w && src.height === h) return src;
  // Area average, colours weighed by how solid they are (no dark fringes at the edges).
  const out = createImage(w, h);
  const sx = src.width / w;
  const sy = src.height / h;
  for (let y = 0; y < h; y++) {
    const y0 = y * sy;
    const y1 = y0 + sy;
    for (let x = 0; x < w; x++) {
      const x0 = x * sx;
      const x1 = x0 + sx;
      let r = 0, g = 0, b = 0, a = 0, area = 0;
      for (let yy = Math.floor(y0); yy < Math.ceil(y1); yy++) {
        const fy = Math.min(yy + 1, y1) - Math.max(yy, y0);
        for (let xx = Math.floor(x0); xx < Math.ceil(x1); xx++) {
          const f = (Math.min(xx + 1, x1) - Math.max(xx, x0)) * fy;
          const i = (yy * src.width + xx) * 4;
          const al = src.data[i + 3] * f;
          r += src.data[i] * al; g += src.data[i + 1] * al; b += src.data[i + 2] * al; a += al; area += f;
        }
      }
      const o = (y * w + x) * 4;
      if (a > 0) { out.data[o] = r / a; out.data[o + 1] = g / a; out.data[o + 2] = b / a; }
      // Pixel art stays crisp: nearly solid is solid, nearly gone is gone.
      const alpha = a / area;
      out.data[o + 3] = alpha > 200 ? 255 : alpha < 40 ? 0 : alpha;
    }
  }
  return out;
}

/**
 * An asset made in one engine, for another: each cell resized to the other engine's cell size and
 * laid out in its grid (cells in reading order: 8 faces of 4 x 2 become the first 2 rows of a 2000
 * FaceSet of 4 x 4); whole pictures resized. null when the type has no such picture there.
 */
export function convertAsset(image, type, from, to) {
  const a = ASSET_TYPES[type]?.engines?.[from];
  const b = ASSET_TYPES[type]?.engines?.[to];
  if (!image || !a || !b) return null;
  if (from === to || (a.any && b.any)) return image;
  if (a.any || b.any) return image;
  if (b.w) return resizePixels(image, b.w, b.h);
  if (a.w) return resizePixels(image, b.cw * b.cols, b.ch * (b.rows || 1));
  const g = assetGrid(type, from, image.width, image.height);
  const count = g.cols * g.rows;
  const cols = b.cols;
  const rows = b.rows || Math.ceil(count / cols);
  const out = createImage(b.cw * cols, b.ch * rows);
  for (let n = 0; n < Math.min(count, cols * rows); n++) {
    const cell = createImage(g.w, g.h);
    const cx = (n % g.cols) * g.w;
    const cy = Math.floor(n / g.cols) * g.h;
    for (let y = 0; y < g.h; y++) cell.data.set(image.data.subarray(((cy + y) * image.width + cx) * 4, ((cy + y) * image.width + cx + g.w) * 4), y * g.w * 4);
    const small = resizePixels(cell, b.cw, b.ch);
    const ox = (n % cols) * b.cw;
    const oy = Math.floor(n / cols) * b.ch;
    for (let y = 0; y < b.ch; y++) out.data.set(small.data.subarray(y * b.cw * 4, (y + 1) * b.cw * 4), ((oy + y) * out.width + ox) * 4);
  }
  return out;
}

/**
 * A parallax made to loop: a band at each edge blended with the opposite edge, so the right edge
 * runs into the left and the bottom into the top without a seam.
 */
export function loopEdges(image, band = 16) {
  const out = createImage(image.width, image.height);
  out.data.set(image.data);
  const { width: w, height: h } = image;
  const bx = Math.min(band, Math.floor(w / 4));
  const by = Math.min(band, Math.floor(h / 4));
  const blend = (i, j, t) => { for (let c = 0; c < 4; c++) out.data[i + c] = Math.round(out.data[i + c] * (1 - t) + image.data[j + c] * t); };
  // Across: near the right edge, more and more of the left edge (and the other way round).
  for (let y = 0; y < h; y++) {
    for (let k = 0; k < bx; k++) {
      const t = 0.5 * (1 - (k + 0.5) / bx);
      blend((y * w + (w - 1 - k)) * 4, (y * w + k) * 4, t);
      blend((y * w + k) * 4, (y * w + (w - 1 - k)) * 4, t);
    }
  }
  const across = createImage(w, h);
  across.data.set(out.data);
  for (let x = 0; x < w; x++) {
    for (let k = 0; k < by; k++) {
      const t = 0.5 * (1 - (k + 0.5) / by);
      const bottom = ((h - 1 - k) * w + x) * 4;
      const top = (k * w + x) * 4;
      for (let c = 0; c < 4; c++) {
        const b = across.data[bottom + c];
        const a = across.data[top + c];
        out.data[bottom + c] = Math.round(b * (1 - t) + a * t);
        out.data[top + c] = Math.round(a * (1 - t) + b * t);
      }
    }
  }
  return out;
}
