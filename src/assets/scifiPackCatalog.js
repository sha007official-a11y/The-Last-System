/**
 * Curated catalogs for all three CC0 1.0 @Quaternius Sci-Fi asset kits staged in public/assets:
 * 1. Modular SciFi MegaKit [Standard] -> architectural shell, corridors, windows, beams, doors, trim props
 * 2. Sci-Fi Essentials Kit [Standard] -> lab/control room furnishings, storage, tactical cover, animated mechs
 * 3. Ultimate Modular Sci-Fi -> towering columns, statues, stasis pods, teleporters, lasers, royal chambers
 */

import { resolveAssetUrl } from './assetUrl.js';

export const SCIFI_MEGAKIT_GLTF_BASE = resolveAssetUrl('/assets/dungeon/scifi-megakit/glTF/');
export const SCIFI_MEGAKIT_TEX_BASE = resolveAssetUrl('/assets/dungeon/scifi-megakit/Textures/');

export const SCIFI_ESSENTIALS_GLTF_BASE = resolveAssetUrl('/assets/scifi-essentials/glTF/');
export const SCIFI_ESSENTIALS_TEX_BASE = resolveAssetUrl('/assets/scifi-essentials/Textures/');
export const SCIFI_ESSENTIALS_TEX_ALIASES = Object.freeze({
  T_Enemies_BaseColor_png: 'T_Enemies_BaseColor.png',
  'T_Enemies_BaseColor_png.png': 'T_Enemies_BaseColor.png',
  'T_Trim_03_Cables.png': 'T_Trim_03_Dark.png',
  'T_Trim_01_BaseColor_Red.png': 'T_Trim_01_BaseColor.png',
  'T_Trim_02_BaseColor_Red.png': 'T_Trim_02_BaseColor.png',
});

export const ULTIMATE_SCIFI_OBJ_BASE = resolveAssetUrl('/assets/ultimate-scifi/OBJ/');

export const MEGAKIT_SCIFI_FILES = Object.freeze({
  // Architectural walls & windows
  wallAstra: 'Walls/WallAstra_Straight.gltf',
  wallAstraBroken: 'Walls/WallAstra_Straight_Broken.gltf',
  wallAstraDivided: 'Walls/WallAstra_Straight_Divided.gltf',
  wallAstraFlat: 'Walls/WallAstra_Straight_Flat.gltf',
  wallAstraWindow: 'Walls/WallAstra_Straight_Window.gltf',
  wallAstraFlatWindow: 'Walls/WallAstra_Straight_Flat_Window.gltf',
  wallAstraCornerOuter: 'Walls/WallAstra_Corner_Square_Outer.gltf',
  wallBand: 'Walls/WallBand_Straight.gltf',
  wallBandBroken: 'Walls/WallBand_Straight_Broken.gltf',
  wallWindow: 'Walls/WallWindow_Straight.gltf',
  topAstra: 'Walls/TopAstra_Straight.gltf',
  topWindow: 'Walls/TopWindow_Straight.gltf',
  topSimple: 'Walls/TopSimple_Straight.gltf',
  topPlastic: 'Walls/TopPlastic_Straight.gltf',
  topCables: 'Walls/TopCables_Straight.gltf',
  topCablesHanging: 'Walls/TopCables_Straight_Hanging.gltf',
  shortAccent: 'Walls/ShortWall_AccentStrip_Straight.gltf',
  shortDarkMetal: 'Walls/ShortWall_DarkMetal2_Straight.gltf',

  // Structural columns & ceiling supports
  columnAstra: 'Columns/Column_Astra.gltf',
  columnLarge: 'Columns/Column_Large_Straight.gltf',
  columnHollow: 'Columns/Column_Hollow.gltf',
  columnPipes: 'Columns/Column_Pipes.gltf',
  columnRound: 'Columns/Column_Round.gltf',
  columnSimple: 'Columns/Column_Simple.gltf',
  columnSupport: 'Columns/Column_MetalSupport.gltf',
  columnSupportCurve: 'Columns/Column_MetalSupport_Curve.gltf',

  // Floors, gates, stairs & rails
  platformSquares: 'Platforms/Platform_Squares.gltf',
  platformDark: 'Platforms/Platform_DarkPlates.gltf',
  platformMetal: 'Platforms/Platform_Metal.gltf',
  platformMetal2: 'Platforms/Platform_Metal2.gltf',
  platform3Plates: 'Platforms/Platform_3Plates.gltf',
  platformRound: 'Platforms/Platform_Round1.gltf',
  platformWindowWide: 'Platforms/Platform_Window_Wide.gltf',
  platformWindowThin: 'Platforms/Platform_Window_Thin.gltf',
  platformRailsTall: 'Platforms/Platform_Rails_4WideTall.gltf',
  platformRails: 'Platforms/Platform_Rails_4Wide.gltf',
  platformRampWide: 'Platforms/Platform_Ramp_4Wide.gltf',
  platformStairsTall: 'Platforms/Platform_Stairs_4WideTall.gltf',
  platformX: 'Platforms/Platform_X.gltf',
  doorFrameA: 'Platforms/Door_Frame_A.gltf',
  doorFrameSquare: 'Platforms/Door_Frame_Square.gltf',
  doorFrameSquareTall: 'Platforms/Door_Frame_SquareTall.gltf',
  doorDarkMetal: 'Platforms/Door_DarkMetal.gltf',

  // Facility props & animated fan
  propAccessPoint: 'Props/Prop_AccessPoint.gltf',
  propBarrel: 'Props/Prop_Barrel_Large.gltf',
  propCable1: 'Props/Prop_Cable_1.gltf',
  propCable3: 'Props/Prop_Cable_3.gltf',
  propClamp: 'Props/Prop_Clamp.gltf',
  propComputer: 'Props/Prop_Computer.gltf',
  propCrate3: 'Props/Prop_Crate3.gltf',
  propCrate4: 'Props/Prop_Crate4.gltf',
  propFanSmall: 'Props/Prop_Fan_Small.gltf',
  propItemHolder: 'Props/Prop_ItemHolder.gltf',
  propLightCorner: 'Props/Prop_Light_Corner.gltf',
  propLightFloor: 'Props/Prop_Light_Floor.gltf',
  propLightSmall: 'Props/Prop_Light_Small.gltf',
  propLightWide: 'Props/Prop_Light_Wide.gltf',
  propPipeHolder: 'Props/Prop_PipeHolder.gltf',
  propRail4: 'Props/Prop_Rail_4.gltf',
  propRailRoundBig: 'Props/Prop_Rail_Round_Big.gltf',
  propVentBig: 'Props/Prop_Vent_Big.gltf',
  propVentWide: 'Props/Prop_Vent_Wide.gltf',
});

