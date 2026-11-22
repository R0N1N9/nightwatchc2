// ---------- Spec Ops interior level: the inside of an Ascendancy warship ----------
// A tile map (4 m tiles) carved from rooms and corridors. Walls block movement and sight; cover crates block
// movement only and halve incoming fire. Units path on the tile grid (A* + string-pulling).
let SO_NAV = false;      // true while the interior level is active
let FLAT_WORLD = false;  // heightAt() returns 0 everywhere while the level is active
const LV = { W: 44, H: 32, T: 4, g: null };
const lvTile = (x, z) => [Math.floor(x / LV.T + LV.W / 2), Math.floor(z / LV.T + LV.H / 2)];
const lvCenter = (c, r) => ({ x: (c - LV.W / 2 + 0.5) * LV.T, z: (r - LV.H / 2 + 0.5) * LV.T });
const lvAt = (c, r) => (r < 0 || c < 0 || r >= LV.H || c >= LV.W) ? ' ' : LV.g[r][c];
const lvWalkT = (ch) => ch !== '#' && ch !== ' ' && ch !== 'c' && ch !== 'o';
const lvSightT = (ch) => ch !== '#' && ch !== ' ' && ch !== 'o';
function soWalk(x, z) { const [c, r] = lvTile(x, z); return lvWalkT(lvAt(c, r)); }

