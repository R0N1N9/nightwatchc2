// ---------- camera ----------
const CAM = { x: HQ_POS.x, z: HQ_POS.z - 30, dist: 150, pitch: 0.95, shake: 0, minD: 30, maxD: 240, yaw: 0, tilt: 0, ir: false };
// convert a screen-space pan (right / down) into world movement for the current camera heading
function camPan(baseX, baseZ, sx, sy) {
  const c = Math.cos(CAM.yaw), s = Math.sin(CAM.yaw);
  CAM.x = clamp(baseX + sx * c + sy * s, -MAP_HALF, MAP_HALF);
  CAM.z = clamp(baseZ - sx * s + sy * c, -MAP_HALF, MAP_HALF + 40);
}
function updateCamera(dt) {
  const keys = KEYS;
  const sp = CAM.dist * 0.9 * dt;
  let mx = 0, mz = 0;
  // arrows always pan; WASD pans only when no squads are selected (A / S are attack-move / stop then)
  const wasd = !SELECTION.length && !keys.ctrl;
  if (keys.arrowup || (wasd && keys.w)) mz -= 1;
  if (keys.arrowdown || (wasd && keys.s)) mz += 1;
  if (keys.arrowleft || (wasd && keys.a)) mx -= 1;
  if (keys.arrowright || (wasd && keys.d)) mx += 1;
  if (MS.kind === 'mouse' && MS.inside && !MS.down && document.hasFocus()) {
    const e = 4;
    if (MS.x <= e) mx -= 1; if (MS.x >= VW - e) mx += 1;
    if (MS.y <= e) mz -= 1; if (MS.y >= VH - e) mz += 1;
  }
  if (mx || mz) camPan(CAM.x, CAM.z, mx * sp, mz * sp);
  // keyboard rotate / tilt: [ ]  and  , .
  if (keys['[']) CAM.yaw -= dt * 1.4; if (keys[']']) CAM.yaw += dt * 1.4;
  if (keys[',']) CAM.tilt = clamp(CAM.tilt - dt * 0.6, -0.4, 0.4); if (keys['.']) CAM.tilt = clamp(CAM.tilt + dt * 0.6, -0.4, 0.4);
  CAM.dist = lerp(CAM.dist, CAM.zoomT ?? CAM.dist, Math.min(1, dt * 8));
  CAM.shake = Math.max(0, CAM.shake - dt * 1.8);
  camPose(CAM.shake * CAM.shake * 1.6);
}
// place the 3D camera (and the shadow box / sky that follow it) from CAM
function camPose(sh = 0) {
  const pitch = clamp(lerp(0.82, 1.02, (CAM.dist - CAM.minD) / (CAM.maxD - CAM.minD)) + CAM.tilt, 0.45, 1.4);
  const gy = heightAt(CAM.x, CAM.z);
  const hz = Math.cos(pitch) * CAM.dist;
  camera.position.set(CAM.x + Math.sin(CAM.yaw) * hz + rand(-sh, sh), gy + Math.sin(pitch) * CAM.dist + rand(-sh, sh), CAM.z + Math.cos(CAM.yaw) * hz);
  camera.lookAt(CAM.x, gy, CAM.z);
  // shadow frustum follows view
  const r = CAM.dist * 1.1;
  const ax = CAM.x - Math.sin(CAM.yaw) * CAM.dist * 0.2, az = CAM.z - Math.cos(CAM.yaw) * CAM.dist * 0.2; // shadow box centred a little ahead of the view
  sun.position.set(ax + SUN_DIR.x * 300, gy + SUN_DIR.y * 300, az + SUN_DIR.z * 300);
  sun.target.position.set(ax, gy, az);
  const sc = sun.shadow.camera;
  if (sc.right !== r) { sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r; sc.updateProjectionMatrix(); }
  if (typeof SKY !== 'undefined') SKY.position.copy(camera.position);
  if (SPLIT.on) {
    // the half is drawn turned toward its player: roll the camera and keep the player's own vertical field of view
    const a = RW / RH, rot = viewRot(SPLIT.cur), side = Math.abs(rot) === 90;
    const fov = side ? 2 * Math.atan(Math.tan(18 * Math.PI / 180) / a) * 180 / Math.PI : 36;
    if (camera.aspect !== a || camera.fov !== fov) { camera.aspect = a; camera.fov = fov; camera.updateProjectionMatrix(); }
    if (rot) camera.rotateZ(rot * Math.PI / 180);
    camera.updateMatrixWorld();
  }
}

