// ---------- split screen: two players on one tablet, each with a full half of the screen ----------
// One battle, two "views". A view is everything that belongs to one player's half: camera, selection,
// pending tap mode, touch gestures, HUD copy and minimap. Swapping views just swaps those globals, so all the
// existing input / HUD code runs unchanged for whichever player is being handled or drawn.
const MS_KEYS = ['x', 'y', 'down', 'sx', 'sy', 'drag', 'inside', 'mid', 'hoverSquad', 'mmDrag', 'cx', 'cz', 'lastClick'];
function mkView() {
  return { cam: { ...CAM }, sel: [], selBase: null, mode: null, sticky: false, act: null, gesture: null, ptrs: new Map(), ms: {}, ui: { dirty: true, sig: '', t: 0 }, mmT: 0, bannerT: 0, dropIdx: -1 };
}
function saveView(v) {
  Object.assign(v.cam, CAM); v.sel = SELECTION; v.selBase = SEL_BASE; v.mode = G.mode; v.sticky = G.stickyMode;
  v.act = ACT; v.gesture = GESTURE; v.ptrs = PTRS;
  for (const k of MS_KEYS) v.ms[k] = MS[k];
  v.ui.dirty = UI.dirty; v.ui.sig = UI.sig; v.ui.t = UI.t; v.mmT = mmT; v.bannerT = bannerT; v.dropIdx = SO.dropIdx;
}
function loadView(v, i) {
  Object.assign(CAM, v.cam); SELECTION = v.sel; SEL_BASE = v.selBase; G.mode = v.mode; G.stickyMode = v.sticky;
  ACT = v.act; GESTURE = v.gesture; PTRS = v.ptrs;
  for (const k of MS_KEYS) MS[k] = v.ms[k];
  UI.dirty = v.ui.dirty; UI.sig = v.ui.sig; UI.t = v.ui.t; mmT = v.mmT; bannerT = v.bannerT; SO.dropIdx = v.dropIdx;
  ACTOR = G.me = i;
  for (const s of SQUADS) s.selected = false;
  for (const s of SELECTION) s.selected = true;
  HUDROOT = i ? SPLIT.roots[1] : null; mm = MMS[i]; mctx = MCTX[i];
  const r = viewRect(i), L = viewLogical(i); VW = L.w; VH = L.h; RW = r.w; RH = r.h;
  camPose();
}
function useView(i) {
  if (!SPLIT.on || i === SPLIT.cur) return;
  saveView(SPLIT.views[SPLIT.cur]); SPLIT.cur = i; loadView(SPLIT.views[i], i);
}
function withView(i, fn, input = false) {
  if (!SPLIT.on) return fn();
  const prev = SPLIT.cur, pin = SPLIT.inInput;
  useView(i); SPLIT.inInput = input;
  try { return fn(); } finally { SPLIT.inInput = pin; useView(prev); }
}

// canvas pointers: each finger belongs to the half it went down in, and its coordinates become local to that half
function ptrViewAt(x, y) { const r = viewRect(1); return x >= r.x && y >= r.y ? 1 : 0; }
function splitEv(fn, end = false) {
  return (e) => {
    if (!SPLIT.on) return fn(e);
    let v = SPLIT.ptr.get(e.pointerId);
    if (v === undefined) { v = ptrViewAt(e.clientX, e.clientY); if (e.type === 'pointerdown') SPLIT.ptr.set(e.pointerId, v); }
    if (end) SPLIT.ptr.delete(e.pointerId);
    const r = viewRect(v), q = scrToView(v, e.clientX - r.x, e.clientY - r.y);
    const le = { type: e.type, clientX: q.x, clientY: q.y, pointerId: e.pointerId, pointerType: e.pointerType,
      button: e.button, shiftKey: e.shiftKey, preventDefault: () => e.preventDefault() };
    withView(v, () => fn(le), true);
  };
}

// HUD taps: anything pressed on a half's HUD runs as that half's player
function hookRoot(root, i) {
  const enter = () => { useView(i); SPLIT.inInput = true; };
  const leave = () => { SPLIT.inInput = false; useView(0); };
  for (const t of ['pointerdown', 'pointerup', 'click']) { root.addEventListener(t, enter, true); root.addEventListener(t, leave, false); }
  const taps = new Map();
  root.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') taps.set(e.pointerId, { el: e.target, x: e.clientX, y: e.clientY }); }, true);
  root.addEventListener('pointercancel', e => taps.delete(e.pointerId), true);
  root.addEventListener('pointerup', e => {
    const t = taps.get(e.pointerId); taps.delete(e.pointerId);
    if (!t || Math.hypot(e.clientX - t.x, e.clientY - t.y) > 18) return;
    // fire the tap ourselves: iPad Safari drops the "click" when the other player has a finger on the screen
    SPLIT.tapAt = performance.now();
    t.el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    enter();
  }, true);
  root.addEventListener('click', e => {
    if (e.isTrusted && performance.now() - (SPLIT.tapAt || 0) < 700) { e.stopPropagation(); e.preventDefault(); leave(); return; } // already handled on pointerup
    if (i === 0) return;
    // view 1's HUD is a copy: its fixed buttons borrow view 0's handlers (running as player 2)
    for (let n = e.target; n && n !== root; n = n.parentElement) {
      if (n.onclick) return;
      if (n.id) { const o = document.getElementById(n.id); if (o && o !== n && o.onclick) { e.stopPropagation(); try { o.onclick(e); } finally { leave(); } return; } }
    }
  }, true);
}

