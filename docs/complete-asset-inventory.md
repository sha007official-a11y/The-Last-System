# THE LAST SYSTEM — Complete Asset Inventory & Compatibility Audit

**Project Location**: `C:\Code Warriors`  
**Audit Scope**: Read-only inspection of Universal Animation Library, Posed Background Characters, Bestiary Dungeon Monsters (+ supplementary environment creatures & boss), Human NPCs, Vehicles, and existing Hero/Companion rigs. Zero game code, live assets, UI, or missions modified.

---

## 1. Universal Animation Library (`Universal_Animation_Library[Standard].zip`)

- **License**: `CC0 1.0 Universal` (`License.txt`, by `@Quaternius`, public domain dedication).
- **Available Formats & Files**:
  - `Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb` (`7.62 MB`, 2 skinned mannequin meshes, `13,744` tris, **no root motion**)
  - `Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard_RM.glb` (`7.62 MB`, **root motion baked into `root.position`**)
  - `Universal Animation Library[Standard]/Unity/UAL1_Standard.fbx` (`23.75 MB`, 1 mesh, `13,744` tris)
  - `Universal Animation Library[Standard]/Unity/UAL1_Standard_RM.fbx` (`23.77 MB`)
- **Skeleton Hierarchy & Compatibility**:
  - **Bone count**: `65` bones, UE-Mannequin hierarchy (`root`, `pelvis`, `spine_01..03`, `neck_01`, `Head`, `clavicle_l/r`, `upperarm/lowerarm/hand_l/r`, 5 fingers `01..04_leaf` per hand, `thigh/calf/foot/ball/ball_leaf_l/r`), humanoid height **`1.829 m`**.
  - **Hero & Companion (`Male_Ranger.gltf`, `Female_Ranger.gltf`)**: **`65 / 65` exact bone-name match** (`case-sensitive & case-insensitive`). Compatible after stripping the UAL mannequin mesh to animation-only GLBs and verifying foot-ground calibration.
  - **Human NPCs (`Male_Peasant.gltf`, `Female_Peasant.gltf`)**: **`65 / 65` exact bone-name match**. Compatible with minor vertical pelvis scaling (~`0.85x`) to prevent foot floating (`1.58 m` / `1.51 m` raw height vs `1.83 m`).
  - **Bestiary Monsters (`Imp.glb`, `Puglin.glb`)**: **`55 / 55` case-insensitive bone match** (`100%` of `Imp`/`Puglin` bones; monsters omit only `pinky_01..04_leaf_l/r` and `ball_leaf_l/r`). Requires per-monster rest-pose & `pelvis.position` scaling check before live use (`Imp` `1.68 m`, hunched `Puglin` `0.93 m`).
  - **Sci-Fi Officer / Soldier (`CC_Base_*` `146` / `102` bones)**: **`0 / 146` and `0 / 102` overlap** — incompatible.

### Clip Breakdown (`43` Total Clips in `UAL1_Standard.glb`)