// ---------- picking ----------
const _ray = new THREE.Raycaster(), _ndc = new THREE.Vector2();
function groundPick(cx, cy) {
  if (SPLIT.on) ({ x: cx, y: cy } = viewToScr(SPLIT.cur, cx, cy));
  _ndc.set(cx / RW * 2 - 1, -(cy / RH) * 2 + 1);
  _ray.setFromCamera(_ndc, camera);
  const o = _ray.ray.origin, d = _ray.ray.direction;
  if (d.y > -0.01) return null;
  let h = 0, x = 0, z = 0;
  for (let i = 0; i < 5; i++) {
    const t = (h - o.y) / d.y;
    x = o.x + d.x * t; z = o.z + d.z * t;
    h = heightAt(x, z);
  }
  return { x, z };
}
const _proj = new THREE.Vector3();
function toScreen(x, y, z) {
  _proj.set(x, y, z).project(camera);
  const sx = (_proj.x + 1) / 2 * RW, sy = (1 - _proj.y) / 2 * RH, vis = _proj.z < 1 && _proj.z > -1;
  if (!SPLIT.on) return { x: sx, y: sy, vis };
  const p = scrToView(SPLIT.cur, sx, sy); p.vis = vis; return p;
}
function pickSquad(cx, cy, filter) {
  let best = null, bd = 26 * 26 * clamp(150 / CAM.dist, 0.6, 2);
  for (const s of SQUADS) {
    if (!s.alive || !filter(s)) continue;
    for (const m of s.members) {
      if (!m.alive || m.hidden) continue;
      if (s.team === TEAM_E && !fowVisible(m.x, m.z)) continue;
      const p = toScreen(m.x, m.y + (s.air ? 0 : 1), m.z);
      if (!p.vis) continue;
      const d = (p.x - cx) ** 2 + (p.y - cy) ** 2;
      if (d < bd) { bd = d; best = s; }
    }
  }
  return best;
}
function pickBaseThing(cx, cy, tight = false) {
  const g = groundPick(cx, cy); if (!g) return null;
  for (const b of BASES) {
    if (!b.alive || b.ready === false) continue;
    for (const sl of b.slots) if (sl.i < slotCount(b) && dist2(g.x, g.z, sl.x, sl.z) < 30) return { kind: 'slot', i: sl.i, base: b };
    for (const so of b.sockets) if (dist2(g.x, g.z, so.x, so.z) < 22) return { kind: 'socket', i: so.i, base: b };
    const r = b === BASE ? (tight ? 17 : 33) : (tight ? 11 : 20);
    if (dist2(g.x, g.z, b.x, b.z) < r * r) return { kind: 'hq', base: b };
  }
  const e = G.gameMode === 'skirmish' && pickExpansion(g);
  if (e) return { kind: 'site', site: e };
  return null;
}

