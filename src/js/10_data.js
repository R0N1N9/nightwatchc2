// ---------- game data (all tuning lives here) ----------
const TEAM_P = 0, TEAM_E = 1;
const MAP_HALF = 380;
const HQ_POS = { x: 0, z: 70 };

// damage type -> armor class multiplier. Core triangle: infantry > air, vehicles > infantry, air > vehicles.
const DMG = {
  small:   { inf: 1.0, light: 0.6, air: 0.85, struct: 0.3, heavy: 0.35 },
  shotgun: { inf: 1.5, light: 0.6, air: 0.4, struct: 0.4, heavy: 0.3 },
  smg:     { inf: 1.15, light: 0.5, air: 0.8, struct: 0.25, heavy: 0.3 },
  rocket:  { inf: 0.45, light: 2.2, air: 0.6, struct: 1.3, heavy: 1.7 },
  aa:      { inf: 0, light: 0, air: 2.6, struct: 0, heavy: 0 },
  sniper:  { inf: 1.7, light: 0.7, air: 0.9, struct: 0.25, heavy: 0.55 },
  mg:      { inf: 1.4, light: 0.6, air: 0.6, struct: 0.2, heavy: 0.4 },    // sentry: anti-infantry, still chips armor and fliers
  plasma:  { inf: 1.0, light: 0.6, air: 0.7, struct: 0.6, heavy: 0.4 },
  claw:    { inf: 1.0, light: 0.45, air: 0, struct: 0.8, heavy: 0.4 },
  cannon:  { inf: 1.9, light: 0.8, air: 0, struct: 1.0, heavy: 0.6 },
  strafe:  { inf: 0.75, light: 2.2, air: 0.4, struct: 1.0, heavy: 1.3 },
  blast:   { inf: 1.0, light: 1.0, air: 0.5, struct: 0.4, heavy: 1.0 },
};

