// Character model: which variant per part (from any body type), which gradient per colour slot,
// and per-part pixel offsets.

import { PAINTED_SLOTS, PAINTED_FOLLOWS, styleOf } from './vxace.js';
import { selectable } from './parse.js';
import { PART_ORDER, REQUIRED_PARTS, SLOTS, SLOT_BY_RGB, ALL_BODIES } from './format.js';
import { preferredCategory, preferredCategories, customGradientToJson, customGradientFromJson, uniqueGradients } from './gradients.js';
import { partOfKey, pieceKeys, selectedItems, variantForSheet } from './compose.js';
import { SHEET_KEYS, PART_SHEETS } from './format.js';

// v1: variant ids were "pack/pNN" (one body type per character).
// v2: variant ids are "pack/bodyType/part/pNN" and characters may carry offsets.
// v3: several items per part ("AccA 2"), with optional own colours per item (itemColors).
export const CHARACTER_FILE_VERSION = 3;

export function createCharacter(bodyType) {
  return { name: 'New character', bodyType, parts: {}, colors: {}, offsets: {}, itemColors: {}, split: {} };
}

/** Item keys worn for a part, first item first: ["AccA", "AccA 2", ...]. */
export function itemKeys(character, part) {
  return Object.keys(character.parts)
    .filter((k) => k !== part && partOfKey(k) === part)
    .sort((a, b) => Number(a.split(' ').pop()) - Number(b.split(' ').pop()));
}

/**
 * Adds another item of a part (any part, as many as you like) and returns its key.
 * @param {string|null} id the variant it wears: a copy of the first one unless given
 */
export function addItem(character, part, id = character.parts[part] || null) {
  let n = 2;
  while (`${part} ${n}` in character.parts) n++;
  const key = `${part} ${n}`;
  character.parts[key] = id;
  return key;
}

/** Removes an extra item and everything stored for it and its pieces. */
export function removeItem(character, key) {
  delete character.parts[key];
  for (const k of [key, ...pieceKeys(character, key)]) {
    delete character.offsets?.[k];
    delete character.itemColors?.[k];
    delete character.clip?.[k];
  }
  delete character.split?.[key];
  delete character.sheetParts?.[key];
  delete character.hidden?.[key];
}

/** Part names for the editor: known parts first, then custom part names found in any pack. */
export function partNames(library, bodyType) {
  const found = new Set();
  const body = library.bodyTypes.get(bodyType);
  if (body) body.parts.forEach((_, p) => found.add(p));
  // Parts that only exist for other body types are still offered (mixing is allowed).
  for (const b of library.bodyTypes.values()) b.parts.forEach((_, p) => found.add(p));
  const known = PART_ORDER.filter((p) => found.has(p));
  const extra = [...found].filter((p) => !PART_ORDER.includes(p)).sort();
  return [...known, ...extra];
}

/** Colour slots that the currently selected variants actually use. */
export function usedSlots(character, library) {
  const ids = new Set();
  for (const variantId of Object.values(character.parts)) {
    const variant = variantId && library.variants.get(variantId);
    if (!variant) continue;
    for (const layer of variant.layers) {
      if (layer.slotId) ids.add(layer.slotId);
      (layer.paint || layer.mask)?.slots?.forEach((s) => ids.add(s));
    }
  }
  return [...SLOTS.filter((s) => ids.has(s.id)), ...PAINTED_SLOTS.filter((s) => ids.has(s.id))];
}

/**
 * A colour slot's name, after the parts worn that use it: RPG Maker's name for its own parts; parts
 * of your own (a "Hat") or assets (a "Window") that use its colour give it their name instead
 * ("Hat", "Hat sub 1"), or next to it when RPG Maker's part uses it too ("Accessory A main · Hat").
 */