// ---------- selection & commands ----------
let SELECTION = [];
const GROUPS = {};
let SEL_BASE = null; // null | {kind:'hq'|'slot'|'socket', i}
let SELECTION_PREV = [];
function setSelection(list, add = false) {
  if (!add) { for (const s of SELECTION) s.selected = false; SELECTION = []; }
  const before = new Set(SELECTION_PREV);
  for (const s of list) if (s.alive && s.team === TEAM_P && !SELECTION.includes(s)) { SELECTION.push(s); s.selected = true; }
  if (list.length) SEL_BASE = null;
  // a freshly picked team answers on the net
  const fresh = SELECTION.find(s => !before.has(s) && (s.owner || 0) === G.me && !s.isStruct);
  if (fresh && G.running) nwVoice('select', { s: fresh });
  SELECTION_PREV = SELECTION.slice();
  UI.dirty = true;
}
function selectBase(thing) { setSelection([]); SEL_BASE = thing || { kind: 'hq' }; UI.dirty = true; sfx('click'); }
function pruneSelection() {
  const before = SELECTION.length;
  SELECTION = SELECTION.filter(s => s.alive);
  if (SELECTION.length !== before) UI.dirty = true;
}
const MARKS = []; // move markers
// squads in the selection this player may command (their own, or a teammate's who shared control)
function myOrders() {
  const list = SELECTION.filter(s => canCtrl(s));
  if (!list.length && SELECTION.length) say('Those are your teammate\'s troops. They can share control from their top bar.', true);
  return list;
}
function issueMove(x, z, amove) {
  const list = myOrders();
  if (!list.length) return;
  act('move', { ids: list.map(s => s.id), x, z, amove });
  MARKS.push({ x, z, t: 0, c: amove ? '#ff2a4a' : '#30e0ff' });
  nwVoice(amove ? 'attack' : 'move', { s: list[0] });
  if (Math.random() < 0.25) radio(amove ? ['Moving to engage.', 'Weapons free, advancing.', 'Hunting.'][Math.floor(rand(0, 3))] : ['Copy, moving.', 'On the way.', 'Roger that.', 'Relocating.'][Math.floor(rand(0, 4))]);
}
function doMove(list, x, z, amove) {
  if (!list.length) return;
  // arrange squads in a grid facing the travel direction
  const cx = list.reduce((a, s) => a + s.x, 0) / list.length, cz = list.reduce((a, s) => a + s.z, 0) / list.length;
  const dir = Math.atan2(x - cx, z - cz);
  const cols = Math.ceil(Math.sqrt(list.length * 1.6)), sp = list.every(s => s.count === 1 && !s.def.air && s.def.rig !== "tank") ? 2.6 : list.every(s => s.count === 1) ? 4.5 : 7.5;
  const sorted = list.slice().sort((a, b) => (a.x - cx) * Math.cos(dir) - (b.x - cx) * Math.cos(dir));
  sorted.forEach((s, i) => {
    const r = Math.floor(i / cols), c = i % cols, inRow = Math.min(cols, list.length - r * cols);
    const ox = (c - (inRow - 1) / 2) * sp, oz = -r * sp;
    const tx = x + ox * Math.cos(dir) + oz * Math.sin(dir), tz = z - ox * Math.sin(dir) + oz * Math.cos(dir);
    s.order = amove ? 'amove' : 'move'; s.tx = tx; s.tz = tz; s.path = null; s.target = null; s.panic = 0;
  });
}
function issueAttack(t) {
  const list = myOrders(); if (!list.length) return;
  act('attack', { ids: list.map(s => s.id), t: t.id });
  MARKS.push({ x: t.x, z: t.z, t: 0, c: '#ff2a4a' });
  nwVoice('attack', { s: list[0] });
  if (Math.random() < 0.3) radio(['Target acquired.', 'Engaging!', 'Light \'em up!'][Math.floor(rand(0, 3))]);
}
function stopSelection() { const list = myOrders(); if (list.length) { act('stop', { ids: list.map(s => s.id) }); nwVoice('hold', { s: list[0] }); } }
function enterBunker(b) { const list = myOrders().filter(s => s.def === UNITS.odst); if (!list.length) return false; act('enter', { ids: list.map(s => s.id), b: b.id }); MARKS.push({ x: b.x, z: b.z, t: 0, c: '#30e0ff' }); nwVoice('garrison'); return true; }

