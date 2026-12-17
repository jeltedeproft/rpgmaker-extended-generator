import { test } from 'node:test';
import assert from 'node:assert/strict';
import { split8, diagonalFallback, join8 } from '../src/dir8.js';
import { guessSheet } from '../src/suggest.js';
import { createImage } from '../src/recolor.js';

const rowsOf = (img) => [...Array(img.height).keys()].map((y) => img.data[y * img.width * 4]);

test('an 8-direction sheet: walk rows, then diagonals; 4-direction parts face the side', () => {
  const sheet = createImage(1, 8);
  for (let r = 0; r < 8; r++) sheet.data.set([r + 1, 0, 0, 255], r * 4);
  const { walk, diagonal } = split8(sheet);
  assert.deepEqual(rowsOf(walk), [1, 2, 3, 4]);
  assert.deepEqual(rowsOf(diagonal), [5, 6, 7, 8]);
  assert.deepEqual(rowsOf(join8(walk, diagonal)), [1, 2, 3, 4, 5, 6, 7, 8]);
  // Down-left and up-left show the left row, down-right and up-right the right row.
  assert.deepEqual(rowsOf(diagonalFallback(walk)), [2, 3, 2, 3]);
  assert.equal(guessSheet(144, 384).sheet, 'DIR8');
});

test('the earlier warped diagonals: the front turned toward the side, one outline, never a second head', async () => {
  const { warpedDiagonals: diagonalsOf } = await import('../src/dir8.js');
  const { createImage } = await import('../src/recolor.js');
  // 1 column, 4 rows of 20 x 20: down is a red dot in the middle; left is a blue block far right,
  // where the front has nothing.
  const walk = createImage(20, 80);
  const dot = (row, x, rgb) => walk.data.set([...rgb, 255], ((row * 20 + 10) * 20 + x) * 4);
  dot(0, 10, [255, 0, 0]);
  for (let x = 15; x < 19; x++) dot(1, x, [0, 0, 255]);
  const d = diagonalsOf(walk, 'turned');
  const at = (row, x) => [...d.data.subarray(((row * 20 + 10) * 20 + x) * 4, ((row * 20 + 10) * 20 + x) * 4 + 4)];
  const red = [...Array(20).keys()].filter((x) => at(0, x)[0] === 255);
  const blue = [...Array(20).keys()].filter((x) => at(0, x)[2] === 255);
  assert.ok(red.length && red.every((x) => x < 10), `the face moves left: ${red}`);
  assert.deepEqual(blue, [], 'the side picture adds nothing outside the outline');
});

test('the earlier warped diagonals: face parts (eyes, mouth...) move further toward the turn than the head', async () => {
  const { warpedDiagonals: diagonalsOf } = await import('../src/dir8.js');
  const { createImage } = await import('../src/recolor.js');
  const walk = createImage(20, 80);
  walk.data.set([255, 0, 0, 255], ((10) * 20 + 10) * 4);
  const leftmost = (img) => [...Array(20).keys()].find((x) => img.data[(10 * 20 + x) * 4 + 3]);
  for (const mode of ['turned', 'more']) {
    assert.ok(leftmost(diagonalsOf(walk, mode, true)) < leftmost(diagonalsOf(walk, mode)), mode);
  }
});

test('the earlier warped diagonals: going up, only head parts show their side; the body does not', async () => {
  const { warpedDiagonals: diagonalsOf } = await import('../src/dir8.js');
  const { createImage } = await import('../src/recolor.js');
  // Back row: a grey block; left row: a blue block in the same place.
  const walk = createImage(20, 80);
  for (let y = 2; y < 10; y++) for (let x = 2; x < 18; x++) {
    walk.data.set([128, 128, 128, 255], ((60 + y) * 20 + x) * 4);
    walk.data.set([0, 0, 255, 255], ((20 + y) * 20 + x) * 4);
  }
  // Only the head's rows (above the neck): below it the body comes from the side picture.
  const blue = (img) => { let n = 0; for (let i = 40 * 20 * 4; i < 50 * 20 * 4; i += 4) if (img.data[i + 2] === 255 && !img.data[i]) n++; return n; };
  assert.equal(blue(diagonalsOf(walk, 'turned')), 0, 'body: just its back');
  assert.ok(blue(diagonalsOf(walk, 'turned', 'head')) > 0, 'head: its side peeks out');
});

