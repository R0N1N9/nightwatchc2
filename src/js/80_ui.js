// ---------- HUD ----------
const UI = { dirty: true, sig: '', t: 0 };
// HUD lookups go through the current split-screen view (view 1 has its own copy of the HUD)
let HUDROOT = null;
const _hud = new Map();
const $ = (id) => {
  if (!HUDROOT) return document.getElementById(id);
  let e = _hud.get(id);
  if (!e || !e.isConnected) { e = HUDROOT.querySelector('#' + id) || document.getElementById(id); _hud.set(id, e); }
  return e;
};
const ov = $('overlay'), octx = ov.getContext('2d');
function resizeOverlay() { const d = Math.min(devicePixelRatio, 2); ov.width = innerWidth * d; ov.height = innerHeight * d; octx.setTransform(d, 0, 0, d, 0, 0); }
resizeOverlay();

function radio(msg, warn = false, who = 'COMMAND') {
  // split screen: news reaches both halves; a player's own feedback stays on their half
  if (SPLIT.on && !SPLIT.inInput && !SPLIT.bcast) { SPLIT.bcast = true; try { for (const v of [0, 1]) withView(v, () => radio(msg, warn, who)); } finally { SPLIT.bcast = false; } return; }
  // co-op host: messages caused by the teammate's own action go only to them; battle-wide news goes to both
  if (typeof NET !== 'undefined' && NET.role === 'host' && NET.partner) {
    if (NET.inAct && ACTOR !== G.me) { NET.evq.push(['msg', msg, warn, who]); return; }
    if (!NET.inAct) NET.evq.push(['msg', msg, warn, who]);
  }
  const el = document.createElement('div');
  if (warn) el.className = 'warn';
  const t = typeof G !== 'undefined' && G.time ? `${Math.floor(G.time / 60)}:${String(Math.floor(G.time % 60)).padStart(2, '0')}` : '';
  el.innerHTML = `<em>${t}</em><b>${who}</b>${msg}`;
  const r = $('radio'); r.appendChild(el);
  while (r.children.length > 6) r.removeChild(r.firstChild);
  setTimeout(() => el.remove(), 7000);
}
let lastSay = '', lastSayT = 0;
function say(msg, warn = false) {
  const now = performance.now();
  if (msg === lastSay && now - lastSayT < 2500) return;
  lastSay = msg; lastSayT = now;
  radio(msg, warn, warn ? 'ALERT' : 'COMMAND');
  if (warn) sfx('click');
}
let bannerT = 0;
function banner(title, sub = '', dur = 4) {
  if (SPLIT.on && !SPLIT.bcast) { SPLIT.bcast = true; try { for (const v of [0, 1]) withView(v, () => banner(title, sub, dur)); } finally { SPLIT.bcast = false; } return; }
  if (typeof NET !== 'undefined' && NET.role === 'host' && NET.partner && !NET.inAct && title) NET.evq.push(['ban', title, sub, dur]);
  const b = $('banner');
  if (!title) { b.style.display = 'none'; return; }
  b.innerHTML = `<div class="t">${title}</div>${sub ? `<div class="sub">${sub}</div>` : ''}`;
  b.style.display = 'block'; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show'); bannerT = dur;
}

// pod charge icons
{ const p = $('pods'); for (let i = 0; i < POD_MAX; i++) { const d = document.createElement('div'); d.className = 'pod'; d.innerHTML = ic('podf'); p.appendChild(d); } }
$('btnDrop').onclick = () => {
  if (recentDrag()) return;
  G.mode === 'drop' ? setMode(null) : beginDrop();
};
// DROP ODST button, touch and mouse:
//   tap = drop one squad · drag onto the map = drop it where you let go · press and hold = rapid drop
//   (tap anywhere to keep dropping until the pods run out, or tap DROP again to stop)
const DROPBTN = { used: 0 };
// what each placement button can do: can it start, how to fire it, and whether press-and-hold means rapid placing
const PLACE = {
  drop:   { ok: () => G.charges >= 1 || (say('Drop racks reloading.', true), false), fire: (g) => act('drop', { x: g.x, z: g.z }), rapid: true, tip: 'Rapid drop: tap anywhere to drop. Tap DROP again to stop.' },
  drone:  { ok: () => vehicleReady('drone'), fire: (g) => act('vdrop', { kind: 'drone', x: g.x, z: g.z }), rapid: true, tip: 'Rapid drone crates: tap anywhere (100 each). Tap Drones again to stop.' },
  tank:   { ok: () => vehicleReady('tank'), fire: (g) => act('vdrop', { kind: 'tank', x: g.x, z: g.z }), rapid: true, tip: 'Rapid tank drops: tap anywhere (200 each). Tap Tanks again to stop.' },
  bunker: { ok: () => (G.research.bunkers || (say('Research Fortified Positions at the Armory first.', true), false)), fire: (g) => act('bunker', { x: g.x, z: g.z }) },
  lance:  { ok: () => (G.lanceCd <= 0 || (say('Overwatch strike recharging.', true), false)), fire: (g) => act('lance', { x: g.x, z: g.z }) },
};
// a pulsing marker that follows the finger while something is dragged out of a bay
const dragGhost = (() => { const d = document.createElement('div'); d.id = 'dragGhost'; document.body.appendChild(d); return d; })();
function showGhost(x, y, mode) { dragGhost.style.display = 'block'; dragGhost.style.left = x + 'px'; dragGhost.style.top = y + 'px'; dragGhost.className = mode === 'drop' ? '' : 'blue'; }
// panel = a whole bay (Hellpod Bay / Hive Bay): drag from anywhere on it that isn't one of its own buttons
function bindDropButton(el, vi, mode = 'drop', panel = false) {
  const P = PLACE[mode];
  let st = null;
  const local = (e) => { if (!SPLIT.on) return { x: e.clientX, y: e.clientY }; const r = viewRect(vi); return scrToView(vi, e.clientX - r.x, e.clientY - r.y); };
  const on = (t, fn) => el.addEventListener(t, (e) => withView(vi, () => fn(e), true));
  on('pointerdown', e => {
    if (!G.running || G.over || (e.pointerType === 'mouse' && e.button !== 0)) return;
    if (panel && e.target.closest('button')) return;   // the bay's own buttons handle themselves
    st = { id: e.pointerId, x: e.clientX, y: e.clientY, drag: false, hold: false };
    el.classList.add('pressing');
    try { el.setPointerCapture(e.pointerId); } catch (_) {}
    st.timer = setTimeout(() => withView(vi, () => {
      if (!st || st.drag) return;
      if (!P.rapid) return;
      st.hold = true; DROPBTN.used = performance.now() + 1e6;
      if (!P.ok()) return;
      setMode(mode); G.stickyMode = true;
      $('modeTip').textContent = P.tip;
      if (navigator.vibrate) try { navigator.vibrate(25); } catch (_) {}
      sfx('click');
    }, true), 450);
  });
  on('pointermove', e => {
    if (!st || st.id !== e.pointerId || st.hold) return;
    if (!st.drag && Math.hypot(e.clientX - st.x, e.clientY - st.y) > 18) {
      st.drag = true; clearTimeout(st.timer); DROPBTN.used = performance.now() + 1e6;
      if (!P.ok()) { st.dead = true; return; }
      setMode(mode); $('modeTip').textContent = 'Let go on the map to place it there.';
    }
    if (st.dead) return;
    if (st.drag) { const p = local(e); MS.x = p.x; MS.y = p.y; MS.inside = true; showGhost(e.clientX, e.clientY, mode); }
  });
  const end = (e, cancel) => {
    if (!st || st.id !== e.pointerId) return;
    clearTimeout(st.timer);
    const s = st; st = null;
    el.classList.remove('pressing'); dragGhost.style.display = 'none';
    if (s.drag || s.hold) DROPBTN.used = performance.now();
    if (!s.drag) return;
    // dropped onto the battlefield (the 3D view of this same half)?
    const over = document.elementFromPoint(e.clientX, e.clientY);
    const p = local(e), g = !cancel && over === canvas && (!SPLIT.on || ptrViewAt(e.clientX, e.clientY) === vi) ? groundPick(p.x, p.y) : null;
    if (g && !s.dead) { P.fire(g); MARKS.push({ x: g.x, z: g.z, t: 0, c: mode === 'drop' ? '#f2a33a' : '#46d3ff' }); }
    setMode(null);
  };
  on('pointerup', e => end(e, false));
  on('pointercancel', e => end(e, true));
}
const BAY_BINDS = [['btnDrop', 'drop'], ['btnDrone', 'drone'], ['btnTank', 'tank'], ['btnBunker', 'bunker'], ['btnLance', 'lance'], ['btnHive', 'drone'], ['drop', 'drop', true], ['hive', 'drone', true]];
for (const [id, mode, panel] of BAY_BINDS) bindDropButton($(id), 0, mode, panel);
$('btnHive').onclick = () => { if (!recentDrag()) beginVehicle('drone'); };
const recentDrag = () => performance.now() - (DROPBTN.used || 0) < 800;   // that press was a drag or a hold, not a tap
$('btnLance').onclick = () => { if (!recentDrag()) G.mode === 'lance' ? setMode(null) : beginLance(); };
$('btnDrone').onclick = () => { if (!recentDrag()) beginVehicle('drone'); };
$('btnTank').onclick = () => { if (!recentDrag()) beginVehicle('tank'); };
$('btnBunker').onclick = () => { if (!recentDrag()) G.mode === 'bunker' ? setMode(null) : beginBunker(); };
$('tbArmy').onclick = () => { setSelection(SQUADS.filter(s => canCtrl(s) && !s.inBunker)); sfx('click'); };
$('tbClear').onclick = () => { setMode(null); setSelection([]); SEL_BASE = null; UI.dirty = true; };
$('tbMenu').onclick = () => {
  const on = !$('quitBox').classList.contains('show');
  $('quitBox').classList.toggle('show', on);
  $('quitNote').textContent = NET.role !== 'solo' ? 'Quitting ends the co-op game for your teammate too.' : SPLIT.on ? 'Quitting ends the game for both players.' : 'This battle will be lost.';
  if (NET.role !== 'guest') { G.paused = on; banner(on ? 'PAUSED' : '', on ? 'Menu open' : '', on ? 1e9 : 0); }
};
$('btnResume').onclick = () => { $('quitBox').classList.remove('show'); if (NET.role !== 'guest') { G.paused = false; banner(''); } };
$('btnQuit').onclick = () => location.reload();
$('tbPause').onclick = () => { G.paused = !G.paused; banner(G.paused ? 'PAUSED' : '', G.paused ? 'Tap pause again to resume' : '', G.paused ? 1e9 : 0); };
$('modeTip').onclick = () => setMode(null);
$('tbCompass').onclick = () => { CAM.yaw = 0; CAM.tilt = 0; sfx('click'); };
$('tbIR').onclick = () => toggleIR();
$('btnBase').onclick = () => { selectBase({ kind: 'hq' }); CAM.x = BASE.x; CAM.z = BASE.z - 20; };