// ---------- modes ----------
const MODE_TIPS = {
  c2place: 'Place the building: left-click to place (Shift: place another), right-click / Esc to cancel.',
  drop: 'Click to drop a NightWatch fireteam anywhere. Shift: keep dropping. Right-click / Esc: cancel.',
  amove: 'Attack-move: click a destination.',
  frag: 'Frag volley: click a target near the selected squads.',
  lance: 'Overwatch strike: click the target area (3 second delay).',
  opdrop: 'Drop pod: tap / click where this operator lands. Right-click / Esc: cancel.',
  supply: 'Supply pod: tap / click a spot near your operators. Right-click / Esc: cancel.',
  bunker: 'Bunker drop: click a spot outside the command post. Right-click / Esc: cancel.',
  drone: 'Drone crate: click where it lands (100 supply). Right-click / Esc: cancel.',
  tank: 'Blackout vans: click where they land (200 supply). Right-click / Esc: cancel.',
};
function setMode(m) {
  G.mode = m;
  G.stickyMode = false; // one drop per Drop press (Shift keeps it on with a mouse)
  const tip = $('modeTip');
  tip.style.display = m ? 'block' : 'none'; tip.textContent = m ? (MS.kind !== 'mouse' ? MODE_TIPS[m].split('.')[0] + '. Tap here to cancel.' : MODE_TIPS[m]) : '';
  UI.dirty = true;
}
function beginDrop() { if (G.over) return; setMode('drop'); }
function beginFrag() {
  if (!G.research.frag) return say('Research Sticky Volley at a Staging Area.', true);
  if (!SELECTION.some(s => s.def === UNITS.odst)) return;
  setMode('frag');
}
function beginSupply() { if (SO.supply <= 0) return say('No supply pods left.', true); setMode('supply'); }
function beginBunker() {
  if (!G.research.bunkers) return say('Research Fortified Positions at the Armory to unlock bunkers.', true);
  setMode('bunker');
}
function vehicleReady(kind) {
  const mod = kind === 'tank' ? 'vehbay' : 'airpad', d = kind === 'tank' ? UNITS.hovertank : UNITS.drone;
  if (!countModules(mod)) { say(`Build a ${MODULES[mod].name} at the command post to unlock ${kind === 'tank' ? 'Blackout vans' : 'drone crates'}.`, true); return false; }
  if (G.supply < d.cost) { say('Insufficient supply.', true); return false; }
  return true;
}
function beginVehicle(kind) {
  if (G.over) return;
  if (G.mode === kind) return setMode(null);   // tap again to cancel
  if (vehicleReady(kind)) setMode(kind);
}
function beginLance() { if (G.lanceCd > 0) return say('Overwatch strike recharging.', true); setMode('lance'); }
function doReinforce() {
  const list = myOrders(); if (list.length) act('reinforce', { ids: list.map(s => s.id) });
}