test('the earlier warped diagonals: below the neck, the body of the side picture', async () => {
  const { warpedDiagonals: diagonalsOf } = await import('../src/dir8.js');
  const { createImage } = await import('../src/recolor.js');
  const walk = createImage(20, 80);
  // The left picture: a green leg at row 16, x 6.
  walk.data.set([0, 255, 0, 255], ((20 + 16) * 20 + 6) * 4);
  const d = diagonalsOf(walk, 'turned');
  const row = [...Array(20).keys()].filter((x) => d.data[((16) * 20 + x) * 4 + 1] === 255);
  assert.equal(row.length, 1, 'down-left has the leg of the left picture');
});

test('depth points: a solid shape turns without gaps, a point pulled near moves into the turn', async () => {
  const { depthDiagonals } = await import('../src/dir8.js');
  const { createImage } = await import('../src/recolor.js');
  // 3 x 4 frames of 48: a solid block in every frame, with a red mark in the middle of the front.
  const walk = createImage(144, 192);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) {
    for (let y = 10; y < 40; y++) for (let x = 12; x < 36; x++) walk.data.set([200, 200, 200, 255], ((r * 48 + y) * 144 + c * 48 + x) * 4);
  }
  // Two pixels wide: squeezed to about 80%, a row loses some single pixels.
  for (const x of [23, 24]) walk.data.set([255, 0, 0, 255], ((20) * 144 + 48 + x) * 4);
  const filled = (img, row, y) => { const xs = []; for (let x = 48; x < 96; x++) if (img.data[((row * 48 + y) * 144 + x) * 4 + 3]) xs.push(x); return xs; };
  const red = (img, row, y) => { for (let x = 48; x < 96; x++) if (img.data[((row * 48 + y) * 144 + x) * 4] === 255 && !img.data[((row * 48 + y) * 144 + x) * 4 + 1]) return x - 48; return -1; };
  const plain = depthDiagonals(walk, { angle: 35 });
  for (const row of [0, 1, 2, 3]) {
    const xs = filled(plain, row, 20);
    assert.equal(xs.length, xs[xs.length - 1] - xs[0] + 1, `row ${row}: no gaps`);
  }
  // Down-left: the dot moves left of the middle; pulled nearer by a point, further still.
  const pulled = depthDiagonals(walk, { angle: 35, front: [{ x: 0.5, y: 20.5 / 48, z: 0.1, r: 0.2 }] });
  assert.ok(red(plain, 0, 20) < 24, `down-left: ${red(plain, 0, 20)}`);
  assert.ok(red(pulled, 0, 20) < red(plain, 0, 20), `pulled: ${red(pulled, 0, 20)} < ${red(plain, 0, 20)}`);
  // Down-right: the other way.
  assert.ok(red(plain, 1, 20) > 24, `down-right: ${red(plain, 1, 20)}`);
});

test('depth points: each diagonal uses the two pictures it lies between; points per picture and per frame', async () => {
  const { depthDiagonals, depthPointsOf } = await import('../src/dir8.js');
  const { createImage } = await import('../src/recolor.js');
  // Each direction a solid block of its own colour, the left picture's wider than the down one's.
  const walk = createImage(144, 192);
  const colours = [[200, 0, 0], [0, 200, 0], [0, 0, 200], [200, 200, 0]];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) {
    const [x0, x1] = r === 1 ? [4, 44] : [16, 32];
    for (let y = 10; y < 40; y++) for (let x = x0; x < x1; x++) walk.data.set([...colours[r], 255], ((r * 48 + y) * 144 + c * 48 + x) * 4);
  }
  const has = (img, row, colour) => { for (let y = 0; y < 48; y++) for (let x = 48; x < 96; x++) { const i = ((row * 48 + y) * 144 + x) * 4; if (img.data[i + 3] && img.data[i] === colour[0] && img.data[i + 1] === colour[1] && img.data[i + 2] === colour[2]) return true; } return false; };
  const both = depthDiagonals(walk, { angle: 35 });
  // Down-left: the down picture, filled in from the left one; down-right never uses the left one.
  assert.ok(has(both, 0, colours[0]) && has(both, 0, colours[1]), 'down-left: down and left');
  assert.ok(!has(both, 1, colours[1]), 'down-right: no left');
  const one = depthDiagonals(walk, { angle: 35, sides: false });
  assert.ok(!has(one, 0, colours[1]), 'one picture only');
  // Sets made before (front, back) still read as the down and up pictures.
  assert.deepEqual(depthPointsOf({ front: [1], back: [2] }, 'down'), [1]);
  assert.deepEqual(depthPointsOf({ front: [1], back: [2] }, 'up'), [2]);
  assert.deepEqual(depthPointsOf({ views: { left: [3] }, front: [1] }, 'left'), [3]);
  // A point for frame 2 only changes frame 2.
  const p = { x: 0.5, y: 0.5, z: 0.3, r: 0.2, frame: 1 };
  const framed = depthDiagonals(walk, { angle: 35, sides: false, views: { down: [p] } });
  const plain = depthDiagonals(walk, { angle: 35, sides: false });
  const same = (a, b, c) => { for (let y = 0; y < 48; y++) for (let x = c * 48; x < c * 48 + 48; x++) for (let k = 0; k < 4; k++) if (a.data[(y * 144 + x) * 4 + k] !== b.data[(y * 144 + x) * 4 + k]) return false; return true; };
  assert.ok(same(framed, plain, 0) && same(framed, plain, 2), 'frames 1 and 3 as they were');
  assert.ok(!same(framed, plain, 1), 'frame 2 changed');
});

