// ---------- IR: the commander's thermal view (NightWatch's Predator UAV feed) ----------
// I (or the IR button) flips your view to the UAV's thermal camera: the night goes cold slate, every body
// (operators and SENTINEL alike) burns orange-white, and the operators' IR strobes and laser aiming
// modules, invisible to the naked eye, light up. In split screen each player has their own toggle.
const IRV = { mats: [], strobe: null, laser: null };
// additive light dressing (lamp pools, cones, weapon lights) that a thermal camera doesn't see
function irHide(m) { IRV.mats.push(m); return m; }
function toggleIR() {
  CAM.ir = !CAM.ir;
  sfx('click');
  if (NWA.audio.ctx && NWA.sfx) NWA.sfx.ui(CAM.ir);
  say(CAM.ir ? 'Overwatch thermal feed: FLIR, white-hot.' : 'Thermal feed off.');
}
// before each view renders: set the look for that view's commander
function irPrep() {
  const on = !!CAM.ir;
  gradePass.uniforms.uThermal.value = on ? 1 : 0;
  gradePass.uniforms.uRes.value.set(RW, RH);
  const M = nwMats();
  M.solid.emissive.setHex(on ? 0xf0ece6 : 0x1a2129);
  for (const m of IRV.mats) m.visible = !on;
  if (IRV.laser) IRV.laser.opacity = on ? 0.55 : 0.06;
  if (IRV.strobe) IRV.strobe.color.setScalar(on ? 2.2 : 0.35);
  bloom.strength = on ? 0.35 : 0.75;
  const tb = $('tbIR'); if (tb) tb.classList.toggle('on', on);
  const el = $('irHud'); if (el) el.classList.toggle('on', on);
  if (on && el) { const t = $('irClock'); if (t) t.textContent = new Date().toISOString().slice(11, 19) + 'Z'; }
}
