// ---------- game state ----------
const G = {};
let SQUADS = [], STRUCTS = [], PODS = [], PROJ = [], EVENTS = [], WARN = [];
let SQUAD_ID = 0;
// ---- players: 0 = you (or the co-op host), 1 = the co-op guest ----
// Per-player pod bay and lance live in G.pl[]; G.charges / reloading / reloadT / lanceCd read and write the
// ACTING player's copy, so the single-player code paths work unchanged.
let ACTOR = 0;
const mkPlayer = () => ({ charges: POD_MAX, reloading: false, reloadT: 0, lanceCd: 0 });
for (const k of ['charges', 'reloading', 'reloadT', 'lanceCd']) Object.defineProperty(G, k, { get() { return G.pl[ACTOR][k]; }, set(v) { G.pl[ACTOR][k] = v; } });
function resetState() {
  Object.assign(G, {
    pl: [mkPlayer(), mkPlayer()], share: [false, false], me: G.me || 0,
    time: 0, threat: 1, waveSpawning: false, clearedWave: true, supply: 600, research: {}, wave: 0, nextWaveT: 70, plannedLanes: null, warned: false, over: false, paused: false, kills: 0, dropped: 0,
  });
  SQUADS = []; STRUCTS = []; PODS = []; PROJ = []; EVENTS = []; WARN = [];
}
function later(t, fn) { EVENTS.push({ t: G.time + t, fn }); }

const popUsed = () => SQUADS.reduce((a, s) => a + (s.team === TEAM_P && s.alive && (s.owner || 0) === ACTOR ? s.def.pop || 0 : 0), 0);
// may `owner` command squad `s`? (their own, or a teammate who shared control)
const canCtrl = (s, owner = G.me) => s && s.alive && s.team === TEAM_P && ((s.owner || 0) === owner || G.share[s.owner || 0]);
const popCap = () => Math.min(MAX_POP, BASE_POP + (G.research.log1 ? 5 : 0) + (G.research.log2 ? 5 : 0) + (G.research.log3 ? 5 : 0));
const podReload = () => POD_RELOAD * (G.research.rapid ? 0.7 : 1) * Math.pow(0.85, countModules('dropbay'));
const income = () => C2.on ? 0 : HQ_INCOME + BASES.filter(b => b !== BASE && b.alive && b.ready).length * OUTPOST.income + countModules('depot') * DEPOT_INCOME * (G.research.heavyDepot ? 1.5 : 1);

// ---------- squads ----------
function formation(n, spacing) {
  const out = [];
  if (n === 3) return [[0, 0.6], [-0.9, -0.5], [0.9, -0.5]].map(p => ({ x: p[0] * spacing, z: p[1] * spacing }));
  const cols = n <= 6 ? 3 : Math.ceil(Math.sqrt(n));
  const rows = Math.ceil(n / cols);
  for (let i = 0; i < n; i++) {
    const r = Math.floor(i / cols), c = i % cols, inRow = Math.min(cols, n - r * cols);
    out.push({ x: (c - (inRow - 1) / 2) * spacing + rand(-0.2, 0.2) * spacing, z: ((rows - 1) / 2 - r) * spacing + rand(-0.2, 0.2) * spacing + (c % 2) * 0.25 * spacing });
  }
  return out;
}
function makeMember(s, i, off) {
  return { i, x: s.x, z: s.z, y: 0, yaw: s.dir, alive: true, dead: -1, gone: false, weapons: s.def.loadout[i % s.def.loadout.length].slice(), cd: rand(0, 1),
    recoil: 0, walk: rand(0, 6), moving: 0, aim: 0, aimT: 0, ox: off.x, oz: off.z, hidden: false, arrive: 1, arriveKind: null, tm: null, fx: 0, fz: 0, vy: 0, bank: 0 };
}
function makeSquad(def, team, x, z, dir = Math.PI) {
  const s = {
    id: ++SQUAD_ID, def, team, x, z, tx: x, tz: z, ax: x, az: z, dir, hpPer: def.hp, count: def.count, members: [],
    order: 'idle', target: null, engage: null, lastHit: -99, xp: 0, rank: 0, selected: false, air: !!def.air, alive: true,
    cand: [], scan: 0, fragCd: 0, reinCd: 0, grenCd: rand(4, 10), panic: 0, radius: def.spacing * spaceK() * 1.3, path: null,
  };
  s.hp = s.hpPer * s.count;
  const offs = formation(def.count, def.spacing * spaceK());
  for (let i = 0; i < def.count; i++) {
    const m = makeMember(s, i, offs[i]);
    const c = Math.cos(dir), sn = Math.sin(dir);
    m.x = x + offs[i].x * c + offs[i].z * sn; m.z = z - offs[i].x * sn + offs[i].z * c;
    m.y = heightAt(m.x, m.z) + (def.alt || 0);
    s.members.push(m);
  }
  if (def === UNITS.odst) applyKit(s);
  SQUADS.push(s);
  return s;
}
function applyKit(s) {
  const old = s.hpPer;
  s.hpPer = UNITS.odst.hp * (G.research.plating ? 1.25 : 1) * (1 + 0.1 * s.rank);
  if (old !== s.hpPer) s.hp *= s.hpPer / old;
  for (const m of s.members) {
    m.weapons = UNITS.odst.loadout[m.i].slice();
    if (m.i === 1 && G.research.sniperKit) m.weapons = ['sniper', 'pistol'];
    if (m.i === 2 && G.research.rocketKit) m.weapons = ['rocket', 'rifle'];
    if (m.i === 4 && G.research.aaKit) m.weapons = ['aa', 'rifle'];
  }
}
const aliveMembers = (s) => { let n = 0; for (const m of s.members) if (m.alive) n++; return n; };
const visibleMembers = (s) => { let n = 0; for (const m of s.members) if (m.alive && !m.hidden && m.arrive >= (m.arriveKind === 'drop' ? 1 : 0.6)) n++; return n; };
const targetable = (s) => s.alive && (s.isStruct || visibleMembers(s) > 0);
function squadRange(s, tgt) {
  let r = 0, n = 0;
  for (const m of s.members) if (m.alive) for (const k of m.weapons) { const W = WEAPONS[k]; if (tgt && (tgt.air ? !W.air : !W.ground)) continue; r += W.range; n++; break; }
  return n ? r / n : 0;
}

function damageSquad(s, amt, src) {
  if (!s.alive || amt <= 0) return;
  if (s.isStruct) { s.damage(amt, src); return; }
  s.hp -= amt; s.lastHit = G.time;
  if (src && src.team !== s.team && !src.isStruct) { src.xp += amt; checkRank(src); }
  const keep = Math.max(0, Math.ceil(s.hp / s.hpPer - 1e-6));
  let alive = aliveMembers(s);
  while (alive > keep) {
    // victim: a visible member, closest to the attacker if known
    let best = null, bd = 1e9;
    for (const m of s.members) if (m.alive) {
      const d = (m.hidden ? 1e6 : 0) + (src ? dist2(m.x, m.z, src.x, src.z) : rand(0, 100));
      if (d < bd) { bd = d; best = m; }
    }
    killMember(s, best); alive--;
  }
  if (keep === 0) {
    s.alive = false; s.selected = false;
    if (s.team === TEAM_E) { G.kills++; G.supply += s.def.bounty || 0; nwVoice('kill'); }
    else { say(`${s.def.short} team lost.`, true); nwVoice('lost'); }
  } else if (s.def.panics && keep <= 2 && s.panic <= 0 && Math.random() < 0.6) {
    s.panic = 4.5; s.panicFrom = src ? { x: src.x, z: src.z } : { x: s.x, z: s.z + 10 };
  }
}
function killMember(s, m) {
  if (!m) return;
  m.alive = false; m.dead = 0; m.vy = 0;
  const y = m.y + (s.air ? 0 : 1);
  const c = s.team === TEAM_E ? (s.def.rig === 'thrall' ? COL.plasma : COL.blood) : COL.smokeD;
  for (let i = 0; i < 6; i++) SMOKE.spawn(m.x, y, m.z, rand(-1.5, 1.5), rand(0.5, 2.5), rand(-1.5, 1.5), 0.6, 0.3, 0.8, c, COL.smoke, 0.7, 4, 1);
  if (s.def.rig === 'warden') explosion(m.x, m.y + 1.5, m.z, 2.5, 'plasma');
  if (s.def.rig === 'beast') explosion(m.x, m.y + 1.2, m.z, 2.5, 'fire');
}
function checkRank(s) {
  if (s.rank < 3 && s.xp >= VET[s.rank]) {
    s.rank++;
    const f = 1.1; s.hpPer *= f; s.hp *= f;
    if (s.team === TEAM_P) say(`${s.def.short} team promoted: rank ${s.rank}.`);
  }
}