test('one way to make the diagonals: turned by depth, above the neck further than below; one diagonal on its own', async () => {
  const { diagonalsOf, depthDiagonals, DIAGONAL_MODES } = await import('../src/dir8.js');
  const { createImage } = await import('../src/recolor.js');
  assert.deepEqual(Object.keys(DIAGONAL_MODES), ['turned']);
  const walk = createImage(144, 192);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) for (let y = 10; y < 40; y++) for (let x = 12; x < 36; x++) walk.data.set([200, 200, 200, 255], ((r * 48 + y) * 144 + c * 48 + x) * 4);
  // A mark in the head (row 20) and one in the body (row 36), in the same column.
  for (const y of [20, 36]) for (const x of [30, 31]) walk.data.set([255, 0, 0, 255], (y * 144 + 48 + x) * 4);
  const red = (img, row, y) => { for (let x = 48; x < 96; x++) { const i = ((row * 48 + y) * 144 + x) * 4; if (img.data[i] === 255 && !img.data[i + 1]) return x - 48; } return -1; };
  const d = diagonalsOf(walk, 'turned', null);
  // Down-left: the marks (right of the middle) come toward the middle, the head's further.
  assert.ok(red(d, 0, 20) < red(d, 0, 36) && red(d, 0, 36) < 30, `head ${red(d, 0, 20)}, body ${red(d, 0, 36)}`);
  // The neck line lower: row 36 is head too, and moves as far.
  const low = depthDiagonals(walk, { neck: 0.9 });
  assert.equal(red(low, 0, 36), red(low, 0, 20));
  // The far side up: down-right lifts the right half below the neck by 1 pixel, down-left doesn't.
  const solid = createImage(144, 192);
  for (let y = 30; y < 40; y++) for (let x = 10; x < 38; x++) solid.data.set([255, 255, 255, 255], (y * 144 + x) * 4);
  const top = (img, row, x) => { for (let y = 0; y < 48; y++) if (img.data[((row * 48 + y) * 144 + x) * 4 + 3]) return y; return -1; };
  const flat = depthDiagonals(solid, { lift: 0, round: 0 });
  const lifted = depthDiagonals(solid, { lift: 1, round: 0 });
  const xr = 30;
  assert.equal(top(lifted, 1, xr), top(flat, 1, xr) - 1);
  assert.equal(top(lifted, 0, xr), top(flat, 0, xr));
  // Down-right on its own: turned further, down-left as it was.
  const own = depthDiagonals(walk, { turn: { 1: { angle: 55 } } });
  const same = depthDiagonals(walk, {});
  assert.deepEqual([...own.data.subarray(0, 48 * 144 * 4)], [...same.data.subarray(0, 48 * 144 * 4)], 'down-left unchanged');
  assert.notDeepEqual([...own.data.subarray(48 * 144 * 4, 96 * 144 * 4)], [...same.data.subarray(48 * 144 * 4, 96 * 144 * 4)], 'down-right turned');
  // A point only for down-right leaves down-left alone.
  const pointed = depthDiagonals(walk, { views: { down: [{ x: 0.6, y: 0.4, z: 0.3, r: 0.2, diag: 1 }] } });
  assert.deepEqual([...pointed.data.subarray(0, 48 * 144 * 4)], [...same.data.subarray(0, 48 * 144 * 4)], 'down-left unchanged by a down-right point');
});