// ---------- procedural warship: a new deck plan every mission ----------
// Rooms are scattered over the grid (a big reactor chamber and a big hangar far apart, plus crew rooms), joined by
// 2-wide corridors along a spanning tree with a few extra loops. The reactor (plant objective) and the hangar
// (extraction) therefore land in different places every time. A flood fill checks every bit of deck is reachable.
function lvBuild() {
  for (let attempt = 0; attempt < 80; attempt++) if (lvGenerate()) return;
  lvBuildClassic();   // never expected, but always playable
}
function lvGenerate() {
  const { W, H } = LV;
  const ri = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const g = Array.from({ length: H }, () => Array(W).fill(' '));
  const carve = (x0, y0, x1, y1, ch = '.') => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (y > 0 && x > 0 && y < H - 1 && x < W - 1) g[y][x] = ch; };
  const rooms = [];
  const clash = (a) => rooms.some(b => !(a.x1 + 3 < b.x0 || b.x1 + 3 < a.x0 || a.y1 + 3 < b.y0 || b.y1 + 3 < a.y0));
  const place = (w0, w1, h0, h1, role, tries = 200) => {
    for (let t = 0; t < tries; t++) {
      const w = ri(w0, w1), h = ri(h0, h1), x0 = ri(2, W - 3 - w), y0 = ri(2, H - 3 - h);
      const r = { x0, y0, x1: x0 + w - 1, y1: y0 + h - 1, role }; r.cx = (r.x0 + r.x1) / 2; r.cy = (r.y0 + r.y1) / 2;
      if (clash(r)) continue;
      if (role === 'hangar' && Math.hypot(r.cx - rooms[0].cx, (r.cy - rooms[0].cy) * 1.3) < 22) continue;   // far from the reactor
      rooms.push(r); return r;
    }
    return null;
  };
  const reactor = place(10, 13, 7, 9, 'reactor'); if (!reactor) return false;
  const hangar = place(9, 12, 7, 8, 'hangar'); if (!hangar) return false;
  const want = ri(6, 10);
  for (let t = 0; t < 400 && rooms.length < want + 2; t++) place(3, 8, 3, 6, 'room', 1);
  if (rooms.length < 7) return false;
  for (const r of rooms) carve(r.x0, r.y0, r.x1, r.y1);
  // corridors: a spanning tree (nearest unconnected room each time) + a few loops so there's more than one way round
  const corridor = (a, b) => {
    const ax = Math.round(a.cx), ay = Math.round(a.cy), bx = Math.round(b.cx), by = Math.round(b.cy);
    if (Math.random() < 0.5) { carve(Math.min(ax, bx), ay, Math.max(ax, bx), ay + 1); carve(bx, Math.min(ay, by), bx + 1, Math.max(ay, by) + 1); }
    else { carve(ax, Math.min(ay, by), ax + 1, Math.max(ay, by) + 1); carve(Math.min(ax, bx), by, Math.max(ax, bx), by + 1); }
  };
  const inTree = [rooms[0]], edges = [];
  while (inTree.length < rooms.length) {
    let best = null, bd = 1e9;
    for (const a of inTree) for (const b of rooms) if (!inTree.includes(b)) { const d = Math.hypot(a.cx - b.cx, a.cy - b.cy); if (d < bd) { bd = d; best = [a, b]; } }
    corridor(...best); edges.push(best); inTree.push(best[1]);
  }
  for (let k = 0, extra = ri(2, 4); k < extra; k++) { const a = rooms[ri(0, rooms.length - 1)], b = rooms[ri(0, rooms.length - 1)]; if (a !== b) corridor(a, b); }
  // walls: every empty tile touching deck
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (g[y][x] !== ' ') continue;
    let near = false;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const row = g[y + dy]; if (row && row[x + dx] === '.') near = true; }
    if (near) g[y][x] = '#';
  }
  // the reactor core sits at one end of its chamber, the plant zone in front of it
  const top = Math.random() < 0.5, ccx = Math.floor(reactor.cx);
  const coreY = top ? reactor.y0 + 1 : reactor.y1 - 2;
  carve(ccx, coreY, ccx + 1, coreY + 1, 'o');
  const plant = { c: ccx + 0.5, r: top ? coreY + 4 : coreY - 2.5 };
  // pillars in a few of the bigger rooms
  const open8 = (x, y) => { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (g[y + dy][x + dx] !== '.') return false; return true; };
  const pillars = [];
  for (const r of rooms) if (r.role === 'room' && r.x1 - r.x0 >= 5 && r.y1 - r.y0 >= 4 && Math.random() < 0.6)
    for (const [x, y] of [[r.x0 + 1, r.y0 + 1], [r.x1 - 1, r.y1 - 1]]) if (open8(x, y)) { g[y][x] = 'o'; pillars.push([x, y]); }
  // crate cover in the open, never on the plant zone, the landing pad or in corridors
  const clear = (x, y) => Math.hypot(x - plant.c, y - plant.r) < 2.6 || Math.hypot(x - hangar.cx, y - hangar.cy) < 3.2;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    if (g[y][x] !== '.' || clear(x, y) || !open8(x, y)) continue;
    const inReactor = x >= reactor.x0 && x <= reactor.x1 && y >= reactor.y0 && y <= reactor.y1;
    if (Math.random() < (inReactor ? 0.14 : 0.08)) g[y][x] = 'c';
  }
  // everything must be reachable from the hangar, including the plant zone
  const seen = new Uint8Array(W * H), st = [[Math.round(hangar.cx), Math.round(hangar.cy)]];
  let reach = 0;
  while (st.length) {
    const [x, y] = st.pop(); if (x < 0 || y < 0 || x >= W || y >= H || seen[y * W + x] || !lvWalkT(g[y][x])) continue;
    seen[y * W + x] = 1; reach++; st.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  let floor = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (lvWalkT(g[y][x])) floor++;
  if (reach !== floor || !seen[Math.round(plant.r) * W + Math.round(plant.c)] || floor < 260) return false;
  LV.g = g; LV.rooms = rooms; LV.pillars = pillars;
  LV.reactor = { ...lvCenter(plant.c, plant.r), r: 7 };
  LV.core = lvCenter(ccx + 0.5, coreY + 0.5);
  LV.lz = { ...lvCenter(hangar.cx, hangar.cy), r: 9 };
  LV.noDrop = (x, z) => { const [c, r] = lvTile(x, z); return c >= reactor.x0 - 1 && c <= reactor.x1 + 1 && r >= reactor.y0 - 1 && r <= reactor.y1 + 1; }; // the reactor chamber is shielded
  return true;
}
// kept for older callers / tests: layouts are generated directly now, so tile coordinates map to themselves
function lvMapT(c, r) { return [c, r]; }
// a random open deck tile inside a room (null if none)
function lvRoomTile(room) {
  for (let t = 0; t < 60; t++) {
    const c = room.x0 + Math.floor(Math.random() * (room.x1 - room.x0 + 1)), r = room.y0 + Math.floor(Math.random() * (room.y1 - room.y0 + 1));
    if (lvAt(c, r) === '.') return [c, r];
  }
  return null;
}

