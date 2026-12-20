# Downtown City MegaKit [Standard] — Asset Inventory & Integration Plan

**Game:** *THE LAST SYSTEM*  
**Archive Source:** `Downtown City MegaKit[Standard].zip` (Quaternius)  
**Extracted Location:** `public/assets/city-megakit/`  
**Total Extracted Files:** `691` files across `Exports/`, `Textures/`, previews, and license documentation.

---

## 1. License & Usage Rights

- **License:** `CC0 1.0 Universal (CC0 1.0) Public Domain Dedication` (verified in [`public/assets/city-megakit/License_Standard.txt`](../public/assets/city-megakit/License_Standard.txt)).
- **Author:** `@Quaternius` (`https://quaternius.com`).
- **Usage Restrictions:** None under CC0 — permitted for personal, educational, and commercial projects without mandatory attribution.
- **Edition Notes:** This is the **Standard (Free)** pack containing `153` unique models (versus `310+` in the paid Source edition). It does **not** include pre-configured Unity/Unreal/Godot collision setups or custom interior parallax shaders; Three.js loads standard PBR glTF materials directly.

---

## 2. Archive Structure & Format Strategy

| Directory / File | Contents | Count | Active Workflow Usage |
| :--- | :--- | :---: | :--- |
| `Exports/glTF (Godot)/` | `.gltf` descriptors, paired `.bin` buffers, and `29` `.png` PBR textures | `335` (`153` `.gltf`, `153` `.bin`, `29` `.png`) | **Primary Three.js Runtime Source** (`GLTFLoader`) |
| `Exports/FBX (Unity)/` | Unity FBX exports | `153` `.fbx` | Preserved on disk; **excluded from runtime** |
| `Exports/FBX (Unreal Engine)/` | Unreal Engine FBX exports | `153` `.fbx` | Preserved on disk; **excluded from runtime** |
| `Textures/` | Source PNG textures (`32`) + `3` HDR interior cubemaps (`CM_*.HDR`) | `35` | Reference / backup |
| `Textures/Unreal-Normals/` | Unreal-convention normal maps (`9` `.png`, `1` `.jpg`) | `10` | Reference only (glTF uses OpenGL normals inside `Exports/glTF (Godot)/`) |
| Root files | `License_Standard.txt`, `Preview_1.jpg`, `Preview_2.jpg`, `Preview_3.jpg` | `4` | Documentation / reference |

### Dependency Verification
- Automated inspection of all `153` `.gltf` files confirmed **`0` missing `.bin` buffers and `0` missing image URIs**.
- Every `.gltf` references its paired `.bin` and co-located `T_*.png` textures via relative paths inside `Exports/glTF (Godot)/`.

---

## 3. Asset Inventory by Category (153 glTF Models)

### 3.1 Complete Buildings (`3` models)
Pre-assembled multi-story buildings with brick/metal facades, glass (`MI_Glass`, `alphaMode: BLEND`), trim, rooftop asphalt, and multi-variant fake interior planes (`MI_FakeInterior_1..4`).

| Asset | Dimensions (`W × H × D` m) | Bounds (`min` -> `max`) | Materials / Textures | Notes |
| :--- | :---: | :--- | :---: | :--- |
| `Building_Large_2.gltf` | `20.644 × 28.000 × 16.645` | `[-9.322, 0, -16.322]` -> `[11.322, 28, 0.322]` | `12` materials / `18` images | 7-story red brick & dark metal landmark; front facade at `z = 0` facing `+Z`. |
| `Building_Medium_2_001.gltf` | `15.056 × 25.009 × 13.056` | `[-7.528, -0.01, -12.488]` -> `[7.528, 24.998, 0.568]` | `12` materials / `15` images | 6-story red brick building with green storefront trim; front facade faces `+Z`. |
| `Building_Small_1.gltf` | `12.460 × 17.026 × 14.536` | `[-7.23, -0.012, -12.23]` -> `[5.23, 17.014, 2.306]` | `13` materials / `19` images | 4-story pale brick building with built-in concrete front steps extending to `z = +2.306` (`+Z`). |

