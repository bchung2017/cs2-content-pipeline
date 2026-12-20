// The long Rouse film (scripts/rouse_long.md), from 0:15 on; the cold open is the published 15 s film, joined on in
// rouse_long_audio.py mix. Infographic sets (a lamp, cross-sections, the valley, the well, the hotel, the will, the
// county), cut on the narration's word timings in rouse_long_timeline.json. Built after drama.js, with white low-poly
// figures (long_kit.js). No view is held longer than about five seconds: longer shots are split into camera variants.
// Everything is a pure function of film time.
import * as THREE from 'three';
import { drawCaptions } from './captions.js';
import { buildShot as well, blobSet, facetedBlob, rng, derrick } from './rouse_fire.js';
import { buildShot as barrelStacks } from './barrel_stacks.js';
import { loadFigures } from './actor.js';
import { crowd, person, scatter, GEO, forest, clutter, birds, puffs, clouds, roller } from './long_kit.js';

export const FPS = 30;
const CAPTION_Y = 0.68;   // every shot keeps its subject above this line
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
const pulse = (t, a, b, edge = 0.3) => smooth((t - a) / edge) * (1 - smooth((t - b) / edge));
const flat = (color) => new THREE.MeshLambertMaterial({ color, flatShading: true });
const basic = (color) => new THREE.MeshBasicMaterial({ color });
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const INK = 0x0b0908, CREAM = '#fffaf0', GOLD = '#ffd23f', RED = '#ff5a36', OUTLINE = '#15101c';
const FOV = 38, TAN = Math.tan((FOV / 2) * Math.PI / 180);

function box(parent, material, w, h, d, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
function view(aspect, far = 3000) { return new THREE.PerspectiveCamera(FOV, aspect, 0.1, far); }
// Camera at distance d from target, from direction (yaw, pitch); the target sits `rise` of the half-height above centre,
// so subjects land high in the frame, clear of the captions.
let LAST = null;   // the last orbit, so the film can re-frame the same subject from another angle
function orbit(camera, target, d, yaw, pitch, rise = 0.3) {
  LAST = { target: target.clone(), d, yaw, pitch, rise };
  const c = Math.cos(pitch);
  camera.position.set(target.x + d * c * Math.sin(yaw), target.y + d * Math.sin(pitch), target.z + d * c * Math.cos(yaw));
  camera.lookAt(target);
  camera.updateMatrixWorld();
  const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
  camera.lookAt(target.clone().addScaledVector(up, -rise * d * TAN));
}

function glowTexture(inner = 'rgba(255,214,140,1)', mid = 'rgba(255,160,70,0.45)') {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d'), grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, inner); grad.addColorStop(0.25, mid); grad.addColorStop(1, 'rgba(255,120,30,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
function glow(scene, at, size) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  s.position.copy(at); s.scale.setScalar(size);
  scene.add(s);
  return s;
}

// ---- Text. Labels in the scene keep a fixed size on screen; cards and counters are drawn flat over the picture.
function setFont(g, px, weight) { g.font = `${weight} ${px}px Montserrat, sans-serif`; }
function outlined(g, s, x, y, px, fill, weight = 700) {
  setFont(g, px, weight);
  g.lineJoin = 'round'; g.lineWidth = px * 0.17; g.strokeStyle = OUTLINE;
  g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = px * 0.18; g.shadowOffsetY = px * 0.07;
  g.strokeText(s, x, y);
  g.shadowColor = 'transparent';
  g.fillStyle = fill; g.fillText(s, x, y);
}
// rows: [[text, colour, size factor, weight], ...]; h: label height as a fraction of the screen height.
function tag(scene, rows, h = 0.05, cy = 0) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 256;
  const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.center.set(0.5, cy);
  s.renderOrder = 10;
  scene.add(s);
  let shown = '';
  s.set = (list) => {
    const key = JSON.stringify(list);
    if (key === shown) return;
    shown = key;
    g.clearRect(0, 0, 1024, 256);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const n = list.length, line = 256 / n;
    list.forEach(([text, color = CREAM, f = 1, weight = 700], i) => {
      let px = Math.min(line * 0.78, 110) * f;
      setFont(g, px, weight);
      const w = g.measureText(text).width;
      if (w > 940) px *= 940 / w;
      outlined(g, text, 512, line * (i + 0.55), px, color, weight);
    });
    tex.needsUpdate = true;
  };
  s.set(rows);
  s.h = h;
  return s;
}
function fit(tags, camera) {
  for (const s of tags) {
    if (!s.visible) continue;
    const d = camera.position.distanceTo(s.getWorldPosition(new THREE.Vector3()));
    const hh = s.h * 2 * d * TAN;
    s.scale.set(hh * 4, hh, 1);
  }
}

// Flat graphics: positions in fractions of the frame.
function text2d(g, s, x, y, px, color = CREAM, weight = 700, align = 'center') {
  g.save(); g.textAlign = align; g.textBaseline = 'middle';
  outlined(g, s, x, y, px, color, weight);
  g.restore();
}
function panel(g, x, y, w, h, alpha) {
  g.save();
  g.globalAlpha *= 0.78 * alpha;
  g.fillStyle = '#120d16';
  g.beginPath(); g.roundRect(x, y, w, h, 26); g.fill();
  g.restore();
}
// A card of rows ([text, colour, px, weight]) centred at (cx, cy); rows may come in one by one (`shown` rows).
function card(g, W, H, cx, cy, rows, alpha, shown = rows.length) {
  if (alpha <= 0) return;
  let h = 40;
  for (const r of rows) h += (r[2] || 56) * 1.35;
  const w = W * 0.84;
  g.save(); g.globalAlpha = alpha;
  panel(g, W * cx - w / 2, H * cy - h / 2, w, h, 1);
  let y = H * cy - h / 2 + 20;
  rows.forEach(([text, color = CREAM, px = 56, weight = 700], i) => {
    const k = clamp01(shown - i);
    y += px * 1.35 / 2;
    if (k > 0) {
      g.save(); g.globalAlpha = alpha * k;
      text2d(g, text, W * cx, y + (1 - k) * 14, px, color, weight);
      g.restore();
    }
    y += px * 1.35 / 2;
  });
  g.restore();
}
const fmt = (n) => Math.round(n).toLocaleString('en-US');

// ---- 1. The lamp, and four fuels with their prices.
function lampSet(aspect, gltf) {
  const scene = new THREE.Scene(), camera = view(aspect);
  scene.background = new THREE.Color(0x0a0709);
  const desk = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), flat(0x5e3c22));
  desk.rotation.x = -Math.PI / 2;
  scene.add(desk);
  for (let x = -14; x < 15; x += 1.4) box(scene, flat(0x4a2f1a), 0.03, 0.003, 30, x, 0.002, 0);
  box(scene, flat(0x3a2a20), 30, 12, 0.2, 0, 6, -6);
  scene.add(new THREE.HemisphereLight(0x8a7a8a, 0x2a1c12, 0.35));
  // The lamp: foot, glass font, burner, chimney, flame.
  const lamp = new THREE.Group();
  const brass = flat(0xb08a3a), glass = new THREE.MeshLambertMaterial({ color: 0xd8c27a, transparent: true, opacity: 0.55 });
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.6, 0.25, 10), brass); foot.position.y = 0.12;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 0.7, 8), brass); stem.position.y = 0.6;
  const font = new THREE.Mesh(new THREE.SphereGeometry(0.62, 10, 7), glass); font.position.y = 1.25; font.scale.y = 0.75;
  const fuel = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 7, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55), flat(0x8a5a18)); fuel.position.y = 1.2; fuel.scale.y = 0.75;
  const burner = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.3, 8), brass); burner.position.y = 1.82;
  const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 1.5, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff0d0, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }));
  chimney.position.y = 2.7;
  const flame = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 0), basic(0xffe2a0)); flame.position.y = 2.2; flame.scale.y = 1.8;
  lamp.add(foot, stem, font, fuel, burner, chimney, flame);
  scene.add(lamp);
  const halo = glow(scene, V(0, 2.25, 0), 3.2);
  const light = new THREE.PointLight(0xffb060, 10, 0, 1.5);
  light.position.set(0.3, 2.4, 0.8);
  scene.add(light);
  // The fuels, left to right: whale oil, camphene, coal oil, and the oil from the ground.
  const X = [-1.5, 1.5, -1.6, 1.6], Z = [-1.8, -1.8, 1.2, 1.2];
  const jar = new THREE.Group();
  jar.add(box(new THREE.Group(), flat(0x6a6c58), 1, 1, 1, 0, 0, 0));
  const vessels = [
    (() => { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.6, 1.6, 10), new THREE.MeshLambertMaterial({ color: 0xe8d9a0, transparent: true, opacity: 0.8 })); b.position.y = 0.8; const n = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 0.4, 8), flat(0xc8b880)); n.position.y = 1.8; g.add(b, n); return g; })(),
    (() => { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.45, 1.5, 8), new THREE.MeshLambertMaterial({ color: 0x9ab8c8, transparent: true, opacity: 0.7 })); b.position.y = 0.75; const n = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 0.6, 8), flat(0x7898a8)); n.position.y = 1.8; g.add(b, n); return g; })(),
    (() => { const g = new THREE.Group(); box(g, flat(0x5a5a5e), 1.0, 1.4, 0.7, 0, 0.7, 0); const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.6, 6), flat(0x5a5a5e)); sp.position.set(0.3, 1.55, 0); sp.rotation.z = -0.5; g.add(sp); return g; })(),
    (() => { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 1.5, 12), flat(0x7a4e26)); b.position.y = 0.75; g.add(b); for (const y of [0.2, 1.3]) { const h = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.64, 0.08, 12), flat(0x2a2420)); h.position.y = y; g.add(h); } return g; })(),
  ];
  vessels.forEach((v, i) => { v.position.set(X[i], 0, Z[i]); scene.add(v); });
  const tags = [
    tag(scene, [['Whale oil'], ['$1.30-2.50', GOLD, 1.2, 900]], 0.06),
    tag(scene, [['Camphene'], ['50¢', GOLD, 1.2, 900]], 0.06),
    tag(scene, [['Coal oil'], ['50¢', GOLD, 1.2, 900]], 0.06),
    tag(scene, [['Rock oil'], ['50¢', GOLD, 1.2, 900]], 0.06),
  ];
  tags.forEach((t, i) => t.position.set(X[i], 2.3, Z[i]));
  // Someone reading by it, across the table (the table top hides the chair), a shelf and a night window behind.
  const reader = person(gltf, scene, { hat: 0, scale: 7.5 });
  const book = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.22, 0.16), flat(0x7a2a1e));
  reader.attach('hand_r', book, 0.02, -0.05, 0.1);
  box(scene, flat(0x4a3020), 8, 0.25, 1.2, -7, 7.5, -5.3);
  const rand = rng(1850);
  for (let i = 0; i < 14; i++) box(scene, flat([0x6a2a1e, 0x2a3a5a, 0x5a5a2a, 0x7a6a4a][i % 4]), 0.35, 0.9 + rand() * 0.5, 0.8, -10.5 + i * 0.5, 8.1, -5.3);
  for (let i = 0; i < 5; i++) { const j = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.8, 8), flat(0x8a7a5a)); j.position.set(-5 + i * 0.75, 8.0, -5.2); scene.add(j); }
  box(scene, basic(0x1a2440), 3.2, 4, 0.1, 7, 7, -5.85);
  for (const [w, h, x, y] of [[3.4, 0.2, 7, 9.05], [3.4, 0.2, 7, 4.95], [0.2, 4.2, 5.3, 7], [0.2, 4.2, 8.7, 7], [0.12, 4, 7, 7]]) box(scene, flat(0x3a2414), w, h, 0.15, x, y, -5.8);
  const moon = new THREE.Mesh(new THREE.CircleGeometry(0.35, 12), basic(0xe8e4d0)); moon.position.set(7.8, 8.2, -5.84); scene.add(moon);

  return {
    scene, camera,
    update(T, key, u, dur, o) {
      const f = 1 + 0.06 * Math.sin(T * 23) + 0.04 * Math.sin(T * 41 + 2);
      light.intensity = 10 * f; halo.scale.setScalar(3.2 * f); flame.scale.set(1, 1.8 * f, 1);
      vessels[3].visible = T >= o.rock - 0.4;
      vessels[3].scale.setScalar(smooth((T - o.rock + 0.4) / 0.5) || 0.001);
      const show = [o.whale, o.camphene, o.coal, o.rockPrice];
      tags.forEach((t, i) => { t.visible = T >= show[i]; t.material.opacity = smooth((T - show[i]) / 0.3); });
      tags[3].set(T >= o.rockPrice ? [['Rock oil'], ['50¢', GOLD, 1.2, 900]] : [['Rock oil']]);
      tags[3].visible = T >= o.rock;
      reader.at(0, -5.85, -4.0, 0).pose('Sitting_Idle_Loop', T * 0.6).reach('r', V(0.6, 1.2, -2.6), 0.5);
      const push = smooth(u / dur);
      if (key === 'close') orbit(camera, V(0, 1.6, 0), lerp(8.5, 7, push), 0.25, 0.2, 0.3);
      else if (key === 'reader') orbit(camera, V(0, 2.6, -2.2), lerp(11, 10, push), -0.3, 0.12, 0.3);
      else orbit(camera, V(0, 1.2, 0), lerp(17, 15.5, push), 0.05 * Math.sin(u * 0.2), 0.55, 0.3);
      fit(tags, camera);
    },
  };
}

