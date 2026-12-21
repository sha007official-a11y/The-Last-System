/**
 * Curated asset catalog for the Ancient Temple Civilization (Mission 04: THE HIDDEN TRUTH).
 * Reuses locally verified architecture, stonework, masonry, and boulders from existing packs
 * with unified dark-stone / muted-bronze material re-theming and shared texture downscaling.
 */
import { resolveAssetUrl } from './assetUrl.js';

export const TEMPLE_MEGA_GLTF_BASE_PATH = resolveAssetUrl('/assets/dungeon/scifi-megakit/glTF/');
export const TEMPLE_MEGA_TEX_BASE_PATH = resolveAssetUrl('/assets/dungeon/scifi-megakit/Textures/');
export const TEMPLE_CITY_GLTF_BASE_PATH = resolveAssetUrl('/assets/city-megakit/Exports/glTF (Godot)/');
export const TEMPLE_ROCKS_BASE_PATH = resolveAssetUrl('/assets/nature/rocks/');
export const TEMPLE_ROCK_TEXTURE_URL = resolveAssetUrl('/assets/nature/rocks/Rocks.png');

export const TEMPLE_MEGA_FILES = Object.freeze({
  // Ancient stone-rethemed paving & steps (4x4m grid)
  platformDark: 'Platforms/Platform_DarkPlates.gltf',
  platformSquares: 'Platforms/Platform_Squares.gltf',
  platform3Plates: 'Platforms/Platform_3Plates.gltf',
  platformRound: 'Platforms/Platform_Round1.gltf',
  stairs4Wide: 'Platforms/Platform_Stairs_4Wide.gltf',
  stairs4WideTall: 'Platforms/Platform_Stairs_4WideTall.gltf',

  // Monumental doors, broken walls, & colonnade pillars
  doorFrameSquareTall: 'Platforms/Door_Frame_SquareTall.gltf',
  doorFrameA: 'Platforms/Door_Frame_A.gltf',
  wallBroken: 'Walls/WallAstra_Straight_Broken.gltf',
  wallBandBroken: 'Walls/WallBand_Straight_Broken.gltf',
  wallDivided: 'Walls/WallAstra_Straight_Divided.gltf',
  wallAstra: 'Walls/WallAstra_Straight.gltf',
  topAstra: 'Walls/TopAstra_Straight.gltf',
  columnLarge: 'Columns/Column_Large_Straight.gltf',
  columnHollow: 'Columns/Column_Hollow.gltf',
  columnRound: 'Columns/Column_Round.gltf',
  columnAstra: 'Columns/Column_Astra.gltf',
  columnSupport: 'Columns/Column_MetalSupport.gltf',
});

export const TEMPLE_MASONRY_FILES = Object.freeze({
  brickWallShort: 'Brick_Plain_1.gltf',
  brickWallTall: 'Brick_Plain_3.gltf',
  brickPillarBottom: 'Brick_CornerColumn_Bottom.gltf',
  brickPillarCenter: 'Brick_CornerColumn_Center.gltf',
  brickPillarTop: 'Brick_CornerColumn_Top.gltf',
  brickTopTrim: 'Brick_TopTrim.gltf',
  entrancePlinth: 'Entrance_Concrete_2x2.gltf',
  stairsConcrete: 'Stairs_Entrance_Concrete.gltf',
  slateRoofCenter: 'Roof_Slate_Center.gltf',
  slateRoofCorner: 'Roof_Slate_Corner.gltf',
});

export const TEMPLE_ROCK_FILES = Object.freeze({
  rock1: 'Rock_1.fbx',
  rock2: 'Rock_2.fbx',
  rock3: 'Rock_3.fbx',
  rock4: 'Rock_4.fbx',
  rock5: 'Rock_5.fbx',
});
