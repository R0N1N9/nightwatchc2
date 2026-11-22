// ---------- terrain ----------
// a fresh seed every Onslaught / Skirmish (online co-op keeps the shared classic map so both players' worlds match)
const NOISE_SEED = BOOT && BOOT.seed ? BOOT.seed : 1337;
const TERRAIN_AMP = BOOT && BOOT.seed ? 18 + (BOOT.seed % 1000) / 1000 * 18 : 26;   // flatter or hillier maps
function hash2(x, z) {
  let h = (Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(NOISE_SEED, 1103515245)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi), b = hash2(xi + 1, zi), c = hash2(xi, zi + 1), d = hash2(xi + 1, zi + 1);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}
function fbm(x, z, oct = 4) {
  let s = 0, a = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { s += a * vnoise(x * f, z * f); f *= 2.03; a *= 0.5; }
  return s;
}
// knolls and ridges: Kestrel Ridge is all draws and humps (kept off the base, the lanes and the enemy compound)
const KNOLLS = [];
function initKnolls() {
  let seed = (BOOT && BOOT.seed ? BOOT.seed % 2147483646 : 4242) + 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 400 && KNOLLS.length < 26; i++) {
    const x = (rnd() - 0.5) * MAP_HALF * 1.8, z = (rnd() - 0.5) * MAP_HALF * 1.8, r = 22 + rnd() * 40;
    if (dist2(x, z, HQ_POS.x, HQ_POS.z) < (r + 60) ** 2 || dist2(x, z, HIVE_POS.x, HIVE_POS.z) < (r + 70) ** 2 || nearLane(x, z, r * 0.7 + 14)) continue;
    KNOLLS.push({ x, z, r, h: 5 + rnd() * 12, sx: 0.6 + rnd() * 0.9, a: rnd() * 6.28 });
  }
}
function knollH(x, z) {
  let h = 0;
  for (const k of KNOLLS) {
    const dx = x - k.x, dz = z - k.z, c = Math.cos(k.a), s = Math.sin(k.a);
    const u = (dx * c - dz * s) / (k.r * k.sx), v = (dx * s + dz * c) / k.r, d = u * u + v * v;
    if (d < 4) h += k.h * Math.exp(-d * 1.6);
  }
  return h;
}
const CRATERS = [];
function initCraters() {
  let seed = BOOT && BOOT.seed ? BOOT.seed % 2147483646 + 1 : 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 70; i++) {
    const x = (rnd() - 0.5) * MAP_HALF * 1.9, z = (rnd() - 0.5) * MAP_HALF * 1.9;
    if (dist2(x, z, HQ_POS.x, HQ_POS.z) < 60 * 60 || dist2(x, z, HIVE_POS.x, HIVE_POS.z) < 80 * 80) continue;
    const r = 3 + rnd() * rnd() * 11;
    CRATERS.push({ x, z, r, d: r * 0.28 });
  }
}
function craterH(x, z) {
  let h = 0;
  for (const c of CRATERS) {
    const dx = x - c.x, dz = z - c.z, dd = dx * dx + dz * dz, rr = c.r * c.r * 1.7;
    if (dd > rr) continue;
    const t = Math.sqrt(dd) / c.r;
    h += t < 1 ? -c.d * (1 - t * t) + c.d * 0.25 * t * t : c.d * 0.25 * Math.max(0, 1 - (t - 1) / 0.3);
  }
  return h;
}
function heightAt(x, z) {
  if (FLAT_WORLD) return 0;
  let h = (fbm(x * 0.008, z * 0.008, 4) - 0.5) * TERRAIN_AMP;
  h += (fbm(x * 0.03 + 50, z * 0.03, 2) - 0.5) * 3;
  // flatten base plateau
  const db = Math.sqrt(dist2(x, z, HQ_POS.x, HQ_POS.z));
  const flat = clamp((db - 34) / 44, 0, 1);
  h += knollH(x, z) * flat;
  h = lerp(1.2, h, flat * flat * (3 - 2 * flat));
  // rim mountains near map edge
  const e = Math.max(Math.abs(x), Math.abs(z)) - (MAP_HALF - 40);
  if (e > 0) h += e * e * 0.05 + fbm(x * 0.05, z * 0.05, 2) * e * 0.8;
  return h + craterH(x, z);
}