// ---- 2. Cross-section of the ground at a well. 1 unit = 2 feet. Drake's oil at 69.5 ft; a deeper sand full of gas.
function sectionSet(aspect, cue, gltf) {
  const scene = new THREE.Scene(), camera = view(aspect);
  scene.background = new THREE.Color(0x221a2a);
  scene.add(new THREE.HemisphereLight(0xc0c4e0, 0x3a2a1c, 2.2));
  const sun = new THREE.DirectionalLight(0xffe0b0, 1.2); sun.position.set(20, 40, 30); scene.add(sun);
  const rand = rng(69);
  const DRAKE = 34.75, DEEP = 80;
  const layers = [[0, -3, 0x5a4330], [-3, -14, 0x7a5a3a], [-14, -31, 0x4b4450], [-31, -37.5, 0x3a2a1c], [-37.5, -74, 0x544c58], [-74, -86, 0x2c2018], [-86, -110, 0x3d3640]];
  for (const [a, b, c] of layers) {
    box(scene, basic(c), 140, a - b, 8, 0, (a + b) / 2, -4);
    for (let i = 0; i < 4; i++) box(scene, basic(new THREE.Color(c).multiplyScalar(1.18).getHex()), 140, 0.25, 0.02, 0, lerp(a, b, 0.2 + 0.2 * i + rand() * 0.1), 0.01);
  }
  box(scene, flat(0x4a5a2e), 140, 0.4, 8, 0, 0.2, -4);
  const surface = new THREE.Mesh(new THREE.PlaneGeometry(400, 300), flat(0x3e4a28));
  surface.rotation.x = -Math.PI / 2; surface.position.set(0, 0.39, -154);
  scene.add(surface);
  const rig = derrick(); rig.scale.setScalar(0.5); rig.position.set(0, 0.4, -2.5); scene.add(rig);
  box(scene, flat(0x5d4329), 3, 2, 2.4, -5.5, 1.4, -3.5);
  // The pump: a handle rocking on a post.
  const post = box(scene, flat(0x3a2a20), 0.25, 1.4, 0.25, 1.4, 1.1, 0.4);
  const lever = new THREE.Group(); lever.position.set(1.4, 1.8, 0.4); scene.add(lever);
  box(lever, flat(0x6a4a2a), 2.6, 0.16, 0.16, 0.6, 0, 0);
  const tub = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 1, 10), flat(0x7a4e26)); tub.position.set(3.6, 0.9, 0.6); scene.add(tub);
  // The hole, the oil in it, and the oil thrown out of the top when it flows.
  const hole = box(scene, basic(0x0b0909), 0.9, 1, 0.1, 0, 0, 0.06);
  const oil = box(scene, basic(0x1d1208), 0.5, 1, 0.12, 0, 0, 0.1);
  const geo = facetedBlob(rand, 0);
  // Bubbles: gas dissolved in the oil sands. Few and still in Drake's sand; many in the deep one.
  const bubbles = Array.from({ length: 230 }, (_, i) => {
    const deep = i >= 50;
    return { deep, x: (rand() - 0.5) * (deep ? 120 : 70), y: deep ? -75.5 - rand() * 9 : -32 - rand() * 4.6, size: 0.22 + rand() * 0.25, off: rand() * 4, wob: rand() * 6 };
  });
  const updateBubbles = blobSet(scene, bubbles.length, geo, (i, t, o) => {
    const p = bubbles[i];
    const k = p.deep ? smooth((t - cue.open) / 2.5) : 0;
    const pull = p.deep ? k * clamp01(1 - Math.abs(p.x) / 30) : 0;
    o.pos.set(p.x * (1 - 0.3 * pull) + 0.15 * Math.sin(t * 2 + p.wob), p.y + 0.2 * Math.sin(t * 1.3 + p.wob) + pull * 2, 0.4);
    o.scale = p.size * (p.deep ? 2 : 1.4) * (1 + 1.4 * k);
    o.color.setRGB(0.86, 0.92, 0.8);
  });
  // Gas rising up the hole with the oil once the deep sand is opened, and the oil spilling over at the top.
  const riser = Array.from({ length: 40 }, () => ({ off: rand() * 3, size: 0.2 + rand() * 0.2, dx: (rand() - 0.5) * 0.3 }));
  const updateRiser = blobSet(scene, riser.length, geo, (i, t, o) => {
    const u = t - cue.open - 1.2;
    if (u < 0) return;
    const p = riser[i], age = (u + p.off) % 3;
    o.pos.set(p.dx, -DEEP + age * (DEEP / 3), 0.5);
    o.scale = 2 * p.size * (1 + age * 0.6);
    o.color.setRGB(0.86, 0.92, 0.8);
  });
  const spray = Array.from({ length: 60 }, () => { const a = rand() * 6.28, s = 0.3 + rand() * 1.4; return { vx: Math.cos(a) * s, vz: Math.sin(a) * s * 0.3, vy: 6 + rand() * 3, off: rand() * 1.6, size: 0.18 + rand() * 0.2 }; });
  const updateSpray = blobSet(scene, spray.length, geo, (i, t, o) => {
    const u = t - cue.open - 2.4;
    if (u < 0) return;
    const p = spray[i], age = (u + p.off) % 1.6, y = 6 + p.vy * age - 4.9 * age * age;
    if (y < 0.4) return;
    o.pos.set(p.vx * age * 2, y, 0.5 + p.vz * age);
    o.scale = p.size;
    o.color.setRGB(0.05, 0.035, 0.03);
  });
  // Gas spreading over the ground from the hole: drawn faintly, then fading to nothing.
  const fog = Array.from({ length: 40 }, () => ({ a: rand() * 6.28, reach: 6 + rand() * 26, y: 0.9 + rand() * 1.2, size: 0.8 + rand() * 1.0 }));
  const updateFog = blobSet(scene, fog.length, facetedBlob(rand, 1), (i, t, o) => {
    const u = t - cue.gas;
    if (u < 0) return;
    const p = fog[i], k = clamp01(u / 6);
    o.pos.set(Math.cos(p.a) * (1 + p.reach * Math.sqrt(k)), p.y, -2 - Math.abs(Math.sin(p.a)) * p.reach * Math.sqrt(k));
    o.scale = p.size * (0.4 + k) * (1 - smooth((t - cue.unseen) / 2.5));
    o.color.setRGB(0.85, 0.9, 0.78);
  }, { transparent: true, opacity: 0.25, depthWrite: false });

  forest(scene, 90, (r) => { const x = (r() - 0.5) * 160, z = -8 - r() * 90; return Math.abs(x) < 10 && z > -20 ? null : [x, z]; }, { size: [4, 9], seed: 59 });
  const surfaceGroup = new THREE.Group(); surfaceGroup.position.y = 0.4; scene.add(surfaceGroup);
  clutter(surfaceGroup, (r) => [(r() - 0.5) * 120, -0.5 - r() * 40], { rocks: 40, tufts: 260, bushes: 20, scale: 1.4, seed: 60 });
  const crew = crowd(gltf, surfaceGroup, [
    { pose: (T, a) => a.at(3.3, 0, 0.6, -Math.PI / 2).pose('Push_Loop', T), scale: 1.64 },
    { at: [-3, -1.5], turn: 0.4, clip: 'Idle_Talking_Loop', scale: 1.64 },
    { at: [-4.6, -1.2], turn: -0.6, clip: 'Idle_Loop', phase: 1.3, scale: 1.64, hat: 0.2 },
  ]);
  const depthTag = tag(scene, [['69½ feet', GOLD, 1, 900]], 0.05, 0.5);
  const tags = [depthTag];
  return {
    scene, camera,
    update(T, key, u, dur) {
      const d1 = DRAKE * smooth((T - cue.drill[0]) / (cue.drill[1] - cue.drill[0]));
      const d2 = (DEEP - DRAKE) * smooth((T - cue.deep[0]) / (cue.deep[1] - cue.deep[0]));
      const depth = Math.max(0.01, d1 + d2);
      hole.scale.y = depth; hole.position.y = -depth / 2 + 0.4;
      // Oil in the hole: up to its own level in Drake's sand; to the top once the deep sand flows.
      const flowing = smooth((T - cue.open - 1) / 2.2);
      const bottom = -depth, top = d2 > 0.5 ? lerp(-31, 0.4, flowing) : d1 > 33 ? -31 : bottom;
      oil.visible = top > bottom + 0.1;
      oil.scale.y = Math.max(0.01, top - bottom); oil.position.y = (top + bottom) / 2;
      const pumping = T > cue.pump && T < cue.deep[0];
      lever.rotation.z = pumping ? 0.25 * Math.sin((T - cue.pump) * 3.2) : 0;
      updateBubbles(T); updateRiser(T); updateSpray(T); updateFog(T); crew(T);
      depthTag.visible = key === 'drake' && T > cue.drill[1] - 0.3;
      depthTag.position.set(9, -DRAKE, 0.5);
      const push = smooth(u / dur);
      if (key === 'surface') orbit(camera, V(0, -12, 0), lerp(80, 72, push), 0, 0.1, 0.3);
      else if (key === 'drake' || key === 'pump') orbit(camera, V(0, -17, 0), lerp(162, 156, push), 0.05, 0.06, 0.3);
      else if (key === 'fizz') orbit(camera, V(0, -80, 0), lerp(40, 34, push), 0, 0, 0.3);
      else if (key === 'deep') orbit(camera, V(0, -66, 0), lerp(264, 256, push), 0, 0.04, 0);
      else orbit(camera, V(0, 0, -16), lerp(74, 68, push), 0.1, 0.7, 0.3);   // gas
      fit(tags, camera);
    },
  };
}

// ---- 3. Oil Creek from above: the valley, the creek, trees giving way to derricks, a boiler at every derrick.
function valleySet(aspect, cue, gltf) {
  const scene = new THREE.Scene(), camera = view(aspect, 5000);
  const rand = rng(1860);
  scene.background = new THREE.Color(0x8fa0b4);
  scene.fog = new THREE.Fog(0x8fa0b4, 300, 1400);
  scene.add(new THREE.HemisphereLight(0xdfe6f0, 0x4a4030, 2.4));
  const sun = new THREE.DirectionalLight(0xfff0d8, 1.4); sun.position.set(-60, 120, 80); scene.add(sun);
  const LEN = 900;   // the valley runs from z = 40 to z = 40 - LEN
  const creekX = (z) => 14 * Math.sin(z * 0.012) + 6 * Math.sin(z * 0.031 + 1);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(140, LEN + 400), flat(0x5f6a3a));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, 40 - LEN / 2);
  scene.add(floor);
  // Ridges either side.
  const ridge = flat(0x3e4a2c);
  for (const side of [-1, 1]) for (let z = 80; z > -LEN - 120; z -= 34) {
    const h = 40 + rand() * 30;
    const m = new THREE.Mesh(new THREE.ConeGeometry(45 + rand() * 20, h, 5, 1), ridge);
    m.position.set(side * (78 + rand() * 18), h / 2 - 4, z);
    m.rotation.y = rand() * 3;
    scene.add(m);
  }
  // The creek as a ribbon; its colour runs dark from upstream when oil gets into it.
  const pts = [], idx = [], cols = [];
  for (let i = 0, z = 120; z >= -LEN - 200; z -= 4, i++) {
    pts.push(creekX(z) - 2.4, 0.05, z, creekX(z) + 2.4, 0.05, z);
    cols.push(0, 0, 0, 0, 0, 0);
    if (i) idx.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i);
  }
  const ribbon = new THREE.BufferGeometry();
  ribbon.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  ribbon.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  ribbon.setIndex(idx);
  const creek = new THREE.Mesh(ribbon, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  scene.add(creek);
  const water = new THREE.Color(0x6e93ae), slick = new THREE.Color(0x15110e), cc = new THREE.Color();
  // Spots along the valley floor: derricks in order of drilling, trees in the rest.
  const spot = () => { const z = 40 - rand() * LEN, side = rand() < 0.5 ? -1 : 1; return V(creekX(z) + side * (5 + Math.pow(rand(), 1.6) * 48), 0, z); };
  const N = 800, TREES = 900;
  const wells = Array.from({ length: N }, spot).map((p, i) => ({ p, scale: 0.8 + rand() * 0.4 }));
  wells.sort((a, b) => b.p.z - a.p.z + (rand() - 0.5) * 500);   // drilled roughly downstream from Drake's well
  const derrickGeo = new THREE.ConeGeometry(2.2, 13, 4, 1); derrickGeo.translate(0, 6.5, 0);
  const derricks = new THREE.InstancedMesh(derrickGeo, flat(0xd8b07a), N);
  const boilerGeo = new THREE.BoxGeometry(1.4, 1.4, 1.4); boilerGeo.translate(0, 0.8, 0);
  const boilers = new THREE.InstancedMesh(boilerGeo, basic(0xff8a2a), N);
  const treeGeo = new THREE.ConeGeometry(2.2, 8, 6, 1); treeGeo.translate(0, 4, 0);
  const trees = new THREE.InstancedMesh(treeGeo, flat(0x2f5a2a), TREES);
  const treeSpots = Array.from({ length: TREES }, () => ({ p: spot(), s: 0.7 + rand() * 0.7, order: rand() }));
  for (const m of [derricks, boilers, trees]) { m.frustumCulled = false; scene.add(m); }
  const dummy = new THREE.Object3D();
  const flares = Array.from({ length: 6 }, (_, i) => ({ w: 40 + i * 113, off: i * 1.7 }));
  const fireGeo = facetedBlob(rand, 0);
  const updateFlares = blobSet(scene, 6 * 8, fireGeo, (i, t, o) => {
    if (t < cue.fires) return;
    const f = flares[Math.floor(i / 8)], k = i % 8, age = (t - cue.fires + f.off + k * 0.2) % 1.6;
    const p = wells[f.w].p;
    o.pos.set(p.x + Math.sin(k * 2) * 2, 3 + age * 18, p.z + Math.cos(k * 3) * 2);
    o.scale = 4.5 * (1 - age / 1.6) * smooth((t - cue.fires - f.off * 0.6) / 0.4);
    o.color.setRGB(1, 0.4 + 0.4 * (1 - age / 1.6), 0.08);
  });
  // Smoke from the first boilers' stacks, clouds and birds.
  const updateSmoke = puffs(scene, wells.slice(0, 60).map((w) => [w.p.x + 2.4, 3, w.p.z]), { per: 3, rise: 5, size: 2.2, life: 4, seed: 61, shade: [0.45, 0.43, 0.44] });
  const updateClouds = clouds(scene, 18, { y: 330, span: 900, z: [-900, 100], seed: 62 });
  const updateBirds = birds(scene, 14, V(0, 0, -100), 80, 60, 63);
  // The street: a stretch of creek bank at ground level, near z = -120: real derricks, engine houses, a plank road,
  // men at work and on the road, wagons, barrels everywhere.
  const Z0 = -120, roadX = (z) => creekX(z) + 9;
  const street = new THREE.Group(); scene.add(street);
  const plank = flat(0x7a5a3a);
  for (let z = Z0 + 60; z > Z0 - 60; z -= 1.2) box(street, plank, 4, 0.08, 1.1, roadX(z), 0.04, z);
  const near = [];
  for (let i = 0; i < 10; i++) {
    const z = Z0 + 45 - i * 10 + (i % 2) * 3, side = i % 2 ? 1 : -1, x = side > 0 ? roadX(z) + 8 + (i % 3) * 3 : creekX(z) + side * (6 + (i % 3) * 2);
    const d = derrick(); d.scale.setScalar(0.9); d.position.set(x, 0, z); street.add(d);
    box(street, flat(0x5d4329), 3.4, 2.6, 2.8, x + side * 4.2, 1.3, z - 2);
    near.push([x + side * 4.2 + 1.2, 4.2, z - 2.6]);
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 2.4, 6), flat(0x2a2420)); stack.position.set(x + side * 4.2 + 1.2, 3.2, z - 2.6); street.add(stack);
  }
  const updateStreetSmoke = puffs(street, near, { per: 6, rise: 2.2, size: 0.9, life: 3.2, seed: 64, shade: [0.5, 0.48, 0.5] });
  scatter(street, GEO.barrel, flat(0x8a5a2c), 140, (r) => { const z = Z0 + 55 - r() * 110, x = roadX(z) + (r() < 0.5 ? -1 : 1) * (2.6 + r() * 12); return Math.abs(x - creekX(z)) < 3 ? null : [x, 0, z, 1]; }, 65);
  scatter(street, GEO.stump, flat(0x5a4028), 80, (r) => { const z = Z0 + 60 - r() * 120, x = creekX(z) + (r() - 0.5) * 70; return Math.abs(x - creekX(z)) < 4 ? null : [x, 0, z, 1.4]; }, 66);
  clutter(street, (r) => { const z = Z0 + 60 - r() * 120, x = creekX(z) + (r() - 0.5) * 80; return Math.abs(x - creekX(z)) < 3 ? null : [x, z]; }, { rocks: 60, tufts: 400, bushes: 10, seed: 67, grass: 0x5a6a30 });
  const wagons = [0, 1].map((k) => {
    const g = new THREE.Group();
    box(g, flat(0x6a4a2a), 1.6, 0.8, 3, 0, 1.1, 0);
    for (const [x, z] of [[-0.9, -1], [0.9, -1], [-0.9, 1], [0.9, 1]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.12, 10), flat(0x3a2a1a)); w.rotation.z = Math.PI / 2; w.position.set(x, 0.55, z); g.add(w); }
    for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(GEO.barrel, flat(0x8a5a2c)); b.position.set(i % 2 ? 0.4 : -0.4, 1.5, i < 2 ? -0.7 : 0.7); g.add(b); }
    street.add(g);
    return { g, phase: k * 23 };
  });
  const people = crowd(gltf, street, [
    ...Array.from({ length: 10 }, (_, i) => ({ path: [[roadX(Z0 + 50 - i * 9) + (i % 2 ? -1 : 1), Z0 + 50 - i * 9], [roadX(Z0 + 20 - i * 9) + (i % 2 ? -1 : 1), Z0 + 20 - i * 9]], speed: 1.1 + (i % 3) * 0.2, phase: i * 3.1, hat: i % 3 ? 0.1 : 0.2 })),
    ...near.slice(0, 8).map(([x, , z], i) => ({ at: [x - 2.5, z + 3], turn: i * 1.3, clip: ['Push_Loop', 'Interact', 'Idle_Talking_Loop', 'Fixing_Kneeling'][i % 4], phase: i * 0.7 })),
  ]);
  for (const { a } of people.list) if (a.root) a.root.userData.street = true;
  const big = [tag(scene, [['3,000 a day', GOLD, 1, 900]], 0.05), tag(scene, [['4,000 a day', GOLD, 1, 900]], 0.05)];
  big.forEach((t, i) => t.position.copy(wells[60 + i * 9].p).setY(16));

  return {
    scene, camera,
    count(T) {   // wells drilled by film time T
      if (T < cue.n75) return lerp(1, 75, smooth((T - cue.start) / (cue.n75 - cue.start)));
      if (T < cue.n800) return lerp(75, 135, smooth((T - cue.n75) / Math.max(1, cue.n800 - cue.n75 - 1)));
      return lerp(135, 800, smooth((T - cue.n800) / 3));
    },
    update(T, key, u, dur) {
      const n = key === 'rush' ? this.count(T) : N;
      const late = key !== 'rush';
      for (let i = 0; i < N; i++) {
        const w = wells[i], hide = (key === 'street' || key === 'street2') && Math.abs(w.p.z - Z0) < 70;
        const k = hide ? 0 : late ? 1 : clamp01(n - i);
        const s = k > 0 ? w.scale * (1 - Math.pow(1 - k, 3)) : 0;
        dummy.position.copy(w.p); dummy.rotation.set(0, Math.PI / 4, 0); dummy.scale.setScalar(Math.max(0.0001, s)); dummy.updateMatrix();
        derricks.setMatrixAt(i, dummy.matrix);
        const lit = late ? 1 : smooth((T - cue.boilers - i * 0.004) / 0.5);
        const beat = 1 + 0.35 * pulse(T, cue.remember, cue.remember + 3, 0.5) * Math.abs(Math.sin(T * 4));
        dummy.position.x += 2.4; dummy.scale.setScalar(Math.max(0.0001, s * lit * beat)); dummy.updateMatrix();
        boilers.setMatrixAt(i, dummy.matrix);
      }
      const cut = late ? 1 : smooth((T - cue.trees) / 3);
      treeSpots.forEach((t, i) => {
        const s = t.s * (1 - smooth((cut - t.order * 0.7) / 0.3));
        dummy.position.copy(t.p); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(Math.max(0.0001, s)); dummy.updateMatrix();
        trees.setMatrixAt(i, dummy.matrix);
      });
      derricks.instanceMatrix.needsUpdate = boilers.instanceMatrix.needsUpdate = trees.instanceMatrix.needsUpdate = true;
      // Oil in the creek: the slick runs downstream from upstream of the wells.
      const reach = key === 'creek' ? 220 - 1100 * smooth(u / Math.max(4, dur * 0.8)) : key === 'creekafter' ? -2000 : 500;
      const p = ribbon.attributes.position, c = ribbon.attributes.color;
      for (let i = 0; i < p.count; i++) {
        cc.copy(water).lerp(slick, smooth((reach - p.getZ(i)) / -60 + 1));
        c.setXYZ(i, cc.r, cc.g, cc.b);
      }
      c.needsUpdate = true;
      updateFlares(key === 'fires' ? T : -1);
      updateSmoke(T >= cue.boilers ? T : -100); updateClouds(T); updateBirds(T);
      street.visible = key === 'street' || key === 'street2';
      if (street.visible) {
        updateStreetSmoke(T); people(T);
        wagons.forEach((w, k) => { const z = Z0 + 55 - (((T * 2.2 + w.phase) % 110)); w.g.position.set(roadX(z) + (k ? 1 : -1), 0, z); w.g.rotation.y = Math.PI; });
      }
      big.forEach((t, i) => { t.visible = key === 'gushers' && u > 0.6 + i * 1.2; });
      const push = smooth(u / dur);
      if (key === 'rush') orbit(camera, V(0, 0, lerp(-80, -200, push)), lerp(330, 380, push), 0.15, 0.62, 0.25);
      else if (key === 'street' || key === 'street2') {
        const z = Z0 + 30 - 18 * push;
        orbit(camera, V(roadX(z) - 1, 2.5, z), lerp(26, 22, push), 0.35, 0.14, 0.3);
      } else if (key === 'gushers') orbit(camera, V((wells[60].p.x + wells[69].p.x) / 2, 0, (wells[60].p.z + wells[69].p.z) / 2), lerp(200, 180, push), 0, 0.7, 0);
      else if (key === 'creek' || key === 'creekafter') orbit(camera, V(0, 0, lerp(-150, -330, push)), 380, 0.05, 0.75, 0.2);
      else orbit(camera, V(0, 0, lerp(-120, -220, push)), 360, -0.1, 0.6, 0.2);   // fires, wide
      fit(big, camera);
    },
  };
}