// fx: tracer | plasma | rocket | missile | melee | cannon | strafe
const WEAPONS = {
  rifle:   { range: 22, dmg: 6.5, cd: 0.45, type: 'small', fx: 'tracer', ground: 1, air: 1, color: 0xffd38a, snd: 'rifle' },
  shotgun: { range: 12, dmg: 24, cd: 1.15, type: 'shotgun', fx: 'pellets', ground: 1, air: 1, color: 0xffc070, snd: 'shotgun' },
  smg:     { range: 17, dmg: 4, cd: 0.19, type: 'smg', fx: 'tracerSoft', ground: 1, air: 1, color: 0xcfe6ff, snd: 'smg' },
  rocket:  { range: 26, dmg: 70, cd: 3.2, type: 'rocket', fx: 'rocket', ground: 1, air: 1, splash: 2.5, speed: 38, snd: 'rocket' },
  aa:      { range: 34, dmg: 34, cd: 2.0, type: 'aa', fx: 'missile', ground: 0, air: 1, speed: 55, snd: 'rocket' },
  sniper:  { range: 40, dmg: 46, cd: 2.3, type: 'sniper', fx: 'tracer', ground: 1, air: 1, minRange: 7, color: 0xfff6d8, snd: 'sniper' },
  pistol:  { range: 15, dmg: 9, cd: 0.42, type: 'small', fx: 'tracerSoft', ground: 1, air: 1, color: 0xffe0a0, snd: 'pistol' },
  // turrets
  sentry:  { range: 32, dmg: 6, cd: 0.11, type: 'mg', fx: 'tracer', ground: 1, air: 1, color: 0xffe0a0, snd: 'mg' },
  lancer:  { range: 36, dmg: 85, cd: 2.6, type: 'rocket', fx: 'rocket', ground: 1, air: 0, splash: 3, speed: 60, snd: 'cannon' },
  skyguard:{ range: 42, dmg: 30, cd: 1.1, type: 'aa', fx: 'missile', ground: 0, air: 1, speed: 70, snd: 'rocket' },
  // aliens
  claw:    { range: 1.6, dmg: 14, cd: 0.7, type: 'claw', fx: 'melee', ground: 1, air: 0, snd: 'claw' },
  plasma:  { range: 18, dmg: 8, cd: 1.0, type: 'plasma', fx: 'plasma', ground: 1, air: 1, speed: 34, color: 0xff2a6d, snd: 'plasma' },
  cannon:  { range: 18, dmg: 34, cd: 2.4, type: 'cannon', fx: 'cannon', ground: 1, air: 0, splash: 3.2, speed: 30, color: 0xff6a2a, snd: 'cannon' },
  // Brood (bio) + Ascendancy (tech) unit weapons
  acid:    { range: 18, dmg: 9, cd: 0.9, type: 'plasma', fx: 'plasma', ground: 1, air: 1, speed: 30, color: 0xff4a3a, snd: 'plasma' },
  wardenBeam: { range: 19, dmg: 36, cd: 2.3, type: 'cannon', fx: 'cannon', ground: 1, air: 0, splash: 3.0, speed: 40, color: 0x30e0ff, snd: 'cannon' },
  seraphBolt: { range: 16, dmg: 12, cd: 0.8, type: 'strafe', fx: 'plasma', ground: 1, air: 1, speed: 55, color: 0xff2a4a, snd: 'plasma' },
  arcLance: { range: 32, dmg: 34, cd: 1.6, type: 'cannon', fx: 'cannon', ground: 1, air: 0, splash: 2.4, speed: 60, color: 0x30e0ff, snd: 'cannon' },
  shardAA:  { range: 38, dmg: 22, cd: 0.8, type: 'aa', fx: 'plasma', ground: 0, air: 1, speed: 65, color: 0xff6a8a, snd: 'plasma' },
  // hive defences
  spine:   { range: 30, dmg: 30, cd: 1.4, type: 'cannon', fx: 'cannon', ground: 1, air: 0, splash: 2.6, speed: 34, color: 0xffb35a, snd: 'cannon' },
  sporeflak: { range: 38, dmg: 24, cd: 0.9, type: 'aa', fx: 'plasma', ground: 0, air: 1, speed: 50, color: 0xff8a3a, snd: 'plasma' },
  // drones / tanks and the alien swarm equivalents
  droneGun:   { range: 16, dmg: 6, cd: 0.45, type: 'strafe', fx: 'tracerSoft', ground: 1, air: 0, color: 0x9fe8ff, snd: 'smg' },
  tankCannon: { range: 26, dmg: 46, cd: 2.3, type: 'cannon', fx: 'cannon', ground: 1, air: 0, splash: 3.2, speed: 48, color: 0xffb35a, snd: 'cannon' },
  gnatSpit:   { range: 14, dmg: 6, cd: 0.5, type: 'strafe', fx: 'plasma', ground: 1, air: 0, speed: 40, color: 0xff2a8a, snd: 'plasma' },
  shardBolt:  { range: 15, dmg: 6, cd: 0.5, type: 'strafe', fx: 'plasma', ground: 1, air: 0, speed: 46, color: 0x30e0ff, snd: 'plasma' },
  strafe:  { range: 15, dmg: 13, cd: 0.9, type: 'strafe', fx: 'plasma', ground: 1, air: 1, speed: 45, color: 0xff2a4a, snd: 'plasma' },
};

