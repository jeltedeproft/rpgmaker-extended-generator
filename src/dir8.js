// 8-direction walk sheets (for diagonal-movement plugins): RPG Maker's 3 x 4 walk sheet with 4
// more rows under it, the diagonals: down-left, down-right, up-left, up-right.

import { createImage } from './recolor.js';

export const DIAGONALS = ['Down-left', 'Down-right', 'Up-left', 'Up-right'];
/** For a part drawn in 4 directions only: the walk row (down, left, right, up) each diagonal shows. */
const FALLBACK_ROWS = [1, 2, 1, 2];

/** The given rows of a 4-row sheet, in that order. */
function pickRows(image, pick) {
  const fh = image.height / 4;
  const out = createImage(image.width, fh * pick.length);
  const bytes = image.width * fh * 4;
  for (const [i, row] of pick.entries()) out.data.set(image.data.subarray(row * bytes, (row + 1) * bytes), i * bytes);
  return out;
}

/** An 8-row sheet as its walk sheet (rows 1-4) and its diagonals (rows 5-8), each 4 rows. */
export function split8(image) {
  if (!image || image.height % 8) return { walk: image, diagonal: null };
  const half = image.height / 2;
  const top = createImage(image.width, half);
  const bottom = createImage(image.width, half);
  const bytes = image.width * half * 4;
  top.data.set(image.data.subarray(0, bytes));
  bottom.data.set(image.data.subarray(bytes, bytes * 2));
  return { walk: top, diagonal: bottom };
}

/** Diagonals for a part drawn in 4 directions: each shows the side it faces (left or right). */
export function diagonalFallback(walk) {
  if (!walk || walk.height % 4) return walk;
  return pickRows(walk, FALLBACK_ROWS);
}

/** The walk sheet and its diagonals as one 8-row sheet. */
export function join8(walk, diagonal) {
  const out = createImage(Math.max(walk.width, diagonal.width), walk.height + diagonal.height);
  for (let y = 0; y < walk.height; y++) out.data.set(walk.data.subarray(y * walk.width * 4, (y + 1) * walk.width * 4), y * out.width * 4);
  for (let y = 0; y < diagonal.height; y++) out.data.set(diagonal.data.subarray(y * diagonal.width * 4, (y + 1) * diagonal.width * 4), (walk.height + y) * out.width * 4);
  return out;
}

// ---------- diagonals made from the 4 directions ----------

/**
 * How the diagonals of a part drawn in 4 directions are made. One way: turned, like a 3D shape (see
 * depthDiagonals), the head further than the body; depth points fine-tune it. The other ways
 * (turned more, subtle, side view, depth points on their own) are gone: sheets set to one of them
 * get this one.
 */
export const DIAGONAL_MODES = {
  turned: { label: 'Turned', options: { depth: true } },
};
// The warps the earlier ways were made with, kept for the tests and for comparing.
export const WARP_PRESETS = {
  turned: { near: 0.65, far: 1.25, shift: 4, skew: 2, inside: 'up', faceShift: 2, body: { near: 0.75, far: 1.0, shift: 3 }, sideBody: { from: 0.6, shift: 1, over: true } },
  more: { near: 0.55, far: 1.35, shift: 5, skew: 3, inside: 'up', faceShift: 3, body: { near: 0.65, far: 1.0, shift: 4 }, sideBody: { from: 0.6, shift: 1, over: true } },
  subtle: { near: 0.88, far: 1.0, shift: 2, skew: 2, faceShift: 1, body: { near: 0.92, far: 1.0, shift: 1 }, legs: { from: 0.66, shift: 0 } },
};

/**
 * The diagonal rows of a 4-direction walk picture, turned by depth: above the neck line by the
 * head's turn, below it by the body's, whatever part it is (kind is kept for the earlier warps).
 */
export function diagonalsOf(walk, mode = 'turned', kind = null, depth = null) {
  return depthDiagonals(walk, depth || {});
}