export function slotName(slot, character, library) {
  if (!slot || slot.painted || !character) return slot?.label;
  const own = new Set();
  const others = [];
  for (const [key, variantId] of Object.entries(character.parts || {})) {
    const variant = variantId && library?.variants?.get(variantId);
    if (!variant) continue;
    const uses = variant.layers.some((l) => l.slotId === slot.id || [...((l.paint || l.mask)?.slots || [])].includes(slot.id));
    if (!uses) continue;
    const part = variant.part || partOfKey(key);
    if (PART_ORDER.includes(part)) own.add(part);
    else if (!others.includes(part)) others.push(part);
  }
  if (!others.length) return slot.label;
  if (own.size) return `${slot.label} · ${others.join(' · ')}`;
  const sub = slot.label.match(/( sub \d+| sub| \(sub\))$/)?.[1] || '';
  return `${others.join(' · ')}${sub}`;
}

/**
 * Picks a default variant for required parts so a fresh character is never invisible.
 * A part set to null was deliberately cleared ("None") and stays empty.
 */
export function applyDefaults(character, library) {
  const body = library.bodyTypes.get(character.bodyType);
  if (!body && character.bodyType !== ALL_BODIES) return character;
  // All body types: the first body type that has the part (Male before the others).
  const bodies = body ? [body] : [...library.bodyTypes.entries()].sort(([a], [b]) => (b === 'Male') - (a === 'Male')).map(([, b]) => b);
  for (const part of REQUIRED_PARTS) {
    const first = bodies.flatMap((b) => [...(b.parts.get(part)?.values() || [])]).find(selectable);
    if (first && character.parts[part] === undefined) character.parts[part] = first.id;
  }
  return character;
}

function pick(list, rng) {
  return list[Math.floor(rng() * list.length)];
}

const PLAIN_SHAPE = { x: 0, y: 0, rot: 0, scale: 100, flipX: false, flipY: false };

/**
 * Moving parts together: the change from `before` to `after` (one part's position on one image)
 * made to another part's position: moved, turned and resized by as much, mirrored or flipped when
 * that one was. Returns the new shape.
 */
export function shiftShape(shape, before, after) {
  const s = { ...PLAIN_SHAPE, ...(shape || {}) };
  const b = { ...PLAIN_SHAPE, ...(before || {}) };
  const a = { ...PLAIN_SHAPE, ...(after || {}) };
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  return {
    x: clamp(s.x + a.x - b.x, -64, 64),
    y: clamp(s.y + a.y - b.y, -64, 64),
    rot: ((s.rot + a.rot - b.rot + 540) % 360) - 180 || 0,
    scale: clamp(s.scale + a.scale - b.scale, 10, 400),
    flipX: a.flipX !== b.flipX ? !s.flipX : s.flipX,
    flipY: a.flipY !== b.flipY ? !s.flipY : s.flipY,
    // Width and height on their own: changed by as much (kept only when they differ from the size).
    ...own('scaleX'),
    ...own('scaleY'),
  };
  function own(f) {
    const size = clamp(s.scale + a.scale - b.scale, 10, 400);
    const v = clamp((s[f] || s.scale) + (a[f] || a.scale) - (b[f] || b.scale), 10, 400);
    return v !== size ? { [f]: v } : {};
  }
}

/**
 * Rules for randomizing. All optional:
 * - chances: {part: 0..100} chance a part is worn (default 50, Body/Face 100)
 * - mixBodyTypes: also pick parts made for other body types
 * - anyColour: any gradient for any slot (default: the slot's suggested colours)
 * - links: [{slot, follows}] a slot always gets the same colour as another (eyebrows = hair)
 * - apart: [[partA, partB]] never worn together (the second one is dropped)
 * - notOn: [[part, bodyType]] never worn by that body type (no beards on Kid or Female)
 * - setChance: 0..100 chance to put a random saved set on top, from `sets`
 */
export const DEFAULT_RULES = { chances: {}, mixBodyTypes: false, anyColour: false, links: [], apart: [], notOn: [], setChance: 0, style: 'any' };

/** Chance (0..1) that a part is worn under the rules. */
export function wearChance(part, rules = DEFAULT_RULES) {
  const c = rules.chances?.[part];
  if (c != null && c !== '') return Math.max(0, Math.min(100, Number(c))) / 100;
  return REQUIRED_PARTS.has(part) ? 1 : 0.5;
}