const UNITS = {
  odst: {
    name: 'NightWatch Fireteam', short: 'Fireteam', team: TEAM_P, count: 6, hp: 150, speed: 3.4, armor: 'inf', rig: 'trooper',
    spacing: 1.5, cost: 0, pop: 1, vision: 28, regen: true,          // free: limited only by pod charges and population
    loadout: [['shotgun'], ['rifle'], ['rifle'], ['smg'], ['rifle'], ['shotgun']],
  },
  // Air Pad: an orbital drone hive lands and releases a swarm of attack drones (air beats armor)
  drone: {
    name: 'Hex Drone Swarm', short: 'Hex drones', team: TEAM_P, count: 6, hp: 60, speed: 8.5, armor: 'air', air: true, alt: 8, rig: 'drone',
    spacing: 2.2, cost: 100, pop: 1, vision: 30, regen: true, loadout: Array(6).fill(['droneGun']),
  },
  // Vehicle Bay: hover tanks dropped from orbit on re-entry burn (armor beats infantry)
  hovertank: {
    name: 'Blackout Vans', short: 'Vans', team: TEAM_P, count: 2, hp: 620, speed: 4.6, armor: 'light', rig: 'tank',
    spacing: 4.5, cost: 200, pop: 2, vision: 30, regen: true, loadout: Array(2).fill(['tankCannon']),
  },
  // alien answers to the drone hive: small fast fliers that arrive the way their race does
  gnats: {
    name: 'Patrol Drones', short: 'Patrol drones', team: TEAM_E, count: 6, hp: 55, speed: 8, armor: 'air', air: true, alt: 7, rig: 'sdrone', scale: 1.1,
    spacing: 2.2, vision: 28, loadout: Array(6).fill(['gnatSpit']), regen: true, bounty: 10, faction: 'brood',
  },
  shards: {
    name: 'Hunter Drones', short: 'Hunters', team: TEAM_E, count: 6, hp: 55, speed: 8.5, armor: 'air', air: true, alt: 8, rig: 'sdrone', scale: 1.1,
    spacing: 2.2, vision: 28, loadout: Array(6).fill(['shardBolt']), regen: true, bounty: 10, faction: 'ascendancy',
  },
  skitter: {
    name: 'Berserker Pack', short: 'Berserkers', team: TEAM_E, count: 8, hp: 85, speed: 5.0, armor: 'inf', rig: 'skitter',
    spacing: 1.3, vision: 26, loadout: Array(8).fill(['claw']), melee: true, regen: true, bounty: 8, scale: 0.8, faction: 'brood',
  },
  spitter: {
    name: 'Bulwark Line', short: 'Bulwarks', team: TEAM_E, count: 5, hp: 72, speed: 3.3, armor: 'inf', rig: 'hydra',
    spacing: 1.6, vision: 26, loadout: Array(5).fill(['acid']), regen: true, bounty: 9, faction: 'brood',
  },
  thrall: {
    // grunt-style: short, cheap, numerous, plasma pistols, sticky plasma grenades, panics when the squad is gutted
    name: 'Officer Pack', short: 'Officers', team: TEAM_E, count: 6, hp: 85, speed: 3.0, armor: 'inf', rig: 'thrall', scale: 1.0,
    spacing: 1.3, vision: 24, loadout: Array(6).fill(['plasma']), regen: true, bounty: 8, grenade: true, panics: true, faction: 'ascendancy',
  },
  // bio heavy: armored beetle-beasts that spit acid globs
  carapace: {
    name: 'Titan Trio', short: 'Titans', team: TEAM_E, count: 3, hp: 700, speed: 2.5, armor: 'light', rig: 'beast',
    spacing: 3.4, vision: 26, loadout: Array(3).fill(['cannon']), regen: true, bounty: 25, faction: 'brood',
  },
  // tech heavy: shielded walkers with energy cannons (hunter-style)
  warden: {
    name: 'Juggernaut Trio', short: 'Juggernauts', team: TEAM_E, count: 3, hp: 720, speed: 2.4, armor: 'light', rig: 'warden',
    spacing: 3.2, vision: 26, loadout: Array(3).fill(['wardenBeam']), regen: true, bounty: 25, faction: 'ascendancy',
  },
  wraith: {
    name: 'Spotlight Helis', short: 'Helis', team: TEAM_E, count: 3, hp: 300, speed: 6.2, armor: 'air', air: true, alt: 11, rig: 'wing',
    spacing: 4, vision: 30, loadout: Array(3).fill(['strafe']), regen: true, bounty: 20, faction: 'brood',
  },
  seraph: {
    name: 'Strike UAVs', short: 'UAVs', team: TEAM_E, count: 2, hp: 420, speed: 6.6, armor: 'air', air: true, alt: 12, rig: 'seraph',
    spacing: 5, vision: 30, loadout: Array(2).fill(['seraphBolt']), regen: true, bounty: 20, faction: 'ascendancy',
  },
};

for (const k in UNITS) UNITS[k].key = k;
// Drawn scale of the units (bigger figures on a tighter map, Running With Rifles style) and the matching
// formation spacing. Spec Ops keeps them closer to life size so they still fit the data-center corridors.
const visK = () => (typeof G !== 'undefined' && G.gameMode === 'specops' ? 1.15 : 1.55);
const spaceK = () => (typeof G !== 'undefined' && G.gameMode === 'specops' ? 1 : 1.3);