| Category | Clip Names | Duration Range | Root Motion (`_RM` `root.position` vs non-`_RM`) | Recommended Target Usage |
| --- | --- | --- | --- | --- |
| **Locomotion** | `Idle_Loop`, `Walk_Loop`, `Walk_Formal_Loop`, `Jog_Fwd_Loop`, `Sprint_Loop`, `Crouch_Fwd_Loop`, `Jump_Start`, `Jump_Loop`, `Jump_Land`, `Swim_Idle_Loop`, `Swim_Fwd_Loop` | `0.667s – 3.333s` | `Walk`/`Walk_Formal` `dz=+1.30m`; `Jog_Fwd` `dz=+5.0m`; `Sprint` `dz=+5.5m`; non-`_RM` has `0,0,0` `root.position` | Human civilians (`Idle_Loop`, `Walk_Loop`, `Jog_Fwd_Loop`, `Sprint_Loop`); `Imp`/`Puglin` chase (`Jog_Fwd_Loop`/`Sprint_Loop`) |
| **Light / Melee Attacks** | `Sword_Attack`, `Punch_Jab`, `Punch_Cross`, `Sword_Idle` | `0.867s – 1.667s` | `Sword_Attack` `dz=+1.50m` in `_RM`; `0` in non-`_RM` | `Punch_Jab`/`Punch_Cross` for `Imp`/`Puglin` melee; `Sword_Attack` optional extra combo |
| **Heavy Attacks** | *(None dedicated)* | — | — | Already covered by verified Mixamo `Great_Sword_Slash.fbx` & `Sword_And_Shield_Attack.fbx` |
| **Special Abilities & Ranged** | `Spell_Simple_Enter`, `Spell_Simple_Idle_Loop`, `Spell_Simple_Shoot`, `Spell_Simple_Exit`, `Pistol_Idle_Loop`, `Pistol_Shoot`, `Pistol_Reload`, `Pistol_Aim_Up/Neutral/Down` | `0.167s – 2.100s` | `0, 0, 0` | `Spell_Simple_*` ideal for `Imp` ranged/caster attacks or future caster companion |
| **Hit Reactions** | `Hit_Head`, `Hit_Chest` | `0.333s – 0.433s` | `0, 0, 0` in GLB | Fast stagger flinch for `Imp`, `Puglin`, and civilians |
| **Blocking** | *(None)* | — | — | External animation needed later if block mechanic is added |
| **Dodging** | `Roll` | `1.467s` | `RM` `dz=+4.991m`; `0` in non-`_RM` | Optional combat dodge roll for Rangers |
| **Death** | `Death01` | `2.400s` | `RM` `dz=-0.65m`; `0` in non-`_RM` (`FBX` drops `pelvis` `-0.81m Z / +0.46m Y`) | **Use `_RM` or verify ground contact** so monsters (`Imp`/`Puglin`) and NPCs lie flat on ground (`Death01` needs `enforceLoopEndpoints: false`) |
| **NPC / Cutscene / World Props** | `Idle_Talking_Loop`, `Sitting_Enter/Idle_Loop/Talking_Loop/Exit`, `Driving_Loop`, `Interact`, `Fixing_Kneeling`, `PickUp_Table`, `Push_Loop`, `Idle_Torch_Loop`, `Dance_Loop`, `Crouch_Idle_Loop`, `A_TPose` | `0.833s – 5.200s` | `Sitting` FBX shifts pelvis slightly; `0` in non-`_RM` GLB | City street bystanders, seated café NPCs, panicked crouching civilians, future cutscene beats |

---

## 2. Hero, Companion & Human NPC Assets