/**
 * Randomises parts and colours.
 * @param {object} options.locked set of part names / slot ids that must not change
 * @param {object} options.rules see DEFAULT_RULES
 * @param {object[]} options.sets saved character sets, for rules.setChance
 */
export function randomize(character, library, gradients, { rng = Math.random, locked = new Set(), rules = DEFAULT_RULES, sets = [], syncColours = true } = {}) {
  let next = { ...character, parts: { ...character.parts }, colors: { ...character.colors }, split: { ...(character.split || {}) } };
  const changed = (part, id) => {
    if (next.parts[part] !== id) delete next.split[part]; // pieces belong to the old variant
    next.parts[part] = id;
  };
  const own = library.bodyTypes.get(character.bodyType);
  const parts = new Set(own ? own.parts.keys() : []);
  // All body types: parts of every body type, like "mix body types".
  if (character.bodyType === ALL_BODIES) rules = { ...rules, mixBodyTypes: true };
  if (rules.mixBodyTypes) for (const b of library.bodyTypes.values()) b.parts.forEach((_, p) => parts.add(p));
  // VX Ace and MV/MZ parts: mixed ('any'), one style per character ('same'), or only one of them.
  let style = rules.style && rules.style !== 'any' ? rules.style : null;
  if (style === 'same') {
    const kept = [...locked].map((p) => library.variants.get(next.parts[p])).find(Boolean);
    const styles = [...new Set([...library.variants.values()].filter(selectable).map(styleOf))];
    style = kept ? styleOf(kept) : styles.length > 1 ? pick(styles, rng) : null;
  }
  for (const part of parts) {
    if (locked.has(part)) continue;
    const ids = (b) => [...(b?.parts.get(part)?.values() || [])].filter((v) => selectable(v) && (!style || styleOf(v) === style)).map((v) => v.id);
    const pool = rules.mixBodyTypes ? [...library.bodyTypes.values()].flatMap(ids) : ids(own);
    if (!pool.length) continue;
    changed(part, rng() < wearChance(part, rules) ? pick(pool, rng) : null);
  }
  for (const [a, b] of rules.apart || []) {
    if (next.parts[a] && next.parts[b] && !locked.has(b)) changed(b, null);
  }
  for (const [part, body] of rules.notOn || []) {
    if (body === character.bodyType && next.parts[part] && !locked.has(part)) changed(part, null);
  }

  if (gradients.length) {
    for (const slot of SLOTS) {
      if (locked.has(slot.id)) continue;
      const preferred = rules.anyColour ? [] : gradients.filter((g) => preferredCategories(slot.id).includes(g.category));
      next.colors[slot.id] = pick(uniqueGradients(preferred.length ? preferred : gradients), rng).id;
    }
  }

  // VX Ace parts: a random painted colour (cell) for each painted slot.
  const vxace = library.packs.some((p) => p.format === 'vxace');
  // With colour sync and MV/MZ colours to follow, they follow those instead.
  for (const slot of vxace ? PAINTED_SLOTS : []) {
    if (locked.has(slot.id)) continue;
    if (syncColours && gradients.length && PAINTED_FOLLOWS[slot.id]) delete next.colors[slot.id];
    else next.colors[slot.id] = `painted:${Math.floor(rng() * slot.count)}`;
  }

  if (sets.length && rng() < (rules.setChance || 0) / 100) {
    next = applySet(next, pick(sets, rng), library).character;
  }
  // Links last, so they also follow colours that came from a set.
  for (const { slot, follows } of rules.links || []) {
    if (slot && follows && !locked.has(slot) && next.colors[follows]) next.colors[slot] = next.colors[follows];
  }
  return next;
}

/**
 * Finds a variant for a saved reference. Exact id first; otherwise the same body type and part
 * number from any pack (so a renamed pack folder still loads), then the same part number from any
 * body type. Understands v1 ids ("pack/pNN") via `fallbackBodyType`.
 */