// firebase
const TIERS = [
  { name: 'Command Post', slots: 3, hp: 6000 },
  { name: 'Relay Station', slots: 5, hp: 8000, cost: 450, time: 40, tech: 1 },
  { name: 'Black Site', slots: 7, hp: 11000, cost: 900, time: 60, tech: 2 },
];
const MODULES = {
  depot:   { name: 'Supply Depot', cost: 150, time: 22, desc: '+3 supply/sec income.' },
  dropbay: { name: 'Staging Area', cost: 200, time: 26, max: 2, desc: 'Fireteam kit research. Each one speeds pod reload 15%.' },
  reactor: { name: 'Uplink Array', cost: 250, time: 30, max: 3, desc: '+1 tech level (ISR bandwidth). Unlocks tiers and advanced research.' },
  armory:  { name: 'Armory', cost: 200, time: 24, max: 1, desc: 'Logistics (population) and global weapon upgrades.' },
  airpad:  { name: 'Drone Bay', cost: 300, time: 30, max: 1, desc: 'Drone crate drops [Z]: 100 supply, a swarm of 6 hex attack drones. Air beats armor.' },
  vehbay:  { name: 'Motor Pool', cost: 300, time: 30, max: 1, desc: 'Van drops [V]: 200 supply, 2 armoured Blackout vans. Armor beats infantry.' },
};
const TURRETS = {
  sentry:   { name: 'Sentry MG', cost: 150, time: 18, hp: 1100, weapon: 'sentry', prefer: 'inf', desc: 'Anti-infantry first; also fires on armor and air.' },
  lancer:   { name: 'Lancer Cannon', cost: 200, time: 22, hp: 1300, weapon: 'lancer', prefer: 'light', desc: 'Anti-armor first; also hits infantry. No air.' },
  skyguard: { name: 'Skyguard SAM', cost: 200, time: 22, hp: 1000, weapon: 'skyguard', prefer: 'air', desc: 'Anti-air only.' },
};
const RESEARCH = {
  frag:      { at: 'dropbay', name: 'Sticky Volley', cost: 100, time: 18, tech: 0, desc: 'Fireteam ability [G]: every operator throws a sticky grenade.' },
  rocketKit: { at: 'dropbay', name: 'Breacher Rockets', cost: 250, time: 30, tech: 1, desc: 'One operator per team carries an anti-armor launcher.' },
  sniperKit: { at: 'dropbay', name: 'KR-50 Marksman', cost: 250, time: 30, tech: 1, desc: 'One operator per team carries the suppressed KR-50 Nightjar (P-9 sidearm up close).' },
  aaKit:     { at: 'dropbay', name: 'Stinger Kit', cost: 250, time: 30, tech: 1, desc: 'One operator per team carries homing AA missiles.' },
  rapid:     { at: 'dropbay', name: 'Rapid Racks', cost: 200, time: 25, tech: 1, desc: 'Pod reload time -30%.' },
  plating:   { at: 'dropbay', name: 'Level IV Plates', cost: 300, time: 35, tech: 2, desc: 'Operator health +25%.' },
  log1:      { at: 'armory', name: 'Logistics I', cost: 150, time: 20, tech: 0, desc: 'Population cap +5.' },
  log2:      { at: 'armory', name: 'Logistics II', cost: 250, time: 30, tech: 1, req: 'log1', desc: 'Population cap +5.' },
  log3:      { at: 'armory', name: 'Logistics III', cost: 350, time: 40, tech: 2, req: 'log2', desc: 'Population cap +5.' },
  rounds:    { at: 'armory', name: 'AP Rounds', cost: 300, time: 30, tech: 1, desc: 'Rifle / SMG / shotgun damage +20%.' },
  overclock: { at: 'armory', name: 'Turret Overclock', cost: 250, time: 30, tech: 1, desc: 'Turret damage +30%.' },
  bunkers:   { at: 'armory', name: 'Fortified Positions', cost: 200, time: 25, tech: 0, desc: 'Unlocks bunker drops [B]. Teams garrison for range, firepower & cover.' },
  bunkerUp:  { at: 'armory', name: 'Hardened Bunkers', cost: 250, time: 30, tech: 1, req: 'bunkers', desc: 'Bunkers +50% health, +1 squad capacity.' },
  heavyDepot:{ at: 'depot', name: 'Heavy Supply', cost: 200, time: 30, tech: 1, desc: 'All depots +50% income.' },
};