// ---------- enemy queries ----------
function enemiesNear(s, r) {
  const out = [];
  const rr = r * r;
  for (const o of SQUADS) {
    if (o.team === s.team || !o.alive || !targetable(o)) continue;
    const d = dist2(s.x, s.z, o.x, o.z);
    if (d < rr && (!SO_NAV || losClear(s.x, s.z, o.x, o.z))) out.push({ o, d });
  }
  for (const o of STRUCTS) {
    if (o.team === s.team || !o.alive || o.dropping) continue;
    const d = Math.max(0, Math.sqrt(dist2(s.x, s.z, o.x, o.z)) - o.radius) ** 2;
    if (d < rr) out.push({ o, d });
  }
  out.sort((a, b) => a.d - b.d);
  return out.slice(0, 8).map(e => e.o);
}
function canHitAny(s, o) {
  for (const m of s.members) if (m.alive) for (const k of m.weapons) { const W = WEAPONS[k]; if (o.air ? W.air : W.ground) return true; }
  return false;
}

// ---------- squad update ----------
// troopers on a plain move don't sprint past the enemy: they slow down while trading fire, and stop to fight
// anything that gets close, unless the move is a retreat away from it
function fireOnTheMove(s, gx, gz) {
  let near = null, nd = 1e9;
  for (const o of s.cand) {
    if (!o.alive || !targetable(o)) continue;
    const d = Math.sqrt(dist2(s.x, s.z, o.x, o.z)) - (o.isStruct ? o.radius : 0);
    if (d < nd) { nd = d; near = o; }
  }
  const shooting = G.time - (s.lastShot ?? -9) < 1.2;
  if (!near) { s.haltT = 0; return null; }
  const hx = gx - s.x, hz = gz - s.z, hl = Math.hypot(hx, hz) || 1;
  const ex = near.x - s.x, ez = near.z - s.z, el = Math.hypot(ex, ez) || 1;
  if ((hx * ex + hz * ez) / (hl * el) < -0.35) return null;           // pulling back: keep running
  const close = clamp(squadRange(s, near) * 0.6, 8, 14);
  // in their face: stand and fight, but not forever (6 s, then push through firing) and never on the Spec Ops escape run
  if (nd < close && !near.isStruct && !(SO.on && SO.phase === 'escape') && (s.haltT || 0) < 6) { s.haltT = (s.haltT || 0) + (s._dt || 0.05); s.engage = near; return 'halt'; }
  if (nd >= close) s.haltT = 0;
  return shooting ? 'slow' : null;
}
function updateSquad(s, dt) {
  s._dt = dt;
  const def = s.def;
  s.fragCd = Math.max(0, s.fragCd - dt); s.reinCd = Math.max(0, s.reinCd - dt); s.grenCd -= dt; s.panic -= dt;
  if (s.alive && def.regen && G.time - s.lastHit > 5) {
    const cap = aliveMembers(s) * s.hpPer;
    if (s.hp < cap) s.hp = Math.min(cap, s.hp + s.hpPer * aliveMembers(s) * 0.06 * dt);
  }
  const ready = s.alive && visibleMembers(s) > 0;
  let gx = s.x, gz = s.z, spd = def.speed;
  if (ready) {
    s.scan -= dt;
    if (s.scan <= 0) { s.scan = rand(0.25, 0.4); s.cand = enemiesNear(s, def.vision + 12).filter(o => canHitAny(s, o)); }
    s.engage = null; s.halted = false;
    if (s.order === 'attack') {
      if (s.target && s.target.alive && targetable(s.target)) s.engage = s.target;
      else { s.order = 'idle'; s.ax = s.x; s.az = s.z; s.target = null; }
    } else if (s.order === 'amove' || s.order === 'idle') {
      for (const o of s.cand) {
        const d = Math.sqrt(dist2(s.x, s.z, o.x, o.z)) - (o.isStruct ? o.radius : 0);
        if (d < def.vision) { s.engage = o; break; }
      }
      if (s.order === 'idle' && s.engage && s.team === TEAM_P && dist2(s.x, s.z, s.ax, s.az) > 28 * 28) s.engage = null;
    }
    if (s.panic > 0 && s.panicFrom) {
      const dx = s.x - s.panicFrom.x, dz = s.z - s.panicFrom.z, l = Math.hypot(dx, dz) || 1;
      gx = s.x + dx / l * 10; gz = s.z + dz / l * 10; spd *= 1.35; s.engage = null;
    } else if (s.engage) {
      const e = s.engage;
      const d = Math.sqrt(dist2(s.x, s.z, e.x, e.z)) - (e.isStruct ? e.radius : 0);
      const rng = def.melee ? 1.0 : squadRange(s, e) * 0.8;
      const onPad = s.op && SO.phase === 'escape' && dist2(s.x, s.z, LV.lz.x, LV.lz.z) < LV.lz.r * LV.lz.r;   // operators waiting for the dropship hold the pad
      if (d > rng && !onPad) { gx = e.x; gz = e.z; if (def.melee && d < 30) spd *= 1.45; } // melee broods sprint into contact
      // thralls lob sticky plasma grenades
      if (def.grenade && s.grenCd <= 0 && d < 15 && !e.air) {
        s.grenCd = rand(10, 16);
        const m = s.members.find(m => m.alive && !m.hidden);
        if (m) throwGrenade(s, m, e.x + rand(-1.5, 1.5), e.z + rand(-1.5, 1.5), 'plasmaGren');
      }
    } else if (s.order === 'enter') {
      const b = s.target;
      if (!b || !b.alive) { s.order = 'idle'; s.ax = s.x; s.az = s.z; s.target = null; }
      else {
        gx = b.x; gz = b.z;
        if (dist2(s.x, s.z, b.x, b.z) < (b.radius + 3.5) ** 2 && !b.dropping && !b.unfolding) { garrison(s, b); return; }
      }
    } else if (s.order === 'move' || s.order === 'amove' || s.order === 'idle') {
      gx = s.order === 'idle' ? s.ax : s.tx; gz = s.order === 'idle' ? s.az : s.tz;
      if (s.order === 'move' && s.team === TEAM_P && !s.air && !def.melee) {
        const r = fireOnTheMove(s, gx, gz);
        if (r === 'halt') { gx = s.x; gz = s.z; s.halted = true; }
        else if (r === 'slow') spd *= 0.55;
      }
    }
    // move the squad anchor point (around walls when inside the warship)
    if (SO_NAV && !s.halted) { const w = navNext(s, gx, gz); gx = w[0]; gz = w[1]; }
    const dx = gx - s.x, dz = gz - s.z, d = Math.hypot(dx, dz);
    const slowest = def.speed;
    if (d > 0.4) {
      const st = Math.min(d, spd * dt);
      s.x += dx / d * st; s.z += dz / d * st;
      s.dir = angLerp(s.dir, Math.atan2(dx, dz), Math.min(1, dt * 3));
    } else if ((s.order === 'move' || s.order === 'amove') && !s.halted) {
      if (!s.path || !s.path.length) { s.order = 'idle'; s.ax = s.x; s.az = s.z; }
    }
    if (s.path && s.path.length && d < 6 && !s.halted && (s.order === 'amove' || s.order === 'move')) { const p = s.path.shift(); s.tx = p.x; s.tz = p.z; }
    if (!s.air) { s.x = clamp(s.x, -MAP_HALF, MAP_HALF); s.z = clamp(s.z, -MAP_HALF, MAP_HALF); }
  }
  // members
  const c = Math.cos(s.dir), sn = Math.sin(s.dir);
  const scale = def.scale || 1;
  const meleeTgt = def.melee && s.engage && !s.engage.isStruct ? s.engage : null;
  for (const m of s.members) {
    if (!m.alive) { updateDead(s, m, dt); continue; }
    if (m.hidden) continue;
    if (m.arrive < 1) {
      const was = m.arrive;
      m.arrive = Math.min(1, m.arrive + dt / (m.arriveKind === 'burrow' ? 1.1 : m.arriveKind === 'drop' ? 2.2 : 0.8));
      if (m.arriveKind === 'drop') {
        const h = (1 - m.arrive) ** 2 * 140;
        if (h > 1) for (let j = 0; j < 2; j++) FX.spawn(m.x + rand(-0.8, 0.8), m.y + h + rand(0, 2), m.z + rand(-0.8, 0.8), rand(-1, 1), rand(5, 11), rand(-1, 1), rand(0.3, 0.5), rand(1.6, 2.6), 0.4, COL.vapor, COL.vapor2, 0.6);
        if (was < 1 && m.arrive >= 1) {
          dustBurst(m.x, m.z, 9); sfx('pod', m.x, m.z, 1);
          if (NET.role !== 'guest') areaDamage(m.x, m.z, 5, 80, 'blast', s.team, null, false);
          CAM.shake = Math.max(CAM.shake, clamp(1 - Math.sqrt(dist2(m.x, m.z, CAM.x, CAM.z)) / 150, 0, 1) * 0.6);
        }
        if (m.arrive < 1) continue;
      }
      if (m.arriveKind === 'burrow' && Math.random() < 0.5) SMOKE.spawn(m.x + rand(-0.6, 0.6), m.y + 0.2, m.z + rand(-0.6, 0.6), rand(-1, 1), rand(1, 3), rand(-1, 1), 1.2, 0.6, 1.8, COL.dust, COL.dust2, 0.7, 2, 1);
      if (m.arriveKind === 'warp' && Math.random() < 0.7) FX.spawn(m.x + rand(-0.4, 0.4), m.y + rand(0, 2), m.z + rand(-0.4, 0.4), 0, rand(2, 6), 0, 0.4, 0.5, 0.1, COL.plasma, COL.purple, 1);
      if (m.arrive < 0.6) continue;
    }
    let tx = s.x + m.ox * c + m.oz * sn, tz = s.z - m.ox * sn + m.oz * c;
    if (meleeTgt) {
      if (!m.tm || !m.tm.alive || m.tm.hidden || m.tmSquad !== meleeTgt) { m.tmSquad = meleeTgt; m.tm = pickVictim(meleeTgt, m); }
      if (m.tm && dist2(m.x, m.z, m.tm.x, m.tm.z) < 100) {
        const dx = m.x - m.tm.x, dz = m.z - m.tm.z, l = Math.hypot(dx, dz) || 1;
        tx = m.tm.x + dx / l * 0.9 * scale; tz = m.tm.z + dz / l * 0.9 * scale;
      }
    }
    const dx = tx - m.x, dz = tz - m.z, d = Math.hypot(dx, dz);
    let mv = 0;
    if (d > 0.12) {
      const sp = Math.min(d, (s.panic > 0 ? def.speed * 1.5 : meleeTgt ? def.speed * 1.45 : def.speed) * (d > 2 ? 1.35 : 1) * dt);
      m.x += dx / d * sp; m.z += dz / d * sp;
      mv = clamp(sp / (def.speed * dt), 0, 1);
      m.walk += dt * def.speed * 2.6 / scale * mv;
    }
    m.moving = lerp(m.moving, mv, Math.min(1, dt * 8));
    m.cd -= dt; m.aimT -= dt; m.recoil = Math.max(0, m.recoil - dt * 5);
    m.aim = lerp(m.aim, m.aimT > 0 ? 1 : 0, Math.min(1, dt * 6));
    const wantYaw = m.aimT > 0 ? Math.atan2(m.fx - m.x, m.fz - m.z) : (d > 0.3 ? Math.atan2(dx, dz) : s.dir);
    const prevYaw = m.yaw;
    m.yaw = angLerp(m.yaw, wantYaw, Math.min(1, dt * 7));
    if (s.air) {
      m.bank = lerp(m.bank, clamp(((m.yaw - prevYaw + 9.42) % 6.283 - 3.14) * -20, -0.7, 0.7), Math.min(1, dt * 3));
      m.y = Math.max(heightAt(m.x, m.z), 0) + def.alt + Math.sin(G.time * 1.5 + m.i) * 0.5;
      m.walk += dt * 2;
    } else m.y = heightAt(m.x, m.z);
    if (ready && m.cd <= 0 && s.panic <= 0) memberFire(s, m);
  }
}
function updateDead(s, m, dt) {
  if (m.gone) return;
  m.dead += dt;
  if (s.air) {
    m.vy -= 18 * dt; m.y += m.vy * dt; m.bank += dt * 4;
    if (Math.random() < 0.6) SMOKE.spawn(m.x, m.y, m.z, 0, 1, 0, 1.2, 0.8, 2.2, COL.smokeD, COL.smoke, 0.7, -0.5, 1);
    if (m.y <= heightAt(m.x, m.z)) { explosion(m.x, m.y, m.z, 3.5, 'purple'); sfx('boom', m.x, m.z, 0.6); m.gone = true; }
  } else if (m.dead > 8) m.gone = true;
}
function pickVictim(t, from) {
  if (t.isStruct) return t.members[0];
  let best = null, bd = 1e9;
  for (const v of t.members) if (v.alive && !v.hidden && v.arrive >= 0.6) {
    const d = dist2(v.x, v.z, from.x, from.z) + rand(0, 30);
    if (d < bd) { bd = d; best = v; }
  }
  return best;
}