export function resolveVariant(library, part, savedId, fallbackBodyType) {
  if (!savedId) return null;
  const exact = library.variants.get(savedId);
  if (exact && exact.part === part) return savedId;

  const segments = savedId.split('/');
  const pid = segments[segments.length - 1];
  const bodyType = segments.length >= 4 ? segments[segments.length - 3] : fallbackBodyType;
  const inBody = (name) => {
    for (const [id, v] of library.bodyTypes.get(name)?.parts.get(part) || []) if (v.pid === pid) return id;
    return null;
  };
  const sameBody = inBody(bodyType);
  if (sameBody) return sameBody;
  for (const name of library.bodyTypes.keys()) {
    const found = inBody(name);
    if (found) return found;
  }
  return null;
}

/**
 * Which packs a character uses, for crediting: [{pack, parts: ["Eyes p03", ...], colours}].
 * Includes packs that only lend a sheet (odd-eye bodies) or a colour.
 */
export function creditsFor(character, library) {
  const byPack = new Map();
  const entry = (pack) => {
    if (!byPack.has(pack)) byPack.set(pack, { pack, parts: new Set(), colours: false });
    return byPack.get(pack);
  };
  for (const { key, variant } of selectedItems(character, library)) {
    for (const sheet of PART_SHEETS) {
      const source = variantForSheet(variant, sheet, library);
      if (source) entry(source.pack).parts.add(`${key} ${source.pid}`);
    }
  }
  const packNames = new Set(library.packs.map((p) => p.name));
  const colourIds = [
    ...Object.values(character.colors || {}),
    ...Object.values(character.itemColors || {}).flatMap((c) => Object.values(c)),
  ];
  for (const id of colourIds) {
    const pack = id?.split('/')[0];
    if (packNames.has(pack)) entry(pack).colours = true;
  }
  return [...byPack.values()].map((c) => ({ ...c, parts: [...c.parts] }));
}

/** Plain-text credits, ready to paste into a game's credits. */
export function creditsText(credits, notes = {}) {
  return credits.map((c) => {
    const what = [c.parts.length ? c.parts.join(', ') : '', c.colours ? 'colours' : ''].filter(Boolean).join('; ');
    const note = notes[c.pack]?.trim();
    return `${c.pack}${note ? ` (${note})` : ''}: ${what}`;
  }).join('\n');
}

/**
 * A character set: a partial character (some items, with their colours, positions, pieces and
 * visibility) that can be put on top of any character, e.g. "Knight armour" or "Red-haired".
 * @param {string[]} keys item keys to include
 */
export function makeSet(character, library, name, keys, includeColours = true) {
  const pick = (obj) => Object.fromEntries(Object.entries(obj || {}).filter(([k]) => keys.includes(k) || keys.some((key) => k.startsWith(`${key} #`))));
  const set = {
    name,
    parts: Object.fromEntries(keys.map((k) => [k, character.parts[k] ?? null])),
    offsets: structuredClone(pick(character.offsets)),
    itemColors: structuredClone(pick(character.itemColors)),
    split: structuredClone(pick(character.split)),
    clip: structuredClone(pick(character.clip)),
    colors: {},
  };
  if (includeColours) {
    const slots = usedSlots({ parts: Object.fromEntries(keys.map((k) => [k, character.parts[k]])) }, library);
    for (const s of slots) if (character.colors[s.id]) set.colors[s.id] = character.colors[s.id];
  }
  return set;
}

/**
 * The wearer's own parts: a set made from a whole character leaves them out, so putting it on
 * changes clothes, hair and accessories, not who wears them.
 */
export const OWN_PARTS = new Set(['Body', 'Face', 'Ears', 'Eyes', 'Eyebrows', 'Nose', 'Mouth']);

/**
 * A set with only some of its items (and their positions, colours, pieces and cuts); colours of
 * slots that no kept item uses are dropped (when the library knows the slots), or all of them.
 */
