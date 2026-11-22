import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// ---------- renderer / scene ----------
// quality levels: 3 = high, 2 = balanced, 1 = performance, 0 = minimum (auto mode can step down at runtime)
const IS_TOUCH = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 1;
const MAP_HALF_PRE = 380;
// split screen: two players share one device; each half has its own camera, selection and HUD
const SPLIT = { on: false, want: false, cur: 0, inInput: false, views: [], roots: [], ptr: new Map() };
let VW = innerWidth, VH = innerHeight;   // size of the view being handled, in that player's own (possibly rotated) coordinates
let RW = innerWidth, RH = innerHeight;   // size of its rectangle on the physical screen
function viewRect(i) {
  if (!SPLIT.on) return { x: 0, y: 0, w: innerWidth, h: innerHeight };
  const W = innerWidth, H = innerHeight, gap = 2;
  return W >= H ? { x: i ? W / 2 + gap : 0, y: 0, w: W / 2 - gap, h: H } : { x: 0, y: i ? H / 2 + gap : 0, w: W, h: H / 2 - gap };
}
// face to face, like a chess board: the tablet lies flat and each half turns to face the player at its end
function viewRot(i) { if (!SPLIT.on) return 0; return innerWidth >= innerHeight ? (i ? -90 : 90) : (i ? 0 : 180); }
function viewLogical(i) { const r = viewRect(i); return Math.abs(viewRot(i)) === 90 ? { w: r.h, h: r.w } : { w: r.w, h: r.h }; }
// px inside the view's screen rectangle  <->  the player's own view coordinates
function scrToView(i, sx, sy) {
  const r = viewRect(i), a = viewRot(i);
  return a === 90 ? { x: sy, y: r.w - sx } : a === -90 ? { x: r.h - sy, y: sx } : a === 180 ? { x: r.w - sx, y: r.h - sy } : { x: sx, y: sy };
}
function viewToScr(i, lx, ly) {
  const r = viewRect(i), a = viewRot(i);
  return a === 90 ? { x: r.w - ly, y: lx } : a === -90 ? { x: ly, y: r.h - lx } : a === 180 ? { x: r.w - lx, y: r.h - ly } : { x: lx, y: ly };
}
// translate + rotate that places a view's own coordinates on the screen (for CSS and the 2D overlay)
function viewXf(i) {
  const r = viewRect(i), a = viewRot(i);
  const t = a === 90 ? [r.x + r.w, r.y] : a === -90 ? [r.x, r.y + r.h] : a === 180 ? [r.x + r.w, r.y + r.h] : [r.x, r.y];
  return { tx: t[0], ty: t[1], a };
} // = MAP_HALF (data loads later)
const QUALITY = { level: 2, auto: true, unitShadows: false, fxScale: 1 };
const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
// night: Kestrel Ridge at 0217 hrs. A cold moon, navy haze, stars; the compounds make their own light.
const FOG_COLOR = new THREE.Color(0x0c121c);
scene.fog = new THREE.FogExp2(FOG_COLOR, 0.0019);
scene.background = FOG_COLOR.clone();

{ const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.22; }
const camera = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, 2, 2500);

const hemi = new THREE.HemisphereLight(0x5d6f8e, 0x14170f, 1.0);
scene.add(hemi);
// moonlight: cool, high and to the west, still strong enough to cast soft shadows
const sun = new THREE.DirectionalLight(0xa9c0ff, 1.55);
const SUN_DIR = new THREE.Vector3(-0.55, 0.9, 0.35).normalize();
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.3;
sun.shadow.camera.near = 10;
sun.shadow.camera.far = 800;
scene.add(sun, sun.target);
// warm rim from the opposite side (the compound's sodium lights) so dark kit still separates from dark ground
const rim = new THREE.DirectionalLight(0xffb070, 0.32);
rim.position.set(0.7, 0.45, -0.6);
scene.add(rim);

