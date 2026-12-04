// Export targets: each RPG Maker reads its pictures by its own rules (file names, frame layout,
// sizes, colours). The sheets are made once, the MV/MZ way; on export they are turned into what the
// chosen engine expects, in the background. Pure: no DOM.
//
//   MV / MZ        walk "$Name.png" (any frame size), faces 144 x 144, side view battlers 9 x 6
//   VX / VX Ace    walk "$Name.png" (any frame size), faces 96 x 96, no side view battlers
//   XP             one character per file, 4 x 4 frames (stands on frame 1), no faces, its
//                  battlers are front view pictures (not made here)
//   2000 / 2003    a charset of 8 characters (288 x 256, frames 24 x 32, rows up, right, down, left),
//                  a faceset of 16 faces (192 x 192, 48 x 48 each), 256 colours (png8.js)
//   Other engines  the sheets as they are, plainly named

import { createImage, majorityPixel } from './recolor.js';
import { walkToXp, walkToRm2k } from './xp.js';

/** [id, label] in the order offered; the first is the preset. */
export const EXPORT_TARGETS = [
  ['mz', 'RPG Maker MV / MZ'],
  ['vx', 'RPG Maker VX / VX Ace'],
  ['xp', 'RPG Maker XP'],
  ['rm2k', 'RPG Maker 2000 / 2003'],
  ['unite', 'RPG Maker Unite (zip)'],
  ['any', 'Other engines (plain sprite sheets)'],
];

/** The target for a saved choice ("rm" was MV/MZ and the older ones together). */
export const targetOf = (id) => (EXPORT_TARGETS.some(([t]) => t === id) ? id : 'mz');

/** Where the files go, per target, for the export's help text. */
export const TARGET_HELP = {
  mz: 'Walk sheets are saved as $name.png (one character; with $ any size works) for img/characters, battlers for img/sv_actors, portraits (144 x 144) for img/faces.',
  vx: 'Walk and damage sheets as $name.png for Graphics/Characters (with $ any size works), portraits made 96 x 96 for Graphics/Faces. VX and VX Ace have no side view battlers: the battler is left out.',
  xp: 'Walk sheets as name.png with XP\'s 4 x 4 frames (it stands on the first) for Graphics/Characters. XP has no faces and its battlers are front view pictures: portrait, damage and battler are left out.',
  rm2k: 'A charset (288 x 256: the character in the first of 8 places, frames 24 x 32) for CharSet, and a faceset (192 x 192: the face, 48 x 48, in the first of 16 places) for FaceSet, in 256 colours as 2000 and 2003 need. Damage and battler are left out: their battle sets have other poses.',
  unite: 'A zip with a folder per sheet: one picture per animation, its frames side by side, as RPG Maker Unite\'s asset manager takes them.',
  any: 'The sheets as they are, for any engine: name_portrait.png, name_walk.png (3 frames across, rows down, left, right, up), name_damage.png and name_battler.png.',
};

/** Whether the "!" (no 6-pixel lift) choice means anything for this target. */
export const targetShifts = (target) => target === 'mz' || target === 'vx';

/**
 * Every frame made to fit inside w x h, keeping its proportions, standing on the bottom and
 * centred. Smaller: each pixel takes the colour covering most of it (pixel art keeps its colours);
 * bigger: pixel for pixel.
 * @param {{w:number, h:number, cols:number, rows:number}} frame
 */
export function fitFrames(image, frame, w, h) {
  const scale = Math.min(w / frame.w, h / frame.h);
  const sw = Math.max(1, Math.round(frame.w * scale));
  const sh = Math.max(1, Math.round(frame.h * scale));
  const out = createImage(w * frame.cols, h * frame.rows);
  const k = frame.w / sw;
  const ky = frame.h / sh;
  for (let row = 0; row < frame.rows; row++) {
    for (let col = 0; col < frame.cols; col++) {
      const fx = col * frame.w;
      const fy = row * frame.h;
      const ox = col * w + Math.floor((w - sw) / 2);
      const oy = row * h + (h - sh);
      for (let y = 0; y < sh; y++) {
        for (let x = 0; x < sw; x++) {
          const i = majorityPixel(image.data, image.width, fx + x * k, fy + y * ky, fx + (x + 1) * k, fy + (y + 1) * ky, fx, fy, fx + frame.w, fy + frame.h);
          if (i >= 0) out.data.set(image.data.subarray(i, i + 4), ((oy + y) * out.width + ox + x) * 4);
        }
      }
    }
  }
  return out;
}

/** A picture put in the top left place of a bigger, empty one (2000/2003 sets of 8 or 16). */
function inFirstPlace(image, width, height) {
  const out = createImage(width, height);
  for (let y = 0; y < Math.min(image.height, height); y++) {
    out.data.set(image.data.subarray(y * image.width * 4, y * image.width * 4 + Math.min(image.width, width) * 4), y * width * 4);
  }
  return out;
}

const isWalkGrid = (frame) => frame.cols === 3 && frame.rows === 4;

/**
 * One sheet as the target engine reads it: {image, file, indexed?} (indexed: save in 256 colours),
 * or {skip: reason} when the engine has no such picture or can't read this one.
 * @param {string} target see EXPORT_TARGETS
 * @param {'FG'|'TV'|'TVD'|'SV'} key the sheet
 * @param {{w:number, h:number, cols:number, rows:number}} frame its frames
 * @param {string} name the character's name, safe for a file name
 * @param {{noShift?:boolean}} [opts]
 */
export function exportSheet(target, key, image, frame, name, { noShift = false } = {}) {
  const dollar = `${noShift ? '!' : ''}$${name}.png`;
  const one = { w: image.width, h: image.height, cols: 1, rows: 1 };
  if (target === 'any') {
    return { image, file: `${name}_${{ FG: 'portrait', TV: 'walk', TVD: 'damage', SV: 'battler' }[key]}.png` };
  }
  if (target === 'vx') {
    if (key === 'SV') return { skip: 'VX and VX Ace have no side view battlers' };
    if (key === 'FG') return { image: image.width === 96 && image.height === 96 ? image : fitFrames(image, one, 96, 96), file: `${name}_face.png` };
    return { image, file: key === 'TV' ? dollar : `${noShift ? '!' : ''}$${name}_damage.png` };
  }
  if (target === 'xp') {
    if (key !== 'TV') return { skip: { FG: 'XP has no faces', TVD: 'XP has no damage sheets', SV: 'XP battlers are front view pictures' }[key] };
    if (!isWalkGrid(frame)) return { skip: 'XP walks need 4 directions of 3 frames' };
    return { image: walkToXp(image), file: `${name}.png` };
  }
  if (target === 'rm2k') {
    if (key === 'FG') return { image: inFirstPlace(fitFrames(image, one, 48, 48), 192, 192), file: `${name}_faceset.png`, indexed: true };
    if (key !== 'TV') return { skip: key === 'SV' ? '2003 battle sets have their own poses' : '2000 and 2003 have no damage sheets' };
    if (!isWalkGrid(frame)) return { skip: '2000 and 2003 walks need 4 directions of 3 frames' };
    const small = frame.w === 24 && frame.h === 32 ? image : fitFrames(image, frame, 24, 32);
    return { image: inFirstPlace(walkToRm2k(small), 288, 256), file: `${name}_charset.png`, indexed: true };
  }
  // MV / MZ: as made.
  return { image, file: { FG: `${name}_face.png`, TV: dollar, TVD: `${name}_damage.png`, SV: `${name}.png` }[key] };
}