// ---------- weapons ----------
function toughen(s) { const t = G.threat || 1; if (t > 1) { s.hpPer *= t; s.hp *= t; } }
function dmgMult(team, W) {
  let k = 1;
  if (team === TEAM_E) k *= Math.min(G.threat || 1, 3);
  if (team === TEAM_P) {
    if (G.research.rounds && (W.type === 'small' || W.type === 'smg' || W.type === 'shotgun')) k *= 1.2;
    if (G.research.overclock && (W === WEAPONS.sentry || W === WEAPONS.lancer || W === WEAPONS.skyguard)) k *= 1.3;
  }
  return k;
}
const MUZ_H = { drone: -0.15, tank: 1.35, trooper: 1.3, skitter: 0.6, thrall: 0.95, warden: 2.2, beast: 1.2, hydra: 1.5, wing: -0.2, seraph: 0 };
function memberFire(s, m) {
  if (m.ammo && !ammoGate(s, m)) return;   // Spec Ops magazines / reloads
  const list = s.engage ? [s.engage, ...s.cand] : s.cand;
  for (let li = 0; li < list.length && li < 6; li++) {
    const t = list[li];
    if (!t.alive) continue;
    for (const key of m.weapons) {
      const W = WEAPONS[key];
      if (t.air ? !W.air : !W.ground) continue;
      let v = m.tmSquad === t && m.tm && m.tm.alive && !m.tm.hidden ? m.tm : pickVictim(t, m);
      if (!v) break;
      const d = Math.sqrt(dist2(m.x, m.z, v.x, v.z)) - (t.isStruct ? t.radius : 0) - (s.air || t.air ? 0 : 0);
      if (d > W.range * (s.def.scale || 1) ** 0 || (W.minRange && d < W.minRange && m.weapons.length > 1)) continue;
      if (SO_NAV && !losClear(m.x, m.z, v.x, v.z)) continue;
      m.tm = v; m.tmSquad = t;
      fireWeapon(s, m, W, t, v);
      if (m.ammo) ammoSpend(m, key);
      return;
    }
  }
  m.cd = 0.15; // nothing in range: check again shortly
}
function fireWeapon(s, m, W, t, v) {
  m.shots = ((m.shots || 0) + 1) & 0x7fff; m.lastW = W; m.fair = !!t.air; s.lastShot = G.time;
  m.cd = W.cd * rand(0.85, 1.15); m.recoil = 1; m.aimT = 1.4; m.fx = v.x; m.fz = v.z;
  const sc = (s.def.scale || 1) * visK();
  const h = (MUZ_H[s.def.rig] || 1) * sc;
  const fy = Math.sin(m.yaw), fz = Math.cos(m.yaw);
  const mx = m.x + fy * 0.6 * sc, my = m.y + h, mz = m.z + fz * 0.6 * sc;
  const vy = v.y + (t.isStruct ? 0 : t.air ? 0 : (t.def && (t.def.rig === 'warden' || t.def.rig === 'beast') ? 1.5 : 1.2));
  const dmg = W.dmg * dmgMult(s.team, W) * (1 + 0.1 * s.rank) * (DMG[W.type][t.armor] ?? 1) * (s.inBunker ? BUNKER.dmgBonus : 1) * (s.op ? 1.35 : 1) * (SO_NAV && !t.isStruct ? coverFactor(v, m.x, m.z) : 1); // elite operators; cover halves fire
  const col = W.color !== undefined ? (W._c || (W._c = new THREE.Color(W.color))) : COL.flash;
  sfx(W.snd, m.x, m.z);
  switch (W.fx) {
    case 'tracer': case 'tracerSoft':
      muzzle(mx, my, mz, col, W.fx === 'tracerSoft' ? 0.35 : 0.7);
      TR.add(mx, my, mz, v.x + rand(-0.3, 0.3), vy + rand(-0.3, 0.3), v.z + rand(-0.3, 0.3), col, W.fx === 'tracerSoft' ? 120 : 190);
      hitSpark(v.x, vy, v.z, t);
      damageSquad(t, dmg, s);
      break;
    case 'pellets':
      muzzle(mx, my, mz, col, 1.0);
      for (let i = 0; i < 4; i++) TR.add(mx, my, mz, v.x + rand(-0.8, 0.8), vy + rand(-0.5, 0.5), v.z + rand(-0.8, 0.8), col, 150, 0.25);
      hitSpark(v.x, vy, v.z, t);
      damageSquad(t, dmg, s);
      break;
    case 'melee':
      m.recoil = 1;
      SMOKE.spawn(v.x, vy, v.z, rand(-1, 1), 1, rand(-1, 1), 0.4, 0.3, 0.6, COL.blood, COL.smoke, 0.8, 3, 1);
      damageSquad(t, dmg, s);
      break;
    default:
      muzzle(mx, my, mz, col, 0.9);
      PROJ.push({ x: mx, y: my, z: mz, t, v, ty: vy - v.y, W, dmg, src: s, team: s.team, speed: W.speed, life: 0, col, arc: W.fx === 'cannon' ? 0.25 : 0 });
  }
}
function hitSpark(x, y, z, t) {
  if (Math.random() < 0.5) return;
  const c = t.isStruct || t.armor === 'light' ? COL.fire : t.team === TEAM_E ? COL.blood : COL.flash;
  FX.spawn(x + rand(-0.3, 0.3), y, z + rand(-0.3, 0.3), rand(-2, 2), rand(1, 3), rand(-2, 2), 0.15, 0.35, 0.1, c, COL.fire2, 1, 6);
}
function throwGrenade(s, m, x, z, kind) {
  const y = m.y + 1.2;
  netEv(['gren', m.x, y, m.z, x, z, kind, 1.0 + Math.sqrt(dist2(m.x, m.z, x, z)) * 0.03]);
  m.recoil = 1; m.aimT = 1; m.fx = x; m.fz = z;
  PROJ.push({ x: m.x, y, z: m.z, gx: x, gz: z, gy: heightAt(x, z), sx: m.x, sy: y, sz: m.z, life: 0, dur: 1.0 + Math.sqrt(dist2(m.x, m.z, x, z)) * 0.03,
    grenade: kind, src: s, team: s.team });
}
function updateProjectiles(dt) {
  for (let i = PROJ.length - 1; i >= 0; i--) {
    const p = PROJ[i];
    p.life += dt;
    if (p.grenade) {
      const k = Math.min(1, p.life / p.dur);
      p.x = lerp(p.sx, p.gx, k); p.z = lerp(p.sz, p.gz, k); p.y = lerp(p.sy, p.gy + 0.2, k) + Math.sin(k * Math.PI) * 6;
      const plasma = p.grenade === 'plasmaGren';
      FX.spawn(p.x, p.y, p.z, 0, 0, 0, 0.12, plasma ? 0.6 : 0.3, 0.1, plasma ? COL.plasma : COL.fire, plasma ? COL.plasma2 : COL.fire2, 1);
      if (k >= 1) {
        PROJ.splice(i, 1);
        if (plasma) { explosion(p.x, p.y, p.z, 2.2, 'plasma'); areaDamage(p.x, p.z, 3.2, 55, 'plasma', p.team, p.src, false); }
        else { explosion(p.x, p.y, p.z, 2.4, 'fire'); areaDamage(p.x, p.z, 4.5, 30, 'blast', p.team, p.src, false); }
        sfx('boom', p.x, p.z, 0.4);
      }
      continue;
    }
    const ty = p.v.y + p.ty;
    const dx = p.v.x - p.x, dy = ty - p.y, dz = p.v.z - p.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const st = p.speed * dt;
    if (d <= st + 0.3 || p.life > 4) {
      PROJ.splice(i, 1);
      const W = p.W;
      if (W.splash) {
        explosion(p.v.x, ty, p.v.z, W.splash * 0.8, W.fx === 'cannon' ? 'bio' : 'fire');
        sfx('boom', p.x, p.z, 0.35);
        if (p.t.alive) damageSquad(p.t, p.dmg * 0.6, p.src);
        areaDamage(p.v.x, p.v.z, W.splash, W.dmg * 0.4 * dmgMult(p.team, W), W.type, p.team, p.src, p.t.air);
      } else {
        const kind = W.fx === 'missile' ? 'fire' : (W.color === 0xe58bff ? 'purple' : 'plasma');
        explosion(p.v.x, ty, p.v.z, W.fx === 'missile' ? 1.4 : 0.6, kind);
        if (p.t.alive) damageSquad(p.t, p.dmg, p.src);
      }
      continue;
    }
    p.x += dx / d * st; p.y += dy / d * st + (p.arc ? Math.sin(Math.min(1, p.life * 2) * Math.PI) * p.arc : 0); p.z += dz / d * st;
    if (p.W.fx === 'rocket' || p.W.fx === 'missile') {
      FX.spawn(p.x, p.y, p.z, 0, 0, 0, 0.1, 0.6, 0.2, COL.flash, COL.fire, 1);
      SMOKE.spawn(p.x, p.y, p.z, rand(-0.3, 0.3), rand(0.2, 0.6), rand(-0.3, 0.3), p.W.fx === 'missile' ? 0.8 : 1.4, 0.3, 1.2, COL.smoke, COL.smoke, 0.5, -0.3, 1);
    } else {
      FX.spawn(p.x, p.y, p.z, 0, 0, 0, 0.12, p.W.fx === 'cannon' ? 1.6 : 0.7, 0.2, p.col, p.col, 1);
    }
  }
}
function areaDamage(x, z, r, dmg, type, team, src, hitAir) {
  const rr = r * r;
  for (const s of SQUADS) {
    if (s.team === team || !s.alive || (s.air && !hitAir)) continue;
    if (dist2(x, z, s.x, s.z) > (r + s.radius + 4) ** 2) continue;
    let n = 0, tot = 0;
    for (const m of s.members) if (m.alive && !m.hidden) { tot++; if (dist2(x, z, m.x, m.z) < rr) n++; }
    if (n) damageSquad(s, dmg * (DMG[type][s.def.armor] ?? 1) * (0.6 + 0.4 * n / Math.max(1, tot)) * Math.min(n, 3) / 1.5, src);
  }
  for (const t of STRUCTS) {
    if (t.team === team || !t.alive) continue;
    if (Math.sqrt(dist2(x, z, t.x, t.z)) < r + t.radius) t.damage(dmg * (DMG[type].struct ?? 1), src);
  }
}