function enableSplit() {
  if (SPLIT.on) return;
  const v0 = $('view0');
  const v1 = v0.cloneNode(true); v1.id = 'view1';
  // fresh copies of the dynamic panels (they're rebuilt per view)
  for (const id of ['cmd', 'soRoster', 'radio']) { const e = v1.querySelector('#' + id); if (e) e.innerHTML = ''; }
  document.body.appendChild(v1);
  for (const [v, n, c] of [[v0, 1, '#f2b35b'], [v1, 2, '#30e0ff']]) {
    const t = document.createElement('div'); t.className = 'tag-p'; t.textContent = `PLAYER ${n}`; t.style.setProperty('--pc', c); v.appendChild(t);
  }
  SPLIT.roots = [v0, v1];
  const mm1 = v1.querySelector('#minimap'); MMS[1] = mm1; MCTX[1] = mm1.getContext('2d');
  SPLIT.on = true; SPLIT.cur = 0;
  SPLIT.views = [mkView(), mkView()];
  saveView(SPLIT.views[0]);
  hookRoot(v0, 0); hookRoot(v1, 1);
  layoutSplit();
  bindMinimap(mm1, 1);
  for (const [id, mode, panel] of BAY_BINDS) bindDropButton(v1.querySelector('#' + id), 1, mode, panel);
  document.body.classList.add('split', 'coop');
  setPlayerColors(PLAYER_COL[0].getHex(), 0x30e0ff);
  onResize();
}
// each HUD copy is a full player screen, turned to face its end of the tablet
function layoutSplit() {
  SPLIT.roots.forEach((el, i) => {
    const L = viewLogical(i), xf = viewXf(i);
    Object.assign(el.style, { left: '0px', top: '0px', right: 'auto', bottom: 'auto', width: L.w + 'px', height: L.h + 'px',
      transformOrigin: '0 0', transform: `translate(${xf.tx}px, ${xf.ty}px) rotate(${xf.a}deg)` });
  });
}
// both halves start looking at the same spot; player 2 a little to the right
function splitStartCams(x, z, zoom) {
  if (!SPLIT.on) return;
  for (const [i, dx] of [[0, 0], [1, 0]]) withView(i, () => { CAM.x = x + dx; CAM.z = z; if (zoom) CAM.zoomT = zoom; });
}

// one frame of both halves: camera, rings, 3D, overlay and HUD per player
function renderSplit(dt) {
  const d = Math.min(devicePixelRatio, 2);
  octx.setTransform(d, 0, 0, d, 0, 0); octx.clearRect(0, 0, innerWidth, innerHeight);
  for (const i of [0, 1]) {
    useView(i);
    const r = viewRect(i);
    if (G.running) pruneSelection();
    updateCamera(dt);
    updateInput(dt);
    if (G.running) updateSelRings();
    const y = innerHeight - r.y - r.h;
    renderer.setViewport(r.x, y, r.w, r.h); renderer.setScissor(r.x, y, r.w, r.h); renderer.setScissorTest(true);
    irPrep();
    composer.render();
    renderer.setScissorTest(false);
    if (!G.running) continue;
    if (G.gameMode === 'specops') { renderFeed(dt); if (!G.paused) updateSOHud(); }
    const xf = viewXf(i);
    octx.save(); octx.translate(xf.tx, xf.ty); octx.rotate(xf.a * Math.PI / 180); octx.beginPath(); octx.rect(0, 0, VW, VH); octx.clip();
    drawOverlay(i ? 0 : dt);
    octx.restore();
    updateHUD(dt); drawMinimap(dt);
  }
  useView(0);
  renderer.setViewport(0, 0, innerWidth, innerHeight);
}

// menu toggle
if (IS_TOUCH) document.body.classList.add('touch');
if (/[?&]split\b/.test(location.search)) document.body.classList.add('allowSplit');
$('btnSplit').onclick = () => {
  SPLIT.want = !SPLIT.want;
  $('btnSplit').classList.toggle('active', SPLIT.want);
  $('splitTxt').textContent = SPLIT.want ? 'On: lay the tablet flat between you (or sit across the screen) and pick a mode. Each half faces its own end, like a chess board.' : 'Two players, one screen, face to face like a chess board';
  sfx('click');
};
