import { resolveAssetUrl } from '../assets/assetUrl.js';

export const MissionStatus = Object.freeze({
  LOCKED: 'LOCKED',
  AVAILABLE: 'AVAILABLE',
  ACTIVE: 'ACTIVE',
  COMPLETED: 'COMPLETED',
  FAILED: 'FAILED',
});

/**
 * Authoritative four Python code-fragment rewards (Missions 01-04).
 * Mission 05 awards NO fifth fragment — it unlocks the Final Code Assembly challenge
 * once Malakor is defeated and all four fragments below are collected.
 */
export const MISSION_CODE_FRAGMENTS = Object.freeze({
  'mission-01': Object.freeze({
    id: 'fragment-01',
    number: 1,
    missionId: 'mission-01',
    name: 'Fragment 1 – Player Details',
    shortLabel: 'FRAGMENT 1 · PLAYER DETAILS',
    challengeTitle: 'Voting Eligibility',
    concept: 'If-Else',
    code: 'name = input()\nprint("Welcome", name)',
  }),
  'mission-02': Object.freeze({
    id: 'fragment-02',
    number: 2,
    missionId: 'mission-02',
    name: 'Fragment 2 – Mission Verification',
    shortLabel: 'FRAGMENT 2 · MISSION VERIFICATION',
    challengeTitle: 'Multiplication Table',
    concept: 'For Loop',
    code: 'mission = int(input())\n\nif mission >= 1:\n    print("Mission Verified")\nelse:\n    print("Invalid Mission")',
  }),
  'mission-03': Object.freeze({
    id: 'fragment-03',
    number: 3,
    missionId: 'mission-03',
    name: 'Fragment 3 – Energy Calculation',
    shortLabel: 'FRAGMENT 3 · ENERGY CALCULATION',
    challengeTitle: 'Highest Score Finder',
    concept: 'Lists',
    code: 'energy = [20, 30, 40, 10]\n\ntotal_energy = sum(energy)\n\nprint(total_energy)',
  }),
  'mission-04': Object.freeze({
    id: 'fragment-04',
    number: 4,
    missionId: 'mission-04',
    name: 'Fragment 4 – Portal Shutdown',
    shortLabel: 'FRAGMENT 4 · PORTAL SHUTDOWN',
    challengeTitle: 'Missing Number',
    concept: 'For Loop + List',
    code: 'if total_energy >= 100:\n    print("Portal Shutdown")\nelse:\n    print("Portal Active")',
  }),
});

export const REQUIRED_FRAGMENT_MISSION_IDS = Object.freeze([
  'mission-01',
  'mission-02',
  'mission-03',
  'mission-04',
]);

export const OBSOLETE_PLACEHOLDER_FRAGMENTS = Object.freeze(
  new Set(['INITIALIZE', 'VALIDATE', 'EXECUTE', 'CONNECT', 'RESTORE'])
);

export function getCanonicalFragment(missionId) {
  return MISSION_CODE_FRAGMENTS[missionId] || null;
}

export function getOrderedCanonicalFragments() {
  return REQUIRED_FRAGMENT_MISSION_IDS.map((mid) => MISSION_CODE_FRAGMENTS[mid]);
}

export function isValidFragmentPayload(missionId, payload) {
  const canonical = MISSION_CODE_FRAGMENTS[missionId];
  if (!canonical || typeof payload !== 'string') return false;
  if (OBSOLETE_PLACEHOLDER_FRAGMENTS.has(payload.trim())) return false;
  return payload === canonical.code;
}

/**
 * Authoritative five-mission campaign catalog for THE LAST SYSTEM UI.
 * Kept cleanly decoupled from Three.js gameplay modules.
 * Mission stories, objectives, and initial unlock order are fixed here;
 * runtime unlock/completion persistence is managed by MissionProgressStore.
 */
