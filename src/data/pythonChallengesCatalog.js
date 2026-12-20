import {
  MISSION_CODE_FRAGMENTS,
  OBSOLETE_PLACEHOLDER_FRAGMENTS,
  getOrderedCanonicalFragments,
} from './missionsCatalog.js';

/**
 * Python Coding Challenge Catalog for Manual Equipment Evolution.
 * Includes:
 *  - One-line Python program
 *  - Complete a missing line of code
 *  - Find and correct a syntax error
 * Every challenge has visible + hidden test cases (never passable via hardcoded print output alone).
 */

export const PYTHON_UPGRADE_CHALLENGES = Object.freeze({
  sword_t2: Object.freeze({
    id: 'sword_t2',
    title: 'Calculate the Upgrade Bonus',
    challengeType: 'Write a One-Line Python Program',
    description:
      'Forge calibration requires printing the combined energy resonance of 10 and 20 using a Python arithmetic expression.',
    starterCode: '# Write one Python line to print the sum of 10 and 20\n',
    hint: 'Use print(10 + 20) so Python computes the addition directly rather than printing a literal number.',
    displayInput: 'None (Expression: 10 + 20)',
    displayExpected: '30',
    testCases: Object.freeze([
      Object.freeze({
        label: 'Example: Print sum of 10 + 20',
        hidden: false,
        preamble: '',
        expectedOutput: '30',
        requireBinaryAddOp: true,
      }),
      Object.freeze({
        label: 'Hidden Validation: Expression check',
        hidden: true,
        preamble: '',
        expectedOutput: '30',
        requireBinaryAddOp: true,
      }),
    ]),
  }),

  sword_t3: Object.freeze({
    id: 'sword_t3',
    title: 'Compute Tempered Attack Power',
    challengeType: 'Complete a Missing Line',
    description:
      'Variables `base_atk` and `crystal` are preloaded. Complete the missing calculation line so `total` equals `base_atk + crystal * 2` and print `total`.',
    starterCode: 'total = 0  # Replace with: total = base_atk + crystal * 2\nprint(total)\n',
    hint: 'Multiply `crystal` by 2, add `base_atk`, assign to `total`, then call `print(total)`.',
    displayInput: 'base_atk = 18, crystal = 5',
    displayExpected: '28',
    testCases: Object.freeze([
      Object.freeze({
        label: 'Example: base_atk=18, crystal=5',
        hidden: false,
        preamble: 'base_atk = 18\ncrystal = 5\n',
        expectedOutput: '28',
      }),
      Object.freeze({
        label: 'Hidden Test 1: base_atk=35, crystal=12',
        hidden: true,
        preamble: 'base_atk = 35\ncrystal = 12\n',
        expectedOutput: '59',
      }),
      Object.freeze({
        label: 'Hidden Test 2: base_atk=50, crystal=9',
        hidden: true,
        preamble: 'base_atk = 50\ncrystal = 9\n',
        expectedOutput: '68',
      }),
    ]),
  }),

  sword_t4: Object.freeze({
    id: 'sword_t4',
    title: 'Fix the Resonance Loop Syntax',
    challengeType: 'Fix a Syntax Error',
    description:
      'The obsidian tempering loop has a Python syntax error (`:` missing after `for`, plus indentation). Repair it so it sums `charge * 3` for `i` in `range(cycles)` and prints the total.',
    starterCode:
      'total = 0\nfor i in range(cycles)\n  total += charge\nprint(total)\n',
    hint: 'Add a colon `:` at the end of `for i in range(cycles):` and multiply `charge * 3` inside the indented loop body.',
    displayInput: 'cycles = 3, charge = 4',
    displayExpected: '36',
    testCases: Object.freeze([
      Object.freeze({
        label: 'Example: cycles=3, charge=4',
        hidden: false,
        preamble: 'cycles = 3\ncharge = 4\n',
        expectedOutput: '36',
      }),
      Object.freeze({
        label: 'Hidden Test 1: cycles=4, charge=7',
        hidden: true,
        preamble: 'cycles = 4\ncharge = 7\n',
        expectedOutput: '84',
      }),
      Object.freeze({
        label: 'Hidden Test 2: cycles=5, charge=6',
        hidden: true,
        preamble: 'cycles = 5\ncharge = 6\n',
        expectedOutput: '90',
      }),
    ]),
  }),

  sword_t5: Object.freeze({
    id: 'sword_t5',
    title: 'Sovereign Blade Surge Formula',
    challengeType: 'Complete a Missing Line',
    description:
      'Given list `shards`, sum all elements above `5` and multiply by `2`, then print the final legendary resonance value.',
    starterCode:
      'bonus = 0\nfor s in shards:\n    # Add s to bonus if s > 5\nprint(bonus * 2)\n',
    hint: 'Inside the `for` loop write:\n    if s > 5:\n        bonus += s',
    displayInput: 'shards = [3, 6, 8, 2]',
    displayExpected: '28',
    testCases: Object.freeze([
      Object.freeze({
        label: 'Example: shards=[3, 6, 8, 2]',
        hidden: false,
        preamble: 'shards = [3, 6, 8, 2]\n',
        expectedOutput: '28',
      }),
      Object.freeze({
        label: 'Hidden Test 1: shards=[5, 7, 10, 4]',
        hidden: true,
        preamble: 'shards = [5, 7, 10, 4]\n',
        expectedOutput: '34',
      }),
      Object.freeze({
        label: 'Hidden Test 2: shards=[9, 12, 1]',
        hidden: true,
        preamble: 'shards = [9, 12, 1]\n',
        expectedOutput: '42',
      }),
    ]),
  }),

  armour_t2: Object.freeze({
    id: 'armour_t2',
    title: 'Repair Armour Calibration Syntax',
    challengeType: 'Fix a Syntax Error',
    description:
      'This armour calibration script fails due to a Python syntax error (`def` / missing parenthesis or comma). Fix the code so it prints `base_def + plate_bonus`.',
    starterCode:
      'shield = base_def + plate_bonus\nprint("DEF:" shield)\n',
    hint: 'Separate arguments inside `print("DEF:", shield)` with a comma (or print `shield` directly — note the test checks the numeric output, e.g. `print(base_def + plate_bonus)`).',
    displayInput: 'base_def = 6, plate_bonus = 8',
    displayExpected: '14',
    testCases: Object.freeze([
      Object.freeze({
        label: 'Example: base_def=6, plate_bonus=8',
        hidden: false,
        preamble: 'base_def = 6\nplate_bonus = 8\n',
        expectedOutput: '14',
        matchNumericLine: true,
      }),
      Object.freeze({
        label: 'Hidden Test 1: base_def=10, plate_bonus=15',
        hidden: true,
        preamble: 'base_def = 10\nplate_bonus = 15\n',
        expectedOutput: '25',
        matchNumericLine: true,
      }),
      Object.freeze({
        label: 'Hidden Test 2: base_def=12, plate_bonus=20',
        hidden: true,
        preamble: 'base_def = 12\nplate_bonus = 20\n',
        expectedOutput: '32',
        matchNumericLine: true,
      }),
    ]),
  }),

  armour_t3: Object.freeze({
    id: 'armour_t3',
    title: 'Guard Mitigation Clamp',
    challengeType: 'Complete a Missing Line',
    description:
      'Given `incoming` damage and `armor` rating, compute `taken = incoming - armor`, ensure `taken` is at least `1` when below `1`, and print `taken`.',
    starterCode:
      'taken = incoming - armor\n# Clamp taken so it is never less than 1\nprint(taken)\n',
    hint: 'Add `if taken < 1:` followed by `    taken = 1` (or `taken = max(1, incoming - armor)`).',
    displayInput: 'incoming = 12, armor = 20',
    displayExpected: '1',
    testCases: Object.freeze([
      Object.freeze({
        label: 'Example: incoming=12, armor=20',
        hidden: false,
        preamble: 'incoming = 12\narmor = 20\n',
        expectedOutput: '1',
      }),
      Object.freeze({
        label: 'Hidden Test 1: incoming=45, armor=24',
        hidden: true,
        preamble: 'incoming = 45\narmor = 24\n',
        expectedOutput: '21',
      }),
      Object.freeze({
        label: 'Hidden Test 2: incoming=18, armor=18',
        hidden: true,
        preamble: 'incoming = 18\narmor = 18\n',
        expectedOutput: '1',
      }),
    ]),
  }),

  armour_t4: Object.freeze({
    id: 'armour_t4',
    title: 'Fix Obsidian Ward Condition',
    challengeType: 'Fix a Syntax Error',
    description:
      'The ward check uses assignment `=` instead of `==` and omits a colon. Fix the syntax so enraged hits (`enraged == 1`) subtract `ward` twice (`dmg = hit - ward * 2`), otherwise subtract once (`dmg = hit - ward`), clamped at `1`.',
    starterCode:
      'if enraged = 1\n  dmg = hit - ward * 2\nelse\n  dmg = hit - ward\nif dmg < 1:\n  dmg = 1\nprint(dmg)\n',
    hint: 'Use `if enraged == 1:` and `else:` with colons!',
    displayInput: 'enraged = 1, hit = 50, ward = 12',
    displayExpected: '26',
    testCases: Object.freeze([
      Object.freeze({
        label: 'Example: enraged=1, hit=50, ward=12',
        hidden: false,
        preamble: 'enraged = 1\nhit = 50\nward = 12\n',
        expectedOutput: '26',
      }),
      Object.freeze({
        label: 'Hidden Test 1: enraged=0, hit=50, ward=12',
        hidden: true,
        preamble: 'enraged = 0\nhit = 50\nward = 12\n',
        expectedOutput: '38',
      }),
      Object.freeze({
        label: 'Hidden Test 2: enraged=1, hit=20, ward=15',
        hidden: true,
        preamble: 'enraged = 1\nhit = 20\nward = 15\n',
        expectedOutput: '1',
      }),
    ]),
  }),

  armour_t5: Object.freeze({
    id: 'armour_t5',
    title: 'Aurelia Plate Peak Defense',
    challengeType: 'Write a One-Line Python Program',
    description:
      'Given list `plates`, write Python code that prints the sum of `plates` plus `max(plates)`.',
    starterCode: '# Print sum(plates) + max(plates)\n',
    hint: 'Use `print(sum(plates) + max(plates))`.',
    displayInput: 'plates = [10, 14, 18]',
    displayExpected: '60',
    testCases: Object.freeze([
      Object.freeze({
        label: 'Example: plates=[10, 14, 18]',
        hidden: false,
        preamble: 'plates = [10, 14, 18]\n',
        expectedOutput: '60',
      }),
      Object.freeze({
        label: 'Hidden Test 1: plates=[8, 12, 20, 6]',
        hidden: true,
        preamble: 'plates = [8, 12, 20, 6]\n',
        expectedOutput: '66',
      }),
      Object.freeze({
        label: 'Hidden Test 2: plates=[15, 25]',
        hidden: true,
        preamble: 'plates = [15, 25]\n',
        expectedOutput: '65',
      }),
    ]),
  }),
});