// sky dome: deep navy to black, a hazy band near the horizon, stars and a cold moon
{
  const geo = new THREE.SphereGeometry(1800, 32, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(0x02040a) }, mid: { value: new THREE.Color(0x0d1626) }, bot: { value: FOG_COLOR }, sunDir: { value: SUN_DIR }, sunCol: { value: new THREE.Color(0xcfdcff) } },
    vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform vec3 top, mid, bot, sunDir, sunCol; varying vec3 vP;
      float sh(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7)))*43758.5453); }
      void main(){ float h = vP.y; vec3 c = h>0. ? mix(mid, top, pow(clamp(h*1.6,0.,1.),.55)) : bot;
        vec3 q = floor(normalize(vP) * 420.); float s = sh(q); c += vec3(.75,.8,1.) * step(.9975, s) * smoothstep(.04,.3,h) * (.5 + .5*sh(q+1.));
        float sd = max(dot(normalize(vP), normalize(sunDir)), 0.); c += sunCol * (pow(sd, 14.)*.12 + smoothstep(.9994,.9997,sd)*1.4);
        gl_FragColor = vec4(c,1.); }`
  });
  const sky = new THREE.Mesh(geo, mat);
  sky.renderOrder = -1;
  scene.add(sky);
  var SKY = sky;
}

// ---------- post processing: render -> fog of war -> bloom -> tone map -> grade (contrast, vignette, grain) ----------
const composer = new EffectComposer(renderer);
for (const rt of [composer.renderTarget1, composer.renderTarget2]) { rt.depthTexture = new THREE.DepthTexture(innerWidth, innerHeight); rt.depthTexture.type = THREE.UnsignedIntType; }
composer.addPass(new RenderPass(scene, camera));
const FOW_EXTENT = MAP_HALF_PRE + 80;
class FogOfWarPass extends Pass {
  constructor() {
    super();
    this.uniforms = { tDiffuse: { value: null }, tDepth: { value: null }, tFow: { value: null }, uInvProj: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() }, uExtent: { value: FOW_EXTENT }, uTime: { value: 0 }, uOn: { value: 1 }, uInk: { value: 1 }, uNear: { value: 2 }, uFar: { value: 2500 }, uRes: { value: new THREE.Vector2(1, 1) } };
    this.quad = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
      fragmentShader: `uniform sampler2D tDiffuse, tDepth, tFow; uniform mat4 uInvProj, uCamWorld; uniform float uExtent, uTime, uOn, uInk, uNear, uFar; uniform vec2 uRes; varying vec2 vUv;
        float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
        float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
        float lin(float z){ z = z*2.-1.; return 2.*uNear*uFar/(uFar+uNear-z*(uFar-uNear)); }
        void main(){
          vec4 c = texture2D(tDiffuse, vUv);
          float d = texture2D(tDepth, vUv).x;
          // NightWatch's Inked look: ink wherever 1/z bends (silhouettes and creases), from the depth buffer
          if (uInk > .5 && d < .99999) {
            vec2 o = 1.4 / uRes;
            float wc = 1./lin(d), wl = 1./lin(texture2D(tDepth, vUv - vec2(o.x,0.)).x), wr = 1./lin(texture2D(tDepth, vUv + vec2(o.x,0.)).x);
            float wu = 1./lin(texture2D(tDepth, vUv + vec2(0.,o.y)).x), wd = 1./lin(texture2D(tDepth, vUv - vec2(0.,o.y)).x);
            float lap = abs(wl + wr - 2.*wc) + abs(wu + wd - 2.*wc);
            float ref = max(wc, max(max(wl, wr), max(wu, wd)));
            float ink = smoothstep(.02, .05, lap / ref) * (1. - .75 * smoothstep(380., 1100., lin(d)));
            c.rgb = mix(c.rgb, vec3(.004,.005,.008), ink * .9);
          }
          if (uOn < .5 || d >= .99999) { gl_FragColor = c; return; }
          vec4 v = uInvProj * vec4(vUv*2.-1., d*2.-1., 1.); v /= v.w;
          vec3 w = (uCamWorld * v).xyz;
          vec2 f = texture2D(tFow, w.xz/(uExtent*2.) + .5).rg;
          float n = vn(w.xz*.035 + vec2(uTime*.04, uTime*.02))*.6 + vn(w.xz*.09 - uTime*.06)*.4;
          float lum = dot(c.rgb, vec3(.299,.587,.114));
          vec3 grey = mix(vec3(lum), c.rgb, .55);
          vec3 seen = grey * .55 + vec3(.0,.004,.01);   // explored, not in vision: dim, cold
          vec3 never = grey * .3 + n * .012 + vec3(.004,.006,.012); // never explored: darker but still readable
          vec3 hidden = mix(never, seen, smoothstep(.05,.6,f.g));
          hidden = mix(hidden, hidden * .85 + vec3(.012,.014,.018), n * .5);
          gl_FragColor = vec4(mix(hidden, c.rgb, smoothstep(.05,.95,f.r)), c.a);
        }`,
      depthTest: false, depthWrite: false,
    }));
  }
  render(r, writeBuffer, readBuffer, dt) {
    this.uniforms.tDiffuse.value = readBuffer.texture;
    this.uniforms.tDepth.value = readBuffer.depthTexture;
    this.uniforms.uInvProj.value.copy(camera.projectionMatrixInverse);
    this.uniforms.uCamWorld.value.copy(camera.matrixWorld);
    this.uniforms.uTime.value = performance.now() / 1000;
    this.uniforms.uRes.value.set(readBuffer.width, readBuffer.height);
    this.uniforms.uNear.value = camera.near; this.uniforms.uFar.value = camera.far;
    r.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(r);
  }
}
const fowPass = new FogOfWarPass();
composer.addPass(fowPass);
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.75, 0.55, 1.2);
composer.addPass(bloom);
composer.addPass(new OutputPass());
const gradePass = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uGrain: { value: 0.03 }, uVig: { value: 0.25 }, uThermal: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uGrain, uVig, uThermal; uniform vec2 uRes; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(.299,.587,.114));
      if (uThermal > .5) {
        // the Predator feed (Sniper Cell's UAV thermal): cold slate world, warm bodies burn orange to white,
        // with scan lines, static, rolling bands and the odd tear
        float cold = smoothstep(0., .42, l);
        vec3 th = mix(vec3(.02,.026,.05), vec3(.2,.22,.3), cold);
        th = mix(th, vec3(1.25,.62,.22), smoothstep(.5, .7, l));
        th = mix(th, vec3(1.6,1.55,1.4), smoothstep(.72, .92, l));
        float row = floor(vUv.y * uRes.y / 3.);
        float n = h(vec2(row, floor(uTime * 24.))) - .5, px = h(vUv * uRes + fract(uTime * 7.) * 113.) - .5;
        float band = smoothstep(.96, 1., sin(vUv.y * 6. - uTime * 1.7));
        float tear = step(.988, h(vec2(row * .37, floor(uTime * 8.))));
        th += px * .07 + n * .03 + band * .05 + tear * .25 + sin(vUv.y * uRes.y * 1.5) * .02;
        vec2 q = vUv - .5; th *= 1. - .9 * dot(q, q);
        gl_FragColor = vec4(clamp(th, 0., 1.), 1.); return;
      }
      c = mix(vec3(l), c, 1.08);                                  // Inked: fuller colour
      c = (c - .5) * 1.05 + .5;                                     // contrast
      c *= mix(vec3(.94,.98,1.06), vec3(1.06,1.0,.92), smoothstep(.05,.6,l)); // cool shadows, warm highlights
      vec2 q = vUv - .5; c *= 1. - uVig * dot(q, q) * 2.2;          // vignette
      c += (h(vUv*vec2(1733.,977.) + fract(uTime)*91.) - .5) * uGrain; // film grain
      gl_FragColor = vec4(clamp(c, 0., 1.), 1.);
    }`,
});
composer.addPass(gradePass);

