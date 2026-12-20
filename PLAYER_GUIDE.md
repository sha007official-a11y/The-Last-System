# PLAYER GUIDE – THE LAST SYSTEM

## Getting Started (Team Login)

1. Enter your **Team Name** on the login screen (no password or access code required).
2. Click **START GAME**.
   - New team names automatically start a fresh campaign.
   - Returning team names automatically resume their saved missions, fragments, inventory, and RPG progression.
3. Click **END SESSION** from the Mission Select or Pause Menu when finished so pending progress, economy state, and session duration save cleanly.

## Controls

| Action | Key / Input |
| --- | --- |
| Move | `W` / `A` / `S` / `D` |
| Camera Look | Mouse (click canvas to lock pointer; `ESC` releases) |
| Sprint | Hold `Shift` |
| Jump | `Space` |
| Basic / Combo Attack | Left Mouse Click |
| Interact with Portal / Gate / Chest | `E` |
| Switch Active Character (Male / Female Ranger) | `1` / `2` |
| RPG Inventory & Equipment | `I` |
| Evolution & Character HP Upgrades | `U` |
| Pause Menu | `ESC` |

## Campaign Missions & Bosses

Complete all five missions in order:

1. **Mission 01 – City Under Attack** (`Invasion Leader`)
   - Defend the city streets across 3 waves, protect evacuating citizens, defeat the Invasion Leader, and solve the **Voting Eligibility** Python challenge to earn **Fragment 1 – Player Details**.
2. **Mission 02 – The Awakened Gate** (`Arcane Guardian`)
   - Enter the West Avenue Magic Gate into the underground dungeon, clear 4 stages, defeat the Arcane Guardian, and solve the **Multiplication Table** Python challenge to earn **Fragment 2 – Mission Verification**.
3. **Mission 03 – The Dark Forest** (`Elder Grove Keeper`)
   - Fight through 5 corrupted forest territories, defeat the Elder Grove Keeper, and solve the **Highest Score Finder** Python challenge to earn **Fragment 3 – Energy Calculation**.
4. **Mission 04 – The Hidden Truth** (`Sanctum Architect Construct`)
   - Clear 6 ancient sci-fi temple sectors, defeat the Sanctum Architect Construct, and solve the **Missing Number** Python challenge to earn **Fragment 4 – Portal Shutdown**.
5. **Mission 05 – The Ashen Fortress** (`Malakor, the Ashen King`)
   - Battle through 5 fortress sectors to defeat Malakor, assemble and debug the four collected fragments in the **Final Code Assembly** challenge, and return to the city to witness the portal collapse, citizen celebration, credits, and post-credit teaser.

Replaying **Mission 05** after beating the campaign preserves your saved completion and fragments while allowing you to experience the complete victory ending and post-credit teaser again.

## Python Debugging Challenges

- Each post-boss challenge provides a **complete Python program** with **1–3 simple intentional bugs** to fix.
- All visible and hidden test cases must pass to collect the fragment and unlock the exit portal.
- Failed or partial submissions keep the portal locked and allow unlimited retries.
- **No external Python setup is required** — code executes inside the game's restricted Python sandbox.

## RPG Inventory, Equipment & HP Upgrades

- Open **Inventory (`I`)** to equip/unequip Weapons, Armour, and Accessories, inspect stats, use Consumables, and view collected Materials and Coins.
- Open **Evolution (`U`)** to spend earned **Upgrade Points** on sword/magic evolution and **independent HP upgrades** for both the **Hero (Male Ranger)** and **Female Ranger** (maximum **400 HP** each).
- Character HP upgrades require passing a Python validation challenge and explicitly confirming before points are deducted.
- Mission rewards, treasure chests, and enemy drops are protected against duplicate claims and saved per team.