/**
 * Separate buggy starter code for Mission 05's Final Code Assembly Challenge.
 * Original canonical fragments in `MISSION_CODE_FRAGMENTS` remain completely unmodified.
 */
export const FINAL_ASSEMBLY_BUGGY_STARTER_CODE = [
  '# Fragment 1 – Player Details',
  'name = input()',
  'print("Welcome" name)',
  '',
  '# Fragment 2 – Mission Verification',
  'mission = int(input())',
  '',
  'if mission >= 1',
  '    print("Mission Verified")',
  'else:',
  '    print("Invalid Mission")',
  '',
  '# Fragment 3 – Energy Calculation',
  'energy = [20, 30, 40, 10]',
  '',
  'total_energy = sum(energy)',
  '',
  'print(total_energy)',
  '',
  '# Fragment 4 – Portal Shutdown',
  'if total_energy > 100:',
  '    print("Portal Shutdown")',
  'else:',
  '    print("Portal Active")',
].join('\n');

/**
 * Authoritative Mission Gate Python Challenges (Missions 01-05).
 * Missions 01-04 each award their exact Python code fragment ONLY after all test cases pass.
 * Mission 05 awards NO fifth fragment — it is the Final Code Assembly Challenge unlocked
 * after defeating Malakor and collecting all four fragments.
 *
 * All five challenges execute natively through `src/python/PythonSandbox.js`:
 *  - Missions 1, 2, and 5 use controlled `stdin` buffers for `input()`.
 *  - Mission 4 supports standard Python `not in` syntax.
 */