// ---------- pointer input (mouse + touch + pen) ----------
// Mouse:  left click select · left drag box-select · drag FROM a squad = drag-and-drop move · hold = selector ring
//         right click move/attack/garrison · middle drag pan · wheel zoom
// Touch:  tap select / tap ground to move selection / tap enemy to attack · drag from a squad = drag-and-drop move
//         one-finger drag on ground = pan · press & hold = expanding selector ring · pinch = zoom · two-finger drag = pan
const MS = { x: 0, y: 0, down: false, sx: 0, sy: 0, drag: false, inside: false, lastClick: 0, mid: false, hoverSquad: null, kind: IS_TOUCH ? 'touch' : 'mouse' };
const KEYS = {};
let PTRS = new Map();
let GESTURE = null, ACT = null;
const HOLD_MS = 380, HOLD_MAX_R = 48;
canvas.style.touchAction = 'none';
canvas.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('pointerdown', splitEv(e => {
  initAudio();
  MS.x = e.clientX; MS.y = e.clientY; MS.kind = e.pointerType || 'mouse'; MS.inside = true;
  if (!G.running || G.over) return;
  try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
  PTRS.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (e.pointerType === 'touch' && PTRS.size === 2) {
    ACT = null; MS.down = false; MS.drag = false;
    const [p1, p2] = [...PTRS.values()];
    GESTURE = { d: Math.hypot(p1.x - p2.x, p1.y - p2.y) || 1, a: Math.atan2(p2.y - p1.y, p2.x - p1.x), my: (p1.y + p2.y) / 2, dist: CAM.zoomT ?? CAM.dist, yaw: CAM.yaw, tilt: CAM.tilt };
    return;
  }
  if (PTRS.size > 1) return;
  if (e.pointerType === 'mouse' && e.button === 1) { MS.mid = true; MS.sx = e.clientX; MS.sy = e.clientY; MS.cx = CAM.x; MS.cz = CAM.z; e.preventDefault(); return; }
  if (e.pointerType === 'mouse' && e.button === 2) { rightClick(e.clientX, e.clientY); return; }
  const own = G.mode ? null : pickSquad(e.clientX, e.clientY, s => s.team === TEAM_P);
  ACT = { id: e.pointerId, type: 'pending', sx: e.clientX, sy: e.clientY, t0: performance.now(), own, touch: e.pointerType !== 'mouse', shift: e.shiftKey, cx: CAM.x, cz: CAM.z };
  MS.down = true; MS.sx = e.clientX; MS.sy = e.clientY; MS.drag = false;
}));
canvas.addEventListener('pointermove', splitEv(e => {
  MS.x = e.clientX; MS.y = e.clientY; MS.inside = true;
  if (e.pointerType) MS.kind = e.pointerType;
  if (PTRS.has(e.pointerId)) PTRS.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (GESTURE && PTRS.size >= 2) {
    const [p1, p2] = [...PTRS.values()];
    const d = Math.hypot(p1.x - p2.x, p1.y - p2.y) || 1, my = (p1.y + p2.y) / 2;
    // the two pointers can come back in either order: measure the twist on whichever order matches the start
    let a = Math.atan2(p2.y - p1.y, p2.x - p1.x), da = ((a - GESTURE.a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    if (Math.abs(da) > Math.PI / 2) da = ((da + Math.PI * 2) % (Math.PI * 2)) - Math.PI;
    CAM.zoomT = clamp(GESTURE.dist * GESTURE.d / d, CAM.minD, CAM.maxD);   // pinch: zoom
    CAM.yaw = GESTURE.yaw + da;                                           // twist: rotate (map turns with your fingers)
    CAM.tilt = clamp(GESTURE.tilt + (my - GESTURE.my) / VH * 1.6, -0.4, 0.4); // drag both fingers up / down: tilt
    return;
  }
  if (MS.mid) {
    const k = CAM.dist / VH * 1.6;
    camPan(MS.cx, MS.cz, -(e.clientX - MS.sx) * k, -(e.clientY - MS.sy) * k * 1.3);
    return;
  }
  if (!ACT || ACT.id !== e.pointerId) return;
  const moved = Math.hypot(e.clientX - ACT.sx, e.clientY - ACT.sy) > (ACT.touch ? 20 : 6);
  if (ACT.type === 'pending' && moved) {
    if (G.mode) ACT.type = ACT.touch ? 'pan' : 'none';
    else if (ACT.own) {
      ACT.type = 'dragmove';
      if (!ACT.own.selected) setSelection([ACT.own], ACT.shift);
      ACT.squads = SELECTION.slice();
    } else if (ACT.touch) ACT.type = 'pan';
    else { ACT.type = 'box'; MS.drag = true; }
  }
  // after a hold: dragging from a squad turns into drag-and-drop; on open ground it resizes the selector ring
  if (ACT.type === 'hold' && moved) {
    if (ACT.own) { ACT.type = 'dragmove'; if (!ACT.own.selected) setSelection([ACT.own], ACT.shift); ACT.squads = SELECTION.slice(); }
    else { const g = groundPick(e.clientX, e.clientY); if (g) ACT.dragR = Math.sqrt(dist2(g.x, g.z, ACT.hx, ACT.hz)); }
  }
  if (ACT.type === 'pan') {
    const k = CAM.dist / VH * 1.5;
    camPan(ACT.cx, ACT.cz, -(e.clientX - ACT.sx) * k, -(e.clientY - ACT.sy) * k * 1.3);
  }
}));
function endPointer(e, cancelled) {
  PTRS.delete(e.pointerId);
  if (GESTURE) { if (PTRS.size < 2) GESTURE = null; ACT = null; MS.down = false; return; }
  if (e.pointerType === 'mouse' && e.button === 1) { MS.mid = false; return; }
  if (!ACT || ACT.id !== e.pointerId) return;
  const a = ACT; ACT = null; MS.down = false;
  if (cancelled || G.over || !G.running) { MS.drag = false; return; }
  const x = e.clientX, y = e.clientY;
  if (a.type === 'pending') leftClick(x, y, a.shift || KEYS.shift, a.touch);
  else if (a.type === 'box') {
    MS.drag = false;
    const x0 = Math.min(a.sx, x), x1 = Math.max(a.sx, x), y0 = Math.min(a.sy, y), y1 = Math.max(a.sy, y);
    const found = SQUADS.filter(s => canCtrl(s) && s.members.some(m => {
      if (!m.alive || m.hidden) return false;
      const p = toScreen(m.x, m.y + 1, m.z); return p.vis && p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1;
    }));
    setSelection(found, a.shift);
    if (found.length) sfx('click');
  } else if (a.type === 'dragmove') dropCommand(x, y, a.squads);
  else if (a.type === 'hold') {
    const found = SQUADS.filter(s => canCtrl(s) && !s.inBunker && dist2(squadCenter(s).x, squadCenter(s).z, a.hx, a.hz) < a.r * a.r);
    setSelection(found, a.shift);
    if (found.length) { sfx('click'); radio(`${found.length} squad${found.length > 1 ? 's' : ''} selected.`); }
  }
}
canvas.addEventListener('pointerup', splitEv(e => endPointer(e, false), true));
canvas.addEventListener('pointercancel', splitEv(e => endPointer(e, true), true));
canvas.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') MS.inside = false; });
// per-frame: press-and-hold grows the selector ring
function updateInput(dt) {
  if (!ACT) return;
  if (ACT.type === 'pending' && !G.mode && performance.now() - ACT.t0 > HOLD_MS) {
    const g = groundPick(ACT.sx, ACT.sy);
    if (g) { ACT.type = 'hold'; ACT.hx = g.x; ACT.hz = g.z; ACT.r = 5; if (navigator.vibrate) try { navigator.vibrate(12); } catch (_) {} }
  }
  if (ACT.type === 'hold' && ACT.dragR) ACT.r = Math.max(4, ACT.dragR);
  else if (ACT.type === 'hold') ACT.r = Math.min(HOLD_MAX_R * clamp(CAM.dist / 150, 0.6, 1.6), ACT.r + dt * 30 * clamp(CAM.dist / 150, 0.6, 1.6));
}
function squadCenter(s) {
  let x = 0, z = 0, n = 0;
  for (const m of s.members) if (m.alive && !m.hidden) { x += m.x; z += m.z; n++; }
  return n ? { x: x / n, z: z / n } : { x: s.x, z: s.z };
}
// drag-and-drop target: enemy = attack, bunker = garrison, ground = move
function dropCommand(x, y, squads) {
  const keep = SELECTION;
  SELECTION = squads.filter(s => s.alive);
  const t = pickSquad(x, y, s => s.team === TEAM_E && targetable(s)) || pickEnemyStruct(x, y);
  const b = !t && pickBunker(x, y);
  if (t) issueAttack(t);
  else if (b && enterBunker(b)) radio('Moving to garrison.');
  else { const g = groundPick(x, y); if (g) issueMove(g.x, g.z, false); }
  SELECTION = keep;
}
function leftClick(x, y, shift, touch) {
  const g = groundPick(x, y);
  if (G.mode === 'c2place') { c2Place(g, shift); return; }
  if (G.mode === 'drop') {
    const last = G.charges <= 1;
    if (g) { act('drop', { x: g.x, z: g.z }); MARKS.push({ x: g.x, z: g.z, t: 0, c: '#f2a33a' }); }
    if (!shift && !G.stickyMode) setMode(null);
    else if (g && last) { setMode(null); say('Out of pods: rapid drop off until the racks reload.'); }
    return;
  }
  if (G.mode === 'drone' || G.mode === 'tank') {
    const d = G.mode === 'tank' ? UNITS.hovertank : UNITS.drone, last = G.supply < d.cost * 2;
    if (g) { act('vdrop', { kind: G.mode, x: g.x, z: g.z }); MARKS.push({ x: g.x, z: g.z, t: 0, c: '#46d3ff' }); }
    if (!G.stickyMode) setMode(null);
    else if (g && last) { setMode(null); say('Out of supply: rapid drops off.'); }
    return;
  }
  if (G.mode === 'opdrop') { if (g && deployOp(SO.dropIdx, g.x, g.z)) { MARKS.push({ x: g.x, z: g.z, t: 0, c: '#f2a33a' }); setMode(null); } return; }
  if (G.mode === 'supply') { if (g && dropSupply(g.x, g.z)) setMode(null); return; }
  if (G.mode === 'bunker') { if (g) { act('bunker', { x: g.x, z: g.z }); setMode(null); } return; }
  if (G.mode === 'amove') { if (g) issueMove(g.x, g.z, true); setMode(null); return; }
  if (G.mode === 'frag') {
    if (g) { const list = myOrders(); if (list.length) act('frag', { ids: list.map(s => s.id), x: g.x, z: g.z }); }
    setMode(null); return;
  }
  if (G.mode === 'lance') { if (g) act('lance', { x: g.x, z: g.z }); setMode(null); return; }
  const now = performance.now();
  const s = pickSquad(x, y, s => s.team === TEAM_P);
  if (s) {
    if (now - MS.lastClick < 350 && MS.lastClickSquad === s) {
      const same = SQUADS.filter(o => canCtrl(o) && o.def === s.def && o.members.some(m => m.alive && !m.hidden && inView(toScreen(m.x, m.y, m.z))));
      setSelection(same, false);
    } else if (shift && s.selected) { s.selected = false; SELECTION = SELECTION.filter(o => o !== s); UI.dirty = true; }
    else setSelection([s], shift);
    MS.lastClick = now; MS.lastClickSquad = s; sfx('click');
    return;
  }
  // touch: with squads selected, a tap on an enemy attacks, on a bunker garrisons, on a base building selects it, on ground moves
  if (touch && SELECTION.length) {
    const t = pickSquad(x, y, s => s.team === TEAM_E && targetable(s)) || pickEnemyStruct(x, y);
    if (t) { issueAttack(t); return; }
    const b = pickBunker(x, y);
    if (b && enterBunker(b)) { radio('Moving to garrison.'); return; }
    const bt = pickBaseThing(x, y, true);
    if (bt) { selectBase(bt); return; }
    if (g) { issueMove(g.x, g.z, false); return; }
  }
  if (C2.on && c2Click(x, y, shift)) return;
  const bk = pickBunker(x, y);
  if (bk) { setSelection([]); SEL_BASE = { kind: 'bunker', b: bk }; UI.dirty = true; sfx('click'); return; }
  const b = pickBaseThing(x, y);
  if (b) { selectBase(b); return; }
  if (!shift) { setSelection([]); SEL_BASE = null; UI.dirty = true; }
}
const inView = (p) => p.x > 0 && p.y > 0 && p.x < VW && p.y < VH;
function rightClick(x, y) {
  if (G.mode) { setMode(null); return; }
  if (C2.on && c2Right(x, y)) return;
  if (!SELECTION.length) return;
  const t = pickSquad(x, y, s => s.team === TEAM_E && targetable(s)) || pickEnemyStruct(x, y);
  if (t) { issueAttack(t); return; }
  const b = pickBunker(x, y);
  if (b && enterBunker(b)) { radio('Moving to garrison.'); return; }
  const g = groundPick(x, y);
  if (g) issueMove(g.x, g.z, false);
}
canvas.addEventListener('wheel', e => {
  e.preventDefault();
  CAM.zoomT = clamp((CAM.zoomT ?? CAM.dist) * (e.deltaY > 0 ? 1.12 : 0.89), CAM.minD, CAM.maxD);
}, { passive: false });
// block iOS page gestures
document.addEventListener('gesturestart', e => e.preventDefault());
document.addEventListener('dblclick', e => e.preventDefault());

// ---------- keyboard ----------
addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  KEYS[k] = true; KEYS.shift = e.shiftKey; KEYS.ctrl = e.ctrlKey || e.metaKey;
  if (!G.running) return;
  if (C2.on && !G.over && !G.paused && c2Key(k)) { e.preventDefault(); return; }
  if (k === 'p' || k === 'pause') { G.paused = !G.paused; banner(G.paused ? 'PAUSED' : '', G.paused ? 'Press P to resume' : '', G.paused ? 1e9 : 0); return; }
  if (G.over) return;
  if (G.gameMode === 'specops') {
    if (k >= '1' && k <= '6') { const o = myOps()[+k - 1]; if (o) opCardTap(o.i); return; }
    if ('qebuhgr'.includes(k) && k.length === 1) { if (k === 'r') beginSupply(); return; }
  }
  if (k >= '1' && k <= '9') {
    if (KEYS.ctrl) { GROUPS[k] = SELECTION.slice(); say(`Group ${k} set.`); e.preventDefault(); }
    else if (GROUPS[k]) {
      const g = GROUPS[k].filter(s => s.alive);
      const now = performance.now();
      if (MS.lastGroup === k && now - MS.lastGroupT < 350 && g.length) centerOn(g);
      setSelection(g); MS.lastGroup = k; MS.lastGroupT = now;
    }
    return;
  }
  switch (k) {
    case 'q': beginDrop(); break;
    case 'a': if (SELECTION.length) setMode('amove'); break;
    case 's': if (SELECTION.length) stopSelection(); break;
    case 'g': beginFrag(); break;
    case 'r': doReinforce(); break;
    case 'e': beginLance(); break;
    case 'b': beginBunker(); break;
    case 'z': beginVehicle('drone'); break;
    case 'i': toggleIR(); break;
    case 'v': beginVehicle('tank'); break;
    case 'u': if (SEL_BASE && SEL_BASE.kind === 'bunker') act('unload', { b: SEL_BASE.b.id }); break;
    case 'h': selectBase({ kind: 'hq' }); CAM.x = BASE.x; CAM.z = BASE.z - 20; break;
    case ' ': if (SELECTION.length) centerOn(SELECTION); e.preventDefault(); break;
    case 'escape': if (G.mode) setMode(null); else { setSelection([]); SEL_BASE = null; } break;
    case 'tab': e.preventDefault(); setSelection(SQUADS.filter(s => canCtrl(s))); break;
  }
});
addEventListener('keyup', e => { KEYS[e.key.toLowerCase()] = false; KEYS.shift = e.shiftKey; KEYS.ctrl = e.ctrlKey || e.metaKey; });
addEventListener('blur', () => { for (const k in KEYS) KEYS[k] = false; });
function centerOn(list) {
  const l = list.filter(s => s.alive); if (!l.length) return;
  CAM.x = l.reduce((a, s) => a + s.x, 0) / l.length; CAM.z = l.reduce((a, s) => a + s.z, 0) / l.length;
}
