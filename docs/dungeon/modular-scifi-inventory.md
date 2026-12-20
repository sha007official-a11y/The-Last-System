# Modular SciFi MegaKit [Standard] — Asset Inventory

- **Source Archive**: `c:\Users\sha00\Downloads\Modular SciFi MegaKit[Standard].zip` (unmodified)
- **Archive Size / Contents**: 1,165 files across `glTF/`, `FBX/`, `FBX (Unity)/`, `OBJ/`, `Textures/`, plus `License_Standard.txt` and `Preview_1.png`–`Preview_3.png`.
- **Total Unique Models**: **190** (`glTF/<Category>/*.gltf` + matching `.bin`), mirrored across `FBX/`, `FBX (Unity)/`, and `OBJ/` + `.mtl` (OBJ additionally splits `Prop_Fan_Small_Propeller.obj`, already combined inside `Prop_Fan_Small.gltf`).
- **Recommended Format for Three.js**: `glTF/` (`.gltf` + `.bin`).

---

## 1. License Summary (`License_Standard.txt`)

- **License**: **CC0 1.0 Universal (CC0 1.0) Public Domain Dedication** (`https://creativecommons.org/publicdomain/zero/1.0/`).
- **Edition Scope**: Free `[Standard]` edition containing 190 modular pieces (partial subset of the paid PRO/SOURCE packs).
- **Usage Rights & Restrictions**: Unrestricted commercial and non-commercial use in THE LAST SYSTEM; free to modify, re-tint textures, and bundle without attribution.

---

## 2. Category Breakdown & Grid Metrics

All architectural tiles are authored on a clean **4.0 m modular grid** (`4 × 4 m` floors, `4 m` wide straight walls at `3 m` standard height + `2 m` upper trim bands + `5 m` and `10 m` columns):

| Subfolder (`glTF/`) | Count | Triangle Range | Primary Role |
| --- | ---: | ---: | --- |
| `Walls/` | 84 | `2` – `5,176` | 3 m straight/corner walls (`WallAstra`, `WallBand`, `WallWindow`), `1 m`/`2 m` `ShortWall_*`, `2 m` `Top*` upper trims, `Bottom*` trims |
| `Platforms/` | 38 | `8` – `1,224` | `4×4 m` floor plates (`Platform_*`), curved plates, `6×6 m` round dais, ramps, stairs, catwalk rails, glass floor windows, **and 7 Door/DoorFrame pieces** |
| `Columns/` | 8 | `108` – `6,480` | `3 m`, `5 m`, and `10 m` pillars & ceiling truss supports (`Column_*`) |
| `Props/` | 28 | `144` – `5,264` | Consoles, server/access terminals, crates, vents, ceiling/floor lights, cables, pipes, railings, animated chest & fan |
| `Decals/` | 29 | `2` – `32` | Alphanumeric markers, floor trim lines, directional signs (`Decal_*`) |
| `Aliens/` | 3 | `2,084` – `11,036` | Three rigged & idle-animated alien specimens (`Alien_Cyclop`, `Alien_Oculichrysalis`, `Alien_Scolitex`) |

**Total Pack Triangles (if all 190 models loaded once)**: `113,175` tris (individual modular tiles range `2`–`1,224` tris except dense cable/pipe meshes).

---

## 3. Detailed Modular Inventory (`glTF/`)

### A. Modular Walls (`Walls/` — 84 models)

| Family | Included Variants | Height × Width (m) | Tri Range | Notes |
| --- | --- | --- | ---: | --- |
| `WallAstra_*` | `Straight`, `Straight_Divided`, `Straight_Broken`, `Straight_Flat`, `Straight_Window`, `Straight_Flat_Window`, `Corner_Round_Inner/Outer`, `Corner_Square_Inner/Outer` (10) | `3.0 × 4.0` | `124` – `5,176` | Heavy armored bulkhead walls; `WallAstra_Straight_Broken` (`5,176` tris) exposes torn inner cables — ideal for ruined/breached chambers |
| `WallBand_*` | `Straight`, `Straight_Broken`, `Corner_Round_Inner/Outer`, `Corner_Square_Inner/Outer` (6) | `3.0 × 4.0` | `10` – `118` | Ultra-low-poly industrial panel walls |
| `WallWindow_*` | `Straight`, `Corner_Round_Inner/Outer`, `Corner_Square_Inner/Outer`, `Cap_A`, `Cap_B` (7) | `3.19 × 4.0` | `122` – `1,222` | Armored observation window bays (`M_Glass`) overlooking abyss/void outside corridors |
| `TopCables_*` | `Straight`, `Straight_Hanging`, `Corner_Round_Inner/Outer`, `Corner_Square_Inner/Outer` (6) | `2.0 × 4.0` (`4.94m` hanging) | `942` – `4,058` | Upper wall friezes with heavy conduit bundles; great ceiling/corridor detail |
| `TopAstra_*` | `Straight`, `Corner_Round_Inner`, `Curve_Round_Outer` (3) | `2.0 × 4.0` | `66` – `132` | Upper armored fascia |
| `TopWindow_*` | `Straight`, `Corner_Curve_Inner`, `Corner_Curve_Outer` (3) | `2.02 × 4.0` | `375` – `752` | Upper clerestory glass band (`5 m` total wall height stacked above 3 m lower walls) |
| `TopPlastic_*` / `TopSimple_*` | `Straight`, `Corner_Round_Inner/Outer`, `Corner_Outer` (7) | `2.0 × 4.0` | `6` – `564` | Clean upper wall extensions |
| `ShortWall_*` | `AccentStrip`, `Band2`, `DarkMetal2`, `DarkPlastic`, `Metal2`, `MetalPlates`, `Simple1`, `Simple2`, `Triangles`, `WhitePlate2` × (`Straight`, `Corner_Inner`, `Corner_Outer`) (30) | `1.0 × 4.0` or `2.0 × 4.0` | `2` – `64` | Half-walls, parapet curbs, & balcony dividers |
| `BottomMetal_*` / `BottomSimple_*` | `Straight`, `Corner_Round_Inner/Outer`, `Corner_Square_Inner`, `Corner_Square_Outer_1/2` (12) | `0.02 × 4.0` | `10` – `224` | Baseboard wall trim strips |