function lvBuildClassic() {
  const { W, H } = LV;
  const g = Array.from({ length: H }, () => Array(W).fill(' '));
  const carve = (x0, y0, x1, y1, ch = '.') => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) g[y][x] = ch; };
  // bow: reactor chamber
  carve(15, 2, 28, 9);
  // central spine hall + parallel maintenance ducts
  carve(20, 10, 23, 21); carve(16, 10, 17, 21); carve(26, 10, 27, 21);
  // stern: hangar bay (extraction)
  carve(13, 22, 30, 29);
  // port side: corridor, links, crew quarters, armory
  carve(5, 6, 6, 25); carve(7, 6, 14, 7); carve(7, 15, 19, 16); carve(7, 24, 12, 25);
  carve(1, 9, 4, 13); carve(8, 9, 13, 13); carve(7, 11, 7, 11);
  // starboard side (mirror)
  carve(37, 6, 38, 25); carve(29, 6, 36, 7); carve(24, 15, 36, 16); carve(31, 24, 36, 25);
  carve(39, 9, 42, 13); carve(30, 9, 35, 13); carve(36, 11, 36, 11);
  // walls: every empty tile touching floor
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (g[y][x] !== ' ') continue;
    let near = false;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const r = g[y + dy]; if (r && r[x + dx] === '.') near = true; }
    if (near) g[y][x] = '#';
  }
  // reactor core (solid) + spine pillars
  carve(21, 4, 22, 5, 'o');
  for (const [x, y] of [[20, 12], [23, 12], [20, 18], [23, 18]]) g[y][x] = 'o';
  // cover crates
  const cover = [[17, 3], [26, 3], [17, 7], [26, 8], [19, 8], [24, 8], [16, 5], [27, 5],
    [21, 14], [22, 20], [10, 6], [33, 7], [12, 16], [31, 15], [6, 10], [37, 20], [5, 19], [38, 13],
    [2, 10], [3, 12], [10, 12], [12, 10], [32, 10], [34, 12], [40, 12], [41, 10],
    [16, 24], [19, 23], [24, 23], [27, 24], [15, 27], [28, 27], [18, 26], [25, 26], [9, 25], [34, 24]];
  // every mission: a different mix of cover (some crates gone, new ones in the open parts of rooms)
  const keepClear = (x, y) => (Math.abs(x - 21.5) < 3 && y >= 5 && y <= 8) || (Math.abs(x - 21.5) < 4 && Math.abs(y - 26.5) < 3);
  for (const [x, y] of cover) if (g[y][x] === '.' && Math.random() > 0.25) g[y][x] = 'c';
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    if (g[y][x] !== '.' || keepClear(x, y) || Math.random() > 0.07) continue;
    let open = true; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (g[y + dy][x + dx] !== '.') open = false;
    if (open) g[y][x] = 'c';   // only where all 8 neighbours are open floor, so corridors never get blocked
  }
  LV.g = g;
  LV.reactor = { ...lvCenter(21.5, 6.5), r: 7 };
  LV.lz = { ...lvCenter(21.5, 26.5), r: 9 };
  LV.noDrop = (x, z) => { const [c, r] = lvTile(x, z); return c >= 15 && c <= 28 && r >= 2 && r <= 9; };
  LV.core = lvCenter(21.5, 4.5); LV.pillars = [[20, 12], [23, 12], [20, 18], [23, 18]];
  const room = (x0, y0, x1, y1, role) => ({ x0, y0, x1, y1, role });
  LV.rooms = [room(15, 2, 28, 9, 'reactor'), room(13, 22, 30, 29, 'hangar'), room(1, 9, 4, 13), room(8, 9, 13, 13), room(39, 9, 42, 13), room(30, 9, 35, 13), room(20, 10, 23, 21)];
}