function fmt(n) { return Math.floor(n).toLocaleString(); }
function updateHUD(dt) {
  if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) $('banner').style.display = 'none'; }
  UI.t -= dt;
  if (UI.t > 0 && !UI.dirty) return;
  UI.t = 0.1;
  $('supply').textContent = fmt(G.supply);
  $('income').textContent = `+${income().toFixed(1)}/s`;
  const pu = popUsed(), pc = popCap();
  $('pop').textContent = `${pu}/${pc}`; $('pop').style.color = pu >= pc ? 'var(--bad)' : '';
  $('tech').textContent = techLevel();
  const hf = BASE.hp / BASE.hpMax;
  $('hqhp').textContent = Math.ceil(hf * 100) + '%';
  $('hqhp').style.color = hf < 0.35 ? 'var(--bad)' : '';
  $('hqbar').style.width = (hf * 100) + '%';
  $('hqbar').style.background = hf < 0.35 ? 'linear-gradient(90deg,#b52a1f,#ff5b4b)' : hf < 0.65 ? 'linear-gradient(90deg,#b9842a,#e9a23b)' : '';
  if (G.gameMode === 'skirmish' || G.gameMode === 'c2') {
    $('waveLbl').textContent = FAC.core.name;
    $('wave').textContent = HIVEST.core ? Math.ceil(HIVEST.core.hp / HIVEST.core.hpMax * 100) + '%' : '-';
    $('waveT').textContent = `${SQUADS.filter(s => s.alive && s.team === TEAM_E).length} hostiles · ${AI.diff.name}`;
  } else {
    $('wave').textContent = G.wave;
    $('waveT').textContent = `next ${Math.max(0, Math.ceil(G.nextWaveT))}s` + (G.threat > 1.01 ? ` · ×${G.threat.toFixed(1)}` : '');
  }
  // drop bay
  const pods = $('pods').children;
  for (let i = 0; i < pods.length; i++) pods[i].className = 'pod' + (i < G.charges ? ' on' : '');
  $('chargeTxt').innerHTML = `${G.charges}<small>/${POD_MAX}</small>`;
  const rl = podReload();
  $('reloadBar').style.width = G.reloading ? ((1 - G.reloadT / rl) * 100) + '%' : '100%';
  $('reloadTxt').textContent = G.reloading ? `Reloading pod rack… ${Math.ceil(G.reloadT)}s (+1 per ${rl.toFixed(0)}s)` : 'Racks full';
  const canDrop = G.charges > 0 && G.supply >= UNITS.odst.cost && pu < pc;
  $('btnDrop').classList.toggle('dis', !canDrop);
  $('btnDrop').classList.toggle('active', G.mode === 'drop');
  $('btnLance').classList.toggle('dis', G.lanceCd > 0);
  $('btnLance').classList.toggle('active', G.mode === 'lance');
  const nb = BUNKERS.filter(b => b.alive).length;
  $('btnBunker').classList.toggle('dis', !G.research.bunkers || G.supply < BUNKER.cost || nb >= BUNKER.max);
  $('btnBunker').classList.toggle('active', G.mode === 'bunker');
  $('bunkerTxt').textContent = G.research.bunkers ? `${nb}/${BUNKER.max}` : '';
  const hasAir = countModules('airpad') > 0, hasVeh = countModules('vehbay') > 0;
  const hv = $('hive'); hv.style.display = hasAir && G.gameMode !== 'specops' ? 'block' : 'none';
  if (hasAir) {
    hv.style.bottom = ($('drop').offsetHeight + 18) + 'px';
    const canHive = G.supply >= DRONE_COST && pu + UNITS.drone.pop <= pc;
    $('btnHive').classList.toggle('dis', !canHive); $('btnHive').classList.toggle('active', G.mode === 'drone');
    $('hiveSub').textContent = canHive ? `${Math.floor(G.supply / DRONE_COST)} crate${G.supply >= DRONE_COST * 2 ? 's' : ''} affordable · ${SQUADS.filter(s => s.def === UNITS.drone && s.alive && (s.owner || 0) === G.me).length} swarm(s) out` : (G.supply < DRONE_COST ? 'Need 100 supply' : 'Population cap reached');
  }
  for (const [id, m] of [['btnDrop', 'drop'], ['btnHive', 'drone'], ['btnDrone', 'drone'], ['btnTank', 'tank']]) $(id).classList.toggle('rapid', G.mode === m && !!G.stickyMode);
  $('btnDrone').classList.toggle('dis', !hasAir || G.supply < DRONE_COST || pu + UNITS.drone.pop > pc);
  $('btnDrone').classList.toggle('active', G.mode === 'drone');
  $('btnTank').classList.toggle('dis', !hasVeh || G.supply < TANK_COST || pu + UNITS.hovertank.pop > pc);
  $('btnTank').classList.toggle('active', G.mode === 'tank');
  $('lanceCd').style.setProperty('--cd', G.lanceCd > 0 ? G.lanceCd / LANCE_CD : 0);
  $('compassN').style.transform = `rotate(${CAM.yaw}rad)`;
  if (C2.on) c2HUD();
  updateCmdPanel();
  UI.dirty = false;
}