let terrainMesh;
const CREEP = []; // {x,z,r,hive?}
const GROUND = { base: null, k: null, n: null, hiveProps: [] }; // hive-patch data so it can be re-skinned per faction
function buildTerrain() {
  const size = MAP_HALF * 2 + 160, seg = 170;
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  GROUND.base = new Float32Array(pos.count * 3); GROUND.k = new Float32Array(pos.count); GROUND.n = new Float32Array(pos.count);
  const col = new Float32Array(pos.count * 3);
  // Kestrel Ridge at night: dark meadow grass, bare dirt tracks, grey rock on the slopes. SENTINEL ground
  // (the enemy staging areas) is churned gravel and asphalt; the command post sits on a gravel pad.
  const cGrass = new THREE.Color(0x3c8a30), cGrass2 = new THREE.Color(0x2b6e2a), cDirt = new THREE.Color(0x4d4536),
    cRock = new THREE.Color(0x4a4d52), cSand = new THREE.Color(0x56603f), cCreep = new THREE.Color(0x2a2b2f), cCreep2 = new THREE.Color(0x1b1c20),
    cPad = new THREE.Color(0x55585c), cBurn = new THREE.Color(0x1e1d1c), tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = heightAt(x, z);
    pos.setY(i, h);
    const n = fbm(x * 0.02, z * 0.02, 3), n2 = fbm(x * 0.11 + 9, z * 0.11, 2);
    tmp.copy(cGrass).lerp(cGrass2, clamp(n * 1.6 - 0.3, 0, 1));
    tmp.lerp(cDirt, clamp((n2 - 0.45) * 3, 0, 1) * 0.7);
    tmp.lerp(cSand, clamp((0.42 - n) * 3, 0, 1) * 0.6);
    tmp.lerp(cRock, clamp((h - 9) / 10, 0, 1));
    const db = Math.sqrt(dist2(x, z, HQ_POS.x, HQ_POS.z));
    tmp.lerp(cPad, clamp((40 - db) / 14, 0, 1) * 0.6);
    for (const c of CRATERS) { const dc = Math.sqrt(dist2(x, z, c.x, c.z)); if (dc < c.r * 1.6) tmp.lerp(cBurn, clamp(1.3 - dc / (c.r * 1.3), 0, 1) * 0.8); }
    
    let hk = 0;
    for (const c of CREEP) {
      const d = Math.sqrt(dist2(x, z, c.x, c.z));
      const k = clamp((c.r - d + (n2 - 0.5) * 18) / 14, 0, 1);
      if (c.hive) { hk = k; GROUND.base[i * 3] = tmp.r; GROUND.base[i * 3 + 1] = tmp.g; GROUND.base[i * 3 + 2] = tmp.b; }
      if (k > 0) { tmp.lerp(cCreep, k * 0.9); tmp.lerp(cCreep2, k * clamp(n2 * 1.5 - 0.4, 0, 1)); }
    }
    GROUND.k[i] = hk; GROUND.n[i] = n2;
    col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97, metalness: 0 });
  // procedural grit: multi-scale noise, streaks and pebbles so the ground never reads as flat colour
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGW;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvGW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vGW;
      float gh(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      float gn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(gh(i),gh(i+vec2(1,0)),f.x), mix(gh(i+vec2(0,1)),gh(i+vec2(1,1)),f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 p = vGW.xz;
        float n = gn(p*0.9)*.45 + gn(p*3.1)*.3 + gn(p*11.)*.25;
        float streak = gn(vec2(p.x*.15 + p.y*.05, p.y*1.6));
        float peb = smoothstep(.82, .9, gn(p*6.5));
        diffuseColor.rgb *= (.72 + n*.5) * vec3(.9, 1.1, .82);
        diffuseColor.rgb *= .9 + streak*.18;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*1.5 + .02, peb*.35);
        float slope = 1. - clamp(vNormal.y, 0., 1.);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.21,.22,.23), smoothstep(.15,.5,slope)*.6); }`);
  };
  terrainMesh = new THREE.Mesh(geo, mat);
  terrainMesh.receiveShadow = true;
  scene.add(terrainMesh);
}

// ---------- props (instanced) ----------
function rockGeo(seed) {
  const g = new THREE.IcosahedronGeometry(1, 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    _v1.set(p.getX(i), p.getY(i), p.getZ(i));
    const n = vnoise(_v1.x * 1.7 + seed, _v1.z * 1.7 + _v1.y * 1.3 + seed);
    _v1.multiplyScalar(0.75 + n * 0.5);
    _v1.y *= 0.65;
    p.setXYZ(i, _v1.x, _v1.y, _v1.z);
  }
  g.computeVertexNormals();
  return g;
}
function scatter(geo, mat, n, test, scaleFn, yOff = 0) {
  const im = new THREE.InstancedMesh(geo, mat, n);
  im.castShadow = true; im.receiveShadow = true;
  let k = 0, tries = 0;
  while (k < n && tries < n * 30) {
    tries++;
    const x = rand(-MAP_HALF - 60, MAP_HALF + 60), z = rand(-MAP_HALF - 60, MAP_HALF + 60);
    if (!test(x, z)) continue;
    const s = scaleFn();
    partM(_m1, x, heightAt(x, z) + yOff * s, z, rand(-0.15, 0.15), rand(0, 6.28), rand(-0.15, 0.15), s, s * rand(0.8, 1.2), s);
    im.setMatrixAt(k++, _m1);
  }
  im.count = k;
  scene.add(im);
  return im;
}
function nearHive(x, z, r = 72) { return dist2(x, z, HIVE_POS.x, HIVE_POS.z) < r * r; }
function nearLane(x, z, w) {
  if (nearHive(x, z)) return true;
  for (const l of LANES) {
    // distance from point to segment lane->HQ
    const ax = l.x, az = l.z, bx = HQ_POS.x, bz = HQ_POS.z;
    const t = clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2), 0, 1);
    if (dist2(x, z, ax + (bx - ax) * t, az + (bz - az) * t) < w * w) return true;
  }
  return false;
}
// the menu's staging-area shot (90_main SHOW) stays clear of trees and rocks
const nearShow = (x, z) => dist2(x, z, HQ_POS.x + 10, HQ_POS.z + 86) < 26 * 26;
function buildProps() {
  const rockMat = celMat(0x6a6e75);
  const okRock = (x, z) => dist2(x, z, HQ_POS.x, HQ_POS.z) > 48 * 48 && !nearLane(x, z, 12) && !nearShow(x, z);
  scatter(rockGeo(1), rockMat, 220, okRock, () => rand(1.0, 4.0), 0.2);
  scatter(rockGeo(7), rockMat, 80, okRock, () => rand(3.5, 8), 0.1);
  // the tree line: stands of pines along the draws and on the knolls, as in NightWatch
  const trunk = new THREE.CylinderGeometry(0.18, 0.3, 3.2, 6).translate(0, 1.6, 0);
  const tier = (r, h, y) => new THREE.ConeGeometry(r, h, 7).translate(0, y + h / 2, 0);
  const crowns = [mergeG([tier(2.5, 3.6, 1.6), tier(2.0, 3.2, 3.6), tier(1.5, 2.8, 5.4), tier(0.95, 2.4, 7.1)]), new THREE.ConeGeometry(1.9, 7.2, 7).translate(0, 5.2, 0)];
  const knollAt = (x, z) => knollH(x, z) > 3;
  const okTree = (x, z) => dist2(x, z, HQ_POS.x, HQ_POS.z) > 56 * 56 && !nearLane(x, z, 16) && !nearShow(x, z) && (fbm(x * 0.012 + 3, z * 0.012, 2) > 0.47 || (knollAt(x, z) && Math.random() < 0.5));
  const tTrunk = celMat(0x4a3a2c);
  const tCrown = [celMat(0x2f5a36), celMat(0x24482c)];
  const n = 900;
  const imT = new THREE.InstancedMesh(trunk, tTrunk, n), imC = crowns.map((g, i) => new THREE.InstancedMesh(g, tCrown[i], n));
  imT.castShadow = true; for (const c of imC) { c.castShadow = true; c.receiveShadow = true; }
  let k = 0, kc = [0, 0], tries = 0;
  const TREES = [];
  while (k < n && tries < 40000) {
    tries++;
    const x = rand(-MAP_HALF - 60, MAP_HALF + 60), z = rand(-MAP_HALF - 60, MAP_HALF + 60);
    if (!okTree(x, z)) continue;
    let creep = false; for (const c of CREEP) if (dist2(x, z, c.x, c.z) < (c.r + 10) ** 2) creep = true;
    if (creep) continue;
    const s = rand(0.8, 1.6), v = Math.random() < 0.35 ? 1 : 0;
    partM(_m1, x, heightAt(x, z) - 0.2, z, 0, rand(0, 6.28), 0, s, s * rand(0.85, 1.35), s);
    imT.setMatrixAt(k++, _m1); imC[v].setMatrixAt(kc[v]++, _m1); TREES.push({ x, z });
  }
  imT.count = k; imC.forEach((c, i) => (c.count = kc[i]));
  scene.add(imT, ...imC);
  // undergrowth: bushes round the stands, fallen logs, a few stumps
  const bushG = mergeG([new THREE.IcosahedronGeometry(1, 0).scale(1.2, 0.75, 1.1), new THREE.IcosahedronGeometry(0.8, 0).scale(1, 0.7, 1).translate(0.9, -0.1, 0.4), new THREE.IcosahedronGeometry(0.7, 0).translate(-0.8, -0.15, -0.3)]);
  const imBu = new THREE.InstancedMesh(bushG, celMat(0x35603a), 700); imBu.castShadow = true;
  let nb = 0;
  for (let i = 0; i < 4000 && nb < 700; i++) {
    const t = TREES[Math.floor(Math.random() * TREES.length)]; if (!t) break;
    const x = t.x + rand(-7, 7), z = t.z + rand(-7, 7);
    if (nearLane(x, z, 10) || nearShow(x, z) || dist2(x, z, HQ_POS.x, HQ_POS.z) < 45 * 45) continue;
    const s = rand(0.6, 1.5);
    partM(_m1, x, heightAt(x, z) + 0.3 * s, z, 0, rand(0, 6.28), 0, s, s, s); imBu.setMatrixAt(nb++, _m1);
  }
  imBu.count = nb; scene.add(imBu);
  const logG = mergeG([new THREE.CylinderGeometry(0.28, 0.34, 6, 7).rotateZ(Math.PI / 2).translate(0, 0.3, 0), new THREE.CylinderGeometry(0.1, 0.12, 1.2, 5).rotateZ(0.8).translate(1.2, 0.7, 0.1)]);
  scatter(logG, celMat(0x4e3e30), 90, (x, z) => okRock(x, z) && fbm(x * 0.012 + 3, z * 0.012, 2) > 0.42, () => rand(0.7, 1.3), 0);
  // grass: tufts that sway in the night wind (drawn without depth so the ink pass leaves them alone)
  const blades = [];
  for (let b = 0; b < 5; b++) {
    const a = b / 5 * Math.PI * 2 + 0.3, lean = 0.25;
    const g = new THREE.BufferGeometry();
    const w = 0.09, h = 0.55 + (b % 2) * 0.25;
    const bx = Math.cos(a) * 0.12, bz = Math.sin(a) * 0.12, tx = bx + Math.cos(a) * lean * h, tz = bz + Math.sin(a) * lean * h;
    g.setAttribute('position', new THREE.Float32BufferAttribute([bx - w * Math.sin(a), 0, bz + w * Math.cos(a), bx + w * Math.sin(a), 0, bz - w * Math.cos(a), tx, h, tz], 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute([0.2, 0.42, 0.16, 0.2, 0.42, 0.16, 0.48, 0.78, 0.3], 3));
    g.computeVertexNormals(); blades.push(g);
  }
  const tuftG = mergeGeometries(blades);
  const grassMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, depthWrite: false, emissive: 0x0e2a0e });
  grassMat.onBeforeCompile = (sh) => {
    sh.uniforms.uWind = GRASS.wind;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 wp = instanceMatrix * vec4(0., 0., 0., 1.);
        float sway = sin(uWind * 1.7 + wp.x * 0.13 + wp.z * 0.11) * 0.18 + sin(uWind * 3.1 + wp.x * 0.4) * 0.05;
        transformed.x += sway * position.y; transformed.z += sway * 0.6 * position.y;`);
  };
  const nGrass = QUALITY.level >= 2 ? 26000 : 12000;
  const imG = new THREE.InstancedMesh(tuftG, grassMat, nGrass);
  imG.renderOrder = 2; imG.frustumCulled = false;
  let ng = 0;
  for (let i = 0; i < nGrass * 3 && ng < nGrass; i++) {
    const x = rand(-MAP_HALF, MAP_HALF), z = rand(-MAP_HALF, MAP_HALF);
    if (dist2(x, z, HQ_POS.x, HQ_POS.z) < 34 * 34 || nearHive(x, z, 60)) continue;
    let creep = false; for (const c of CREEP) if (dist2(x, z, c.x, c.z) < (c.r * 0.8) ** 2) creep = true;
    if (creep || fbm(x * 0.05 + 9, z * 0.05, 2) < 0.38) continue;
    const s = rand(1.2, 2.6);
    partM(_m1, x, heightAt(x, z) - 0.05, z, 0, rand(0, 6.28), 0, s, s * rand(0.8, 1.4), s); imG.setMatrixAt(ng++, _m1);
  }
  imG.count = ng; scene.add(imG);
  // SENTINEL staging areas (where waves form up): chain-link fence panels
  const fence = mergeG([new THREE.BoxGeometry(5.6, 2.6, 0.04).translate(0, 1.5, 0), new THREE.CylinderGeometry(0.06, 0.06, 3, 5).translate(-2.8, 1.5, 0), new THREE.CylinderGeometry(0.06, 0.06, 3, 5).translate(2.8, 1.5, 0),
    new THREE.CylinderGeometry(0.03, 0.03, 5.6, 4).rotateZ(Math.PI / 2).translate(0, 3.0, 0)]);
  const fenceMat = new THREE.MeshStandardMaterial({ color: 0x6d7378, roughness: 0.6, metalness: 0.5, transparent: true, opacity: 0.55, depthWrite: false });
  const imS = new THREE.InstancedMesh(fence, fenceMat, CREEP.length * 18);
  let j = 0;
  for (const c of CREEP) for (let i = 0; i < 18; i++) {
    const a = i / 18 * Math.PI * 2 + rand(-0.05, 0.05), r = c.r * 0.92;
    const x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r;
    if (nearLane(x, z, 10) || nearHive(x, z, 60)) continue;
    partM(_m1, x, heightAt(x, z) - 0.2, z, 0, -a, 0);
    imS.setMatrixAt(j++, _m1);
  }
  imS.count = j;
  GROUND.hiveProps.push({ im: imS, near: (x, z) => nearHive(x, z, 85) });
  scene.add(imS);
  // red hazard beacons on the staging ground (SENTINEL's colour at night)
  const blob = new THREE.CylinderGeometry(0.22, 0.3, 0.9, 8).translate(0, 0.45, 0);
  const blobMat = new THREE.MeshStandardMaterial({ color: 0x220608, emissive: 0xff2a4a, emissiveIntensity: 1.6, roughness: 0.4 });
  const imB = new THREE.InstancedMesh(blob, blobMat, CREEP.length * 10);
  j = 0;
  for (const c of CREEP) for (let i = 0; i < 10; i++) {
    const a = rand(0, 6.28), r = rand(5, c.r * 0.9);
    const x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r;
    partM(_m1, x, heightAt(x, z), z);
    imB.setMatrixAt(j++, _m1);
  }
  imB.count = j;
  GROUND.hiveProps.push({ im: imB, near: (x, z) => nearHive(x, z, 85) });
  scene.add(imB);
  buildLightPoles();
}
const GRASS = { wind: { value: 0 } };

