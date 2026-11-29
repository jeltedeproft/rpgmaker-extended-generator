import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cropBox, cropScale } from '../src/crop.js';
import { createImage } from '../src/recolor.js';

test('the crop box keeps the output shape and stays inside the picture', () => {
  assert.deepEqual(cropBox(null, 600, 900, 144, 144), { x: 228, y: 0, w: 144, h: 144 });
  assert.deepEqual(cropBox({ x: 500, y: 850, w: 200 }, 600, 900, 144, 144), { x: 400, y: 700, w: 200, h: 200 });
  assert.deepEqual(cropBox({ x: 0, y: 0, w: 5000 }, 600, 900, 100, 50), { x: 0, y: 0, w: 600, h: 300 });
});

test('shrinking averages the covered pixels, by their alpha; growing repeats them', () => {
  const img = createImage(4, 1);
  img.data.set([200, 0, 0, 255, 0, 0, 200, 0, 100, 100, 100, 255, 100, 100, 100, 255], 0);
  const small = cropScale(img, { x: 0, y: 0, w: 4, h: 1 }, 2, 1);
  // Left half: one red pixel and one see-through blue one: red, at half alpha.
  assert.deepEqual([...small.data.subarray(0, 4)], [200, 0, 0, 128]);
  assert.deepEqual([...small.data.subarray(4, 8)], [100, 100, 100, 255]);
  const big = cropScale(img, { x: 0, y: 0, w: 2, h: 1 }, 4, 2);
  assert.deepEqual([...big.data.subarray(0, 4)], [200, 0, 0, 255]);
  assert.deepEqual([...big.data.subarray(4, 8)], [200, 0, 0, 255]);
});

test('cropping every frame of a sheet to the same box, and 1 direction', async () => {
  const { cropFrames, firstRows } = await import('../src/crop.js');
  const { createImage } = await import('../src/recolor.js');
  // 2 x 2 frames of 10 x 10; a dot at (4, 3) of every frame, with the frame's number in red.
  const img = createImage(20, 20);
  for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) img.data.set([r * 2 + c + 1, 0, 0, 255], ((r * 10 + 3) * 20 + c * 10 + 4) * 4);
  const out = cropFrames(img, { w: 10, h: 10, cols: 2, rows: 2 }, { x: 2, y: 1, w: 6 });
  assert.deepEqual([out.width, out.height], [12, 12]);
  for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) assert.equal(out.data[((r * 6 + 2) * 12 + c * 6 + 2) * 4], r * 2 + c + 1);
  const one = firstRows(img, 10);
  assert.deepEqual([one.width, one.height], [20, 10]);
  assert.equal(one.data[(3 * 20 + 14) * 4], 2);
});

test('2 directions: a mirrored copy under the sheet, every frame flipped in place', async () => {
  const { withMirrored } = await import('../src/crop.js');
  const { createImage } = await import('../src/recolor.js');
  const img = createImage(20, 10);
  img.data.set([9, 0, 0, 255], (2 * 20 + 1) * 4);
  img.data.set([7, 0, 0, 255], (2 * 20 + 11) * 4);
  const out = withMirrored(img, { w: 10, h: 10, cols: 2, rows: 1 });
  assert.deepEqual([out.width, out.height], [20, 20]);
  assert.equal(out.data[(2 * 20 + 1) * 4], 9, 'the original stays on top');
  assert.equal(out.data[(12 * 20 + 8) * 4], 9, 'frame 1 flipped in place');
  assert.equal(out.data[(12 * 20 + 18) * 4], 7, 'frame 2 flipped in place');
});