### 3.2 Roads & Intersections (`14` models)
Road asphalt sits at `y = -0.15`, lane decals sit at `y = -0.148` to `-0.146`, and integrated curbs/sidewalks rise to `y = 0.0`.

| Asset | Dimensions (`W × H × D` m) | Description |
| :--- | :---: | :--- |
| `Street_4WayIntersection.gltf` | `24.666 × 0.150 × 24.666` | `18m × 18m` 4-way intersection (road opening `[-6, 6]`, `3m` corner sidewalks, crosswalks extending to `±12.333`) |
| `Street_TIntersection.gltf` | `24.666 × 0.150 × 21.333` | `18m × 18m` T-intersection (open on `-Z`, `-X`, `+X`; closed sidewalk on `+Z`) |
| `Street_4Lane.gltf` | `6.000 × 0.150 × 18.000` | `6m`-long 4-lane straight road along X-axis with `3m` sidewalks on both sides |
| `Street_4Lane_noSidewalk.gltf` | `6.000 × 0.002 × 12.000` | `6m`-long 4-lane straight asphalt only (no curbs/sidewalks) |
| `Street_2Lane.gltf` | `6.000 × 0.150 × 12.000` | `6m`-long 2-lane straight road along X-axis with `3m` sidewalks on both sides |
| `Street_2Lane_noSidewalk.gltf` | `6.000 × 0.002 × 6.000` | `6m`-long 2-lane straight asphalt only |
| `Street_Curve_4LaneShort.gltf` | `18.000 × 0.150 × 18.000` | 90-degree 4-lane curved street with inner/outer sidewalks |
| `Street_Curve_4Lane_Short_Curb.gltf` | `18.000 × 0.150 × 18.000` | Curb/sidewalk ring matching `Street_Curve_4LaneShort` |
| `Street_Curve_2Lane.gltf` | `12.000 × 0.150 × 12.000` | 90-degree 2-lane curved street with inner/outer sidewalks |
| `Street_Curve_2Lane_Curb.gltf` | `12.000 × 0.150 × 12.000` | Curb/sidewalk ring matching `Street_Curve_2Lane` |
| `Street_Asphalt_6x6.gltf` | `6.000 × 0.000 × 6.000` | Plain `6m × 6m` asphalt tile (`y = -0.15`) |
| `Street_Asphalt_9x9.gltf` | `9.000 × 0.000 × 9.000` | Plain `9m × 9m` asphalt tile (`y = -0.15`) |
| `Street_Asphalt_Curve_2Lane.gltf` | `10.000 × 0.000 × 10.000` | Asphalt-only 2-lane curve |
| `Street_Asphalt_Curve_4Lane_Short.gltf` | `16.000 × 0.000 × 16.000` | Asphalt-only 4-lane curve |

### 3.3 Sidewalks, Plazas & Stripes (`8` models)
Sidewalk deck height is `y = 0.0` (curb drops down to `y = -0.15`).

- `Sidewalk_Straight_3m` (`3 × 0.15 × 3.01`), `Sidewalk_Straight_3m_Stripe` (`3 × 0 × 0.2`)
- `Sidewalk_Corner_Round_3m` (`3.01 × 0.15 × 3.01`), `Sidewalk_Corner_Round_3m_Stripe` (`3.4 × 0 × 3.4`)
- `Sidewalk_Corner_Flat_3m` (`3.01 × 0.15 × 3.01`), `Sidewalk_Corner_Flat_3m_Stripe` (`3.4 × 0 × 3.4`)
- `Sidewalk_NoCurb_3m` (`3 × 0.15 × 3`) — flat interior concrete plaza paving tile
- `Sidewalk_Planter` (`1.973 × 0.506 × 1.765`) — recessed concrete planter box with soil (`MI_Dirt`)