// ---------- context panel ----------
function pipHTML(s) {
  let h = '<div class="pips">';
  for (let i = 0; i < s.count; i++) {
    const f = clamp((s.hp - i * s.hpPer) / s.hpPer, 0, 1);
    h += f >= 0.999 ? '<i class="f"></i>' : f > 0 ? `<i class="h" style="--p:${(f * 100).toFixed(0)}%"></i>` : '<i></i>';
  }
  return h + '</div>';
}
function cmdSig() {
  if (SELECTION.length) return 'S' + SELECTION.map(s => s.id + ':' + aliveMembers(s) + ':' + s.rank).join(',') + '|' + G.research.frag + G.research.bunkers + (G.mode || '');
  if (SEL_BASE && SEL_BASE.kind === 'bunker') { const b = SEL_BASE.b; return `K${b.id}|${b.occ.map(s => s.id + ':' + aliveMembers(s)).join(',')}|${b.dropping || b.unfolding ? 1 : 0}`; }
  if (SEL_BASE && SEL_BASE.kind === 'site') return `X${SEL_BASE.site.i}|${SEL_BASE.site.base ? 1 : 0}|${G.supply >= OUTPOST.cost ? 1 : 0}`;
  if (SEL_BASE) {
    const r = Object.keys(G.research).join(','), B = selBase();
    const sl = B.slots.map(s => (s.type || '-') + (s.build >= 0 ? 'b' : '') + (s.research ? s.research.key : '')).join(',');
    const so = B.sockets.map(s => (s.type || '-') + (s.build >= 0 ? 'b' : '')).join(',');
    const aff = Math.floor(G.supply / 50);
    return `B${B.id}${SEL_BASE.kind}${SEL_BASE.i}|${UI.confirm || ''}|${B.ready ? 1 : 0}|${BASE.tier}${BASE.tierBuild ? 'u' : ''}|${sl}|${so}|${r}|${aff}|${techLevel()}`;
  }
  return 'none';
}
function updateCmdPanel() {
  if (C2.on) return c2Panel($('cmd'));
  const sig = cmdSig();
  const el = $('cmd');
  if (sig !== UI.sig) {
    UI.sig = sig;
    el.classList.toggle('idle', sig === 'none');   // split screen hides the idle help to free up the half
    if (SELECTION.length) el.innerHTML = squadPanel();
    else if (SEL_BASE && SEL_BASE.kind === 'bunker') el.innerHTML = bunkerPanel(SEL_BASE.b);
    else if (SEL_BASE && SEL_BASE.kind === 'site') el.innerHTML = sitePanel(SEL_BASE.site);
    else if (SEL_BASE) el.innerHTML = basePanel();
    else el.innerHTML = `<div class="col" style="flex:1"><div class="ptitle">Command</div><div class="hint"><b>DROP</b> with <b>Q</b> (or the Drop Rack) and click anywhere: six pods, one fireteam. ${POD_MAX} charges racked; the rack reloads one at a time once you start dropping.<br>
      Select the <b>COMMAND POST</b> (<b>H</b>) to build modules, turrets and research. Fog hides anything your troops can't see.<br>
      <span class="tri"><span>INFANTRY</span>beats air <span>ARMOR</span>beats infantry <span>AIR</span>beats armor</span></div></div>`;
    bindPanel(el);
  }
  // live values
  for (const n of el.querySelectorAll('[data-pips]')) {
    const s = SQUADS.find(o => o.id == n.dataset.pips);
    if (s) n.innerHTML = pipHTML(s);
  }
  for (const n of el.querySelectorAll('[data-prog]')) {
    const [k, i] = n.dataset.prog.split(':');
    let f = 0;
    if (k === 'slot') { const s = selBase().slots[i]; f = s.build >= 0 ? s.build / s.buildTime : s.research ? s.research.t / s.research.time : 0; }
    else if (k === 'sock') { const s = selBase().sockets[i]; f = s.build >= 0 ? s.build / s.buildTime : 0; }
    else if (k === 'tier') f = BASE.tierBuild ? BASE.tierBuild.t / BASE.tierBuild.time : 0;
    n.style.width = (f * 100) + '%';
  }
  for (const n of el.querySelectorAll('[data-cd]')) {
    const k = n.dataset.cd;
    let v = 0, tot = 1;
    if (k === 'frag') { v = Math.max(...SELECTION.map(s => s.fragCd || 0), 0); tot = FRAG_CD; }
    if (k === 'rein') { v = Math.min(...SELECTION.map(s => s.reinCd || 0)); tot = 20; }
    n.style.setProperty('--cd', v > 0 ? v / tot : 0);
    const t = n.nextElementSibling; if (t && t.classList.contains('cdt')) t.textContent = v > 0 ? Math.ceil(v) : '';
  }
}
const UNIT_ICON = { drone: 'airpad', hovertank: 'vehbay', gnats: 'airpad', shards: 'airpad', odst: 'odst', skitter: 'brood', thrall: 'pop', carapace: 'base', wraith: 'airpad' };
const MOD_ICON = { depot: 'depot', dropbay: 'dropbay', reactor: 'reactor', armory: 'armory', airpad: 'airpad', vehbay: 'vehbay' };
const ib = (act, icon, label, key, extra = '', cls = '') => `<button class="btn ib ${cls}" data-act="${act}">${ic(icon)}${label}${key ? `<span class="key">${key}</span>` : ''}${extra}</button>`;
function unitCard(s, focus = true) {
  const icn = UNIT_ICON[Object.keys(UNITS).find(k => UNITS[k] === s.def)] || 'odst';
  return `<div class="card" ${focus ? `data-focus="${s.id}"` : ''}><div class="top">${ic(icn)}${s.def.short}${s.rank ? `<span class="rk">${'▲'.repeat(s.rank)}</span>` : ''}</div><div data-pips="${s.id}">${pipHTML(s)}</div></div>`;
}
function squadPanel() {
  const cards = SELECTION.slice(0, 30).map(s => unitCard(s)).join('');
  const odst = SELECTION.some(s => s.def === UNITS.odst);
  const missing = SELECTION.reduce((a, s) => a + (s.def === UNITS.odst ? s.count - aliveMembers(s) : 0), 0);
  const troopers = SELECTION.reduce((a, s) => a + aliveMembers(s), 0);
  return `<div class="col" style="flex:1;min-width:0"><div class="ptitle">${SELECTION.length} squad${SELECTION.length > 1 ? 's' : ''} · ${troopers} operators</div><div class="cards">${cards}</div></div>
  <div class="abil">
    ${ib('amove', 'amove', 'Attack', 'A')}
    ${ib('stop', 'stop', 'Stop', 'S')}
    ${ib('center', 'focus', 'Focus', '␣')}
    ${ib('clear', 'clear', 'Clear', 'Esc')}
    ${ib('frag', 'frag', 'Frags', 'G', '<i class="cd" data-cd="frag"></i><span class="cdt"></span>', odst && G.research.frag ? '' : 'dis')}
    ${ib('rein', 'reinforce', 'Reinforce', 'R', `<i class="cd" data-cd="rein"></i><span class="cdt"></span>${missing ? '<span class="cost">1 pod</span>' : ''}`, odst && missing ? '' : 'dis')}
    ${ib('drop', 'pod', 'Drop', 'Q')}
    ${ib('bunker', 'bunker', 'Bunker', 'B', `<span class="cost">${BUNKER.cost}</span>`, G.research.bunkers ? '' : 'dis')}
  </div>`;
}
function bunkerPanel(b) {
  const cards = b.occ.map(s => unitCard(s, false)).join('');
  const status = b.dropping ? 'inbound' : b.unfolding ? 'deploying' : `${b.occ.length}/${bunkerCap()} garrisoned`;
  return `<div class="col" style="flex:1"><div class="ptitle">Bunker · ${status}</div><div class="cards">${cards || '<div class="small" style="max-width:520px;line-height:1.6">Empty. Select fireteams, then right-click, tap or drag them onto the bunker. Garrisoned squads get +' + BUNKER.rangeBonus + ' range and +' + Math.round((BUNKER.dmgBonus - 1) * 100) + '% damage, keep healing, and can\'t be hit until the bunker falls.</div>'}</div></div>
  <div class="abil" style="grid-template-columns:repeat(2,70px)">${ib('unload', 'unload', 'Unload', 'U', '', b.occ.length ? '' : 'dis')}${ib('bunkerfocus', 'focus', 'Focus', '')}</div>`;
}
// the base whose panel is open (the firebase, or an outpost)
function selBase() { const b = SEL_BASE && SEL_BASE.base; return b && b.alive ? b : BASE; }
function sitePanel(site) {
  const can = G.supply >= OUTPOST.cost;
  return `<div class="col" style="flex:1"><div class="ptitle">Expansion site</div><div class="small" style="max-width:420px;line-height:1.6">Neutral ground. Drop an outpost here by HALO: ${OUTPOST.slots} module slots, ${OUTPOST.sockets} turret sockets, +${OUTPOST.income} supply/s and wide vision. If it's destroyed the site opens up again.</div></div>
    <div class="opts"><button class="btn ${can ? '' : 'dis'}" data-act="outpost" style="width:240px"><b>${ic('hq')}Drop outpost<span class="cost">${OUTPOST.cost}</span></b><span class="d">${can ? 'Lands in a few seconds.' : 'Not enough supply.'}</span></button></div>`;
}
function basePanel() {
  const B = selBase(), main = B === BASE;
  const tier = TIERS[BASE.tier], next = TIERS[BASE.tier + 1];
  const nSlots = slotCount(B), tl = techLevel();
  let slots = '';
  B.slots.forEach((s, i) => {
    const locked = i >= nSlots;
    const sel = SEL_BASE.kind === 'slot' && SEL_BASE.i === i;
    const label = locked ? `${ic('lock')}${!main ? 'Deploying' : i < 5 ? 'Station' : 'Citadel'}` : s.type ? `${ic(MOD_ICON[s.type])}${MODULES[s.type].name.replace(' ', '<br>')}` : `${ic('plus')}Module`;
    slots += `<div class="slot ${s.type ? 'built' : ''} ${locked ? 'locked' : ''} ${sel ? 'sel' : ''}" data-slot="${i}">${label}<i class="prog" data-prog="slot:${i}"></i></div>`;
  });
  B.sockets.forEach((s, i) => {
    const sel = SEL_BASE.kind === 'socket' && SEL_BASE.i === i;
    const label = s.type ? `${ic(s.type)}${TURRETS[s.type].name.split(' ')[0]}` : `${ic('plus')}Turret`;
    slots += `<div class="slot ${s.type ? 'built' : ''} ${sel ? 'sel' : ''}" data-sock="${i}">${label}<i class="prog" data-prog="sock:${i}"></i></div>`;
  });
  const can = (c) => G.supply >= c ? '' : 'dis';
  const opt = (cls, data, icon, name, cost, desc) => `<button class="btn ${cls}" ${data}><b>${ic(icon)}${name}${cost !== '' ? `<span class="cost">${cost}</span>` : ''}</b><span class="d">${desc}</span></button>`;
  // tear-down / cancel buttons (a finished building needs a second tap to confirm)
  const wreck = (kind, i, name, cost, building) => {
    const key = `${B.id}:${kind}:${i}`, armed = UI.confirm === key;
    return building ? opt('warn', `data-act="demolish" data-kind="${kind}" data-i="${i}"`, 'clear', 'Cancel build', `+${cost}`, 'Full refund.')
      : opt(armed ? 'warn armed' : 'warn', `data-act="demolish" data-kind="${kind}" data-i="${i}"`, 'clear', armed ? 'Tap again to demolish' : 'Demolish', `+${Math.round(cost * DEMOLISH_REFUND)}`, armed ? 'The building is torn down.' : `Frees the ${kind === 'slot' ? 'slot' : 'socket'}; returns half the cost.`);
  };
  let opts = '';
  if (SEL_BASE.kind === 'hq') {
    if (!main) {
      opts += `<div class="ptitle">Outpost${B.ready ? '' : ' · deploying'}</div><div class="small" style="width:100%;line-height:1.6">${B.ready ? `+${OUTPOST.income} supply/s. Pick a module slot or turret socket on the left (or tap it on the outpost).` : 'Landing…'}</div>`;
    } else {
      opts += `<div class="ptitle">${tier.name} · tech level ${tl}</div>`;
      if (next) {
        const ok = tl >= next.tech;
        opts += BASE.tierBuild
          ? `<button class="btn dis" style="width:260px"><b>${ic('hq')}Upgrading to ${next.name}…</b><span class="d">&nbsp;</span><i class="prog" data-prog="tier:0" style="position:absolute;left:0;bottom:0;height:3px;background:var(--accent2)"></i></button>` + opt('warn', 'data-act="canceltier"', 'clear', 'Cancel upgrade', `+${next.cost}`, 'Full refund.')
          : opt(ok ? can(next.cost) : 'dis', 'data-tier="1" style="width:260px"', 'hq', `Upgrade to ${next.name}`, next.cost, `${next.slots} module slots, more armor. ${ok ? '' : `Needs tech ${next.tech} (build uplink arrays).`}`);
      } else opts += '<div class="small">Command post at maximum tier.</div>';
      opts += `<div class="small" style="width:100%;line-height:1.6">Pick a module slot or turret socket on the left (or tap it on the command post).</div>`;
    }
  } else if (SEL_BASE.kind === 'slot') {
    const s = B.slots[SEL_BASE.i];
    if (SEL_BASE.i >= nSlots) opts = `<div class="small">${main ? 'Upgrade the command post to unlock this slot.' : 'The outpost is still deploying.'}</div>`;
    else if (!s.type) {
      opts += `<div class="ptitle">Build module</div>`;
      for (const k in MODULES) {
        const d = MODULES[k];
        const atMax = d.max && countModules(k, true) >= d.max;
        opts += opt(d.locked || atMax ? 'dis' : can(d.cost), `data-mod="${k}"`, MOD_ICON[k], d.name, d.locked ? '' : d.cost, atMax ? 'Maximum built.' : d.desc);
      }
    } else if (s.build >= 0) opts = `<div class="ptitle">${MODULES[s.type].name} · under construction</div>` + wreck('slot', SEL_BASE.i, MODULES[s.type].name, MODULES[s.type].cost, true);
    else {
      opts += `<div class="ptitle">${MODULES[s.type].name} · research</div>`;
      const list = Object.entries(RESEARCH).filter(([k, r]) => r.at === s.type);
      if (!list.length) opts += `<div class="small">${MODULES[s.type].desc}</div>`;
      for (const [k, r] of list) {
        const done = G.research[k], busy = s.research && s.research.key === k, elsewhere = !busy && allSlots().some(o => o.research && o.research.key === k);
        const reqOk = (!r.req || G.research[r.req]) && tl >= r.tech;
        const cls = done ? 'done dis' : busy || elsewhere ? 'dis' : (!reqOk || s.research ? 'dis' : can(r.cost));
        const note = done ? 'Complete.' : busy ? 'Researching…' : elsewhere ? 'In progress at another module.' : !reqOk ? (tl < r.tech ? `Needs tech ${r.tech}.` : `Needs ${RESEARCH[r.req].name}.`) : r.desc;
        opts += opt(cls, `data-res="${k}"`, 'research', r.name, done ? '✓' : r.cost, note);
      }
      if (s.research) opts += opt('warn', `data-act="cancelres" data-i="${SEL_BASE.i}"`, 'clear', 'Cancel research', `+${RESEARCH[s.research.key].cost}`, 'Full refund.');
      opts += wreck('slot', SEL_BASE.i, MODULES[s.type].name, MODULES[s.type].cost, false);
    }
  } else if (SEL_BASE.kind === 'socket') {
    const s = B.sockets[SEL_BASE.i];
    if (!s.type) { opts += `<div class="ptitle">Build turret</div>`; for (const k in TURRETS) { const d = TURRETS[k]; opts += opt(can(d.cost), `data-tur="${k}"`, k, d.name, d.cost, d.desc); } }
    else if (s.build >= 0) opts = `<div class="ptitle">${TURRETS[s.type].name} · under construction</div>` + wreck('socket', SEL_BASE.i, TURRETS[s.type].name, TURRETS[s.type].cost, true);
    else opts = `<div class="ptitle">${TURRETS[s.type].name}</div><div class="small" style="width:100%">${TURRETS[s.type].desc} Repair drones patch it up out of combat.</div>` + wreck('socket', SEL_BASE.i, TURRETS[s.type].name, TURRETS[s.type].cost, false);
  }
  return `<div class="col"><div class="ptitle">${main ? 'Command Post' : 'Outpost'}</div><div class="slots">${slots}</div></div><div class="opts">${opts}</div>`;
}
function bindPanel(el) {
  el.onclick = (e) => {
    const b = e.target.closest('[data-act],[data-slot],[data-sock],[data-mod],[data-tur],[data-res],[data-tier],[data-focus]');
    if (!b) return;
    initAudio();
    if (b.classList.contains('dis') && !b.dataset.slot && !b.dataset.sock) { if (b.dataset.mod || b.dataset.res || b.dataset.tur || b.dataset.tier) say('Unavailable: check supply, tech level or requirements.', true); return; }
    const d = b.dataset;
    if (d.act === 'amove') setMode('amove');
    else if (d.act === 'stop') stopSelection();
    else if (d.act === 'center') centerOn(SELECTION);
    else if (d.act === 'frag') beginFrag();
    else if (d.act === 'rein') doReinforce();
    else if (d.act === 'drop') beginDrop();
    else if (d.act === 'unload') { if (SEL_BASE && SEL_BASE.b) act('unload', { b: SEL_BASE.b.id }); }
    else if (d.act === 'bunkerfocus') { if (SEL_BASE && SEL_BASE.b) { CAM.x = SEL_BASE.b.x; CAM.z = SEL_BASE.b.z; } }
    else if (d.act === 'bunker') beginBunker();
    else if (d.act === 'clear') { setSelection([]); SEL_BASE = null; }
    else if (d.focus) { const s = SQUADS.find(o => o.id == d.focus); if (s) { setSelection([s]); centerOn([s]); } }
    else if (d.act === 'outpost') { if (SEL_BASE && SEL_BASE.site) { act('outpost', { i: SEL_BASE.site.i }); SEL_BASE = null; } }
    else if (d.act === 'demolish') {
      const B = selBase(), key = `${B.id}:${d.kind}:${d.i}`, slot = d.kind === 'slot' ? B.slots[+d.i] : B.sockets[+d.i];
      if (slot.build >= 0 || UI.confirm === key) { act('demolish', { b: B.id, kind: d.kind, i: +d.i }); UI.confirm = null; }
      else { UI.confirm = key; setTimeout(() => { if (UI.confirm === key) { UI.confirm = null; UI.dirty = true; } }, 3000); }
    }
    else if (d.act === 'cancelres') act('cancelres', { b: selBase().id, i: +d.i });
    else if (d.act === 'canceltier') act('canceltier', {});
    else if (d.slot !== undefined) { if (+d.slot < slotCount(selBase())) selectBase({ kind: 'slot', i: +d.slot, base: selBase() }); }
    else if (d.sock !== undefined) selectBase({ kind: 'socket', i: +d.sock, base: selBase() });
    else if (d.mod) act('module', { b: selBase().id, i: SEL_BASE.i, type: d.mod });
    else if (d.tur) act('turret', { b: selBase().id, i: SEL_BASE.i, type: d.tur });
    else if (d.res) act('research', { b: selBase().id, i: SEL_BASE.i, key: d.res });
    else if (d.tier) act('tier', {});
    UI.dirty = true; UI.sig = '';
  };
}

