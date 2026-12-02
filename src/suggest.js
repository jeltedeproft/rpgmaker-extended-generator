// Suggests how to read a file whose name the generator doesn't understand: which image (sheet) it
// is from its size and frame grid, and which part from where its pixels sit compared with the
// parts already loaded (hair sits on top of the head, glasses over the eyes, a cloak behind it).

import { DEFAULT_SIZE, SHEETS, PART_ORDER, MAIN_SLOT, SLOTS } from './format.js';
import { fitsXp } from './xp.js';
import { ASSET_TYPES, ENGINES, assetsOf, assetGrid, assetBlocks } from './assets.js';

/** Side of the coarse grid a shape is compared on. */
export const PROFILE_SIZE = 12;

/**
 * The image (sheet) a file of this size probably is, with the reason in words.
 * @returns {{sheet:string, why:string}}
 */
export function guessSheet(width, height, fileName = '') {
  // "$Name.png" (or "!$Name.png"): one character of any size, 3 x 4 frames (RPG Maker's big sprites).
  if (/^!?\$/.test(fileName) && width % 3 === 0 && height % 4 === 0) {
    return { sheet: 'TV', why: `"$" at the start of the name: one character, 3×4 frames of ${width / 3}×${height / 4}px` };
  }
  for (const [sheet, s] of Object.entries(DEFAULT_SIZE)) {
    if (s.w === width && s.h === height) return { sheet, why: `${width}×${height}px is RPG Maker's ${SHEETS[sheet].label.toLowerCase()} size` };
  }
  if (width <= 64 && height <= 64) return { sheet: 'icon', why: 'small enough for a variation icon' };
  // Not RPG Maker's size: go by the frame grid (3×4 walk, 3×1 damage, 9×6 battler, square face).
  const grids = [
    ['TV', 3, 4], ['TVD', 3, 1], ['SV', 9, 6],
  ];
  for (const [sheet, cols, rows] of grids) {
    if (width % cols || height % rows) continue;
    const fw = width / cols;
    const fh = height / rows;
    if (fw === fh) return { sheet, why: `splits into ${cols}×${rows} square frames of ${fw}px, like a ${SHEETS[sheet].label.toLowerCase()} sheet` };
  }
  // 8 directions: 3 x 8 square frames (the walk rows, then the diagonals).
  if (width % 3 === 0 && height % 8 === 0 && width / 3 === height / 8) return { sheet: 'DIR8', why: `splits into 3×8 square frames of ${width / 3}px: a walk sheet with diagonals (8 directions)` };
  // RPG Maker 2000/2003: one character of a charset, 3 x 4 frames of 24 x 32.
  if (width === 72 && height === 128) return { sheet: 'RM2K', why: '72×128px is one RPG Maker 2000/2003 character (3×4 frames of 24×32)' };
  // RPG Maker XP: 4 x 4 frames of any size, taller than wide (32 x 48 and the like).
  if (height > width && fitsXp(width, height)) return { sheet: 'XP', why: `splits into 4×4 frames of ${width / 4}×${height / 4}px, like an RPG Maker XP character` };
  if (width === height) return { sheet: 'FG', why: 'square, like a face' };
  return { sheet: 'TV', why: 'size matches no image; walk is a guess' };
}

/**
 * The part of a sheet image that is compared: the first frame (the standing frame facing down for
 * walk sheets), or the whole picture when it has no frame grid.
 */
export function sampleRegion(width, height, sheet) {
  const grid = SHEETS[sheet]?.frame;
  if (!grid || width % grid.cols || height % grid.rows) return { x: 0, y: 0, w: width, h: height };
  const w = width / grid.cols;
  const h = height / grid.rows;
  return { x: sheet === 'TV' && grid.cols === 3 ? w : 0, y: 0, w, h };
}

/**
 * Where a picture has pixels: the share of opaque pixels in each cell of a PROFILE_SIZE grid over
 * the sample region. Two parts that cover the same area get similar profiles.
 * @returns {Float32Array|null} null when the region is empty
 */
export function shapeProfile(pixels, sheet) {
  const { x: rx, y: ry, w, h } = sampleRegion(pixels.width, pixels.height, sheet);
  const n = PROFILE_SIZE;
  const counts = new Float32Array(n * n);
  const totals = new Float32Array(n * n);
  let any = false;
  for (let y = 0; y < h; y++) {
    const cy = Math.min(n - 1, Math.floor((y * n) / h));
    for (let x = 0; x < w; x++) {
      const cx = Math.min(n - 1, Math.floor((x * n) / w));
      const i = cy * n + cx;
      totals[i]++;
      if (pixels.data[((ry + y) * pixels.width + rx + x) * 4 + 3] > 16) {
        counts[i]++;
        any = true;
      }
    }
  }
  if (!any) return null;
  for (let i = 0; i < counts.length; i++) counts[i] = totals[i] ? counts[i] / totals[i] : 0;
  return counts;
}

