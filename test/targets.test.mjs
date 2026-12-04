import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inflateSync } from 'node:zlib';
import { createImage } from '../src/recolor.js';
import { exportSheet, fitFrames, targetOf, EXPORT_TARGETS } from '../src/targets.js';
import { toIndexed, encodeIndexedPng } from '../src/png8.js';

/** A walk sheet of 3 x 4 frames of 48 x 48, each frame a solid block coloured by its row. */
function walk() {
  const img = createImage(144, 192);
  for (let y = 0; y < 192; y++) for (let x = 0; x < 144; x++) {
    const row = Math.floor(y / 48);
    if (x % 48 >= 8 && x % 48 < 40 && y % 48 >= 16) img.data.set([row * 60, 10, 10, 255], (y * 144 + x) * 4);
  }
  return img;
}
const frame = { w: 48, h: 48, cols: 3, rows: 4 };

test('each RPG Maker gets the files it reads; MV / MZ is the preset', () => {
  assert.equal(EXPORT_TARGETS[0][0], 'mz');
  assert.equal(targetOf('rm'), 'mz');
  assert.equal(exportSheet('mz', 'TV', walk(), frame, 'Hero').file, '$Hero.png');
  assert.equal(exportSheet('mz', 'TV', walk(), frame, 'Hero', { noShift: true }).file, '!$Hero.png');
  assert.equal(exportSheet('any', 'TV', walk(), frame, 'Hero').file, 'Hero_walk.png');
  assert.ok(exportSheet('vx', 'SV', walk(), frame, 'Hero').skip);
  const face = exportSheet('vx', 'FG', createImage(144, 144), { w: 144, h: 144, cols: 1, rows: 1 }, 'Hero');
  assert.deepEqual([face.image.width, face.image.height], [96, 96]);
  const xp = exportSheet('xp', 'TV', walk(), frame, 'Hero');
  assert.deepEqual([xp.image.width, xp.image.height, xp.file], [192, 192, 'Hero.png']);
  assert.ok(exportSheet('xp', 'FG', walk(), frame, 'Hero').skip);
});

test('2000 / 2003: a 288 x 256 charset, frames 24 x 32, rows up, right, down, left, in 256 colours', () => {
  const out = exportSheet('rm2k', 'TV', walk(), frame, 'Hero');
  assert.deepEqual([out.image.width, out.image.height, out.file, out.indexed], [288, 256, 'Hero_charset.png', true]);
  // Row 0 of the charset is "up": MV's row 3 (red 180).
  const red = (x, y) => out.image.data[(y * 288 + x) * 4];
  assert.equal(red(12, 31), 180);
  assert.equal(red(12, 63), 120); // row 1 is "right": MV's row 2
  assert.equal(out.image.data[(63 * 288 + 12) * 4 + 3], 255);
  // Only the first of the 8 places is used.
  assert.equal(out.image.data[(31 * 288 + 80) * 4 + 3], 0);
  const face = exportSheet('rm2k', 'FG', createImage(144, 144), { w: 144, h: 144, cols: 1, rows: 1 }, 'Hero');
  assert.deepEqual([face.image.width, face.image.height], [192, 192]);
});

test('frames fit inside a smaller size, keeping proportions, standing on the bottom', () => {
  const img = createImage(4, 4);
  img.data.fill(255);
  const out = fitFrames(img, { w: 4, h: 4, cols: 1, rows: 1 }, 2, 3);
  assert.deepEqual([out.width, out.height], [2, 3]);
  assert.equal(out.data[3], 0); // the top row is empty
  assert.equal(out.data[(2 * 2 + 1) * 4 + 3], 255);
});

test('256-colour PNG: index 0 see-through, too many colours brought down to 255', async () => {
  const img = createImage(32, 32);
  for (let i = 0; i < 1024; i++) img.data.set([i & 255, (i >> 2) & 255, 7, i % 5 ? 255 : 0], i * 4);
  const { palette, pixels } = toIndexed(img);
  assert.ok(palette.length <= 256);
  assert.equal(pixels[0], 0);
  assert.ok(pixels[1] > 0);
  const png = await encodeIndexedPng(img);
  assert.deepEqual([...png.subarray(1, 4)], [80, 78, 71]);
  const view = new DataView(png.buffer);
  assert.equal(view.getUint32(16), 32);
  assert.equal(png[24], 8);
  assert.equal(png[25], 3);
  // The pixel rows inflate back: a filter byte and 32 indexes each.
  const idat = png.indexOf(73, 33); // 'I' of IDAT after IHDR
  const at = [...png.keys()].find((i) => png[i] === 73 && png[i + 1] === 68 && png[i + 2] === 65 && png[i + 3] === 84);
  assert.ok(idat > 0 && at > 0);
  const len = view.getUint32(at - 4);
  assert.equal(inflateSync(png.subarray(at + 4, at + 4 + len)).length, 33 * 32);
});