// ---------- turrets ----------
function updateTurret(t, dt) {
  if (!t.alive) return;
  const W = WEAPONS[t.weapon];
  t.scan -= dt; t.cd -= dt;
  if (t.scan <= 0) {
    t.scan = 0.3;
    t.target = null;
    let bd = 1e9;
    for (const s of SQUADS) {
      if (s.team === t.team || !s.alive || !targetable(s)) continue;
      if (s.air ? !W.air : !W.ground) continue;
      const d = dist2(t.x, t.z, s.x, s.z);
      if (d > (W.range + 2) ** 2) continue;
      const sc = s.def.armor === t.prefer || (t.prefer === 'light' && s.def.armor === 'heavy') ? d * 0.3 : d;   // specialty first, anything else it can hit after
      if (sc < bd) { bd = sc; t.target = s; }
    }
  }
  const head = t.model.userData.head;
  if (t.target && t.target.alive) {
    const v = t.tv && t.tv.alive && !t.tv.hidden && t.tvSquad === t.target ? t.tv : (t.tv = pickVictim(t.target, t), t.tvSquad = t.target, t.tv);
    if (!v) return;
    const want = Math.atan2(v.x - t.x, v.z - t.z);
    t.yaw = angLerp(t.yaw, want, Math.min(1, dt * 5));
    head.rotation.y = t.yaw;
    const aligned = Math.abs(((want - t.yaw + 9.42) % 6.283) - 3.14) < 0.15;
    if (t.cd <= 0 && aligned && Math.sqrt(dist2(t.x, t.z, v.x, v.z)) <= W.range) {
      const mz = t.model.userData.muzzles[(t.mi = (t.mi || 0) + 1) % t.model.userData.muzzles.length];
      _v1.copy(mz).applyAxisAngle(UP, t.yaw).add(t.model.position);
      const fake = { x: _v1.x, z: _v1.z, y: _v1.y - 1.3, yaw: t.yaw, recoil: 0, aimT: 0, cd: 0 };
      fireWeapon({ team: t.team, def: { rig: 'trooper' }, rank: 0, air: false, isStruct: true, x: t.x, z: t.z }, fake, W, t.target, v);
      t.cd = fake.cd;
      head.position.z = -0.25;
    }
  } else head.rotation.y = t.yaw = t.yaw + dt * 0.2;
  head.position.z = lerp(head.position.z, 0, Math.min(1, dt * 6));
}

