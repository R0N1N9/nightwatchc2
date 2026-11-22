// ---------- boot ----------
resetState();
G.running = false; G.mode = null;
initStructMats();
const _preWorld = new Set(scene.children);
initWorld();
const WORLD_OBJS = scene.children.filter(o => !_preWorld.has(o));
initRigs();
initFX();
initLance();
initSelRings();
initBase();
initFow();
STRUCTS.push(BASE);
buildMinimapBg();
// ---------- menu: live loadout preview squad ----------
const SHOW = { x: HQ_POS.x + 10, z: HQ_POS.z + 86 };
let SHOWCASE = makeSquad(UNITS.odst, TEAM_P, SHOW.x, SHOW.z, 0);
SHOWCASE.members.forEach((m, i) => { m.aim = i % 3 === 1 ? 1 : 0; m.aimT = 0; m.walk = i * 1.3; });
applyCustom();
function buildLoadoutUI() {
  const hex = (n) => '#' + n.toString(16).padStart(6, '0');
  for (const k of ['accent']) {
    const el = $('lo-' + k); el.innerHTML = '';
    for (const o of CUSTOM_OPTS[k]) {
      const b = document.createElement(k === 'helmet' ? 'button' : 'div');
      if (k === 'helmet') { b.className = 'btn tbtn' + (CUSTOM[k] === o[0] ? ' active' : ''); b.textContent = o[1]; }
      else { b.className = 'chip' + (CUSTOM[k] === o[0] ? ' on' : ''); b.style.background = hex(o[2]); b.title = o[1]; }
      b.onclick = () => { CUSTOM[k] = o[0]; saveCustom(); applyCustom(); buildLoadoutUI(); sfx('click'); };
      el.appendChild(b);
    }
    const n = $('lo-' + k + '-n'); if (n) n.textContent = (CUSTOM_OPTS[k].find(o => o[0] === CUSTOM[k]) || [])[1] || '';
  }
}
buildLoadoutUI();
// graphics look (NightWatch's Inked / OG switch): ink outlines on or off
const LOOK = { v: (() => { try { return localStorage.getItem('nwc.look') || 'inked'; } catch (e) { return 'inked'; } })() };
function applyLook() {
  fowPass.uniforms.uInk.value = LOOK.v === 'og' ? 0 : 1;
  for (const b of document.querySelectorAll('#lo-look .btn')) b.classList.toggle('active', b.dataset.l === LOOK.v);
}
for (const b of document.querySelectorAll('#lo-look .btn')) b.onclick = () => { LOOK.v = b.dataset.l; try { localStorage.setItem('nwc.look', LOOK.v); } catch (e) {} applyLook(); sfx('click'); };
applyLook();
// player models (hero rig / classic avatar): the rigs are baked at start, so a change reloads the menu
{
  const cur = (() => { try { return localStorage.getItem('nwc.models') || 'hero'; } catch (e) { return 'hero'; } })();
  for (const b of document.querySelectorAll('#lo-models .btn')) {
    b.classList.toggle('active', b.dataset.m === cur);
    b.onclick = () => { if (b.dataset.m === cur) return; try { localStorage.setItem('nwc.models', b.dataset.m); } catch (e) {} sfx('click'); location.reload(); };
  }
}
function menuCamera(now) {
  const t = now / 1000, a = Math.sin(t * 0.12) * 0.35;
  const c = squadCenter(SHOWCASE), y = heightAt(c.x, c.z);
  CAM.x = c.x; CAM.z = c.z; CAM.dist = CAM.zoomT = 40;
  if (camera.near !== 0.1) { camera.near = 0.1; camera.updateProjectionMatrix(); }
  const right = { x: Math.cos(a), z: -Math.sin(a) };
  const off = innerWidth > innerHeight * 1.6 ? 2.6 : innerWidth > innerHeight * 1.2 ? 1.7 : 0.4;   // push the squad to the right of the menu on wide screens
  camera.position.set(c.x + Math.sin(a) * 15, y + 4.2, c.z + Math.cos(a) * 15);
  camera.lookAt(c.x - right.x * off * 1.5, y + 1.6, c.z - right.z * off * 1.5);
  SKY.position.copy(camera.position);
}
applyQuality();
// soft environment reflections so metals read as metal, not black
scene.traverse(o => { const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []; for (const m of ms) if (m.isMeshStandardMaterial) m.envMapIntensity = m.metalness > 0.3 ? 0.7 : 0.3; });
terrainMesh.material.envMapIntensity = 0.12;
onResize();