// ---------- the lights: sodium poles round the command post, cold floodlights on SENTINEL ground ----------
// Each pole is a mast + lamp head (lit) and a soft additive pool of light on the ground (no real lights:
// dozens of these stay cheap). Everything else lives in the dark, the way NightWatch looks.
const LIGHT_POOLS = [];
function poolTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); return t;
}
function buildLightPoles() {
  const spots = [];
  // command post ring (sodium amber)
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + 0.31, r = 40; spots.push({ x: HQ_POS.x + Math.sin(a) * r, z: HQ_POS.z + Math.cos(a) * r, col: 0xffb35a, a: a + Math.PI }); }
  // SENTINEL staging floods (cold white) and the enemy compound
  for (const c of CREEP) for (let i = 0; i < (c.hive ? 8 : 3); i++) { const a = i / (c.hive ? 8 : 3) * Math.PI * 2 + 0.4, r = c.hive ? 56 : c.r * 0.75; spots.push({ x: c.x + Math.sin(a) * r, z: c.z + Math.cos(a) * r, col: 0xdfe9ff, a: a + Math.PI }); }
  const n = spots.length;
  const mast = mergeG([new THREE.CylinderGeometry(0.12, 0.18, 9, 6).translate(0, 4.5, 0), new THREE.BoxGeometry(0.12, 0.12, 1.6).translate(0, 8.9, 0.75)]);
  const head = new THREE.BoxGeometry(0.7, 0.18, 0.45).translate(0, 8.82, 1.5);
  const imM = new THREE.InstancedMesh(mast, new THREE.MeshStandardMaterial({ color: 0x3c3f44, roughness: 0.6, metalness: 0.5 }), n);
  const imH = new THREE.InstancedMesh(head, new THREE.MeshBasicMaterial({ color: 0xffffff }), n);
  const pool = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), irHide(new THREE.MeshBasicMaterial({ map: poolTexture(), transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4 })), n);
  const cone = new THREE.InstancedMesh(new THREE.ConeGeometry(4.2, 8.6, 14, 1, true).translate(0, -4.3, 0), irHide(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.035, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })), n);
  imM.castShadow = true;
  spots.forEach((p, i) => {
    const y = heightAt(p.x, p.z);
    partM(_m1, p.x, y, p.z, 0, p.a, 0); imM.setMatrixAt(i, _m1); imH.setMatrixAt(i, _m1);
    const c = new THREE.Color(p.col);
    imH.setColorAt(i, c.clone().multiplyScalar(2.2));
    const fx = p.x + Math.sin(p.a) * 1.5, fz = p.z + Math.cos(p.a) * 1.5;
    partM(_m1, fx, heightAt(fx, fz) + 0.15, fz, 0, 0, 0, 16, 1, 16); pool.setMatrixAt(i, _m1); pool.setColorAt(i, c);
    partM(_m1, fx, y + 8.7, fz); cone.setMatrixAt(i, _m1); cone.setColorAt(i, c);
    LIGHT_POOLS.push({ x: fx, z: fz, col: p.col });
  });
  scene.add(imM, imH, pool, cone);
}