// ---------- rendering ----------
function lvTexture(draw, size = 256) { const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
function lvRender() {
  initAscMats();
  const grp = new THREE.Group(); grp.name = 'level';
  const T = LV.T;
  // SENTINEL data floor: dark raised-floor tiles with perforated vents, gunmetal walls with cyan base strips,
  // server racks (cover) with status LEDs, and the archive server at the heart of the vault
  const floorTex = lvTexture((g, S) => {
    g.fillStyle = '#1c1f24'; g.fillRect(0, 0, S, S);
    const n = 2, w = S / n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      g.fillStyle = (x + y) % 2 ? '#3a3e45' : '#34383e'; g.fillRect(x * w + 3, y * w + 3, w - 6, w - 6);
      g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(x * w + 3, y * w + 3, w - 6, 3);
      if ((x + y) % 2 === 0) { g.fillStyle = '#23262b'; for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { g.beginPath(); g.arc(x * w + 18 + i * (w - 36) / 5, y * w + 18 + j * (w - 36) / 5, 2.2, 0, 7); g.fill(); } }
    }
    g.strokeStyle = '#121418'; g.lineWidth = 5; g.strokeRect(0, 0, S, S);
  });
  const floorM = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.7, metalness: 0.3 });
  const wallM = celMat(0x4c515a), capM = celMat(0x1e2126), stripM = glowMat(0x30e0ff, 0.9);
  const crateM = celMat(0x1b1d21), crateGlow = glowMat(0x30e0ff, 1.1);
  const floorG = new THREE.PlaneGeometry(T, T).rotateX(-Math.PI / 2);
  const wallG = new THREE.BoxGeometry(T, 3.6, T).translate(0, 1.8, 0);
  const capG = new THREE.BoxGeometry(T * 0.98, 0.3, T * 0.98).translate(0, 3.75, 0);
  // server rack pairs (they were cargo crates): tall black cabinets with a vented door
  const crateG = mergeG([new THREE.BoxGeometry(1.15, 2.1, 2.4).translate(-0.62, 1.05, 0), new THREE.BoxGeometry(1.15, 2.1, 2.4).translate(0.62, 1.05, 0), new THREE.BoxGeometry(2.6, 0.12, 2.6).translate(0, 2.16, 0)]);
  const crateLineG = mergeG([...[0.5, 0.9, 1.3, 1.7].map(y => new THREE.BoxGeometry(0.04, 0.05, 1.6).translate(-1.21, y, 0)), ...[0.5, 0.9, 1.3, 1.7].map(y => new THREE.BoxGeometry(0.04, 0.05, 1.6).translate(1.21, y, 0))]);
  const stripG = new THREE.BoxGeometry(T, 0.18, 0.1);
  const cells = { floor: [], wall: [], crate: [], strip: [], lamp: [] };
  for (let r = 0; r < LV.H; r++) for (let c = 0; c < LV.W; c++) {
    const ch = LV.g[r][c], p = lvCenter(c, r);
    if (ch === ' ') continue;
    if (ch !== '#') { cells.floor.push(p); if ((c * 3 + r * 5) % 7 === 0 && ch === '.') cells.lamp.push(p); }
    if (ch === '#') {
      cells.wall.push(p);
      // glowing base strips on wall faces that look into the floor
      for (const [dc, dr, ry] of [[0, -1, 0], [0, 1, 0], [-1, 0, Math.PI / 2], [1, 0, Math.PI / 2]]) {
        const n = lvAt(c + dc, r + dr);
        if (n !== '#' && n !== ' ') cells.strip.push({ x: p.x + dc * (T / 2 + 0.05), z: p.z + dr * (T / 2 + 0.05), ry });
      }
    }
    if (ch === 'c') cells.crate.push({ ...p, ry: ((c * 7 + r * 3) % 2) * Math.PI / 2 });
  }
  const inst = (geo, mat, list, y = 0, shadow = true) => {
    const im = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
    list.forEach((p, i) => { partM(_m1, p.x, y, p.z, 0, p.ry || 0, 0); im.setMatrixAt(i, _m1); });
    im.count = list.length; im.castShadow = shadow; im.receiveShadow = true; grp.add(im); return im;
  };
  inst(floorG, floorM, cells.floor, 0.02, false);
  inst(wallG, wallM, cells.wall); inst(capG, capM, cells.wall);
  inst(stripG, stripM, cells.strip, 0.35, false);
  inst(crateG, crateM, cells.crate); inst(crateLineG, crateGlow, cells.crate, 0, false);
  // ceiling light panels (seen as cool squares on the floor below)
  inst(new THREE.PlaneGeometry(1.4, 1.4).rotateX(-Math.PI / 2), glowMat(0x9fdcff, 0.35), cells.lamp, 0.04, false);
  // the archive server: a black monolith of a cabinet, cyan data channels and the slow amber beacon
  const core = new THREE.Group(); const cp = LV.core; core.position.set(cp.x, 0, cp.z);
  core.add(hM(new THREE.BoxGeometry(9, 0.6, 9), HM.metalD, 0, 0.3, 0));
  core.add(hM(new THREE.BoxGeometry(4.2, 7.5, 4.2), celMat(0x121316), 0, 4.35, 0));
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; core.add(hM(new THREE.BoxGeometry(0.12, 6.4, 0.12), HM.energy, Math.sin(a + Math.PI / 4) * 2.98, 4.2, Math.cos(a + Math.PI / 4) * 2.98)); }
  for (let k = 0; k < 6; k++) for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; core.add(hM(new THREE.BoxGeometry(2.8, 0.06, 0.04), k % 3 ? HM.energy : glowMat(0xffb35a, 1.4), Math.sin(a) * 2.13, 1.6 + k * 1.0, Math.cos(a) * 2.13, 0, a, 0)); }
  const rings = [];
  for (let i = 0; i < 2; i++) { const rg = hM(new THREE.TorusGeometry(3.4 + i * 0.6, 0.08, 4, 32), HM.energy, 0, 0.7 + i * 0.05, 0, Math.PI / 2); core.add(rg); rings.push(rg); }
  const beacon = hM(new THREE.SphereGeometry(0.42, 12, 8), glowMat(0xffb35a, 2.4), 0, 8.4, 0); core.add(beacon); rings.push(beacon);
  grp.add(core);
  // spine pillars (solid 'o' tiles)
  for (const [x, y] of LV.pillars) { const p = lvCenter(x, y); grp.add(hM(new THREE.BoxGeometry(2.4, 4, 2.4), HM.metal, p.x, 2, p.z)); grp.add(hM(new THREE.BoxGeometry(2.5, 0.12, 2.5), HM.energy, p.x, 3.4, p.z)); }
  // loading dock: amber hazard ring where the van pulls in
  const lz = LV.lz;
  grp.add(hM(new THREE.RingGeometry(lz.r - 0.6, lz.r, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xf2b35b, transparent: true, opacity: 0.75, depthWrite: false }), lz.x, 0.05, lz.z));
  scene.add(grp);
  LV.group = grp; LV.rings = rings;
}