| Asset Name | Exact Path | Category | Rigged | Existing Clips | Skeleton Compatibility | Recommended Usage | Required Additional Work | Perf Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Male_Ranger** | `public/assets/characters/fantasy/Modular Character Outfits - Fantasy[Standard]/Exports/glTF (Godot-Unreal)/Outfits/Male_Ranger.gltf` | Hero | Yes (`65` bones) | None embedded (12 external verified `.glb` clips integrated) | UE-Mannequin 65 (`65/65` UAL1) | Main Hero / Switchable Leader | Integrated (`darkHooded` + `Runeblade` + 12 clips) | `26,082` tris |
| **Female_Ranger** | `.../Outfits/Female_Ranger.gltf` | Companion | Yes (`65` bones) | None embedded (shares Hero's 12 clips) | UE-Mannequin 65 (`65/65` UAL1) | Companion Slot 1 / Switchable Ally | Integrated (`darkHooded` + `Runeblade` + AI combat) | `22,712` tris |
| **Male_Peasant** | `.../Outfits/Male_Peasant.gltf` | Human NPC | Yes (`65` bones) | `0` embedded clips | UE-Mannequin 65 (`65/65` UAL1) | Interactive city civilians, fleeing evacuees | Export slim animation-only UAL1/Mixamo clips (`Idle_Loop`, `Idle_Talking_Loop`, `Walk_Loop`, `Jog_Fwd_Loop`/`Sprint_Loop`, `Crouch_Idle_Loop`, `Hit_Chest`) & calibrate ground height (`1.584 m` raw) | **`8,520` tris** (lightweight) |
| **Female_Peasant** | `.../Outfits/Female_Peasant.gltf` | Human NPC | Yes (`65` bones) | `0` embedded clips *(Legacy `Modular Parts/Female_Peasant_Body.gltf` has 1 static 0-delta clip — ignore)* | UE-Mannequin 65 (`65/65` UAL1) | Interactive city civilians, fleeing evacuees | Same UAL1 civilian clip set + ground calibration (`1.512 m` raw) | `13,072` tris |
| **Posed Background Characters (20 poses + 8 hairstyles)** | `Posed_Background_Characters_by_@Quaternius` (`Female/Female Poses/FBX/*`, `Male/Male Poses/FBX/*`, `*/OBJ/*`) | Background Crowd (Unrigged) | **No** (`0` bones, static) | None (`0` clips) | **Unrigged** (cannot play animations) | Static distant sidewalk crowds, seated onlookers, frozen bystanders (`LookingUp`, `CoveringEyes`, `Sitting`, `Standing_Hips`, `Waving`) | Convert `.obj` -> `.glb` (avoid `~380–447`-unit cm-scale FBXs or normalize scale `~0.0046`), attach hairstyles cleanly if head needs hair, merge/instance per pose | **Ultra-light (`885 – 1,356` tris each)**; ideal for InstancedMesh crowds |
| **Sci-Fi Officer / Soldier GLBs** | `stylized_sci-fi_officer_with_gun_animated.glb`, `stylized_sci-_fi_soldier_animated.glb` | Incompatible Reference | Yes (`146` / `102` bones) | Yes (`5` / `1` CC_Base clips) | `0%` overlap (`CC_Base_*` rig) | **Exclude** (incompatible sci-fi aesthetic & rig) | Do not retarget | **`179k` / `510k` tris** (`47–53 MB` — far too heavy) |

---

## 3. Dungeon Monsters & Boss Audit

| Asset Name | Exact Path | Type / Category | Rigged | Embedded Animations | Skeleton Compatibility | Recommended Role | Required Additional Work | Perf Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Imp** | `Bestiary - Dungeon Monsters Kit[Standard]/Exports/GLB (Godot-Unreal)/Imp.glb` (`9.41 MB`) | Humanoid/Winged Demon | Yes (`55` bones) | None (`0` clips) | `55 / 55` UE-Mannequin match with `UAL1_Standard.glb` | City Invasion Skirmisher & Dungeon Normal Monster (3 color skins) | Retarget `UAL1` (`Idle_Loop`, `Walk_Loop`/`Jog_Fwd_Loop`, `Sprint_Loop`, `Punch_Jab`/`Punch_Cross`/`Spell_Simple_Shoot`, `Hit_Chest`, `Death01`) + test rest pose in preview page | `15,232` tris; downscale 2K textures if spawning crowds |
| **Puglin** | `Bestiary - Dungeon Monsters Kit[Standard]/Exports/GLB (Godot-Unreal)/Puglin.glb` (`7.85 MB`) | Hunched Goblinoid Swarm | Yes (`55` bones) | None (`0` clips) | `55 / 55` UE-Mannequin match with `UAL1_Standard.glb` | Mission 1 Swarm Enemy & Dungeon Low-Tier Mob (3 skins) | Retarget same UAL1 set with **~`0.51x` pelvis translation scale** & `minY` ground check (`0.931 m` hunched frame) | **`7,528` tris** (great for waves) |
| **Enemy_EyeDrone** | `Sci-Fi Essentials Kit[Standard]/glTF/Enemy_EyeDrone.gltf` | Flying Construct | Yes (`8` joints) | `Idle`, `Look`, `Charging`, `Attack`, `BackFlip`, `Hit` (`6` clips) | Custom non-humanoid `Rig` | Dungeon Flying Ranged Enemy | Ready immediately (`GLTF` + embedded clips); add death fade/explosion VFX | **`3,530` tris** (very light) |
| **Enemy_QuadShell** | `Sci-Fi Essentials Kit[Standard]/glTF/Enemy_QuadShell.gltf` | Quadruped Construct | Yes (`28` joints) | `Idle`, `Look`, `Walk`, `Run`, `Charge`, `Attack`, `Hit`, `TurnOff` (`8` clips) | Custom quadruped `Rig` | Dungeon Quadruped Charger | Ready immediately (`TurnOff` serves cleanly as Death) | `7,494` tris |
| **Enemy_Trilobite** | `Sci-Fi Essentials Kit[Standard]/glTF/Enemy_Trilobite.gltf` | Large Armored Guardian | Yes (`20` joints) | `Idle`, `Look`, `Walk`, `Run`, `Attack`, `AttackAuto`, `Hanging`, `Hit`, `TurnOff` (`9` clips) | Custom arachnid `Rig` | Dungeon Elite / Guardian Enemy (`2.54 × 2.49 × 2.72 m`) | Ready immediately for Guardian Arena | `8,338` tris |
| **Alien_Cyclop / Oculichrysalis / Scolitex** | `Modular SciFi MegaKit[Standard]/glTF/Aliens/*.gltf` | Biped / Cocoon / Large Void Creature | Yes (`8 / 9 / 33` joints) | `Alien_Idle` only (`1` clip) | Custom alien rigs | Environmental dungeon specimens / dormant props (`Scolitex` `3.43 m`) | Needs custom walk/attack/death if promoted to combat | `2,084 / 6,440 / 11,036` tris |
| **Nyxarion Nemesis** | `c:\Users\sha00\Downloads\nyxarion_nemesis__the_violet_eclipse.glb` | Final Boss | **No** (`0` bones, `17` static meshes) | **None (`0` clips)** | **Unrigged** | **Final Boss (Future Phase)** | **CRITICAL**: Must decimate (`1.97M` → `< 45k` tris), texture-resize, and auto-rig + animate (`Mixamo`/`UAL1`) in Blender before runtime use | **SEVERE BLOCKER**: **`113.2 MB`, `1,974,514` tris** — will tank Intel iGPU FPS unoptimized |

---

## 4. Vehicles (`Realistic_Car_Pack_-_Nov_2018-20261217T092452Z-1-001.zip`)

- **License**: `CC0 1.0 Universal` (`License.txt`).
- **Format & Scale Notes**:
  - `.obj` + `.mtl` exports are cleanly in **meters** (`1.64 – 2.11 m` wide, `1.15 – 1.53 m` tall, `3.31 – 4.22 m` long, `minY ≈ -0.028 .. +0.006 m`).
  - `.fbx` exports are scaled **100× in centimeters** (`331 – 422` units long).
  - **Textures**: **None (`0` image textures)** — flat solid PBR materials (`4` meshes per vehicle). Zero VRAM texture cost.
  - **Recommendation**: Convert the `.obj`+`.mtl` files to meter-scale `.glb` files (or load cleanly with `OBJLoader`+`MTLLoader`, though `.glb` is faster and shares the game's `AssetLoader` GLTF pipeline).

| Vehicle Model | Source Path (`Realistic Car Pack - Nov 2018/`) | Tris | Verts | Dimensions `W × H × D` (m, OBJ) | Rigged / Clips | Recommended Game Usage |
| --- | --- | ---: | ---: | --- | --- | --- |
| **NormalCar1** | `OBJ/NormalCar1.obj` (`FBX/NormalCar1.fbx`) | 2,954 | 8,862 | `1.807 × 1.177 × 4.221` | No (`0`) | **Parked Cars + Simple City Traffic** |
| **NormalCar2** | `OBJ/NormalCar2.obj` (`FBX/NormalCar2.fbx`) | 3,124 | 9,372 | `1.638 × 1.146 × 3.310` | No (`0`) | **Parked Cars + Simple City Traffic** |
| **Taxi** | `OBJ/Taxi.obj` (`FBX/Taxi.fbx`) | 3,278 | 9,834 | `1.807 × 1.310 × 4.221` | No (`0`) | **Primary Simple City Traffic + Street Curb Parked** |
| **Cop** | `OBJ/Cop.obj` (`FBX/Cop.fbx`) | 3,232 | 9,696 | `1.778 × 1.239 × 3.730` | No (`0`) | **Perimeter Barricades / Parked Emergency Response / Patrol Traffic** |
| **SUV** | `OBJ/SUV.obj` (`FBX/SUV.fbx`) | 3,294 | 9,882 | `2.111 × 1.528 × 4.209` | No (`0`) | **Parked Cars + Simple City Traffic** |
| **SportsCar** | `OBJ/SportsCar.obj` (`FBX/SportsCar.fbx`) | 3,078 | 9,234 | `1.805 × 1.155 × 3.969` | No (`0`) | **Parked Showcase / Hero Street Prop** |
| **SportsCar2** | `OBJ/SportsCar2.obj` (`FBX/SportsCar2.fbx`) | 3,148 | 9,444 | `1.872 × 1.203 × 3.927` | No (`0`) | **Parked Showcase / Secondary Traffic** |

---

## 5. Recommended Integration Order

1. **Step 1 — Export Shared UAL1 Animation-Only GLB Pack (`UAL1_Standard.glb`)**:
   - Strip the UAL dummy mesh and extract lightweight animation-only `.glb` files for `Idle_Loop`, `Idle_Talking_Loop`, `Walk_Loop`, `Jog_Fwd_Loop`, `Sprint_Loop`, `Crouch_Idle_Loop`, `Sitting_Idle_Loop`, `Punch_Jab`, `Punch_Cross`, `Spell_Simple_Shoot`, `Hit_Chest`, and `Death01` (`_RM` root height preserved cleanly).
2. **Step 2 — Vehicles (Parked + Simple Street Traffic)**:
   - Convert the 7 `.obj`/`.mtl` vehicles (`NormalCar1`, `NormalCar2`, `Taxi`, `Cop`, `SUV`, `SportsCar`, `SportsCar2`) to lightweight `.glb` (~`3k` tris each, zero textures) and place parked barricade cars + simple road-lane splines with collision boxes.
3. **Step 3 — City Civilians & Evacuation (`Male_Peasant` + `Female_Peasant` + `Posed Background Characters`)**:
   - Rigged `Male_Peasant` & `Female_Peasant` (`65/65` match) handle interactive/fleeing civilians (`Idle_Talking_Loop` → `Hit_Chest` startle → `Jog_Fwd_Loop`/`Sprint_Loop` evacuation). Use instanced static `Posed Background Characters` only for distant background silhouettes (`scale ~0.0046` or meter-converted `.glb`).
4. **Step 4 — Mission 1 Invading Monsters (`Puglin` & `Imp`)**:
   - Build standalone test preview (`test-monsters.html`) verifying `UAL1` retargeting on `Puglin.glb` (`55/55` bone match, `0.51x` pelvis scaling) and `Imp.glb` (`55/55` bone match), checking foot grounding and `Death01` floor collapse before enabling live `EnemyController` waves in City Defense.
5. **Step 5 — Dungeon Enemies (`EyeDrone`, `QuadShell`, `Trilobite`)**:
   - Plug the pre-animated `Sci-Fi Essentials` constructs (`6–9` native clips each, `3.5k–8.3k` tris) directly into Dungeon combat chambers and Guardian Arena (no retargeting required).
6. **Step 6 — Final Boss Preparation (`Nyxarion Nemesis`)**:
   - Optimize off-engine in Blender first (`1.97M` tris → `< 45k` tris, `113 MB` → `< 12 MB`, rig to 65-bone UE-Mannequin armature, bind boss attack/idle/death clips) and verify in a standalone test viewer before Final Boss integration.
7. **Step 7 — Opening Sequence & Manga Story Cutscenes** *(last, using all completed live city, vehicles, civilians, gang, monsters, and Magic Gate)*.