// ---------- hellpods ----------
function tryDrop(x, z) {
  const d = UNITS.odst;
  if (G.charges < 1) { say('Drop racks reloading.', true); return false; }
  if (G.supply < d.cost) { say('Insufficient supply.', true); return false; }
  if (popUsed() + d.pop > popCap()) { say('Population cap reached. Research Logistics at the Armory.', true); return false; }
  x = clamp(x, -MAP_HALF + 5, MAP_HALF - 5); z = clamp(z, -MAP_HALF + 5, MAP_HALF - 5);
  G.supply -= d.cost; G.charges--; G.dropped++;
  if (!G.reloading) { G.reloading = true; G.reloadT = podReload(); }
  const s = makeSquad(d, TEAM_P, x, z, Math.PI);
  s.ax = x; s.az = z; s.owner = ACTOR;
  const order = s.members.slice().sort(() => Math.random() - 0.5);
  order.forEach((m, k) => {
    m.hidden = true;
    const px = x + (m.x - x) * 2.3 + rand(-0.4, 0.4), pz = z + (m.z - z) * 2.3 + rand(-0.4, 0.4);
    later(k * 0.16 + rand(0, 0.08), () => launchPod(px, pz, s, m, false, Math.atan2(x - px, z - pz)));
  });
  if (Math.random() < 0.5) radio(['Green light. Jump.', 'Pods away!', 'Drop drop drop!', 'Pods inbound. Clear the LZ!', 'Team deploying, stand by.'][Math.floor(rand(0, 5))]);
  if ((s.owner || 0) === G.me) nwVoice('drop');
  return true;
}
// Air Pad / Vehicle Bay: orbital drops that cost supply instead of pod charges
function tryVehicleDrop(kind, x, z) {
  const tank = kind === 'tank', d = tank ? UNITS.hovertank : UNITS.drone, mod = tank ? 'vehbay' : 'airpad';
  if (!countModules(mod)) { say(`Build a ${MODULES[mod].name} at the command post first.`, true); return false; }
  if (G.supply < d.cost) { say('Insufficient supply.', true); return false; }
  if (popUsed() + d.pop > popCap()) { say('Population cap reached. Research Logistics at the Armory.', true); return false; }
  x = clamp(x, -MAP_HALF + 8, MAP_HALF - 8); z = clamp(z, -MAP_HALF + 8, MAP_HALF - 8);
  G.supply -= d.cost; G.dropped++;
  const s = makeSquad(d, TEAM_P, x, z, Math.PI);
  s.ax = x; s.az = z; s.owner = ACTOR;
  if (tank) {
    // each tank rides its own re-entry burn down
    s.members.forEach((m, k) => { m.hidden = true; m.arriveKind = 'drop'; m.arrive = 0; later(k * 0.45, () => { m.hidden = false; sfx('whoosh', m.x, m.z, 0.8); }); });
    radio('Vans inbound by heavy drop. Clear the LZ!');
  } else {
    // one big hive pod; the drones lift out of it once it opens
    for (const m of s.members) { m.hidden = true; m.x = x; m.z = z; }
    launchPod(x, z, null, null, false, rand(0, 6.28));
    const p = PODS[PODS.length - 1]; p.hive = s; p.scale = 1.75;
    radio('Copy, drone overwatch inbound. Swarm launches on landing.'); nwVoice('drones');
  }
  return true;
}
function launchPod(x, z, s, m, reinforce = false, yaw = rand(0, 6.28)) {
  const gy = heightAt(x, z);
  const sx = x - 90 + rand(-8, 8), sz = z - 110 + rand(-8, 8), sy = gy + 340;
  const pod = { x: sx, y: sy, z: sz, sx, sy, sz, tx: x, ty: gy - 0.55, tz: z, t: 0, dur: 1.9 + rand(-0.1, 0.1), landed: false, lt: 0, s, m, reinforce, open: 0, heat: 1, tilt: { x: rand(-0.12, 0.12), z: rand(-0.12, 0.12) }, yaw };
  PODS.push(pod);
  sfx('whoosh', x, z, 0.7);
  netEv(['pod', sx, sy, sz, x, gy - 0.55, z, pod.dur, yaw, pod.tilt.x, pod.tilt.z]);
}
function updatePods(dt) {
  for (let i = PODS.length - 1; i >= 0; i--) {
    const p = PODS[i];
    if (!p.landed) {
      p.t += dt;
      const k = Math.min(1, p.t / p.dur);
      const e = k * k * 0.25 + k * 0.75;
      p.x = lerp(p.sx, p.tx, e); p.y = lerp(p.sy, p.ty, e); p.z = lerp(p.sz, p.tz, e);
      for (let j = 0; j < 2; j++) FX.spawn(p.x + rand(-0.3, 0.3), p.y + rand(0, 1), p.z + rand(-0.3, 0.3), rand(-1, 1), rand(4, 10), rand(-1, 1), rand(0.2, 0.4), rand(1.2, 2.2), 0.4, COL.vapor, COL.cyan, 0.5);
      if (Math.random() < 0.8) SMOKE.spawn(p.x, p.y + 2, p.z, rand(-1, 1), rand(1, 3), rand(-1, 1), rand(1.5, 3), 1.2, 3.5, COL.vapor2, COL.mist, 0.45, -0.2, 0.6);
      if (k >= 1) {
        p.landed = true; p.lt = 0;
        dustBurst(p.tx, p.tz, 7);
        sfx('pod', p.tx, p.tz, 0.8);
        if (NET.role !== 'guest') areaDamage(p.tx, p.tz, 4.5, 60, 'blast', TEAM_P, null, false);
        const dc = Math.sqrt(dist2(p.tx, p.tz, CAM.x, CAM.z));
        CAM.shake = Math.max(CAM.shake, clamp(1 - dc / 150, 0, 1) * 0.5);
      }
    } else {
      p.lt += dt;
      p.heat = Math.max(0, 1 - p.lt / 3);
      if (p.lt > 0.35) p.open = Math.min(1, p.open + dt * 3);
      if (p.lt < 3 && Math.random() < 0.3) SMOKE.spawn(p.x + rand(-0.6, 0.6), p.y + 2.5, p.z + rand(-0.6, 0.6), 0, rand(0.5, 1.5), 0, 2, 0.6, 2, COL.smoke, COL.smoke, 0.35, -0.2, 0.5);
      if (p.hive && p.open >= 1) {
        const s = p.hive; p.hive = null;
        if (s.alive) s.members.forEach((m, k) => { m.x = p.x + rand(-1, 1); m.z = p.z + rand(-1, 1); m.y = p.y + 2; m.arrive = 0; m.arriveKind = 'rise'; later(k * 0.12, () => { m.hidden = false; }); });
      }
      if (p.m && p.open >= 1) {
        const s = p.s, m = p.m; p.m = null;
        if (s.alive) {
          const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
          m.x = p.x + fx * 1.3; m.z = p.z + fz * 1.3; m.yaw = p.yaw; m.y = heightAt(m.x, m.z);
          if (p.reinforce) {
            if (aliveMembers(s) < s.count) {
              const dead = s.members.find(o => !o.alive && o.gone) || s.members.find(o => !o.alive);
              if (dead) { Object.assign(m, { i: dead.i, ox: dead.ox, oz: dead.oz }); s.members[s.members.indexOf(dead)] = m; m.weapons = UNITS.odst.loadout[m.i].slice(); applyKit(s); s.hp = Math.min(s.hp + s.hpPer, aliveMembers(s) * s.hpPer); }
            }
          } else m.hidden = false;
        }
      }
      if (p.crate && p.lt > 10) p.lt = 10;   // supply pods stay until emptied
      if (p.lt > 12) p.y -= dt * 1.5;
      if (p.lt > 15) PODS.splice(i, 1);
    }
  }
}
function reinforce(s) {
  if (!s.alive || s.def !== UNITS.odst || s.reinCd > 0) return 0;
  const missing = s.count - aliveMembers(s);
  if (missing <= 0) return 0;
  if (G.charges < 1) { say('Drop racks reloading: reinforcing needs a pod charge.', true); return 0; }
  G.charges--; s.reinCd = 20;
  if (!G.reloading) { G.reloading = true; G.reloadT = podReload(); }
  for (let k = 0; k < missing; k++) {
    const m = makeMember(s, 0, { x: 0, z: 0 });
    m.hidden = false;
    const a = rand(0, 6.28), px = s.x + Math.sin(a) * rand(3.5, 5), pz = s.z + Math.cos(a) * rand(3.5, 5);
    later(k * 0.2, () => launchPod(px, pz, s, m, true, Math.atan2(s.x - px, s.z - pz)));
  }
  return missing;
}