// ---------- overlay: health pips, selection, reticles ----------
function drawOverlay(dt) {
  const c = octx;
  c.clearRect(0, 0, VW, VH);
  const zoomK = clamp(150 / CAM.dist, 0.65, 1.5);
  // squads
  for (const s of SQUADS) {
    if (!s.alive) continue;
    const vis = s.members.filter(m => m.alive && !m.hidden && (s.team === TEAM_P || fowVisible(m.x, m.z)));
    if (!vis.length) continue;
    let cx = 0, cz = 0, cy = 0;
    for (const m of vis) { cx += m.x; cz += m.z; cy = Math.max(cy, m.y); }
    cx /= vis.length; cz /= vis.length;
    const hTop = s.air ? 2 : (s.def.rig === 'warden' ? 3.1 : s.def.rig === 'beast' ? 3.3 : 2.5) * (s.def.scale || 1) * visK();
    const p = toScreen(cx, cy + hTop, cz);
    if (!p.vis || !inView(p)) continue;
    const damaged = s.hp < s.count * s.hpPer - 0.5;
    const hovered = MS.hoverSquad === s;
    if (s.team === TEAM_E && !damaged && !hovered) continue;
    if (s.team === TEAM_P && !s.selected && !damaged && CAM.dist > 200) continue;
    const pw = Math.round((s.count > 6 ? 4 : 6) * zoomK), w = pw * s.count + (s.count - 1);
    const x0 = Math.round(p.x - w / 2), y0 = Math.round(p.y - 8);
    c.fillStyle = 'rgba(0,0,0,.55)'; c.fillRect(x0 - 1, y0 - 1, w + 2, 6);
    for (let i = 0; i < s.count; i++) {
      const f = clamp((s.hp - i * s.hpPer) / s.hpPer, 0, 1);
      const alive = i < aliveMembers(s);
      c.fillStyle = alive ? '#3a2a2a' : '#1a1414';
      c.fillRect(x0 + i * (pw + 1), y0, pw, 4);
      if (f > 0) { c.fillStyle = s.team === TEAM_P ? ((s.owner || 0) !== G.me ? '#5ab4ff' : s.selected ? '#8cf08c' : '#6cc46c') : '#e65b8a'; c.fillRect(x0 + i * (pw + 1), y0, Math.max(1, pw * f), 4); }
    }
    if (s.rank) { c.fillStyle = '#f2a33a'; c.font = '600 10px JetBrains Mono, monospace'; c.fillText('▲'.repeat(s.rank), x0 + w + 4, y0 + 5); }
    if (s.panic > 0) { c.fillStyle = '#ffd24a'; c.font = '600 10px JetBrains Mono, monospace'; c.fillText('!', x0 - 8, y0 + 5); }
  }
  // structures health
  for (const t of STRUCTS) {
    if (!t.alive) continue;
    const sel = t === BASE && SEL_BASE, foe = t.team === TEAM_E;
    if (t.hp >= t.hpMax - 1 && !sel && !(foe && t.kind === 'hive')) continue;
    if (foe && !fowVisible(t.x, t.z)) continue;
    const big = t === BASE || t.kind === 'hive';
    const p = toScreen(t.x, heightAt(t.x, t.z) + (big ? 26 : t.kind === 'amod' ? 12 : 8), t.z);
    if (!p.vis) continue;
    const w = big ? 120 : 40;
    c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(p.x - w / 2 - 1, p.y - 1, w + 2, 6);
    c.fillStyle = foe ? '#e65b8a' : t.hp / t.hpMax < 0.35 ? '#ff5a4a' : '#6cc46c'; c.fillRect(p.x - w / 2, p.y, w * t.hp / t.hpMax, 4);
  }
  // build progress over slots
  for (const s of BASES.flatMap(b => b.alive ? [...b.slots, ...b.sockets] : [])) {
    let f = -1;
    if (s.type && s.build >= 0) f = s.build / s.buildTime; else if (s.research) f = s.research.t / s.research.time;
    if (f < 0) continue;
    const p = toScreen(s.x, heightAt(s.x, s.z) + 10, s.z); if (!p.vis) continue;
    c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(p.x - 21, p.y - 1, 42, 5); c.fillStyle = '#46d3ff'; c.fillRect(p.x - 20, p.y, 40 * f, 3);
  }
  // drag-and-drop move preview
  if (ACT && ACT.type === 'dragmove') {
    const enemy = pickSquad(MS.x, MS.y, s => s.team === TEAM_E && targetable(s));
    const bk = !enemy && pickBunker(MS.x, MS.y);
    const col = enemy ? '255,90,74' : bk ? '70,211,255' : '123,227,123';
    c.setLineDash([6, 6]); c.lineWidth = 2; c.strokeStyle = `rgba(${col},.85)`;
    for (const s of ACT.squads) {
      if (!s.alive) continue;
      const sc = squadCenter(s), p = toScreen(sc.x, heightAt(sc.x, sc.z) + 0.3, sc.z);
      c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(MS.x, MS.y); c.stroke();
    }
    c.setLineDash([]);
    const g = groundPick(MS.x, MS.y);
    if (g) ellipse(c, g.x, heightAt(g.x, g.z) + 0.2, g.z, 3, `rgba(${col},.95)`, 1, 2);
    c.fillStyle = `rgba(${col},1)`; c.font = '600 12px JetBrains Mono, monospace';
    c.fillText(enemy ? 'ATTACK' : bk ? 'GARRISON' : 'MOVE', MS.x + 16, MS.y - 14);
  }
  // bunker occupancy pips
  for (const b of BUNKERS) {
    if (!b.alive || b.dropping) continue;
    const p = toScreen(b.x, b.gy + 5, b.z); if (!p.vis || !inView(p)) continue;
    const cap = bunkerCap();
    for (let i = 0; i < cap; i++) { c.fillStyle = i < b.occ.length ? '#f2a33a' : 'rgba(0,0,0,.55)'; c.fillRect(p.x - cap * 6 + i * 12, p.y + 8, 10, 6); }
  }
  // move markers
  for (let i = MARKS.length - 1; i >= 0; i--) {
    const m = MARKS[i]; m.t += dt;
    if (m.t > 0.7) { MARKS.splice(i, 1); continue; }
    ellipse(c, m.x, heightAt(m.x, m.z) + 0.2, m.z, 1 + m.t * 4, m.c, 1 - m.t / 0.7, 2);
  }
  // map objectives: capture ring + label
  for (const o of OBJ.list) {
    const T = OBJ_TYPES[o.type], y = heightAt(o.x, o.z) + 0.4;
    if (o.hold > 0) ellipse(c, o.x, y, o.z, 10 * (o.hold / OBJ.hold), T.css, 0.9, 3);
    const p = toScreen(o.x, y + 7, o.z);
    if (p.vis && inView(p)) { c.fillStyle = T.css; c.font = '700 12px JetBrains Mono, monospace'; c.textAlign = 'center'; c.fillText(T.name.toUpperCase(), p.x, p.y); c.font = '600 10px JetBrains Mono, monospace'; c.fillText(o.hold > 0 ? `securing… ${Math.round(o.hold / OBJ.hold * 100)}%` : `${T.desc} · hold a squad here`, p.x, p.y + 13); c.textAlign = 'start'; }
    else edgeArrow(c, toScreen(o.x, y, o.z), T.css);
  }
  // open expansion sites
  if (G.gameMode === 'skirmish' && CAM.dist < 230) for (const e of EXPANSIONS) {
    if (e.base) continue;
    const p = toScreen(e.x, heightAt(e.x, e.z) + 8, e.z);
    if (p.vis && inView(p)) { c.fillStyle = 'rgba(70,211,255,.9)'; c.font = '700 12px JetBrains Mono, monospace'; c.textAlign = 'center'; c.fillText('EXPANSION SITE', p.x, p.y); c.font = '600 10px JetBrains Mono, monospace'; c.fillText(`tap to drop an outpost · ${OUTPOST.cost}`, p.x, p.y + 13); c.textAlign = 'start'; }
  }
  // possible hive sites: red rings on the ground until scouted
  if (HIVEST.on) for (const s of SITES.list) {
    if (s.state !== 'unknown') continue;
    const y = heightAt(s.x, s.z) + 0.4, k = (G.time * 0.6) % 1;
    ellipse(c, s.x, y, s.z, 44, 'rgba(255,70,60,.8)', 1, 2.5);
    ellipse(c, s.x, y, s.z, 44 * (0.3 + k * 0.7), `rgba(255,70,60,${(1 - k) * 0.6})`, 1, 1.5);
    const p = toScreen(s.x, y + 6, s.z);
    if (inView(p) && p.vis) { c.fillStyle = 'rgba(255,90,74,.95)'; c.font = '700 13px JetBrains Mono, monospace'; c.textAlign = 'center'; c.fillText(`POSSIBLE ${FAC_KEY === 'ascendancy' ? 'AUGMENT CORE' : 'SENTINEL CORE'} · ${s.name}`, p.x, p.y); c.textAlign = 'start'; }
    else edgeArrow(c, toScreen(s.x, y, s.z), '#ff5a4a');
  }
  // incoming warnings
  for (const w of WARN) {
    const k = (G.time * 2) % 1;
    const col = w.kind === 'warp' ? 'rgba(99,255,216,' : w.kind === 'burrow' ? 'rgba(212,107,255,' : 'rgba(255,90,74,';
    ellipse(c, w.x, heightAt(w.x, w.z) + 0.3, w.z, (w.kind === 'lane' ? 30 : 8) * (0.4 + k * 0.6), col + (1 - k) + ')', 1, 2);
    if (w.kind === 'lane') {
      const p = toScreen(w.x, heightAt(w.x, w.z), w.z);
      if (!inView(p)) edgeArrow(c, p, '#ff5a4a');
    } else {
      const p = toScreen(w.x, heightAt(w.x, w.z), w.z);
      if (!inView(p)) edgeArrow(c, p, w.kind === 'warp' ? '#63ffd8' : '#d46bff');
    }
  }
  // drop / lance / frag reticles
  if (G.mode && MS.inside) {
    const g = groundPick(MS.x, MS.y);
    if (g) {
      const y = heightAt(g.x, g.z) + 0.2;
      if (G.mode === 'drop') {
        const ok = G.charges > 0 && G.supply >= UNITS.odst.cost && popUsed() < popCap();
        const col = ok ? 'rgba(242,163,58,.95)' : 'rgba(255,90,74,.9)';
        ellipse(c, g.x, y, g.z, 4.5, col, 1, 2);
        ellipse(c, g.x, y, g.z, 2.2, col, 0.6, 1);
        const p = toScreen(g.x, y, g.z);
        c.strokeStyle = col; c.beginPath(); c.moveTo(p.x - 14, p.y); c.lineTo(p.x - 5, p.y); c.moveTo(p.x + 5, p.y); c.lineTo(p.x + 14, p.y); c.moveTo(p.x, p.y - 10); c.lineTo(p.x, p.y - 4); c.moveTo(p.x, p.y + 4); c.lineTo(p.x, p.y + 10); c.stroke();
        c.fillStyle = col; c.font = '600 12px JetBrains Mono, monospace'; c.fillText(ok ? `DROP POD ×6  ·  ${G.charges} charge${G.charges === 1 ? '' : 's'}` : (G.charges < 1 ? 'RACKS RELOADING' : G.supply < UNITS.odst.cost ? 'NEED SUPPLY' : 'POP CAP'), p.x + 18, p.y - 8);
      } else if (G.mode === 'drone' || G.mode === 'tank') {
        const d = G.mode === 'tank' ? UNITS.hovertank : UNITS.drone, ok = G.supply >= d.cost && popUsed() + d.pop <= popCap();
        const col = ok ? 'rgba(70,211,255,.95)' : 'rgba(255,90,74,.9)';
        ellipse(c, g.x, y, g.z, G.mode === 'tank' ? 7 : 5, col, 1, 2);
        const p = toScreen(g.x, y, g.z); c.fillStyle = col; c.font = '600 12px JetBrains Mono, monospace';
        c.fillText(ok ? (G.mode === 'tank' ? `HOVER TANKS ×2 · ${d.cost}` : `DRONE HIVE ×6 · ${d.cost}`) : (G.supply < d.cost ? 'NEED SUPPLY' : 'POP CAP'), p.x + 18, p.y - 8);
      } else if (G.mode === 'bunker') {
        const ok = canDeployBunker(g.x, g.z, true);
        ellipse(c, g.x, y, g.z, BUNKER.radius + 0.5, ok ? 'rgba(70,211,255,.95)' : 'rgba(255,90,74,.9)', 1, 2);
        const p = toScreen(g.x, y, g.z); c.fillStyle = ok ? '#46d3ff' : '#ff5a4a'; c.font = '600 12px JetBrains Mono, monospace';
        c.fillText(ok ? `BUNKER DROP · ${BUNKER.cost}` : 'INVALID SITE', p.x + 18, p.y - 8);
      } else if (G.mode === 'lance') {
        ellipse(c, g.x, y, g.z, 13, 'rgba(255,90,74,.9)', 1, 2); ellipse(c, g.x, y, g.z, 4, 'rgba(255,90,74,.6)', 1, 1);
      } else if (G.mode === 'frag') {
        ellipse(c, g.x, y, g.z, 4.5, 'rgba(255,200,90,.9)', 1, 2);
      } else if (G.mode === 'opdrop' || G.mode === 'supply') {
        const ok = !inShip(g.x, g.z, 2), col = ok ? 'rgba(242,163,58,.95)' : 'rgba(255,90,74,.9)';
        ellipse(c, g.x, y, g.z, 2.5, col, 1, 2);
        const p = toScreen(g.x, y, g.z); c.fillStyle = col; c.font = '600 12px JetBrains Mono, monospace';
        c.fillText(!ok ? 'NO LANDING ON THE HULL' : G.mode === 'supply' ? 'SUPPLY POD' : `HELLPOD · ${SO.ops[SO.dropIdx] ? SO.ops[SO.dropIdx].name.toUpperCase() : ''}`, p.x + 16, p.y - 8);
      } else if (G.mode === 'amove') {
        ellipse(c, g.x, y, g.z, 2.5, 'rgba(255,122,90,.9)', 1, 2);
      }
    }
  }
  if (G.gameMode === 'specops') soOverlay(c);
  // box select
  if (MS.down && MS.drag) {
    const x0 = Math.min(MS.sx, MS.x), y0 = Math.min(MS.sy, MS.y), w = Math.abs(MS.x - MS.sx), h = Math.abs(MS.y - MS.sy);
    c.fillStyle = 'rgba(123,227,123,.08)'; c.fillRect(x0, y0, w, h);
    c.strokeStyle = 'rgba(123,227,123,.8)'; c.lineWidth = 1; c.strokeRect(x0 + 0.5, y0 + 0.5, w, h);
  }
  if (C2.on) c2Overlay(octx);
}

