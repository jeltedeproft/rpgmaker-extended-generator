// Shareable setups: how someone set the generator up for their own parts (how their files are
// read, the colour masks made and painted for them, how sheets were cut, sheet sizes, sets,
// colours, randomize rules and characters), in one file others can import, or that a folder of
// parts can ship next to its pictures. Shared as a zip, it also holds the pictures (app.js).

export const SETUP_FORMAT = 'rpgmaker-xgen-setup';

/** Option settings a setup carries as they are. */
const OPTIONS = ['sheetOptions', 'extraSheets', 'imageTypes', 'fitFrame', 'flipGradient', 'syncColours', 'splitEverything', 'splitParts', 'recolourAll', 'makeRoom', 'smoothPixels', 'partStyle', 'noShift'];
/** Of the options, the sheet rules (added sheets and how sheets are made); the rest are "options". */
const SHEET_OPTIONS = ['sheetOptions', 'extraSheets', 'imageTypes'];

/** Settings keyed "<folder>|<file path>": stored per file path, so they fit any folder name. */
const BY_FILE = ['assignments', 'organizedFiles', 'cuts'];
/** Settings keyed "<folder>/<part id>": stored per part id without the folder (painted masks: "<part id>|sheet|layer"). */
const BY_PART = ['autoMasks', 'removedParts', 'maskEdits', 'lookalikes'];

/**
 * What a setup can hold, each included or left out on its own: [key, label, the settings it holds, 'option'
 * for the single options, listed on their own in the dialog].
 * Sets, characters and folders are picked one by one besides these.
 */
export const SETUP_PARTS = [
  ['files', 'How files are read, such as part categories and asset types', ['assignments', 'organizedFiles']],
  ['cuts', 'Image templates', ['cuts']],
  ['masks', 'Colour masks', ['autoMasks', 'maskEdits']],
  ['removed', 'Removed and hidden chosen parts', ['removedParts', 'lookalikes']],
  ['bodies', 'Asset types added or removed', ['createdBodies', 'removedBodies']],
  ['sheets', 'Image sizes and added templates', ['templates', ...SHEET_OPTIONS]],
  ['rules', 'Randomise rules', ['randomRules']],
  ['colours', 'Chosen colours', ['customGradients', 'hiddenGradients']],
  ['split', 'Split every part, and split all of a kind', ['splitEverything', 'splitParts'], 'option'],
  ['recolourAll', 'Recolour all: parts without a colour mask follow the colours', ['recolourAll'], 'option'],
  ['flipGradient', 'Flip gradient direction', ['flipGradient'], 'option'],
  ['syncColours', 'Sync colours: VX Ace parts follow the MV/MZ colours', ['syncColours'], 'option'],
  ['partStyle', 'Which style of parts is shown (VX Ace, MV/MZ or both)', ['partStyle'], 'option'],
  ['makeRoom', 'Expand boundaries', ['makeRoom'], 'option'],
  ['fitFrame', 'Fit within boundaries', ['fitFrame'], 'option'],
  ['smoothPixels', 'Pixel-perfect smoothing', ['smoothPixels'], 'option'],
  ['noShift', 'Save as !$ (no 6-pixel lift)', ['noShift'], 'option'],
];
const ALL_PARTS = SETUP_PARTS.map(([key]) => key);

/** Keys of one folder with the folder taken off ("Pack|a/b.png" -> "a/b.png"). */
function ownKeys(map, pack, sep) {
  const prefix = `${pack}${sep}`;
  return Object.fromEntries(Object.entries(map || {}).filter(([k]) => k.startsWith(prefix)).map(([k, v]) => [k.slice(prefix.length), v]));
}

/**
 * The setup for the given folders: what is set for their files and parts, plus the general
 * settings. `customGradients` are the user's own colours (JSON form, see customGradientToJson);
 * `characters` premade characters to share ({name, text}: a saved character file).
 * `include` lists the SETUP_PARTS keys to hold (all when left out); `sets` the names of the sets
 * to hold (all when left out). What is left out is not in the file, so loading it keeps yours.
 */