// ---------- alien arrivals ----------
// skitters burrow up from underground, thralls phase-teleport in
function alienArrive(def, x, z, kind, order) {
  const s = makeSquad(def, TEAM_E, x, z, Math.atan2(BASE.x - x, BASE.z - z));
  toughen(s);
  for (const m of s.members) { m.hidden = true; m.arriveKind = kind; m.arrive = 0; }
  s.order = 'amove'; s.tx = BASE.x + rand(-8, 8); s.tz = BASE.z + rand(-8, 8);
  if (order) Object.assign(s, order);
  s.members.forEach((m, k) => later(k * 0.15 + rand(0, 0.5), () => {
    m.hidden = false;
    if (kind === 'burrow') {
      for (let i = 0; i < 10; i++) SMOKE.spawn(m.x, m.y + 0.3, m.z, rand(-3, 3), rand(2, 6), rand(-3, 3), rand(1, 2), 0.6, 2.4, COL.dust, COL.dust2, 0.8, 6, 1.5);
      scorch(m.x, m.z, 1.4);
    } else {
      for (let i = 0; i < 18; i++) FX.spawn(m.x + rand(-0.3, 0.3), m.y + rand(0, 6), m.z + rand(-0.3, 0.3), 0, rand(-2, 2), 0, rand(0.3, 0.6), rand(0.6, 1.2), 0.1, COL.white, COL.plasma, 1);
      shockRing(m.x, m.z, 2, 0x63ffd8, 0.4);
    }
  }));
  return s;
}
function telegraphArrival(def, x, z, kind, delay = 4, order) {
  WARN.push({ x, z, t: G.time, until: G.time + delay + 2, kind });
  telegraphFx(x, z, kind, delay);
  netEv(['tel', x, z, kind, delay]);
  later(delay, () => { if (SQUADS.filter(s => s.team === TEAM_E && s.alive).length < ENEMY_SQUAD_CAP) alienArrive(def, x, z, kind, order); });
}
function telegraphFx(x, z, kind, delay) {
  const tick = () => {
    if (kind === 'burrow') for (let i = 0; i < 4; i++) { const a = rand(0, 6.28), r = rand(0, 6); SMOKE.spawn(x + Math.cos(a) * r, heightAt(x, z) + 0.2, z + Math.sin(a) * r, 0, rand(0.5, 2), 0, 1.5, 0.8, 2.5, COL.dust, COL.dust2, 0.6, 0, 1); }
    else { if (Math.random() < 0.5) shockRing(x, z, 6, 0x3fae94, 0.9); for (let i = 0; i < 6; i++) FX.spawn(x + rand(-4, 4), heightAt(x, z) + 0.5, z + rand(-4, 4), 0, rand(3, 8), 0, 0.5, 0.6, 0.1, COL.plasma, COL.purple, 1); }
  };
  for (let t = 0; t < delay; t += 0.45) later(t, tick);
}