export function trimSet(set, keys, keepColours = true, library = null) {
  const keep = (k) => keys.some((key) => k === key || k.startsWith(`${key} #`));
  const only = (obj) => Object.fromEntries(Object.entries(obj || {}).filter(([k]) => keep(k)));
  const parts = only(set.parts);
  let colors = keepColours ? { ...(set.colors || {}) } : {};
  if (keepColours && library) {
    const used = new Set(usedSlots({ parts }, library).map((s) => s.id));
    if (used.size) colors = Object.fromEntries(Object.entries(colors).filter(([slot]) => used.has(slot)));
  }
  return { ...set, parts, offsets: only(set.offsets), itemColors: keepColours ? only(set.itemColors) : {}, split: only(set.split), clip: only(set.clip), colors };
}

/**
 * A set made from a whole character (it has a Body or Face) without the wearer's own parts: sets
 * made before they were left out. Other sets are returned as they are.
 */
export function withoutOwnParts(set) {
  const keys = Object.keys(set.parts || {});
  if (!keys.some((k) => partOfKey(k) === 'Body' || partOfKey(k) === 'Face')) return set;
  return trimSet(set, keys.filter((k) => !OWN_PARTS.has(partOfKey(k))));
}

/**
 * Puts a set on a character: its items replace the same items, everything else stays. Colours
 * of slots that the parts underneath use too (skin, eyes...) stay the wearer's.
 */
export function applySet(character, set, library) {
  const next = structuredClone({ ...character, offsets: character.offsets || {}, itemColors: character.itemColors || {}, split: character.split || {}, clip: character.clip || {} });
  const missing = [];
  for (const [key, id] of Object.entries(set.parts || {})) {
    if (!id) {
      next.parts[key] = null;
      continue;
    }
    const resolved = resolveVariant(library, partOfKey(key), id, character.bodyType);
    if (!resolved) missing.push(`${key} ${id}`);
    next.parts[key] = resolved;
    // Start the item clean, then take the set's settings for it.
    for (const field of ['offsets', 'itemColors', 'split', 'clip']) {
      for (const k of Object.keys(next[field])) if (k === key || k.startsWith(`${key} #`)) delete next[field][k];
    }
  }
  for (const field of ['offsets', 'itemColors', 'split', 'clip']) Object.assign(next[field], structuredClone(set[field] || {}));
  // A colour slot only the set uses becomes the character's colour. One the parts underneath use
  // too (hair colour: the eyebrows) stays theirs, and the set's items get the set's colour as
  // their own, so the set looks the same on every character, after Randomize too.
  const underneath = new Set(usedSlots({ parts: Object.fromEntries(Object.entries(next.parts).filter(([k]) => !(k in (set.parts || {})))) }, library).map((s) => s.id));
  for (const [slot, colour] of Object.entries(set.colors || {})) {
    if (!underneath.has(slot)) {
      next.colors[slot] = colour;
      continue;
    }
    for (const key of Object.keys(set.parts || {})) {
      if (!next.parts[key]) continue;
      const own = usedSlots({ parts: { [key]: next.parts[key] } }, library).map((s) => s.id);
      // Slots not known yet (masks not read): give it the colour anyway, unused it does nothing.
      if (own.length && !own.includes(slot)) continue;
      const colours = (next.itemColors[key] ||= {});
      if (!(slot in colours)) colours[slot] = colour;
    }
  }
  return { character: next, missing };
}

export function serializeCharacter(character, customGradients) {
  const used = new Set([
    ...Object.values(character.colors),
    ...Object.values(character.itemColors || {}).flatMap((c) => Object.values(c)),
  ]);
  return JSON.stringify(
    {
      format: 'rpgmaker-xgen-character',
      version: CHARACTER_FILE_VERSION,
      character,
      customGradients: customGradients
        .filter((g) => used.has(g.id))
        .map(customGradientToJson),
    },
    null,
    2,
  );
}

/**
 * @returns {{character:object, customGradients:object[], missing:string[]}}
 */
/** True for RPG Maker MZ's own generator presets ("CharacterGeneratorSettings" .json files). */
export function isGeneratorSettings(data) {
  return data?.identity === 'CharacterGeneratorSettings' && typeof data.patterns === 'object';
}

