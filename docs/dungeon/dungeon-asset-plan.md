# THE LAST SYSTEM — Dungeon Asset Integration Plan

This plan maps verified assets from the three inspected packs (plus the existing `MagicGate` sculpt) to all six Dungeon zones, while keeping the game visually unified with *THE LAST SYSTEM*'s dark-fantasy anime & arcane System aesthetic and fast on Intel integrated graphics (~16 GB RAM).

---

## 1. Visual Cohesion & Performance Strategy

### A. Visual Theme Blending ("Ancient Abyss + System Sanctum")
- Keep the subterranean blue/violet fog, stone ruins, broken pillars, and purple crystal clusters introduced in `DungeonScene.js`.
- Use dark architectural variants from `Modular SciFi MegaKit[Standard]` (`T_Trim_01`, `T_Trim_02_BaseColor_Blue`, `T_Trim_03`, `MI_Trim_03_Dark`, `M_Black`) lit by deep indigo/violet `HemisphereLight`/`PointLight`s rather than bright white panels (`ShortWall_WhitePlate2*`, `TopPlastic*`).
- Tint or swap `M_Light` / `M_LightFade_Red` emissives toward violet/arcane blue (`0x9333ea` / `0x60a5fa`) at load time to match the Magic Gate and System HUD.

### B. Technical & Intel Integrated Graphics Rules
1. **Prefer `glTF/` and `.glb` only**: Do not extract or load duplicate `FBX/`, `FBX (Unity)/`, or `OBJ/` folders in active runtime assets.
2. **MegaKit Texture Path Fix**: Configure `GLTFLoader.setResourcePath()` (or `LoadingManager.setURLModifier`) to resolve bare trim texture filenames (`T_Trim_01_*.png`, etc.) into the shared `Textures/` folder so the 21 trim maps load once and are shared across all modular meshes.
3. **Skip / Replace Heavy 4K Essentials Crates**: Do **not** use `Sci-Fi Essentials` `Prop_Crate*` (`T_Props_Crates_*` are `4096×4096` = ~192 MB VRAM uncompressed). Use `Modular SciFi MegaKit`'s `Prop_Crate3.gltf` (204 tris) and `Prop_Crate4.gltf` (972 tris) instead, which share the existing `T_Trim_02` sheet at zero extra texture cost.
4. **Instance Repeated Tiles (`THREE.InstancedMesh`)**: Merge/instance `4×4 m` `Platform_*` floors, `Wall*` panels, and `Column_*` pillars per zone; expect total rendered Dungeon triangles to stay cleanly around **35k–65k tris** excluding the entrance `MagicGate`.
5. **Bestiary Animation Pipeline**: Do not spawn `Imp.glb` or `Puglin.glb` as active enemies until attack/walk/hit clips are retargeted onto their 55-bone UE-Mannequin skeletons (`Imp`/`Puglin` currently have `0` clips).

---

## 2. Recommended Asset Allocation by Dungeon Zone

### 1. Dungeon Entrance (Vestibule & Seal Threshold)
- **Hero Portal Landmark**: Existing `MagicGate` (`Day 05 - Magic Gate optim2.fbx` + `rock gate baked.png`, `scale = 0.0076`).
- **Flooring & Curbs**:
  - `Modular SciFi MegaKit`: `Platforms/Platform_DarkPlates.gltf` (16 tris), `Platforms/Platform_CenterPlate.gltf` (10 tris), `Platforms/Platform_Stairs_2.gltf` (258 tris)
- **Threshold Framing & Walls**:
  - `Modular SciFi MegaKit`: `Platforms/Door_Frame_SquareTall.gltf` (272 tris) + `Platforms/Door_DarkMetal.gltf` (24 tris) at the exit into the Main Corridors
  - `Walls/WallAstra_Straight_Divided.gltf` (328 tris), `Walls/WallAstra_Corner_Square_Inner.gltf` (730 tris)
- **Lighting & Atmosphere Props**:
  - `Props/Prop_Light_Floor.gltf` (144 tris), `Props/Prop_AccessPoint.gltf` (738 tris — System terminal briefing node), `Decals/Decal_Line_Straight.gltf` (2 tris), existing purple crystal clusters.

### 2. Main Corridors (Connecting Passages & Abyss Walkways)
- **Width / Height Standard**: `4 m` or `8 m` wide corridors built on the `4×4 m` grid (`5 m` height: `3 m` Wall + `2 m` Top band).
- **Floors & Windows**:
  - `Platforms/Platform_DarkPlates.gltf` (16 tris), `Platforms/Platform_Squares.gltf` (24 tris)
  - `Platforms/Platform_Window_Wide.gltf` (508 tris — glass floor grating over the chasm)
