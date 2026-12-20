# Bestiary - Dungeon Monsters Kit [Standard] & Creature Inventory

- **Primary Monster Archive**: `c:\Users\sha00\Downloads\Bestiary - Dungeon Monsters Kit[Standard].zip` (unmodified)
- **Archive Contents**: `22` files across `Exports/GLB (Godot-Unreal)/`, `Exports/FBX (Unity)/`, `Textures/`, `Textures/Unreal Normals/`, plus `License_Standard.txt`, `Preview.jpg`, `Importing_Godot.png`, and `Importing_UnrealUnity.png`.
- **Supplementary Animated Creatures Found in Environment Kits**:
  - `Sci-Fi Essentials Kit[Standard].zip` (`glTF/Enemy_EyeDrone.gltf`, `Enemy_QuadShell.gltf`, `Enemy_Trilobite.gltf`)
  - `Modular SciFi MegaKit[Standard].zip` (`glTF/Aliens/Alien_Cyclop.gltf`, `Alien_Oculichrysalis.gltf`, `Alien_Scolitex.gltf`)
- **Final Boss Model (Kept Separate)**: `nyxarion_nemesis__the_violet_eclipse.glb` (explicitly excluded from current integration).

---

## 1. License Summary (`Bestiary - Dungeon Monsters Kit[Standard]/License_Standard.txt`)

- **License**: **Quaternius Asset License (QAL) v1.0** (`https://quaternius.com/license.html`, updated `8/28/2026`).
- **Edition Scope**: Free `[Standard]` edition containing **only 2 monsters (`Imp` and `Puglin`)**. The other 5 creatures shown on `Preview.jpg` (Werewolf, Goblin, Skeleton, Golem, Dark Knight) are exclusive to the paid SOURCE pack and are **not** inside this archive.
- **Usage Rights**: Worldwide, royalty-free, perpetual license to use, copy, modify, and incorporate the assets into personal, educational, and commercial browser games with **no attribution required**.
- **Restrictions**:
  1. **No standalone redistribution or resale**: May not redistribute, extract, or repackage the models/textures as standalone assets or stock files. Distributing them compiled/bundled inside THE LAST SYSTEM as a completed game is explicitly permitted.
  2. **No authorship misrepresentation**: Cannot claim original authorship or Quaternius endorsement.

---

## 2. Bestiary Monster Models (`Bestiary - Dungeon Monsters Kit[Standard]`)

### Summary Table

| Monster | Preferred File (Three.js) | Alt Format | Tris | Verts | Dimensions `W × H × D` (m) | Skeleton | Animations Verified | Suitable Role |
| --- | --- | --- | ---: | ---: | --- | --- | --- | --- |
| **Imp** | `Exports/GLB (Godot-Unreal)/Imp.glb` (`9.41 MB`) | `Exports/FBX (Unity)/Imp.fbx` (`1.02 MB`) | 15,232 | 11,230 | `1.754 × 1.678 × 0.676` | `Armature` (**55 bones**, UE-Mannequin naming) | **NONE (`0` clips in both GLB & FBX)** | **Normal / Agile Skirmisher** (once animated/retargeted) |
| **Puglin** | `Exports/GLB (Godot-Unreal)/Puglin.glb` (`7.85 MB`) | `Exports/FBX (Unity)/Puglin.fbx` (`0.52 MB`) | 7,528 | 4,499 | `1.468 × 0.931 × 0.611` | `Armature` (**55 bones**, UE-Mannequin naming) | **NONE (`0` clips in both GLB & FBX)** | **Normal / Swarm Creature** (once animated/retargeted) |

### Detailed Technical Inspection