// ---------- line of sight, movement, pathfinding ----------
function lvRay(x1, z1, x2, z2, step, ok) {
  const d = Math.hypot(x2 - x1, z2 - z1), n = Math.max(1, Math.ceil(d / step));
  for (let i = 1; i < n; i++) { const t = i / n; const [c, r] = lvTile(x1 + (x2 - x1) * t, z1 + (z2 - z1) * t); if (!ok(lvAt(c, r))) return false; }
  return true;
}
function losClear(x1, z1, x2, z2) { return lvRay(x1, z1, x2, z2, 1.2, lvSightT); }
function losMove(x1, z1, x2, z2) {
  const dx = x2 - x1, dz = z2 - z1, d = Math.hypot(dx, dz) || 1, px = -dz / d * 0.7, pz = dx / d * 0.7;
  return lvRay(x1, z1, x2, z2, 0.8, lvWalkT) && lvRay(x1 + px, z1 + pz, x2 + px, z2 + pz, 0.8, lvWalkT) && lvRay(x1 - px, z1 - pz, x2 - px, z2 - pz, 0.8, lvWalkT);
}
function lvNearestWalk(c, r) {
  if (lvWalkT(lvAt(c, r))) return [c, r];
  for (let rad = 1; rad < 6; rad++) for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) if (lvWalkT(lvAt(c + dx, r + dy))) return [c + dx, r + dy];
  return [c, r];
}
function lvAStar(x1, z1, x2, z2) {
  const { W, H } = LV;
  const [sc, sr] = lvNearestWalk(...lvTile(x1, z1)), [gc, gr] = lvNearestWalk(...lvTile(x2, z2));
  const N = W * H, gS = new Float32Array(N).fill(1e9), from = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
  const open = [sr * W + sc]; gS[sr * W + sc] = 0;
  const h = (i) => Math.hypot(i % W - gc, Math.floor(i / W) - gr);
  const goal = gr * W + gc;
  while (open.length) {
    let bi = 0; for (let i = 1; i < open.length; i++) if (gS[open[i]] + h(open[i]) < gS[open[bi]] + h(open[bi])) bi = i;
    const cur = open[bi]; open.splice(bi, 1);
    if (cur === goal) break;
    if (closed[cur]) continue; closed[cur] = 1;
    const cx = cur % W, cy = Math.floor(cur / W);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = cx + dx, ny = cy + dy;
      if (!lvWalkT(lvAt(nx, ny))) continue;
      if (dx && dy && (!lvWalkT(lvAt(cx + dx, cy)) || !lvWalkT(lvAt(cx, cy + dy)))) continue; // no corner cutting
      const ni = ny * W + nx, ng = gS[cur] + (dx && dy ? 1.414 : 1);
      if (ng < gS[ni]) { gS[ni] = ng; from[ni] = cur; open.push(ni); }
    }
  }
  if (from[goal] < 0 && goal !== sr * W + sc) return null;
  const path = []; let i = goal;
  while (i >= 0 && i !== sr * W + sc) { path.push(lvCenter(i % W, Math.floor(i / W))); i = from[i]; }
  path.reverse();
  if (path.length) path[path.length - 1] = { x: x2, z: z2 };
  return path;
}
// steer a squad toward (gx,gz) around walls; returns the point to head for this frame
function navNext(s, gx, gz) {
  if (s.air) return [gx, gz];
  if (Math.hypot(gx - s.x, gz - s.z) < 0.5 || losMove(s.x, s.z, gx, gz)) { s.nav = null; return [gx, gz]; }
  const [kc, kr] = lvTile(gx, gz), k = kr * LV.W + kc;
  if (!s.nav || s.nav.k !== k || G.time - s.nav.t > 2.5) s.nav = { k, t: G.time, path: lvAStar(s.x, s.z, gx, gz) || [] };
  const P = s.nav.path;
  while (P.length > 1 && losMove(s.x, s.z, P[1].x, P[1].z)) P.shift();
  if (P.length && Math.hypot(P[0].x - s.x, P[0].z - s.z) < 1.0) P.shift();
  return P.length ? [P[0].x, P[0].z] : [gx, gz];
}
// keep a unit (circle r) out of wall / crate tiles
function lvCollide(o, rad = 0.45) {
  const [c0, r0] = lvTile(o.x, o.z), T = LV.T;
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
    const c = c0 + dc, r = r0 + dr;
    if (lvWalkT(lvAt(c, r))) continue;
    const p = lvCenter(c, r), minx = p.x - T / 2, maxx = p.x + T / 2, minz = p.z - T / 2, maxz = p.z + T / 2;
    const qx = clamp(o.x, minx, maxx), qz = clamp(o.z, minz, maxz);
    let dx = o.x - qx, dz = o.z - qz, d = Math.hypot(dx, dz);
    if (d >= rad) continue;
    if (d < 1e-4) { // centre inside the tile: leave by the shortest side
      const pen = [[o.x - minx, -1, 0], [maxx - o.x, 1, 0], [o.z - minz, 0, -1], [maxz - o.z, 0, 1]].sort((a, b) => a[0] - b[0])[0];
      o.x += pen[1] * (pen[0] + rad); o.z += pen[2] * (pen[0] + rad);
    } else { o.x = qx + dx / d * rad; o.z = qz + dz / d * rad; }
  }
}
// cover: a crate or wall corner between the target and the shooter halves the damage
function coverFactor(v, sx, sz) {
  const d = Math.hypot(sx - v.x, sz - v.z) || 1;
  const [c, r] = lvTile(v.x + (sx - v.x) / d * 1.9, v.z + (sz - v.z) / d * 1.9);
  const ch = lvAt(c, r);
  return ch === 'c' || ch === '#' || ch === 'o' ? 0.5 : 1;
}
function inCover(m) {
  const [c0, r0] = lvTile(m.x, m.z);
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if (lvAt(c0 + dc, r0 + dr) === 'c') { const p = lvCenter(c0 + dc, r0 + dr); if (Math.hypot(p.x - m.x, p.z - m.z) < 3.4) return true; }
  return false;
}
// enemies are only visible where an operator has line of sight
function soVisible(x, z) {
  for (const s of SQUADS) {
    if (!s.op || !s.alive) continue;
    const m = s.members[0];
    if (!m.alive || m.hidden) continue;
    if (dist2(m.x, m.z, x, z) < 36 * 36 && losClear(m.x, m.z, x, z)) return true;
  }
  return false;
}