### B. Floors, Platforms, Ramps, Stairs & Doors (`Platforms/` — 38 models)

- **Flat & Curved Floor Tiles (`4.0 × 4.0 m`, 8–216 tris)**: `Platform_DarkPlates`, `Platform_DarkPlates_Curves`, `Platform_3Plates`, `Platform_CenterPlate`, `Platform_CenterPlate_Curve`, `Platform_Metal`, `Platform_Metal_Curve`, `Platform_Metal2`, `Platform_Metal2_Curve`, `Platform_Squares`, `Platform_Squares_Curve`, `Platform_Simple`, `Platform_Simple_Curve`, `Platform_Simple2`, `Platform_Simple2_Curve`, `Platform_X`.
- **Large Dais / Glass Walkways**: `Platform_Round1.gltf` (`5.991 × 0.170 × 5.991 m`, 720 tris — ideal altar/boss plinth), `Platform_Window_Wide.gltf` (`4 × 0.413 × 4 m`, 508 tris), `Platform_Window_Thin.gltf` (`2.885 × 0.413 × 4 m`, 460 tris).
- **Elevation Transitions (Ramps, Stairs & Catwalk Railings)**:
  - Stairs: `Platform_Stairs_2` (`2×1×2m`, 258 tris), `Platform_Stairs_4` (`2×2×4m`, 524 tris), `Platform_Stairs_4Wide` (`4×2×4m`, 526 tris), `Platform_Stairs_4WideTall` (`4×3×6.08m`, 764 tris).
  - Ramps: `Platform_Ramp_2` (`2×1×2m`), `Platform_Ramp_2Short` (`2×1×1.5m`), `Platform_Ramp_4` (`2×2×4m`), `Platform_Ramp_4Wide` (`4×2×4m`) (24–66 tris).
  - Inclined Railings: `Platform_Rails_2`, `Platform_Rails_4`, `Platform_Rails_4Wide`, `Platform_Rails_4WideTall` (all 1,224 tris).
- **Corridors & Doors (7 models, ALL static)**:
  - Frames (`~4.85 × 5.0–5.16 m` wide/tall, matching 5 m corridor height): `Door_Frame_A.gltf` (196 tris), `Door_Frame_Square.gltf` (280 tris), `Door_Frame_SquareTall.gltf` (272 tris), `Door_Frame_Square_Blocked.gltf` (48 tris, sealed bulkhead).
  - Door Leaves (`2.106 × 4.049 m`, designed as split/sliding panels inside the 4.85 m frame): `Door_DarkMetal.gltf` (24 tris), `Door_Metal.gltf` (16 tris), `Door_Simple.gltf` (38 tris).
  - *Animation Note*: Door meshes have **no embedded open/close clips**; sliding-door motion can be driven cleanly in JS via `position.x` / `position.y`.

### C. Pillars & Large Room Supports (`Columns/` — 8 models)