// ---- 4. Anthony's Hotel: the street at dusk, and the sitting room with eight men round a table. Metres.
function hotelSet(aspect, cue, gltf) {
  const scene = new THREE.Scene(), camera = view(aspect);
  scene.background = new THREE.Color(0x1a1424);
  scene.add(new THREE.HemisphereLight(0x6a6a90, 0x2a1c12, 0.9));
  const rand = rng(1861);
  // Outside.
  const out = new THREE.Group(); scene.add(out);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), flat(0x2e261e)); ground.rotation.x = -Math.PI / 2; out.add(ground);
  const board = flat(0x6a5440), dark = flat(0x2a2028);
  box(out, board, 16, 9, 8, 0, 4.5, -20);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(12, 3.4, 4, 1), dark); roof.position.set(0, 10.7, -20); roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, 0.6); out.add(roof);
  box(out, dark, 17, 0.4, 3, 0, 4.4, -14.6);
  for (const x of [-7.8, -2.6, 2.6, 7.8]) box(out, dark, 0.3, 4.4, 0.3, x, 2.2, -13.4);
  box(out, flat(0x4a3a2a), 17, 0.2, 3.2, 0, 0.1, -14.6);
  const panes = [];
  for (const [x, y] of [[-5.5, 2.3], [-2, 2.3], [2, 2.3], [5.5, 2.3], [-5.5, 6.6], [-2, 6.6], [2, 6.6], [5.5, 6.6]]) panes.push(box(out, basic(0x2a2030), 1.8, 2.2, 0.1, x, y, -15.95));
  const sitting = panes[2];
  const c = document.createElement('canvas'); c.width = 1024; c.height = 160;
  const g = c.getContext('2d');
  g.fillStyle = '#2a1e16'; g.fillRect(0, 0, 1024, 160);
  g.textAlign = 'center'; g.textBaseline = 'middle'; setFont(g, 84, 900); g.fillStyle = '#e8d8b0'; g.fillText("ANTHONY'S HOTEL", 512, 84);
  const signTex = new THREE.CanvasTexture(c); signTex.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(10, 1.56), new THREE.MeshBasicMaterial({ map: signTex }));
  sign.position.set(0, 5.4, -13.0); out.add(sign);
  // Neighbours along the street, each with a lit window or two; lamp posts; trees and hills behind.
  for (const [x, w, h] of [[-22, 10, 6], [-34, 8, 5], [21, 9, 7], [33, 10, 5]]) {
    box(out, flat(0x4a3a30), w, h, 7, x, h / 2, -19);
    const r = new THREE.Mesh(new THREE.ConeGeometry(w * 0.75, 2.4, 4, 1), dark); r.position.set(x, h + 1.2, -19); r.rotation.y = Math.PI / 4; r.scale.set(1, 1, 0.65); out.add(r);
    box(out, basic(rand() < 0.6 ? 0xffc46a : 0x2a2030), 1.4, 1.6, 0.1, x - w / 4, 1.8, -15.45);
    box(out, basic(0xffc46a), 1.4, 1.6, 0.1, x + w / 4, h - 2, -15.45);
  }
  const posts = [-12, 12, -28, 28].map((x) => { box(out, dark, 0.2, 3.4, 0.2, x, 1.7, -10); return glow(out, V(x, 3.5, -10), 2.2); });
  forest(out, 60, (r) => [(r() - 0.5) * 200, -32 - r() * 60], { size: [5, 10], seed: 41, color: 0x1e2a22 });
  for (let i = 0; i < 14; i++) {
    const h = 30 + rand() * 30;
    const m = new THREE.Mesh(new THREE.ConeGeometry(50 + rand() * 30, h, 5, 1), basic(0x221a2c));
    m.position.set(-300 + i * 45, h / 2 - 2, -200 - rand() * 60); out.add(m);
  }
  scatter(out, GEO.barrel, flat(0x5a3a1e), 8, (r) => [-6 + r() * 12, 0, -12.5 - r() * 1.2, 0.9], 42);
  const windowGlow = glow(out, V(2, 2.3, -15.4), 7);
  const passers = crowd(gltf, out, [
    { path: [[-40, -6], [40, -6]], speed: 1.3, phase: 0 }, { path: [[40, -4], [-40, -4]], speed: 1.1, phase: 21, hat: 0.2 },
    { path: [[-40, -7], [40, -7]], speed: 1.5, phase: 44 }, { at: [-9, -12.2], turn: 0.3, clip: 'Idle_Talking_Loop' },
    { at: [-8, -11.4], turn: -2.6, clip: 'Idle_Loop', phase: 0.8, hat: 0.2 }, { at: [6.5, -12.4], turn: 0.1, clip: 'Idle_Torch_Loop' },
  ]);
  // The sitting room.
  const room = new THREE.Group(); room.position.set(0, 0, 100); scene.add(room);
  box(room, flat(0x7a5a3c), 9, 3, 0.15, 0, 1.5, -3.5);
  box(room, flat(0x6a4a30), 0.15, 3, 8, -4.5, 1.5, 0);
  box(room, flat(0x4a3523), 9, 0.05, 8, 0, -0.025, 0);
  box(room, flat(0x5a3a26), 9, 0.25, 0.08, 0, 0.12, -3.42);
  // A stove, a clock, a picture and a window: things on the walls.
  box(room, flat(0x2a2424), 0.7, 1.0, 0.6, -3.6, 0.5, -2.8);
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2, 6), flat(0x2a2424)); pipe.position.set(-3.6, 2, -2.9); room.add(pipe);
  box(room, flat(0x3a2414), 0.5, 1.6, 0.3, 3.6, 0.8, -3.3);
  box(room, flat(0xd8c8a0), 0.9, 0.7, 0.05, -1.5, 2.0, -3.42);
  box(room, basic(0x2a2a48), 1.0, 1.2, 0.05, 1.4, 1.8, -3.42);
  const door = new THREE.Group(); door.position.set(2.6, 0, -3.45); room.add(door);
  box(door, flat(0x4a3020), 1.0, 2.1, 0.06, 0.5, 1.05, 0);
  const night = box(room, basic(0x2a2440), 1.0, 2.1, 0.03, 3.1, 1.05, -3.47);
  box(room, flat(0x5a3a22), 2.4, 0.06, 1.2, 0, 0.76, 0);
  for (const [x, z] of [[-1.1, -0.5], [1.1, -0.5], [-1.1, 0.5], [1.1, 0.5]]) box(room, flat(0x3a2414), 0.06, 0.76, 0.06, x, 0.38, z);
  const lampAt = V(0, 0.98, 0);
  const lamp = new THREE.Mesh(new THREE.IcosahedronGeometry(0.05, 0), basic(0xffe2a0)); lamp.position.copy(lampAt); room.add(lamp);
  glow(room, lampAt, 1.2);
  const light = new THREE.PointLight(0xffb060, 5, 0, 1.4); light.position.set(0, 1.4, 0.3); room.add(light);
  for (const [x, z] of [[-0.6, 0.2], [0.7, -0.3]]) box(room, flat(0xe8e0c8), 0.3, 0.01, 0.4, x, 0.795, z);
  const chairs = Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8, ch = new THREE.Group(), mat = flat(0x6a4426);
    box(ch, mat, 0.45, 0.05, 0.45, 0, 0.46, 0);
    box(ch, mat, 0.45, 0.5, 0.05, 0, 0.72, -0.21);
    for (const [x, z] of [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]]) box(ch, mat, 0.04, 0.46, 0.04, x, 0.23, z);
    const x = Math.cos(a) * 1.75, z = Math.sin(a) * 1.15;
    const yaw = Math.atan2(-x, -z);
    ch.position.set(x, 0, z); ch.rotation.y = yaw; room.add(ch);
    return { ch, mat, x, z, yaw, kick: (rand() - 0.5) * 1.2, back: 0.6 + rand() * 0.8 };
  });
  const DIMICK = 3, DOOR = V(3.1, 0, -3.0);
  const men = chairs.map((c, i) => person(gltf, room, { hat: i % 3 === 0 ? 0.2 : 0 }));
  const workman = person(gltf, room, { hat: 0.1 });
  const lit = new THREE.Color(0xffc46a), unlit = new THREE.Color(0x2a2030), wood = new THREE.Color(0x6a4426), burnt = new THREE.Color(0x140c08);
  const p = V();
  return {
    scene, camera,
    update(T, key, u, dur) {
      out.visible = key === 'outside'; room.visible = !out.visible;
      const f = 1 + 0.06 * Math.sin(T * 19);
      panes.forEach((pn, i) => pn.material.color.copy(unlit).lerp(lit, i === 2 || i === 0 || i === 5 ? 1 : 0.35 * (i % 2)));
      sitting.material.color.copy(lit).multiplyScalar(f);
      windowGlow.material.opacity = 0.8;
      posts.forEach((g2, i) => g2.material.opacity = 0.8 + 0.1 * Math.sin(T * 7 + i));
      if (out.visible) passers(T);
      light.intensity = 5 * f;
      door.rotation.y = -1.4 * smooth((T - cue.workman) / 0.4);
      night.material.color.setHex(T > cue.workman ? 0x6a7aa0 : 0x2a2440);
      chairs.forEach((c, i) => {
        const go = i === DIMICK ? cue.dimick : cue.runs + i * 0.12;
        const k = smooth((T - go) / 0.5);
        c.ch.position.set(c.x * (1 + 0.2 * c.back * k), 0, c.z * (1 + 0.2 * c.back * k));
        c.ch.rotation.y = c.yaw + c.kick * k;
        const scorch = key === 'chairs' && i !== DIMICK ? smooth((u - 1.2 - i * 0.15) / 0.8) : 0;
        c.mat.color.copy(wood).lerp(burnt, scorch);
        // The man in this chair: talking, then up and out of the door.
        const m = men[i], leave = T - go;
        m.root.visible = key !== 'chairs' && leave < 1.8;
        if (!m.root.visible) return;
        if (leave < 0) m.at(c.x * 1.06, 0, c.z * 1.06, c.yaw).pose(i % 2 ? 'Sitting_Talking_Loop' : 'Sitting_Idle_Loop', T + i * 0.9);
        else {
          p.set(c.x, 0, c.z).lerp(DOOR, smooth(leave / 1.8));
          m.at(p.x, 0, p.z, Math.atan2(DOOR.x - c.x, DOOR.z - c.z)).pose(i === DIMICK ? 'Walk_Loop' : 'Jog_Fwd_Loop', leave * 1.5);
        }
      });
      const w = T - cue.workman;
      workman.root.visible = key !== 'chairs' && w > 0 && T < cue.runs + 1.5;
      if (workman.root.visible) {
        const k = smooth(w / 1.2);
        p.copy(DOOR).lerp(V(1.6, 0, -1.6), k);
        if (T < cue.runs) workman.at(p.x, 0, p.z, k < 1 ? Math.atan2(1.6 - DOOR.x, -1.6 - DOOR.z) : -2.4).pose(k < 1 ? 'Jog_Fwd_Loop' : 'Idle_Talking_Loop', w * 1.3);
        else { const r = smooth((T - cue.runs) / 1.4); p.set(1.6, 0, -1.6).lerp(DOOR, r); workman.at(p.x, 0, p.z, Math.atan2(DOOR.x - 1.6, DOOR.z + 1.6)).pose('Jog_Fwd_Loop', T * 1.4); }
      }
      const push = smooth(u / dur);
      if (key === 'outside') orbit(camera, V(0, 5, -16), lerp(52, 46, push), 0.25, 0.1, 0.35);
      else if (key === 'chairs') orbit(camera, V(0, 0.4, 100), lerp(7, 6.4, push), 0.4, 0.85, 0.3);
      else orbit(camera, V(0.3, 0.7, 99.8), lerp(7.5, 6.8, push), 0.35, 0.42, 0.3);
    },
  };
}