test('every picture its own neck line; painted regions win over it', async () => {
  const { depthDiagonals, regionStore, regionLabels, REGION } = await import('../src/dir8.js');
  const walk = createImage(144, 192);
  for (let y = 4; y < 46; y++) for (let x = 14; x < 34; x++) walk.data.set([200, 200, 200, 255], (y * 144 + 48 + x) * 4);
  for (const y of [20, 36]) for (const x of [30, 31]) walk.data.set([255, 0, 0, 255], (y * 144 + 48 + x) * 4);
  const red = (img, row, y) => { for (let x = 48; x < 96; x++) { const i = ((row * 48 + y) * 144 + x) * 4; if (img.data[i] === 255 && !img.data[i + 1]) return x - 48; } return -1; };
  // The down picture's neck low: row 36 turns with the head, though the shared neck is high.
  const own = depthDiagonals(walk, { neck: 0.6, necks: { down: 0.9 }, lift: 0 });
  assert.equal(red(own, 0, 36), red(own, 0, 20));
  // Painted: row 36 is head, though the neck line says body.
  const lab = new Uint8Array(48 * 48);
  lab.fill(REGION.head, 0, 40 * 48);
  const stored = regionStore(lab, 48, 48);
  assert.deepEqual([...regionLabels(stored, 48, 48)], [...lab]);
  assert.equal(regionLabels(stored, 96, 96)[39 * 2 * 96], REGION.head);
  const painted = depthDiagonals(walk, { neck: 0.6, regions: { down: stored }, lift: 0 });
  assert.equal(red(painted, 0, 36), red(painted, 0, 20));
  // A painted right arm: on down-right (far: the right) it goes up by lift; on down-left it stays.
  const arm = new Uint8Array(48 * 48);
  for (let y = 30; y < 40; y++) for (let x = 28; x < 34; x++) arm[y * 48 + x] = REGION.right;
  const armed = { round: 0, regions: { down: regionStore(arm, 48, 48) } };
  const flat = depthDiagonals(walk, { ...armed, lift: 0 });
  const up = depthDiagonals(walk, { ...armed, lift: 1 });
  const find = (img, row) => { for (let y = 0; y < 48; y++) for (let x = 48; x < 96; x++) { const i = ((row * 48 + y) * 144 + x) * 4; if (img.data[i] === 255 && !img.data[i + 1] && y > 30) return y; } return -1; };
  assert.equal(find(up, 1), find(flat, 1) - 1);
  assert.equal(find(up, 0), find(flat, 0));
});

test('every picture, diagonal and frame its own settings; the neck line can be off', async () => {
  const { depthDiagonals, depthSetting } = await import('../src/dir8.js');
  const dep = { angle: 40, scopes: { 'down|both|all': { angle: 30 }, 'down|1|2': { angle: 60 }, 'left|both|all': { angle: 10 } } };
  assert.equal(depthSetting(dep, 'angle', 'down', 1, 2), 60);
  assert.equal(depthSetting(dep, 'angle', 'down', 1, 0), 30);
  assert.equal(depthSetting(dep, 'angle', 'down', 0, 2), 30);
  assert.equal(depthSetting(dep, 'angle', 'left', 0, 2), 10);
  assert.equal(depthSetting(dep, 'angle', 'up', 2, 'all'), 40);
  assert.equal(depthSetting({ turn: { 1: { angle: 55 } } }, 'angle', 'down', 1, 0), 55);
  assert.equal(depthSetting({ necks: { up: 0.5 } }, 'neck', 'up'), 0.5);
  // A head mark (row 20): frame 3 of down-right turned further than frames 1 and 2.
  const walk = createImage(144, 192);
  for (let c = 0; c < 3; c++) for (let y = 4; y < 46; y++) for (let x = 14; x < 34; x++) walk.data.set([200, 200, 200, 255], (y * 144 + c * 48 + x) * 4);
  for (let c = 0; c < 3; c++) for (const x of [16, 17]) walk.data.set([255, 0, 0, 255], (20 * 144 + c * 48 + x) * 4);
  const red = (img, row, c, y) => { for (let x = 0; x < 48; x++) { const i = ((row * 48 + y) * 144 + c * 48 + x) * 4; if (img.data[i] === 255 && !img.data[i + 1]) return x; } return -1; };
  const out = depthDiagonals(walk, { ...dep, lift: 0 });
  assert.equal(red(out, 1, 0, 20), red(out, 1, 1, 20));
  assert.notEqual(red(out, 1, 2, 20), red(out, 1, 0, 20));
  // No neck line: row 20 turns as body (by Body turn), as far as a body row.
  for (let c = 0; c < 3; c++) for (const x of [16, 17]) walk.data.set([255, 0, 0, 255], (36 * 144 + c * 48 + x) * 4);
  const off = depthDiagonals(walk, { neckOn: false, lift: 0 });
  assert.equal(red(off, 0, 1, 20), red(off, 0, 1, 36));
  const on = depthDiagonals(walk, { lift: 0 });
  assert.notEqual(red(on, 0, 1, 20), red(on, 0, 1, 36));
});