// ---------- waves (Onslaught) ----------
function planWave(n) {
  const lanes = n < 3 ? 1 : n < 7 ? 2 : n < 13 ? 3 : n < 20 ? 4 : 5;
  const pool = n < 4 ? [0, 1, 2] : [0, 1, 2, 3, 4];
  const chosen = [];
  while (chosen.length < lanes) { const l = pool[Math.floor(rand(0, pool.length))]; if (!chosen.includes(l)) chosen.push(l); }
  return chosen;
}
// each lane is held by one alien faction: the Brood come from the north / west, the Ascendancy from the north-east / east
const LANE_FAC = ['brood', 'ascendancy', 'brood', 'ascendancy', 'brood'];
const WAVE_OPTS = {
  brood: { cheap: 'skitter', list: [['skitter', 2, 1], ['spitter', 2.5, 2], ['wraith', 5, 3], ['carapace', 6, 4]], heavy: ['carapace', 'wraith'] },
  ascendancy: { cheap: 'thrall', list: [['thrall', 2, 1], ['seraph', 5, 3], ['warden', 6, 4]], heavy: ['warden', 'seraph'] },
};
function composeWave(n, budget, fac = 'brood') {
  const W = WAVE_OPTS[fac];
  const heavy = n >= 10 ? W.list.filter(o => o[1] >= 5) : [];
  const opts = [...W.list, ...heavy].filter(o => n >= o[2]);
  const out = [];
  while (budget > 1.5) {
    const o = opts[Math.floor(rand(0, opts.length))];
    if (o[1] > budget) { if (budget >= 2) { out.push(W.cheap); budget -= 2; } else break; continue; }
    out.push(o[0]); budget -= o[1];
  }
  return out;
}
function spawnWave() {
  G.wave++;
  const n = G.wave;
  const lanes = G.plannedLanes || planWave(n);
  G.plannedLanes = null; G.warned = false;
  const boss = n % 5 === 0;
  const budget = (5 + n * 3.4 + Math.max(0, n - 15) * 1.5) * (NET.role === 'host' || SPLIT.on ? 1.5 : 1); // co-op: bigger waves
  G.threat = threatFor(n);
  G.waveSpawning = true;
  for (const li of lanes) {
    const L = LANES[li];
    const fac = LANE_FAC[li];
    const units = composeWave(n, budget / lanes.length + (boss ? 6 : 0), fac);
    if (boss) for (let b = 0; b < Math.ceil(n / 5); b++) units.push(...WAVE_OPTS[fac].heavy);
    units.forEach((u, k) => {
      later(k * 1.6, () => {
        if (SQUADS.filter(s => s.team === TEAM_E && s.alive).length >= ENEMY_SQUAD_CAP) { G.threat += 0.02; return; } // overflow -> tougher
        const x = L.x + rand(-18, 18), z = L.z + rand(-18, 18);
        const s = makeSquad(UNITS[u], TEAM_E, x, z, Math.atan2(BASE.x - x, BASE.z - z));
        toughen(s);
        s.order = 'amove';
        // waypoint midway (slight flanking variety), then the base
        const mx = lerp(x, BASE.x, 0.5) + rand(-30, 30), mz = lerp(z, BASE.z, 0.5) + rand(-30, 30);
        s.tx = mx; s.tz = mz; s.path = [{ x: BASE.x + rand(-10, 10), z: BASE.z + rand(-10, 10) }];
      });
    });
  }
  // infiltrators: burrowing broods and teleporting thralls near the firebase
  if (n >= 2) {
    const k = Math.min(8, Math.floor((n - 1) / 3) + 1);
    for (let i = 0; i < k; i++) {
      const a = rand(-Math.PI * 0.9, Math.PI * 0.9) + Math.PI, r = rand(60, 110);
      const x = BASE.x + Math.sin(a) * r, z = BASE.z + Math.cos(a) * r;
      const burrow = n < 3 || Math.random() < 0.5;
      later(10 + i * 6 + rand(0, 6), () => {
        telegraphArrival(burrow ? UNITS.skitter : UNITS.thrall, x, z, burrow ? 'burrow' : 'warp', 4);
        radio(burrow ? 'Contacts breaching from the service tunnels near the base!' : 'Hard-light signatures. Augments phasing in!', true);
        sfx('alert');
        if (n >= 6) later(0.8, () => telegraphArrival(burrow ? UNITS.skitter : UNITS.thrall, x + rand(-10, 10), z + rand(-10, 10), burrow ? 'burrow' : 'warp', 4));
      });
    }
  }
  nwVoice('wave', { augments: lanes.some(l => LANE_FAC[l] === 'ascendancy') });
  banner(boss ? `WAVE ${n} — HEAVY ASSAULT` : `WAVE ${n}`, lanes.map(l => `${FACTIONS[LANE_FAC[l]].short} from the ${LANES[l].name}`).join(' · ') + (G.threat > 1.01 ? ` · threat ×${G.threat.toFixed(2)}` : ''));
  sfx('alert');
  G.nextWaveT = Math.max(40, 72 - n * 1.5);
  later(lanes.length * 12 + 20, () => { G.waveSpawning = false; });
}
function updateWaves(dt) {
  G.nextWaveT -= dt;
  if (!G.warned && G.nextWaveT < 15) {
    G.warned = true; G.plannedLanes = planWave(G.wave + 1);
    radio(`Long-range scans: hostiles massing ${G.plannedLanes.map(l => LANES[l].name).join(' & ')}. ETA 15 seconds.`, true);
    for (const l of G.plannedLanes) WARN.push({ x: LANES[l].x, z: LANES[l].z, t: G.time, until: G.time + 40, kind: 'lane' });
  }
  if (G.nextWaveT <= 0) spawnWave();
  // wave cleared bonus: everything dead and the wave has finished spawning
  if (G.wave > 0 && !G.waveSpawning && !G.clearedWave && !SQUADS.some(s => s.team === TEAM_E && s.alive)) {
    G.clearedWave = true;
    const bonus = 60 + G.wave * 12;
    G.supply += bonus;
    radio(`Wave ${G.wave} cleared. Logistics bonus +${bonus} supply.`); nwVoice('clear');
    sfx('done');
  }
  if (G.waveSpawning) G.clearedWave = false;
}

// ---------- orbital lance ----------
let lanceMesh, lanceAim;
function initLance() {
  lanceMesh = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 600, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xbff4ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  lanceMesh.visible = false; scene.add(lanceMesh);
  lanceAim = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 600, 6, 1, true), new THREE.MeshBasicMaterial({ color: 0xff3a2a, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }));
  lanceAim.visible = false; scene.add(lanceAim);
}
function fireLance(x, z) {
  if (G.lanceCd > 0) return say('Overwatch strike recharging.', true);
  G.lanceCd = LANCE_CD;
  const y = heightAt(x, z);
  lanceFx(x, z);
  netEv(['lance', x, z]);
  radio('Overwatch strike authorized. Danger close, impact in 3!'); nwVoice('strike');
  sfx('alert');
  later(2.6, () => areaDamage(x, z, 13, 700, 'blast', TEAM_P, null, true));
}
// the lance's look (aim beam, strike, blast) -- also replayed on the co-op guest
function lanceFx(x, z) {
  const y = heightAt(x, z);
  lanceAim.visible = true; lanceAim.position.set(x, y + 300, z);
  later(2.6, () => {
    lanceAim.visible = false;
    lanceMesh.visible = true; lanceMesh.position.set(x, y + 300, z); lanceMesh.userData.t = 0;
    for (let i = 0; i < 4; i++) later(i * 0.12, () => explosion(x + rand(-5, 5), y + 1, z + rand(-5, 5), 6));
    shockRing(x, z, 30, 0xbff4ff, 1.0); scorch(x, z, 12);
    sfx('lance', x, z, 1.5); sfx('boom', x, z, 1.5);
    CAM.shake = 1.2;
  });
}
function updateLance(dt) {
  if (lanceMesh.visible) {
    const t = (lanceMesh.userData.t += dt);
    const k = t / 1.1;
    lanceMesh.scale.set(4 * (1 - k * 0.7), 1, 4 * (1 - k * 0.7));
    lanceMesh.material.opacity = Math.max(0, 1 - k);
    if (k >= 1) lanceMesh.visible = false;
  }
  if (lanceAim.visible) lanceAim.material.opacity = 0.4 + Math.sin(G.time * 30) * 0.3;
}

// ---------- frag volley ----------
function fragVolley(s, x, z) {
  if (!G.research.frag || s.fragCd > 0 || !s.alive || s.def !== UNITS.odst) return false;
  if (Math.sqrt(dist2(s.x, s.z, x, z)) > 26) return false;
  s.fragCd = FRAG_CD;
  s.members.forEach((m, k) => { if (m.alive && !m.hidden) later(k * 0.12, () => m.alive && throwGrenade(s, m, x + rand(-3, 3), z + rand(-3, 3), 'frag')); });
  return true;
}