// ---- 5. The well on the Buchanan farm, from its first flow to the fire and after (rouse_fire.js, plus a boiler).
function wellSet(aspect, cue, gltf) {
  // gas spreads from the crowd line to ignition; times in the well's own clock are film time minus zero.
  const b = well(aspect, { gush: cue.gush, gasStart: cue.gas, ignite: cue.ignite, figures: false, flash: false });
  const { scene } = b, camera = view(aspect, 3000);
  const rand = rng(417);
  const geo = facetedBlob(rand, 1);
  // The boiler, in the engine house: a glow at its firebox until the gas finds it.
  const firebox = glow(scene, V(-9.5, 0.9, 0.3), 3.5);
  const boilerTag = tag(scene, [['Boiler, still lit', GOLD, 1, 900], ['50 yards from the well']], 0.08);
  boilerTag.position.set(-9.5, 5.2, 0);
  const heightTag = tag(scene, [['60 - 70 feet', GOLD, 1, 900]], 0.05);
  heightTag.position.set(12, 22, 0);
  const acreTag = tag(scene, [['An acre of ground', GOLD, 1, 900]], 0.05);
  acreTag.position.set(0, 2, 14);
  // Smoke and embers that keep coming for as long as it burns (after drama.js).
  const smoke = Array.from({ length: 70 }, () => ({ off: rand() * 6, a: rand() * 6.28, r: 0.6 + rand() * 2.6, vy: 5 + rand() * 3, size: 1.6 + rand() * 1.8, shade: 0.03 + rand() * 0.05, spin: rand() * 6 }));
  const updateSmoke = blobSet(scene, smoke.length, geo, (i, t, o) => {
    if (t < cue.ignite + 3 || t > cue.out) return;
    const p = smoke[i], age = (t + 60 + p.off) % 6, r = p.r * (1 + age * 1.2);
    o.pos.set(Math.cos(p.a) * r + 0.45 * age * age + 0.8 * age, 10 + p.vy * age, Math.sin(p.a) * r - 1.5);
    o.rot.set(p.spin, p.spin * 1.3 + age * 0.4, 0);
    o.scale = p.size * smooth(age / 0.5) * (1 + age * 0.7) * (1 - smooth(age - 5));
    const lit = 0.5 * Math.exp(-age * 1.4);
    o.color.setRGB(p.shade + lit * 0.9, p.shade + lit * 0.3, p.shade + lit * 0.04);
  });
  const embers = Array.from({ length: 90 }, () => ({ x: -9 + rand() * 18, z: 4 + rand() * 20, off: rand() * 5, vy: 0.9 + rand() * 1.4, sway: rand() * 6, size: 0.03 + rand() * 0.05 }));
  const updateEmbers = blobSet(scene, embers.length, geo, (i, t, o) => {
    if (t < cue.ignite || t > cue.out) return;
    const p = embers[i], age = (t + 60 + p.off) % 5;
    o.pos.set(p.x + 0.5 * Math.sin(age * 1.7 + p.sway) + 0.4 * age, 0.2 + p.vy * age, p.z + 0.3 * Math.cos(age * 1.3 + p.sway));
    o.scale = p.size * (1 - age / 5);
    o.color.setRGB(1, 0.5 + 0.3 * Math.sin(age * 9 + p.sway), 0.1);
  });
  // The wallet and the book of papers, thrown clear of the fire into the mud.
  const wallet = new THREE.Group();
  box(wallet, flat(0x3a2414), 0.5, 0.08, 0.32, -0.35, 0, 0);
  box(wallet, flat(0xd8ccb0), 0.42, 0.14, 0.56, 0.35, 0, 0.05);
  wallet.scale.setScalar(1.6);
  scene.add(wallet);
  const warm = new THREE.PointLight(0xff8a30, 6, 0, 1.2); warm.position.set(2, 3, 26); scene.add(warm);
  const mud = new THREE.Mesh(new THREE.CircleGeometry(3.5, 10), flat(0x1e1610)); mud.rotation.x = -Math.PI / 2; mud.position.set(3.5, 0.06, 30); scene.add(mud);
  // Scenery: trees on the slopes, stumps and rocks, barrels by the tanks, birds before the fire.
  forest(scene, 120, (r) => { const a = Math.PI * (1.05 + r() * 0.9), d = 40 + r() * 70; return [Math.cos(a) * d, Math.sin(a) * d - 20]; }, { size: [5, 10], seed: 71, color: 0x24331e });
  clutter(scene, (r) => { const a = r() * 6.28, d = 6 + r() * 40; return [Math.cos(a) * d, Math.sin(a) * d * 0.8 + 6]; }, { rocks: 50, tufts: 300, bushes: 25, seed: 72, grass: 0x4a5228 });
  scatter(scene, GEO.stump, flat(0x4a3424), 30, (r) => [(r() - 0.5) * 60, 0, -8 - r() * 25, 1.6], 73);
  scatter(scene, GEO.barrel, flat(0x6a4422), 26, (r) => [6 + r() * 8, 0, 3 + r() * 5, 1], 74);
  const updateBirds = birds(scene, 9, V(0, 0, -10), 30, 26, 75);
  // People. Before ignition they run in and stand watching; men roll barrels. At ignition they all run.
  const rand2 = rng(76);
  const spots = Array.from({ length: 16 }, (_, i) => { const a = -0.3 - (i / 15) * 2.5, d = 9 + rand2() * 7; return [Math.cos(a) * d, Math.abs(Math.sin(a)) * d + 3, rand2()]; });
  const P = V();
  const onlookers = crowd(gltf, scene, spots.map(([x, z, r], i) => ({ hat: i % 4 ? 0.1 : 0.2, pose: (T, a) => {
    const arrive = cue.arrive + r * 4, run = T - cue.ignite - 0.15 - r * 0.3;
    a.root.visible = T > arrive - 3 && run < 6;
    if (!a.root.visible) return;
    if (run > 0) {
      const len = Math.hypot(x, z + 8), dist = 9 * (run - (1 - Math.exp(-3 * run)) / 3);
      a.at(x + (x / len) * dist, 0, z + ((z + 8) / len) * dist, Math.atan2(x, z + 8)).pose('Sprint_Loop', run * 1.2);
    } else if (T < arrive) {
      const k = (T - arrive + 3) / 3;
      P.set(x * 1.6 + 6, 0, z + 30).lerp(V(x, 0, z), k);
      a.at(P.x, 0, P.z, Math.atan2(x - (x * 1.6 + 6), -30)).pose('Jog_Fwd_Loop', T * 1.3);
    } else a.at(x, 0, z, Math.atan2(-x, -z)).pose(i % 3 ? 'Idle_Loop' : 'Idle_Talking_Loop', T + i);
  } })));
  const rollers = [0, 1, 2].map((i) => {
    const r = roller(scene, V(14 - i * 1.5, 0, 9 + i), V(5 - i, 0, 5 + i * 1.2), cue.barrels + i * 2.5, cue.barrels + i * 2.5 + 3.5, 0x8a5a2c);
    const man = person(gltf, scene, {});
    return (T) => {
      const g = r(T), live = T > cue.barrels + i * 2.5 - 0.5 && T < cue.ignite;
      g.visible = T > cue.barrels + i * 2.5 - 0.5;
      man.root.visible = live;
      if (live) { const k = clamp01((T - cue.barrels - i * 2.5) / 3.5); man.at(g.position.x - 1.0 * Math.sin(g.rotation.y), 0, g.position.z - 1.0 * Math.cos(g.rotation.y), g.rotation.y).pose(k < 1 ? 'Push_Loop' : 'Idle_Loop', T); }
    };
  });
  // Rouse: runs for the ravine, falls, gets up, falls again; then two men drag him clear (after drama.js).
  const rouse = person(gltf, scene, { hat: 0 }), r1 = person(gltf, scene), r2 = person(gltf, scene);
  const RUN0 = V(2.5, 0, 4), RUN1 = V(8.2, 0, 12.6);
  const D = V(-0.72, 0, 0.69).normalize(), S = V(D.z, 0, -D.x), yaw = Math.atan2(D.x, D.z);
  const R = V(), gp = V(), cp = V(), head = V();
  const TILT = 0.36, REACH = 1.12;
  function figures(T, key, u) {
    rouse.root.visible = r1.root.visible = r2.root.visible = false;
    if (key === 'rouse') {
      rouse.root.visible = true;
      const legs = [[cue.ignite + 0.2, cue.fall1], [cue.up, cue.fall2]];
      const k = T < cue.fall1 ? 0.55 * smooth((T - legs[0][0]) / (cue.fall1 - legs[0][0])) : T < cue.up ? 0.55 : 0.55 + 0.45 * smooth((T - cue.up) / (cue.fall2 - cue.up));
      P.copy(RUN0).lerp(RUN1, k);
      const down = (T > cue.fall1 && T < cue.up) || T > cue.fall2;
      const turn = Math.atan2(RUN1.x - RUN0.x, RUN1.z - RUN0.z);
      if (down) rouse.at(P.x, 0, P.z, turn + Math.PI).pose('Death01', (T - (T > cue.fall2 ? cue.fall2 : cue.fall1)) * 1.2);
      else rouse.at(P.x, 0, P.z, turn).pose('Sprint_Loop', T * 1.2);
    } else if (key === 'drag') {
      rouse.root.visible = r1.root.visible = r2.root.visible = true;
      const s = 0.7 * u + 0.07 * Math.sin(u * 4.6);
      R.set(7.2, 0, 13.5).addScaledVector(D, s);
      rouse.at(R.x, 0.02, R.z, yaw + Math.PI, TILT).pose('Death01', 9);
      [[r1, 1, 'r', 'l'], [r2, -1, 'l', 'r']].forEach(([r, side, inner, outer], i) => {
        gp.copy(R).addScaledVector(D, REACH + 0.3).addScaledVector(S, side * 0.3).setY(0.74);
        rouse.reach(side > 0 ? 'r' : 'l', gp);
        cp.copy(R).addScaledVector(D, REACH + 0.85).addScaledVector(S, side * 0.46);
        r.at(cp.x, 0, cp.z, yaw, 0.3).pose('Walk_Loop', u * 0.9 + i * 0.6);
        r.reach(inner, gp);
        r.bones.Head.getWorldPosition(head);
        r.reach(outer, head.addScaledVector(D, 0.4).add(V(0, 0.12, 0)), 0.7);
      });
    }
  }
  const watchers = crowd(gltf, scene, Array.from({ length: 7 }, (_, i) => ({ at: [-18 + i * 6, 38 + (i % 2) * 3], turn: Math.PI + (i - 3) * 0.08, clip: i % 2 ? 'Idle_Loop' : 'Idle_Talking_Loop', phase: i, from: cue.ignite + 8, to: cue.out })));
  return {
    scene, camera,
    update(T, key, u, dur) {
      b.update(T); updateSmoke(T); updateEmbers(T);
      updateBirds(T < cue.ignite ? T : -1e4); onlookers(T); rollers.forEach((r) => r(T)); figures(T, key, u); watchers(T);
      firebox.visible = T < cue.ignite;
      firebox.material.opacity = 0.75 + 0.2 * Math.sin(T * 9);
      boilerTag.visible = key === 'boiler' && u > 0.5;
      heightTag.visible = key === 'column' && u > 0.6;
      acreTag.visible = key === 'acre' && u > 0.8;
      const land = clamp01((T - cue.wallet) / 0.9);
      wallet.visible = T > cue.wallet;
      wallet.position.set(lerp(-2, 3.2, land), Math.max(0.12, 9 * Math.sin(Math.PI * land) * (1 - land) + 0.12), lerp(18, 30, land));
      wallet.rotation.set(land * 9 * (1 - land), land * 2, land < 1 ? land * 6 : 0);
      const push = smooth(u / dur);
      const shake = T > cue.ignite && T < cue.ignite + 2 ? 0.4 * Math.exp(-(T - cue.ignite) * 3) : 0;
      if (key === 'gusher') orbit(camera, V(0, 8, 0), lerp(56, 50, push), 0.1, 0.06, 0.3);
      else if (key === 'crowd') orbit(camera, V(-2, 5, 0), lerp(66, 60, push), 0.35, 0.14, 0.3);
      else if (key === 'gas') orbit(camera, V(-4, 2, 0), lerp(58, 52, push), 0.55, 0.12, 0.35);
      else if (key === 'boiler') orbit(camera, V(-8, 2.5, -1), lerp(30, 26, push), 0.45, 0.12, 0.3);
      else if (key === 'clock') orbit(camera, V(-4, 3, 0), lerp(70, 64, push), 0.4, 0.16, 0.15);
      else if (key === 'acre' || key === 'column') orbit(camera, V(0, key === 'column' ? 18 : 10, 0), lerp(105, 96, push), 0.08, 0.08, 0.3);
      else if (key === 'rouse') orbit(camera, V(6, 1, 10), lerp(26, 22, push), -0.55, 0.1, 0.3);
      else if (key === 'drag') { R.set(7.2, 0, 13.5).addScaledVector(D, 0.7 * u).addScaledVector(D, 1.3); orbit(camera, V(R.x, 0.5, R.z), lerp(11, 9.5, push), 0.2, 0.12, 0.3); }
      else if (key === 'arrive') orbit(camera, V(0, 4, 8), lerp(44, 40, push), 0.6, 0.1, 0.35);
      else if (key === 'wallet') orbit(camera, V(2.6, 0.4, 29), lerp(10, 9, push), 0.1, 0.22, 0.5);
      else orbit(camera, V(0, 14, 0), lerp(120, 110, push), -0.15, 0.12, 0.3);   // burning, wide
      camera.position.x += shake * Math.sin(T * 53); camera.position.y += shake * Math.sin(T * 71 + 1);
      fit([boilerTag, heightTag, acreTag], camera);
    },
  };
}