// ---------- fireteam markings (chosen on the menu, saved locally) ----------
const CUSTOM_OPTS = {
  helmet: [['odst', 'Drop helmet'], ['spartan', 'Cap visor']],
  armor: [['charcoal', 'Charcoal', 0x3c434c, 0x56606b], ['navy', 'Navy', 0x2a3548, 0x3a4862], ['olive', 'Olive', 0x464d34, 0x5c6544],
    ['desert', 'Desert', 0x7d6e52, 0x96876a], ['arctic', 'Arctic', 0xaab1ba, 0xc8ced5], ['crimson', 'Crimson', 0x4e2526, 0x683838]],
  // [key, name, colour, emissive, metalness, roughness, reflection strength]
  visor: [['tinted', 'Tinted', 0x2a3037, 0x030406, 0.55, 0.32, 0.9], ['gunmetal', 'Gunmetal', 0x4a5664, 0x06080b, 0.55, 0.38, 0.9], ['black', 'Black', 0x1a1d21, 0x020203, 0.5, 0.3, 0.8],
    ['amber', 'Amber', 0xe8a640, 0x8a4a0c], ['cobalt', 'Cobalt', 0x2f56b8, 0x0c2260], ['ice', 'Ice', 0x8fd0f0, 0x1e5a78], ['gold', 'Gold', 0xd9bf52, 0x6a5810]],
  accent: [['amber', 'Amber', 0xf2b35b], ['cyan', 'Cyan', 0x30e0ff], ['red', 'Red', 0xff2a4a], ['green', 'IR green', 0x3cf28a], ['violet', 'Violet', 0x8a5cff], ['white', 'White', 0xe8e6f0]],
  skin: [['s1', 'Light', 0xe0b89a], ['s2', 'Medium', 0xc4916c], ['s3', 'Tan', 0x9c6b48], ['s4', 'Dark', 0x6a4430]],
};
const CUSTOM = { helmet: 'odst', armor: 'charcoal', visor: 'tinted', accent: 'amber', skin: 's2' };
// v5 key: defaults changed (drop helmet, charcoal armor, tinted visor), so older saved choices are not carried over
try { Object.assign(CUSTOM, JSON.parse(localStorage.getItem('nwc.custom.v1') || '{}')); } catch (e) {}
function saveCustom() { try { localStorage.setItem('nwc.custom.v1', JSON.stringify(CUSTOM)); } catch (e) {} }

// ---------- Skirmish: the alien hive base + AI opponent ----------
const HIVE_POS = { x: 0, z: -262 };
// Skirmish starts from a fresh page load (see 90_main) so both bases can be placed before the world is built:
// random spots, far from each other and away from the centre of the map
const BOOT = (() => { try { const b = JSON.parse(sessionStorage.getItem('hellpods.boot') || 'null'); sessionStorage.removeItem('hellpods.boot'); return b; } catch (e) { return null; } })();
if (BOOT && (BOOT.mode === 'skirmish' || BOOT.mode === 'c2')) {
  const a = Math.random() * Math.PI * 2, ra = 215 + Math.random() * 55;
  const b = a + Math.PI + (Math.random() - 0.5) * 1.1, rb = 215 + Math.random() * 55;
  const lim = MAP_HALF - 95;
  HQ_POS.x = Math.max(-lim, Math.min(lim, Math.sin(a) * ra)); HQ_POS.z = Math.max(-lim, Math.min(lim, Math.cos(a) * ra));
  HIVE_POS.x = Math.max(-lim, Math.min(lim, Math.sin(b) * rb)); HIVE_POS.z = Math.max(-lim, Math.min(lim, Math.cos(b) * rb));
}
// two alien factions, each with its own base, units and way of arriving on the battlefield
const FACTIONS = {
  brood: {
    name: 'SENTINEL Garrison', short: 'Garrison', arrive: 'burrow',
    core: { name: 'SENTINEL Core', hp: 12000, radius: 11 },
    modules: {
      well:  { name: 'Power Substation', hp: 1800, cost: 150, time: 18 },      // income
      brood: { name: 'Barracks', hp: 2200, cost: 150, time: 20 },    // skitter broods + spitter packs
      forge: { name: 'Titan Armory', hp: 2400, cost: 260, time: 26 },     // carapace trios
      spire: { name: 'Helipad', hp: 2000, cost: 260, time: 26 },       // wraithwing flights
    },
    towers: {
      spitter: { name: 'Watchtower', hp: 1500, cost: 150, time: 16, weapon: 'spine' },
      flak:    { name: 'Flak Nest', hp: 1300, cost: 150, time: 16, weapon: 'sporeflak' },
    },
    units: { skitter: ['brood', 60], spitter: ['brood', 70], carapace: ['forge', 170], wraith: ['spire', 150], gnats: ['spire', 100] },
    harass: ['skitter', 'spitter'], swarm: 'gnats', swarmName: 'drone launcher',
    plan: ['well', 'brood', 'spitter', 'flak', 'well', 'spitter', 'forge', 'well', 'flak', 'spire', 'spitter', 'spitter'],
  },
  ascendancy: {
    name: 'SENTINEL Augments', short: 'Augments', arrive: 'warp',
    core: { name: 'Augment Core', hp: 12000, radius: 11 },
    modules: {
      well:  { name: 'Server Farm', hp: 1800, cost: 150, time: 18 },
      brood: { name: 'Hard-light Gate', hp: 2200, cost: 150, time: 20 },        // thrall packs
      forge: { name: 'Juggernaut Forge', hp: 2400, cost: 260, time: 26 },     // warden trios
      spire: { name: 'UAV Hangar', hp: 2000, cost: 260, time: 26 },         // seraph wings
    },
    towers: {
      spitter: { name: 'Beam Tower', hp: 1500, cost: 150, time: 16, weapon: 'arcLance' },
      flak:    { name: 'Interceptor Battery', hp: 1300, cost: 150, time: 16, weapon: 'shardAA' },
    },
    units: { thrall: ['brood', 70], warden: ['forge', 175], seraph: ['spire', 160], shards: ['spire', 100] },
    harass: ['thrall'], swarm: 'shards', swarmName: 'hard-light beacon',
    plan: ['well', 'brood', 'spitter', 'flak', 'well', 'spitter', 'forge', 'well', 'flak', 'spire', 'spitter', 'spitter'],
  },
};
const HIVE_ECON = { wellIncome: 2.6, baseIncome: 2.5 };
const AI_DIFF = {
  easy:   { name: 'Easy', income: 0.7, firstAttack: 330, armyBase: 4, armyPerMin: 0.8, harassEvery: 0, cap: 28 },
  normal: { name: 'Normal', income: 1.0, firstAttack: 240, armyBase: 5, armyPerMin: 1.1, harassEvery: 95, cap: 40 },
  hard:   { name: 'Hard', income: 1.35, firstAttack: 170, armyBase: 6, armyPerMin: 1.5, harassEvery: 60, cap: 52 },
};

