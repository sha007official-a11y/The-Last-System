# Sci-Fi Essentials Kit [Standard] — Asset Inventory

- **Source Archive**: `c:\Users\sha00\Downloads\Sci-Fi Essentials Kit[Standard].zip` (unmodified)
- **Archive Size / Contents**: 292 files across `glTF/`, `FBX/`, `FBX (Unity)/`, `OBJ/`, `Textures/`, plus `License_Standard.txt` and `Preview_1.jpg`.
- **Total Unique Models**: **37** (`glTF/*.gltf` + matching `.bin`), mirrored identically in `FBX/`, `FBX (Unity)/`, and `OBJ/` + `.mtl`.
- **Recommended Format for Three.js**: `glTF/` (`.gltf` + `.bin` + co-located `.png` PBR maps).

---

## 1. License Summary (`License_Standard.txt`)

- **License**: **CC0 1.0 Universal (CC0 1.0) Public Domain Dedication** (`https://creativecommons.org/publicdomain/zero/1.0/`).
- **Edition Scope**: Free `[Standard]` edition containing a subset (37 models) of the full PRO/SOURCE pack shown in `Preview_1.jpg`.
- **Usage Rights & Restrictions**: Unrestricted personal, educational, and commercial browser game use; modification and redistribution inside THE LAST SYSTEM permitted with **no attribution required**.

---

## 2. Structural & Environment Kit Gap Finding

Inspecting all 37 models confirms that `Sci-Fi Essentials Kit[Standard]` contains **zero architectural room/level-building modules**:
- **Modular Walls / Floors**: 0
- **Corridors / Doors**: 0
- **Pillars / Platforms**: 0
- **Large Room Structures**: 0

All architectural building blocks for the Dungeon must come from `Modular SciFi MegaKit[Standard]` and procedural dark-stone geometry in `DungeonScene.js`. This kit contributes **3 animated robotic enemies**, **28 sci-fi/facility props** (crates, barrels, chests, desks, shelves, lockers, canisters), and **6 sci-fi weapons/ammo**.

---

## 3. Complete Model Inventory (`glTF/`)

### A. Animated Robotic Enemies (3 models)

| Model (`glTF/`) | Tris | Verts | Dimensions `W × H × D` (m) | Material | Skeleton | Animations (`name: duration`) |
| --- | ---: | ---: | --- | --- | --- | --- |
| `Enemy_EyeDrone.gltf` | 3,530 | 3,279 | `0.996 × 0.995 × 0.892` | `MI_Enemies` | `Rig` (8 joints) | `Attack` (0.60s), `BackFlip` (1.333s), `Charging` (0.50s), `Hit` (0.267s), `Idle` (3.333s), `Look` (3.333s) |
| `Enemy_QuadShell.gltf` | 7,494 | 8,182 | `2.015 × 1.494 × 1.971` | `MI_Enemies` | `Rig` (28 joints) | `Attack` (0.333s), `Charge` (0.333s), `Hit` (0.233s), `Idle` (2.667s), `Look` (2.667s), `Run` (0.667s), `TurnOff` (0.467s), `Walk` (1.00s) |
| `Enemy_Trilobite.gltf` | 8,338 | 9,698 | `2.541 × 2.493 × 2.717` | `MI_Enemies_Large` | `Rig` (20 joints) | `Attack` (0.267s), `AttackAuto` (0.333s), `Hanging` (3.333s), `Hit` (0.267s), `Idle` (3.333s), `Look` (3.333s), `Run` (0.833s), `TurnOff` (1.00s), `Walk` (1.667s) |

### B. Interactive & Storage Machinery / Props (28 models)