// ---- 6. After: the well buried under earth, then flowing on its own for a week, then still.
function afterSet(aspect, cue, gltf) {
  const b = well(aspect, { gush: cue.flow, gasStart: 1e6, ignite: 1e6, figures: false, flash: false });
  const { scene } = b, camera = view(aspect, 3000);
  scene.traverse((m) => { if (m.isMesh && m.material.color && m.material.color.getHex() === 0x7a5632) m.material = flat(0x241a14); });
  const mound = new THREE.Mesh(new THREE.SphereGeometry(7, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), flat(0x3a2c1e));
  scene.add(mound);
  const flowTag = tag(scene, [['1,000 a day', GOLD, 1, 900], ['for one more week']], 0.08);
  flowTag.position.set(0, 14.5, 0);
  forest(scene, 80, (r) => { const a = Math.PI * (1.05 + r() * 0.9), d = 40 + r() * 70; return [Math.cos(a) * d, Math.sin(a) * d - 20]; }, { size: [5, 10], seed: 81, color: 0x1e2a18 });
  clutter(scene, (r) => { const a = r() * 6.28, d = 8 + r() * 36; return [Math.cos(a) * d, Math.sin(a) * d * 0.8 + 6]; }, { rocks: 60, tufts: 160, bushes: 10, seed: 82, grass: 0x3a3a22, stone: 0x3a3430 });
  scatter(scene, GEO.barrel, flat(0x1a1210), 30, (r) => [4 + r() * 12, 0, 2 + r() * 8, 1, 0.5 + r() * 0.5], 83);   // burnt barrels
  const smoke = puffs(scene, [[0, 2, 0], [9, 1, -3], [12, 1, 1]], { per: 8, rise: 2.5, size: 1.6, life: 4, shade: [0.32, 0.3, 0.3], seed: 84 });
  const diggers = crowd(gltf, scene, Array.from({ length: 7 }, (_, i) => { const a = (i / 7) * 6.28; return {
    pose: (T, a2) => a2.at(Math.cos(a) * 8.5, 0, Math.sin(a) * 8.5, Math.atan2(-Math.cos(a), -Math.sin(a))).pose(i % 2 ? 'PickUp_Table' : 'Interact', ((T + i * 0.7) % 1.6) * 1.1) }; }));
  const watchers = crowd(gltf, scene, [[-9, 12], [-7, 13], [8, 14], [10, 12.5], [-2, 16]].map(([x, z], i) => ({ at: [x, z], turn: Math.atan2(-x, -z), clip: i % 2 ? 'Idle_Loop' : 'Idle_Talking_Loop', phase: i })));
  const leaving = crowd(gltf, scene, [{ path: [[2, 10], [30, 40]], speed: 1.2 }, { path: [[-3, 11], [-25, 42]], speed: 1.0, phase: 3 }]);
  return {
    scene, camera,
    update(T, key, u, dur) {
      // Stopped: freeze the flow by holding the well's clock before its start.
      b.update(key === 'stopped' ? cue.flow - 1 : T);
      mound.scale.set(1, key === 'buried' ? smooth(u / 2.5) * 0.6 + 0.001 : 0.25, 1);
      smoke(key === 'buried' ? T : -100);
      for (const { a } of diggers.list) a.root.visible = false;
      for (const { a } of watchers.list) a.root.visible = false;
      for (const { a } of leaving.list) a.root.visible = false;
      if (key === 'buried') diggers(T); else if (key === 'flowing') watchers(T); else leaving(u);
      flowTag.visible = key === 'flowing' && u > 0.8;
      const push = smooth(u / dur);
      orbit(camera, V(0, 7, 0), lerp(58, 52, push), 0.2, 0.12, 0.3);
      fit([flowTag], camera);
    },
  };
}

// ---- 7. The will: a sheet on a table, each bequest written as a line with its amount; a spoon and a cup of water.
function willSet(aspect, cue) {
  const scene = new THREE.Scene(), camera = view(aspect);
  scene.background = new THREE.Color(0x070504);
  const desk = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), flat(0x5e3c22));
  desk.rotation.x = -Math.PI / 2; scene.add(desk);
  for (let x = -4.6; x < 5; x += 0.8) box(scene, flat(0x4a2f1a), 0.02, 0.002, 10, x, 0.001, 0);
  const lamp = new THREE.PointLight(0xffd6a0, 10, 0, 1.6); lamp.position.set(-1.3, 1.6, -1.0);
  scene.add(lamp, new THREE.HemisphereLight(0x8a7a8a, 0x2a1c12, 0.3));
  const W = 1200, H = 1500, PW = 1.4, PH = PW * H / W, ROW0 = 250, ROW = 118;
  const rowZ = (i) => -PH / 2 + ((ROW0 + i * ROW) / H) * PH;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(PW, PH), new THREE.MeshLambertMaterial({ map: tex }));
  sheet.rotation.x = -Math.PI / 2; sheet.position.set(0, 0.006, 0); scene.add(sheet);
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.2, 10), flat(0x8a8a90)); cup.position.set(0.52, 0.1, 0.45); scene.add(cup);
  const waterTop = new THREE.Mesh(new THREE.CircleGeometry(0.1, 10), basic(0x9ac4dc)); waterTop.rotation.x = -Math.PI / 2; waterTop.position.set(0.52, 0.18, 0.45); scene.add(waterTop);
  const spoon = new THREE.Group();
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), flat(0xb8b8c0)); bowl.scale.set(1, 0.35, 1.4);
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.012, 0.3), flat(0xb8b8c0)); handle.position.z = 0.19;
  spoon.add(bowl, handle); scene.add(spoon);
  const drop = new THREE.Mesh(new THREE.IcosahedronGeometry(0.025, 0), basic(0xd6ecf8)); scene.add(drop);
  // The lines, in the order they are spoken. A struck line stays, crossed through, with its correction under it.
  const ROWS = [
    ['father', '$500 a year', 'to his father'],
    ['friends', 'Debts cancelled', 'two friends'],
    ['boy', '$500', 'to his hired boy'],
    ['namesake', '$500', 'to a boy in Connecticut named after him'],
    ['mare', 'His black mare', 'to a friend'],
    ['eight', 'Clause 8: the rest', 'to Warren County, for its roads'],
    ['half', 'Half for the roads,', 'half for the poor'],
    ['mother', 'Burial', 'by the side of his mother'],
    ['nineteen', 'Clause 19: $100 each', 'to the two men who carried him out'],
  ];
  let drawn = '';
  function paint(T, lit) {
    const shown = ROWS.filter((r) => T >= cue[r[0]]).map((r) => r[0]);
    const struck = T >= cue.half;
    const key = shown.join() + struck + lit;
    if (key === drawn) return;
    drawn = key;
    g.fillStyle = '#ece0c0'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#d8c8a0'; for (let y = ROW0 - 60; y < H - 60; y += ROW) g.fillRect(70, y, W - 140, 3);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#2a1e14';
    setFont(g, 64, 900); g.fillText('Will of Henry Rouse', W / 2, 90);
    setFont(g, 42, 700); g.fillText('April 17, 1861', W / 2, 155);
    g.textAlign = 'left';
    let y = ROW0;
    for (const [id, a, b] of ROWS) {
      if (!shown.includes(id)) continue;
      const glowRow = lit && id === 'nineteen';
      if (glowRow) { g.fillStyle = '#ffd23f'; g.fillRect(50, y - 46, W - 100, ROW - 6); }
      g.fillStyle = '#2a1e14'; setFont(g, 50, 900); g.fillText(a, 90, y - 8);
      setFont(g, 38, 700); g.fillStyle = '#5a4630'; g.fillText(b, 90, y + 38);
      if (id === 'eight' && struck) { g.fillStyle = '#9a2418'; g.fillRect(84, y + 36, Math.min(W - 170, g.measureText(b).width + 16), 7); }
      y += ROW;
    }
    tex.needsUpdate = true;
  }
  return {
    scene, camera,
    update(T, key, u, dur) {
      paint(T, key === 'nineteen' && u > 0.8);
      // The spoon goes from the cup to the top of the page and back, again and again.
      const sip = (T * 0.45) % 1, k = Math.sin(Math.PI * sip);
      const p = V(0.52, 0.22, 0.45).lerp(V(0.3, 0.6, -1.6), k);
      p.y += 0.15 * Math.sin(Math.PI * k);
      spoon.position.copy(p); spoon.rotation.set(0, -0.8 + 0.4 * k, 0);
      const fall = (sip - 0.95) * 2.2;
      drop.visible = fall > 0 && fall < 0.1;
      drop.position.copy(p).add(V(0, -4.9 * fall * fall, 0));
      lamp.intensity = 10 * (1 + 0.05 * Math.sin(T * 17));
      const push = smooth(u / dur);
      if (key === 'close' || key === 'nineteen') {
        const z = rowZ(key === 'close' ? 7 : 8), d = lerp(2.75, 2.6, push);
        orbit(camera, V(-0.14, 0, z + 0.15 * 0.689 * d), d, 0, 1.5, 0);
      } else orbit(camera, V(0, 0, lerp(0.2, 0.17, push)), lerp(3.45, 3.3, push), 0, 1.5, 0);
    },
  };
}

// ---- 8. The shanty: a cot, a lamp, the fire in the window. The lamp goes out at his death.
function shantySet(aspect, cue, gltf) {
  const scene = new THREE.Scene(), camera = view(aspect);
  scene.background = new THREE.Color(0x070504);
  const wall = flat(0x8a5e38), seam = flat(0x6f4a2b), ink = basic(INK);
  box(scene, wall, 9, 3.4, 0.2, 0, 1.7, -2.8);
  for (let x = -4.25; x < 4.5; x += 0.55) box(scene, seam, 0.03, 3.4, 0.02, x, 1.7, -2.69);
  box(scene, flat(0x7a5232), 0.2, 3.4, 8, -4.4, 1.7, 1);
  box(scene, flat(0x4a3523), 9, 0.1, 10, 0, -0.05, 2);
  const pane = box(scene, basic(0xff7a1e), 0.8, 0.95, 0.02, 1.2, 1.85, -2.68);
  for (const [w, h, x, y] of [[0.96, 0.07, 1.2, 2.36], [0.96, 0.07, 1.2, 1.34], [0.07, 1.09, 0.76, 1.85], [0.07, 1.09, 1.64, 1.85], [0.04, 0.95, 1.2, 1.85], [0.8, 0.04, 1.2, 1.85]]) box(scene, ink, w, h, 0.05, x, y, -2.66);
  // Things in the shanty: tools on pegs, a coat, a crate, a bucket, boots.
  for (let i = 0; i < 4; i++) box(scene, flat(0x3a2a1e), 0.06, 0.9, 0.06, -3.6 + i * 0.35, 1.9, -2.66);
  box(scene, flat(0x2a2428), 0.5, 0.9, 0.12, 2.6, 1.6, -2.62);
  box(scene, flat(0x6a4a2a), 0.7, 0.55, 0.6, 3.1, 0.27, -2.2);
  const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.14, 0.3, 8), flat(0x5a5a5e)); bucket.position.set(2.4, 0.15, -1.9); scene.add(bucket);
  box(scene, ink, 2.2, 0.12, 0.85, -0.15, 0.4, -1.0);
  for (const x of [-1.2, 0.9]) for (const z of [-1.38, -0.62]) box(scene, ink, 0.08, 0.4, 0.08, x, 0.2, z);
  box(scene, flat(0x3b2a1f), 1.0, 0.2, 0.82, 0.32, 0.58, -1.0);
  box(scene, flat(0x8b7a66), 0.42, 0.1, 0.6, -0.98, 0.5, -1.0);
  const LAMP = V(-1.5, 1.12, -2.1);
  box(scene, ink, 0.5, 0.86, 0.5, LAMP.x, 0.43, LAMP.z);
  const flame = new THREE.Mesh(new THREE.IcosahedronGeometry(0.055, 0), basic(0xffe2a0)); flame.position.copy(LAMP); scene.add(flame);
  const halo = glow(scene, LAMP, 1.1);
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.09, 8), ink); cup.position.set(-1.33, 0.905, -1.95); scene.add(cup);
  const lamp = new THREE.PointLight(0xffa24e, 0, 0, 1.7); lamp.position.set(LAMP.x + 0.3, 1.3, -1.6);
  const outside = new THREE.PointLight(0xff5a14, 0, 0, 1.7); outside.position.set(1.2, 1.8, -2.0);
  scene.add(lamp, outside, new THREE.HemisphereLight(0x6a5a70, 0x2a1c12, 0.18));
  const man = person(gltf, scene, { hat: 0 });
  const w1 = person(gltf, scene), w2 = person(gltf, scene);
  const nurse = person(gltf, scene, { hat: 0 }), doctor = person(gltf, scene, { hat: 0.2 }), priest = person(gltf, scene, { hat: 0 });
  doctor.attach('hand_r', new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.14)), 0, -0.2, 0).material = flat(0x2a2420);
  priest.attach('hand_l', new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.05)), 0, 0.02, 0.05).material = flat(0x2a2420);
  const spoon = new THREE.Group();
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), flat(0xb8b8c0)); bowl.scale.set(1, 0.4, 1.4);
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.016, 0.22), flat(0xb8b8c0)); handle.position.z = -0.14;
  spoon.add(bowl, handle); scene.add(spoon);
  const drop = new THREE.Mesh(new THREE.IcosahedronGeometry(0.022, 0), basic(0xd6ecf8)); scene.add(drop);
  const mouth = V(), hand = V(), p = V();
  return {
    scene, camera,
    update(T, key, u, dur) {
      const dying = 1 - smooth((T - cue.out) / 0.8);
      const f = 1 + 0.08 * Math.sin(T * 23) + 0.05 * Math.sin(T * 41 + 2);
      lamp.intensity = 5.5 * f * dying;
      flame.scale.setScalar(Math.max(0.001, dying * (1 + 0.15 * Math.sin(T * 31))));
      halo.scale.setScalar(1.1 * f); halo.material.opacity = dying;
      const burn = 0.8 + 0.2 * Math.sin(T * 7) * Math.sin(T * 13.7 + 1);
      pane.material.color.setRGB(burn, 0.42 * burn, 0.08 * burn);
      outside.intensity = 1.6 * burn;
      man.at(0.4, 0.47, -1.0, Math.PI / 2).pose('Death01', 9);
      man.bones.Head.getWorldPosition(mouth).add(p.set(0.05, 0.16, 0.05));
      for (const a of [w1, w2, nurse, doctor, priest]) a.root.visible = false;
      spoon.visible = drop.visible = false;
      const push = smooth(u / dur);
      if (key === 'carried') {
        w1.root.visible = w2.root.visible = true;
        w1.at(0.55, 0, -2.1, -0.25, 0.05).pose('Idle_Loop', T);
        w2.at(1.5, 0, -2.0, -0.5, 0.05).pose('Idle_Loop', T + 0.7);
        orbit(camera, V(0.1, 0.9, -1.4), lerp(7.0, 6.2, push), 0.1, 0.14, 0.3);
      } else if (key === 'spoon') {
        nurse.root.visible = spoon.visible = true;
        // The spoon goes from the cup to his mouth and back, every few seconds.
        const cyc = (T % 3.2) / 3.2, k = pulse(cyc, 0.15, 0.6, 0.12);
        p.copy(cup.position).add(V(0.05, 0.12, 0.1)).lerp(mouth, k);
        p.y += 0.12 * Math.sin(Math.PI * k);
        nurse.at(-0.45, 0, -1.8, -0.55, 0.14).pose('Idle_Loop', T).reach('r', p);
        nurse.bones.hand_r.getWorldPosition(hand);
        spoon.position.copy(hand).add(V(0.02, -0.03, 0.1));
        const fall = cyc - 0.5;
        drop.visible = fall > 0 && fall < 0.06;
        drop.position.copy(spoon.position).add(V(0, -0.02 - 50 * fall * fall, 0.03));
        orbit(camera, V(-0.3, 0.9, -1.4), lerp(5.6, 5.1, push), -0.2, 0.14, 0.3);
      } else if (key === 'doctor') {
        doctor.root.visible = true;
        const walk = clamp01(u / 2.2), k = smooth((u - 1.9) / 0.5);
        doctor.at(lerp(2.5, -0.1, walk), 0, -1.85, lerp(-Math.PI / 2, -0.45, k), 0.15 * smooth((u - 3) / 0.8))
          .pose('Walk_Formal_Loop', u, 'Idle_Talking_Loop', T, k);
        orbit(camera, V(0.25, 0.9, -1.5), lerp(7.2, 6.4, push), 0.05, 0.14, 0.3);
      } else if (key === 'priest') {
        priest.root.visible = true;
        priest.at(-0.35, 0, -1.9, -0.15, 0.08).pose('Idle_Talking_Loop', T);
        man.reach('r', p.set(-0.2, 1.25, -0.75), 0.9 * pulse(u, 2.2, 3.6, 0.5));
        orbit(camera, V(-0.3, 0.9, -1.4), lerp(5.2, 4.6, push), -0.1, 0.14, 0.3);
      } else orbit(camera, V(-1.3, 0.95, -1.9), lerp(3.0, 2.5, push), 0.15, 0.12, 0.2);   // lamp
    },
  };
}