- **Corridor Walls & Overhead Ceilings**:
  - `Walls/WallAstra_Straight.gltf` (355 tris), `Walls/WallBand_Straight.gltf` (10 tris)
  - `Walls/WallWindow_Straight.gltf` (397 tris — side views of subterranean ruins & distant crystals)
  - `Walls/TopCables_Straight.gltf` (942 tris) & `Walls/TopCables_Straight_Hanging.gltf` (4,058 tris — use sparingly as focal breaks)
- **Corridor Separators & Doors**:
  - `Platforms/Door_Frame_A.gltf` (196 tris), `Platforms/Door_Frame_Square.gltf` (280 tris), `Platforms/Door_Simple.gltf` (38 tris — script-driven sliding door), `Platforms/Door_Frame_Square_Blocked.gltf` (48 tris — sealed shortcut/side door)
- **Supports & Clutter**:
  - `Columns/Column_Astra.gltf` (143 tris), `Columns/Column_MetalSupport.gltf` (748 tris), `Props/Prop_Light_Small.gltf` (160 tris), `Props/Prop_Light_Wide.gltf` (160 tris), `Props/Prop_Vent_Small.gltf` (210 tris).

### 3. Exploration Chambers (Side Vaults, Lore/Puzzle Relics & Loot Rooms)
- **Structure (`12×12 m` to `20×16 m` rooms, `5 m` ceiling)**:
  - Floors: `Platforms/Platform_3Plates.gltf` (16 tris), `Platforms/Platform_DarkPlates_Curves.gltf` (168 tris)
  - Ruined & Breached Walls: `Walls/WallAstra_Straight_Broken.gltf` (5,176 tris — 1–2 per breach point), `Walls/WallBand_Straight_Broken.gltf` (118 tris), paired with procedural fallen stone cylinders & glowing crystal clusters
  - Upper Clerestory: `Walls/TopWindow_Straight.gltf` (375 tris), `Walls/TopWindow_Corner_Curve_Inner.gltf` (748 tris)
  - Columns: `Columns/Column_Hollow.gltf` (2,848 tris), `Columns/Column_Simple.gltf` (108 tris)
- **Interactive & Narrative Props**:
  - *From `Modular SciFi MegaKit`*: `Props/Prop_Chest.gltf` (324 tris, animated `Chest_Open`/`Close`), `Props/Prop_Computer.gltf` (519 tris), `Props/Prop_Crate3.gltf` (204 tris), `Props/Prop_Barrel_Large.gltf` (502 tris), `Props/Prop_Fan_Small.gltf` (434 tris, animated `Fan_Idle`), `Props/Prop_ItemHolder.gltf` (198 tris)
  - *From `Sci-Fi Essentials`*: `Prop_Desk_L.gltf` (686 tris), `Prop_Desk_Medium.gltf` (504 tris), `Prop_Locker.gltf` (424 tris), `Prop_HealthPack.gltf` / `Prop_HealthPack_Tube.gltf` (340 tris), `Prop_KeyCard.gltf` (722 tris — future gate/seal puzzle key), `Prop_Mine.gltf` (2,001 tris — floor hazard).
- **Ambient Chamber Specimens (Optional Atmospheric Detail)**:
  - `Modular SciFi MegaKit/glTF/Aliens/Alien_Oculichrysalis.gltf` (`Alien_Idle`) in cracked containment bays.

### 4. Monster Encounter Rooms (`20×20 m` to `24×24 m` Combat Arenas)
- **Arena Floor & Tactical Cover (`5–7 m` height)**:
  - Open Grid: `Platforms/Platform_Metal2.gltf` (24 tris) + `Platforms/Platform_DarkPlates.gltf` (16 tris)
  - Raised Flanking Catwalks: `Platforms/Platform_Stairs_4Wide.gltf` (526 tris) / `Platforms/Platform_Ramp_4Wide.gltf` (66 tris), `ShortWall_DarkMetal2_*` (4–32 tris) or `Props/Prop_Rail_4.gltf` (920 tris)
  - Sightline Cover Pillars: `Columns/Column_Round.gltf` (572 tris), `Columns/Column_Astra.gltf` (143 tris), `Props/Prop_Crate4.gltf` (972 tris)
  - Threshold Seal Gate: `Platforms/Door_Frame_Square.gltf` + `Door_Metal.gltf` (locks during wave combat)