/**
 * How alike two shapes are, 0..1: how much they overlap (cells covered by both, against cells
 * covered by either), so a small part is not "like" a big one just for sitting inside it.
 */
export function shapeSimilarity(a, b) {
  let both = 0;
  let either = 0;
  for (let i = 0; i < a.length; i++) {
    both += Math.min(a[i], b[i]);
    either += Math.max(a[i], b[i]);
  }
  return either ? both / either : 0;
}

/**
 * Ranks parts by how well a shape matches the loaded parts' shapes on the same sheet.
 * @param {Float32Array} profile the new file's shape
 * @param {{part:string, layer:string, cell?:string, profile:Float32Array}[]} references
 * @returns {{part:string, layer:string, cell?:string, score:number}[]} best first, one per part
 */
export function rankParts(profile, references, limit = 3) {
  const best = new Map();
  for (const ref of references) {
    const score = shapeSimilarity(profile, ref.profile);
    const prev = best.get(ref.part);
    if (!prev || score > prev.score) best.set(ref.part, { part: ref.part, layer: ref.layer, cell: ref.cell, score });
  }
  return [...best.values()].sort((a, b) => b.score - a.score).slice(0, limit);
}

/** Words in file names that name a part (besides the part names themselves). */
const PART_WORDS = {
  beard: 'Beard', mustache: 'Beard', moustache: 'Beard', stubble: 'Beard', goatee: 'Beard',
  hair: 'FrontHair', bangs: 'FrontHair', fringe: 'FrontHair', fronthair: 'FrontHair',
  rearhair: 'RearHair', ponytail: 'RearHair', braid: 'RearHair', braids: 'RearHair', bun: 'RearHair',
  ear: 'Ears', ears: 'Ears', beastears: 'BeastEars',
  eye: 'Eyes', eyes: 'Eyes', eyebrow: 'Eyebrows', eyebrows: 'Eyebrows', brow: 'Eyebrows', brows: 'Eyebrows',
  nose: 'Nose', mouth: 'Mouth', lips: 'Mouth',
  facialmark: 'FacialMark', scar: 'FacialMark', tattoo: 'FacialMark', freckles: 'FacialMark', blush: 'FacialMark',
  tail: 'Tail', wing: 'Wing', wings: 'Wing',
  clothing: 'Clothing', clothes: 'Clothing', outfit: 'Clothing', shirt: 'Clothing', dress: 'Clothing', robe: 'Clothing', armor: 'Clothing', armour: 'Clothing',
  cloak: 'Cloak', cape: 'Cloak', mantle: 'Cloak',
  glasses: 'Glasses', goggles: 'Glasses', monocle: 'Glasses', spectacles: 'Glasses',
  body: 'Body', face: 'Face', head: 'Face', acca: 'AccA', accb: 'AccB',
  // Worn things, as asset packs sort them (Headwear, Bodywear, Legwear...).
  headwear: 'AccA', hat: 'AccA', hats: 'AccA', helmet: 'AccA', helm: 'AccA', hood: 'AccA', crown: 'AccA', tiara: 'AccA', cap: 'AccA', bandana: 'AccA', headband: 'AccA',
  bodywear: 'Clothing', torso: 'Clothing', top: 'Clothing', tunic: 'Clothing', jacket: 'Clothing', coat: 'Clothing', vest: 'Clothing',
  legwear: 'Clothing', pants: 'Clothing', trousers: 'Clothing', skirt: 'Clothing', shorts: 'Clothing',
  footwear: 'Clothing', shoes: 'Clothing', boots: 'Clothing', armwear: 'Clothing', sleeves: 'Clothing',
  handwear: 'Clothing', gloves: 'Clothing', gauntlets: 'Clothing', uniform: 'Clothing',
  neckwear: 'AccB', scarf: 'AccB', necklace: 'AccB', collar: 'AccB', earring: 'AccB', earrings: 'AccB', facewear: 'AccB', ribbon: 'AccB', hairpin: 'AccB',
};