test('paint: swap the sides, and mirror onto the opposite picture (stretched to its drawn box)', async () => {
  const { swapSides, mirrorLabels, REGION } = await import('../src/dir8.js');
  assert.deepEqual([...swapSides(Uint8Array.from([0, 1, 2, 3, 4]))], [0, 1, 2, 4, 3]);
  // 6 x 1: the left picture drawn at x 0-1 (left arm, head), the right one drawn at x 2-5 (wider).
  const labels = Uint8Array.from([REGION.left, REGION.head, 0, 0, 0, 0]);
  const out = mirrorLabels(labels, 6, 1, { x: 0, y: 0, w: 2, h: 1 }, { x: 2, y: 0, w: 4, h: 1 });
  assert.deepEqual([...out], [0, 0, REGION.head, REGION.head, REGION.right, REGION.right]);
});

test('mirror: a frame flipped across scores high, another picture with the same outline low', async () => {
  const { mirrorScore } = await import('../src/dir8.js');
  const { createImage } = await import('../src/recolor.js');
  const paint = (img, x, y, rgb) => { const i = (y * img.width + x) * 4; img.data.set([...rgb, 255], i); };
  const a = createImage(6, 2);
  const b = createImage(6, 2);
  const c = createImage(6, 2);
  // a: red then blue across; b: the same flipped; c: the same outline, other colours.
  for (let y = 0; y < 2; y++) {
    paint(a, 1, y, [255, 0, 0]); paint(a, 2, y, [0, 0, 255]);
    paint(b, 3, y, [0, 0, 255]); paint(b, 4, y, [255, 0, 0]);
    paint(c, 1, y, [0, 255, 0]); paint(c, 2, y, [0, 255, 0]);
  }
  assert.equal(mirrorScore(a, b), 1);
  assert.equal(mirrorScore(a, c), 0);
  // The same frame (not flipped): mirrorScore of its flipped copy.
  const { mirrorImage } = await import('../src/dir8.js');
  assert.equal(mirrorScore(mirrorImage(a), a), 1);
  assert.deepEqual([...mirrorImage(a).data], [...b.data]);
});

test('view: contrast ratios, readable colours, high contrast pairs', async () => {
  const { contrast, readableOn, contrastColours } = await import('../src/contrast.js');
  assert.equal(Math.round(contrast([0, 0, 0], [255, 255, 255])), 21);
  assert.ok(contrast(readableOn([107, 79, 216], [0, 0, 0], 7), [0, 0, 0]) >= 7);
  assert.deepEqual(contrastColours({ contrast: 'yellowBlack' }, true, [0, 0, 0]), [[255, 255, 0], [0, 0, 0]]);
});

test('assets: own image types, with their own cells, made that size', async () => {
  const { ASSET_TYPES, assetGrid, assetsOf, fitOwnType, setOwnTypes } = await import('../src/assets.js');
  const { createImage } = await import('../src/recolor.js');
  const standard = Object.keys(ASSET_TYPES).length;
  setOwnTypes([{ id: 'own-a', name: 'Big faces', w: 200, h: 100, cols: 3, rows: 2 }, { id: 'own-b', name: 'Strip', w: 10, h: 10, cols: 2 }, { id: 'faces', name: 'Not over a standard one' }]);
  assert.equal(Object.keys(ASSET_TYPES).length, standard + 2);
  assert.equal(ASSET_TYPES.faces.label, 'Face');
  assert.deepEqual(assetGrid('own-a', 'MZ', 600, 200), { w: 200, h: 100, cols: 3, rows: 2 });
  assert.equal(assetsOf(600, 200)[0].type, 'own-a');
  const small = createImage(30, 25);
  small.data.fill(255);
  const big = fitOwnType(small, 'own-a');
  assert.deepEqual([big.width, big.height, big.data[(24 * 600 + 29) * 4 + 3], big.data[(24 * 600 + 30) * 4 + 3], big.data[(25 * 600) * 4 + 3]], [600, 200, 255, 0, 0]);
  const strip = fitOwnType(small, 'own-b'); // rows empty: as many as needed; 10 pixels stick out
  assert.deepEqual([strip.width, strip.height], [20, 30]);
  assert.equal(fitOwnType(small, 'picture'), small);
  setOwnTypes([]);
  assert.equal(Object.keys(ASSET_TYPES).length, standard);
});