const DEFAULT_MISSION_CHALLENGES = {
  'mission-01': {
    id: 'mission_01_voting_eligibility',
    missionId: 'mission-01',
    missionNumber: '01',
    concept: 'If-Else',
    rewardFragmentId: MISSION_CODE_FRAGMENTS['mission-01'].id,
    rewardFragmentName: MISSION_CODE_FRAGMENTS['mission-01'].name,
    codeFragment: MISSION_CODE_FRAGMENTS['mission-01'].code,
    title: 'MISSION 01 // VOTING ELIGIBILITY',
    challengeType: 'Debug · If-Else · Awards Fragment 1 – Player Details',
    description:
      'Debug the Python program below! It has 1 simple intentional error. It should read a person\'s age with `input()` and print `"Eligible to vote"` if `age` is 18 or older, otherwise `"Not eligible to vote"`. Fix the error and pass all test cases to unlock the portal and collect Fragment 1 – Player Details.',
    starterCode: [
      'age = int(input("Enter your age: "))',
      '',
      'if age > 18:',
      '    print("Eligible to vote")',
      'else:',
      '    print("Not eligible to vote")',
    ].join('\n'),
    hint: 'Check the boundary comparison on line 3: what happens when `age` is exactly `18`? (`>` vs `>=`).',
    displayInput: '20',
    displayExpected: 'Eligible to vote',
    testCases: [
      {
        label: 'Visible Case: age=20',
        hidden: false,
        stdin: '20\n',
        expectedOutput: 'Eligible to vote',
      },
      {
        label: 'Hidden Case 1: Underage check',
        hidden: true,
        stdin: '15\n',
        expectedOutput: 'Not eligible to vote',
      },
      {
        label: 'Hidden Case 2: Boundary check',
        hidden: true,
        stdin: '18\n',
        expectedOutput: 'Eligible to vote',
      },
    ],
  },
  'mission-02': {
    id: 'mission_02_multiplication_table',
    missionId: 'mission-02',
    missionNumber: '02',
    concept: 'For Loop',
    rewardFragmentId: MISSION_CODE_FRAGMENTS['mission-02'].id,
    rewardFragmentName: MISSION_CODE_FRAGMENTS['mission-02'].name,
    codeFragment: MISSION_CODE_FRAGMENTS['mission-02'].code,
    title: 'MISSION 02 // MULTIPLICATION TABLE',
    challengeType: 'Debug · For Loop · Awards Fragment 2 – Mission Verification',
    description:
      'Debug the Python program below! It has 2 simple intentional errors. It should read an integer `number` using `input()` and print its multiplication table from `1` to `10` in the format `number x i = result`. Fix both errors and pass all test cases to unlock the portal and collect Fragment 2 – Mission Verification.',
    starterCode: [
      'number = int(input())',
      '',
      'for i in range(1, 10):',
      '    print(number, "x", i, "=", number + i)',
    ].join('\n'),
    hint: 'Check the upper bound of `range(...)` so it includes `10`, and check the arithmetic operator used to compute the product.',
    displayInput: '5',
    displayExpected: '5 x 1 = 5 ... 5 x 10 = 50',
    testCases: [
      {
        label: 'Visible Case: number=5',
        hidden: false,
        stdin: '5\n',
        expectedOutput: [
          '5 x 1 = 5',
          '5 x 2 = 10',
          '5 x 3 = 15',
          '5 x 4 = 20',
          '5 x 5 = 25',
          '5 x 6 = 30',
          '5 x 7 = 35',
          '5 x 8 = 40',
          '5 x 9 = 45',
          '5 x 10 = 50',
        ].join('\n'),
      },
      {
        label: 'Hidden Case 1: Table check A',
        hidden: true,
        stdin: '3\n',
        expectedOutput: [
          '3 x 1 = 3',
          '3 x 2 = 6',
          '3 x 3 = 9',
          '3 x 4 = 12',
          '3 x 5 = 15',
          '3 x 6 = 18',
          '3 x 7 = 21',
          '3 x 8 = 24',
          '3 x 9 = 27',
          '3 x 10 = 30',
        ].join('\n'),
      },
      {
        label: 'Hidden Case 2: Table check B',
        hidden: true,
        stdin: '7\n',
        expectedOutput: [
          '7 x 1 = 7',
          '7 x 2 = 14',
          '7 x 3 = 21',
          '7 x 4 = 28',
          '7 x 5 = 35',
          '7 x 6 = 42',
          '7 x 7 = 49',
          '7 x 8 = 56',
          '7 x 9 = 63',
          '7 x 10 = 70',
        ].join('\n'),
      },
    ],
  },
  'mission-03': {
    id: 'mission_03_highest_score',
    missionId: 'mission-03',
    missionNumber: '03',
    concept: 'Lists',
    rewardFragmentId: MISSION_CODE_FRAGMENTS['mission-03'].id,
    rewardFragmentName: MISSION_CODE_FRAGMENTS['mission-03'].name,
    codeFragment: MISSION_CODE_FRAGMENTS['mission-03'].code,
    title: 'MISSION 03 // HIGHEST SCORE FINDER',
    challengeType: 'Debug · Lists · Awards Fragment 3 – Energy Calculation',
    description:
      'Debug the Python program below! It has 2 simple intentional errors. It reads space-separated scores using `input()` and should find and print the highest score. Fix both errors and pass all test cases to unlock the portal and collect Fragment 3 – Energy Calculation.',
    starterCode: [
      'scores = list(map(int, input().split()))',
      'highest_score = min(scores)',
      '',
      'print(high_score)',
    ].join('\n'),
    hint: 'Check which built-in function finds the maximum value in a list, and check the variable name passed to `print(...)`.',
    displayInput: '45 78 92 65 88',
    displayExpected: '92',
    testCases: [
      {
        label: 'Visible Case: 45 78 92 65 88',
        hidden: false,
        stdin: '45 78 92 65 88\n',
        expectedOutput: '92',
      },
      {
        label: 'Hidden Case 1: List maximum check A',
        hidden: true,
        stdin: '12 34 56 23\n',
        expectedOutput: '56',
      },
      {
        label: 'Hidden Case 2: List maximum check B',
        hidden: true,
        stdin: '100 81 99 77 105 64\n',
        expectedOutput: '105',
      },
    ],
  },
  'mission-04': {
    id: 'mission_04_missing_number',
    missionId: 'mission-04',
    missionNumber: '04',
    concept: 'For Loop + List',
    rewardFragmentId: MISSION_CODE_FRAGMENTS['mission-04'].id,
    rewardFragmentName: MISSION_CODE_FRAGMENTS['mission-04'].name,
    codeFragment: MISSION_CODE_FRAGMENTS['mission-04'].code,
    title: 'MISSION 04 // MISSING NUMBER',
    challengeType: 'Debug · For Loop + List · Awards Fragment 4 – Portal Shutdown',
    description:
      'Debug the Python program below! It has 3 simple intentional errors. It reads space-separated integers forming `1..n` with one missing number (where `n = len(numbers) + 1`). Fix all 3 errors so it works for any value of `n` and collects Fragment 4 – Portal Shutdown.',
    starterCode: [
      'numbers = list(map(int, input().split()))',
      'n = len(numbers) + 1',
      '',
      'for i in range(0, n + 1):',
      '    if i in numbers:',
      '        print(num)',
    ].join('\n'),
    hint: 'Check where `range(...)` should start (sequence starts at `1`), check the membership condition (`in` vs `not in`), and check the variable name inside `print(...)`.',
    displayInput: '1 2 3 5 6',
    displayExpected: '4',
    testCases: [
      {
        label: 'Visible Case: 1 2 3 5 6',
        hidden: false,
        stdin: '1 2 3 5 6\n',
        expectedOutput: '4',
      },
      {
        label: 'Hidden Case 1: Missing sequence check A (n=6)',
        hidden: true,
        stdin: '1 3 4 5 6\n',
        expectedOutput: '2',
      },
      {
        label: 'Hidden Case 2: Variable length check B (n=8)',
        hidden: true,
        stdin: '1 2 3 4 5 6 8\n',
        expectedOutput: '7',
      },
    ],
  },
  'mission-05': {
    id: 'mission_05_final_assembly',
    missionId: 'mission-05',
    missionNumber: '05',
    concept: 'Code Assembly & Debugging',
    rewardFragmentId: null,
    rewardFragmentName: null,
    codeFragment: null,
    isFinalAssemblyChallenge: true,
    requiresAllFragments: true,
    title: 'MISSION 05 // FINAL CODE ASSEMBLY',
    challengeType: 'Debug · Final Portal Shutdown · Fix 3 Bugs in Assembled Fragments',
    description:
      'Malakor has fallen! All four collected code fragments are preloaded in order (1 → 2 → 3 → 4) below. Fix the 3 simple intentional errors in the assembled program so it executes cleanly and shuts down the portal.',
    starterCode: FINAL_ASSEMBLY_BUGGY_STARTER_CODE,
    orderedFragments: getOrderedCanonicalFragments(),
    hint: 'Check each fragment carefully: a missing comma inside `print(...)` in Fragment 1, a missing colon on the `if` line in Fragment 2, and the boundary comparison (`>` vs `>=`) in Fragment 4.',
    displayInput: 'stdin: player name, then mission number',
    displayExpected: 'Validated through hidden test cases',
    testCases: [
      {
        label: 'Hidden Case 1: Valid mission shutdown check',
        hidden: true,
        stdin: 'Alex\n1\n',
        expectedOutput: 'Welcome Alex\nMission Verified\n100\nPortal Shutdown',
      },
      {
        label: 'Hidden Case 2: Invalid mission verification check',
        hidden: true,
        stdin: 'Maya\n0\n',
        expectedOutput: 'Welcome Maya\nInvalid Mission\n100\nPortal Shutdown',
      },
      {
        label: 'Hidden Case 3: Multi-mission shutdown check',
        hidden: true,
        stdin: 'Kai\n3\n',
        expectedOutput: 'Welcome Kai\nMission Verified\n100\nPortal Shutdown',
      },
    ],
  },
};