// ---- Drake's well, 1859: a derrick, an engine house, a hand pump, and a pile of barrels that grows. 1 unit = 1 m.
function yardSet(aspect, cue, gltf) {
  const scene = new THREE.Scene(), camera = view(aspect, 2000);
  scene.background = new THREE.Color(0x9cc0d8);
  scene.fog = new THREE.Fog(0x9cc0d8, 90, 320);
  scene.add(new THREE.HemisphereLight(0xeaf2ff, 0x5a4a30, 1.4));
  const sun = new THREE.DirectionalLight(0xfff0d8, 1.6); sun.position.set(30, 50, 20); scene.add(sun);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(800, 800), flat(0x6a7a3c)); ground.rotation.x = -Math.PI / 2; scene.add(ground);
  box(scene, flat(0x6a5236), 16, 0.06, 12, 0, 0.03, -1);   // trodden mud round the well
  const creek = new THREE.Mesh(new THREE.PlaneGeometry(9, 800), flat(0x4a6a7a)); creek.rotation.x = -Math.PI / 2; creek.position.set(-26, 0.04, 0); scene.add(creek);
  const rig = derrick(); scene.add(rig);
  const plank = flat(0x5d4329), dark = flat(0x33261a);
  box(scene, plank, 5, 3, 4, -9.5, 1.5, -2);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.9, 1.8, 4, 1), dark); roof.position.set(-9.5, 3.9, -2); roof.rotation.y = Math.PI / 4; scene.add(roof);
  const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, 4, 8), flat(0x2a2624)); stack.position.set(-8.2, 5, -3); scene.add(stack);
  const smoke = puffs(scene, [[-8.2, 7, -3]], { per: 10, rise: 1.6, size: 0.9, life: 5, shade: [0.55, 0.55, 0.58], drift: 0.9, seed: 111 });
  box(scene, dark, 6, 0.25, 0.25, -5, 1.6, -0.5);   // drive shaft from the engine house to the rig
  // The hand pump: a post and a lever that rocks.
  box(scene, dark, 0.25, 1.2, 0.25, 1.6, 0.6, 1.6);
  const lever = new THREE.Group(); lever.position.set(1.6, 1.2, 1.6); scene.add(lever);
  box(lever, plank, 2.6, 0.12, 0.12, 0.6, 0, 0);
  const pumper = person(gltf, scene, { hat: 0.15 });
  const tub = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.45, 0.7, 10), flat(0x7a5432)); tub.position.set(0.4, 0.35, 2.6); scene.add(tub);
  // The pile, three rows deep and growing.
  const spots = [];
  for (let row = 0; row < 3; row++) for (let i = 0; i < 12 - row * 2; i++) for (let d = 0; d < 2; d++) spots.push([4.5 + i * 0.86 + row * 0.43, row * 1.1, -4 - d * 0.9 - row * 0.2]);
  let si = 0;
  const pile = scatter(scene, GEO.barrel, flat(0x8a5a2c), spots.length, () => { const p = spots[si++]; return [p[0], p[1], p[2], 1]; }, 112);
  const roll = roller(scene, V(-4, 0, 9), V(4.5, 0, -2.5), 0, 1, 0x8a5a2c);
  const folk = crowd(gltf, scene, [
    { at: [-4.5, 3.5], turn: 0.9, clip: 'Idle_Talking_Loop' }, { at: [-3.4, 4.3], turn: -2.2, clip: 'Idle_Loop', phase: 1.3, hat: 0.2 },
    { at: [-6.6, 1.8], turn: 1.2, clip: 'Sitting_Idle_Loop', y: 0.05 }, { pose: (T, a) => a.at(-12.5, 0, 1.6, 1.6).pose('Fixing_Kneeling', (T % 2.2) * 1.1) },
    { path: [[-20, 12], [-6, 6]], speed: 1.1, hat: 0.2 },
  ]);
  box(scene, flat(0x6a4a2a), 0.8, 0.45, 0.6, -6.6, 0.22, 1.5);   // his crate
  const roller2 = person(gltf, scene, { hat: 0.1 });
  forest(scene, 260, (r) => { const x = (r() - 0.5) * 400, z = -30 - r() * 260; return x > -34 && x < -18 ? null : [x, z]; }, { size: [6, 14], seed: 113, color: 0x2a4a26 });
  forest(scene, 80, (r) => { const x = r() < 0.5 ? -40 - r() * 80 : 24 + r() * 80, z = -30 + r() * 25; return [x, z]; }, { size: [6, 12], seed: 114, color: 0x2f5a2a });
  clutter(scene, (r) => [(r() - 0.5) * 60, 14 - r() * 40], { rocks: 70, tufts: 500, bushes: 40, seed: 115 });
  scatter(scene, GEO.stump, flat(0x6a4a30), 30, (r) => [(r() - 0.5) * 50, 0, -8 - r() * 20, 1 + r()], 116);
  const updateBirds = birds(scene, 10, V(0, 0, -20), 40, 28, 117);
  const updateClouds = clouds(scene, 12, { y: 110, seed: 118 });
  const pr = V();
  return {
    scene, camera,
    update(T, key, u, dur) {
      const k = 0.5 + 0.5 * Math.sin(T * 3.2);
      lever.rotation.z = lerp(-0.28, 0.28, k);
      lever.updateMatrixWorld();
      pr.set(2.5, 0, 0).applyMatrix4(lever.matrixWorld);
      pumper.at(3.0, 0, 1.6, -Math.PI / 2, 0.1).pose('Idle_Loop', T).reach('r', pr).reach('l', pr);
      smoke(T); updateBirds(T); updateClouds(T); folk(T);
      // Barrels fill the pile from the pump cue to the start of the rush.
      pile.count = Math.round(spots.length * clamp01((T - cue.pump) / (cue.full - cue.pump)));
      const cyc = ((T - cue.pump) % 5) / 5;
      const g = roll(cyc * 1.2);
      g.visible = T > cue.pump;
      roller2.root.visible = g.visible;
      roller2.at(g.position.x - 1.0 * Math.sin(g.rotation.y), 0, g.position.z - 1.0 * Math.cos(g.rotation.y), g.rotation.y, 0.25).pose('Push_Loop', T);
      const push = smooth(u / dur);
      if (key === 'wide') orbit(camera, V(-2, 4, 0), lerp(36, 32, push), 0.55, 0.16, 0.3);
      else if (key === 'pump') orbit(camera, V(2.0, 1.1, 1.8), lerp(8.5, 7.5, push), 0.95, 0.16, 0.3);
      else orbit(camera, V(7, 1.2, -3), lerp(17, 15, push), 0.25, 0.2, 0.3);   // pile
    },
  };
}

// ---- The bottle: gas held in the oil like fizz, until it is opened. 1 unit = 10 cm.
function bottleSet(aspect, cue) {
  const scene = new THREE.Scene(), camera = view(aspect);
  scene.background = new THREE.Color(0x14110f);
  scene.add(new THREE.HemisphereLight(0xfff2e0, 0x201810, 1.1));
  const key = new THREE.DirectionalLight(0xffe8c8, 1.4); key.position.set(4, 8, 6); scene.add(key);
  box(scene, flat(0x3a2a1e), 12, 0.3, 6, 0, -0.15, 0);   // table
  const glass = new THREE.MeshLambertMaterial({ color: 0x9ab8a0, transparent: true, opacity: 0.28, depthWrite: false });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 2.4, 20), glass); body.position.y = 1.2;
  const shoulder = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.75, 0.6, 20), glass); shoulder.position.y = 2.7;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.9, 16), glass); neck.position.y = 3.45;
  const oil = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 2.2, 20), flat(0x2a1a0c)); oil.position.y = 1.12;
  oil.material.transparent = true; oil.material.opacity = 0.85;
  const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.23, 0.45, 12), flat(0xb08a5a)); 
  scene.add(oil, body, shoulder, neck, cork);
  const N = 140, rand = rng(121);
  const bub = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), basic(0xf0e8d8), N); bub.frustumCulled = false; scene.add(bub);
  const B = Array.from({ length: N }, () => ({ a: rand() * 6.28, r: Math.sqrt(rand()) * 0.62, p: rand(), s: 0.025 + rand() * 0.05 }));
  const F = 60, foam = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), flat(0xe8dcc4), F); foam.frustumCulled = false; scene.add(foam);
  const FB = Array.from({ length: F }, () => ({ a: rand() * 6.28, p: rand(), s: 0.08 + rand() * 0.1 }));
  const d = new THREE.Object3D();
  const label = tag(scene, [['gas held in the oil', CREAM, 0.8]], 0.04); label.position.set(0, 4.6, 0);
  return {
    scene, camera,
    update(T, k, u, dur) {
      const open = T - cue.open;
      // Cork: still, then shot up and out of frame.
      if (open < 0) cork.position.set(0, 4.0, 0), cork.rotation.set(0, 0, 0);
      else cork.position.set(1.2 * open, 4.0 + 9 * open - 4.9 * open * open, 0), cork.rotation.set(0, 0, 7 * open);
      const fizz = open < 0 ? 0.08 : 0.3 + 0.7 * Math.exp(-open / 3);
      B.forEach((b, i) => {
        const speed = open < 0 ? 0.08 : 1.2;
        const y = ((b.p + T * speed * (0.6 + b.s * 8)) % 1);
        const top = open < 0 ? 2.2 : 3.9;
        d.position.set(Math.cos(b.a + T * 0.3) * b.r * (1 - 0.6 * smooth((y * top - 2.3) / 0.5)), 0.1 + y * top, Math.sin(b.a + T * 0.3) * b.r);
        const on = open < 0 ? i < 20 : i < N * fizz + 20;
        d.scale.setScalar(on ? b.s : 0.0001);
        d.updateMatrix(); bub.setMatrixAt(i, d.matrix);
      });
      bub.instanceMatrix.needsUpdate = true;
      // Foam: from the mouth, up a little, then down the outside.
      FB.forEach((f, i) => {
        const t = open < 0 ? -1 : ((f.p * 2.5 + open) % 2.5) / 2.5;
        if (t < 0 || open > 9) { d.scale.setScalar(0.0001); } else {
          const out = smooth(t / 0.25), r = lerp(0.1, 0.35, out) + (t > 0.25 ? 0.45 * smooth((t - 0.25) / 0.4) : 0);
          const y = t < 0.25 ? 3.9 + 0.5 * t / 0.25 : 4.4 - 3.6 * smooth((t - 0.25) / 0.75);
          d.position.set(Math.cos(f.a) * r, y, Math.sin(f.a) * r);
          d.scale.setScalar(f.s * (1 + 0.6 * Math.sin(t * 9)));
        }
        d.updateMatrix(); foam.setMatrixAt(i, d.matrix);
      });
      foam.instanceMatrix.needsUpdate = true;
      oil.scale.y = open < 0 ? 1 : 1 - 0.15 * smooth(open / 3);
      oil.position.y = 1.12 * oil.scale.y;
      label.visible = k === 'sealed' && u > 0.6;
      const push = smooth(u / dur);
      orbit(camera, V(0, 2.2, 0), lerp(13, 12, push), 0.35, 0.12, 0.3);
      fit([label], camera);
    },
  };
}

// ---- 9. A barrel of oil and what it was worth.
function barrelSet(aspect, gltf) {
  const scene = new THREE.Scene(), camera = view(aspect);
  scene.background = new THREE.Color(0x14101a);
  scene.add(new THREE.HemisphereLight(0xc8c0d8, 0x2a1c12, 1.4));
  const key = new THREE.DirectionalLight(0xffe0b0, 1.6); key.position.set(4, 8, 6); scene.add(key);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), flat(0x2a2028)); floor.rotation.x = -Math.PI / 2; scene.add(floor);
  const barrel = new THREE.Group(); scene.add(barrel);
  const stave = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 3, 14, 4), flat(0x8a5a2c));
  const pos = stave.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) { const y = pos.getY(i) / 1.5, s = 1 + 0.12 * (1 - y * y); pos.setX(i, pos.getX(i) * s); pos.setZ(i, pos.getZ(i) * s); }
  stave.geometry.computeVertexNormals(); stave.position.y = 1.5; barrel.add(stave);
  for (const y of [0.35, 1.0, 2.0, 2.65]) { const h = new THREE.Mesh(new THREE.CylinderGeometry(1.06 + 0.06 * (1 - Math.pow((y - 1.5) / 1.5, 2)), 1.06, 0.1, 14), flat(0x2a2420)); h.position.y = y; barrel.add(h); }
  const tags = [tag(scene, [['The barrel'], ['$2', GOLD, 1.3, 900]], 0.055), tag(scene, [['The oil in it'], ['10¢', RED, 1.3, 900]], 0.055)];
  tags[0].position.set(-1.5, 3.5, 0.5); tags[1].position.set(1.5, 3.5, 0.5);
  // Behind it, a yard of barrels three high, a cooper at work and a man rolling barrels in. 1 unit = 30 cm.
  const pile = [];
  for (let row = 0; row < 3; row++) for (let i = 0; i < 16 - row; i++) pile.push([-15 + i * 2.1 + row * 1.05, row * 2.6, -10 - row * 0.4]);
  let pi = 0;
  scatter(scene, new THREE.CylinderGeometry(1, 1, 3, 10).translate(0, 1.5, 0), flat(0x7a4e26), pile.length, () => { const p = pile[pi++]; return [p[0], p[1], p[2], 1]; }, 91);
  scatter(scene, new THREE.CylinderGeometry(1, 1, 3, 10).translate(0, 1.5, 0), flat(0x6a4422), 14, (r) => [(r() < 0.5 ? -1 : 1) * (6 + r() * 6), 0, -3 - r() * 4, 1], 92);
  const workers = crowd(gltf, scene, [
    { at: [7.5, -4.5], turn: -1.2, clip: 'Interact', scale: 3.3, pose: (T, a) => a.at(7.5, 0, -4.5, -1.2).pose('Interact', (T % 1.2) * 1.3) },
    { path: [[-16, -6], [-5, -6]], speed: 1.2, clip: 'Push_Loop', scale: 3.3 },
    { at: [-9, -2.5], turn: 0.6, clip: 'Idle_Talking_Loop', scale: 3.3, hat: 0.2 },
  ]);
  const rolling = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 3, 10), flat(0x8a5a2c)); rolling.rotation.x = Math.PI / 2; scene.add(rolling);
  const wall = box(scene, flat(0x3a2e2a), 80, 20, 0.5, 0, 10, -16);
  return {
    scene, camera,
    update(T, keyName, u, dur, o) {
      tags[0].visible = T > o.barrel; tags[1].visible = T > o.oil;
      workers(T);
      const w = workers.list[1].a.root;
      rolling.position.set(w.position.x + 3 * Math.sin(w.rotation.y), 1, w.position.z + 3 * Math.cos(w.rotation.y));
      rolling.rotation.set(Math.PI / 2, 0, -w.position.x);
      const push = smooth(u / dur);
      orbit(camera, V(0, 2.0, 0), lerp(15, 13.5, push), 0.1 * push, 0.18, 0.15);
      fit(tags, camera);
    },
  };
}