/** The diagonals warped the way one of the earlier presets did (turned, more, subtle). */
export function warpedDiagonals(walk, preset = 'turned', kind = null) {
  const options = WARP_PRESETS[preset] || WARP_PRESETS.turned;
  const o = { ...options };
  // Only the head shows its side going up (an ear, a cheek): a body or clothes doing that showed a
  // second arm and leg on the back.
  if (kind !== 'head' && kind !== 'face' && kind !== true) o.inside = false;
  if (kind === 'face' || kind === true) o.shift += options.faceShift || 0;
  return diagonalWarp(walk, o);
}

/**
 * Diagonals by turning the front (or back) picture: the half on the side it turns to narrower, the
 * other half wider, all moved toward that side. One outline, never a second head. Up diagonals
 * (inside: 'up') also show the side picture, only within that outline: the side of the face peeks
 * out past the back of the head. Only the frame's size decides where pixels go, so parts and colour
 * masks stay together.
 * @param {{cols?:number, near?:number, far?:number, shift?:number, inside?:boolean|'up', sideShift?:number, gap?:number}} [options]
 *   near: how wide the half it turns to stays; far: how wide the other half becomes; shift: pixels
 */
export function diagonalWarp(walk, { cols, near = 0.8, far = 1.12, shift = 2, inside = false, sideShift = 3, gap = 2, body = null, neck = [0.5, 0.62], skew = 0, sideBody = null, legs = null } = {}) {
  if (!walk || walk.height % 4) return walk;
  const fh = walk.height / 4;
  const n = cols || (walk.width % 3 === 0 ? 3 : Math.max(1, Math.round(walk.width / fh)));
  const fw = Math.floor(walk.width / n);
  const out = createImage(walk.width, walk.height);
  const cx = fw / 2;
  // Below the neck the body turns less than the head (body: {near, far, shift}), so the arms keep
  // their width instead of one going thin and the other fat. Between the two it changes gradually.
  const lerp = (a, b, t) => a + (b - a) * t;
  const rowTurn = (y) => {
    // The legs: moved on their own (a little back, so the body twists), not turned.
    if (legs && (y + 0.5) / fh >= legs.from) return { near: 1, far: 1, shift: legs.shift };
    if (!body) return { near, far, shift };
    const t = Math.min(1, Math.max(0, ((y + 0.5) / fh - neck[0]) / (neck[1] - neck[0])));
    return { near: lerp(near, body.near, t), far: lerp(far, body.far, t), shift: lerp(shift, body.shift, t) };
  };
  // [front or back row, which way it turns: -1 left, 1 right, back?, the side row it turns to]
  const MADE = [[0, -1, false, 1], [0, 1, false, 2], [3, -1, true, 1], [3, 1, true, 2]];
  for (const [d, [main, dir, back, sideRow]] of MADE.entries()) {
    // Seen from the back, the middle of the back moves away from the side it turns to.
    const side = back ? -dir : dir;
    for (let y = 0; y < fh; y++) {
      // Below the neck, the body from the side picture it turns to (its stance and legs); with
      // over, drawn over the turned front (or back) body, whose far arm and shoulder show past it.
      const sideHere = sideBody && (y + 0.5) / fh >= sideBody.from;
      const drawSide = () => {
        const off = Math.round(-dir * (sideBody.shift || 0));
        for (let c = 0; c < n; c++) {
          const o = (d * fh + y) * out.width + c * fw;
          const s = ((back && sideBody.backRow != null ? sideBody.backRow : sideRow) * fh + y) * walk.width + c * fw;
          for (let x = 0; x < fw; x++) {
            const sx = x - off;
            if (sx < 0 || sx >= fw) continue;
            const si = (s + sx) * 4;
            if (walk.data[si + 3]) out.data.set(walk.data.subarray(si, si + 4), (o + x) * 4);
          }
        }
      };
      if (sideHere && !sideBody.over) {
        drawSide();
        continue;
      }
      const turn = rowTurn(y);
      // Skew: the top of the head leans further into the turn than the chin.
      const lean = skew ? skew * Math.max(0, neck[0] - (y + 0.5) / fh) / neck[0] : 0;
      const mid = cx + side * (turn.shift + lean);
      const from = [];
      for (let x = 0; x < fw; x++) {
        const u = x + 0.5 - mid;
        const sx = Math.floor(cx + (Math.sign(u) === side ? u / turn.near : u / turn.far));
        from.push(sx >= 0 && sx < fw ? sx : -1);
      }
      for (let c = 0; c < n; c++) {
        const o = (d * fh + y) * out.width + c * fw;
        const s = (main * fh + y) * walk.width + c * fw;
        for (let x = 0; x < fw; x++) {
          if (from[x] < 0) continue;
          const si = (s + from[x]) * 4;
          if (walk.data[si + 3]) out.data.set(walk.data.subarray(si, si + 4), (o + x) * 4);
        }
        // Inside: the side picture's far half (ear, cheek) painted within the outline only.
        if (!(inside === true || (inside === 'up' && back))) continue;
        const ss = (sideRow * fh + y) * walk.width + c * fw;
        for (let x = 0; x < fw; x++) {
          if ((x + 0.5 - mid) * side > -gap) continue;
          const oi = (o + x) * 4;
          if (!out.data[oi + 3]) continue;
          const sx = Math.round(x + side * sideShift);
          if (sx < 0 || sx >= fw) continue;
          const si = (ss + sx) * 4;
          if (walk.data[si + 3]) out.data.set(walk.data.subarray(si, si + 4), oi);
        }
      }
      if (sideHere) drawSide();
    }
  }
  return out;
}

