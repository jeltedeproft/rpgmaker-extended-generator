# Scope: "modify any and all 2D RPG Maker visual assets, 2000 to Unite"

Tester request (Cookiekittyuke, 2026-11-30). This is a scoping note only: there is no code for it yet.

**What the tester means** (their words, paraphrased): every image asset and tileset from the MZ help's asset list
(https://rpgmakerofficial.com/product/MZ_help-en/01_11_01.html#p01). It should work like the character
generator does: **build** assets from modular pieces, and **modify** finished ones, for example by extracting
pieces, squash and stretch, and 8-direction variations (for tilesets: isometric).

## MZ: the official asset list (from the MZ help, 01_11_01 and 01_11_02)

All images are PNG. Custom files go in the matching folder, and subfolders are allowed.

| Folder | What | Size / grid |
|---|---|---|
| `img/characters` | Map characters | 48×48 frames (size adjustable). 3 patterns × 4 directions per character, 2 rows × 4 columns = 8 characters per file. A frame is 1/12 of the width and 1/8 of the height. Drawn 6 px above the tile. `$` = one character per file; `!` = no 6 px shift and no bush half-transparency (doors, chests). The two can be combined |
| `img/faces` | Faces in the menu and messages | 144×144 each, 2 rows × 4 columns = 8 faces |
| `img/sv_actors` | Side-view actors | One actor per file, 9×6 = 54 cells, standard 576×384. 3 cells = one motion; looping motions play 1-2-3-2, one-time ones (damage) 1-2-3 |
| `img/sv_enemies` | Side-view enemies | Any size (even widths recommended) |
| `img/enemies` | Front-view enemies | Any size (even widths recommended) |
| `img/battlebacks1` / `2` | Battle backgrounds: 1 = floor, 2 = walls, combined freely | 1000×740. Front view crops the top; side view crops the bottom |
| `img/parallaxes` | Behind maps | Any size, edges must loop. `!` = treated as a floor (no parallax) |
| `img/pictures` | Shown by event commands | Any size |
| `img/titles1` / `2` | Title: 1 = background, 2 = frame | 816×624 each |
| `img/system` | Balloon, ButtonSet, GameOver, IconSet, Shadow1 (airship), Shadow2 (side-view), States (side-view), Weapons1–3 (side-view attacks; 1 and 2 hold 12 types each), Window (frames) | per file; the help page gives no sizes here **(verify)** |
| `img/tilesets` | Map tiles | 48×48 tiles, sets A–E (below) |

**Tilesets** (all 48×48 tiles):
- **A1, animated water:** 768×576.
  - Blocks: ocean, deep sea, decoration on the ocean, water, and waterfall (2 wide, animated vertically).
  - Each block has 3 animation patterns side by side.
  - Ships sail only on A1.
- **A2, ground:** 768×576, autotiles in field and area types. With the counter flag, tiles act as table autotiles whose bottom is shifted down by 12 px.
- **A3, buildings:** 768×384, 8 × 4, group patterns only. Stacked tiles get an automatic shadow on the right.
- **A4, walls:** 768×720, 8 × 3 wall tops and wall faces, stacked. They get the same shadows as A3.
- **A5, normal tiles:** 384×768, 8 × 16. Rows 3, 5 and 7 can be dungeon floors.
- **B–E, upper layer:** 768×768 each, 16 × 16. B's top-left tile must stay empty.
- **How an autotile is built:** each one is 6 tile-sized pieces. The engine cuts the 4 corners of a representative tile and the edge/corner group, then joins them up depending on the neighbouring tiles. A transparent bottom-right block makes it a "forest type".

## The other engines (from memory: **verify** against the real RTPs)

| Asset | 2000 / 2003 | XP | VX / VX Ace | MV |
|---|---|---|---|---|
| Characters | CharSet 288×256: 8 characters of 3×4 frames at 24×32, rows up/right/down/left | 4×4 frames, any size, one character per file | like MZ, at 32×32 | like MZ |
| Faces | FaceSet 192×192, 4×4 faces at 48×48 | none (busts as Pictures) | 4×2 faces at 96×96 | like MZ |
| Battlers | 2003: BattleCharSet animated poses; Monster pictures | one still each | front view stills | like MZ |
| Tilesets | ChipSet 480×256, 16×16 tiles | 256 px wide, 32×32 tiles; Autotiles 96×128 | A1–A5, B–E at 32×32 | like MZ |
| Icons | none | one 24×24 file each | IconSet 24×24, 16 per row | IconSet 32×32 |
| Window | System 160×80 | Windowskin 192×128 | Window 128×128 | Window 192×192 |
| Animations | Battle cells 96×96, 5 per row | cells 192×192 | cells 192×192 | cells 192×192 (MZ: Effekseer particle files instead, not pictures) |

- **2000/2003:** images need 256 colours (indexed), and palette colour 0 is the transparent one. Exporting needs a palette reduction.
- **Unite:** assets live inside a Unity project, and its sheet rules weren't checked **(verify)**.

## Per asset kind: "build from pieces" and "modify"

| Kind | Build from pieces | Modify | Fit with PixMix today |
|---|---|---|---|
| Characters / SV actors | **Done**: the generator | Done: recolour, move, split, 8 directions, crop | — |
| Faces | **Done** (Portrait) | Done | Conversion to 48 / 96 px faces is still missing |
| Enemies (front / SV) | Layered pieces (body, weapon, armour) like parts | Recolour variants (a "red slime"), squash/stretch, mirror | Good: it is the part system with no grid |
| Icons (IconSet) | Base + overlay (sword + gem + glow) | Recolour sets, 24 ↔ 32 px | Good: a 16-column grid sheet |
| Balloons, States, Weapons1–3 | Frames from pieces | Recolour, retime | Good: plain grids |
| Window skin | Frame + background + cursor + arrows | Recolour, with a 9-slice preview | Medium: needs a window preview |
| Battlebacks, titles, parallaxes | Layer floor + walls (1 + 2) | Recolour, crop, make loop seams | Medium: big single pictures, no grid |
| Tilesets B–E, A5 | Tiles from pieces (a barrel + moss) | Recolour, extract tiles, squash/stretch | Medium: a 16×16 grid sheet |
| Autotiles A1–A4 | Built from one tile plus its edges | Recolour; converting between engines (XP 96×128 ↔ VX/MV layout) | Hard: needs an autotile joiner and preview |
| Isometric / 8-direction tiles | Turning square tiles into isometric ones | — | Hard: a new projection, unlike turning sprites |
| Animations | Cells from pieces | Recolour, retime | Hard: the timing lives in the database, and MZ's are Effekseer |

## Recommendation

1. **Next, inside PixMix:** add **"asset types"** as sheet presets, using the MZ table above. Open any picture as a part on such a sheet, and the existing recolour, split, move, squash/stretch and export already work on it.
   - Start with the plain grids: IconSet, Balloon, States, Weapons, faces at other sizes, front/SV enemies, and tilesets B–E and A5.
   - Also add converting between engines (frame sizes, 2000/2003 layouts and palette).
2. **Later, if the tester uses step 1:** a window-skin preview, battleback layering, and parallax loop seams.
3. **A separate project, if ever:** autotile building and conversion, isometric tiles, animations. Each is an editor of its own, and together they are a different product from a character generator. That would compete for time with getting PixMix to users.
4. **Ask the tester first:** which 2–3 asset kinds would they make or change first? Build those, not "everything".
