// ---------- particles ----------
class Particles {
  constructor(cap, additive) {
    this.cap = cap; this.n = 0;
    this.pos = new Float32Array(cap * 3); this.vel = new Float32Array(cap * 3);
    this.col = new Float32Array(cap * 4); this.size = new Float32Array(cap);
    this.life = new Float32Array(cap); this.max = new Float32Array(cap);
    this.s0 = new Float32Array(cap); this.s1 = new Float32Array(cap); this.a0 = new Float32Array(cap);
    this.grav = new Float32Array(cap); this.drag = new Float32Array(cap);
    this.c0 = new Float32Array(cap * 3); this.c1 = new Float32Array(cap * 3);
    const g = new THREE.BufferGeometry();
    this.pa = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.ca = new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage);
    this.sa = new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pa); g.setAttribute('aCol', this.ca); g.setAttribute('aSize', this.sa);
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uScale: { value: 800 } },
      vertexShader: `attribute vec4 aCol; attribute float aSize; uniform float uScale; varying vec4 vC;
        void main(){ vC = aCol; vec4 mv = modelViewMatrix*vec4(position,1.); gl_PointSize = aSize*uScale/max(1.,-mv.z); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: additive
        ? `varying vec4 vC; void main(){ vec2 d = gl_PointCoord-.5; float r = dot(d,d)*4.; float a = exp(-r*3.)*(1.-r); if(a<=0.) discard; gl_FragColor = vec4(vC.rgb*a*vC.a, 1.); }`
        : `varying vec4 vC; void main(){ vec2 d = gl_PointCoord-.5; float r = dot(d,d)*4.; if(r>1.) discard; float a = (1.-r)*(1.-r); gl_FragColor = vec4(vC.rgb, a*vC.a); }`,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 3 : 2;
    scene.add(this.points);
  }
  // spawn(x,y,z, vx,vy,vz, life, size0,size1, color0, color1, alpha, grav, drag)
  spawn(x, y, z, vx, vy, vz, life, s0, s1, c0, c1, alpha = 1, grav = 0, drag = 0) {
    if (this.n >= this.cap) return;
    if (QUALITY.fxScale < 1 && life > 0.2 && Math.random() > QUALITY.fxScale) return;
    const i = this.n++, i3 = i * 3;
    this.pos[i3] = x; this.pos[i3 + 1] = y; this.pos[i3 + 2] = z;
    this.vel[i3] = vx; this.vel[i3 + 1] = vy; this.vel[i3 + 2] = vz;
    this.life[i] = 0; this.max[i] = life; this.s0[i] = s0; this.s1[i] = s1; this.a0[i] = alpha;
    this.grav[i] = grav; this.drag[i] = drag;
    this.c0[i3] = c0.r; this.c0[i3 + 1] = c0.g; this.c0[i3 + 2] = c0.b;
    this.c1[i3] = c1.r; this.c1[i3 + 1] = c1.g; this.c1[i3 + 2] = c1.b;
  }
  update(dt) {
    let i = 0;
    while (i < this.n) {
      this.life[i] += dt;
      if (this.life[i] >= this.max[i]) { this.kill(i); continue; }
      const i3 = i * 3, t = this.life[i] / this.max[i];
      const dr = Math.max(0, 1 - this.drag[i] * dt);
      this.vel[i3] *= dr; this.vel[i3 + 1] = this.vel[i3 + 1] * dr - this.grav[i] * dt; this.vel[i3 + 2] *= dr;
      this.pos[i3] += this.vel[i3] * dt; this.pos[i3 + 1] += this.vel[i3 + 1] * dt; this.pos[i3 + 2] += this.vel[i3 + 2] * dt;
      this.size[i] = lerp(this.s0[i], this.s1[i], t);
      const i4 = i * 4;
      this.col[i4] = lerp(this.c0[i3], this.c1[i3], t); this.col[i4 + 1] = lerp(this.c0[i3 + 1], this.c1[i3 + 1], t); this.col[i4 + 2] = lerp(this.c0[i3 + 2], this.c1[i3 + 2], t);
      this.col[i4 + 3] = this.a0[i] * (t < 0.1 ? t * 10 : 1 - (t - 0.1) / 0.9);
      i++;
    }
    this.pa.needsUpdate = this.ca.needsUpdate = this.sa.needsUpdate = true;
    this.points.geometry.setDrawRange(0, this.n);
  }
  kill(i) {
    const j = --this.n;
    if (i === j) return;
    const i3 = i * 3, j3 = j * 3;
    for (let k = 0; k < 3; k++) { this.pos[i3 + k] = this.pos[j3 + k]; this.vel[i3 + k] = this.vel[j3 + k]; this.c0[i3 + k] = this.c0[j3 + k]; this.c1[i3 + k] = this.c1[j3 + k]; }
    for (let k = 0; k < 4; k++) this.col[i * 4 + k] = this.col[j * 4 + k];
    this.life[i] = this.life[j]; this.max[i] = this.max[j]; this.s0[i] = this.s0[j]; this.s1[i] = this.s1[j]; this.a0[i] = this.a0[j];
    this.grav[i] = this.grav[j]; this.drag[i] = this.drag[j]; this.size[i] = this.size[j];
  }
}

// ---------- tracers ----------
class Tracers {
  constructor(cap) {
    this.cap = cap; this.list = [];
    this.pos = new Float32Array(cap * 6); this.col = new Float32Array(cap * 6);
    const g = new THREE.BufferGeometry();
    this.pa = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.ca = new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pa); g.setAttribute('color', this.ca);
    this.lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.lines.frustumCulled = false; this.lines.renderOrder = 4;
    scene.add(this.lines);
  }
  add(ax, ay, az, bx, by, bz, color, speed = 170, len = 0.35) {
    if (this.list.length >= this.cap) return;
    const d = Math.sqrt((bx - ax) ** 2 + (by - ay) ** 2 + (bz - az) ** 2);
    this.list.push({ ax, ay, az, bx, by, bz, t: 0, dur: Math.max(0.03, d / speed), len: Math.min(0.9, len * 12 / Math.max(d, 1)), c: color });
  }
  update(dt) {
    let n = 0;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const t = this.list[i]; t.t += dt;
      const k = t.t / t.dur;
      if (k > 1 + t.len) { this.list.splice(i, 1); continue; }
      const h = Math.min(1, k), tl = Math.max(0, k - t.len);
      const o = n * 6;
      this.pos[o] = lerp(t.ax, t.bx, tl); this.pos[o + 1] = lerp(t.ay, t.by, tl); this.pos[o + 2] = lerp(t.az, t.bz, tl);
      this.pos[o + 3] = lerp(t.ax, t.bx, h); this.pos[o + 4] = lerp(t.ay, t.by, h); this.pos[o + 5] = lerp(t.az, t.bz, h);
      this.col[o] = t.c.r * 0.2; this.col[o + 1] = t.c.g * 0.2; this.col[o + 2] = t.c.b * 0.2;
      this.col[o + 3] = t.c.r * 1.6; this.col[o + 4] = t.c.g * 1.6; this.col[o + 5] = t.c.b * 1.6;
      n++;
    }
    this.pa.needsUpdate = this.ca.needsUpdate = true;
    this.lines.geometry.setDrawRange(0, n * 2);
  }
}

// ---------- shock rings & scorch decals (each a single instanced draw call) ----------
const RINGS = [], DECALS = [];
let ringMesh, decalMesh, decalIdx = 0;
const _rc = new THREE.Color();
function initRings() {
  const g = new THREE.RingGeometry(0.82, 1, 40); g.rotateX(-Math.PI / 2);
  ringMesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), 32);
  ringMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(32 * 3), 3);
  ringMesh.frustumCulled = false; ringMesh.renderOrder = 3; ringMesh.count = 0; scene.add(ringMesh);
}
function shockRing(x, z, r, color = 0xffd9a0, dur = 0.6) {
  if (RINGS.length >= 32) RINGS.shift();
  RINGS.push({ x, y: heightAt(x, z) + 0.3, z, r, dur, t: 0, c: new THREE.Color(color) });
}
function initDecals() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  gr.addColorStop(0, 'rgba(14,14,16,0.85)'); gr.addColorStop(0.5, 'rgba(24,24,27,0.5)'); gr.addColorStop(1, 'rgba(26,26,29,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
  // standard alpha blend; the instance colour's red channel is used as a per-decal fade
  const mat = new THREE.MeshBasicMaterial({ map: tex, fog: false, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
  mat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#if defined( USE_INSTANCING_COLOR ) || defined( USE_COLOR )\n diffuseColor.a *= vColor.r;\n#endif'); };
  decalMesh = new THREE.InstancedMesh(geo, mat, 90);
  decalMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(90 * 3), 3);
  decalMesh.frustumCulled = false; decalMesh.renderOrder = 1; decalMesh.count = 0; scene.add(decalMesh);
}
function scorch(x, z, r) {
  if (DECALS.length >= 90) DECALS.shift();
  DECALS.push({ x, y: heightAt(x, z) + 0.08, z, r, a: rand(0, 6.28), t: 0 });
}
function updateRingsDecals(dt) {
  let n = 0;
  for (let i = RINGS.length - 1; i >= 0; i--) {
    const o = RINGS[i]; o.t += dt; const k = o.t / o.dur;
    if (k >= 1) { RINGS.splice(i, 1); continue; }
    const sc = o.r * (0.2 + 0.8 * Math.sqrt(k));
    partM(_m1, o.x, o.y, o.z, 0, 0, 0, sc, 1, sc);
    ringMesh.setMatrixAt(n, _m1); ringMesh.setColorAt(n, _rc.copy(o.c).multiplyScalar((1 - k) * 0.9)); n++;
  }
  ringMesh.count = n; ringMesh.visible = n > 0;
  if (n) { ringMesh.instanceMatrix.needsUpdate = true; ringMesh.instanceColor.needsUpdate = true; }
  n = 0;
  for (let i = DECALS.length - 1; i >= 0; i--) {
    const o = DECALS[i]; o.t += dt;
    if (o.t > 45) { DECALS.splice(i, 1); continue; }
    const vis = o.t < 0.2 ? o.t * 5 : Math.max(0, 1 - (o.t - 20) / 25);
    partM(_m1, o.x, o.y, o.z, 0, o.a, 0, o.r * 2, 1, o.r * 2);
    decalMesh.setMatrixAt(n, _m1); decalMesh.setColorAt(n, _rc.setRGB(vis, vis, vis)); n++;
  }
  decalMesh.count = n; decalMesh.visible = n > 0;
  if (n) { decalMesh.instanceMatrix.needsUpdate = true; decalMesh.instanceColor.needsUpdate = true; }
}

let FX, TR;
const C = (h) => new THREE.Color(h);
const COL = { fire: C(0xffb04a), fire2: C(0xff4a10), smoke: C(0x4d4945), smokeD: C(0x25221f), dust: C(0x77777a), dust2: C(0x505054), flash: C(0xfff0c0),
  plasma: C(0x63ffd8), plasma2: C(0x1a7a8a), bio: C(0xb7ff4a), bio2: C(0x3a7a10), purple: C(0xd46bff), purple2: C(0x5a1a8a), blood: C(0x3a0a10), white: C(0xffffff), cyan: C(0x46d3ff),
  firefly: C(0xd8ff70), firefly2: C(0x6a8a20), mist: C(0x2a3442), mist2: C(0x161c26), vapor: C(0xe8f0ff), vapor2: C(0x8aa0c0) };
let SMOKE;
function initFX() {
  FX = new Particles(4000, true);
  SMOKE = new Particles(2500, false);
  TR = new Tracers(1500);
  initRings(); initDecals();
}

function muzzle(x, y, z, c = COL.flash, s = 0.7) {
  FX.spawn(x, y, z, 0, 0, 0, 0.06, s, s * 0.4, c, COL.fire, 1);
}
function explosion(x, y, z, r, kind = 'fire') {
  const big = r > 3;
  const c0 = kind === 'bio' ? COL.bio : kind === 'plasma' ? COL.plasma : kind === 'purple' ? COL.purple : COL.fire;
  const c1 = kind === 'bio' ? COL.bio2 : kind === 'plasma' ? COL.plasma2 : kind === 'purple' ? COL.purple2 : COL.fire2;
  FX.spawn(x, y + 0.5, z, 0, 0, 0, 0.18, r * 2.6, r * 3.4, COL.flash, c0, 1);
  const n = Math.min(40, 8 + r * 6);
  for (let i = 0; i < n; i++) {
    const a = rand(0, 6.28), u = rand(0.2, 1), sp = rand(3, 9) * Math.sqrt(r);
    FX.spawn(x, y + 0.4, z, Math.cos(a) * sp * u, rand(2, 8) * Math.sqrt(r), Math.sin(a) * sp * u, rand(0.25, 0.6), rand(0.6, 1.2) * Math.sqrt(r), 0.2, c0, c1, 1, 9, 2);
  }
  for (let i = 0; i < n * 0.6; i++) {
    const a = rand(0, 6.28), sp = rand(1, 4) * Math.sqrt(r);
    SMOKE.spawn(x + rand(-1, 1), y + rand(0.3, 1.5), z + rand(-1, 1), Math.cos(a) * sp, rand(1, 3.5), Math.sin(a) * sp, rand(1.4, 2.8), rand(1, 2) * Math.sqrt(r), rand(3, 5) * Math.sqrt(r), kind === 'fire' ? COL.smokeD : COL.smoke, COL.smoke, 0.55, -0.4, 1.2);
  }
  if (big) { shockRing(x, z, r * 2.2, kind === 'fire' ? 0xffc080 : 0xc0ffe0, 0.5); scorch(x, z, r * 1.2); }
}
function dustBurst(x, z, r) {
  const y = heightAt(x, z);
  for (let i = 0; i < 16; i++) {
    const a = rand(0, 6.28), sp = rand(4, 11);
    SMOKE.spawn(x, y + 0.4, z, Math.cos(a) * sp, rand(0.5, 3), Math.sin(a) * sp, rand(0.9, 1.8), rand(0.8, 1.6), rand(2.8, 4.5), COL.dust, COL.dust2, 0.45, -0.2, 2.6);
  }
  for (let i = 0; i < 14; i++) {
    const a = rand(0, 6.28), sp = rand(3, 10);
    FX.spawn(x, y + 0.5, z, Math.cos(a) * sp, rand(4, 10), Math.sin(a) * sp, rand(0.3, 0.6), 0.35, 0.1, COL.fire, COL.fire2, 1, 18, 0.5);
  }
  shockRing(x, z, r, 0xffd9a0, 0.45);
  scorch(x, z, r * 0.55);
}

function updateFXObjects(dt) {
  FX.update(dt); SMOKE.update(dt); TR.update(dt);
  updateRingsDecals(dt);
  const h = renderer.domElement.height;
  FX.mat.uniforms.uScale.value = SMOKE.mat.uniforms.uScale.value = h / (2 * Math.tan(camera.fov * Math.PI / 360));
}

// ---------- tiny WebAudio synth ----------
const AUDIO = { ctx: null, master: null, last: {} };
function initAudio() {
  if (AUDIO.ctx) { if (AUDIO.ctx.state === 'suspended') AUDIO.ctx.resume().catch(() => {}); return; }   // a context made before any tap starts muted
  try {
    AUDIO.ctx = new (window.AudioContext || window.webkitAudioContext)();
    AUDIO.master = AUDIO.ctx.createGain(); AUDIO.master.gain.value = 0.35; AUDIO.master.connect(AUDIO.ctx.destination);
    const len = AUDIO.ctx.sampleRate * 1.0, b = AUDIO.ctx.createBuffer(1, len, AUDIO.ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    AUDIO.noise = b;
  } catch (e) { AUDIO.ctx = null; }
}
// positional attenuation by distance to camera target
function sfx(name, x, z, vol = 1) {
  const A = AUDIO; if (!A.ctx) return;
  const now = A.ctx.currentTime;
  const minGap = { rifle: 0.03, smg: 0.03, mg: 0.04, claw: 0.05, plasma: 0.04 }[name] || 0.02;
  if (A.last[name] && now - A.last[name] < minGap) return;
  A.last[name] = now;
  let att = 1;
  if (x !== undefined) { const d = Math.sqrt(dist2(x, z, CAM.x, CAM.z)); att = clamp(1 - (d - CAM.dist * 0.4) / (CAM.dist * 1.6), 0, 1); }
  att *= vol * clamp(110 / CAM.dist, 0.4, 1.4);
  if (att < 0.02) return;
  const g = A.ctx.createGain(); g.connect(A.master);
  const noise = (dur, f, q, type = 'bandpass', amp = 1) => {
    const s = A.ctx.createBufferSource(); s.buffer = A.noise;
    const fl = A.ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const gg = A.ctx.createGain(); gg.gain.setValueAtTime(amp * att, now); gg.gain.exponentialRampToValueAtTime(0.001, now + dur);
    s.connect(fl); fl.connect(gg); gg.connect(g); s.start(now, rand(0, 0.5)); s.stop(now + dur);
  };
  const tone = (dur, f0, f1, type = 'sine', amp = 1) => {
    const o = A.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, now); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), now + dur);
    const gg = A.ctx.createGain(); gg.gain.setValueAtTime(amp * att, now); gg.gain.exponentialRampToValueAtTime(0.001, now + dur);
    o.connect(gg); gg.connect(g); o.start(now); o.stop(now + dur);
  };
  switch (name) {
    case 'rifle': noise(0.08, 1800, 0.8, 'bandpass', 0.35); break;
    case 'sniper': noise(0.22, 1300, 0.6, 'bandpass', 0.55); break;
    case 'pistol': noise(0.06, 2400, 1.0, 'bandpass', 0.22); break;
    case 'smg': noise(0.05, 3200, 1.2, 'bandpass', 0.18); break;
    case 'shotgun': noise(0.2, 900, 0.6, 'lowpass', 0.6); break;
    case 'mg': noise(0.06, 1500, 0.8, 'bandpass', 0.3); break;
    case 'rocket': noise(0.4, 600, 0.5, 'lowpass', 0.35); break;
    case 'cannon': tone(0.3, 180, 50, 'sawtooth', 0.25); noise(0.25, 500, 0.5, 'lowpass', 0.4); break;
    case 'plasma': tone(0.14, 900, 300, 'triangle', 0.16); break;
    case 'claw': noise(0.05, 4000, 2, 'highpass', 0.1); break;
    case 'boom': noise(0.9, 220, 0.4, 'lowpass', 1.0); tone(0.6, 90, 30, 'sine', 0.7); break;
    case 'pod': noise(1.0, 300, 0.4, 'lowpass', 1.0); tone(0.5, 70, 25, 'sine', 0.9); break;
    case 'whoosh': noise(1.2, 1200, 0.3, 'bandpass', 0.25); break;
    case 'lance': tone(1.6, 2400, 80, 'sawtooth', 0.25); noise(1.6, 300, 0.3, 'lowpass', 1.2); break;
    case 'click': tone(0.05, 1400, 1200, 'square', 0.08); break;
    case 'alert': tone(0.25, 660, 660, 'square', 0.12); setTimeout(() => sfx('alert2'), 280); break;
    case 'alert2': tone(0.3, 520, 520, 'square', 0.12); break;
    case 'done': tone(0.12, 880, 880, 'sine', 0.15); setTimeout(() => { if (A.ctx) { const o = A.ctx.createOscillator(), gg = A.ctx.createGain(); o.frequency.value = 1320; gg.gain.setValueAtTime(0.12, A.ctx.currentTime); gg.gain.exponentialRampToValueAtTime(0.001, A.ctx.currentTime + 0.2); o.connect(gg); gg.connect(A.master); o.start(); o.stop(A.ctx.currentTime + 0.2); } }, 120); break;
  }
}