export const MISSION_PYTHON_CHALLENGES = { ...DEFAULT_MISSION_CHALLENGES };

/**
 * Retrieve the configured Python challenge for a mission ID (`mission-01` .. `mission-05`).
 * @param {string} missionId
 */
export function getMissionPythonChallenge(missionId) {
  return MISSION_PYTHON_CHALLENGES[missionId] || null;
}

/**
 * Verify that a mission challenge object actually contains configured prompt details
 * and non-empty executable test cases before allowing submission.
 * @param {object | null} challenge
 * @returns {boolean}
 */
export function isMissionChallengeConfigured(challenge) {
  return Boolean(
    challenge &&
      challenge.configured !== false &&
      !challenge.unavailable &&
      Array.isArray(challenge.testCases) &&
      challenge.testCases.length > 0
  );
}

/**
 * Verify that an equipment or HP upgrade Python challenge contains configured
 * prompt details and executable test cases before allowing submission.
 * @param {object | null} challenge
 * @returns {boolean}
 */
export function isUpgradeChallengeConfigured(challenge) {
  return isMissionChallengeConfigured(challenge);
}

/**
 * Supply or override final Python challenges & test cases at configuration time
 * without altering the editor, validation sandbox, or mission progression flow.
 * @param {Record<string, object>} overrides
 */