#### 1. `Imp` (`Imp.glb` / `Imp.fbx`)
- **Geometry & Size**: 5 sub-meshes inside `Imp.glb`, `15,232` triangles, `11,230` vertices (`45,696` unindexed vertices in FBX). Winged/horned bipedal demon silhouette measuring `1.754 m` wide (wing/arm span) × `1.678 m` tall × `0.676 m` deep, grounded cleanly at `min.y = -0.002 m`.
- **Materials & Textures**: Material `MI_Imp`. Includes 3 BaseColor skin variants (`T_Imp_BaseColor_1.png`, `T_Imp_BaseColor_2.png`, `T_Imp_BaseColor_3.png`), `T_Imp_Normal.png` (OpenGL/Three.js-compatible; `Textures/Unreal Normals/T_Imp_Normal_Unreal.png` also included), `T_Imp_ORM.png` (Occlusion/Roughness/Metallic), and `T_Imp_Emissive.png` — all **`2048 × 2048` PNG**. `Imp.glb` already embeds `T_Imp_BaseColor_1`, `Normal`, `ORM`, and `Emissive`.
- **Skeleton (`55` bones)**: Standard UE-Mannequin-named rig (`root`, `pelvis`, `spine_01`, `spine_02`, `spine_03`, `neck_01`, `Head`, `clavicle_l/r`, `upperarm_l/r`, `lowerarm_l/r`, `hand_l/r`, `index/middle/ring/thumb_01..04_leaf_l/r`, `thigh_l/r`, `calf_l/r`, `foot_l/r`, `ball_l/r`).
- **Animation Status**: **0 animation clips** in both `Imp.glb` and `Imp.fbx`. Because the 55-bone hierarchy matches UE-Mannequin naming (very close to `Male_Ranger`'s 65-bone rig), Mixamo/humanoid animations can be cleanly retargeted later with `retargetHelper.js` after verifying bind-pose alignment.

#### 2. `Puglin` (`Puglin.glb` / `Puglin.fbx`)
- **Geometry & Size**: 3 sub-meshes inside `Puglin.glb`, `7,528` triangles, `4,499` vertices (`22,584` unindexed vertices in FBX). Compact hunched goblinoid/beast silhouette measuring `1.468 m` wide × `0.931 m` tall × `0.611 m` deep, grounded at `min.y = -0.004 m`.
- **Materials & Textures**: Material `MI_Puglin`. Includes 3 BaseColor skin variants (`T_Puglin_BaseColor_1.png`, `_2.png`, `_3.png`), `T_Puglin_Normal.png` (+ `T_Puglin_Normal_Unreal.png`), `T_Puglin_ORM.png`, `T_Puglin_Emissive.png` — all **`2048 × 2048` PNG**.
- **Skeleton (`55` bones)**: Shares the **exact same 55-bone naming & hierarchy** as `Imp.glb`.
- **Animation Status**: **0 animation clips** in both `Puglin.glb` and `Puglin.fbx`.

---

## 3. Bonus Dungeon Enemy Candidates From Attached Environment Kits

Because the Bestiary `[Standard]` pack ships **static-rigged (unanimated)** `Imp` and `Puglin` models, the **only immediately playable pre-animated enemies** across the three packs are inside `Sci-Fi Essentials Kit[Standard]` and `Modular SciFi MegaKit[Standard]` (`CC0 1.0`):

| Creature / Construct | Pack & Exact File | Tris | Dimensions `W × H × D` (m) | Skeleton | Ready-to-Play Animations | Role Assessment |
| --- | --- | ---: | --- | --- | --- | --- |
| **EyeDrone** | `Sci-Fi Essentials`: `glTF/Enemy_EyeDrone.gltf` | 3,530 | `0.996 × 0.995 × 0.892` | `Rig` (8 joints) | **`Idle`, `Look`, `Charging`, `Attack`, `BackFlip`, `Hit`** | **Normal Enemy** (hovering scout / ranged sentry) — **Ready immediately** |
| **QuadShell** | `Sci-Fi Essentials`: `glTF/Enemy_QuadShell.gltf` | 7,494 | `2.015 × 1.494 × 1.971` | `Rig` (28 joints) | **`Idle`, `Look`, `Walk`, `Run`, `Charge`, `Attack`, `Hit`, `TurnOff`** | **Normal / ToughBruiser Enemy** (quadruped System construct) — **Ready immediately** |
| **Trilobite** | `Sci-Fi Essentials`: `glTF/Enemy_Trilobite.gltf` | 8,338 | `2.541 × 2.493 × 2.717` | `Rig` (20 joints) | **`Idle`, `Look`, `Walk`, `Run`, `Attack`, `AttackAuto`, `Hanging`, `Hit`, `TurnOff`** | **Elite Enemy / Guardian** (`2.5 m` armored arachnid-mech guardian) — **Ready immediately** |
| **Alien_Cyclop** | `Modular SciFi MegaKit`: `glTF/Aliens/Alien_Cyclop.gltf` | 2,084 | `1.071 × 2.006 × 1.222` | `Alien_Armature` (8 joints) | `Alien_Idle` (3.367s) **only** | Ambient / background specimen unless animated |
| **Alien_Oculichrysalis** | `Modular SciFi MegaKit`: `glTF/Aliens/Alien_Oculichrysalis.gltf` | 6,440 | `0.809 × 1.527 × 0.821` | `Alien_Armature` (9 joints) | `Alien_Idle` (3.333s) **only** | Ambient / cocoon specimen unless animated |
| **Alien_Scolitex** | `Modular SciFi MegaKit`: `glTF/Aliens/Alien_Scolitex.gltf` | 11,036 | `3.432 × 3.362 × 3.227` | `Alien_Armature` (33 joints) | `Alien_Idle` (3.333s) **only** | Large (`3.4 m`) dormant guardian/prop unless animated |

---

## 4. Role & Readiness Summary

1. **Ready Right Now (Full Combat/Locomotion Clips Included)**:
   - **Normal Enemies**: `Enemy_EyeDrone.gltf`, `Enemy_QuadShell.gltf`
   - **Elite / Guardian Enemy**: `Enemy_Trilobite.gltf` (large `2.54 × 2.49 × 2.72 m` silhouette + `Attack`, `AttackAuto`, `Run`, `Walk`, `Hit`, `TurnOff`).
2. **Requires Animation Retargeting Before Combat Use**:
   - **Fantasy Dungeon Monsters**: `Imp.glb` (agile mid-size demon, 3 color variants) and `Puglin.glb` (compact lower-tier fiend, 3 color variants). Both have clean 55-bone UE-Mannequin skeletons (`0` clips embedded).
   - **Void Beasts**: `Alien_Cyclop`, `Alien_Oculichrysalis`, `Alien_Scolitex` (`Alien_Idle` only — no walk/attack/hit clips).
3. **Final Boss**:
   - Reserved exclusively for **`nyxarion_nemesis__the_violet_eclipse.glb`** inside the Final Boss Chamber (separate future phase).