// ---- 10. Warren County: a farm at Youngsville, the home built for the poor in 1865, the same place today.
function countySet(aspect, gltf) {
  const scene = new THREE.Scene(), camera = view(aspect);
  const rand = rng(1865);
  scene.background = new THREE.Color(0xa8bcd0);
  scene.fog = new THREE.Fog(0xa8bcd0, 120, 600);
  scene.add(new THREE.HemisphereLight(0xe8eef8, 0x5a5040, 2.2));
  const sun = new THREE.DirectionalLight(0xfff0d8, 1.6); sun.position.set(40, 60, 30); scene.add(sun);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200), flat(0x6a7a40)); ground.rotation.x = -Math.PI / 2; scene.add(ground);
  for (let i = 0; i < 10; i++) for (let j = 0; j < 4; j++) {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(24, 34), flat([0x7a8a48, 0x8a8a50, 0x5e7038][(i + j) % 3]));
    f.rotation.x = -Math.PI / 2; f.position.set(-130 + i * 26, 0.02 + 0.001 * i, -60 - j * 36); scene.add(f);
  }
  for (let i = 0; i < 12; i++) { const h = 30 + rand() * 30; const m = new THREE.Mesh(new THREE.ConeGeometry(70 + rand() * 40, h, 6, 1), basic(0x7a8ea0)); m.position.set(-400 + i * 75, h / 2 - 2, -320 - rand() * 80); scene.add(m); }
  const farm = new THREE.Group(); scene.add(farm);
  box(farm, flat(0xd8d0c0), 6, 4, 5, -8, 2, 0);
  const r1 = new THREE.Mesh(new THREE.ConeGeometry(4.6, 2.4, 4, 1), flat(0x4a4040)); r1.position.set(-8, 5.2, 0); r1.rotation.y = Math.PI / 4; r1.scale.z = 0.85; farm.add(r1);
  box(farm, flat(0x8a2e22), 7, 5, 6, 6, 2.5, -4);
  const r2 = new THREE.Mesh(new THREE.ConeGeometry(5.2, 2.6, 4, 1), flat(0x3a3030)); r2.position.set(6, 6.3, -4); r2.rotation.y = Math.PI / 4; farm.add(r2);
  // The home for the poor: rises in 1865.
  const home = new THREE.Group(); home.position.set(0, 0, -22); scene.add(home);
  box(home, flat(0xb89a7a), 26, 8, 9, 0, 4, 0);
  for (let x = -11; x <= 11; x += 2.75) for (const y of [2.4, 5.8]) box(home, basic(0x3a3440), 1.1, 1.6, 0.1, x, y, 4.55);
  const hr = new THREE.Mesh(new THREE.ConeGeometry(15, 3.4, 4, 1), flat(0x4a4040)); hr.position.set(0, 9.7, 0); hr.rotation.y = Math.PI / 4; hr.scale.set(1.25, 1, 0.45); home.add(hr);
  // Today: newer, lower wings and trees.
  const today = new THREE.Group(); scene.add(today);
  for (const [x, z, w, d] of [[-24, -14, 16, 8], [24, -14, 16, 8], [0, 6, 22, 7]]) {
    box(today, flat(0xe0ddd4), w, 4, d, x, 2, z);
    box(today, flat(0x5a6470), w + 0.6, 0.4, d + 0.6, x, 4.2, z);
    for (let k = -w / 2 + 1.5; k < w / 2 - 1; k += 2.2) box(today, basic(0x6a90b0), 1.4, 1.4, 0.1, x + k, 2.2, z + d / 2 + 0.05);
  }
  const treeGeo = new THREE.ConeGeometry(2.2, 7, 6, 1); treeGeo.translate(0, 3.5, 0);
  for (let i = 0; i < 26; i++) { const t = new THREE.Mesh(treeGeo, flat(0x3a6a34)); const a = rand() * 6.28, r = 30 + rand() * 20; t.position.set(Math.cos(a) * r, 0, -10 + Math.sin(a) * r * 0.6); today.add(t); }
  const tags = [tag(scene, [['Youngsville', CREAM, 1, 900]], 0.05), tag(scene, [['1865', GOLD, 1.2, 900], ['a home for the poor']], 0.08),
    tag(scene, [['Today', GOLD, 1.2, 900], ['nursing home, home care,'], ["children's centre"]], 0.11)];
  const cow = new THREE.BoxGeometry(1, 0.9, 2.2).translate(0, 1.1, 0);
  scatter(scene, cow, flat(0x5a4030), 14, (r) => [-70 + r() * 50, 0, -60 - r() * 60, 1], 101);
  scatter(scene, cow, flat(0xe0d8c8), 8, (r) => [30 + r() * 50, 0, -70 - r() * 50, 1], 102);
  for (let x = -120; x < 120; x += 4) box(scene, flat(0x5a4632), 0.2, 1.2, 0.2, x, 0.6, 14);
  box(scene, flat(0x5a4632), 240, 0.12, 0.1, 0, 1.0, 14);
  box(scene, flat(0x9a8a6a), 3, 0.05, 40, 0, 0.03, -2);
  clutter(scene, (r) => [(r() - 0.5) * 160, 20 - r() * 60], { rocks: 30, tufts: 500, bushes: 40, seed: 103, grass: 0x5a7032 });
  forest(scene, 50, (r) => { const x = (r() - 0.5) * 300, z = -40 - r() * 160; return Math.abs(x) < 40 ? null : [x, z]; }, { size: [6, 12], seed: 104 });
  const updateClouds = clouds(scene, 10, { y: 90, span: 600, z: [-500, -100], seed: 105 });
  const updateBirds = birds(scene, 8, V(0, 0, -30), 40, 30, 106);
  const then = crowd(gltf, scene, [{ path: [[0.4, 18], [0.4, -12]], speed: 1.1 }, { path: [[-0.6, 22], [-0.6, -12]], speed: 0.9, phase: 9, hat: 0.2 }, { at: [-12, 1], turn: 0.4, clip: 'Fixing_Kneeling', pose: (T, a) => a.at(-12, 0, 1, 0.4).pose('Fixing_Kneeling', (T % 2) * 1.2) }, { at: [8, -2], clip: 'Push_Loop', turn: -1.6 }]);
  const now = crowd(gltf, scene, [{ path: [[0.5, 16], [0.5, -6]], speed: 1.0, hat: 0 }, { path: [[-0.8, 18], [-0.8, -6]], speed: 0.8, phase: 6, hat: 0 }, { at: [-8, 9], turn: 0.5, clip: 'Sitting_Idle_Loop', y: 0.0, hat: 0 }, { at: [10, 8], turn: -0.6, clip: 'Idle_Talking_Loop', hat: 0 }, { at: [11, 7], turn: 2.5, clip: 'Idle_Loop', hat: 0, phase: 1 }]);
  tags[0].position.set(-8, 9, 0); tags[1].position.set(0, 14, -22); tags[2].position.set(0, 9, -14);
  return {
    scene, camera,
    update(T, key, u, dur) {
      const rise = key === 'farm' ? 0 : key === 'home' ? smooth((u - 0.6) / 2) : 1;
      home.scale.set(1, Math.max(0.001, rise), 1);
      home.visible = rise > 0.001;
      farm.visible = key !== 'today';
      today.visible = key === 'today';
      tags[0].visible = key === 'farm' && u > 0.6;
      tags[1].visible = key === 'home' && u > 2.4;
      tags[2].visible = key === 'today' && u > 0.8;
      updateClouds(T); updateBirds(T);
      for (const { a } of then.list) a.root.visible = false;
      for (const { a } of now.list) a.root.visible = false;
      if (key === 'today') now(T); else then(T);
      const push = smooth(u / dur);
      if (key === 'today') orbit(camera, V(0, 3, -10), lerp(92, 84, push), -0.35 + 0.15 * push, 0.32, 0.3);
      else orbit(camera, V(0, 3, -10), lerp(80, 72, push), 0.35 - 0.15 * push, 0.3, 0.3);
      fit(tags, camera);
    },
  };
}

// ---- Flat graphics over the picture.
function clockFace(g, W, H, minutes, alpha) {
  const cx = W / 2, cy = H * 0.17, r = W * 0.13;
  g.save(); g.globalAlpha = alpha;
  g.fillStyle = 'rgba(18,13,22,0.8)'; g.beginPath(); g.arc(cx, cy, r * 1.12, 0, 7); g.fill();
  g.strokeStyle = CREAM; g.lineWidth = 8; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke();
  g.fillStyle = GOLD; g.globalAlpha = alpha * 0.55;
  g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, r * 0.92, -Math.PI / 2, -Math.PI / 2 + (minutes / 60) * Math.PI * 2); g.fill();
  g.globalAlpha = alpha;
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.fillStyle = CREAM; g.fillRect(cx + Math.sin(a) * r * 0.82 - 4, cy - Math.cos(a) * r * 0.82 - 4, 8, 8); }
  const a = (minutes / 60) * Math.PI * 2;
  g.strokeStyle = CREAM; g.lineWidth = 10; g.lineCap = 'round';
  g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.sin(a) * r * 0.85, cy - Math.cos(a) * r * 0.85); g.stroke();
  text2d(g, `${Math.floor(minutes)} min`, cx, cy + r * 1.45, 64, GOLD, 900);
  g.restore();
}
function days(g, W, H, k, alpha) {
  const x0 = W * 0.1, x1 = W * 0.9, y = H * 0.06, w = (x1 - x0) / 3;
  g.save(); g.globalAlpha = alpha;
  panel(g, x0 - 30, y - 70, x1 - x0 + 60, 200, 1);
  for (let d = 0; d < 3; d++) {
    const fill = clamp01(k * 3 - d);
    g.fillStyle = 'rgba(255,250,240,0.18)'; g.fillRect(x0 + d * w + 6, y, w - 12, 46);
    g.fillStyle = RED; g.fillRect(x0 + d * w + 6, y, (w - 12) * fill, 46);
    text2d(g, `Day ${d + 1}`, x0 + d * w + w / 2, y + 96, 48, fill > 0 ? CREAM : 'rgba(255,250,240,0.5)', 700);
  }
  g.restore();
}
// Nineteen marks for the dead; the last four dim for the older count; a dozen ringed for the names written down.
function toll(g, W, H, u, cueOlder, cueNames, T, alpha) {
  g.save(); g.globalAlpha = alpha;
  panel(g, W * 0.06, H * 0.08, W * 0.88, H * 0.42, 1);
  const cols = 5, s = W * 0.11, x0 = W / 2 - (cols * s) / 2 + s / 2, y0 = H * 0.15;
  for (let i = 0; i < 19; i++) {
    const k = clamp01((u - i * 0.08) / 0.3);
    const x = x0 + (i % cols) * s, y = y0 + Math.floor(i / cols) * s;
    const dim = i >= 15 ? smooth((T - cueOlder) / 0.6) : 0;
    g.globalAlpha = alpha * k * (1 - 0.7 * dim);
    g.fillStyle = RED; g.fillRect(x - s * 0.32, y - s * 0.32, s * 0.64, s * 0.64);
    if (i < 12 && T > cueNames + i * 0.06) { g.strokeStyle = CREAM; g.lineWidth = 8; g.strokeRect(x - s * 0.42, y - s * 0.42, s * 0.84, s * 0.84); }
  }
  g.globalAlpha = alpha;
  const label = T > cueNames ? ['about 12 names recorded', CREAM] : T > cueOlder ? ['15 in an older account (1865)', CREAM] : ['19 dead, by Dimick\'s count', GOLD];
  text2d(g, label[0], W / 2, H * 0.46, 54, label[1], 900);
  g.restore();
}