export const CAMPAIGN_MISSIONS = Object.freeze([
  Object.freeze({
    id: 'mission-01',
    number: '01',
    label: 'MISSION 01',
    title: 'CITY UNDER ATTACK',
    fragmentLabel: MISSION_CODE_FRAGMENTS['mission-01'].shortLabel,
    codeFragment: MISSION_CODE_FRAGMENTS['mission-01'].code,
    nextMissionId: 'mission-02',
    worldId: 'city',
    hasRewardHook: true,
    rewardPayload: null,
    description:
      'Defend the city from the sudden monster invasion. Protect civilians and defeat the invasion leader.',
    status: MissionStatus.AVAILABLE,
    posterImage: resolveAssetUrl('/assets/images/missions/mission-01-city-invasion.png'),
    briefingImage: resolveAssetUrl('/assets/images/hero-poster.jpg'),
    imagePosition: '50% 42%',
    briefingPosition: '52% 28%',
    artVariant: 'city-breach',
    briefing: Object.freeze({
      story:
        'A mysterious Magic Gate has appeared in the city. Monsters are emerging and civilians are in danger. Join the supporting gang members, defend the city and defeat the invasion leader.',
      objectives: Object.freeze([
        'Defend the city.',
        'Survive the monster waves.',
        'Protect civilians.',
        'Defeat the invasion leader.',
      ]),
    }),
  }),
  Object.freeze({
    id: 'mission-02',
    number: '02',
    label: 'MISSION 02',
    title: 'ENTER THE DUNGEON',
    fragmentLabel: MISSION_CODE_FRAGMENTS['mission-02'].shortLabel,
    codeFragment: MISSION_CODE_FRAGMENTS['mission-02'].code,
    nextMissionId: 'mission-03',
    worldId: 'city',
    hasRewardHook: true,
    rewardPayload: null,
    description: 'Enter the mysterious Magic Gate and discover the dungeon beyond.',
    status: MissionStatus.LOCKED,
    posterImage: resolveAssetUrl('/assets/images/missions/mission-02-magic-gate.png'),
    briefingImage: resolveAssetUrl('/assets/images/missions/mission-02-magic-gate.png'),
    imagePosition: '50% 38%',
    briefingPosition: '50% 34%',
    artVariant: 'magic-gate',
    briefing: Object.freeze({
      story:
        'After defending the city from the monster invasion, the Hero traces the abyssal breach through the Magic Gate into a vast subterranean dungeon. Fight through its corridors, ruined chambers, and Sanctum Wardens to defeat the Arcane Guardian and unlock the portal beyond.',
      objectives: Object.freeze([
        'Approach and enter the Magic Gate.',
        'Battle through the dungeon corridors, ruined junctions, and Underhalls.',
        'Defeat the Arcane Guardian boss at the deepest sanctum.',
        'Step through the far-end Portal Gate into the Dark Forest.',
      ]),
    }),
  }),
  Object.freeze({
    id: 'mission-03',
    number: '03',
    label: 'MISSION 03',
    title: 'THE DARK FOREST',
    fragmentLabel: MISSION_CODE_FRAGMENTS['mission-03'].shortLabel,
    codeFragment: MISSION_CODE_FRAGMENTS['mission-03'].code,
    nextMissionId: 'mission-04',
    worldId: 'darkForest',
    hasRewardHook: true,
    rewardPayload: null,
    description:
      'Explore the cursed open-world Dark Forest, push through its ruined village and ancient glades, and confront the forest overlord.',
    status: MissionStatus.LOCKED,
    posterImage: resolveAssetUrl('/assets/images/missions/mission-03-deeper-dungeon.png'),
    briefingImage: resolveAssetUrl('/assets/images/missions/mission-03-deeper-dungeon.png'),
    imagePosition: '50% 40%',
    briefingPosition: '50% 36%',
    artVariant: 'abyss-ruins',
    briefing: Object.freeze({
      story:
        'Beyond the dungeon portal lies a sprawling, blighted Dark Forest where dead trees surround an abandoned village and shattered stone ruins. Explore the open world and prepare to face the forces lurking within.',
      objectives: Object.freeze([
        'Explore the forest entrance.',
        'Clear the first enemy territory.',
        'Reach and investigate the abandoned village.',
        'Defeat enemies guarding the ancient ruins.',
        'Explore the deepest forest area.',
        'Find and defeat the final forest boss.',
      ]),
    }),
  }),
  Object.freeze({
    id: 'mission-04',
    number: '04',
    label: 'MISSION 04',
    title: 'THE HIDDEN TRUTH',
    fragmentLabel: MISSION_CODE_FRAGMENTS['mission-04'].shortLabel,
    codeFragment: MISSION_CODE_FRAGMENTS['mission-04'].code,
    nextMissionId: 'mission-05',
    worldId: 'ancientTemple',
    hasRewardHook: true,
    rewardPayload: null,
    description: 'Discover the truth behind the Gate and the mysterious system.',
    status: MissionStatus.LOCKED,
    posterImage: resolveAssetUrl('/assets/images/missions/mission-04-secret-chamber.png'),
    imagePosition: '50% 36%',
    artVariant: 'system-cipher',
    briefing: Object.freeze({
      story:
        'Beyond the Dark Forest lies the buried seat of an ancient civilization predating humanity. Broken stone bridges span sunken chasms toward a weathered temple whose carved seals echo the exact architecture of THE LAST SYSTEM.',
      objectives: Object.freeze([
        'Enter the ancient civilization.',
        'Investigate the outer ruins.',
        'Defeat the guardians.',
        'Discover clues in the temple.',
        'Reach the hidden central chamber.',
        'Survive the final enemy encounter.',
        'Defeat the Mission 4 boss.',
      ]),
    }),
  }),
  Object.freeze({
    id: 'mission-05',
    number: '05',
    label: 'MISSION 05',
    title: 'FINAL CONFRONTATION',
    fragmentLabel: 'FINAL ASSEMBLY',
    codeFragment: null,
    nextMissionId: null,
    worldId: 'fortress',
    hasRewardHook: false,
    rewardPayload: null,
    description: 'Storm the corrupted Royal Fortress across six battle sectors and defeat Malakor, the Ashen King.',
    status: MissionStatus.LOCKED,
    posterImage: resolveAssetUrl('/assets/images/missions/mission-05-null-architect.png'),
    imagePosition: '50% 34%',
    artVariant: 'violet-eclipse',
  }),
]);