| Model (`glTF/`) | Tris | Dimensions `W × H × D` (m) | Architectural Role |
| --- | ---: | --- | --- |
| `Column_Large_Straight.gltf` | 924 | `1.396 × 10.003 × 1.962` | Monumental **10 m** hall/arena pillar — ideal for Guardian Arena & Boss Chamber |
| `Column_Hollow.gltf` | 2,848 | `1.209 × 5.000 × 1.209` | Detailed 5 m square framed pillar |
| `Column_Pipes.gltf` | 6,480 | `0.875 × 5.000 × 0.875` | Conduit-wrapped industrial column (use sparingly due to higher polycount) |
| `Column_Round.gltf` | 572 | `1.000 × 5.000 × 1.000` | Smooth 5 m cylindrical column |
| `Column_Simple.gltf` | 108 | `0.507 × 5.000 × 0.975` | Ultra-lightweight 5 m structural rib |
| `Column_Astra.gltf` | 143 | `0.328 × 3.028 × 1.209` | 3 m wall buttress/pilaster matching `WallAstra_*` |
| `Column_MetalSupport.gltf` | 748 | `0.957 × 0.044 × 4.000` | 4 m overhead truss / beam segment |
| `Column_MetalSupport_Curve.gltf` | 1,432 | `4.471 × 0.044 × 4.471` | Curved 4 m overhead ceiling beam |

- **Large Room Structures**: There are **no pre-merged monolithic room GLTFs** in the pack. Large chambers (`20×20 m` to `40×40 m`) are composed cleanly on the 4 m grid by instancing `Platform_*` floor tiles, Perimeter `Wall*` + `Top*` tiers (`5 m` or `10 m` high), `Door_Frame_*` portals, and `Column_Large_Straight` / `Column_Hollow` colonnades.

### D. Machinery, Props & Animated Assets (`Props/`, `Decals/`, `Aliens/`)

- **Animated Models (5 total across the entire MegaKit)**:
  1. `Props/Prop_Chest.gltf` (324 tris, `Chest_Armature` 3 joints) — `Chest_Open` (0.633s), `Chest_Close` (0.50s), `Chest_Idle_Closed` (0.333s), `Chest_Idle_Open` (0.333s).
  2. `Props/Prop_Fan_Small.gltf` (434 tris, `Fan_Armature` 2 joints) — `Fan_Idle` (3.333s).
  3. `Aliens/Alien_Cyclop.gltf` (2,084 tris, `Alien_Armature` 8 joints) — `Alien_Idle` (3.367s).
  4. `Aliens/Alien_Oculichrysalis.gltf` (6,440 tris, `Alien_Armature` 9 joints) — `Alien_Idle` (3.333s).
  5. `Aliens/Alien_Scolitex.gltf` (11,036 tris, `Alien_Armature` 33 joints) — `Alien_Idle` (3.333s).
- **Machinery & Environment Props**: `Prop_AccessPoint` (738 tris, glowing screen), `Prop_Computer` (519 tris), `Prop_PipeHolder` (4,390 tris), `Prop_Cable_1` (2,632 tris), `Prop_Cable_3` (5,264 tris), `Prop_Light_Corner/Floor/Small/Wide` (144–1,372 tris), `Prop_Crate3` (204 tris), `Prop_Crate4` (972 tris), `Prop_Barrel_Large` (502 tris), `Prop_Vent_Big/Small/Wide`, `Prop_Rail_*` (straight, curved, inclined), `Prop_ItemHolder`, `Prop_Clamp`.
- **Decals (29 models, 2–32 tris)**: Corridor floor guide lines (`Decal_Line_*`), section letters (`Decal_A/K/V/X/Z`), numbers (`Decal_0..9`), and signage (`Decal_Logo*`, `Decal_Sign`).

---

## 4. Textures, Materials & Critical Three.js Loading Note

- **Total Textures**: **24 PNGs** (`3` Previews `1921×1081`, `1` Decal sheet `2000×2000`, `20` Trim/Wall PBR maps at **`2048×2048`**).
- **Shared Trim-Sheet Architecture**: Virtually all 158 architectural pieces share just **4 trim/wall texture sets**:
  - `T_Trim_01` (`BaseColor`, `BaseColor_Red`, `Normal`, `ORM`, `Emissive`, `DetailMask`)
  - `T_Trim_02` (`BaseColor`, `BaseColor_Blue`, `BaseColor_Red`, `Normal`, `ORM`, `DetailMask`)
  - `T_Trim_03` (`BaseColor`, `Cables`, `Normal`, `ORM`)
  - `T_PaddedWall` (`BaseColor`, `Normal`, `ORM`, `T_PaddingWall_Emissive`)
- **Critical Three.js Integration Finding**:
  - Inspecting the `.gltf` `images[]` URIs shows bare filenames (e.g., `"T_Trim_01_BaseColor_Red.png"` instead of `"../../Textures/T_Trim_01_BaseColor_Red.png"`), while the actual `.png` files reside in `Modular SciFi MegaKit[Standard]/Textures/`.
  - **Fix required at load time**: Set `gltfLoader.setResourcePath('/assets/dungeon/scifi-megakit/Textures/')` (or a `LoadingManager.setURLModifier` mapping bare `.png` requests to `Textures/`). Also downscaling `2048×2048` trim maps to `1024×1024` or keeping only active trim sets keeps total VRAM well under 60–90 MB on Intel integrated graphics.
