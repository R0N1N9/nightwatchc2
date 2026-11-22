// ---------- fog of war (Halo Wars style) ----------
// A coarse grid over the map. R = currently visible (smoothed), G = explored. Uploaded as a texture and
// applied by the FogOfWarPass in screen space (unexplored = black, explored = dim desaturated).
const FOW = { N: 128, vis: null, tgt: null, exp: null, data: null, tex: null, t: 0, on: true };
function initFow() {
  const N = FOW.N;
  FOW.vis = new Float32Array(N * N); FOW.tgt = new Float32Array(N * N); FOW.exp = new Float32Array(N * N);
  FOW.data = new Uint8Array(N * N * 4);
  FOW.tex = new THREE.DataTexture(FOW.data, N, N, THREE.RGBAFormat);
  FOW.tex.magFilter = FOW.tex.minFilter = THREE.LinearFilter;
  FOW.tex.needsUpdate = true;
  fowPass.uniforms.tFow.value = FOW.tex;
  fowPass.uniforms.uOn.value = 0;
}
const fowCell = (x) => (x / (FOW_EXTENT * 2) + 0.5) * FOW.N;
function fowStamp(x, z, r) {
  const N = FOW.N, cs = FOW_EXTENT * 2 / N;
  const cx = fowCell(x), cz = fowCell(z), rc = r / cs;
  const x0 = Math.max(0, Math.floor(cx - rc - 1)), x1 = Math.min(N - 1, Math.ceil(cx + rc + 1));
  const z0 = Math.max(0, Math.floor(cz - rc - 1)), z1 = Math.min(N - 1, Math.ceil(cz + rc + 1));
  for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
    const d = Math.hypot(i + 0.5 - cx, j + 0.5 - cz);
    const v = clamp((rc - d) / 1.6, 0, 1);
    const k = j * N + i;
    if (v > FOW.tgt[k]) FOW.tgt[k] = v;
  }
}
function updateFow(dt) {
  FOW.t -= dt;
  if (FOW.t > 0) return;
  const step = 0.1; FOW.t = step;
  FOW.tgt.fill(0);
  // vision sources: squads, structures, falling pods
  for (const s of SQUADS) {
    if (s.team !== TEAM_P || !s.alive) continue;
    const r = (s.def.vision || 28) + 6;
    if (s.inBunker) { fowStamp(s.inBunker.x, s.inBunker.z, r + BUNKER.rangeBonus); continue; }
    for (const m of s.members) if (m.alive && !m.hidden) { fowStamp(m.x, m.z, r); break; }
    // a second stamp at the squad anchor keeps spread-out squads fully lit
    fowStamp(s.x, s.z, r * 0.8);
  }
  if (BASE && BASE.alive) fowStamp(BASE.x, BASE.z, 78);
  for (const t of STRUCTS) if (t.alive && t !== BASE && t.team !== TEAM_E) { if (t.kind === 'c2' && !t.started && !t.ready) continue; fowStamp(t.x, t.z, t.kind === 'bunker' ? 40 : t.kind === 'outpost' ? 64 : t.kind === 'c2' ? 34 : 46); }
  for (const p of PODS) if (!p.landed || p.lt < 6) fowStamp(p.tx, p.tz, 14);
  const N = FOW.N, d = FOW.data;
  for (let k = 0; k < N * N; k++) {
    const t = FOW.tgt[k];
    const v = FOW.vis[k] + (t - FOW.vis[k]) * (t > FOW.vis[k] ? 0.6 : 0.25);
    FOW.vis[k] = v;
    if (v > FOW.exp[k]) FOW.exp[k] = v;
    d[k * 4] = v * 255; d[k * 4 + 1] = FOW.exp[k] * 255; d[k * 4 + 3] = 255;
  }
  FOW.tex.needsUpdate = true;
  FOW.mmDirty = true;
}
// gameplay visibility test (enemies outside vision are hidden and can't be clicked)
function fowVisible(x, z) {
  if (SO_NAV) return soVisible(x, z);
  if (!FOW.on) return true;
  const i = Math.floor(fowCell(x)), j = Math.floor(fowCell(z));
  if (i < 0 || j < 0 || i >= FOW.N || j >= FOW.N) return false;
  return FOW.vis[j * FOW.N + i] > 0.35;
}
function squadVisible(s) {
  if (s.team === TEAM_P) return true;
  for (const m of s.members) if (m.alive && !m.hidden && fowVisible(m.x, m.z)) return true;
  return false;
}
// minimap fog layer
let fowMM;
function fowMinimapLayer(W, H) {
  if (!fowMM) { fowMM = document.createElement('canvas'); fowMM.width = FOW.N; fowMM.height = FOW.N; FOW.mmImg = fowMM.getContext('2d').createImageData(FOW.N, FOW.N); }
  if (FOW.mmDirty) {
    FOW.mmDirty = false;
    const img = FOW.mmImg.data, N = FOW.N;
    for (let k = 0; k < N * N; k++) {
      const a = FOW.vis[k] > 0.5 ? 0 : FOW.exp[k] > 0.3 ? 70 : 140;
      img[k * 4] = 6; img[k * 4 + 1] = 8; img[k * 4 + 2] = 11; img[k * 4 + 3] = a;
    }
    fowMM.getContext('2d').putImageData(FOW.mmImg, 0, 0);
  }
  return fowMM;
}