- **Assigned Monsters**:
  - **Phase Ready (Animated)**: `Sci-Fi Essentials`: `Enemy_EyeDrone.gltf` (hovering scout, 3.5k tris) + `Enemy_QuadShell.gltf` (pack rusher, 7.5k tris).
  - **After Animation Retargeting**: `Bestiary`: `Imp.glb` (`T_Imp_BaseColor_1/2/3`) and `Puglin.glb` (`T_Puglin_BaseColor_1/2/3`) as core dark-fantasy dungeon fiends.

### 5. Guardian Arena (`28×28 m` Colonnaded Mid-Boss Rotunda, `10 m` Ceiling)
- **Arena Architecture**:
  - Central Sanctuary Dais: `Platforms/Platform_Round1.gltf` (`6×6 m`, 720 tris) approached by `Platforms/Platform_Stairs_4WideTall.gltf` (764 tris) or `Platform_Ramp_4Wide.gltf` (66 tris)
  - Circular/Octagonal Perimeter: `Platforms/Platform_CenterPlate_Curve.gltf` (216 tris), `Walls/WallAstra_Corner_Round_Inner.gltf` (1,014 tris), `Walls/TopAstra_Corner_Round_Inner.gltf` (132 tris), and `Walls/WallWindow_Corner_Round_Inner.gltf` (1,222 tris)
  - Monumental `10 m` Arena Colonade: `Columns/Column_Large_Straight.gltf` (`1.4 × 10.0 × 1.96 m`, 924 tris) + `Columns/Column_MetalSupport_Curve.gltf` (1,432 tris)
  - Guardian Portal Gate: `Platforms/Door_Frame_SquareTall.gltf` (272 tris) + `Door_DarkMetal.gltf` (24 tris)
  - Arena Relics / Lighting: `Sci-Fi Essentials`: `Prop_SatelliteDish.gltf` (3,302 tris, re-lit as abyssal resonance beacon), `MegaKit`: `Props/Prop_Light_Corner.gltf` (1,372 tris), surrounding massive purple crystal spires.
- **Assigned Guardian Enemy**:
  - **Primary Pre-Animated Guardian**: `Sci-Fi Essentials`: **`Enemy_Trilobite.gltf`** (`2.54 × 2.49 × 2.72 m`, 8,338 tris, `Attack` + `AttackAuto` + `Run` + `Walk` + `Hit` + `TurnOff`).
  - **Secondary / Alternative (Once Animated)**: Enlarged `Alien_Scolitex.gltf` (`3.43 m`, 11,036 tris — requires attack/locomotion clips) or an elite high-scale `Imp.glb` variant (`T_Imp_BaseColor_3.png`).

### 6. Final Boss Chamber (`36×36 m+` Abyssal Eclipse Sanctum, `10 m+` Vertical Scale)
*(Architectural staging only — **`nyxarion_nemesis__the_violet_eclipse.glb`** remains unintegrated until the dedicated Boss Phase.)*
- **Chamber Architecture**:
  - Wide Combat Floor: Mix of dark procedural stone flagstones (`DungeonScene.js` approach) bordered by `Platforms/Platform_DarkPlates.gltf` (16 tris) & `Platforms/Platform_Window_Wide.gltf` (508 tris — showing violet abyss below)
  - Grand Boss Dais & Approach: `Platforms/Platform_Round1.gltf` (scaled `1.5×`–`2×` for boss throne platform) + `Platforms/Platform_Stairs_4WideTall.gltf` (764 tris)
  - Monumental `10 m` Pillars & Ruined Cathedral Rim: `Columns/Column_Large_Straight.gltf` (924 tris) arrayed radially, `Walls/TopCables_Corner_Round_Inner.gltf` (3,804 tris) overhead, `Walls/WallAstra_Straight_Broken.gltf` framing abyssal breaches with huge glowing violet crystals
  - Boss Sanctum Gate: `Platforms/Door_Frame_SquareTall.gltf` (272 tris) + `Door_DarkMetal.gltf` (24 tris) + `Decals/Decal_Line_90_Round_Large.gltf` (24 tris) floor glyph markings.
- **Final Boss**: **`nyxarion_nemesis__the_violet_eclipse.glb`** (kept separate for later integration).

---

## 3. Immediate Next Phase Readiness Checklist
- [x] Licenses verified: `CC0 1.0` (Essentials & MegaKit) + `QAL v1.0` (Bestiary) allow full browser game distribution with no royalties or required credits.
- [x] Exact file paths, polycounts, dimensions, textures, skeletons, and animations verified.
- [ ] Decide before building Phase 2 Dungeon: extract selective `.gltf`/`.bin`/shared `Textures/` only (never full `FBX`/`OBJ`/4K crate maps) into `public/assets/dungeon/`.
- [ ] Prepare Mixamo/UE animation retargeting pass for `Imp.glb` & `Puglin.glb` when monster combat integration begins.