function ellipse(c, x, y, z, r, col, alpha = 1, lw = 1.5) {
  c.globalAlpha = alpha; c.strokeStyle = col; c.lineWidth = lw; c.beginPath();
  const n = r > 6 ? 40 : 18;
  for (let i = 0; i <= n; i++) {
    const a = i / n * Math.PI * 2;
    const p = toScreen(x + Math.cos(a) * r, y, z + Math.sin(a) * r);
    if (i === 0) c.moveTo(p.x, p.y); else c.lineTo(p.x, p.y);
  }
  c.stroke(); c.globalAlpha = 1;
}
function edgeArrow(c, p, col) {
  const cx = VW / 2, cy = VH / 2;
  let dx = p.x - cx, dy = p.y - cy;
  if (!p.vis) { dx = -dx; dy = -dy; }
  const a = Math.atan2(dy, dx);
  const m = 40, rx = VW / 2 - m, ry = VH / 2 - m - 80;
  const k = Math.min(rx / Math.abs(Math.cos(a) || 1e-6), ry / Math.abs(Math.sin(a) || 1e-6));
  const x = cx + Math.cos(a) * k, y = cy + Math.sin(a) * k;
  c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = col; c.globalAlpha = 0.6 + Math.sin(G.time * 8) * 0.3;
  c.beginPath(); c.moveTo(14, 0); c.lineTo(-8, -9); c.lineTo(-3, 0); c.lineTo(-8, 9); c.closePath(); c.fill(); c.restore();
}