// ---------- depth points ----------
// The diagonals made by turning the pictures around their middle, as if they were 3D shapes: every
// pixel has a depth (how near it is), and nearer pixels cover further ones. Each diagonal is made
// from the two pictures it lies between (down-left: the down and the left picture): the nearer one
// turned toward it, and the other one, turned the other way, filling in what the first doesn't
// cover. The depth: a rounded body (a parabola, `round` of the frame width wide; 0 is flat), plus
// every point placed by hand: a smooth bump (or, with a negative depth, a dent) of radius r around
// it. Points are kept per picture (down, left, right, up), for every frame or one (frame: 0, 1, 2),
// in fractions of the frame, so they fit every frame size. Each diagonal can also be set on its
// own: a point with `diag` (0 down-left, 1 down-right, 2 up-left, 3 up-right) is only for that
// one, and turn[d] = {angle, bodyAngle} turns that one its own way.
export const DEPTH_VIEWS = ['down', 'left', 'right', 'up'];
export const DIAGONAL_NAMES = ['Down-left', 'Down-right', 'Up-left', 'Up-right'];
// The head turns further than the body (the body barely: it reads as the head looking that way).
// What is head and what is body: above and below the neck line (`neck`, a share of the frame's
// height), whatever part it is drawn in (the head is often drawn in the body's picture), blended
// over a few rows.
// lift: on a diagonal the arm and leg on the far side are drawn higher (they are further away on
// the ground), by this many pixels: what sells the 45 degrees in hand-drawn 8-direction sprites.
// neckOn: false: no neck line (what isn't painted turns as body).
export const DEPTH_DEFAULTS = { angle: 40, bodyAngle: 22, round: 0.33, sides: true, neck: 0.6, neckOn: true, lift: 1 };

/**
 * The settings scopes, most specific first: a picture (down, left, right, up), one of its
 * diagonals or both ('both'), one frame (0, 1, 2) or all ('all'). Every scope has settings of its
 * own (depth.scopes["down|1|2"] = {angle, ...}); what one doesn't set comes from the next.
 */
export function depthScopes(view, d = 'both', c = 'all') {
  return [...new Set([`${view}|${d}|${c}`, `${view}|${d}|all`, `${view}|both|${c}`, `${view}|both|all`])];
}

/** One setting for a picture, diagonal and frame (see depthScopes), else the earlier forms, else standard. */
export function depthSetting(depth, field, view, d = 'both', c = 'all') {
  // The neck line on or off: one switch for every picture, diagonal and frame (its height is per scope).
  if (field === 'neckOn') return depth?.neckOn ?? DEPTH_DEFAULTS.neckOn;
  for (const k of depthScopes(view, d, c)) {
    const v = depth?.scopes?.[k]?.[field];
    if (v !== undefined) return v;
  }
  // Sets made before scopes: turns per diagonal, a neck line per picture.
  if ((field === 'angle' || field === 'bodyAngle') && d !== 'both' && depth?.turn?.[d]?.[field] != null) return depth.turn[d][field];
  if (field === 'neck' && depth?.necks?.[view] != null) return depth.necks[view];
  return depth?.[field] ?? DEPTH_DEFAULTS[field];
}