function applyQuality() {
  const L = QUALITY.level;
  const dpr = devicePixelRatio || 1;
  // M1 iPad: level 2 renders ~1.25x on its 2x screen with bloom at half res; laptops on high go to 1.5x
  renderer.setPixelRatio(L >= 3 ? Math.min(dpr, 1.5) : L === 2 ? Math.min(dpr, 1.25) : L === 1 ? Math.min(dpr, 1) : 0.75);
  const shadows = L >= 1;
  if (renderer.shadowMap.enabled !== shadows) {
    renderer.shadowMap.enabled = shadows;
    scene.traverse(o => { if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) m.needsUpdate = true; } });
  }
  renderer.shadowMap.type = L >= 3 ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
  const sm = L >= 2 ? 2048 : 1024;
  sun.shadow.mapSize.set(sm, sm);
  if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  bloom.enabled = L >= 2;
  gradePass.uniforms.uGrain.value = L >= 1 ? 0.03 : 0;
  QUALITY.unitShadows = L >= 2;
  QUALITY.fxScale = L >= 2 ? 1 : L === 1 ? 0.6 : 0.4;
  if (typeof setRigShadows === 'function') setRigShadows(QUALITY.unitShadows);
  onResize();
}
function onResize() {
  const r = viewRect(SPLIT.cur), L = viewLogical(SPLIT.cur); VW = L.w; VH = L.h; RW = r.w; RH = r.h;
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(r.w, r.h);
  composer.setPixelRatio(renderer.getPixelRatio());
  bloom.resolution.set(r.w / 2, r.h / 2);
  camera.aspect = r.w / r.h;
  camera.updateProjectionMatrix();
  if (typeof resizeOverlay === 'function') resizeOverlay();
  if (SPLIT.on && typeof layoutSplit === 'function') layoutSplit();
}
addEventListener('resize', onResize);
// adaptive quality: if the frame rate stays low, step down one level at a time
const PERF = { acc: 0, n: 0, t: 0, cool: 4 };
function adaptQuality(dt) {
  if (!QUALITY.auto) return;
  PERF.acc += dt; PERF.n++;
  PERF.cool -= dt;
  if (PERF.acc < 2.5) return;
  const fps = PERF.n / PERF.acc; PERF.acc = 0; PERF.n = 0;
  if (PERF.cool > 0) return;
  if (fps < 45 && QUALITY.level > 0) {
    QUALITY.level--; applyQuality(); PERF.cool = 4;
    if (typeof say === 'function') say(`Auto graphics: lowered to ${['minimum', 'performance', 'balanced', 'high'][QUALITY.level]} (${fps.toFixed(0)} fps).`);
  }
}