/** The words of a file name: "TV_LongBeard2-dark" -> ["tv", "long", "beard", "dark"]. */
export function nameWords(fileName) {
  return fileName.replace(/\.png$/i, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .split(/[^A-Za-z]+/)
    .map((w) => w.toLowerCase())
    .filter(Boolean);
}

/** Two words that together name a part, in any order ("hair back", "Eye_Brow"). */
const WORD_PAIRS = [
  [['back', 'hair'], 'RearHair'], [['eye', 'brow'], 'Eyebrows'], [['face', 'mark'], 'FacialMark'],
  [['facial', 'hair'], 'Beard'], [['animal', 'ear'], 'BeastEars'], [['beast', 'ear'], 'BeastEars'],
  [['accessory', 'a'], 'AccA'], [['accessory', 'b'], 'AccB'],
  [['hair', 'accessory'], 'AccB'], [['face', 'accessory'], 'Glasses'], [['facial', 'accessory'], 'Glasses'],
  [['upper', 'facewear'], 'Glasses'],
];

/** The words of a part name: "FrontHair" -> ["front", "hair"], "AccA" -> ["acc", "a"]. */
export function partNameWords(part) {
  return part.replace(/([a-z])([A-Z])/g, '$1 $2').split(/[^A-Za-z]+/).map((w) => w.toLowerCase()).filter(Boolean);
}

/** "ears" and "ear" are the same word here. */
const singular = (w) => (w.length > 4 && w.endsWith('ies') ? `${w.slice(0, -3)}y`
  : w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w);

/**
 * Part names in a list of words, however they are written: in one piece ("RearHair", "rearhair"),
 * apart ("Rear_Hair", "rear hair", "REAR-HAIR") or in any order ("hair_rear").
 * synonyms: also known other words ("cape" is a cloak, "ponytail" rear hair).
 * @returns {Map<string, Set<string>>} part -> the words it was found from
 */
export function partsInWords(words, partNames = [], synonyms = true) {
  const have = new Set(words.map(singular));
  const joined = words.join('');
  const found = new Map();
  const add = (part, ws) => {
    if (!found.has(part) || found.get(part).size < ws.length) found.set(part, new Set(ws));
  };
  if (synonyms) {
    for (const w of words) {
    const part = PART_WORDS[w] || PART_WORDS[singular(w)];
    if (part) add(part, [singular(w)]);
  }
    for (const [ws, part] of WORD_PAIRS) if (ws.every((x) => have.has(x))) add(part, ws);
  }
  for (const part of new Set([...PART_ORDER, ...partNames])) {
    const ws = partNameWords(part).map(singular);
    if (!ws.length) continue;
    if (ws.every((x) => have.has(x)) && (ws.length > 1 || ws[0].length > 2)) add(part, ws);
    // Glued to other words ("longrearhair"): only names of two or more words, so "ponytail" isn't a tail.
    else if (ws.length > 1 && joined.includes(part.toLowerCase())) add(part, ws);
  }
  // A part found from more words wins over one found from some of them: "rear hair" is RearHair,
  // not FrontHair ("hair"); "beast ears" is BeastEars, not Ears.
  const beaten = [...found].filter(([part, ws]) => [...found].some(([other, ows]) => other !== part
    && ows.size > ws.size && [...ws].every((w) => ows.has(w))));
  for (const [part] of beaten) found.delete(part);
  return found;
}

/**
 * The colour slot a part's pictures most likely use: the one RPG Maker uses for that part, or for
 * the part its name is like ("LongHair" is hair, "Skirt" clothing), or the slot named like it.
 * @returns {{slotId:string, like:string}|null} like: the part or slot name it went by
 */
export function slotForPart(part) {
  if (!part) return null;
  if (MAIN_SLOT[part]) return { slotId: MAIN_SLOT[part], like: part };
  const words = nameWords(part);
  const known = [...partsInName(part)].find((p) => MAIN_SLOT[p]);
  if (known) return { slotId: MAIN_SLOT[known], like: known };
  const have = new Set(words.map(singular));
  const slot = SLOTS.find((s) => s.m && nameWords(s.label).some((w) => w.length > 2 && have.has(singular(w))));
  return slot ? { slotId: slot.id, like: slot.label } : null;
}

/** Parts a file name names ("beard", "Cloak2", "cape", "hair_rear"), from known words and the given part names. */
export function partsInName(fileName, partNames = []) {
  const words = nameWords(fileName);
  const found = partsInWords(words, partNames);
  if (found.has('BeastEars')) found.delete('Ears');
  if (found.has('RearHair') && !words.includes('front')) found.delete('FrontHair');
  return [...found.keys()];
}

/**
 * Parts a file's path names: its file name first; when that names none, the folders it is in,
 * the nearest first ("Brows/Female Brows/Female Brow 10.png" -> Eyebrows).
 */
export function partsInPath(path, partNames = []) {
  const pieces = path.split('/').filter(Boolean).reverse();
  for (const piece of pieces) {
    const found = partsInName(piece, partNames);
    if (found.length) return found;
  }
  return [];
}

/**
 * How much of a picture is drawn in colour-mask colours (the flat slot colours and white of a
 * `_c` file), 0..1. A colour mask is ~1; a drawn part (even a wearable mask) is near 0.
 * @param {(rgb:number)=>string|null} matchSlot
 */
export function maskColourShare(pixels, matchSlot, ignoreRgb = 0xffffff) {
  let opaque = 0;
  let maskColoured = 0;
  const d = pixels.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 128) continue;
    opaque++;
    const rgb = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2];
    if (rgb === ignoreRgb || matchSlot(rgb)) maskColoured++;
  }
  return opaque ? maskColoured / opaque : 0;
}