### 3.4 Street Markings & Decals (`17` models)
- Arrows & Lanes: `Decal_ArrowStraight`, `Decal_ArrowTurnLeft`, `Decal_ArrowTurnRight`, `Decal_ArrowForwardLeft`, `Decal_ArrowForwardRight`, `Decal_Bikelane`
- Lines & Curves: `Decal_BrokenLine_Straight`, `Decal_DoubleYellow_Straight`, `Decal_Curve_2Lane_Stripe`, `Decal_Curve_4LaneShort`, `Decal_Curve_4LaneShort_DoubleYellow`, `Decal_Curve_4LaneShort_Stripe`
- Crosswalks & Text: `Decal_Crosswalk`, `Decal_Crosswalk_Wide`, `Decal_Only`, `Decal_Slow`, `Decal_Stop`

### 3.5 Windows & Doors (`20` models)
- **Doors & Frames (`6`):** `Door_1`, `Door_2`, `Door_3`, `DoorFrame_Metal_Single`, `DoorFrame_Trim`, `DoorFrame_Wooden`
- **Brick Windows (`7`):** `Brick_Inset_Window`, `Brick_Inset_Window_Curved`, `Brick_Inset_Window_Curved_Small`, `Brick_RedWhite_DoubleWindow`, `Brick_Window_CurvedDouble`, `Brick_Window_Square_Single`, `Brick_Window_Trim`, `Brick_Window_Trim_Single` (`8` files)
- **Metal & Trim Windows (`6`):** `Metal_FirstFloor_Window`, `Metal_FullWindow`, `Metal_Window`, `Metal_Window_Half`, `Trim_FirstFloor_Window_001`, `Trim_Window`

### 3.6 Street Furniture & Environmental Props (`5` `Prop_*` + `4` `Stairs_*` + `2` `Entrance_*`)
- `Prop_Bollard.gltf` (`0.216 × 0.892 × 0.227`) — street-edge concrete/metal bollard (`y = 0` base)
- `Prop_Planter_Single.gltf` (`2.000 × 0.600 × 2.000`) — square concrete planter with soil (`y = 0` base)
- `Prop_ManholeCover.gltf` (`0.925 × 0.033 × 0.925`) — circular street manhole cover (`y = -0.15` placement)
- `Prop_Drain.gltf` (`0.585 × 0.040 × 0.585`) — curbside storm drain grate (`y = -0.15` placement)
- `Prop_ACUnit.gltf` (`0.893 × 0.600 × 0.347`) — exterior HVAC unit (mounted on walls/rooftops)
- `Stairs_Entrance_Concrete.gltf` (`2.000 × 1.007 × 1.991`), `Stairs_Rails_Metal.gltf`, `Stairs_Rails_Metal_Straight_1.gltf`, `Stairs_Rails_Metal_Straight_2.gltf`
- `Entrance_Concrete_2x1.gltf` (`2 × 1.007 × 1.003`), `Entrance_Concrete_2x2.gltf` (`2 × 1.007 × 2.003`)

### 3.7 Modular Structural & Architectural Components (`78` models)
- **Brick Walls, Columns & Trim (`31`):** `Brick_90Angle_L/R`, `Brick_BottomTrim`, `Brick_Column_RedBricks`, `Brick_Column_Small`, `Brick_Column_TrimBricks`, `Brick_CornerColumn_*` (`6`), `Brick_Corner_Plain`, `Brick_HalfColumn_*` (`3`), `Brick_HalfTrim`, `Brick_Inset`, `Brick_InteriorWall_1/3/4`, `Brick_Ornament_Horizontal`, `Brick_Plain_1/3/3_noWear/4`, `Brick_TopTrim*` (`4`)
- **Metal Walls & Columns (`10`):** `Metal_Column_*` (`6`), `Metal_FirstFloor_Wall`, `Metal_FirstFloor_Wall_1`, `Metal_Plain_1`, `Metal_Plain_3`
- **Cornices (`15`):** `Cornice_Brick_*` (`5`), `Cornice_Metal_*` (`5`), `Cornice_Trim_*` (`5`)
- **Floors & Roofs (`16`):** `Floor_2x2`, `Floor_4x4`, `Floor_Inset`, `Roof_2x2*` (`4`), `Roof_4x4`, `Roof_Slate_*` (`4`), `Roof_SlateCornice_*` (`4`)
- **Architectural Trim (`8`):** `Trim_90Angle_TopCover`, `Trim_Column_*` (`3`), `Trim_Corner`, `Trim_FirstFloor_Wall`, `Trim_FirstFloor_Window_Columns`, `Trim_Plain_3`, `Trim_Wall_Guard`