/** The painted regions of a picture, diagonal and frame: its own, else the next scope's. */
export function depthRegion(depth, view, d = 'both', c = 'all') {
  for (const k of depthScopes(view, d, c)) {
    const r = depth?.regions?.[k];
    if (r) return r;
  }
  // Painted before scopes: per picture.
  return depth?.regions?.[view] || null;
}
// Which way each picture faces, in degrees (0: toward you; -90: to the left).
const FACING = { down: 0, left: -90, right: 90, up: 180 };

// ---------- regions ----------
// Painted on a picture (like the colour-coded sprites of pixel-art tutorials): what is head, body,
// and the arm and leg on each side (as seen in the picture). Where painted, they win over the neck
// line (hair hanging down still turns with the head); on a diagonal the far arm and leg go behind
// the body and up by `lift`, the near ones in front. Kept per picture as {w, h, rle} (the frame
// size painted at; "label*count,..." row by row), for every frame.
export const REGION = { none: 0, head: 1, body: 2, left: 3, right: 4 };

/** Labels (Uint8Array, w x h) from a stored region set; null when there is none. */
export function regionLabels(region, w, h) {
  if (!region?.rle || !region.w || !region.h) return null;
  const src = new Uint8Array(region.w * region.h);
  let i = 0;
  for (const run of region.rle.split(',')) {
    const [l, n] = run.split('*').map(Number);
    src.fill(l, i, Math.min(src.length, i + n));
    i += n;
  }
  if (region.w === w && region.h === h) return src;
  // Painted at another frame size: scaled (nearest).
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) out[y * w + x] = src[Math.floor((y * region.h) / h) * region.w + Math.floor((x * region.w) / w)];
  }
  return out;
}

/** Labels with the left and the right arm & leg swapped (painted the wrong way round). */
export function swapSides(labels) {
  return labels.map((l) => (l === REGION.left ? REGION.right : l === REGION.right ? REGION.left : l));
}

/**
 * Labels painted on one picture, mirrored onto the opposite one (left onto right): the drawn box
 * of one (`from`, {x, y, w, h}) stretched onto the drawn box of the other (`to`), flipped across,
 * so a figure standing a little to one side or a little wider still lines up. What is on the left
 * as seen is then on the right: left and right arm & leg swap. Nothing outside the box.
 */
export function mirrorLabels(labels, w, h, from, to) {
  const out = new Uint8Array(w * h);
  if (!from?.w || !from?.h || !to?.w || !to?.h) return out;
  for (let y = to.y; y < to.y + to.h; y++) {
    const sy = from.y + Math.min(from.h - 1, Math.floor(((y - to.y + 0.5) * from.h) / to.h));
    for (let x = to.x; x < to.x + to.w; x++) {
      const sx = from.x + from.w - 1 - Math.min(from.w - 1, Math.floor(((x - to.x + 0.5) * from.w) / to.w));
      if (x < 0 || y < 0 || x >= w || y >= h || sx < 0 || sy < 0 || sx >= w || sy >= h) continue;
      out[y * w + x] = labels[sy * w + sx];
    }
  }
  return swapSides(out);
}

/** An image flipped across (left to right). */
export function mirrorImage(image) {
  const out = { width: image.width, height: image.height, data: new Uint8ClampedArray(image.data.length) };
  const w = image.width;
  for (let y = 0; y < image.height; y++) {
    for (let x = 0; x < w; x++) out.data.set(image.data.subarray((y * w + x) * 4, (y * w + x) * 4 + 4), (y * w + (w - 1 - x)) * 4);
  }
  return out;
}

