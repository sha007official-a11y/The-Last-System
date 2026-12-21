/**
 * Base URL for the extracted Quaternius Downtown City MegaKit glTF assets.
 */
import { resolveAssetUrl } from './assetUrl.js';

export const CITY_GLTF_BASE_PATH = resolveAssetUrl('/assets/city-megakit/Exports/glTF (Godot)/');

/**
 * Curated catalog of city glTF asset keys used by THE LAST SYSTEM.
 * Keeps asset paths organized and avoids loading unused kit pieces.
 */
export const CITY_ASSETS = Object.freeze({
  // Complete landmark buildings (no duplicates placed)
  buildingLarge: 'Building_Large_2.gltf',
  buildingMedium: 'Building_Medium_2_001.gltf',
  buildingSmall: 'Building_Small_1.gltf',

  // Modular roads & intersections
  street4Way: 'Street_4WayIntersection.gltf',
  street4Lane: 'Street_4Lane.gltf',

  // Sidewalks & plaza paving
  sidewalkNoCurb: 'Sidewalk_NoCurb_3m.gltf',
  sidewalkPlanter: 'Sidewalk_Planter.gltf',

  // Street furniture & environmental props
  propPlanter: 'Prop_Planter_Single.gltf',
  propBollard: 'Prop_Bollard.gltf',
  propManhole: 'Prop_ManholeCover.gltf',
  propDrain: 'Prop_Drain.gltf',

  // Plaza dais structures
  entranceConcrete2x2: 'Entrance_Concrete_2x2.gltf',
  stairsConcrete: 'Stairs_Entrance_Concrete.gltf',
});