export function configureMissionPythonChallenges(overrides = {}) {
  for (const [missionId, spec] of Object.entries(overrides)) {
    if (!spec || typeof spec !== 'object') continue;
    const base = MISSION_PYTHON_CHALLENGES[missionId] || {};
    const canonical = MISSION_CODE_FRAGMENTS[missionId] || null;
    const nextSpec = { ...base, ...spec, missionId };

    // Never allow obsolete placeholder strings or a fifth Mission 05 fragment payload.
    if (missionId === 'mission-05') {
      nextSpec.codeFragment = null;
      nextSpec.rewardFragmentId = null;
      nextSpec.rewardFragmentName = null;
      nextSpec.isFinalAssemblyChallenge = true;
      nextSpec.requiresAllFragments = true;
      nextSpec.orderedFragments = getOrderedCanonicalFragments();
    } else if (
      canonical &&
      (typeof nextSpec.codeFragment !== 'string' ||
        OBSOLETE_PLACEHOLDER_FRAGMENTS.has(nextSpec.codeFragment.trim()))
    ) {
      nextSpec.codeFragment = canonical.code;
      nextSpec.rewardFragmentId = canonical.id;
      nextSpec.rewardFragmentName = canonical.name;
    }

    MISSION_PYTHON_CHALLENGES[missionId] = nextSpec;
  }
}