// ---------- minimap ----------
let mm = $('minimap'), mctx = mm.getContext('2d');
const MMS = [mm], MCTX = [mctx];
let mmBg;
let MM_EXT = MAP_HALF + 20;
const toMM = (x, z) => ({ x: (x + MM_EXT) / (MM_EXT * 2) * mm.width, y: (z + MM_EXT) / (MM_EXT * 2) * mm.height });
const fromMM = (px, py) => ({ x: px / mm.width * MM_EXT * 2 - MM_EXT, z: py / mm.height * MM_EXT * 2 - MM_EXT });
function buildMinimapBg() {
  mmBg = document.createElement('canvas'); mmBg.width = mm.width; mmBg.height = mm.height;
  const c = mmBg.getContext('2d'), img = c.createImageData(mm.width, mm.height);
  const col = terrainMesh.geometry.attributes.color, pos = terrainMesh.geometry.attributes.position;
  const seg = Math.round(Math.sqrt(pos.count)) - 1, size = MAP_HALF * 2 + 160;
  for (let py = 0; py < mm.height; py++) for (let px = 0; px < mm.width; px++) {
    const w = fromMM(px, py);
    const gx = Math.round((w.x + size / 2) / size * seg), gz = Math.round((w.z + size / 2) / size * seg);
    const i = clamp(gz, 0, seg) * (seg + 1) + clamp(gx, 0, seg);
    const h = heightAt(w.x, w.z), sh = clamp(0.75 + (heightAt(w.x + 4, w.z - 4) - h) * -0.06, 0.5, 1.2);
    const o = (py * mm.width + px) * 4;
    img.data[o] = Math.pow(col.getX(i), 1 / 2.2) * 255 * sh; img.data[o + 1] = Math.pow(col.getY(i), 1 / 2.2) * 255 * sh; img.data[o + 2] = Math.pow(col.getZ(i), 1 / 2.2) * 255 * sh; img.data[o + 3] = 255;
  }
  c.putImageData(img, 0, 0);
  const b = toMM(HQ_POS.x, HQ_POS.z);
  c.fillStyle = 'rgba(150,150,140,.8)'; c.beginPath(); c.arc(b.x, b.y, 32 / (MM_EXT * 2) * mm.width, 0, 7); c.fill();
}
let mmT = 0;
function drawMinimap(dt) {
  mmT -= dt; if (mmT > 0) return; mmT = 0.1;
  const c = mctx, W = mm.width;
  c.drawImage(mmBg, 0, 0);
  { const f = fowMinimapLayer(), N = FOW.N, o = (FOW_EXTENT - MM_EXT) / (FOW_EXTENT * 2) * N, w = MM_EXT * 2 / (FOW_EXTENT * 2) * N; c.imageSmoothingEnabled = true; c.drawImage(f, o, o, w, w, 0, 0, W, W); }
  const k = W / (MM_EXT * 2);
  // base & turrets
  const b = toMM(BASE.x, BASE.z);
  c.fillStyle = '#46d3ff'; if (BASE.alive) c.fillRect(b.x - 7, b.y - 7, 14, 14);
  for (const o of OBJ.list) { const p = toMM(o.x, o.z), r = 6 + Math.sin(G.time * 5) * 1.5; c.fillStyle = OBJ_TYPES[o.type].css; c.beginPath(); c.moveTo(p.x, p.y - r); c.lineTo(p.x + r, p.y); c.lineTo(p.x, p.y + r); c.lineTo(p.x - r, p.y); c.closePath(); c.fill(); }
  for (const e of EXPANSIONS) if (!e.base) { const p = toMM(e.x, e.z); c.strokeStyle = '#46d3ff'; c.lineWidth = 2; c.beginPath(); for (let k = 0; k <= 6; k++) { const a = k / 6 * Math.PI * 2; c.lineTo(p.x + Math.cos(a) * 7, p.y + Math.sin(a) * 7); } c.stroke(); }
  for (const b of BASES) if (b !== BASE && b.alive) { const p = toMM(b.x, b.z); c.fillRect(p.x - 5.5, p.y - 5.5, 11, 11); }
  for (const t of STRUCTS) if ((t.kind === 'turret' || t.kind === 'bunker') && t.alive) { const p = toMM(t.x, t.z); c.fillRect(p.x - 3.5, p.y - 3.5, 7, 7); }
  c.fillStyle = '#e65b8a';
  if (HIVEST.on) for (const s of SITES.list) {
    if (s.state === 'found') continue;
    const p = toMM(s.x, s.z), r = 46 / (MM_EXT * 2) * W;
    c.lineWidth = 2; c.setLineDash(s.state === 'clear' ? [] : [4, 3]);
    c.strokeStyle = s.state === 'clear' ? 'rgba(150,150,150,.6)' : `rgba(255,70,60,${0.65 + Math.sin(G.time * 4) * 0.3})`;
    c.beginPath(); c.arc(p.x, p.y, r, 0, 7); c.stroke(); c.setLineDash([]);
    c.fillStyle = c.strokeStyle; c.font = '700 22px JetBrains Mono, monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(s.state === 'clear' ? '✕' : s.name, p.x, p.y); c.textAlign = 'start'; c.textBaseline = 'alphabetic';
  }
  for (const t of STRUCTS) if (t.alive && t.team === TEAM_E && t.seen) { const p = toMM(t.x, t.z), r = t.kind === 'hive' ? 8 : t.kind === 'amod' ? 4.5 : 3.5; c.fillRect(p.x - r, p.y - r, r * 2, r * 2); }
  for (const s of SQUADS) {
    if (!s.alive || !s.members.some(m => m.alive && !m.hidden)) continue;
    if (s.team === TEAM_E && !squadVisible(s)) continue;
    const p = toMM(s.x, s.z);
    c.fillStyle = s.team === TEAM_P ? ((s.owner || 0) !== G.me ? '#5ab4ff' : s.selected ? '#c8ffc8' : '#7be37b') : (s.air ? '#e58bff' : '#ff5a4a');
    const r = s.team === TEAM_P ? 3.5 : 3;
    if (s.air) { c.beginPath(); c.moveTo(p.x, p.y - r - 1); c.lineTo(p.x + r, p.y + r); c.lineTo(p.x - r, p.y + r); c.fill(); }
    else { c.beginPath(); c.arc(p.x, p.y, r, 0, 7); c.fill(); }
  }
  for (const p of PODS) if (!p.landed) { const q = toMM(p.tx, p.tz); c.fillStyle = '#f2a33a'; c.fillRect(q.x - 1.5, q.y - 1.5, 3, 3); }
  for (const w of WARN) {
    const p = toMM(w.x, w.z), ph = (G.time * 1.5) % 1;
    c.strokeStyle = w.kind === 'lane' ? `rgba(255,90,74,${1 - ph})` : w.kind === 'warp' ? `rgba(99,255,216,${1 - ph})` : `rgba(212,107,255,${1 - ph})`;
    c.lineWidth = 2; c.beginPath(); c.arc(p.x, p.y, (w.kind === 'lane' ? 18 : 8) * (0.4 + ph), 0, 7); c.stroke();
  }
  if (G.gameMode === 'specops') soMinimap(c);
  if (C2.on) c2Minimap(c);
  // camera footprint
  const corners = [[0, 0], [VW, 0], [VW, VH], [0, VH]].map(([x, y]) => groundPick(x, y) || groundPick(x, VH * 0.35) || { x: CAM.x, z: CAM.z - CAM.dist * 2 });
  c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 1.5; c.beginPath();
  corners.forEach((g, i) => { const p = toMM(g.x, g.z); if (i === 0) c.moveTo(p.x, p.y); else c.lineTo(p.x, p.y); });
  c.closePath(); c.stroke();
}
function mmEvent(e) {
  const r = mm.getBoundingClientRect();
  if (!SPLIT.on) return fromMM((e.clientX - r.left) / r.width * mm.width, (e.clientY - r.top) / r.height * mm.height);
  // a turned half: work in the player's own coordinates
  const v = viewRect(SPLIT.cur), L = (x, y) => scrToView(SPLIT.cur, x - v.x, y - v.y);
  const a = L(r.left, r.top), b = L(r.right, r.bottom), p = L(e.clientX, e.clientY);
  const x0 = Math.min(a.x, b.x), y0 = Math.min(a.y, b.y), w = Math.abs(a.x - b.x), h = Math.abs(a.y - b.y);
  return fromMM((p.x - x0) / w * mm.width, (p.y - y0) / h * mm.height);
}
function bindMinimap(el, vi) {
  const on = (t, fn) => el.addEventListener(t, (e) => withView(vi, () => fn(e), true));
el.addEventListener('contextmenu', e => e.preventDefault());
el.style.touchAction = 'none';
on('pointerdown', e => {
  if (!G.running) return;
  const w = mmEvent(e);
  if (e.button === 2) { if (SELECTION.length) issueMove(w.x, w.z, false); return; }
  if (G.mode === 'drop') { act('drop', { x: w.x, z: w.z }); if (!e.shiftKey) setMode(null); return; }
  CAM.x = w.x; CAM.z = w.z + CAM.dist * 0.15; MS.mmDrag = true;
  try { el.setPointerCapture(e.pointerId); } catch (_) {}
});
on('pointermove', e => { if (MS.mmDrag) { const w = mmEvent(e); CAM.x = w.x; CAM.z = w.z + CAM.dist * 0.15; } });
on('pointerup', () => { MS.mmDrag = false; });
on('pointercancel', () => { MS.mmDrag = false; });
}
bindMinimap(mm, 0);

