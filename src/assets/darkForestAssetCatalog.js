/**
 * Curated asset catalog for the Dark Forest world (Mission 03 destination setup).
 * Reuses locally verified glTF/FBX models across Nature, Nature Rocks, Downtown City ruins,
 * and Ancient Sanctum stonework while keeping VRAM light via instancing and texture downscaling.
 */
import { resolveAssetUrl } from './assetUrl.js';

export const DARK_FOREST_NATURE_BASE_PATH = resolveAssetUrl('/assets/nature/');
export const DARK_FOREST_ROCKS_BASE_PATH = resolveAssetUrl('/assets/nature/rocks/');
export const DARK_FOREST_CITY_BASE_PATH = resolveAssetUrl('/assets/city-megakit/Exports/glTF (Godot)/');
export const DARK_FOREST_RUINS_GLTF_BASE_PATH = resolveAssetUrl('/assets/dungeon/scifi-megakit/glTF/');
export const DARK_FOREST_RUINS_TEX_BASE_PATH = resolveAssetUrl('/assets/dungeon/scifi-megakit/Textures/');

export const DARK_FOREST_NATURE_FILES = Object.freeze({
  birchTree1: 'BirchTree_1.gltf',
  birchTree2: 'BirchTree_2.gltf',
  birchTree3: 'BirchTree_3.gltf',
  birchTree4: 'BirchTree_4.gltf',
  birchTree5: 'BirchTree_5.gltf',
  mapleTree1: 'MapleTree_1.gltf',
  mapleTree2: 'MapleTree_2.gltf',
  mapleTree3: 'MapleTree_3.gltf',
  mapleTree4: 'MapleTree_4.gltf',
  mapleTree5: 'MapleTree_5.gltf',
  deadTree1: 'DeadTree_1.gltf',
  deadTree2: 'DeadTree_2.gltf',
  deadTree3: 'DeadTree_3.gltf',
  deadTree4: 'DeadTree_4.gltf',
  deadTree5: 'DeadTree_5.gltf',
  deadTree6: 'DeadTree_6.gltf',
  bush: 'Bush.gltf',
  bushLarge: 'Bush_Large.gltf',
  bushSmall: 'Bush_Small.gltf',
  bushFlowers: 'Bush_Flowers.gltf',
  bushSmallFlowers: 'Bush_Small_Flowers.gltf',
  grassLarge: 'Grass_Large.gltf',
  grassLargeExtruded: 'Grass_Large_Extruded.gltf',
  grassSmall: 'Grass_Small.gltf',
  flowerClump3: 'Flower_3_Clump.gltf',
  flowerClump4: 'Flower_4_Clump.gltf',
});

export const DARK_FOREST_ROCK_FILES = Object.freeze({
  rock1: 'Rock_1.fbx',
  rock2: 'Rock_2.fbx',
  rock3: 'Rock_3.fbx',
  rock4: 'Rock_4.fbx',
  rock5: 'Rock_5.fbx',
});

export const DARK_FOREST_ROCK_TEXTURE_URL = resolveAssetUrl('/assets/nature/rocks/Rocks.png');

export const DARK_FOREST_VILLAGE_FILES = Object.freeze({
  abandonedCottage: 'Building_Small_1.gltf',
  brickWallShort: 'Brick_Plain_1.gltf',
  brickWallTall: 'Brick_Plain_3.gltf',
  brickPillarBottom: 'Brick_CornerColumn_Bottom.gltf',
  brickPillarCenter: 'Brick_CornerColumn_Center.gltf',
  brickPillarTop: 'Brick_CornerColumn_Top.gltf',
  brickTopTrim: 'Brick_TopTrim.gltf',
  woodDoorFrame: 'DoorFrame_Wooden.gltf',
  metalDoorFrame: 'DoorFrame_Metal_Single.gltf',
  slateRoofCenter: 'Roof_Slate_Center.gltf',
  slateRoofCorner: 'Roof_Slate_Corner.gltf',
  brokenRoadSlab: 'Street_Asphalt_6x6.gltf',
  brokenCurb: 'Sidewalk_NoCurb_3m.gltf',
});

export const DARK_FOREST_RUIN_FILES = Object.freeze({
  columnHollow: 'Columns/Column_Hollow.gltf',
  columnRound: 'Columns/Column_Round.gltf',
  columnLarge: 'Columns/Column_Large_Straight.gltf',
  wallBroken: 'Walls/WallAstra_Straight_Broken.gltf',
  roundDais: 'Platforms/Platform_Round1.gltf',
});