/**
 * The variant of a part with this number ("p04" also finds "p4" or "p004"), own body type first.
 * pack: look in that pack first (onlyPack: only there).
 */
function variantByNumber(library, part, pid, bodyType, pack = null, onlyPack = false) {
  const n = Number(pid.replace(/\D/g, ''));
  const order = [bodyType, ...[...library.bodyTypes.keys()].filter((b) => b !== bodyType)];
  const find = (inPack) => {
    const candidates = order.flatMap((name) => [...(library.bodyTypes.get(name)?.parts.get(part) || [])])
      .filter(([, v]) => !inPack || v.pack === inPack);
    return candidates.find(([, v]) => v.pid === pid)?.[0]
      || candidates.find(([, v]) => v.basePid === v.pid && Number(v.pid.replace(/\D/g, '')) === n)?.[0] || null;
  };
  return (pack && find(pack)) || (onlyPack ? null : find(null));
}

/** True for a gradient row that is one colour from end to end. */
function isFlat(colors) {
  if (!colors?.length) return false;
  for (let i = 4; i < colors.length; i += 4) {
    if (colors[i] !== colors[0] || colors[i + 1] !== colors[1] || colors[i + 2] !== colors[2]) return false;
  }
  return true;
}

const gradientPack = (g) => g.pack ?? g.id.slice(0, g.id.lastIndexOf('/'));

/**
 * The opened folder a generator preset was made with: the one that has the most of its parts,
 * then one with RPG Maker MZ's gradient sheets (grad_hair.png, ...; MV has one gradients.png),
 * then the first opened. Several generators (MV, MZ, DLC) share part numbers with other pictures.
 */
function presetPack(data, library, bodyType, partByLower, gradients) {
  const wanted = Object.entries(data.patterns || {}).filter(([, pid]) => pid)
    .map(([key, pid]) => [partByLower.get(key.toLowerCase()), String(pid)]).filter(([part]) => part);
  const mz = new Set(gradients.filter((g) => g.source === 'file' && g.category !== 'all').map(gradientPack));
  let best = null;
  let bestScore = -1;
  for (const { name } of library.packs || []) {
    const has = wanted.filter(([part, pid]) => variantByNumber(library, part, pid, bodyType, name, true)).length;
    const score = has * 2 + (mz.has(name) ? 1 : 0);
    if (score > bestScore) [best, bestScore] = [name, score];
  }
  return best;
}

/**
 * Reads a preset saved by RPG Maker MZ's own character generator:
 * {gender, patterns: {fronthair: "p21", ...}, colors: {"#FCCB0A": 23, ...}, offsets: {nose: {x, y}}}.
 * Colours are keyed by mask colour and pick a row of that colour's gradient sheet (grad_skin,
 * grad_hair, grad_eyes or grad_common). Offsets move face parts.
 * @param {Array} gradients loaded gradients, to find the rows in
 */