// ---------- main sim tick ----------
function simStep(dt) {
  G.time += dt;
  for (let i = EVENTS.length - 1; i >= 0; i--) if (EVENTS[i].t <= G.time) { const e = EVENTS[i]; EVENTS.splice(i, 1); e.fn(); }
  G.supply += income() * dt;
  if (G.running && !G.over && !C2.on) updateObjectives(dt);
  for (const P of G.pl) {
    if (P.reloading) {
      P.reloadT -= dt;
      if (P.reloadT <= 0) {
        P.charges = Math.min(POD_MAX, P.charges + 1);
        if (P.charges < POD_MAX) P.reloadT += podReload(); else P.reloading = false;
      }
    }
    P.lanceCd = Math.max(0, P.lanceCd - dt);
  }
  for (const s of SQUADS) updateSquad(s, dt);
  separateSquads(dt);
  for (const t of STRUCTS) if (t.kind === 'turret') updateTurret(t, dt);
  for (let i = BUNKERS.length - 1; i >= 0; i--) if (BUNKERS[i].alive) updateBunker(BUNKERS[i], dt);
  updateProjectiles(dt);
  updatePods(dt);
  updateBase(dt);
  updateLance(dt);
  if (G.gameMode === 'specops') updateSpecOps(dt); else if (G.gameMode === 'skirmish' || G.gameMode === 'c2') { updateHive(dt); updateC2(dt); } else updateWaves(dt);
  // cleanup
  for (let i = SQUADS.length - 1; i >= 0; i--) {
    const s = SQUADS[i];
    if (!s.alive && s.members.every(m => m.gone || (!m.alive && m.dead > 8) || m.hidden)) SQUADS.splice(i, 1);
  }
  for (let i = STRUCTS.length - 1; i >= 0; i--) if (!STRUCTS[i].alive && STRUCTS[i] !== BASE) STRUCTS.splice(i, 1);
  WARN = WARN.filter(w => w.until > G.time);
}
function separateSquads(dt) {
  const n = SQUADS.length;
  for (let i = 0; i < n; i++) {
    const a = SQUADS[i]; if (!a.alive || a.inBunker) continue;
    for (let j = i + 1; j < n; j++) {
      const b = SQUADS[j]; if (!b.alive || b.inBunker || a.air !== b.air) continue;
      const r = (a.radius + b.radius) * 0.9;
      const dx = b.x - a.x, dz = b.z - a.z, d2 = dx * dx + dz * dz;
      if (d2 > r * r || d2 < 1e-6) continue;
      if (a.team !== b.team && (a.def.melee || b.def.melee)) continue;
      const d = Math.sqrt(d2), push = (r - d) * 0.5 * Math.min(1, dt * 4);
      const ux = dx / d, uz = dz / d;
      a.x -= ux * push; a.z -= uz * push; b.x += ux * push; b.z += uz * push;
    }
    // keep ground units off the HQ footprint
    if (!a.air && BASE.alive) {
      const d = Math.sqrt(dist2(a.x, a.z, BASE.x, BASE.z));
      const R0 = C2.on ? 10.5 : 15;
      if (d < R0 && d > 0.01) { a.x = BASE.x + (a.x - BASE.x) / d * R0; a.z = BASE.z + (a.z - BASE.z) / d * R0; }
      if (HIVEST.on) { const h = Math.sqrt(dist2(a.x, a.z, HIVE_POS.x, HIVE_POS.z)); if (h < 12 && h > 0.01) { a.x = HIVE_POS.x + (a.x - HIVE_POS.x) / h * 12; a.z = HIVE_POS.z + (a.z - HIVE_POS.z) / h * 12; } }
    }
  }
}

// ---------- render units into rigs ----------
const ANIM = { idx: 0, fall: 1, moving: 0, walk: 0, aim: 0, recoil: 0, weapon: null, bank: 0, heat: 0, open: 0, atint: null, ptint: null };
const NW_SPOT = [];
function renderUnits() {
  if (NW_SPOT.length) { const s = NW_SPOT[0]; nwVoice('contact', { x: s.x, z: s.z, key: s.def.key, n: NW_SPOT.length }); NW_SPOT.length = 0; }
  for (const k in RIGS) RIGS[k].begin();
  for (const s of SQUADS) {
    const rig = RIGS[s.def.rig];
    const sc = (s.def.scale || 1) * visK();
    const fogged = s.team === TEAM_E;
    if (fogged && !s.spotted && G.running && s.alive && s.members.some(m => m.alive && !m.hidden && fowVisible(m.x, m.z))) { s.spotted = true; NW_SPOT.push(s); }
    for (const m of s.members) {
      if (m.hidden || m.gone) continue;
      if (fogged && !fowVisible(m.x, m.z)) continue;
      let y = m.y, rx = 0, rz = 0, sy = 1, sxz = 1;
      if (!m.alive) {
        const f = Math.min(1, m.dead / 0.45);
        if (s.air) { rz = m.bank; rx = 0.4; }
        else rx = -f * 1.45;
        if (m.dead > 4 && !s.air) y -= (m.dead - 4) * 0.35;
      } else if (m.arrive < 1) {
        const k = clamp((m.arrive - 0) / 1, 0, 1);
        if (m.arriveKind === 'burrow') { y -= (1 - k) * 1.6 * sc; rx = (1 - k) * -0.8; }
        else if (m.arriveKind === 'drop') { y += (1 - k) ** 2 * 140; rx = (1 - k) * 0.3; }
        else { sy = k * k; sxz = 1 + (1 - k) * 0.6; }
      } else if (s.def.rig === 'thrall') rz = Math.sin(m.walk) * 0.1 * m.moving; // waddle
      _e.set(rx, m.yaw, rz + (s.air && m.alive ? m.bank * 0.5 : 0), 'YXZ'); _q.setFromEuler(_e);
      _p.set(m.x, y, m.z); _s.set(sc * sxz, sc * sy, sc * sxz);
      _m2.compose(_p, _q, _s);
      ANIM.atint = PLAYER_COL[s.owner || 0]; ANIM.ptint = NET.role === 'solo' && !SPLIT.on ? PLATE_COL : PAULD_COL[s.owner || 0];
      ANIM.idx = s.def.variant ?? m.i; ANIM.sid = s.id; ANIM.moving = m.alive ? m.moving : 0; ANIM.walk = m.walk; ANIM.aim = m.alive ? m.aim : 0; ANIM.recoil = m.recoil; ANIM.bank = m.bank;
      ANIM.weapon = m.aim > 0.3 && m.tmSquad && m.tmSquad.air && m.weapons[0] === 'aa' ? 'aa' : (m.weapons[0] === 'aa' && !(m.tmSquad && m.tmSquad.air) ? m.weapons[1] : m.weapons[0]);
      if (m.aim > 0.3 && m.lastW && m.lastW._k !== 'aa' && m.weapons.includes(m.lastW._k)) ANIM.weapon = m.lastW._k;
      ANIM.weapon = WEAPON_LOOK[ANIM.weapon] || ANIM.weapon;
      const base = _mBase.copy(_m2);
      rig.push(base, ANIM);
    }
  }
  const pr = RIGS.pod;
  for (const p of PODS) {
    if (!p.landed) {
      _d.set(p.tx - p.sx, p.ty - p.sy, p.tz - p.sz).normalize();
      _q.setFromUnitVectors(DOWN, _d);
    } else { _e.set(p.tilt.x, p.yaw, p.tilt.z, 'YXZ'); _q.setFromEuler(_e); }
    _p.set(p.x, p.y, p.z); const ps = (p.scale || 1) * (G.gameMode === 'specops' ? 1 : 1.3); _s.set(ps, ps, ps);
    _mBase.compose(_p, _q, _s);
    ANIM.heat = p.landed ? p.heat : 1; ANIM.open = p.open; ANIM.fall = p.landed ? 1 : Math.min(1, p.t / p.dur);
    pr.push(_mBase, ANIM);
  }
  for (const k in RIGS) RIGS[k].end();
}
const _mBase = new THREE.Matrix4();
for (const k in WEAPONS) WEAPONS[k]._k = k;
const WEAPON_LOOK = { dmr: 'rifle' }; // weapons without their own model borrow one