---

## 4. Technical Inspection Findings

1. **Coordinate & Alignment Rules:**
   - All assets use **Y-up**, **1 unit = 1 meter**.
   - **Road Level:** `y = -0.15` (asphalt), `y = -0.148` (decals).
   - **Sidewalk & Building Base Level:** `y = 0.0`. Buildings sit cleanly on `y = 0.0` without sinking or floating.
   - **Road Axis:** `Street_4Lane` and `Street_2Lane` run along the **X-axis** in local space (`6m` slice length along X; `18m` or `12m` total width across Z including sidewalks). Rotating by `Math.PI / 2` aligns them along the Z-axis.
   - **Building Fronts:** All three complete buildings orient their main entrance and glazed storefront toward **`+Z`**.
2. **Texture & PBR Characteristics:**
   - Every material uses `baseColorTexture`, `normalTexture`, and combined `ORM` (`Occlusion / Roughness / Metallic`) textures in `Exports/glTF (Godot)/`.
   - Fake interior windows are non-emissive in the Standard glTF export (`roughnessFactor: 0.5`), so subtle night/dusk emissive tinting or balanced directional + hemisphere lighting improves readability without modifying source `.gltf` files.
   - `MI_Glass` uses `alphaMode: BLEND` with dark translucent tint (`alpha ≈ 0.586`).

---

## 5. Selected Assets & City Layout Plan (Phase 2A)

To keep bundle/load overhead lean and **avoid duplicate buildings or overlapping geometry**, we load **`13` curated glTF models** (out of `153`) using `GLTFLoader` and instance them cleanly via `clone()` across a `66m × 66m` 4-quadrant downtown district centered at `(0, 0, 0)`:

- **Road Network (`3` street assets):**
  - `Street_4WayIntersection.gltf` at `(0, 0, 0)` spanning `[-9, 9] × [-9, 9]`
  - `Street_4Lane.gltf` along East/West (`x = ±12, ±18, ±24, ±30`, `z = 0`) and North/South (`x = 0`, `z = ±12, ±18, ±24, ±30`, `rotY = π/2`), plus outer boundary stubs (`±36`) fading into dark-fantasy fog
- **Block Paving (`1` sidewalk asset):**
  - `Sidewalk_NoCurb_3m.gltf` tiling the four `24m × 24m` city quadrants (`[±9, ±33]`) flush at `y = 0.0`
- **Unique Landmark Buildings (`3` complete buildings — zero duplicates):**
  - **NW Block (`x ∈ [-33, -9]`, `z ∈ [-33, -9]`):** `Building_Large_2.gltf` at `(-21, 0, -10.5)` facing `+Z`
  - **NE Block (`x ∈ [9, 33]`, `z ∈ [-33, -9]`):** `Building_Medium_2_001.gltf` at `(19, 0, -10.5)` facing `+Z`
  - **SW Block (`x ∈ [-33, -9]`, `z ∈ [9, 33]`):** `Building_Small_1.gltf` at `(-19, 0, 12.2)` facing `-Z` (`rotY = π`)
- **SE Block — Sanctuary Threshold Plaza (`x ∈ [9, 33]`, `z ∈ [9, 33]`):**
  - Integrates the Phase 1 **Obsidian Conduit** focal landmark on `Entrance_Concrete_2x2.gltf` + `Stairs_Entrance_Concrete.gltf`, surrounded by symmetrical planters and bollards without overlapping geometry.
- **Street Furniture & Props (`6` prop/entrance assets):**
  - `Prop_Planter_Single.gltf`, `Sidewalk_Planter.gltf`, `Prop_Bollard.gltf` at `y = 0.0` along avenue curbs and plaza borders
  - `Prop_ManholeCover.gltf`, `Prop_Drain.gltf` at `y = -0.15` along asphalt lanes and gutters
  - `Entrance_Concrete_2x2.gltf`, `Stairs_Entrance_Concrete.gltf` at the SE Threshold Plaza dais