// ---------- end screen ----------
function endGame(win) {
  if (G.over) return;
  netEv(['end', win]); if (NET.role === 'host') hostTick(0);
  G.over = true; setMode(null);
  nwVoice(win ? 'win' : 'lose');
  setTimeout(() => {
    $('menu').style.display = 'flex'; $('menuMain').style.display = 'none'; $('end').style.display = 'block'; document.body.classList.add('menu');
    const time = `${Math.floor(G.time / 60)}:${String(Math.floor(G.time % 60)).padStart(2, '0')}`;
    if (G.gameMode === 'skirmish' || G.gameMode === 'c2') {
      $('endTitle').textContent = win ? `${FAC.core.name.toUpperCase()} DESTROYED` : C2.on ? 'BASE LOST' : 'COMMAND POST LOST';
      $('endTag').textContent = `AFTER ACTION REPORT · ${FAC.name.toUpperCase()} · ${AI.diff.name.toUpperCase()} · ${win ? 'VICTORY' : 'DEFEAT'}`;
      $('endTitle').style.color = win ? '#f3ede2' : '#ff8a7a';
      $('endSub').innerHTML = [[HIVEST.destroyed, 'Structures razed'], [G.kills, 'Kills'], [G.dropped, 'Squads dropped'], [time, 'Time']].map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join('');
      return;
    }
    const reached = Math.max(0, G.wave - 1), best = loadBest(); saveBest(reached);
    $('endTitle').textContent = 'FIREBASE OVERRUN';
    $('endTag').textContent = reached > best ? `NEW BEST · ${reached} WAVES HELD` : `AFTER ACTION REPORT · BEST ${Math.max(best, reached)} WAVES`;
    $('endTitle').style.color = win ? '#f3ede2' : '#ff8a7a';
    $('endSub').innerHTML = [[Math.max(0, G.wave - 1), 'Waves held'], [G.kills, 'Kills'], [G.dropped, 'Squads dropped'], [`${Math.floor(G.time / 60)}:${String(Math.floor(G.time % 60)).padStart(2, '0')}`, 'Time']].map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join('');
  }, win ? 1200 : 2600);
}