| Model (`glTF/`) | Tris | Verts | Dimensions `W × H × D` (m) | Materials | Animations | Notes |
| --- | ---: | ---: | --- | --- | --- | --- |
| `Prop_Chest.gltf` | 3,422 | 3,846 | `1.843 × 0.941 × 0.979` | `MI_Props_Batch2` | `Open` (0.633s), `Close` (0.50s), `Idle_Closed` (0.333s), `Idle_Open` (0.333s) | Skinned (`Rig`, 3 joints); great loot/relay cache |
| `Prop_Crate.gltf` | 3,984 | 5,874 | `1.569 × 1.500 × 1.500` | `MI_Props_Crates` | None | Uses heavy 4096×4096 textures |
| `Prop_Crate_Large.gltf` | 4,016 | 6,076 | `3.466 × 1.500 × 1.500` | `MI_Props_Crates` | None | Heavy 4096×4096 textures |
| `Prop_Crate_Tarp.gltf` | 2,964 | 3,436 | `1.717 × 1.568 × 1.715` | `MI_Props_Crates` | None | Heavy 4096×4096 textures |
| `Prop_Crate_Tarp_Large.gltf` | 4,472 | 5,088 | `3.220 × 1.568 × 1.717` | `MI_Props_Crates` | None | Heavy 4096×4096 textures |
| `Prop_Barrel1.gltf` | 2,352 | 2,605 | `0.722 × 1.111 × 0.649` | `MI_Props_Batch1` | None | Cylindrical storage drum |
| `Prop_Barrel2_Closed.gltf` | 4,180 | 4,128 | `0.542 × 0.766 × 0.542` | `MI_Props_Batch1` | None | Compact canister |
| `Prop_Barrel2_Open.gltf` | 4,180 | 4,128 | `0.542 × 1.096 × 0.542` | `MI_Props_Batch1` | None | Open lid canister |
| `Prop_Ammo.gltf` | 7,366 | 6,198 | `0.571 × 0.282 × 0.723` | `MI_Props_Batch2` | None | Open supply case (high poly for size) |
| `Prop_Ammo_Closed.gltf` | 2,316 | 2,723 | `0.571 × 0.412 × 0.723` | `MI_Props_Batch2` | None | Closed supply case |
| `Prop_Ammo_Small.gltf` | 3,500 | 3,279 | `0.402 × 0.283 × 0.434` | `MI_Props_Batch2` | None | Small case |
| `Prop_Desk_L.gltf` | 686 | 747 | `2.222 × 0.940 × 2.222` | `MI_Trim_03_Dark`, `MI_Trim_03`, `MI_Trim_01` | None | Control/research console |
| `Prop_Desk_Medium.gltf` | 504 | 552 | `2.843 × 0.940 × 1.029` | `MI_Trim_03_Dark`, `MI_Trim_03`, `MI_Trim_01` | None | Control desk |
| `Prop_Desk_Small.gltf` | 496 | 536 | `2.063 × 0.940 × 1.029` | `MI_Trim_03_Dark`, `MI_Trim_03`, `MI_Trim_01` | None | Terminal desk |
| `Prop_Chair.gltf` | 1,134 | 910 | `0.881 × 1.642 × 1.122` | `MI_Trim_03_Dark`, `MI_Trim_03` | None | Command seat |
| `Prop_Locker.gltf` | 424 | 474 | `0.983 × 2.669 × 0.499` | `MI_Trim_02` | None | Vertical cabinet |
| `Prop_Shelves_ThinShort.gltf` | 2,232 | 1,958 | `1.372 × 1.210 × 0.541` | `MI_Trim_01` | None | Storage rack |
| `Prop_Shelves_ThinTall.gltf` | 4,360 | 3,724 | `1.372 × 2.670 × 0.541` | `MI_Trim_01` | None | Tall rack |
| `Prop_Shelves_WideShort.gltf` | 2,232 | 1,958 | `1.977 × 1.210 × 0.541` | `MI_Trim_01` | None | Wide rack |
| `Prop_Shelves_WideTall.gltf` | 4,360 | 3,724 | `1.977 × 2.670 × 0.541` | `MI_Trim_01` | None | Large rack |
| `Prop_SatelliteDish.gltf` | 3,302 | 3,134 | `1.840 × 5.795 × 2.779` | `MI_Trim_01`, `MI_Trim_02`, `MI_Trim_03_Dark` | None | Relic relay antenna |
| `Prop_Mine.gltf` | 2,001 | 3,104 | `0.806 × 0.816 × 0.698` | `MI_Props_Batch2` | None | Trap / hazard orb |
| `Prop_HealthPack.gltf` | 2,380 | 2,590 | `0.431 × 0.601 × 0.175` | `MI_Props_Batch2` | None | Medical pickup |
| `Prop_HealthPack_Tube.gltf` | 340 | 368 | `0.150 × 0.315 × 0.150` | `MI_Props_Batch2` | None | Energy/healing vial |
| `Prop_KeyCard.gltf` | 722 | 878 | `0.181 × 0.476 × 0.048` | `MI_Props_Batch1` | None | Access token |
| `Prop_Grenade.gltf` | 1,712 | 1,745 | `0.127 × 0.241 × 0.087` | `MI_Props_Batch2` | None | Small explosive prop |
| `Prop_Syringe.gltf` | 1,118 | 1,370 | `0.114 × 0.652 × 0.114` | `MI_Props_Batch1` | None | Injector prop |
| `Prop_Mug.gltf` | 552 | 418 | `0.183 × 0.172 × 0.132` | `MI_Trim_03` | None | Desk clutter |