function initWorld() {
  for (const l of LANES) CREEP.push({ x: l.x * 1.02, z: l.z * 1.02, r: 48 });
  CREEP.push({ x: HIVE_POS.x, z: HIVE_POS.z, r: 58, hive: true });
  initCraters();
  initKnolls();
  buildTerrain();
  buildProps();
  buildBattlefield();
}

// ---------- NightWatch dressing: the yard clutter of Kestrel Ridge ----------
// Shipping containers, trucks, HVAC units, generators, crate stacks, sandbag nests, jersey barriers and
// camo-net posts, all sat level on the ground (only turned about the vertical) so nothing reads tilted
// or half buried. The command post gets a forward yard; SENTINEL's staging areas get their motor pools;
// burn barrels give the dark something warm to look at.
const SMOKE_SRC = [];
function vcol(geo, hex) { return bakeGeo(geo, new THREE.Matrix4(), new THREE.Color(hex)); }
function groundY(x, z, w, d, a) {
  // lowest point under the footprint (so the prop sits on the slope, never floating)
  const c = Math.cos(a), s = Math.sin(a);
  let y = heightAt(x, z);
  for (const [u, v] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]]) y = Math.min(y, heightAt(x + u * c + v * s, z - u * s + v * c));
  return y - 0.05;
}
function buildBattlefield() {
  let seed = (BOOT && BOOT.seed ? BOOT.seed % 99991 : 99) + 3;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const VC = toonMat();
  // geometry, each with its own colours baked in
  const ribs = (L, axisX) => Array.from({ length: Math.floor(L / 0.6) }, (_, i) => { const u = -L / 2 + 0.3 + i * 0.6; return axisX ? new THREE.BoxGeometry(0.08, 2.4, 2.54).translate(u, 1.3, 0) : null; }).filter(Boolean);
  const contG = (hex) => mergeGeometries([vcol(new THREE.BoxGeometry(12, 2.6, 2.5).translate(0, 1.3, 0), hex), ...ribs(12, true).map(g => vcol(g, new THREE.Color(hex).multiplyScalar(0.8).getHex())),
    vcol(new THREE.BoxGeometry(0.06, 2.3, 2.3).translate(6.02, 1.3, 0), 0x2a2a2a)]);
  const CONT = ['#6a3a2c', '#2c4a6a', '#3f5a3a', '#6a5a2c', '#5a2c36', '#4a4a4a'].map(c => contG(new THREE.Color(c).getHex()));
  const truckG = mergeGeometries([vcol(new THREE.BoxGeometry(2.6, 2.6, 5.4).translate(0, 1.8, -1.3), 0x3a3d33), vcol(new THREE.BoxGeometry(2.5, 2.2, 2.4).translate(0, 1.5, 2.6), 0x2f3329),
    vcol(new THREE.BoxGeometry(2.3, 0.7, 0.05).translate(0, 2.1, 3.81), 0x10161c), vcol(new THREE.BoxGeometry(2.62, 0.25, 7.8).translate(0, 0.55, 0), 0x1c1d1f),
    ...[[-1.3, -3], [1.3, -3], [-1.3, 2.8], [1.3, 2.8], [-1.3, -1.6], [1.3, -1.6]].map(([x, z]) => vcol(new THREE.CylinderGeometry(0.5, 0.5, 0.35, 10).rotateZ(Math.PI / 2).translate(x, 0.5, z), 0x151617))]);
  const hvacG = mergeGeometries([vcol(new THREE.BoxGeometry(5, 2.4, 4).translate(0, 1.2, 0), 0x5c6168), vcol(new THREE.CylinderGeometry(1.2, 1.2, 0.2, 16).translate(0, 2.5, 0), 0x2a2d33),
    vcol(new THREE.BoxGeometry(5.02, 0.06, 3.6).translate(0, 0.6, 0), 0x3a3e44), vcol(new THREE.BoxGeometry(5.02, 0.06, 3.6).translate(0, 1.0, 0), 0x3a3e44)]);
  const genG = mergeGeometries([vcol(new THREE.CylinderGeometry(1.6, 1.6, 7, 14).rotateX(Math.PI / 2).translate(0, 1.7, 0), 0x6b6e70), vcol(new THREE.BoxGeometry(3.4, 0.4, 7.2).translate(0, 0.2, 0), 0x2a2c30),
    vcol(new THREE.BoxGeometry(1.4, 1.6, 1.4).translate(0, 0.8, 4.3), 0x4f5a4b)]);
  const crateG = mergeGeometries([vcol(new THREE.BoxGeometry(1.6, 1.1, 1.2).translate(-0.9, 0.55, 0), 0x4b4436), vcol(new THREE.BoxGeometry(1.6, 1.1, 1.2).translate(0.85, 0.55, 0.1), 0x556043),
    vcol(new THREE.BoxGeometry(1.4, 1.0, 1.1).translate(0, 1.6, 0), 0x4b4436), vcol(new THREE.BoxGeometry(1.62, 0.12, 1.22).translate(-0.9, 0.85, 0), 0xc8902e),
    vcol(new THREE.BoxGeometry(1.0, 0.5, 0.7).translate(1.9, 0.25, -0.6), 0x3d4a35)]);
  const bagRow = (w) => { const out = []; for (let k = 0; k < 2; k++) for (let i = 0; i < Math.round(w / 1.1); i++) out.push(vcol(rbox(1.15, 0.42, 0.62, 0.15, 1).translate(-w / 2 + 0.55 + i * 1.1 + (k ? 0.5 : 0), 0.22 + k * 0.4, 0), k ? 0x7a705a : 0x857a62)); return out; };
  const bagsG = mergeGeometries([...bagRow(4.4), ...bagRow(2.2).map(g => g.rotateY(Math.PI / 2).translate(-2.3, 0, 1.0))]);
  const jerseyG = mergeGeometries([vcol(new THREE.BoxGeometry(3.6, 0.35, 0.8).translate(0, 0.18, 0), 0x8a8a86), vcol(new THREE.BoxGeometry(3.6, 0.6, 0.35).translate(0, 0.65, 0), 0x8a8a86), vcol(new THREE.BoxGeometry(3.6, 0.08, 0.36).translate(0, 0.62, 0), 0xc8902e)]);
  const netG = mergeGeometries([...[[-2, -1.5], [2, -1.5], [-2, 1.5], [2, 1.5]].map(([x, z]) => vcol(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 4).translate(x, 1.2, z), 0x3a3022)),
    vcol(new THREE.BoxGeometry(5, 0.08, 4).translate(0, 2.4, 0), 0x2d3a26), vcol(new THREE.BoxGeometry(0.9, 0.7, 0.6).translate(0.8, 0.35, 0.4), 0x3d4a35), ...bagRow(3.3).map(g => g.translate(0, 0, -1.9))]);
  const barrelG = mergeGeometries([vcol(new THREE.CylinderGeometry(0.42, 0.42, 1.0, 10, 1, true).translate(0, 0.5, 0), 0x4a3426), vcol(new THREE.CylinderGeometry(0.4, 0.4, 0.05, 10).translate(0, 0.9, 0), 0xff7a2a)]);
  const placed = [];
  const free = (x, z, r) => !placed.some(p => dist2(x, z, p.x, p.z) < (r + p.r) ** 2);
  const lists = new Map();
  const put = (geo, x, z, w, d, a, extraY = 0) => {
    if (!lists.has(geo)) lists.set(geo, []);
    lists.get(geo).push([x, groundY(x, z, w, d, a) + extraY, z, a]);
    placed.push({ x, z, r: Math.max(w, d) / 2 + 1 });
  };
  const tryPut = (geo, w, d, cx, cz, r0, r1, test, n) => {
    for (let k = 0, got = 0; k < n * 40 && got < n; k++) {
      const ang = rnd() * Math.PI * 2, rr = r0 + rnd() * (r1 - r0), x = cx + Math.sin(ang) * rr, z = cz + Math.cos(ang) * rr;
      if (Math.abs(x) > MAP_HALF - 10 || Math.abs(z) > MAP_HALF - 10 || !free(x, z, Math.max(w, d) / 2) || !test(x, z)) continue;
      const a = rnd() < 0.5 ? ang : ang + Math.PI / 2;
      put(geo, x, z, w, d, a); got++;
    }
  };
  const clearOf = (x, z) => !nearShow(x, z) && !nearLane(x, z, 9) && !nearHive(x, z, 70) && dist2(x, z, HQ_POS.x, HQ_POS.z) > 36 * 36 && knollH(x, z) < 3;
  // the command post's forward yard: sandbag nests and jersey barriers on the approaches, crates, a truck or two
  for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2 + 0.2, r = 33 + (i % 2) * 4; const x = HQ_POS.x + Math.sin(a) * r, z = HQ_POS.z + Math.cos(a) * r; if (!nearLane(x, z, 5)) put(i % 3 ? bagsG : jerseyG, x, z, 4.4, 1.2, a + Math.PI / 2); }
  tryPut(crateG, 3, 2, HQ_POS.x, HQ_POS.z, 38, 55, clearOf, 6);
  tryPut(truckG, 2.6, 7.8, HQ_POS.x, HQ_POS.z, 40, 58, clearOf, 2);
  tryPut(CONT[2], 12, 2.5, HQ_POS.x, HQ_POS.z, 44, 62, clearOf, 3);
  tryPut(netG, 5, 4, HQ_POS.x, HQ_POS.z, 40, 60, clearOf, 3);
  // SENTINEL motor pools at the staging areas: containers, trucks, HVAC, generators, burn barrels
  for (const c of CREEP) {
    if (c.hive) continue;
    const ok = (x, z) => !nearLane(x, z, 8);
    for (let i = 0; i < 4; i++) tryPut(CONT[Math.floor(rnd() * CONT.length)], 12, 2.5, c.x, c.z, 10, c.r * 0.8, ok, 1);
    tryPut(truckG, 2.6, 7.8, c.x, c.z, 8, c.r * 0.8, ok, 2);
    tryPut(hvacG, 5, 4, c.x, c.z, 8, c.r * 0.8, ok, 1);
    tryPut(genG, 3.4, 7.2, c.x, c.z, 8, c.r * 0.8, ok, 1);
    tryPut(crateG, 3, 2, c.x, c.z, 6, c.r * 0.8, ok, 3);
    tryPut(bagsG, 4.4, 1.2, c.x, c.z, 6, c.r * 0.8, ok, 3);
    for (let i = 0; i < 2; i++) { const a = rnd() * 6.28, x = c.x + Math.sin(a) * 9, z = c.z + Math.cos(a) * 9; put(barrelG, x, z, 1, 1, 0); SMOKE_SRC.push({ x, z, y: heightAt(x, z) + 1.1, t: rnd(), barrel: true }); }
  }
  // the rest of the valley: abandoned kit and old observation posts out in the grass
  const far = (x, z) => clearOf(x, z) && dist2(x, z, HQ_POS.x, HQ_POS.z) > 70 * 70;
  tryPut(CONT[0], 12, 2.5, 0, 0, 60, MAP_HALF, far, 6); tryPut(CONT[1], 12, 2.5, 0, 0, 60, MAP_HALF, far, 4); tryPut(CONT[3], 12, 2.5, 0, 0, 60, MAP_HALF, far, 4);
  tryPut(truckG, 2.6, 7.8, 0, 0, 60, MAP_HALF, far, 5);
  tryPut(crateG, 3, 2, 0, 0, 40, MAP_HALF, far, 26);
  tryPut(netG, 5, 4, 0, 0, 60, MAP_HALF, far, 7);
  tryPut(bagsG, 4.4, 1.2, 0, 0, 50, MAP_HALF, far, 14);
  tryPut(jerseyG, 3.6, 0.8, 0, 0, 50, MAP_HALF, far, 12);
  tryPut(hvacG, 5, 4, 0, 0, 80, MAP_HALF, far, 3);
  for (const [geo, L] of lists) {
    const im = new THREE.InstancedMesh(geo, VC, L.length); im.castShadow = true; im.receiveShadow = true;
    L.forEach(([x, y, z, a], i) => { partM(_m1, x, y, z, 0, a, 0); im.setMatrixAt(i, _m1); });
    scene.add(im);
  }
}
// persistent smoke columns from wrecks + drifting ash / embers near the camera
function updateAmbient(dt) {
  GRASS.wind.value += dt;
  for (const s of SMOKE_SRC) {
    if (dist2(s.x, s.z, CAM.x, CAM.z) > 240 * 240) continue;
    s.t += dt * (QUALITY.level >= 2 ? 3 : 1.5);
    while (s.t > 1) {
      s.t -= 1;
      SMOKE.spawn(s.x + rand(-0.3, 0.3), s.y + 0.3, s.z + rand(-0.3, 0.3), rand(-0.2, 0.4), rand(1.2, 2.2), rand(-0.3, 0.3), rand(2, 3.5), rand(0.6, 1.2), rand(3, 5), COL.smokeD, COL.smoke, 0.35, -0.05, 0.08);
      if (Math.random() < 0.8) FX.spawn(s.x + rand(-0.3, 0.3), s.y, s.z + rand(-0.3, 0.3), rand(-0.3, 0.3), rand(1.5, 3.5), rand(-0.3, 0.3), rand(0.6, 1.2), rand(0.25, 0.45), 0.15, COL.fire, COL.fire2, 0.9);
    }
  }
  // night air: fireflies low over the grass, moths round the lamps, dust motes, wisps of ground mist
  const n = QUALITY.level >= 2 ? 4 : 2, R = CAM.dist * 1.1;
  for (let i = 0; i < n; i++) {
    const x = CAM.x + rand(-R, R), z = CAM.z + rand(-R * 0.8, R * 0.6), gy = heightAt(x, z);
    const r = Math.random();
    if (r < 0.45) FX.spawn(x, gy + rand(0.4, 3), z, rand(-0.6, 0.6), rand(-0.15, 0.35), rand(-0.6, 0.6), rand(2, 4.5), rand(0.18, 0.3), 0.1, COL.firefly, COL.firefly2, 0.95);
    else if (r < 0.62) FX.spawn(x, gy + rand(1, 8), z, rand(0.2, 0.8), rand(-0.1, 0.1), rand(-0.3, 0.3), rand(4, 7), 0.12, 0.08, COL.mote, COL.mist, 0.5);
    else if (r < 0.8) SMOKE.spawn(x, gy + rand(0.3, 1.8), z, rand(0.3, 1.0), rand(-0.05, 0.06), rand(-0.3, 0.3), rand(7, 11), rand(5, 8), rand(8, 12), COL.mist, COL.mist2, 0.14, -0.01, 0.02);
  }
  for (let k = 0; k < (QUALITY.level >= 2 ? 2 : 1); k++) {
    const L = LIGHT_POOLS[Math.floor(Math.random() * LIGHT_POOLS.length)];
    if (!L || dist2(L.x, L.z, CAM.x, CAM.z) > R * R * 1.5 || Math.random() < 0.4) continue;
    const a = rand(0, 6.28), y = heightAt(L.x, L.z) + rand(6.5, 9);
    FX.spawn(L.x + Math.sin(a) * 1.2, y, L.z + Math.cos(a) * 1.2, Math.cos(a) * 1.8, rand(-0.6, 0.6), -Math.sin(a) * 1.8, rand(0.8, 1.6), 0.16, 0.08, COL.moth, COL.mote, 0.9);
  }
}