/**
 * How well a colour mask fits an image of the same size, up to 1: how much the pixels the image
 * draws and the pixels the mask colours overlap, minus three times the share of the mask that lies
 * where the image draws nothing (a mask never colours empty pixels of its own image). White mask
 * pixels ("keep as drawn") count as empty, as many masks are white wherever nothing is recoloured.
 */
export function maskFit(image, mask) {
  if (!image || !mask || image.width !== mask.width || image.height !== mask.height) return -Infinity;
  const m = mask.data;
  let both = 0;
  let either = 0;
  let coloured = 0;
  let outside = 0;
  for (let i = 0; i < m.length; i += 4) {
    const x = image.data[i + 3] > 16;
    const y = m[i + 3] > 16 && !(m[i] > 240 && m[i + 1] > 240 && m[i + 2] > 240);
    if (x && y) both++;
    if (x || y) either++;
    if (y) coloured++;
    if (y && !x) outside++;
  }
  if (!either) return 0;
  return both / either - (coloured ? (3 * outside) / coloured : 0);
}

/** Score added for a part the file name names. */
export const NAME_BONUS = 0.35;

/**
 * Shape ranking plus the file name: parts the name names score NAME_BONUS higher (capped at 1),
 * and show up even when no loaded part of that kind sits there. Each result has `named`.
 */
export function rankWithName(profile, references, named, limit = 3) {
  const ranked = rankParts(profile, references, Infinity);
  const byPart = new Map(ranked.map((r) => [r.part, { ...r, named: false }]));
  for (const part of named) {
    const r = byPart.get(part) || { part, layer: references.find((x) => x.part === part)?.layer || '', cell: undefined, score: 0 };
    byPart.set(part, { ...r, score: Math.min(1, r.score + NAME_BONUS), named: true });
  }
  return [...byPart.values()].sort((a, b) => b.score - a.score).slice(0, limit);
}

/**
 * Sprite parts whose frames are another size than their sheet's (e.g. big "$" sprites, 96 x 96
 * frames, next to 48 x 48 walk sheets): one group per sheet and frame size, most pictures first.
 * @param {Array<{sheet:string, w:number, h:number}>} sizes picture sizes of the parts
 * @param {Object<string, {w:number, h:number}>} frames the frame each sheet uses now
 * @param {Set<string>} covered "sheet|w|h" a sheet template already has
 * @returns {Array<{sheet:string, w:number, h:number, cols:number, rows:number, count:number}>}
 */
export function frameHints(sizes, frames, covered = new Set()) {
  const groups = new Map();
  for (const { sheet, w, h } of sizes) {
    const grid = SHEETS[sheet]?.frame;
    if (!grid || w % grid.cols || h % grid.rows) continue;
    const fw = w / grid.cols;
    const fh = h / grid.rows;
    const now = frames[sheet];
    if ((now && now.w === fw && now.h === fh) || covered.has(`${sheet}|${fw}|${fh}`)) continue;
    const key = `${sheet}|${fw}|${fh}`;
    const g = groups.get(key) || { sheet, w: fw, h: fh, cols: grid.cols, rows: grid.rows, count: 0 };
    g.count++;
    groups.set(key, g);
  }
  return [...groups.values()].sort((a, b) => b.count - a.count);
}

/**
 * Every way a picture of this size could be used, the likeliest (guessSheet) first: as one of the
 * sheets (with the frame grid it would be cut into), or cut into the characters of a sheet first.
 * @returns {Array<{use:string, label:string, cols:number, rows:number, best?:boolean}>}
 *   use: a sheet value of the assign form (TV, XP, RM2K, DIR8, TVD, SV, FG, icon) or 'cut'
 */