// ---------- 3D ground selection rings (one per squad, Halo Wars style) ----------
let selRings, holdRing, holdDisc;
const RING_COL = { own: new THREE.Color(0x7be37b), ally: new THREE.Color(0x5ab4ff), sel: new THREE.Color(0x9cff9c), enemy: new THREE.Color(0xff5a4a), base: new THREE.Color(0xf2a33a), bunker: new THREE.Color(0x46d3ff) };
function initSelRings() {
  const g = new THREE.RingGeometry(0.9, 1, 56); g.rotateX(-Math.PI / 2);
  selRings = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false }), 200);
  selRings.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(200 * 3), 3);
  selRings.frustumCulled = false; selRings.renderOrder = 5; selRings.count = 0;
  scene.add(selRings);
  const hg = new THREE.RingGeometry(0.97, 1, 72); hg.rotateX(-Math.PI / 2);
  holdRing = new THREE.Mesh(hg, new THREE.MeshBasicMaterial({ color: 0x9cff9c, transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false }));
  const dg = new THREE.CircleGeometry(1, 72); dg.rotateX(-Math.PI / 2);
  holdDisc = new THREE.Mesh(dg, new THREE.MeshBasicMaterial({ color: 0x7be37b, transparent: true, opacity: 0.12, depthWrite: false, toneMapped: false }));
  holdRing.renderOrder = holdDisc.renderOrder = 5; holdRing.visible = holdDisc.visible = false;
  scene.add(holdRing, holdDisc);
}
function updateSelRings() {
  let n = 0;
  const add = (x, z, r, col, y) => {
    if (n >= 200) return;
    partM(_m1, x, (y ?? heightAt(x, z)) + 0.3, z, 0, 0, 0, r, 1, r);
    selRings.setMatrixAt(n, _m1); selRings.setColorAt(n, col); n++;
  };
  const squadRing = (s, col) => {
    let cx = 0, cz = 0, k = 0;
    for (const m of s.members) if (m.alive && !m.hidden) { cx += m.x; cz += m.z; k++; }
    if (!k) return;
    cx /= k; cz /= k;
    let r = 0;
    for (const m of s.members) if (m.alive && !m.hidden) r = Math.max(r, Math.sqrt(dist2(m.x, m.z, cx, cz)));
    add(cx, cz, r + 0.9 * (s.def.scale || 1) * visK() * (s.def.rig === 'warden' || s.def.rig === 'beast' ? 1.8 : 1) + (s.air ? 2.5 : 0), col);
  };
  for (const s of SELECTION) squadRing(s, canCtrl(s) ? RING_COL.sel : RING_COL.ally);
  if (MS.hoverSquad && MS.hoverSquad.alive && !MS.hoverSquad.selected) squadRing(MS.hoverSquad, MS.hoverSquad.team === TEAM_E ? RING_COL.enemy : RING_COL.own);
  for (const s of SELECTION) if (s.order === 'attack' && s.target && s.target.alive && !s.target.isStruct) { squadRing(s.target, RING_COL.enemy); break; }
  if (SEL_BASE) {
    const B = selBase();
    if (SEL_BASE.kind === 'c2') c2Ring(add);
    else if (SEL_BASE.kind === 'site') { const e = SEL_BASE.site; add(e.x, e.z, 14, RING_COL.bunker, heightAt(e.x, e.z) + 1); }
    else if (SEL_BASE.kind === 'hq') add(B.x, B.z, B === BASE ? 33 : 21, RING_COL.base, heightAt(B.x, B.z) + 1);
    else if (SEL_BASE.kind === 'bunker') { const b = SEL_BASE.b; if (b.alive && !b.dropping) add(b.x, b.z, b.radius + 1.2, RING_COL.bunker, b.gy); }
    else { const sl = SEL_BASE.kind === 'slot' ? B.slots[SEL_BASE.i] : B.sockets[SEL_BASE.i]; add(sl.x, sl.z, SEL_BASE.kind === 'slot' ? 5.6 : 4.3, RING_COL.base, heightAt(sl.x, sl.z) + 1); }
  }
  selRings.count = n;
  selRings.instanceMatrix.needsUpdate = true; if (selRings.instanceColor) selRings.instanceColor.needsUpdate = true;
  const hold = ACT && ACT.type === 'hold';
  holdRing.visible = holdDisc.visible = !!hold;
  if (hold) {
    const y = heightAt(ACT.hx, ACT.hz) + 0.4;
    holdRing.position.set(ACT.hx, y, ACT.hz); holdRing.scale.set(ACT.r, 1, ACT.r);
    holdDisc.position.set(ACT.hx, y - 0.05, ACT.hz); holdDisc.scale.set(ACT.r, 1, ACT.r);
    // preview: rings on squads inside the selector
    for (const s of SQUADS) if (s.alive && s.team === TEAM_P && !s.inBunker && !s.selected) { const c = squadCenter(s); if (dist2(c.x, c.z, ACT.hx, ACT.hz) < ACT.r * ACT.r) squadRing(s, RING_COL.own); }
    selRings.count = n;
  }
}