// ---------- re-skin the hive site for the Ascendancy: plated metal floor, hex plates, energy conduits, light posts ----------
function techifyHiveGround() {
  // restore plain regolith under the site (no purple creep)
  const col = terrainMesh.geometry.attributes.color;
  for (let i = 0; i < col.count; i++) if (GROUND.k[i] > 0) col.setXYZ(i, GROUND.base[i * 3], GROUND.base[i * 3 + 1], GROUND.base[i * 3 + 2]);
  col.needsUpdate = true;
  // octagonal metal platform that follows the terrain: panel texture + gold trim + glowing channels, alpha-masked edge
  const tex = (draw, size = 512) => { const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size); const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t; };
  const panel = tex((g, S) => {
    g.fillStyle = '#2a2c30'; g.fillRect(0, 0, S, S);
    const n = 4, w = S / n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const v = 58 + ((x * 7 + y * 13) % 5) * 5;
      g.fillStyle = `rgb(${v - 8},${v - 6},${v - 2})`; g.fillRect(x * w + 3, y * w + 3, w - 6, w - 6);
      g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(x * w + 3, y * w + 3, w - 6, 3);
      g.fillStyle = '#1e1c2a'; for (const [cx, cy] of [[10, 10], [w - 10, 10], [10, w - 10], [w - 10, w - 10]]) { g.beginPath(); g.arc(x * w + cx, y * w + cy, 3, 0, 7); g.fill(); }
    }
    g.strokeStyle = '#191724'; g.lineWidth = 6;
    for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * w, 0); g.lineTo(i * w, S); g.stroke(); g.beginPath(); g.moveTo(0, i * w); g.lineTo(S, i * w); g.stroke(); }
  });
  panel.wrapS = panel.wrapT = THREE.RepeatWrapping; panel.repeat.set(14, 14); panel.colorSpace = THREE.SRGBColorSpace;
  const R = 52, size = R * 2 + 10;
  // trim + channels painted in platform space (one texture over the whole octagon)
  const deco = (glow) => tex((g, S) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
    const c = S / 2, k = S / size, oct = (r) => { g.beginPath(); for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI * 2 + Math.PI / 8; g.lineTo(c + Math.cos(a) * r * k, c + Math.sin(a) * r * k); } };
    g.lineWidth = glow ? 2.5 : 8;
    g.strokeStyle = glow ? '#5fd8ff' : '#fff';
    if (glow) { for (const r of [17, 33]) { oct(r); g.stroke(); } for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + Math.PI / 8; g.beginPath(); g.moveTo(c + Math.cos(a) * 17 * k, c + Math.sin(a) * 17 * k); g.lineTo(c + Math.cos(a) * (R - 6) * k, c + Math.sin(a) * (R - 6) * k); g.stroke(); } }
    else { oct(R - 2.5); g.stroke(); oct(25); g.stroke(); }
  }, 1024);
  const alpha = tex((g, S) => { g.fillStyle = '#000'; g.fillRect(0, 0, S, S); const c = S / 2, k = S / size; g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI * 2 + Math.PI / 8; g.lineTo(c + Math.cos(a) * R * k, c + Math.sin(a) * R * k); } g.fill(); }, 1024);
  const geo = new THREE.PlaneGeometry(size, size, 80, 80); geo.rotateX(-Math.PI / 2);
  { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) + HIVE_POS.x, z = p.getZ(i) + HIVE_POS.z; p.setY(i, heightAt(x, z) + 0.18); } geo.computeVertexNormals(); }
  const trimTex = deco(false), glowTex = deco(true);
  const mat = new THREE.MeshStandardMaterial({ map: panel, roughness: 0.42, metalness: 0.65, alphaMap: alpha, alphaTest: 0.5, emissive: 0x5fd8ff, emissiveMap: glowTex, emissiveIntensity: 0.55,
    polygonOffset: true, polygonOffsetFactor: -2 });
  // gold trim: blend a gold tint wherever the trim texture is white
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.trimMap = { value: trimTex };
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D trimMap;')
      .replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.95,.62,.22), texture2D(trimMap, vAlphaMapUv).r);');
  };
  const plat = new THREE.Mesh(geo, mat); plat.position.set(HIVE_POS.x, 0, HIVE_POS.z); plat.receiveShadow = true;
  scene.add(plat);
  // hide the bio props on the site
  const zero = new THREE.Matrix4().makeScale(0, 0, 0), m = new THREE.Matrix4(), p = new THREE.Vector3();
  for (const h of GROUND.hiveProps) {
    for (let i = 0; i < h.im.count; i++) { h.im.getMatrixAt(i, m); p.setFromMatrixPosition(m); if (h.near(p.x, p.z)) h.im.setMatrixAt(i, zero); }
    h.im.instanceMatrix.needsUpdate = true;
  }
  // perimeter light posts
  const postG = mergeG([new THREE.CylinderGeometry(0.18, 0.28, 3.4, 6).translate(0, 1.7, 0), new THREE.OctahedronGeometry(0.35).translate(0, 3.7, 0)]);
  const imP = new THREE.InstancedMesh(postG, stdMat(0x2a2d33, 0.4, 0.6), 24), imL = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.36), glowMat(0xff2a4a, 2), 24);
  imP.castShadow = true;
  for (let i = 0; i < 24; i++) {
    const a = i / 24 * Math.PI * 2, x = HIVE_POS.x + Math.sin(a) * 54, z = HIVE_POS.z + Math.cos(a) * 54;
    partM(_m1, x, heightAt(x, z), z); imP.setMatrixAt(i, _m1);
    partM(_m1, x, heightAt(x, z) + 3.7, z); imL.setMatrixAt(i, _m1);
  }
  scene.add(imP, imL);
  SITES.objs.push(plat, imP, imL);
}