/** Which engine's standard a frame size is: 'MV/MZ', 'VX Ace', '2000/2003'... or ''. */
export function standardOf(use, fw, fh) {
  if (use === 'FG') return fw === 144 && fh === 144 ? 'MV/MZ' : fw === 96 && fh === 96 ? 'VX / VX Ace' : '';
  if (use === 'SV') return fw === 64 && fh === 64 ? 'MV/MZ' : '';
  if (use === 'XP') return 'XP';
  if (use === 'RM2K') return fw === 24 && fh === 32 ? '2000/2003' : '';
  if (fw === 48 && fh === 48) return 'MV/MZ';
  if (fw === 32 && fh === 32) return 'VX / VX Ace';
  if (fw === 24 && fh === 32) return '2000/2003';
  return '';
}

export function readingsOf(width, height, fileName = '') {
  const frames = (cols, rows) => `${width / cols}×${height / rows}`;
  const all = [];
  const add = (use, label, cols, rows) => {
    // Characters on a sheet of 8 have 3 x 4 frames each.
    const fw = use === 'cut' && cols * rows === 8 && /characters/.test(label) ? width / cols / 3 : width / cols;
    const fh = use === 'cut' && cols * rows === 8 && /characters/.test(label) ? height / rows / 4 : height / rows;
    all.push({ use, label, cols, rows, standard: standardOf(use === 'cut' && /face set/.test(label) ? 'FG' : use, fw, fh) });
  };
  // Only frames shaped like sprites: about square, or taller than wide (walk frames).
  const fits = (cols, rows, most = 2.5) => width % cols === 0 && height % rows === 0 && height / rows >= (width / cols) * 0.75 && height / rows <= (width / cols) * most;
  if (fits(3, 4)) add('TV', `Walk sheet: 3 × 4 frames of ${frames(3, 4)}`, 3, 4);
  if (fits(3, 8)) add('DIR8', `Walk in 8 directions: 3 × 8 frames of ${frames(3, 8)}`, 3, 8);
  if (fitsXp(width, height) && fits(4, 4)) add('XP', `XP walk: 4 × 4 frames of ${frames(4, 4)}`, 4, 4);
  if (width % 3 === 0 && height % 4 === 0 && (width / 3) * 4 === (height / 4) * 3) add('RM2K', `2000/2003 character: 3 × 4 frames of ${frames(3, 4)}`, 3, 4);
  if (fits(9, 6, 1.34)) add('SV', `Battler: 9 × 6 frames of ${frames(9, 6)}`, 9, 6);
  if (width % 3 === 0 && width / 3 === height) add('TVD', `Damage: 3 frames of ${frames(3, 1)}`, 3, 1);
  add('FG', `Portrait (face picture), ${width}×${height}`, 1, 1);
  if (width <= 64 && height <= 64) add('icon', 'Variation icon', 1, 1);
  if (!/^!?\$/.test(fileName) && width % 12 === 0 && height % 8 === 0) add('cut', `8 characters: cut into 8 first (4 × 2 of ${frames(4, 2)})`, 4, 2);
  // A face set: 8 square faces (96px in VX Ace, 144px in MV/MZ).
  if (width % 4 === 0 && height % 2 === 0 && width / 4 === height / 2 && width / 4 >= 48) add('cut', `A face set: cut into 8 portraits (4 × 2 of ${frames(4, 2)})`, 4, 2);
  // Not a character: an asset (tileset, icon set, window skin...), by its name and size.
  const assets = assetsOf(width, height, fileName);
  for (const a of assets) {
    const e = ASSET_TYPES[a.type].engines[a.engine];
    // A tileset's lines show its autotiles (A1 to A3), else its cells.
    const g = assetBlocks(a.type, a.engine, width, height) || assetGrid(a.type, a.engine, width, height);
    all.push({ use: 'PIC', asset: a.type, engine: a.engine, sure: a.sure, label: `Asset: ${ASSET_TYPES[a.type].label}`, cols: e.w ? 1 : g.cols, rows: e.w ? 1 : g.rows, standard: ENGINES[a.engine] });
  }
  all.push({ use: 'PIC', asset: null, label: 'Asset: another picture (enemy, background, picture…)', cols: 1, rows: 1, standard: '' });
  add('cut', 'Something else: cut it into pieces', 1, 1);
  const sure = all.findIndex((r) => r.sure);
  const best = sure >= 0 ? null : guessSheet(width, height, fileName).sheet;
  const i = sure >= 0 ? sure : all.findIndex((r) => r.use === best);
  if (i > 0) all.unshift(...all.splice(i, 1));
  if (i >= 0) all[0].best = true;
  return all;
}
