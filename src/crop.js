// A face or a picture cut out of a bigger portrait: a full-body picture made of big portrait
// parts gives the 144 x 144 face (and other sizes) from the part of it you pick.

import { createImage } from './recolor.js';

/**
 * The crop box for an output of outW x outH: `crop.w` wide, as tall as the output's shape, kept
 * inside the picture. Without a crop: the top middle of the picture (where a face usually is).
 * @returns {{x:number, y:number, w:number, h:number}}
 */
export function cropBox(crop, picW, picH, outW, outH) {
  const aspect = outH / outW;
  let w = Math.round(crop?.w || Math.min(picW, picH / aspect, outW > picW ? picW : outW));
  w = Math.max(1, Math.min(w, picW, Math.floor(picH / aspect)));
  const h = Math.max(1, Math.round(w * aspect));
  const x = Math.round(crop ? crop.x : (picW - w) / 2);
  const y = Math.round(crop ? crop.y : 0);
  return { x: Math.max(0, Math.min(picW - w, x)), y: Math.max(0, Math.min(picH - h, y)), w, h };
}

/**
 * A box of a picture made outW x outH. Shrinking averages the pixels each output pixel covers
 * (weighted by their alpha, so edges don't darken); growing repeats pixels (pixel art stays sharp).
 */
export function cropScale(image, box, outW, outH) {
  const out = createImage(outW, outH);
  const sx = box.w / outW;
  const sy = box.h / outH;
  for (let oy = 0; oy < outH; oy++) {
    const y0 = box.y + oy * sy;
    const y1 = y0 + sy;
    for (let ox = 0; ox < outW; ox++) {
      const x0 = box.x + ox * sx;
      const x1 = x0 + sx;
      const o = (oy * outW + ox) * 4;
      if (sx <= 1 && sy <= 1) {
        const i = (Math.min(image.height - 1, Math.floor(y0)) * image.width + Math.min(image.width - 1, Math.floor(x0))) * 4;
        out.data.set(image.data.subarray(i, i + 4), o);
        continue;
      }
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let area = 0;
      for (let y = Math.floor(y0); y < Math.ceil(y1) && y < image.height; y++) {
        const wy = Math.min(y + 1, y1) - Math.max(y, y0);
        for (let x = Math.floor(x0); x < Math.ceil(x1) && x < image.width; x++) {
          const wt = wy * (Math.min(x + 1, x1) - Math.max(x, x0));
          const i = (y * image.width + x) * 4;
          const al = image.data[i + 3] * wt;
          r += image.data[i] * al;
          g += image.data[i + 1] * al;
          b += image.data[i + 2] * al;
          a += al;
          area += wt;
        }
      }
      if (a > 0) out.data.set([r / a, g / a, b / a, a / area], o);
    }
  }
  return out;
}

/**
 * Every frame of a sheet cut to the same box (`crop`: x, y, w in pixels of a frame; as tall as
 * the frame's shape), at the same size: a sheet of cols x rows frames of the box's size.
 * @param {{w:number, h:number, cols:number, rows:number}} frame
 */
export function cropFrames(image, frame, crop) {
  const box = cropBox(crop, frame.w, frame.h, frame.w, frame.h);
  const out = createImage(box.w * frame.cols, box.h * frame.rows);
  for (let r = 0; r < frame.rows; r++) {
    for (let c = 0; c < frame.cols; c++) {
      for (let y = 0; y < box.h; y++) {
        const from = ((r * frame.h + box.y + y) * image.width + c * frame.w + box.x) * 4;
        out.data.set(image.data.subarray(from, from + box.w * 4), ((r * box.h + y) * out.width + c * box.w) * 4);
      }
    }
  }
  return out;
}

/** A sheet with a mirrored copy under it (2 directions): every frame flipped left to right in place. */
export function withMirrored(image, frame) {
  const out = createImage(image.width, image.height * 2);
  out.data.set(image.data);
  for (let y = 0; y < image.height; y++) {
    for (let x = 0; x < image.width; x++) {
      const c = Math.floor(x / frame.w);
      const mx = c * frame.w + (frame.w - 1 - (x - c * frame.w));
      const i = (y * image.width + x) * 4;
      out.data.set(image.data.subarray(i, i + 4), ((image.height + y) * image.width + mx) * 4);
    }
  }
  return out;
}

/** The top `rows` rows of frames of a sheet (1 direction: only the first, facing down). */
export function firstRows(image, frameH, rows = 1) {
  const out = createImage(image.width, Math.min(image.height, frameH * rows));
  out.data.set(image.data.subarray(0, out.data.length));
  return out;
}