export function fromGeneratorSettings(data, library, gradients = [], name = 'Character') {
  const missing = [];
  const wanted = String(data.gender || '').toLowerCase();
  const bodyType = [...library.bodyTypes.keys()].find((b) => b.toLowerCase() === wanted)
    || [...library.bodyTypes.keys()][0];
  if (bodyType?.toLowerCase() !== wanted) missing.push(`body type ${data.gender}`);
  const partByLower = new Map(PART_ORDER.map((p) => [p.toLowerCase(), p]));
  for (const p of library.bodyTypes.get(bodyType)?.parts.keys() || []) partByLower.set(p.toLowerCase(), p);

  const character = { ...createCharacter(bodyType), name };
  const pack = presetPack(data, library, bodyType, partByLower, gradients);
  for (const [key, pid] of Object.entries(data.patterns || {})) {
    const part = partByLower.get(key.toLowerCase());
    if (!part) {
      if (pid) missing.push(`${key} ${pid}`);
      continue;
    }
    if (!pid) {
      character.parts[part] = null;
      continue;
    }
    const id = variantByNumber(library, part, String(pid), bodyType, pack);
    if (!id) missing.push(`${part} ${pid}`);
    character.parts[part] = id;
  }

  // Row n of the slot's gradient sheet: the sheet for that colour (grad_hair, ...) of the preset's
  // folder, else of any folder; else a sheet for every colour, the preset's folder first.
  const rowsFor = (category) => {
    const files = gradients.filter((g) => g.source === 'file');
    const own = files.filter((g) => gradientPack(g) === pack);
    for (const cat of [category, 'all']) {
      for (const list of [own, files]) {
        const sheets = list.filter((g) => g.category === cat);
        if (sheets.length) return sheets;
      }
    }
    return [];
  };
  for (const [hex, row] of Object.entries(data.colors || {})) {
    const slot = SLOT_BY_RGB.get(parseInt(String(hex).replace('#', ''), 16));
    if (!slot || !Number.isInteger(row)) continue;
    const rows = rowsFor(preferredCategory(slot.id));
    const gradient = rows.find((g) => g.id.endsWith(`#${row}`));
    // A row of one flat colour (MZ's grad_common.png starts with an all-white row) is "no colour":
    // the part keeps the colours it is drawn in, like grey glasses frames.
    if (gradient && isFlat(gradient.colors)) continue;
    if (gradient) character.colors[slot.id] = gradient.id;
    else if (character.parts[slot.part]) missing.push(`${slot.label} colour ${row + 1}`);
  }

  for (const [key, o] of Object.entries(data.offsets || {})) {
    const part = partByLower.get(key.toLowerCase());
    if (!part || (!o?.x && !o?.y)) continue;
    character.offsets[part] = { face: { x: o.x || 0, y: o.y || 0, rot: 0 } };
  }
  return { character, customGradients: [], missing };
}

export function deserializeCharacter(json, library, gradients = [], fileName = '') {
  const data = JSON.parse(json);
  if (isGeneratorSettings(data)) {
    return fromGeneratorSettings(data, library, gradients, fileName.replace(/\.json$/i, '') || 'Character');
  }
  if (data.format !== 'rpgmaker-xgen-character') throw new Error('Not a character file');
  if (data.version > CHARACTER_FILE_VERSION) throw new Error('Character file is from a newer version');

  const saved = data.character;
  const missing = [];
  const bodyType = library.bodyTypes.has(saved.bodyType) || saved.bodyType === ALL_BODIES ? saved.bodyType : [...library.bodyTypes.keys()][0];
  if (bodyType !== saved.bodyType) missing.push(`body type ${saved.bodyType}`);

  const character = {
    name: saved.name || 'Character',
    bodyType,
    parts: {},
    colors: { ...saved.colors },
    offsets: structuredClone(saved.offsets || {}),
    itemColors: structuredClone(saved.itemColors || {}),
    drawOrder: structuredClone(saved.drawOrder || {}),
    split: structuredClone(saved.split || {}),
    clip: structuredClone(saved.clip || {}),
    hidden: { ...saved.hidden },
    sheetParts: {},
    sheetTransform: structuredClone(saved.sheetTransform || {}),
    taller: structuredClone(saved.taller || {}),
  };
  // Per-image choices: "hidden", or a variant id resolved like the parts themselves.
  for (const [key, choices] of Object.entries(saved.sheetParts || {})) {
    for (const [sheet, id] of Object.entries(choices || {})) {
      const resolved = id === 'hidden' ? id : resolveVariant(library, partOfKey(key), id, saved.bodyType);
      if (resolved) (character.sheetParts[key] ||= {})[sheet] = resolved;
      else missing.push(`${key} (${sheet}) ${id}`);
    }
  }
  for (const [part, id] of Object.entries(saved.parts || {})) {
    if (!id) {
      character.parts[part] = null;
      continue;
    }
    const resolved = resolveVariant(library, partOfKey(part), id, saved.bodyType);
    if (!resolved) missing.push(`${part} ${id}`);
    character.parts[part] = resolved;
  }
  const customGradients = (data.customGradients || []).map(customGradientFromJson);
  return { character, customGradients, missing };
}