const BASE_POP = 15, MAX_POP = 30;
const POD_RELOAD = 14;      // seconds per charge
const POD_MAX = 10;
const LANCE_CD = 100;
const FRAG_CD = 18;
const REINFORCE_COST = 0;   // reinforcing is free: it costs one pod charge
const DRONE_COST = 100, TANK_COST = 200;
const HQ_INCOME = 2.5, DEPOT_INCOME = 3;
// Onslaught is endless: waves escalate forever. Past the squad cap, enemies get tougher instead of more numerous.
const ENEMY_SQUAD_CAP = 70;
const threatFor = (n) => 1 + Math.max(0, n - 8) * 0.07 + Math.max(0, n - 20) * 0.05; // hp & damage multiplier
function loadBest() { try { return +localStorage.getItem('hellpods.bestWave') || 0; } catch (e) { return 0; } }
function saveBest(n) { try { if (n > loadBest()) localStorage.setItem('hellpods.bestWave', String(n)); } catch (e) {} }
// deployable bunkers (unlocked by research). Garrisoned squads fire from inside with bonus range/damage; the bunker soaks damage.
const BUNKER = { cost: 150, hp: 1800, cap: 2, rangeBonus: 7, dmgBonus: 1.25, max: 8, radius: 3.6, unfold: 3 };
const VET = [500, 1500, 3500];

// enemy lanes (spawn points far from the base)
const LANES = [
  { name: 'North', x: 0, z: -330 },
  { name: 'North-East', x: 270, z: -250 },
  { name: 'North-West', x: -270, z: -250 },
  { name: 'East', x: 340, z: 60 },
  { name: 'West', x: -340, z: 60 },
];
// a freshly generated Onslaught map also gets new attack directions: 5 lanes spread around the firebase
if (BOOT && BOOT.mode === 'onslaught') {
  const n = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
  let angs;
  for (let tries = 0; tries < 200; tries++) {
    angs = Array.from({ length: 5 }, () => Math.random() * Math.PI * 2).sort((a, b) => a - b);
    if (angs.every((a, i) => ((angs[(i + 1) % 5] - a + Math.PI * 2) % (Math.PI * 2)) > 0.75)) break;
  }
  const lim = MAP_HALF - 45;
  angs.forEach((a, i) => {
    const dx = Math.sin(a), dz = -Math.cos(a);   // a = 0 points north (-z)
    let r = 340; while (r > 200 && (Math.abs(HQ_POS.x + dx * r) > lim || Math.abs(HQ_POS.z + dz * r) > lim)) r -= 5;
    const name = n[Math.round(a / (Math.PI / 4)) % 8];
    LANES[i] = { name: name.split('-').map(w => w[0].toUpperCase() + w.slice(1)).join('-'), x: HQ_POS.x + dx * r, z: HQ_POS.z + dz * r };
  });
}