### C. Weapons & Ammunition (6 models — Optional / Not Needed for Sword Hero)

| Model (`glTF/`) | Tris | Verts | Dimensions `W × H × D` (m) | Material |
| --- | ---: | ---: | --- | --- |
| `Gun_Pistol.gltf` | 3,322 | 3,225 | `0.442 × 0.252 × 0.068` | `MI_Guns_Batch1` |
| `Gun_Revolver.gltf` | 4,510 | 4,794 | `0.531 × 0.262 × 0.081` | `MI_Guns_Batch2` |
| `Gun_Rifle.gltf` | 6,194 | 5,554 | `1.060 × 0.374 × 0.087` | `MI_Guns_Batch1` |
| `Gun_SMG_Ammo.gltf` | 482 | 493 | `0.064 × 0.277 × 0.039` | `MI_Guns_Batch1` |
| `Gun_Sniper.gltf` | 8,728 | 8,249 | `1.718 × 0.330 × 0.059` | `MI_Guns_Batch2` |
| `Gun_Sniper_Ammo.gltf` | 526 | 520 | `0.138 × 0.155 × 0.028` | `MI_Guns_Batch2` |

---

## 4. Textures, Materials & Intel iGPU Notes

- **Total PNG Textures**: 68 (`32` inside `glTF/` + `36` inside `Textures/`).
- **Material Workflow**: Metallic/Roughness PBR with packed **ORM** maps (Occlusion = R, Roughness = G, Metallic = B), Normal maps, BaseColor, and optional Emissive maps (`Textures/T_Enemies_Emissive.png`, `Textures/T_Enemies_Large_Emissive.png`, `Textures/T_Props_Batch2_Emissive.png`).
- **Resolution Breakdown**:
  - `1024 × 1024`: `T_Props_Batch1_*` (0.3–0.8 MB), `T_Props_Batch2_Normal`, `T_Enemies_Emissive`, `T_Enemies_Large_Emissive`.
  - `2048 × 2048`: `T_Enemies_*`, `T_Enemies_Large_*`, `T_Guns_Batch1/2_*`, `T_Trim_01/02/03_*` (1–4 MB PNGs). Note `glTF/T_Enemies_BaseColor_png.png` uses `_png` suffix while `Textures/` uses `T_Enemies_BaseColor.png`.
  - `4096 × 4096`: **`T_Props_Crates_BaseColor.png` (5.6 MB), `T_Props_Crates_Normal.png` (12.0 MB), `T_Props_Crates_ORM.png` (11.1 MB)**.
- **Performance Warning (Intel Integrated Graphics)**:
  - Each `4096 × 4096` RGBA PNG expands to **~64 MB uncompressed GPU VRAM** (192 MB total for BaseColor+Normal+ORM on a single crate set!). Avoid loading `Prop_Crate*` with 4K maps unless downscaled to `1024×1024` or replaced by `Modular SciFi MegaKit`'s `Prop_Crate3.gltf` / `Prop_Crate4.gltf` (`204 × 972` tris, shared trim sheet).
  - Overall polygon complexity of the useful models (`340`–`8,338` tris) is very lightweight and safe for browser WebGL.
