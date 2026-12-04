// 256-colour PNG files, as RPG Maker 2000 and 2003 need: a palette of at most 256 colours, the first
// one drawn see-through. Pictures with more colours are brought down to 255 (plus see-through)
// by using fewer shades of each colour channel, as little as needed. Pure, apart from the
// browser's (or Node's) CompressionStream.

import { crc32 } from './zip.js';

/**
 * The palette and pixels of a picture in at most 255 colours, index 0 see-through.
 * @returns {{palette:number[][], pixels:Uint8Array, key:number[]}} key: the colour of index 0
 */
export function toIndexed(image) {
  const { data, width, height } = image;
  let bits = 8;
  let colours;
  for (; bits >= 1; bits--) {
    const drop = 8 - bits;
    colours = new Map();
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 128) continue;
      const c = ((data[i] >> drop) << 16) | ((data[i + 1] >> drop) << 8) | (data[i + 2] >> drop);
      if (!colours.has(c)) colours.set(c, colours.size + 1);
      if (colours.size > 255) break;
    }
    if (colours.size <= 255) break;
  }
  const drop = 8 - bits;
  // Back to 0..255: the middle of each band of shades (full shades stay as they are).
  const widen = (v) => (drop ? Math.min(255, (v << drop) | (1 << (drop - 1))) : v);
  const palette = [...colours.keys()].map((c) => [widen(c >> 16), widen((c >> 8) & 255), widen(c & 255)]);
  // The see-through colour: one no pixel has (pink, else another).
  const used = new Set(palette.map(([r, g, b]) => (r << 16) | (g << 8) | b));
  const key = [[255, 0, 255], [0, 255, 0], [0, 255, 255], [255, 255, 0]].find(([r, g, b]) => !used.has((r << 16) | (g << 8) | b)) || [1, 2, 3];
  const pixels = new Uint8Array(width * height);
  for (let p = 0, i = 0; i < data.length; i += 4, p++) {
    if (data[i + 3] < 128) continue;
    pixels[p] = colours.get(((data[i] >> drop) << 16) | ((data[i + 1] >> drop) << 8) | (data[i + 2] >> drop));
  }
  return { palette: [key, ...palette], pixels, key };
}

function chunk(type, body) {
  const out = new Uint8Array(12 + body.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, body.length);
  const typed = new TextEncoder().encode(type);
  out.set(typed, 4);
  out.set(body, 8);
  view.setUint32(8 + body.length, crc32(out.subarray(4, 8 + body.length)));
  return out;
}

async function zlib(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** The picture as an 8-bit palette PNG file (index 0 see-through). */
export async function encodeIndexedPng(image) {
  const { palette, pixels } = toIndexed(image);
  const { width, height } = image;
  const header = new Uint8Array(13);
  const hv = new DataView(header.buffer);
  hv.setUint32(0, width);
  hv.setUint32(4, height);
  header.set([8, 3, 0, 0, 0], 8); // 8 bits, palette, deflate, no filter choice, not interlaced
  const rows = new Uint8Array((width + 1) * height);
  for (let y = 0; y < height; y++) rows.set(pixels.subarray(y * width, (y + 1) * width), y * (width + 1) + 1);
  const parts = [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('PLTE', new Uint8Array(palette.flat())),
    chunk('tRNS', new Uint8Array([0])),
    chunk('IDAT', await zlib(rows)),
    chunk('IEND', new Uint8Array(0)),
  ];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