// ---------- math helpers ----------
const UP = new THREE.Vector3(0, 1, 0);
const DOWN = new THREE.Vector3(0, -1, 0);
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _d = new THREE.Vector3();
const _m1 = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3();
const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const dist2 = (ax, az, bx, bz) => { const dx = ax - bx, dz = az - bz; return dx * dx + dz * dz; };
const angLerp = (a, b, t) => { let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * t; };

// compose a local part matrix
function partM(m, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  _e.set(rx, ry, rz, 'YXZ'); _q.setFromEuler(_e); _p.set(x, y, z); _s.set(sx, sy, sz);
  return m.compose(_p, _q, _s);
}
// a capsule-like "bone" between two points; geometry is assumed centered, oriented along +Y with length geoLen
function boneM(m, ax, ay, az, bx, by, bz, geoLen, thick = 1) {
  _d.set(bx - ax, by - ay, bz - az);
  const len = _d.length() || 0.0001; _d.multiplyScalar(1 / len);
  _q.setFromUnitVectors(UP, _d);
  _p.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
  _s.set(thick, len / geoLen, thick);
  return m.compose(_p, _q, _s);
}
// two-bone joint: returns knee/elbow point given root, end, segment length, bend direction (local axis)
function joint(out, ax, ay, az, bx, by, bz, segLen, bx2, by2, bz2) {
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const h = Math.sqrt(Math.max(0, segLen * segLen - d * d / 4));
  out.set((ax + bx) / 2 + bx2 * h, (ay + by) / 2 + by2 * h, (az + bz) / 2 + bz2 * h);
  return out;
}
// merge geometries safely (mix of indexed / non-indexed primitives)
function mergeG(list) {
  const norm = list.map(g => {
    const n = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') n.deleteAttribute(k);
    if (!n.attributes.uv) n.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2));
    return n;
  });
  return mergeGeometries(norm);
}