/** The box around the drawn (not transparent) pixels of an image, or null. */
export function opaqueBox(image) {
  let x0 = image.width, y0 = image.height, x1 = -1, y1 = -1;
  for (let y = 0; y < image.height; y++) {
    for (let x = 0; x < image.width; x++) {
      if (image.data[(y * image.width + x) * 4 + 3] < 16) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/**
 * How much `b` looks like `a` flipped across (0..1): `a`'s drawn box mirrored onto `b`'s, the
 * share of the drawn pixels of either that are drawn in both in about the same colour. A walk's
 * down frame 1 and 3, and the left and the right picture, score high; the down and the up picture
 * (the same outline, a face and a back of the head) don't.
 */
export function mirrorScore(a, b) {
  const from = opaqueBox(a);
  const to = opaqueBox(b);
  if (!from || !to || a.width !== b.width || a.height !== b.height) return 0;
  const w = a.width;
  const h = a.height;
  // a flipped about the middle of its drawn box, the boxes' middles (and bottoms) lined up; then
  // the best of a few small shifts (a step moves the body a pixel or two).
  const cx = from.x + (from.w - 1) / 2 + to.x + (to.w - 1) / 2;
  const by = to.y + to.h - (from.y + from.h);
  const at = (img, x, y) => (x < 0 || y < 0 || x >= w || y >= h ? -1 : (y * w + x) * 4);
  let best = 0;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      let same = 0;
      let either = 0;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          const j = at(a, Math.round(cx - x) + dx, y - by + dy);
          const bOn = b.data[i + 3] >= 16;
          const aOn = j >= 0 && a.data[j + 3] >= 16;
          if (!aOn && !bOn) continue;
          either++;
          if (aOn && bOn && Math.abs(a.data[j] - b.data[i]) + Math.abs(a.data[j + 1] - b.data[i + 1]) + Math.abs(a.data[j + 2] - b.data[i + 2]) < 90) same++;
        }
      }
      if (either) best = Math.max(best, same / either);
    }
  }
  return best;
}

/** The stored form of labels (w x h): null when nothing is painted. */
export function regionStore(labels, w, h) {
  if (!labels.some((l) => l)) return null;
  const runs = [];
  for (let i = 0; i < labels.length;) {
    let j = i;
    while (j < labels.length && labels[j] === labels[i]) j++;
    runs.push(`${labels[i]}*${j - i}`);
    i = j;
  }
  return { w, h, rle: runs.join(',') };
}

/** The points of one picture: depth.views[view], or (sets made before) front and back. */
export function depthPointsOf(depth, view) {
  const old = view === 'down' ? depth?.front : view === 'up' ? depth?.back : null;
  return depth?.views?.[view] || old || [];
}

/** How near each pixel of one frame is, in pixels (frame w x h; the points that apply to it). */
export function depthMap(w, h, points = [], round = DEPTH_DEFAULTS.round, height = 1) {
  const map = new Float32Array(w * h);
  const R = round * w;
  const cx = w / 2;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = x + 0.5 - cx;
      // Rounded like a parabola, not a circle: a circle's edge is so steep the pixels there would
      // smear far across when turned.
      let z = R > 0 && Math.abs(u) < R ? height * R * (1 - (u / R) ** 2) : 0;
      for (const p of points) {
        const r = Math.max(0.5, (p.r || 0.12) * w);
        const dx = x + 0.5 - p.x * w;
        const dy = y + 0.5 - p.y * h;
        z += (p.z || 0) * w * Math.exp(-(dx * dx + dy * dy) / (2 * r * r));
      }
      map[y * w + x] = z;
    }
  }
  return map;
}

/**
 * How flat the rounded body has to be, turned by `beta` degrees, for its side going away not to
 * fold behind itself (all rows at one column: a straight cut). Its slope at the edge is
 * 2 x height; turned, a pixel there is cos - 2 x height x sin wide.
 */
const flatFor = (beta) => {
  const b = (Math.abs(beta) * Math.PI) / 180;
  return Math.min(1, (Math.cos(b) - 0.25) / Math.max(1e-6, 2 * Math.sin(b)));
};