export const ESSENTIALS_SCIFI_FILES = Object.freeze({
  // Animated mechanical units (used strictly as environmental fixtures, not gameplay enemies)
  mechEyeDrone: 'Enemy_EyeDrone.gltf',
  mechQuadShell: 'Enemy_QuadShell.gltf',
  mechTrilobite: 'Enemy_Trilobite.gltf',
  mechChest: 'Prop_Chest.gltf',

  // Control / laboratory furnishings & sci-fi props
  deskL: 'Prop_Desk_L.gltf',
  deskMedium: 'Prop_Desk_Medium.gltf',
  deskSmall: 'Prop_Desk_Small.gltf',
  chair: 'Prop_Chair.gltf',
  locker: 'Prop_Locker.gltf',
  shelvesWideTall: 'Prop_Shelves_WideTall.gltf',
  shelvesThinTall: 'Prop_Shelves_ThinTall.gltf',
  shelvesWideShort: 'Prop_Shelves_WideShort.gltf',
  satelliteDish: 'Prop_SatelliteDish.gltf',
  crateTarp: 'Prop_Crate_Tarp.gltf',
  crateTarpLarge: 'Prop_Crate_Tarp_Large.gltf',
  crate: 'Prop_Crate.gltf',
  barrel1: 'Prop_Barrel1.gltf',
  barrel2Closed: 'Prop_Barrel2_Closed.gltf',
  healthPack: 'Prop_HealthPack.gltf',
  healthTube: 'Prop_HealthPack_Tube.gltf',
  keyCard: 'Prop_KeyCard.gltf',
});

export const ULTIMATE_SCIFI_FILES = Object.freeze({
  column1: 'Column_1',
  column2: 'Column_2',
  column3: 'Column_3',
  columnSlim: 'Column_Slim',
  wall1: 'Wall_1',
  wall3: 'Wall_3',
  wall5: 'Wall_5',
  wallWindowA: 'Window_Wall_SideA',
  wallDoorDoubleA: 'DoorDouble_Wall_SideA',
  doorDouble: 'Door_Double',
  staircase: 'Staircase',
  floorBasic2: 'FloorTile_Basic2',
  roofPipes1: 'RoofTile_Pipes1',
  roofVents: 'RoofTile_Vents',
  pod: 'Props_Pod',
  teleporter1: 'Props_Teleporter_1',
  teleporter2: 'Props_Teleporter_2',
  computer: 'Props_Computer',
  computerSmall: 'Props_ComputerSmall',
  laser: 'Props_Laser',
  vessel: 'Props_Vessel',
  vesselTall: 'Props_Vessel_Tall',
  statue: 'Props_Statue',
  crate: 'Props_Crate',
  containerFull: 'Props_ContainerFull',
  pipes: 'Pipes',
});