export function makeSetup(settings, packs, customGradients = [], { name = 'My setup', author = '', note = '', characters = [], include = ALL_PARTS, sets } = {}) {
  const setup = { format: SETUP_FORMAT, version: 1, name, author, note };
  const optionKeys = SETUP_PARTS.filter((p) => p[3] === 'option').map(([key]) => key);
  if (include.includes('options')) include = [...include, ...optionKeys]; // older callers: 'options' was every option
  const held = new Set(SETUP_PARTS.filter(([key]) => include.includes(key)).flatMap(([, , keys]) => keys));
  for (const key of BY_FILE) if (held.has(key)) setup[key] = Object.assign({}, ...packs.map((p) => ownKeys(settings[key], p, '|')));
  for (const key of BY_PART) if (held.has(key)) setup[key] = Object.assign({}, ...packs.map((p) => ownKeys(settings[key], p, '/')));
  setup.credits = packs.map((p) => settings.packCredits?.[p]).filter(Boolean).join('\n\n');
  if (held.has('createdBodies')) setup.createdBodies = settings.createdBodies || [];
  if (held.has('removedBodies') && settings.removedBodies?.length) setup.removedBodies = settings.removedBodies;
  if (held.has('templates')) setup.templates = settings.templates || {};
  if (held.has('randomRules')) setup.randomRules = settings.randomRules || null;
  setup.sets = (settings.sets || []).filter((s) => !sets || sets.includes(s.name));
  setup.options = Object.fromEntries(OPTIONS.filter((k) => held.has(k) && settings[k] !== undefined).map((k) => [k, settings[k]]));
  if (held.has('customGradients')) setup.customGradients = customGradients;
  if (held.has('hiddenGradients') && settings.hiddenGradients?.length) setup.hiddenGradients = settings.hiddenGradients;
  setup.characters = characters.map(({ name: n, text }) => ({ name: n, text }));
  return setup;
}

/** True for a setup file's parsed JSON. */
export function isSetup(data) {
  return data?.format === SETUP_FORMAT;
}

/**
 * Settings with a setup applied to the given folders (a new object; the input is not changed).
 * Per-file and per-part entries go to every folder; sets are added (same name: replaced),
 * sheet sizes, rules and options taken over. Returns the colours and characters to add too.
 * @returns {{settings:object, customGradients:object[], characters:Array<{name:string, text:string}>, counts:{files:number, parts:number, sets:number}}}
 */
export function applySetup(settings, setup, packs) {
  if (!isSetup(setup)) throw new Error('A setup file is not detected.');
  const next = structuredClone(settings);
  let files = 0;
  let parts = 0;
  for (const pack of packs) {
    for (const key of BY_FILE) {
      for (const [path, v] of Object.entries(setup[key] || {})) {
        (next[key] ||= {})[`${pack}|${path}`] = v;
        if (key === 'assignments') files++;
      }
    }
    for (const key of BY_PART) {
      for (const [id, v] of Object.entries(setup[key] || {})) {
        (next[key] ||= {})[`${pack}/${id}`] = v;
        if (key === 'autoMasks') parts++;
      }
    }
    if (setup.credits && !next.packCredits?.[pack]) (next.packCredits ||= {})[pack] = setup.credits;
  }
  next.createdBodies = [...new Set([...(next.createdBodies || []), ...(setup.createdBodies || [])])];
  if (setup.removedBodies?.length) next.removedBodies = [...new Set([...(next.removedBodies || []), ...setup.removedBodies])];
  if (setup.hiddenGradients?.length) next.hiddenGradients = [...new Set([...(next.hiddenGradients || []), ...setup.hiddenGradients])];
  if (setup.templates && Object.keys(setup.templates).length) next.templates = { ...(next.templates || {}), ...setup.templates };
  if (setup.randomRules) next.randomRules = setup.randomRules;
  const names = new Set((setup.sets || []).map((s) => s.name));
  next.sets = [...(next.sets || []).filter((s) => !names.has(s.name)), ...(setup.sets || [])];
  // Copies: changing a sheet later doesn't change the setup it came from.
  for (const [k, v] of Object.entries(setup.options || {})) if (OPTIONS.includes(k)) next[k] = structuredClone(v);
  // Own image types are added to the ones there are (the same one: replaced).
  const types = setup.options?.imageTypes;
  if (Array.isArray(types)) next.imageTypes = [...(settings.imageTypes || []).filter((t) => !types.some((n) => n?.id === t.id)), ...next.imageTypes];
  const characters = (setup.characters || []).filter((c) => c && typeof c.text === 'string').map((c) => ({ name: String(c.name || 'Character'), text: c.text }));
  return { settings: next, customGradients: setup.customGradients || [], characters, counts: { files, parts, sets: names.size } };
}