const HP_UPGRADE_OVERRIDES = new Map();

/**
 * Configure/override HP upgrade Python challenges for Hero (`male_ranger`) or Female Ranger (`female_ranger`).
 * @param {Record<string, object>} overrides Keyed by `${characterId}:${rank}` (e.g. `male_ranger:1`)
 */
export function configureHpUpgradeChallenges(overrides = {}) {
  for (const [key, spec] of Object.entries(overrides)) {
    if (spec && typeof spec === 'object') {
      HP_UPGRADE_OVERRIDES.set(key, spec);
    }
  }
}

/**
 * Retrieve the Python validation challenge for a character HP upgrade rank (1..6 -> up to 400 HP).
 * Every upgrade rank must genuinely execute and pass all visible & hidden test cases in PythonSandbox.
 * @param {'male_ranger' | 'female_ranger'} characterId
 * @param {number} nextRank
 */
export function getHpUpgradeChallenge(characterId, nextRank = 1) {
  const rank = Math.max(1, Math.min(6, Math.round(nextRank)));
  const overrideKey = `${characterId}:${rank}`;
  if (HP_UPGRADE_OVERRIDES.has(overrideKey)) {
    return HP_UPGRADE_OVERRIDES.get(overrideKey);
  }

  const isHero = characterId === 'male_ranger';
  const charLabel = isHero ? 'HERO (MALE RANGER)' : 'FEMALE RANGER';
  const targetHp = Math.min(400, 100 + rank * 50);
  const prevHp = Math.max(100, targetHp - 50);
  const bonus = 50;

  if (rank % 3 === 1) {
    return {
      id: `hp_upgrade_${characterId}_r${rank}`,
      characterId,
      rank,
      title: `${charLabel} // MAX HP TRAINING (RANK ${rank}/6)`,
      challengeType: 'HP Upgrade Validation · Complete Calculation',
      description: `Variables \`current_max\` and \`hp_gain\` are preloaded. Compute the upgraded maximum HP capped at \`400\` (\`new_max = min(400, current_max + hp_gain)\`) and print \`new_max\`.`,
      starterCode:
        '# Compute new_max = min(400, current_max + hp_gain)\nnew_max = current_max\nprint(new_max)\n',
      hint: 'Replace `new_max = current_max` with `new_max = min(400, current_max + hp_gain)`.',
      displayInput: `current_max = ${prevHp}, hp_gain = ${bonus}`,
      displayExpected: String(targetHp),
      testCases: [
        {
          label: `Character Tier Check: current_max=${prevHp}, hp_gain=${bonus}`,
          hidden: false,
          preamble: `current_max = ${prevHp}\nhp_gain = ${bonus}\n`,
          expectedOutput: String(targetHp),
        },
        {
          label: 'Hidden Cap Check 1: current_max=350, hp_gain=50',
          hidden: true,
          preamble: 'current_max = 350\nhp_gain = 50\n',
          expectedOutput: '400',
        },
        {
          label: 'Hidden Cap Check 2: current_max=380, hp_gain=50',
          hidden: true,
          preamble: 'current_max = 380\nhp_gain = 50\n',
          expectedOutput: '400',
        },
      ],
    };
  }

  if (rank % 3 === 2) {
    return {
      id: `hp_upgrade_${characterId}_r${rank}`,
      characterId,
      rank,
      title: `${charLabel} // VITALITY CONDITION (RANK ${rank}/6)`,
      challengeType: 'HP Upgrade Validation · Conditional Guard',
      description:
        'Variables `current_hp`, `max_hp`, and `gain` are preloaded. Increase `updated = current_hp + gain`, clamp `updated` so it never exceeds `max_hp`, and print `updated`.',
      starterCode:
        'updated = current_hp\n# Add gain and clamp with if updated > max_hp:\nprint(updated)\n',
      hint: 'Write `updated = current_hp + gain` then `if updated > max_hp:\n    updated = max_hp`.',
      displayInput: `current_hp = ${Math.max(40, prevHp - 30)}, max_hp = ${targetHp}, gain = ${bonus}`,
      displayExpected: String(Math.min(targetHp, Math.max(40, prevHp - 30) + bonus)),
      testCases: [
        {
          label: `Vitality Scaling: current_hp=${Math.max(40, prevHp - 30)}, max_hp=${targetHp}`,
          hidden: false,
          preamble: `current_hp = ${Math.max(40, prevHp - 30)}\nmax_hp = ${targetHp}\ngain = ${bonus}\n`,
          expectedOutput: String(Math.min(targetHp, Math.max(40, prevHp - 30) + bonus)),
        },
        {
          label: 'Hidden Clamp Test: current_hp=370, max_hp=400, gain=50',
          hidden: true,
          preamble: 'current_hp = 370\nmax_hp = 400\ngain = 50\n',
          expectedOutput: '400',
        },
        {
          label: 'Hidden Exact Test: current_hp=120, max_hp=200, gain=50',
          hidden: true,
          preamble: 'current_hp = 120\nmax_hp = 200\ngain = 50\n',
          expectedOutput: '170',
        },
      ],
    };
  }

  return {
    id: `hp_upgrade_${characterId}_r${rank}`,
    characterId,
    rank,
    title: `${charLabel} // RESONANCE SUMMATION (RANK ${rank}/6)`,
    challengeType: 'HP Upgrade Validation · Loop Sum',
    description:
      'List `pulses` holds vitality shard boosts. Sum all positive pulses into `total_hp` starting from `base_hp`, clamp to `400`, and print the final HP.',
    starterCode:
      'total_hp = base_hp\nfor p in pulses:\n    # Add p to total_hp\nprint(min(400, total_hp))\n',
    hint: 'Inside the `for` loop add `if p > 0:\n        total_hp += p`.',
    displayInput: `base_hp = ${prevHp}, pulses = [20, 30]`,
    displayExpected: String(targetHp),
    testCases: [
      {
        label: `Tier Boost Check: base_hp=${prevHp}, pulses=[20, 30]`,
        hidden: false,
        preamble: `base_hp = ${prevHp}\npulses = [20, 30]\n`,
        expectedOutput: String(targetHp),
      },
      {
        label: 'Hidden Pulse Filter: base_hp=150, pulses=[25, -10, 25]',
        hidden: true,
        preamble: 'base_hp = 150\npulses = [25, -10, 25]\n',
        expectedOutput: '200',
      },
      {
        label: 'Hidden Cap Check: base_hp=360, pulses=[30, 30]',
        hidden: true,
        preamble: 'base_hp = 360\npulses = [30, 30]\n',
        expectedOutput: '400',
      },
    ],
  };
}