function startGame(mode, diff, fac) {
  G.gameMode = mode;
  initAudio();
  if (SPLIT.want && NET.role === 'solo') enableSplit();
  const qv = document.querySelector('input[name=q]:checked').value;
  QUALITY.auto = qv === 'auto';
  QUALITY.level = qv === 'auto' ? (IS_TOUCH || (navigator.hardwareConcurrency || 8) <= 4 ? 1 : 2) : +qv;
  applyQuality();
  $('menu').style.display = 'none';
  document.body.classList.remove('menu');
  if (SHOWCASE) { SQUADS.splice(SQUADS.indexOf(SHOWCASE), 1); SHOWCASE = null; }
  camera.near = 2; camera.updateProjectionMatrix();
  G.running = true;
  fowPass.uniforms.uOn.value = 1; FOW.t = 0;
  CAM.x = HQ_POS.x; CAM.z = HQ_POS.z - 25; CAM.zoomT = 105; CAM.yaw = 0; CAM.tilt = 0;
  if (SPLIT.on) for (const v of SPLIT.views) Object.assign(v.cam, { yaw: 0, tilt: 0 });
  splitStartCams(HQ_POS.x, HQ_POS.z - 25, 120);
  if (mode === 'specops') {
    G.nextWaveT = Infinity;
    document.body.classList.add('specops');
    initSpecOps();
    if (SPLIT.on) { const c = { x: CAM.x, z: CAM.z, zoomT: CAM.zoomT, dist: CAM.dist, minD: CAM.minD, maxD: CAM.maxD, tilt: CAM.tilt }; withView(1, () => { Object.assign(CAM, c); buildRoster(); }); }
    banner('OPERATION COLD ARCHIVE', 'Drop your operators · plant charges on the archive server · exfil from the dock', 6);
    nwVoice('startSpec');
    radio('Target archive server, data floor. No two SENTINEL sites are built alike: ISR marks the vault in orange on your tactical map. Tap a card, then tap the floor to drop each operator.', false, 'OVERWATCH');
    return;
  }
  if (mode === 'c2') {
    G.nextWaveT = Infinity;
    c2Init(diff || 'normal', fac || 'brood');
    later(0.6, () => nwVoice('start'));
    return;
  }
  if (mode === 'skirmish') {
    G.nextWaveT = Infinity;
    initHive(diff, fac);
    setupExpansions();
    const asc = FAC_KEY === 'ascendancy';
    banner(asc ? 'FIND THE AUGMENT CORE' : 'FIND THE SENTINEL CORE', `${FAC.name} · ${AI.diff.name} · 3 possible sites marked in red`, 6);
    radio(`ISR narrowed the ${asc ? 'Augment core' : 'SENTINEL core'} down to three sites (red marks A, B, C). Only one is real. Drop a squad on each to find out.`);
    later(16, () => radio(`${EXPANSIONS.length} expansion sites are marked in blue. Tap one to drop an outpost (${OUTPOST.cost}) for more slots, turrets and income.`));
    later(7, () => radio(asc ? 'Expect hard-light phase-ins behind our lines once they find us.' : 'It will grow, counter-attack and breach behind our lines through the service tunnels. Find it fast.', false, 'OVERWATCH'));
  } else banner('HOLD THE COMMAND POST', `Endless waves · first contact in ${Math.ceil(G.nextWaveT)}s`, 6);
  radio('Sniper cell, Overwatch. ISR on station. Ten pods racked and ready: drop at will.', false, 'OVERWATCH');
  later(0.6, () => nwVoice('start'));
  later(5, () => radio('Tip: build a Supply Depot first for income, then an Uplink Array to unlock tech.'));
  if (NET.role !== 'solo' || SPLIT.on) { document.body.classList.add('coop'); for (const v of [0, 1]) withView(v, updateShareBtn); }
  if (NET.role === 'guest') return;   // the host runs the battle; the guest mirrors it
}
const newSeed = () => 1 + Math.floor(Math.random() * 2e9);
// Onslaught (solo / split screen) also starts on a freshly generated map
function startOnslaught() {
  if (NET.role === 'solo') {
    try {
      sessionStorage.setItem('hellpods.boot', JSON.stringify({ mode: 'onslaught', seed: newSeed(), split: SPLIT.want, q: document.querySelector('input[name=q]:checked').value }));
      $('menuMain').style.opacity = 0.4; location.reload(); return;
    } catch (_) {}
  }
  startGame('onslaught');
}
$('btnSpecOps').onclick = () => { initAudio(); $('menuMain').style.display = 'none'; $('staging').style.display = 'block'; buildStaging(); sfx('click'); };
$('btnStageBack').onclick = () => { document.body.classList.remove('staging2'); $('staging').style.display = 'none'; $('menuMain').style.display = 'block'; };
$('btnStageGo').onclick = () => startGame('specops');
$('soSupplyBtn').onclick = () => G.mode === 'supply' ? setMode(null) : beginSupply();
$('soFocusBtn').onclick = () => { const t = feedTarget(); if (t) centerOn([t]); };
$('btnOnslaught').onclick = startOnslaught;
let SKIRMISH_DIFF = 'normal';
for (const b of document.querySelectorAll('#diffPick .btn')) b.onclick = (e) => {
  e.stopPropagation(); SKIRMISH_DIFF = b.dataset.d;
  for (const o of document.querySelectorAll('#diffPick .btn')) o.classList.toggle('active', o === b);
};
let SKIRMISH_FAC = 'brood';
for (const b of document.querySelectorAll('#facPick .btn')) b.onclick = (e) => {
  e.stopPropagation(); SKIRMISH_FAC = b.dataset.f;
  for (const o of document.querySelectorAll('#facPick .btn')) o.classList.toggle('active', o === b);
};
// map direction words (north = -z, the default camera's "up")
function compassDir(dx, dz) { const n = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west']; return n[Math.round(((Math.atan2(dx, -dz) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8]; }
// Skirmish reloads into a freshly generated map with both bases at random spots, then starts by itself
// Command & Control (StarCraft-style): its own faction / difficulty picks, a fresh map on a page load
let C2_DIFF = 'normal', C2_FAC = 'brood';
for (const b of document.querySelectorAll('#c2FacPick .btn')) b.onclick = (e) => { e.stopPropagation(); C2_FAC = b.dataset.f; for (const o of document.querySelectorAll('#c2FacPick .btn')) o.classList.toggle('active', o === b); };
for (const b of document.querySelectorAll('#c2DiffPick .btn')) b.onclick = (e) => { e.stopPropagation(); C2_DIFF = b.dataset.d; for (const o of document.querySelectorAll('#c2DiffPick .btn')) o.classList.toggle('active', o === b); };
$('btnC2').onclick = (e) => {
  e.stopPropagation();
  try {
    sessionStorage.setItem('hellpods.boot', JSON.stringify({ mode: 'c2', seed: newSeed(), diff: C2_DIFF, fac: C2_FAC, q: document.querySelector('input[name=q]:checked').value }));
    $('menuMain').style.opacity = 0.4; location.reload(); return;
  } catch (_) {}
  startGame('c2', C2_DIFF, C2_FAC);
};
$('btnSkirmish').onclick = (e) => {
  e.stopPropagation();
  if (NET.role === 'solo') {
    try {
      sessionStorage.setItem('hellpods.boot', JSON.stringify({ mode: 'skirmish', seed: newSeed(), diff: SKIRMISH_DIFF, fac: SKIRMISH_FAC, split: SPLIT.want, q: document.querySelector('input[name=q]:checked').value }));
      $('menuMain').style.opacity = 0.4; location.reload(); return;
    } catch (_) {}
  }
  startGame('skirmish', SKIRMISH_DIFF, SKIRMISH_FAC);
};
if (BOOT && BOOT.mode === 'onslaught') {
  const q = document.querySelector(`input[name=q][value="${BOOT.q}"]`); if (q) q.checked = true;
  if (BOOT.split) { SPLIT.want = true; document.body.classList.add('allowSplit'); }
  setTimeout(() => startGame('onslaught'), 60);
}
if (BOOT && BOOT.mode === 'c2') {
  const q = document.querySelector(`input[name=q][value="${BOOT.q}"]`); if (q) q.checked = true;
  setTimeout(() => startGame('c2', BOOT.diff || 'normal', BOOT.fac || 'brood'), 60);
}
if (BOOT && BOOT.mode === 'skirmish') {
  SKIRMISH_DIFF = BOOT.diff || 'normal'; SKIRMISH_FAC = BOOT.fac || 'brood';
  const q = document.querySelector(`input[name=q][value="${BOOT.q}"]`); if (q) q.checked = true;
  if (BOOT.split) { SPLIT.want = true; document.body.classList.add('allowSplit'); }
  setTimeout(() => startGame('skirmish', SKIRMISH_DIFF, SKIRMISH_FAC), 60);
}
{ const b = loadBest(); if (b) $('bestWave').textContent = `Best: wave ${b}`; }
$('btnAgain').onclick = () => location.reload();
initLobby();
{ let framed = false; try { framed = window.top !== window; } catch (_) { framed = true; }
  if (framed || !window.RTCPeerConnection) $('coopStatus').textContent = 'Online co-op needs the web version: open the game\'s Netlify / GitHub Pages link in Safari or Chrome. (Split screen works here.)'; }
$('tbShare').onclick = () => { toggleShare(); const v = SPLIT.cur; setTimeout(() => withView(v, updateShareBtn), 150); };
function updateShareBtn() { $('tbShare').classList.toggle('active', !!G.share[G.me]); $('tbShareTxt').textContent = G.share[G.me] ? 'Sharing' : 'Share control'; }

// ---------- loop ----------
let frameN = 0, lastT = performance.now(), fpsAcc = 0, fpsN = 0, hoverT = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (SPLIT.on) { SPLIT.inInput = false; useView(0); }
  let dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  fpsAcc += dt; fpsN++;
  if (fpsAcc > 0.5) { $('fps').textContent = Math.round(fpsN / fpsAcc) + ' fps'; fpsAcc = 0; fpsN = 0; }
  const simDt = G.running && !G.paused ? dt : 0;
  if (NET.role === 'guest') { if (G.running) { guestPresent(dt); pruneSelection(); } }
  else if (simDt > 0 && !(G.over && G.time > 0 && !BASE.alive && G.endT > 4)) {
    // fixed-ish substeps keep combat stable at low frame rates
    const steps = simDt > 0.034 ? 2 : 1;
    useView(0);
    for (let i = 0; i < steps; i++) simStep(simDt / steps);
    if (!SPLIT.on) pruneSelection();
  }
  hostTick(dt);
  if (SPLIT.on && G.running) {
    // split screen: shared world updates once, then each half draws itself
    updateFow(dt);
    if (!G.paused) adaptQuality(dt);
    RIG_LOD.skipMinor = QUALITY.level <= 1 || CAM.dist > 175;
    renderUnits();
    frameN++;
    if (!G.paused && !SO_NAV) updateAmbient(dt);
    nwAudioTick(dt);
    updateFXObjects(simDt);
    renderSplit(dt);
    return;
  }
  updateCamera(dt);
  if (!G.running && SHOWCASE) menuCamera(now);
  if (G.running) updateFow(dt);
  updateInput(dt);
  if (G.running && !G.paused) adaptQuality(dt);
  hoverT -= dt;
  if (hoverT <= 0 && G.running && MS.kind === 'mouse') { hoverT = 0.08; MS.hoverSquad = MS.inside ? pickSquad(MS.x, MS.y, () => true) : null; canvas.style.cursor = G.mode ? 'crosshair' : MS.hoverSquad && MS.hoverSquad.team === TEAM_E && SELECTION.length ? 'crosshair' : 'default'; }
  RIG_LOD.skipMinor = QUALITY.level <= 1 || CAM.dist > 175;
  renderUnits();
  if (G.running) updateSelRings();
  frameN++;
  if (!G.paused && !SO_NAV) updateAmbient(dt);
  updateFXObjects(simDt || (G.running ? 0 : dt));
  c2Frame();
  irPrep();
  composer.render();
  if (G.running && G.gameMode === 'specops') { renderFeed(dt); if (!G.paused) updateSOHud(); }
  if (G.running) { drawOverlay(dt); updateHUD(dt); drawMinimap(dt); }
}
requestAnimationFrame(frame);
// expose for debugging / tests
window.HP = { C2, c2Spawn, c2Train, c2Select, revealHiveSite, hiveBuild, startModule, finishModule, startTurret, finishTurret, REPAIR, lvTileP: (x, z) => lvTile(x, z), lvGenerate, lvRoomTile, lvMapT, OBJ, LANES, EXPANSIONS, income, countModules, BASES: () => BASES, selBaseInfo: () => SEL_BASE && [SEL_BASE.kind, SEL_BASE.i, SEL_BASE.base && SEL_BASE.base.kind], updateFow, SITES, STRUCTS: () => STRUCTS, SPLIT, withView, toScreen, viewXf, viewToScr, viewRect, setSelection: (l) => setSelection(l), completeResearch, hostTick, guestPresent, NET, act, runAct, LV, lvCenter, soWalk, SO, deployOp, dropSupply,  GROUND, get terrainMesh() { return terrainMesh; }, CREEP, get FAC() { return FAC; }, HIVEST, AI, startGame, gradePass, fowPass, FOW, deployBunker, garrison, QUALITY, applyQuality, THREE, sel: () => SELECTION, bunkers: () => BUNKERS, scene, renderer, bloom, camera, get FX() { return FX; }, get SMOKE() { return SMOKE; }, simStep, G, SQUADS: () => SQUADS, BASE: () => BASE, tryDrop, CAM, spawnWave, startOnslaught, UNITS, makeSquad, alienArrive, telegraphArrival, TEAM_E };
document.addEventListener('pointerdown', () => { if (AUDIO.ctx) initAudio(); }, true);
