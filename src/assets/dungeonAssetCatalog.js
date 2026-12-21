/**
 * Curated asset catalog for Dungeon Environment Phase 2 (Modular SciFi MegaKit [Standard]).
 * Keeps active texture & polygon footprint lightweight for Intel integrated graphics.
 */
import { resolveAssetUrl } from './assetUrl.js';

export const DUNGEON_GLTF_BASE_PATH = resolveAssetUrl('/assets/dungeon/scifi-megakit/glTF/');
export const DUNGEON_TEXTURES_BASE_PATH = resolveAssetUrl('/assets/dungeon/scifi-megakit/Textures/');

export const DUNGEON_ASSET_FILES = {
  // Floor & Platform Tiles (4x4 m modular grid)
  platformDark: 'Platforms/Platform_DarkPlates.gltf',
  platformSquares: 'Platforms/Platform_Squares.gltf',
  platform3Plates: 'Platforms/Platform_3Plates.gltf',
  platformMetal2: 'Platforms/Platform_Metal2.gltf',
  platformRound: 'Platforms/Platform_Round1.gltf',
  platformWindowWide: 'Platforms/Platform_Window_Wide.gltf',

  // Stairs & Ramps
  stairs2: 'Platforms/Platform_Stairs_2.gltf',
  stairs4Wide: 'Platforms/Platform_Stairs_4Wide.gltf',
  stairs4WideTall: 'Platforms/Platform_Stairs_4WideTall.gltf',

  // Doors & Frames
  doorFrameA: 'Platforms/Door_Frame_A.gltf',
  doorFrameSquare: 'Platforms/Door_Frame_Square.gltf',
  doorFrameSquareTall: 'Platforms/Door_Frame_SquareTall.gltf',
  doorDarkMetal: 'Platforms/Door_DarkMetal.gltf',
  doorSimple: 'Platforms/Door_Simple.gltf',

  // Modular Walls & Upper Trims
  wallAstra: 'Walls/WallAstra_Straight.gltf',
  wallAstraBroken: 'Walls/WallAstra_Straight_Broken.gltf',
  wallAstraDivided: 'Walls/WallAstra_Straight_Divided.gltf',
  wallWindow: 'Walls/WallWindow_Straight.gltf',
  wallBandBroken: 'Walls/WallBand_Straight_Broken.gltf',
  topCables: 'Walls/TopCables_Straight.gltf',
  topCablesHanging: 'Walls/TopCables_Straight_Hanging.gltf',
  topAstra: 'Walls/TopAstra_Straight.gltf',
  topWindow: 'Walls/TopWindow_Straight.gltf',

  // Columns & Ceiling Beams
  columnLarge: 'Columns/Column_Large_Straight.gltf',
  columnHollow: 'Columns/Column_Hollow.gltf',
  columnRound: 'Columns/Column_Round.gltf',
  columnAstra: 'Columns/Column_Astra.gltf',
  columnSupport: 'Columns/Column_MetalSupport.gltf',

  // Ancient Alien Sanctum & Exploration Props
  propChest: 'Props/Prop_Chest.gltf',
  propAccessPoint: 'Props/Prop_AccessPoint.gltf',
  propComputer: 'Props/Prop_Computer.gltf',
  propCrate3: 'Props/Prop_Crate3.gltf',
  propCrate4: 'Props/Prop_Crate4.gltf',
  propBarrel: 'Props/Prop_Barrel_Large.gltf',
  propLightFloor: 'Props/Prop_Light_Floor.gltf',
  propLightSmall: 'Props/Prop_Light_Small.gltf',
  propLightWide: 'Props/Prop_Light_Wide.gltf',
  propRail4: 'Props/Prop_Rail_4.gltf',
  propFanSmall: 'Props/Prop_Fan_Small.gltf',
};