test('assets: grids per engine, converting an icon set and a face set, loop edges', async () => {
  const { assetGrid, convertAsset, loopEdges, resizePixels } = await import('../src/assets.js');
  const { createImage } = await import('../src/recolor.js');
  assert.deepEqual(assetGrid('iconset', 'MZ', 512, 64), { w: 32, h: 32, cols: 16, rows: 2 });
  const icons = createImage(512, 64);
  icons.data.fill(255);
  const vx = convertAsset(icons, 'iconset', 'MZ', 'VXA');
  assert.equal(vx.width, 384);
  assert.equal(vx.height, 48);
  // 8 MV faces (4 x 2) become the first 2 rows of a 2000 FaceSet (4 x 4 of 48 px).
  const faces = createImage(576, 288);
  faces.data.fill(255);
  const rm = convertAsset(faces, 'faces', 'MZ', 'RM2K');
  assert.equal(rm.width, 192);
  assert.equal(rm.height, 192);
  assert.equal(rm.data[(100 * 192 + 10) * 4 + 3], 0);
  assert.equal(rm.data[(10 * 192 + 10) * 4 + 3], 255);
  // Nearest growth keeps pixels square; shrinking averages.
  const two = resizePixels(icons, 1024, 128);
  assert.equal(two.width, 1024);
  // Looping: the left and right edge columns end up alike.
  const strip = createImage(64, 8);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 64; x++) strip.data.set([x < 32 ? 0 : 255, 0, 0, 255], (y * 64 + x) * 4);
  const looped = loopEdges(strip, 8);
  assert.ok(Math.abs(looped.data[0] - looped.data[63 * 4]) < 40);
});

test('the neck line on or off is one switch for every picture and frame', async () => {
  const { depthSetting } = await import('../src/dir8.js');
  // Off for one frame only (as set before): ignored, the neck line stays on.
  assert.equal(depthSetting({ scopes: { 'down|both|2': { neckOn: false } } }, 'neckOn', 'down', 'both', 2), true);
  assert.equal(depthSetting({ neckOn: false }, 'neckOn', 'up', 1, 0), false);
});

test('a colour mask follows its picture into the diagonals: every masked pixel keeps its mask', async () => {
  const { depthDiagonals, followDiagonals } = await import('../src/dir8.js');
  // 3 frames of 16 x 24, 4 rows: a solid figure, each pixel its own colour. The mask covers only
  // some of it (the hair): turned on its own it would land elsewhere.
  const fw = 16;
  const fh = 24;
  const walk = createImage(fw * 3, fh * 4);
  const mask = createImage(fw * 3, fh * 4);
  for (let y = 0; y < walk.height; y++) {
    for (let x = 0; x < walk.width; x++) {
      const lx = x % fw;
      const ly = y % fh;
      if (lx < 3 || lx > 12 || ly < 2) continue;
      const i = (y * walk.width + x) * 4;
      walk.data.set([x, y, 7, 255], i);
      if (ly < 10 && (lx + ly) % 3) mask.data.set([255, 0, 0, 255], i);
    }
  }
  const turned = depthDiagonals(walk, { angle: 35 });
  const moved = followDiagonals(mask, turned);
  let masked = 0;
  for (let i = 0; i < turned.from.length; i++) {
    const src = turned.from[i];
    if (src < 0) continue;
    // The pixel drawn here is the walk pixel it came from, and its mask came along with it.
    assert.deepEqual([...turned.data.subarray(i * 4, i * 4 + 4)], [...walk.data.subarray(src * 4, src * 4 + 4)]);
    assert.equal(moved.data[i * 4 + 3], mask.data[src * 4 + 3]);
    if (mask.data[src * 4 + 3]) masked++;
  }
  assert.ok(masked > 50, `masked pixels in the diagonals: ${masked}`);
  // A picture of another size can't follow.
  assert.equal(followDiagonals(createImage(4, 4), turned), null);
});