export async function buildShot(aspect) {
  const tl = await fetch('./src/rouse_long_timeline.json').then((r) => r.json());
  // Film time at which a phrase of the script is spoken; with `word`, the first word after it that starts with `word`.
  const find = (p) => {
    for (const l of tl.lines) { const k = l.text.indexOf(p); if (k >= 0) return [l, l.text.slice(0, k).split(' ').length - 1]; }
    throw new Error(`not in the script: ${p}`);
  };
  const at = (p, word) => {
    const [l, i0] = find(p);
    if (!word) return l.words[i0];
    const ws = l.text.split(' ');
    for (let i = i0; i < ws.length; i++) if (ws[i].replace(/^["']/, '').startsWith(word)) return l.words[i];
    throw new Error(`no word ${word} after: ${p}`);
  };
  const line = (p) => find(p)[0];
  const cut = (p, word) => at(p, word) - 0.12;
  const S = tl.sections;

  const gltf = await loadFigures();
  const lamp = lampSet(aspect, gltf);
  const sCue = {
    drill: [at('A well drilled'), at('August 1859', 'strikes') + 0.6], pump: at('They lift it out'),
    deep: [at('But drill deeper'), at('But drill deeper', 'opened')], open: at('The gas expands'),
    gas: at('Because the oil'), unseen: at('Because the oil', 'cannot'),
  };
  const section = sectionSet(aspect, sCue, gltf);
  section.presets = [{ k: 1, dy: 0, dp: 0 }, { k: 0.9, dy: 0.3, dp: 0.04 }, { k: 1.15, dy: -0.3, dp: 0.08 }, { k: 0.92, dy: -0.15, dp: 0 }];   // a cross-section reads only from the front
  const yard = yardSet(aspect, { pump: at('They lift it out', 'hand'), full: S[2] - 1 }, gltf);
  const bottle = bottleSet(aspect, { open: at('But drill deeper', 'bottle') });
  const vCue = {
    start: at('It is enough to start'), n75: at('Fifteen months after'), n800: at('By the summer of 1861', 'about'),
    trees: at('Derricks replace'), boilers: at('And every steam engine', 'boiler'), remember: at('Remember the boilers'),
    fires: at('And nobody wrote'),
  };
  const valley = valleySet(aspect, vCue, gltf);
  const hotel = hotelSet(aspect, { workman: at('A workman runs in') + 0.2, runs: at('Everyone runs to see') + 0.2, dimick: at('Everyone but one', 'who') }, gltf);
  const wCue = {
    gush: at('What they find') - 4, gas: at('A crowd gathers'), ignite: S[6], wallet: at('As he runs he pulls', 'throws'),
    out: at('It burns for three days', 'days') + 10,
    arrive: at('What they find'), barrels: at('Nobody here has seen', 'Men'),
    fall1: at('He falls'), up: at('He falls', 'gets'), fall2: at('He falls', 'again'),
  };
  const fire = wellSet(aspect, wCue, gltf);
  const after = afterSet(aspect, { flow: at('And the well itself?') }, gltf);
  const wCues = {
    father: at('Five hundred dollars a year'), friends: at('Two friends owe him'), boy: at('Five hundred dollars to his hired'),
    namesake: at('Five hundred to a child'), mare: at('His black mare'), eight: at('Then, clause eight'),
    half: at('Half for the roads'), mother: at('His last instruction', 'Bury'), nineteen: at('Clause nineteen, in full'),
  };
  const will = willSet(aspect, wCues);
  will.presets = [{ k: 1, dy: 0, dp: 0 }, { k: 0.8, dy: 0.5, dp: -0.3 }, { k: 0.9, dy: -0.5, dp: -0.25 }, { k: 0.7, dy: 0.2, dp: -0.35 }];
  const shanty = shantySet(aspect, { out: at('About five hours after', 'dead') + 0.2 }, gltf);
  shanty.presets = [{ k: 1, dy: 0, dp: 0 }, { k: 0.95, dy: 0.45, dp: 0.05 }, { k: 1.1, dy: -0.4, dp: 0.1 }, { k: 0.9, dy: -0.2, dp: 0.02 }];
  const barrel = barrelSet(aspect, gltf);
  barrel.presets = [{ k: 1, dy: 0, dp: 0 }, { k: 0.92, dy: 0.2, dp: 0.03 }, { k: 1.1, dy: -0.2, dp: 0.06 }, { k: 0.96, dy: -0.1, dp: 0 }];
  const county = countySet(aspect, gltf);
  const stacks = barrelStacks(aspect);
  const stackSet = { scene: stacks.scene, camera: stacks.camera, update(T, key, u) { stacks.update(Math.min(3.99, u * 0.9)); } };
  const lampCue = { whale: at('In the 1850s', 'Whale'), camphene: at('In the 1850s', 'camphene'), coal: at('In the 1850s', 'coal.'),
    rock: at('Then someone works out', 'black'), rockPrice: at('For the same') };
  const barrelCue = { barrel: at('The wooden barrel'), oil: at('The container was worth') };

  // [starts at, set, shot, moments the shot plays to]
  const CUTS = [
    [0, lamp, 'close', lampCue],
    [cut('In the 1850s'), lamp, 'reader', lampCue],
    [cut('In the 1850s', 'Whale'), lamp, 'fuels', lampCue],
    [cut('The only problem'), section, 'surface'],
    [S[1], yard, 'wide'],
    [cut('A well drilled'), section, 'drake'],
    [cut('They lift it out'), yard, 'pump'],
    [cut('Ten barrels a day'), yard, 'pile'],
    [cut('A writer who checked'), yard, 'wide'],
    [S[2], valley, 'rush'],
    [cut('Nearly all of those wells'), valley, 'street'],
    [cut('And every steam engine'), valley, 'rush'],
    [cut('Remember the boilers'), valley, 'street'],
    [S[3], section, 'fizz'],
    [cut('Oil in the rock', 'like'), bottle, 'sealed'],
    [cut('A shallow well'), section, 'deep'],
    [cut('But drill deeper', 'and'), bottle, 'open'],
    [cut('The gas expands'), section, 'deep'],
    [cut('Because the oil'), section, 'gas'],
    [S[4], hotel, 'outside'],
    [cut('April seventeenth', 'after'), hotel, 'room'],
    [cut('They need barrels') + 0.2, fire, 'gusher'],
    [cut('Everyone runs to see'), hotel, 'room'],
    [cut('What they find'), fire, 'arrive'],
    [cut('It is later estimated'), fire, 'gusher'],
    [cut('Nobody here has seen'), fire, 'crowd'],
    [cut('Nobody here has seen', 'Men'), fire, 'arrive'],
    [cut('A crowd gathers'), fire, 'crowd'],
    [cut('The evening is damp'), fire, 'gas'],
    [cut('Fifty yards away'), fire, 'boiler'],
    [S[5], fire, 'clock'],
    [S[6], fire, 'acre'],
    [cut('Rouse is standing'), fire, 'rouse'],
    [cut('As he runs he pulls'), fire, 'wallet'],
    [cut('He falls'), fire, 'rouse'],
    [cut('Two men go in'), fire, 'drag'],
    [cut('Behind them the well'), fire, 'column'],
    [cut('It burns for three days'), fire, 'burning'],
    [cut('In the end they put'), after, 'buried'],
    [cut('And the well itself?'), after, 'flowing'],
    [cut('Then it stops for good'), after, 'stopped'],
    [cut('Of the eight men'), hotel, 'chairs'],
    [S[7], shanty, 'carried'],
    [cut('He asks for his will'), will, 'wide'],
    [cut('He cannot hold a pen'), shanty, 'spoon'],
    [cut('And he dictates'), will, 'wide'],
    [cut('Two friends owe him'), shanty, 'spoon'],
    [cut('Five hundred dollars to his hired'), will, 'wide'],
    [cut('A few clauses later'), shanty, 'spoon'],
    [cut('Half for the roads'), will, 'wide'],
    [cut('A doctor comes'), shanty, 'doctor'],
    [cut('A clergyman offers'), shanty, 'priest'],
    [cut('His last instruction'), will, 'close'],
    [cut('About five hours after'), shanty, 'lamp'],
    [S[8], valley, 'street2'],
    [cut('In February 1861'), valley, 'gushers'],
    [cut('By December the valley'), valley, 'street2'],
    [cut('In January 1861'), barrel, 'barrel', barrelCue],
    [cut('An entry from October'), valley, 'creek'],
    [cut('That is how you get'), valley, 'creekafter'],
    [cut('And nobody wrote'), valley, 'fires'],
    [S[9], will, 'wide'],
    [cut('The estate came to'), county, 'farm'],
    [cut('The estate came to', 'Warren') - 0.6, county, 'home'],
    [cut('It is still there'), county, 'today'],
    [S[10], will, 'wide'],
    [cut('Clause nineteen, in full'), will, 'nineteen'],
    [line('"Two gentlemen').end + 1.2, stackSet, 'stacks'],
  ];
  // No view is held longer than about 4.5 s: a longer shot is split into parts that re-frame the same subject from other
  // angles. The set still plays the whole shot (u and dur stay those of the shot); only the camera moves.
  const PRESETS = [{ k: 1, dy: 0, dp: 0 }, { k: 0.6, dy: 0.55, dp: 0.04 }, { k: 1.2, dy: -0.5, dp: 0.1 }, { k: 0.75, dy: -0.25, dp: -0.02 }];
  const SHOTS = [];
  CUTS.forEach(([t0, set, key, times], i) => {
    const t1 = i + 1 < CUTS.length ? CUTS[i + 1][0] : tl.duration, n = set === stackSet ? 1 : Math.ceil((t1 - t0) / 4.5);
    for (let j = 0; j < n; j++) SHOTS.push([t0 + ((t1 - t0) * j) / n, set, key, times, j, t0, t1]);
  });
  for (let i = 1; i < SHOTS.length; i++) if (!(SHOTS[i][0] > SHOTS[i - 1][0])) throw new Error(`shot ${i} out of order`);

  // [from, to, draw(g, W, H, alpha, u, T)]: flat graphics, faded in and out.
  const word = at;
  const OVER = [
    [word('Ten barrels a day'), word('A writer who checked'), (g, W, H, a, u, T) => card(g, W, H, 0.5, 0.12, [[T < word('Ten barrels a day', 'Forty') ? '10 barrels a day' : '40 a day, briefly', GOLD, 84, 900], ['hand pump']], a)],
    [word('A writer who checked'), S[2] - 0.3, (g, W, H, a) => card(g, W, H, 0.5, 0.12, [['1859: about', CREAM, 56], ['2,000 barrels', GOLD, 92, 900]], a)],
    [word('It is enough to start'), S[3] - 0.3, (g, W, H, a, u, T) => card(g, W, H, 0.5, 0.1, [[fmt(valley.count(T)), GOLD, 110, 900], ['wells', CREAM, 52]], a)],
    [word('A few small wells'), word('Because the oil') - 0.2, (g, W, H, a) => card(g, W, H, 0.5, 0.11, [['1860: 40 barrels a day', GOLD, 64, 900], ['flowing by itself']], a)],
    [S[4], word('One of them is Henry') - 0.2, (g, W, H, a, u, T) => card(g, W, H, 0.5, 0.12, [['April 17, 1861', GOLD, 84, 900], ['Fort Sumter: April 12', CREAM, 52]], a, T > word('Five days earlier') ? 2 : 1)],
    [word('One of them is Henry'), word('A workman runs in') - 0.2, (g, W, H, a, u, T) => card(g, W, H, 0.5, 0.17,
      [['Henry Rouse, 37', GOLD, 72, 900], ['schoolteacher, paid in shingles'], ['lumberman'], ['state legislator'], ['lease: the Buchanan farm']], a,
      1 + (T > word('He arrived in this part') ? 1 : 0) + (T > word('He has been a lumberman') ? 2 : 0) + (T > word('Now he holds the lease') ? 1 : 0))],
    [word('It is later estimated'), word('Nobody here has seen'), (g, W, H, a, u, T) => card(g, W, H, 0.5, 0.12, [['3,000 barrels a day', GOLD, 76, 900], ['biggest well that week: 20', CREAM, 52]], a, T > word('The biggest well in') ? 2 : 1)],
    [S[5], S[6] - 0.05, (g, W, H, a, u) => clockFace(g, W, H, Math.min(18, 18 * smooth(u / (S[6] - S[5] - 1.2))), a)],
    [word('It burns for three days'), word('In the end they put'), (g, W, H, a, u, T) => days(g, W, H, clamp01(u / 3), a)],
    [word('It burns for three days', 'Two'), word('In the end they put'), (g, W, H, a) => card(g, W, H, 0.5, 0.52, [['Burned with it', GOLD, 56, 900], ['2 wells and their tanks'], ['a barn'], ['full barrels']], a)],
    [word('Nineteen people die'), word('Of the eight men') - 0.1, (g, W, H, a, u, T) => toll(g, W, H, u, word('An older account'), word('Only about a dozen'), T, a)],
    [word('Of the eight men', 'Dimick'), S[7] - 0.2, (g, W, H, a) => card(g, W, H, 0.5, 0.1, [['8 men in the room', CREAM, 60, 900], ['1 not burned', GOLD, 76, 900]], a)],
    [word('And he dictates'), word('Five hundred dollars a year') - 0.1, (g, W, H, a) => card(g, W, H, 0.5, 0.1, [['23 clauses', GOLD, 96, 900]], a)],
    [word('A doctor comes'), word('His last instruction') - 0.2, (g, W, H, a, u, T) => card(g, W, H, 0.5, 0.1, [[T < word('A clergyman offers') ? 'The doctor' : 'The clergyman', GOLD, 72, 900]], a)],
    [word('About five hours after'), S[8] - 0.2, (g, W, H, a) => card(g, W, H, 0.5, 0.1, [['5 hours after the explosion', CREAM, 60, 900]], a)],
    [word('In February 1861'), word('Now there is more oil'), (g, W, H, a, u, T) => card(g, W, H, 0.5, 0.12, T < word('By December the valley')
      ? [['February 1861', CREAM, 52], ['150 barrels a day', GOLD, 80, 900]] : [['December 1861', CREAM, 52], ['6,000+ a day', GOLD, 88, 900]], a)],
    [word('In January 1861'), word('The wooden barrel') - 0.2, (g, W, H, a, u, T) => {
      const k = smooth((T - word('Within a year or so', 'ten')) / 1.4);
      card(g, W, H, 0.5, 0.12, [['A barrel of oil', CREAM, 52], [k < 1 ? `$${(10 - 9.9 * k).toFixed(2)}` : '10¢', k > 0 ? RED : GOLD, 120, 900]], a);
    }],
    [word('The container was worth'), word('An entry from October') - 0.2, (g, W, H, a) => card(g, W, H, 0.5, 0.1, [['20x', GOLD, 130, 900], ['the barrel against its contents', CREAM, 46]], a)],
    [word('That is how you get'), word('And nobody wrote') - 0.1, (g, W, H, a) => card(g, W, H, 0.5, 0.12, [['1859: 2,000 barrels', CREAM, 64, 900], ['1861: 2 million', GOLD, 92, 900]], a)],
    [word('According to the Rouse'), word('The estate came to') - 0.2, (g, W, H, a, u, T) => card(g, W, H, 0.5, 0.15,
      [['the law at the time', CREAM, 46], ['gifts to charity in the last', CREAM, 52, 900], ['month of life: void', RED, 64, 900], ['his father: claim signed away', GOLD, 52, 900]], a,
      T > word('His father signed') ? 4 : 3)],
    [word('The estate came to'), word('The estate came to', 'Warren') - 0.5, (g, W, H, a) => card(g, W, H, 0.5, 0.1, [['$186,000', GOLD, 120, 900], ['the estate', CREAM, 48]], a)],
  ];

  const film = {
    scene: lamp.scene, camera: lamp.camera, fps: FPS, duration: tl.duration,
    update(T) {
      let i = SHOTS.length - 1;
      while (i > 0 && SHOTS[i][0] > T) i--;
      const [, set, key, times, v, start, end] = SHOTS[i];
      LAST = null;
      set.update(T, key, T - start, end - start, times);
      if (v > 0 && LAST) {
        const P = (set.presets || PRESETS)[v % 4], o = LAST;
        orbit(set.camera, o.target, o.d * P.k, o.yaw + P.dy, Math.min(1.52, Math.max(-0.1, o.pitch + P.dp)), o.rise);
        set.scene.traverse((s) => { if (s.isSprite && s.h && s.visible) fit([s], set.camera); });
      }
      film.scene = set.scene; film.camera = set.camera;
    },
    overlay(g, T, W, H) {
      for (const [a, b, draw] of OVER) {
        if (T < a || T > b) continue;
        const alpha = smooth((T - a) / 0.3) * (1 - smooth((T - (b - 0.3)) / 0.3));
        draw(g, W, H, alpha, T - a, T);
      }
      // A white flash at ignition; black at the start and the end.
      const flash = T > S[6] ? 0.85 * clamp01(1 - (T - S[6]) / 0.15) : 0;
      if (flash > 0) { g.fillStyle = `rgba(255,244,214,${flash})`; g.fillRect(0, 0, W, H); }
      const black = Math.max(1 - smooth(T / 0.6), smooth((T - (tl.duration - 2.2)) / 1.8));
      if (black > 0) { g.fillStyle = `rgba(0,0,0,${black})`; g.fillRect(0, 0, W, H); }
      drawCaptions(g, T, W, H, tl.captions, CAPTION_Y);
    },
  };
  return film;
}