/** The 4 diagonal rows (down-left, down-right, up-left, up-right) of a walk sheet, by depth. */
export function depthDiagonals(walk, depth = {}, cols = null) {
  if (!walk || walk.height % 4) return walk;
  const o = { ...DEPTH_DEFAULTS, ...depth };
  // Every picture, diagonal and frame its own settings (depthSetting).
  const set = (field, view, d, c) => depthSetting(o, field, view, d, c);
  // Which side is far on each diagonal: down-left and up-right the left, the others the right.
  const FAR = [-1, 1, 1, -1];
  const fh = walk.height / 4;
  const n = cols || (walk.width % 3 === 0 ? 3 : Math.max(1, Math.round(walk.width / fh)));
  const fw = Math.floor(walk.width / n);
  const out = createImage(walk.width, walk.height);
  const cx = fw / 2;
  const maps = new Map();
  const mapOf = (view, c, height, d) => {
    const key = `${view}|${c}|${height}|${d}`;
    if (!maps.has(key)) maps.set(key, depthMap(fw, fh, depthPointsOf(o, view).filter((p) => (p.frame == null || p.frame === c) && (p.diag == null || p.diag === d)), set('round', view, d, c), height));
    return maps.get(key);
  };
  const labels = new Map();
  const labelsOf = (view, d, c) => {
    const key = `${view}|${d}|${c}`;
    if (!labels.has(key)) labels.set(key, regionLabels(depthRegion(o, view, d, c), fw, fh));
    return labels.get(key);
  };
  // The region every pixel drawn came from (down and up pictures: its side; left and right: body).
  const outLab = new Uint8Array(out.width * out.height);
  // Where every pixel drawn came from in the walk picture (-1: nothing), so its colour mask can be
  // moved the same way (followDiagonals): turned on its own, a mask with fewer pixels lands elsewhere.
  const from = new Int32Array(out.width * out.height).fill(-1);
  // How far the far arm and leg go behind the body (and the near ones in front), in pixels.
  const LIMB = 0.15 * fw;
  const zBuf = new Float32Array(fw);
  const dBuf = new Float32Array(fw);
  const taken = new Uint8Array(fw);
  const gap = new Float32Array(fw);
  // How far the second picture may reach past the first: it fills in at its outline (a nose, an
  // ear, a shoulder), it doesn't add pieces of its own beside it.
  const REACH = 2;
  // One picture turned into row d by `head` degrees above the neck and `body` below it: with fill,
  // only where nothing is yet, next to what is.
  const turn = (d, view, head, body, c, fill, part = null) => {
    const row = DEPTH_VIEWS.indexOf(view);
    const hh = flatFor(head);
    const hb = flatFor(body);
    const mapH = mapOf(view, c, hh, d);
    const mapB = mapOf(view, c, hb, d);
    const lab = labelsOf(view, d, c);
    const sided = view === 'down' || view === 'up';
    // No neck line: what isn't painted turns as body.
    const neck = set('neckOn', view, d, c) === false ? -1 : set('neck', view, d, c);
    const round = set('round', view, d, c);
    // The turn of a pixel t of the way from the head (0) to the body (1).
    const paramsOf = (t, y) => {
      const beta = head + (body - head) * t;
      const height = hh + (hb - hh) * t;
      const b = (beta * Math.PI) / 180;
      const sin = Math.sin(b);
      // Turning moves the rounded body sideways by its average depth: moved back, so it stays in
      // the middle of the frame instead of sticking out of it.
      const mz = (i) => mapH[y * fw + i] + (mapB[y * fw + i] - mapH[y * fw + i]) * t;
      const zAt = (x) => {
        const f = Math.min(fw - 1, Math.max(0, x - 0.5));
        const i = Math.floor(f);
        const j = Math.min(fw - 1, i + 1);
        return mz(i) + (mz(j) - mz(i)) * (f - i);
      };
      return { t, cos: Math.cos(b), sin, back0: (2 / 3) * height * round * fw * sin, mz, zAt };
    };
    // The depth between pixel middles, so the edge one pixel ends at is where the next one starts.
    for (let y = 0; y < fh; y++) {
      // Head above the neck, body below, blended over about 3 rows; painted regions win.
      const rowT = Math.min(1, Math.max(0, ((y + 0.5) / fh - neck) * (fh / 3) + 0.5));
      const pRow = paramsOf(rowT, y);
      const pHead = lab ? paramsOf(0, y) : pRow;
      const pBody = lab ? paramsOf(1, y) : pRow;
      zBuf.fill(-Infinity);
      dBuf.fill(Infinity);
      const s = (row * fh + y) * walk.width + c * fw;
      const o2 = (d * fh + y) * out.width + c * fw;
      for (let x = 0; x < fw; x++) taken[x] = fill && out.data[(o2 + x) * 4 + 3] ? 1 : 0;
      if (fill) {
        // Distance to the nearest pixel the first picture put on this row (and the rows next to it).
        let last = -1e9;
        for (let x = 0; x < fw; x++) {
          const near = taken[x] || (y > 0 && out.data[(o2 - out.width + x) * 4 + 3]) || (y < fh - 1 && out.data[(o2 + out.width + x) * 4 + 3]);
          if (near) last = x;
          gap[x] = x - last;
        }
        last = 1e9;
        for (let x = fw - 1; x >= 0; x--) {
          const near = taken[x] || (y > 0 && out.data[(o2 - out.width + x) * 4 + 3]) || (y < fh - 1 && out.data[(o2 + out.width + x) * 4 + 3]);
          if (near) last = x;
          gap[x] = Math.min(gap[x], last - x);
        }
      }
      for (let x = 0; x < fw; x++) {
        const si = (s + x) * 4;
        if (!walk.data[si + 3]) continue;
        const L = lab ? lab[y * fw + x] : 0;
        const P = L === REGION.head ? pHead : L ? pBody : pRow;
        // part: only the head ('head') or the body ('body').
        if ((part === 'head' && P.t >= 0.5) || (part === 'body' && P.t < 0.5)) continue;
        const { cos, sin, back0, zAt, mz } = P;
        // The pixel spans x..x+1: both edges turned, every pixel whose middle is between is it.
        const a = cx + (x - cx) * cos + zAt(x) * sin - back0;
        const e = cx + (x + 1 - cx) * cos + zAt(x + 1) * sin - back0;
        // A painted arm or leg: behind the body on the far side, in front of it on the near side.
        const side = sided && L >= REGION.left ? (L === REGION.left ? -1 : 1) : 0;
        const near = -(x + 0.5 - cx) * sin + mz(x) * cos + (side ? (side === FAR[d] ? -LIMB : LIMB) : 0);
        const first = Math.round(Math.min(a, e));
        // At most 3 pixels wide: where a point makes it curve away fast, no long streak.
        const to = Math.min(first + 3, Math.max(first + 1, Math.round(Math.max(a, e))));
        const mid = (a + e) / 2;
        for (let tx = first; tx < to; tx++) {
          if (tx < 0 || tx >= fw || taken[tx] || (fill && gap[tx] > REACH)) continue;
          // Clearly nearer covers; about as near (the same surface, squeezed): the pixel landing
          // closest to this one's middle, so single-pixel details (a highlight) are kept.
          const dist = Math.abs(mid - (tx + 0.5));
          if (near < zBuf[tx] - 1 || (near <= zBuf[tx] + 1 && dist >= dBuf[tx])) continue;
          zBuf[tx] = near;
          dBuf[tx] = dist;
          out.data.set(walk.data.subarray(si, si + 4), (o2 + tx) * 4);
          from[o2 + tx] = s + x;
          outLab[o2 + tx] = sided ? L : L ? REGION.body : 0;
        }
      }
    }
  };
  const norm = (a) => ((((a + 180) % 360) + 360) % 360) - 180;
  // [diagonal row, which way it faces, the two pictures it lies between]
  // Which way each diagonal faces: down-left is 0 (down) turned -angle, and so on.
  const facing = (d, a) => [-a, a, a - 180, 180 - a][d];
  const DIAGONALS = [[0, 'down', 'left'], [1, 'down', 'right'], [2, 'up', 'left'], [3, 'up', 'right']];
  for (const [d, a, b] of DIAGONALS) {
    for (let c = 0; c < n; c++) {
      // Each picture turned by its own settings for this diagonal and frame.
      const hOf = (view) => facing(d, set('angle', view, d, c));
      const bOf = (view) => facing(d, set('bodyAngle', view, d, c));
      // The picture nearer the diagonal first; the other fills in. The head and the body each take
      // their own nearer one (a head turned far looks from the side, the body still from the
      // front); which is nearer goes by the down (or up) picture's turns.
      const nearer = (f) => (Math.abs(norm(f - FACING[a])) <= Math.abs(norm(f - FACING[b])) ? [a, b] : [b, a]);
      const [hf, hs] = nearer(hOf(a));
      const [bf, bs] = nearer(bOf(a));
      const both = (view, fill, part) => turn(d, view, norm(hOf(view) - FACING[view]), norm(bOf(view) - FACING[view]), c, fill, part);
      const sides = set('sides', a, d, c) !== false;
      if (hf === bf) {
        both(hf, false);
        if (sides) both(hs, true);
      } else {
        both(hf, false, 'head');
        both(bf, false, 'body');
        if (sides) {
          both(hs, true, 'head');
          both(bs, true, 'body');
        }
      }
    }
  }
  // The far side up: below the neck, the half of the frame turned away (down-right: the right,
  // up-right: the left) moves up by lift pixels. The middle column stays, so the body keeps its
  // place; what moves into the head's rows goes under what is there.
  for (let d = 0; d < 4; d++) {
    const view = d < 2 ? 'down' : 'up';
    for (let c = 0; c < n; c++) {
      const lift = Math.max(0, Math.round(set('lift', view, d, c) || 0));
      if (!lift) continue;
      // Arms and legs painted on the picture: only the far ones move up, behind what is there.
      const lab = labelsOf(view, d, c);
      if (lab && lab.some((l) => l >= REGION.left)) {
        const farL = FAR[d] < 0 ? REGION.left : REGION.right;
        for (let y = 0; y < fh; y++) {
          for (let x = c * fw; x < (c + 1) * fw; x++) {
            const i = (d * fh + y) * out.width + x;
            if (outLab[i] !== farL) continue;
            const j = i - lift * out.width;
            const keep = y - lift < 0 || (out.data[j * 4 + 3] && outLab[j] !== farL);
            if (!keep) {
              out.data.copyWithin(j * 4, i * 4, i * 4 + 4);
              outLab[j] = farL;
              from[j] = from[i];
            }
            out.data.fill(0, i * 4, i * 4 + 4);
            outLab[i] = 0;
            from[i] = -1;
          }
        }
        continue;
      }
      // No neck line: the whole far half.
      const neckRow = set('neckOn', view, d, c) === false ? lift : Math.round(set('neck', view, d, c) * fh);
      for (let x = 0; x < fw; x++) {
        if ((x + 0.5 - cx) * FAR[d] < 1) continue;
        const col = c * fw + x;
        for (let y = neckRow; y < fh; y++) {
          const at = ((d * fh + y) * out.width + col) * 4;
          const to = ((d * fh + y - lift) * out.width + col) * 4;
          // Above the neck, the head's own pixels stay.
          if (!(y - lift < neckRow && out.data[to + 3])) {
            out.data.copyWithin(to, at, at + 4);
            from[to / 4] = from[at / 4];
          }
          out.data.fill(0, at, at + 4);
          from[at / 4] = -1;
        }
      }
    }
  }
  Object.defineProperty(out, 'from', { value: from });
  return out;
}

/**
 * A picture (a colour mask) moved the way a picture of the same size was turned into its
 * diagonals: each pixel taken from where that one's came from, so both stay together.
 */
export function followDiagonals(picture, turned) {
  if (!picture || !turned?.from || picture.width !== turned.width || picture.height !== turned.height) return null;
  const out = createImage(turned.width, turned.height);
  const { from } = turned;
  for (let i = 0; i < from.length; i++) if (from[i] >= 0) out.data.set(picture.data.subarray(from[i] * 4, from[i] * 4 + 4), i * 4);
  return out;
}
