// The long Rouse film (scripts/rouse_long.md), from 0:15 on; the cold open is the published 15 s film, joined on in
// rouse_long_audio.py mix. Infographic sets (a lamp, cross-sections, the valley, the well, the hotel, the will, the
// county), cut on the narration's word timings in rouse_long_timeline.json. Built after drama.js. People in 3D stand still
// (white figures, posed once); what people do is acted out in 2D interactions (rouse_2d.js), cut in between the sets.
// No view is held longer than about five seconds: longer shots are split into camera variants.
// Everything is a pure function of film time.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { drawCaptions } from './captions.js';
import { draw2d } from './rouse_2d.js';
import { buildShot as well, blobSet, facetedBlob, rng, derrick } from './rouse_fire.js';
import { buildShot as barrelStacks } from './barrel_stacks.js';
import { loadFigures } from './actor.js';
import { statues, claim, claimBox, clear, scatter, GEO, forest, clutter, birds, puffs, clouds } from './long_kit.js';

export const FPS = 30;
const CAPTION_Y = 0.68;   // every shot keeps its subject above this line
const CAPTION_K = 0.85;   // caption size in landscape, against portrait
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
// A landscape frame shows the top BAND of the portrait frame at the same lens, and more to either side: whatever a
// shot keeps above the caption line in portrait, it keeps above it here (0.68 of the portrait height is 0.85 of this one).
const BAND = 0.8;
// A set's `crop` moves that window for a shot that needs it: [top, tall], the frame's top edge and its height as
// fractions of the portrait frame (the default is [0, BAND]).
let LAND = false, ASPECT = 1;   // set when the film is built
function widen(camera, aspect, top = 0, tall = BAND) {
  if (aspect > 1) { const h = tall / BAND; camera.aspect = aspect * BAND; camera.setViewOffset(aspect, 1 / BAND, aspect * (1 - h) / 2, top / BAND, aspect * h, h); }
  return camera;
}
function view(aspect, far = 3000) { return widen(new THREE.PerspectiveCamera(FOV, aspect, 0.1, far), aspect); }
// Camera at distance d from target, from direction (yaw, pitch); the target sits `rise` of the half-height above centre,
// so subjects land high in the frame, clear of the captions.
let LAST = null;   // the last orbit, so the film can re-frame the same subject from another angle
// d is given for the base lens (FOV); a wider camera comes in closer so the subject keeps its size.
function orbit(camera, target, d, yaw, pitch, rise = 0.3) {
  LAST = { target: target.clone(), d, yaw, pitch, rise };
  const tf = Math.tan((camera.fov / 2) * Math.PI / 180);
  d *= TAN / tf;
  const c = Math.cos(pitch);
  camera.position.set(target.x + d * c * Math.sin(yaw), target.y + d * Math.sin(pitch), target.z + d * c * Math.cos(yaw));
  camera.lookAt(target);
  camera.updateMatrixWorld();
  const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
  camera.lookAt(target.clone().addScaledVector(up, -rise * d * tf));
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
const TAG_K = 1.25;   // labels in the wide frame: larger against the scene, so they stay readable at its smaller scale
function fit(tags, camera) {
  for (const s of tags) {
    if (!s.visible) continue;
    const d = camera.position.distanceTo(s.getWorldPosition(new THREE.Vector3()));
    const hh = s.h * (LAND ? TAG_K : 1) * 2 * d * Math.tan((camera.fov / 2) * Math.PI / 180);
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
  // Someone reading by it, across the table (the table top hides the chair). Posed once; never moves.
  const reader = statues(gltf, scene, [{ at: [0, -4.0], y: -5.85, clip: 'Sitting_Idle_Loop', t: 0.4, scale: 7.5, hat: 0 }]);
  reader.list[0].a.attach('hand_r', new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.22, 0.16), flat(0x7a2a1e)), 0.02, -0.05, 0.1);
  // A shelf and a night window behind.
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
      reader(T, key !== 'close');
      const push = smooth(u / dur);
      if (key === 'close') orbit(camera, V(0, 1.6, 0), lerp(8.5, 7, push), 0.25, 0.2, 0.3);
      else if (key === 'reader') orbit(camera, V(0, 2.6, -2.2), lerp(11, 10, push), -0.3, 0.12, 0.3);
      else orbit(camera, V(0, 1.2, 0), lerp(18.5, 17, push), 0.05 * Math.sin(u * 0.2), 0.55, 0.12);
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
  const SW = aspect > 1 ? 2.2 : 1;   // the wide frame sees past the ends of the portrait slab: the ground and what is in it run on
  const layers = [[0, -3, 0x5a4330], [-3, -14, 0x7a5a3a], [-14, -31, 0x4b4450], [-31, -37.5, 0x3a2a1c], [-37.5, -74, 0x544c58], [-74, -86, 0x2c2018], [-86, -110, 0x3d3640]];
  for (const [a, b, c] of layers) {
    box(scene, basic(c), 140 * SW, a - b, 8, 0, (a + b) / 2, -4);
    for (let i = 0; i < 4; i++) box(scene, basic(new THREE.Color(c).multiplyScalar(1.18).getHex()), 140 * SW, 0.25, 0.02, 0, lerp(a, b, 0.2 + 0.2 * i + rand() * 0.1), 0.01);
  }
  box(scene, flat(0x4a5a2e), 140 * SW, 0.4, 8, 0, 0.2, -4);
  const surface = new THREE.Mesh(new THREE.PlaneGeometry(400 * SW, 300), flat(0x3e4a28));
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
  const bubbles = Array.from({ length: Math.round(230 * SW) }, (_, i) => {
    const deep = i % 230 >= 50;
    return { deep, x: (rand() - 0.5) * (deep ? 120 : 70) * SW, y: deep ? -75.5 - rand() * 9 : -32 - rand() * 4.6, size: 0.22 + rand() * 0.25, off: rand() * 4, wob: rand() * 6 };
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

  forest(scene, Math.round(90 * SW), (r) => { const x = (r() - 0.5) * 160 * SW, z = -8 - r() * 90; return Math.abs(x) < 10 && z > -20 ? null : [x, z]; }, { size: [4, 9], seed: 59 });
  const surfaceGroup = new THREE.Group(); surfaceGroup.position.y = 0.4; scene.add(surfaceGroup);
  claimBox(surfaceGroup, 0, -2.5, 2.6, 2.6); claimBox(surfaceGroup, -5.5, -3.5, 3.2, 2.6); claimBox(surfaceGroup, 2.4, 0.3, 4, 1.6);   // rig, shed, pump and tub
  clutter(surfaceGroup, (r) => [(r() - 0.5) * 120 * SW, -0.5 - r() * 40], { rocks: Math.round(40 * SW), tufts: Math.round(260 * SW), bushes: Math.round(20 * SW), scale: 1.4, seed: 60 });
  statues(gltf, surfaceGroup, [
    { at: [-3, -1.5], turn: 0.4, clip: 'Idle_Talking_Loop', t: 1.1, scale: 1.64 },
    { at: [-4.6, -1.2], turn: -0.6, clip: 'Idle_Loop', t: 0.3, scale: 1.64, hat: 0.2 },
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
      updateBubbles(T); updateRiser(T); updateSpray(T); updateFog(T);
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
  const ridge = flat(0x3e4a2c), ridges = [];
  for (const side of [-1, 1]) for (let z = 80; z > -LEN - 120; z -= 34) {
    const h = 40 + rand() * 30, r = 45 + rand() * 20;
    const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 5, 1), ridge);
    m.position.set(side * (78 + rand() * 18), h / 2 - 4, z);
    m.rotation.y = rand() * 3;
    scene.add(m);
    ridges.push([m.position.x, z, r, h]);
  }
  // How high the ridges stand over a point of the floor, at most (the cones are five-sided; this is their round hull).
  const ridgeY = (x, z) => Math.max(0, ...ridges.map(([cx, cz, r, h]) => h * (1 - Math.hypot(x - cx, z - cz) / r) - 4));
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
  // Spots along the valley floor: derricks in order of drilling, trees in the rest. A derrick stands on open, level
  // ground: clear of the creek, of the ridges and of every other derrick and its boiler.
  const spot = (near = 5) => { const z = 40 - rand() * LEN, side = rand() < 0.5 ? -1 : 1; return V(creekX(z) + side * (near + Math.pow(rand(), 1.6) * 48), 0, z); };
  const N = 800, TREES = 900;
  // The derrick model, merged into one geometry and instanced. It is ~45 beams, so fewer are drawn than wells counted:
  // one per well up to 75, then one for roughly every three (shown(n) below).
  const rigModel = derrick(); rigModel.updateMatrixWorld(true);
  const derrickGeo = mergeGeometries(rigModel.children.map((m) => m.geometry.clone().applyMatrix4(m.matrixWorld)));
  const DRAWN = 320, shown = (n) => n <= 75 ? n : 75 + ((n - 75) * (DRAWN - 75)) / (N - 75);
  const RIG = 3.5, BOILER = 5.2;   // a derrick's footprint (its legs stand 3.3 out, turned 45 degrees) and how far off its boiler sits
  const wells = [];
  for (let tries = 0; wells.length < DRAWN && tries < 40000; tries++) {
    const p = spot(8), scale = 0.8 + rand() * 0.4;
    if (ridgeY(p.x, p.z) > 0 || ridgeY(p.x + BOILER * scale, p.z) > 0) continue;
    if (!clear(scene, p.x, p.z, RIG * scale) || !clear(scene, p.x + BOILER * scale, p.z, 1.2 * scale)) continue;
    if (Math.abs(p.x + BOILER * scale - creekX(p.z)) < 4) continue;
    claim(scene, p.x, p.z, RIG * scale); claim(scene, p.x + BOILER * scale, p.z, 1.2 * scale);
    wells.push({ p, scale });
  }
  if (wells.length < DRAWN) throw new Error(`valley: room for only ${wells.length} derricks`);
  wells.sort((a, b) => b.p.z - a.p.z + (rand() - 0.5) * 500);   // drilled roughly downstream from Drake's well
  const derricks = new THREE.InstancedMesh(derrickGeo, flat(0xd8b07a), DRAWN);
  const boilerGeo = new THREE.BoxGeometry(1.4, 1.4, 1.4); boilerGeo.translate(0, 0.8, 0);
  const boilers = new THREE.InstancedMesh(boilerGeo, basic(0xff8a2a), DRAWN);
  const treeGeo = new THREE.ConeGeometry(2.2, 8, 6, 1); treeGeo.translate(0, 4, 0);
  const trees = new THREE.InstancedMesh(treeGeo, flat(0x2f5a2a), TREES);
  // Trees stand anywhere off the creek, up the ridges too. One that a derrick or its boiler will land on is felled the
  // moment that derrick goes up, in a puff of sawdust; the rest go when the valley is cleared.
  const treeSpots = Array.from({ length: TREES }, () => {
    const p = spot(7), s = 0.7 + rand() * 0.7;
    p.y = Math.max(0, ridgeY(p.x, p.z) * 0.8 - 1);
    let fell = -1;
    wells.forEach((w, i) => {
      if (fell >= 0) return;
      const hit = (x, r) => Math.hypot(p.x - x, p.z - w.p.z) < r + 2.2 * s;
      if (p.y < 12 && (hit(w.p.x, RIG * w.scale) || hit(w.p.x + BOILER * w.scale, 1.2 * w.scale))) fell = i;
    });
    return { p, s, order: rand(), fell };
  });
  const felled = treeSpots.filter((t) => t.fell >= 0);
  for (const m of [derricks, boilers, trees]) { m.frustumCulled = false; scene.add(m); }
  const dummy = new THREE.Object3D();
  const flares = Array.from({ length: 6 }, (_, i) => ({ w: 40 + i * 50, off: i * 1.7 }));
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
  const updateSmoke = puffs(scene, wells.slice(0, 60).map((w) => [w.p.x + BOILER * w.scale, 3, w.p.z]), { per: 3, rise: 5, size: 2.2, life: 4, seed: 61, shade: [0.45, 0.43, 0.44] });
  const updateClouds = clouds(scene, 18, { y: 330, span: 900, z: [-900, 100], seed: 62 });
  const updateBirds = birds(scene, 14, V(0, 0, -100), 80, 60, 63);
  // The street: a stretch of creek bank at ground level, near z = -120: real derricks, engine houses, a plank road,
  // men at work and on the road, wagons, barrels everywhere.
  const Z0 = -120, roadX = (z) => creekX(z) + 9;
  const street = new THREE.Group(); scene.add(street);
  const plank = flat(0x7a5a3a);
  for (let z = Z0 + 60; z > Z0 - 60; z -= 1.2) box(street, plank, 4, 0.08, 1.1, roadX(z), 0.04, z);
  for (let z = Z0 + 60; z > Z0 - 60; z -= 2) claim(street, roadX(z), z, 2.1);
  for (const k of [0, 1]) claimBox(street, roadX(Z0 + 55 - k * 46) + (k ? 1 : -1), Z0 + 55 - k * 46, 2.2, 3.4);   // the wagons
  const near = [];
  for (let i = 0; i < 10; i++) {
    const z = Z0 + 45 - i * 10 + (i % 2) * 3, side = i % 2 ? 1 : -1, x = side > 0 ? roadX(z) + 8 + (i % 3) * 3 : creekX(z) + side * (6 + (i % 3) * 2);
    const d = derrick(); d.scale.setScalar(0.9); d.position.set(x, 0, z); street.add(d);
    box(street, flat(0x5d4329), 3.4, 2.6, 2.8, x + side * 4.2, 1.3, z - 2);
    near.push([x + side * 4.2 + 1.2, 4.2, z - 2.6]);
    claimBox(street, x, z, 4.4, 4.4); claimBox(street, x + side * 4.2, z - 2, 3.6, 3);
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 2.4, 6), flat(0x2a2420)); stack.position.set(x + side * 4.2 + 1.2, 3.2, z - 2.6); street.add(stack);
  }
  statues(gltf, street, near.slice(0, 8).map(([x, , z], i) => ({ at: [x - 2.5, z + 3], turn: i * 1.3, clip: i % 2 ? 'Idle_Talking_Loop' : 'Idle_Loop', t: i * 0.7, hat: i % 3 ? 0.1 : 0.2 })));
  statues(gltf, street, Array.from({ length: 6 }, (_, i) => { const z = Z0 + 40 - i * 14; return { at: [roadX(z) + (i % 2 ? 2.9 : -2.9), z], turn: i % 2 ? -1.6 : 1.6, clip: 'Idle_Loop', t: i * 0.5, hat: i % 3 ? 0.1 : 0.2 }; }));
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
  const big = [tag(scene, [['3,000 a day', GOLD, 1, 900]], 0.05), tag(scene, [['4,000 a day', GOLD, 1, 900]], 0.05)];
  big.forEach((t, i) => t.position.copy(wells[60 + i * 9].p).setY(16));

  const count = (T) => {   // wells drilled by film time T
    if (T < cue.n75) return lerp(1, 75, smooth((T - cue.start) / (cue.n75 - cue.start)));
    if (T < cue.n800) return lerp(75, 135, smooth((T - cue.n75) / Math.max(1, cue.n800 - cue.n75 - 1)));
    return lerp(135, 800, smooth((T - cue.n800) / 3));
  };
  // When each drawn derrick goes up, for the puff where it fells a tree.
  const raisedAt = new Float32Array(DRAWN).fill(1e9);
  for (let T = cue.start, i = 0; T < cue.n800 + 3.1 && i < DRAWN; T += 1 / 30) while (i < DRAWN && shown(count(T)) > i) raisedAt[i++] = T;
  const updateFelled = blobSet(scene, felled.length * 3, facetedBlob(rand, 0), (i, t, o) => {
    const tr = felled[Math.floor(i / 3)], j = i % 3, age = t - raisedAt[tr.fell];
    if (age < 0 || age > 1.1) return;
    const k = age / 1.1;
    o.pos.set(tr.p.x + Math.cos(j * 2.1 + i) * 2.2 * k, 2 + j * 1.6 + 5 * k, tr.p.z + Math.sin(j * 2.1 + i) * 2.2 * k);
    o.rot.set(i, age * 2, 0);
    o.scale = 3.2 * tr.s * Math.sin(Math.PI * Math.min(1, k * 1.15)) * (0.7 + 0.5 * k);
    o.color.setRGB(0.86, 0.82, 0.72);
  });
  return {
    scene, camera, count,
    update(T, key, u, dur) {
      const n = shown(key === 'rush' ? count(T) : N);
      const late = key !== 'rush';
      for (let i = 0; i < DRAWN; i++) {
        const w = wells[i], hide = (key === 'street' || key === 'street2') && Math.abs(w.p.z - Z0) < 70;
        const k = hide ? 0 : late ? 1 : clamp01(n - i);
        const s = k > 0 ? w.scale * (1 - Math.pow(1 - k, 3)) : 0;
        dummy.position.copy(w.p); dummy.rotation.set(0, Math.PI / 4, 0); dummy.scale.setScalar(Math.max(0.0001, s)); dummy.updateMatrix();
        derricks.setMatrixAt(i, dummy.matrix);
        const lit = late ? 1 : smooth((T - cue.boilers - i * 0.004) / 0.5);
        const beat = 1 + 0.35 * pulse(T, cue.remember, cue.remember + 3, 0.5) * Math.abs(Math.sin(T * 4));
        dummy.position.x += BOILER * w.scale; dummy.scale.setScalar(Math.max(0.0001, s * lit * beat)); dummy.updateMatrix();
        boilers.setMatrixAt(i, dummy.matrix);
      }
      const cut = late ? 1 : smooth((T - cue.trees) / 3);
      treeSpots.forEach((t, i) => {
        const s = t.fell >= 0 && (late || n > t.fell) ? 0 : t.s * (1 - smooth((cut - t.order * 0.7) / 0.3));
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
      updateFlares(key === 'fires' ? T : -1); updateFelled(key === 'rush' ? T : -1e9);
      updateSmoke(T >= cue.boilers ? T : -100); updateClouds(T); updateBirds(T);
      street.visible = key === 'street' || key === 'street2';
      if (street.visible) {
        updateStreetSmoke(T);
        wagons.forEach((w, k) => { const z = Z0 + 55 - w.phase * 2; w.g.position.set(roadX(z) + (k ? 1 : -1), 0, z); w.g.rotation.y = Math.PI; });
      }
      big.forEach((t, i) => { t.visible = key === 'gushers' && u > 0.6 + i * 1.2; });
      const push = smooth(u / dur);
      if (key === 'rush') orbit(camera, V(0, 0, lerp(-80, -200, push)), lerp(330, 380, push), 0.15, 0.62, 0.25);
      else if (key === 'street' || key === 'street2') {
        const z = Z0 + 30 - 18 * push;
        orbit(camera, V(roadX(z) - 1, 2.5, z), lerp(26, 22, push), 0.35, 0.14, 0.3);
      } else if (key === 'gushers') {
        // The two big wells: one above the other in a tall frame, side by side in a wide one.
        const a = wells[60].p, b = wells[69].p;
        orbit(camera, V((a.x + b.x) / 2, 0, (a.z + b.z) / 2), lerp(200, 180, push), LAND ? Math.atan2(a.z - b.z, b.x - a.x) : 0, LAND ? 0.95 : 0.7, LAND ? 0.1 : 0);
      }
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
  const posts = [-12, 12, -28, 28].map((x) => { box(out, dark, 0.2, 3.4, 0.2, x, 1.7, -10); claim(out, x, -10, 0.3); return glow(out, V(x, 3.5, -10), 2.2); });
  claimBox(out, 0, -18, 17.4, 10.4);   // the hotel and its porch
  for (const [x, w] of [[-22, 10], [-34, 8], [21, 9], [33, 10]]) claimBox(out, x, -19, w, 7);
  forest(out, 60, (r) => [(r() - 0.5) * 200, -32 - r() * 60], { size: [5, 10], seed: 41, color: 0x1e2a22 });
  for (let i = 0; i < 14; i++) {
    const h = 30 + rand() * 30;
    const m = new THREE.Mesh(new THREE.ConeGeometry(50 + rand() * 30, h, 5, 1), basic(0x221a2c));
    m.position.set(-300 + i * 45, h / 2 - 2, -200 - rand() * 60); out.add(m);
  }
  scatter(out, GEO.barrel, flat(0x5a3a1e), 8, (r) => [-6 + r() * 12, 0, -11.2 - r() * 1.2, 0.9], 42);
  const windowGlow = glow(out, V(2, 2.3, -15.4), 7);
  statues(gltf, out, [{ at: [-9, -12.2], turn: 0.3, clip: 'Idle_Talking_Loop', t: 0.5 }, { at: [-8, -11.4], turn: -2.6, clip: 'Idle_Loop', t: 0.8, hat: 0.2 },
    { at: [6.5, -12.4], turn: 0.1, clip: 'Idle_Loop', t: 1.4 }, { at: [12, -9], turn: -1.2, clip: 'Idle_Loop', t: 0.2, hat: 0.2 }]);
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
    return { ch, mat, x, z, yaw };
  });
  const DIMICK = 3;
  // The men at the table, seated (the chair nearest the camera left empty so it does not block the view).
  const men = statues(gltf, room, chairs.filter((c, i) => i !== 1).map((c, i) => ({ at: [c.x, c.z], y: 0.485, seat: true, turn: c.yaw, clip: i % 2 ? 'Sitting_Talking_Loop' : 'Sitting_Idle_Loop', t: i * 0.9, hat: i % 3 === 0 ? 0.2 : 0 })));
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
      light.intensity = 5 * f;
      men(T, key !== 'chairs');
      chairs.forEach((c, i) => {
        const scorch = key === 'chairs' && i !== DIMICK ? smooth((u - 1.2 - i * 0.15) / 0.8) : 0;
        c.mat.color.copy(wood).lerp(burnt, scorch);
      });
      const push = smooth(u / dur);
      if (key === 'outside') orbit(camera, V(0, 5, -16), lerp(52, 46, push), 0.25, 0.1, 0.35);
      else if (key === 'chairs') orbit(camera, V(0, 0.4, 100), lerp(7, 6.4, push), 0.4, 0.85, 0.3);
      else orbit(camera, V(0.3, 0.7, 99.8), lerp(7.5, 6.8, push), 0.35, 0.42, 0.3);
    },
  };
}

// What else stood on that acre. Henry (1873): "two wells and their tankage, a barn and a large number of barrels of oil",
// and above the well, against the foot of the hill, "two long tiers of barrels" with a gap "from which two or three
// had been taken". burnt: the same things after three days of fire.
const SITE = { well2: [22, -5], tanks2: [[28, -9, 1.5], [30.5, -4.2, 1.3]], barn: [-25, 7], tiers: [-15, 13, -13.5], gap: [7, 10] };
function site(scene, burnt = false) {
  const g = new THREE.Group(); scene.add(g);
  const wood = flat(burnt ? 0x1a1412 : 0x5d4329), dark = flat(burnt ? 0x120e0c : 0x33261a), cask = flat(burnt ? 0x15100e : 0x6a4422);
  const rand = rng(1873);
  const post = (x, z, h, lean, thick = 0.3) => { const m = box(g, wood, thick, h, thick, x, h / 2 - 0.1, z); m.rotation.set(lean * (rand() - 0.5), 0, lean * (rand() - 0.5)); return m; };
  const [wx, wz] = SITE.well2;
  if (!burnt) { const d = derrick(); d.position.set(wx, 0, wz); d.scale.setScalar(0.9); g.add(d); }
  else for (const [dx, dz, h] of [[-2, -2, 3.6], [2, -2, 1.4], [2, 2, 2.6], [-2, 2, 0.8]]) post(wx + dx, wz + dz, h, 0.7);
  for (const [x, z, r] of SITE.tanks2) {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.08, burnt ? 0.8 : 2.3, 10, 1, burnt), burnt ? new THREE.MeshLambertMaterial({ color: 0x15100e, flatShading: true, side: THREE.DoubleSide }) : wood);
    t.position.set(x, burnt ? 0.4 : 1.15, z); g.add(t);
  }
  const [bx, bz] = SITE.barn;
  if (!burnt) {
    box(g, wood, 9, 4.4, 6.5, bx, 2.2, bz);
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 4.4, 2.6, 4, 1), dark); roof.scale.set(1.45, 1, 1.05); roof.rotation.y = Math.PI / 4; roof.position.set(bx, 5.7, bz); g.add(roof);
    box(g, dark, 2.6, 3.2, 0.1, bx, 1.6, bz + 3.28);
  } else {
    for (const [dx, dz, h] of [[-4.3, -3.1, 3.8], [4.3, -3.1, 2.2], [4.3, 3.1, 3.1], [-4.3, 3.1, 1.2], [0, -3.1, 2.8], [0, 3.1, 0.9]]) post(bx + dx, bz + dz, h, 0.35, 0.35);
    for (let i = 0; i < 7; i++) { const m = box(g, wood, 0.3, 0.3, 3 + rand() * 3, bx - 3.5 + rand() * 7, 0.2 + rand() * 0.3, bz - 2 + rand() * 4); m.rotation.y = rand() * 3; }
  }
  // The tiers: barrels on their sides, two rows and a row on top of them.
  const [x0, x1, tz] = SITE.tiers, lying = new THREE.CylinderGeometry(0.5, 0.5, 1.2, 9).rotateX(Math.PI / 2), list = [];
  for (let x = x0; x <= x1; x += 1.02) {
    const inGap = x > SITE.gap[0] && x < SITE.gap[1];
    for (const [dz, dy, dx] of [[0, 0.5, 0], [-1.25, 0.5, 0], [-0.62, 1.37, 0.51]]) {
      if (inGap && dy > 1) continue;
      if (burnt && rand() < 0.45) continue;
      list.push([x + dx, dy - (burnt ? 0.15 : 0), tz + dz]);
    }
  }
  let li = 0;
  scatter(g, lying, cask, list.length, () => { const q = list[li++]; return [q[0], q[1], q[2], 1]; }, 77, false);
  claimBox(scene, wx, wz, 5, 5); for (const [x, z, r] of SITE.tanks2) claim(scene, x, z, r + 0.3);
  claimBox(scene, bx, bz, 10, 7.5); claimBox(scene, (x0 + x1) / 2, tz - 0.6, x1 - x0 + 2, 3.2);
  return g;
}
// Fire on things: spots [x, y, z, radius, height, blobs]. on(t) says how hard each burns (0 hides it).
const FLAME = [[1.0, 0.95, 0.62], [1.0, 0.55, 0.07], [0.72, 0.1, 0.02]];
function flames(scene, spots, seed = 5) {
  const rand = rng(seed), geo = facetedBlob(rand, 0), parts = [];
  spots.forEach((sp, k) => { for (let i = 0; i < sp[5]; i++) parts.push({ k, a: rand() * 6.28, r: Math.sqrt(rand()), life: 0.6 + rand() * 0.7, off: rand() * 2, size: 0.5 + rand() * 0.6, spin: rand() * 6 }); });
  const draw = blobSet(scene, parts.length, geo, (i, t, o) => {
    const p = parts[i], [x, y, z, rad, h] = spots[p.k], level = draw.level(p.k, t);
    if (level <= 0) return;
    const age = (t + 50 + p.off) % p.life, k = age / p.life, r = p.r * rad * (1 - 0.5 * k);
    o.pos.set(x + Math.cos(p.a + age) * r + 0.3 * h * k * k, y + h * level * k * (0.5 + 0.5 * p.size), z + Math.sin(p.a + age) * r);
    o.rot.set(p.spin + age * 3, p.spin, age * 2);
    o.scale = p.size * Math.min(4.2, 0.35 + 0.25 * h) * (1 - 0.8 * k) * Math.min(1, level * 1.5);
    const c = k < 0.4 ? [FLAME[0], FLAME[1], k / 0.4] : [FLAME[1], FLAME[2], (k - 0.4) / 0.6];
    o.color.setRGB(lerp(c[0][0], c[1][0], c[2]), lerp(c[0][1], c[1][1], c[2]), lerp(c[0][2], c[1][2], c[2]));
  });
  draw.level = () => 1;
  return draw;
}

// What rouse_fire.js stands in its yard: the derrick, the engine house, two tanks.
function claimYard(scene) {
  claimBox(scene, 0, 0, 5, 5); claimBox(scene, -9.5, -2, 5.4, 4.4); claim(scene, 8.5, -3.5, 2); claim(scene, 12.2, 0.4, 1.7);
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
  // The wallet and the book of papers, in the mud clear of the fire.
  const wallet = new THREE.Group();
  box(wallet, flat(0x3a2414), 0.5, 0.08, 0.32, -0.35, 0, 0);
  box(wallet, flat(0xd8ccb0), 0.42, 0.14, 0.56, 0.35, 0, 0.05);
  wallet.scale.setScalar(1.6);
  scene.add(wallet);
  const warm = new THREE.PointLight(0xff8a30, 6, 0, 1.2); warm.position.set(2, 3, 26); scene.add(warm);
  const mud = new THREE.Mesh(new THREE.CircleGeometry(3.5, 10), flat(0x1e1610)); mud.rotation.x = -Math.PI / 2; mud.position.set(3.5, 0.06, 30); scene.add(mud);
  // Scenery: trees on the slopes, stumps and rocks, barrels by the tanks, birds before the fire.
  claimYard(scene); claim(scene, 3.5, 30, 3.6);   // the mud the wallet lands in
  site(scene);
  // Everything on the acre alight at once, and the ground with it; the well itself a jet twice the derrick's height.
  const [tx0, tx1, tz] = SITE.tiers, groundRand = rng(418);
  const spots = [[SITE.well2[0], 1, SITE.well2[1], 2.2, 15, 34], ...SITE.tanks2.map(([x, z, r]) => [x, 2.2, z, r, 7, 14]), [8.5, 2.3, -3.5, 1.7, 8, 16], [12.2, 2.3, 0.4, 1.4, 7, 14],
    [SITE.barn[0], 4.5, SITE.barn[1], 4, 10, 34], [-9.5, 3.5, -2, 2.6, 8, 20],
    ...Array.from({ length: 8 }, (_, i) => [lerp(tx0, tx1, (i + 0.5) / 8), 1.6, tz - 0.6, 1.8, 6, 9, 1]), [9, 0.8, 5.5, 4, 6, 20],
    ...Array.from({ length: 26 }, () => { const a = groundRand() * 6.28, d = 5 + groundRand() * 24; return [Math.cos(a) * d, 0.1, Math.sin(a) * d * 0.8 + 3, 1.6 + groundRand() * 2, 2 + groundRand() * 3.5, 7]; }),
    [0, 6, 0, 2.2, 26, 70], [0, 1, 0, 4.5, 9, 40]];
  const burn = flames(scene, spots, 419);
  burn.level = (k, t) => {   // the barrel tiers catch last, from the well end outward
    const t0 = spots[k][6] ? cue.tiers + 0.5 * (k - tier0) : cue.ignite + 0.02 * k;
    return t < t0 || t > cue.out ? 0 : smooth((t - t0) / 0.5) * (1 - 0.6 * smooth((t - cue.out + 6) / 6));
  };
  const tier0 = spots.findIndex((sp) => sp[6]);
  const fall = Array.from({ length: 70 }, () => ({ a: rand() * 6.28, v: 5 + rand() * 9, vy: 2 + rand() * 9, off: rand() * 3, y0: 14 + rand() * 12 }));
  const updateFall = blobSet(scene, fall.length, geo, (i, t, o) => {   // burning oil thrown out of the column, falling in arcs
    if (t < cue.ignite + 0.6 || t > cue.out) return;
    const p = fall[i], age = (t + p.off) % 3, y = p.y0 + p.vy * age - 4.9 * age * age;
    if (y < 0.2) return;
    o.pos.set(Math.cos(p.a) * p.v * age, y, Math.sin(p.a) * p.v * age); o.scale = 0.32; o.color.setRGB(1, 0.75 - 0.15 * age, 0.2);
  });
  const lights = [[SITE.well2[0], 6, SITE.well2[1]], [SITE.barn[0], 6, SITE.barn[1]], [0, 3, 14]].map(([x, y, z]) => { const l = new THREE.PointLight(0xff7a20, 0, 0, 1.5); l.position.set(x, y, z); scene.add(l); return l; });
  // The creek, on the far side from the hill.
  const creek = new THREE.Mesh(new THREE.PlaneGeometry(500, 26), new THREE.MeshBasicMaterial({ color: 0x1a1626 })); creek.rotation.x = -Math.PI / 2; creek.position.set(0, 0.12, 66); scene.add(creek);
  const shine = Array.from({ length: 16 }, (_, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(5 + (i % 4) * 2, 0.5), new THREE.MeshBasicMaterial({ color: 0xff7a28, transparent: true, opacity: 0 })); m.rotation.x = -Math.PI / 2; m.position.set(-30 + i * 4.1 + (i % 3) * 2, 0.16, 56 + (i * 7) % 18); scene.add(m); return m; });
  claimBox(scene, 0, 66, 500, 27);
  forest(scene, 120, (r) => { const a = Math.PI * (1.05 + r() * 0.9), d = 40 + r() * 70; return [Math.cos(a) * d, Math.sin(a) * d - 20]; }, { size: [5, 10], seed: 71, color: 0x24331e });
  clutter(scene, (r) => { const a = r() * 6.28, d = 6 + r() * 40; return [Math.cos(a) * d, Math.sin(a) * d * 0.8 + 6]; }, { rocks: 50, tufts: 300, bushes: 25, seed: 72, grass: 0x4a5228 });
  scatter(scene, GEO.stump, flat(0x4a3424), 30, (r) => [(r() - 0.5) * 60, 0, -8 - r() * 25, 1.6], 73);
  scatter(scene, GEO.barrel, flat(0x6a4422), 26, (r) => [6 + r() * 8, 0, 3 + r() * 5, 1], 74);
  const updateBirds = birds(scene, 9, V(0, 0, -10), 30, 26, 75);
  const rand2 = rng(76);
  const onlookers = statues(gltf, scene, Array.from({ length: 16 }, (_, i) => {
    const a = -0.3 - (i / 15) * 2.5, d = 9 + rand2() * 7, x = Math.cos(a) * d, z = Math.abs(Math.sin(a)) * d + 3;
    return { at: [x, z], turn: Math.atan2(-x, -z), clip: i % 3 ? 'Idle_Loop' : 'Idle_Talking_Loop', t: i, hat: i % 4 ? 0.1 : 0.2, from: cue.arrive + rand2() * 4, to: cue.ignite };
  }));
  const watchers = statues(gltf, scene, Array.from({ length: 7 }, (_, i) => ({ at: [-18 + i * 6, 38 + (i % 2) * 3], turn: Math.PI + (i - 3) * 0.08, clip: i % 2 ? 'Idle_Loop' : 'Idle_Talking_Loop', t: i, from: cue.ignite + 8, to: cue.out })));
  return {
    scene, camera,
    update(T, key, u, dur) {
      b.update(T); updateSmoke(T); updateEmbers(T); burn(T); updateFall(T);
      const alight = T > cue.ignite && T < cue.out ? 1 + 0.15 * Math.sin(T * 31) + 0.1 * Math.sin(T * 47 + 1) : 0;
      lights.forEach((l, i) => { l.intensity = 160 * alight * (1 + 0.1 * Math.sin(T * 23 + i * 2)); });
      shine.forEach((m, i) => { m.material.opacity = alight ? 0.35 + 0.25 * Math.sin(T * 3 + i * 1.7) : 0; });
      updateBirds(T < cue.ignite ? T : -1e4); onlookers(T); watchers(T);
      firebox.visible = T < cue.ignite;
      firebox.material.opacity = 0.75 + 0.2 * Math.sin(T * 9);
      boilerTag.visible = key === 'boiler' && u > 0.5;
      heightTag.visible = key === 'column' && u > 0.6 && u < dur * 0.5;
      acreTag.visible = key === 'acre' && u > 0.8;
      wallet.visible = T > cue.wallet;
      wallet.position.set(3.2, 0.12, 30); wallet.rotation.set(0, 2, 0);
      const push = smooth(u / dur);
      const shake = T > cue.ignite && T < cue.ignite + 2 ? 0.4 * Math.exp(-(T - cue.ignite) * 3) : 0;
      if (key === 'gusher') orbit(camera, V(0, 8, 0), lerp(56, 50, push), 0.1, 0.06, 0.3);
      else if (key === 'crowd') orbit(camera, V(-2, 5, 0), lerp(66, 60, push), 0.35, 0.14, 0.3);
      else if (key === 'gas') orbit(camera, V(-4, 2, 0), lerp(58, 52, push), 0.55, 0.12, 0.35);
      else if (key === 'boiler') orbit(camera, V(-8, 2.5, -1), lerp(30, 26, push), 0.45, 0.12, 0.3);
      else if (key === 'clock') orbit(camera, V(-4, 3, 0), lerp(70, 64, push), 0.4, 0.16, 0.15);
      else if (key === 'acre' || key === 'column') orbit(camera, V(0, key === 'column' ? 18 : 10, 0), lerp(105, 96, push), 0.08, 0.08, 0.3);
      else if (key === 'arrive') orbit(camera, V(0, 4, 8), lerp(44, 40, push), 0.6, 0.1, 0.35);
      else if (key === 'wallet') orbit(camera, V(2.6, 0.4, 29), lerp(10, 9, push), 0.1, 0.22, 0.5);
      else if (key === 'quiet') orbit(camera, V(0, 5, 0), lerp(46, 40, push), -0.5, 0.12, 0.3);
      else if (key === 'burnyard') orbit(camera, V(18, 5, -4), lerp(52, 44, push), -0.35, 0.12, 0.3);
      else if (key === 'barn') orbit(camera, V(-20, 4, 4), lerp(44, 38, push), 0.5, 0.1, 0.3);
      else if (key === 'tiers') orbit(camera, V(0, 1, -11), lerp(24, 20, push), 2.7, 0.5, 0.3);
      else if (key === 'edge') orbit(camera, V(6, 3, 12), lerp(34, 30, push), 0.9, 0.05, 0.3);
      else if (key === 'near') orbit(camera, V(0, 7, 0), lerp(54, 48, push), 0.5, 0.1, 0.3);
      else if (key === 'creekside') orbit(camera, V(0, 9, 0), lerp(98, 92, push), 0.0, 0.035, 0.3);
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
  const day = new THREE.HemisphereLight(0xcfd8e8, 0x4a3c30, 0);
  scene.add(mound, day);
  const flowTag = tag(scene, [['1,000 a day', GOLD, 1, 900], ['for one more week']], 0.08);
  flowTag.position.set(0, 14.5, 0);
  claimYard(scene); claim(scene, 0, 0, 7.3);   // the mound
  site(scene, true);
  const scorch = new THREE.Mesh(new THREE.CircleGeometry(40, 28), flat(0x16110f)); scorch.rotation.x = -Math.PI / 2; scorch.position.y = 0.07; scorch.scale.z = 0.8; scene.add(scorch);
  const wisps = puffs(scene, [[SITE.well2[0], 1, SITE.well2[1]], [SITE.barn[0], 1, SITE.barn[1]], [28, 1, -9], [-4, 1, -13.5], [6, 1, -13.5]], { per: 6, rise: 2.2, size: 1.3, life: 4, shade: [0.3, 0.29, 0.29], seed: 85 });
  forest(scene, 80, (r) => { const a = Math.PI * (1.05 + r() * 0.9), d = 40 + r() * 70; return [Math.cos(a) * d, Math.sin(a) * d - 20]; }, { size: [5, 10], seed: 81, color: 0x1e2a18 });
  clutter(scene, (r) => { const a = r() * 6.28, d = 8 + r() * 36; return [Math.cos(a) * d, Math.sin(a) * d * 0.8 + 6]; }, { rocks: 60, tufts: 160, bushes: 10, seed: 82, grass: 0x3a3a22, stone: 0x3a3430 });
  scatter(scene, GEO.barrel, flat(0x1a1210), 30, (r) => [4 + r() * 12, 0, 2 + r() * 8, 1, 0.5 + r() * 0.5], 83);   // burnt barrels
  const smoke = puffs(scene, [[0, 2, 0], [9, 1, -3], [12, 1, 1]], { per: 8, rise: 2.5, size: 1.6, life: 4, shade: [0.32, 0.3, 0.3], seed: 84 });
  statues(gltf, scene, [[-9, 12], [-7, 13], [8, 14], [10, 12.5], [-2, 16]].map(([x, z], i) => ({ at: [x, z], turn: Math.atan2(-x, -z), clip: i % 2 ? 'Idle_Loop' : 'Idle_Talking_Loop', t: i })));
  return {
    scene, camera,
    update(T, key, u, dur) {
      // Stopped: freeze the flow by holding the well's clock before its start.
      b.update(key === 'stopped' ? cue.flow - 1 : T);
      mound.scale.set(1, key === 'buried' ? smooth(u / 2.5) * 0.6 + 0.001 : 0.25, 1);
      day.intensity = key === 'buried' ? 0.4 : 1.1;
      smoke(key === 'buried' ? T : -100); wisps(key === 'acre' || key === 'barnleft' ? T : -100);
      flowTag.visible = key === 'flowing' && u > 0.8;
      const push = smooth(u / dur);
      if (key === 'acre') orbit(camera, V(6, 2, -4), lerp(86, 74, push), -0.25, 0.2, 0.3);
      else if (key === 'barnleft') orbit(camera, V(SITE.barn[0], 2, SITE.barn[1]), lerp(30, 26, push), 0.5, 0.12, 0.3);
      else orbit(camera, V(0, 7, 0), lerp(58, 52, push), 0.2, 0.12, 0.3);
      fit([flowTag], camera);
    },
  };
}

// ---- 7. The will: a sheet on a table, each bequest written as a line with its amount; a cup of water.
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
  // The lines, in the order they are spoken. A struck line stays, crossed through, with its correction under it.
  const ROWS = [
    ['county', 'Most of what he owns', 'to Warren County, where he lived'],
    ['roads', 'Half', 'for its roads'],
    ['poor', 'Half', 'for its poor'],
    ['clause', '19th.', 'Two gentlemen carried me out\nfrom the fire. I bequeath them\neach one hundred dollars.'],
  ];
  let drawn = '';
  function paint(T, lit) {
    const shown = ROWS.filter((r) => T >= cue[r[0]]).map((r) => r[0]);
    const struck = false;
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
      const glowRow = false;
      if (glowRow) { g.fillStyle = '#ffd23f'; g.fillRect(50, y - 46, W - 100, ROW - 6); }
      g.fillStyle = '#2a1e14'; setFont(g, 50, 900); g.fillText(a, 90, y - 8);
      const big = id === 'clause'; setFont(g, big ? 48 : 38, 700); g.fillStyle = '#5a4630'; b.split('\n').forEach((t, k) => g.fillText(t, 90, y + (big ? 46 : 38) + k * 60));
      y += ROW;
    }
    tex.needsUpdate = true;
  }
  return {
    scene, camera,
    update(T, key, u, dur) {
      paint(T, key === 'nineteen' && u > 0.8);
      lamp.intensity = 10 * (1 + 0.05 * Math.sin(T * 17));
      const push = smooth(u / dur);
      if (key === 'clause') {
        const z = rowZ(3.6), d = lerp(3.05, 2.9, push);
        orbit(camera, V(-0.12, 0, z + 0.15 * 0.689 * d), d, 0, 1.5, 0);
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
  box(scene, flat(0x3b2a1f), 1.0, 0.28, 0.82, 0.32, 0.62, -1.0);
  box(scene, flat(0x8b7a66), 0.42, 0.1, 0.6, -0.98, 0.5, -1.0);
  const LAMP = V(-1.5, 1.12, -2.1);
  box(scene, ink, 0.5, 0.86, 0.5, LAMP.x, 0.43, LAMP.z);
  const flame = new THREE.Mesh(new THREE.IcosahedronGeometry(0.055, 0), basic(0xffe2a0)); flame.position.copy(LAMP); scene.add(flame);
  const halo = glow(scene, LAMP, 1.1);
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.09, 8), ink); cup.position.set(-1.33, 0.905, -1.95); scene.add(cup);
  const lamp = new THREE.PointLight(0xffa24e, 0, 0, 1.7); lamp.position.set(LAMP.x + 0.3, 1.3, -1.6);
  const outside = new THREE.PointLight(0xff5a14, 0, 0, 1.7); outside.position.set(1.2, 1.8, -2.0);
  scene.add(lamp, outside, new THREE.HemisphereLight(0x6a5a70, 0x2a1c12, 0.18));
  // The doctor's bag set down by the cot; the clergyman's book on the cot by the pillow.
  const bag = box(scene, flat(0x6a4628), 0.5, 0.32, 0.22, 0.9, 0.16, -0.35);
  const bk = box(scene, flat(0x7a2a1e), 0.22, 0.05, 0.3, -0.55, 0.71, -0.75);
  statues(gltf, scene, [{ at: [-0.15, -1.0], y: 0.44, lie: true, turn: Math.PI / 2, clip: 'Death01', t: 9, hat: 0 }]);
  const bearers = statues(gltf, scene, [{ at: [0.55, -2.1], turn: -0.25, clip: 'Idle_Loop', t: 0 }, { at: [1.5, -2.0], turn: -0.5, clip: 'Idle_Loop', t: 0.7 }]);
  const priest = statues(gltf, scene, [{ at: [-0.35, -1.9], turn: -0.15, clip: 'Idle_Talking_Loop', t: 0.6, hat: 0 }]);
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
      const push = smooth(u / dur);
      bag.visible = T > cue.doctor + 1.2;
      bk.visible = T > cue.priest + 1.0;
      bearers(T, key === 'carried'); priest(T, key === 'priest');
      if (key === 'carried') {
        orbit(camera, V(0.1, 0.9, -1.4), lerp(7.0, 6.2, push), 0.1, 0.14, 0.3);
      } else if (key === 'cup') {
        orbit(camera, V(-0.3, 0.9, -1.4), lerp(5.6, 5.1, push), -0.2, 0.14, 0.3);
      } else if (key === 'doctor') {
        orbit(camera, V(0.25, 0.9, -1.5), lerp(7.2, 6.4, push), 0.05, 0.14, 0.3);
      } else if (key === 'priest') {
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
  // The hand pump: a post and its lever.
  box(scene, dark, 0.25, 1.2, 0.25, 3.4, 0.6, 1.6);
  const lever = new THREE.Group(); lever.position.set(3.4, 1.2, 1.6); scene.add(lever);
  box(lever, plank, 2.6, 0.12, 0.12, 0.6, 0, 0);
  const tub = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.45, 0.7, 10), flat(0x7a5432)); tub.position.set(2.6, 0.35, 2.8); scene.add(tub);
  // The pile, three rows deep and growing.
  const spots = [];
  for (let row = 0; row < 3; row++) for (let i = 0; i < 12 - row * 2; i++) for (let d = 0; d < 2; d++) spots.push([4.5 + i * 0.86 + row * 0.43, row * 1.1, -4 - d * 0.9 - row * 0.2]);
  let si = 0;
  const pile = scatter(scene, GEO.barrel, flat(0x8a5a2c), spots.length, () => { const p = spots[si++]; return [p[0], p[1], p[2], 1]; }, 112);
  box(scene, flat(0x6a4a2a), 0.8, 0.45, 0.6, -6.6, 0.22, 1.5);   // a crate
  claimBox(scene, 0, 0, 5, 5); claimBox(scene, -9.5, -2, 5.4, 4.4); claimBox(scene, -5, -0.5, 6, 0.5); claimBox(scene, 3.6, 2.1, 3.4, 2.2);   // rig, engine house, shaft, pump and tub
  claimBox(scene, 9.5, -4.7, 11, 2.4); claimBox(scene, -6.6, 1.5, 1, 0.8); claimBox(scene, -26, 0, 9.4, 800);   // the pile, the crate, the creek
  statues(gltf, scene, [{ at: [-4.5, 3.5], turn: 0.9, clip: 'Idle_Talking_Loop', t: 0.4 }, { at: [-3.4, 4.3], turn: -2.2, clip: 'Idle_Loop', t: 1.3, hat: 0.2 },
    { at: [-6.6, 1.5], y: 0.445, seat: true, turn: 1.2, clip: 'Sitting_Idle_Loop', t: 0.2 }, { at: [-12.5, 1.6], turn: 1.6, clip: 'Fixing_Kneeling', t: 0.5 }]);
  forest(scene, 260, (r) => { const x = (r() - 0.5) * 400, z = -30 - r() * 260; return x > -34 && x < -18 ? null : [x, z]; }, { size: [6, 14], seed: 113, color: 0x2a4a26 });
  forest(scene, 80, (r) => { const x = r() < 0.5 ? -40 - r() * 80 : 24 + r() * 80, z = -30 + r() * 25; return [x, z]; }, { size: [6, 12], seed: 114, color: 0x2f5a2a });
  clutter(scene, (r) => [(r() - 0.5) * 60, 14 - r() * 40], { rocks: 70, tufts: 500, bushes: 40, seed: 115 });
  scatter(scene, GEO.stump, flat(0x6a4a30), 30, (r) => [(r() - 0.5) * 50, 0, -8 - r() * 20, 1 + r()], 116);
  const updateBirds = birds(scene, 10, V(0, 0, -20), 40, 28, 117);
  const updateClouds = clouds(scene, 12, { y: 110, seed: 118 });
  return {
    scene, camera,
    update(T, key, u, dur) {
      smoke(T); updateBirds(T); updateClouds(T);
      // Barrels fill the pile from the pump cue to the start of the rush.
      pile.count = Math.round(spots.length * clamp01((T - cue.pump) / (cue.full - cue.pump)));
      const push = smooth(u / dur);
      if (key === 'wide') orbit(camera, V(-2, 4, 0), lerp(36, 32, push), 0.55, 0.16, 0.3);
      else if (key === 'pump') orbit(camera, V(3.6, 1.1, 1.9), lerp(8.5, 7.5, push), 1.2, 0.16, 0.3);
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
  // Behind it, a yard of barrels three high. 1 unit = 30 cm.
  const pile = [];
  for (let row = 0; row < 3; row++) for (let i = 0; i < 16 - row; i++) pile.push([-15 + i * 2.1 + row * 1.05, row * 2.6, -10 - row * 0.4]);
  let pi = 0;
  scatter(scene, new THREE.CylinderGeometry(1, 1, 3, 10).translate(0, 1.5, 0), flat(0x7a4e26), pile.length, () => { const p = pile[pi++]; return [p[0], p[1], p[2], 1]; }, 91);
  claim(scene, 0, 0, 1.4); claimBox(scene, 0, -10.4, 36, 2.8);   // the barrel itself and the pile
  scatter(scene, new THREE.CylinderGeometry(1, 1, 3, 10).translate(0, 1.5, 0), flat(0x6a4422), 14, (r) => [(r() < 0.5 ? -1 : 1) * (6 + r() * 6), 0, -3 - r() * 4, 1], 92);
  const wall = box(scene, flat(0x3a2e2a), 80, 20, 0.5, 0, 10, -16);
  statues(gltf, scene, [{ at: [7.5, -4.5], turn: -1.2, clip: 'Idle_Loop', t: 0.3, scale: 3.3 }, { at: [-9, -2.5], turn: 0.6, clip: 'Idle_Talking_Loop', t: 0.9, scale: 3.3, hat: 0.2 }]);
  return {
    scene, camera,
    update(T, keyName, u, dur, o) {
      tags[0].visible = T > o.barrel; tags[1].visible = T > o.oil;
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
  claimBox(scene, -8, 0, 6.6, 5.6); claimBox(scene, 6, -4, 7.6, 6.6); claimBox(scene, 0, -22, 27, 10);   // farmhouse, barn, the home
  for (const [x, z, w, d] of [[-24, -14, 16, 8], [24, -14, 16, 8], [0, 6, 22, 7]]) claimBox(scene, x, z, w + 1, d + 1);
  today.children.forEach((o) => { if (o.geometry === treeGeo) claim(scene, o.position.x, o.position.z, 1.6); });
  claimBox(scene, 0, 14, 240, 0.6); claimBox(scene, 0, -2, 3.2, 40);   // fence, path
  box(today, flat(0x6a4a2a), 1.8, 0.45, 0.5, -6, 0.225, 12);   // a bench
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
  const then = statues(gltf, scene, [{ at: [-12, 1], turn: 0.4, clip: 'Fixing_Kneeling', t: 0.6 }, { at: [11.5, 0.5], turn: -1.6, clip: 'Idle_Loop', t: 0 }, { at: [2.5, 6], turn: 2.8, clip: 'Idle_Talking_Loop', t: 0.4, hat: 0.2 }]);
  const now = statues(gltf, scene, [{ at: [-6, 12], y: 0.45, seat: true, turn: 0.2, clip: 'Sitting_Idle_Loop', t: 0, hat: 0 }, { at: [8, 11.6], turn: -0.6, clip: 'Idle_Talking_Loop', t: 0.5, hat: 0 }, { at: [9, 10.9], turn: 2.5, clip: 'Idle_Loop', t: 1, hat: 0 }]);
  tags[0].position.set(-8, 9, 0); tags[1].position.set(0, 14, -22); tags[2].position.set(0, 9, -14);
  return {
    scene, camera,
    update(T, key, u, dur, o) {
      const rise = key === 'farm' ? 0 : key === 'home' ? smooth((u - 0.6) / 2) : 1;
      home.scale.set(1, Math.max(0.001, rise), 1);
      home.visible = rise > 0.001;
      farm.visible = key !== 'today';
      today.visible = key === 'today';
      tags[0].visible = key === 'farm' && u > 0.6;
      tags[1].visible = key === 'home' && u > 2.4;
      tags[2].visible = key === 'today' && u > 0.8 && !(o && o.bare);
      updateClouds(T); updateBirds(T); then(T, key !== 'today'); now(T, key === 'today');
      const push = smooth(u / dur);
      if (key === 'today') orbit(camera, V(0, 3, -10), lerp(92, 84, push), -0.35 + 0.15 * push, 0.32, 0.3);
      else orbit(camera, V(0, 3, -10), lerp(80, 72, push), 0.35 - 0.15 * push, 0.3, 0.3);
      fit(tags, camera);
    },
  };
}

// ---- Flat graphics over the picture.
// ---- 11. Where the dead had come from: Pennsylvania, New York and Michigan, raised from a plain table, with the
// places Henry's list gives. Outlines are coarse; the places are where they are.
const STATES = {
  Pennsylvania: [[-80.52, 39.72], [-75.79, 39.72], [-75.41, 39.8], [-75.13, 39.88], [-74.72, 40.15], [-75.06, 40.42], [-75.19, 40.75], [-75.07, 40.98], [-74.7, 41.36],
    [-75.05, 41.75], [-75.36, 42.0], [-79.76, 42.0], [-79.76, 42.27], [-80.52, 41.98]],
  'New York': [[-79.76, 42.0], [-75.36, 42.0], [-75.05, 41.75], [-74.7, 41.36], [-73.9, 40.99], [-74.05, 40.6], [-73.7, 40.6], [-73.66, 41.0], [-73.5, 42.05], [-73.26, 42.75],
    [-73.34, 45.01], [-74.7, 45.0], [-75.3, 44.8], [-76.3, 44.2], [-76.2, 43.55], [-77.0, 43.27], [-78.0, 43.37], [-79.07, 43.26], [-78.9, 42.88], [-79.76, 42.27]],
  Michigan: [[-86.82, 41.76], [-83.45, 41.73], [-83.15, 42.05], [-82.42, 43.0], [-82.62, 43.85], [-83.0, 44.07], [-83.6, 43.6], [-83.9, 43.95], [-83.3, 44.35], [-83.3, 45.05],
    [-84.1, 45.6], [-84.73, 45.78], [-85.0, 45.37], [-85.6, 44.9], [-86.25, 44.7], [-86.5, 44.05], [-86.45, 43.6], [-86.27, 43.1], [-86.2, 42.4], [-86.6, 41.9]],
};
const PLACES = { well: [-79.69, 41.47], Wattsburg: [-79.81, 42.0], Butler: [-79.9, 40.86], Chautauqua: [-79.5, 42.25], Pontiac: [-83.29, 42.64], Utica: [-75.23, 43.1], Harlansburg: [-80.19, 41.02] };
function mapSet(aspect, cue) {
  const scene = new THREE.Scene(), camera = view(aspect);
  scene.background = new THREE.Color(0x14121c);
  scene.add(new THREE.HemisphereLight(0xd8d0e0, 0x2a2420, 1.6));
  const sun = new THREE.DirectionalLight(0xffe6c0, 1.8); sun.position.set(-6, 10, 6); scene.add(sun);
  const P = ([lon, lat]) => [(lon + 80) * 0.743 * 4, -(lat - 42.2) * 4];   // 4 units to a degree of latitude
  const table = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), flat(0x24222e)); table.rotation.x = -Math.PI / 2; scene.add(table);
  const tags = [];
  for (const [name, pts] of Object.entries(STATES)) {
    const sh = new THREE.Shape(); pts.forEach((q, i) => { const [x, z] = P(q); if (i) sh.lineTo(x, -z); else sh.moveTo(x, -z); });
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.5, bevelEnabled: false }), flat(name === 'Pennsylvania' ? 0x93a56c : 0x74887a));
    m.rotation.x = -Math.PI / 2; scene.add(m);
    const c = pts.reduce((a, q) => [a[0] + P(q)[0] / pts.length, a[1] + P(q)[1] / pts.length], [0, 0]);
    const t = tag(scene, [[name, 'rgba(255,250,240,0.8)', 1, 700]], 0.04); t.position.set(c[0], 0.6, c[1] + (name === 'Pennsylvania' ? 3 : name === 'New York' ? -3 : 0)); tags.push(t);
  }
  const pin = (at, color, r = 0.55) => { const [x, z] = P(at); const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1.2, 10), basic(color)); m.position.set(x, 0.9, z); scene.add(m); return m; };
  const well = pin(PLACES.well, 0xff5a2a, 0.8);
  const wellTag = tag(scene, [['Oil Creek', GOLD, 1, 900]], 0.055); wellTag.position.set(P(PLACES.well)[0], 2.2, P(PLACES.well)[1] + 1.8); tags.push(wellTag);
  // [place, label, when it is read]
  const homes = [['Wattsburg', 'Wattsburg', cue.skinner], ['Butler', 'Butler Co.', cue.walker], ['Chautauqua', 'Chautauqua Co.', cue.hayes], ['Pontiac', 'Pontiac', cue.gardner],
    ['Harlansburg', 'Harlansburg', cue.bentley], ['Utica', 'Utica', cue.perry]].map(([k, label, t]) => {
    const [x, z] = P(PLACES[k]), [wx, wz] = P(PLACES.well), m = pin(PLACES[k], 0xffd23f);
    const road = new THREE.Mesh(new THREE.BoxGeometry(1, 0.08, 0.4), basic(0xffd23f)); scene.add(road);
    const far = ['Chautauqua', 'Pontiac', 'Utica'].includes(k);
    if (!far) m.scale.set(0.6, 1, 0.6);
    const tg = tag(scene, [[label, CREAM, 1, 800]], 0.05); tg.position.set(x, 2.0, z - (k === 'Chautauqua' ? 1.6 : 0)); if (far) tags.push(tg); else tg.scale.setScalar(0);
    return { m, road, tg, t, x, z, wx, wz, far };
  });
  return {
    scene, camera, tags,
    update(T, key, u, dur) {
      for (const h of homes) {
        const k = smooth((T - h.t) / 0.9), on = T > h.t - 0.05;
        h.m.visible = on; h.tg.visible = on && h.far; h.road.visible = on && k > 0.02;
        const dx = h.wx - h.x, dz = h.wz - h.z, len = Math.hypot(dx, dz) * k;
        h.road.scale.x = Math.max(0.001, len); h.road.position.set(h.x + dx * k / 2, 0.6, h.z + dz * k / 2); h.road.rotation.y = -Math.atan2(dz, dx);
      }
      well.scale.setScalar(1 + 0.15 * Math.sin(T * 5));
      const push = smooth(u / dur);
      if (key === 'east') orbit(camera, V(LAND ? 6.3 : 8.3, 0, 5), lerp(47, 43, push), 0.04, 1.0, 0.1);
      else orbit(camera, V(0.5, 0, 6), lerp(66, 60, push), 0.0, 1.15, 0.1);
      fit(tags, camera);
    },
  };
}

// ---- 12. The book the list is in.
function bookSet(aspect) {
  const scene = new THREE.Scene(), camera = view(aspect);
  scene.background = new THREE.Color(0x120e12);
  scene.add(new THREE.HemisphereLight(0xc8b8a8, 0x1e1410, 1.0));
  const lampAt = V(-2.6, 2.2, -1.2), light = new THREE.PointLight(0xffc070, 30, 0, 1.6); light.position.copy(lampAt); scene.add(light);
  glow(scene, lampAt, 3);
  box(scene, flat(0x3a2618), 16, 0.3, 9, 0, -0.15, 0);
  for (const [x, z] of [[-2.6, -1.2]]) { box(scene, flat(0xb8862e), 0.5, 1.2, 0.5, x, 0.6, z); box(scene, flat(0x5a4a3a), 0.9, 0.12, 0.9, x, 0.06, z); }
  const book = new THREE.Group(); scene.add(book);
  box(book, flat(0xe8dcc0), 3.3, 0.62, 4.5, 0, 0.36, 0);                                              // the pages
  box(book, flat(0x4a1e1a), 3.5, 0.08, 4.7, 0, 0.04, 0); box(book, flat(0x4a1e1a), 0.1, 0.7, 4.7, -1.72, 0.36, 0);
  const c = document.createElement('canvas'); c.width = 700; c.height = 940;
  const g = c.getContext('2d');
  g.fillStyle = '#4a1e1a'; g.fillRect(0, 0, 700, 940); g.strokeStyle = '#c8a050'; g.lineWidth = 6; g.strokeRect(34, 34, 632, 872);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#d8b060';
  [['THE', 44, 190], ['EARLY AND LATER', 58, 270], ['HISTORY', 92, 380], ['OF', 44, 470], ['PETROLEUM', 82, 560], ['J. T. HENRY', 46, 720], ['1873', 54, 800]].forEach(([t, px, y]) => { setFont(g, px, 800); g.fillText(t, 350, y); });
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const cover = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 4.7), new THREE.MeshLambertMaterial({ map: tex })); cover.rotation.x = -Math.PI / 2; cover.position.y = 0.7; book.add(cover);
  book.rotation.y = 0.12;
  box(scene, flat(0xe8dcc0), 1.6, 0.02, 2.2, 3.4, 0.01, 0.6).rotation.y = -0.3;
  return {
    scene, camera,
    update(T, key, u, dur) {
      light.intensity = 30 * (1 + 0.06 * Math.sin(T * 17));
      orbit(camera, V(0, 0.7, 0.1), lerp(11.5, 9.5, smooth(u / dur)), 0.12, 1.05, 0.1);
    },
  };
}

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
  LAND = aspect > 1; ASPECT = aspect;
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
  const hotel = hotelSet(aspect, {}, gltf);
  const wCue = {
    gush: at('Just after supper', 'they'), gas: at('The fires close by'), ignite: S[6], wallet: at('throws them clear'),
    out: line('In the end they put').end + 7, tiers: at('He runs along the tops') + 1, arrive: at('Seven of them run'),
  };
  const fire = wellSet(aspect, wCue, gltf);
  const after = afterSet(aspect, { flow: at('And the well itself?') }, gltf);
  const wCues = { county: at('Most of what he owns'), roads: at('half for its roads'), poor: at('half for its poor'), clause: at('One more clause', 'Two') - 0.1 };
  const will = willSet(aspect, wCues);
  will.presets = [{ k: 1, dy: 0, dp: 0 }, { k: 0.8, dy: 0.5, dp: -0.3 }, { k: 0.9, dy: -0.5, dp: -0.25 }, { k: 0.7, dy: 0.2, dp: -0.35 }];
  const shanty = shantySet(aspect, { out: 1e9, doctor: 1e9, priest: 1e9 }, gltf);
  shanty.presets = [{ k: 1, dy: 0, dp: 0 }, { k: 0.95, dy: 0.45, dp: 0.05 }, { k: 1.1, dy: -0.4, dp: 0.1 }, { k: 0.9, dy: -0.2, dp: 0.02 }];
  const barrel = barrelSet(aspect, gltf);
  barrel.presets = [{ k: 1, dy: 0, dp: 0 }, { k: 0.92, dy: 0.2, dp: 0.03 }, { k: 1.1, dy: -0.2, dp: 0.06 }, { k: 0.96, dy: -0.1, dp: 0 }];
  const county = countySet(aspect, gltf);
  const names = ['W. S. Skinner', 'James Walker', 'George Hayes', 'Philander Stevens', 'Albert Gardner', 'Judson Mason', 'G. W. Bentley', 'James Perry', 'Joseph Floyd', 'only as Easton', 'Augustus Cummings'];
  const rollCue = { count: -99, names: [...names.map((n) => (n === 'Augustus Cummings' ? at('And Augustus Cummings', 'Augustus') : at('W. S. Skinner', n.split(' ')[0] === 'only' ? 'Easton' : n.split(' ')[0]))), at('A history of the oil region', 'twelve')],
    seven: at('The other seven') };
  rollCue.names[1] = at('W. S. Skinner', 'James'); rollCue.names[7] = at('G. W. Bentley', 'James'); rollCue.names[6] = at('Judson Mason', 'G.');
  const map = mapSet(aspect, { skinner: rollCue.names[0], walker: rollCue.names[1], hayes: rollCue.names[2], gardner: rollCue.names[4], bentley: rollCue.names[6], perry: rollCue.names[7] });
  map.presets = [{ k: 1, dy: 0, dp: 0 }, { k: 0.85, dy: 0.2, dp: -0.05 }, { k: 0.9, dy: -0.2, dp: -0.05 }, { k: 0.8, dy: 0, dp: 0 }];
  const book = bookSet(aspect);
  book.presets = [{ k: 1, dy: 0, dp: 0 }, { k: 0.8, dy: 0.15, dp: -0.1 }, { k: 0.9, dy: -0.15, dp: -0.1 }, { k: 0.75, dy: 0, dp: 0 }];
  // Drone moves, now and then (every DRONE_EVERY-th cut, outdoors): a wide lens, low over the ground, sweeping sideways
  // and flying in or out across the shot. Every other shot keeps the plain lens and the set's own slow push.
  const DRONE = {
    out: { fov: 54, sweep: 0.5, dolly: 0.22, low: 0.6 }, air: { fov: 50, sweep: 0.45, dolly: 0.2, low: 0.8 },
    room: { fov: 44, sweep: 0.2, dolly: 0.1, low: 0.9 }, flat: { fov: 40, sweep: 0.1, dolly: 0.1, low: 1 },
    still: { fov: FOV, sweep: 0, dolly: 0, low: 1 },
  };
  for (const [set, d] of [[lamp, 'room'], [section, 'flat'], [yard, 'out'], [bottle, 'room'], [valley, 'air'], [fire, 'out'], [after, 'out'],
    [will, 'flat'], [shanty, 'room'], [barrel, 'room'], [county, 'out'], [map, 'flat'], [book, 'flat']]) set.drone = DRONE[d];
  valley.presets = (key) => LAND && key === 'gushers' ? [{ k: 1, dy: 0, dp: 0 }, { k: 0.88, dy: 0.12, dp: 0.03 }, { k: 1.08, dy: -0.12, dp: 0.03 }, { k: 0.92, dy: -0.08, dp: 0 }] : null;   // keep the two wells level
  lamp.crop = (key) => key === 'fuels' ? [-0.03, BAND] : null;   // room for the price over the lamp
  bottle.crop = [0.01, 0.66];
  map.crop = (key) => key === 'wide' ? [0.03, 0.7] : null;
  will.crop = (key) => key === 'clause' ? [0, 0.66] : [0.02, 0.615];   // a tall sheet in a wide frame: come in on what is written
  hotel.drone = (key) => key === 'outside' ? DRONE.out : DRONE.room;
  fire.drone = (key) => ['quiet', 'gusher', 'arrive', 'crowd', 'acre', 'column', 'creekside'].includes(key) ? DRONE.out : DRONE.flat;   // never a low pass through the flames
  yard.drone = (key) => key === 'pump' ? DRONE.room : DRONE.out;   // the pump close-up: a tight move, clear of the derrick's legs
  const stacks = barrelStacks(aspect);
  const stackSet = { scene: stacks.scene, camera: stacks.camera, crop: [0.09, 1.01], update(T, key, u) { stacks.update(Math.min(3.99, u * 0.9)); } };
  const lampCue = { whale: at('In the 1850s', 'Whale'), camphene: at('In the 1850s', 'camphene'), coal: at('In the 1850s', 'coal.'),
    rock: at('Then someone works out', 'black'), rockPrice: at('For the same') };
  const barrelCue = { barrel: at('The wooden barrel'), oil: at('The container was worth') };

  // 2D interactions: people talking and doing what the narration tells, drawn full-frame by rouse_2d.js in the overlay.
  const TWO = { scene: new THREE.Scene(), camera: view(aspect), update() {}, is2d: true };
  TWO.scene.background = new THREE.Color(0x000000);
  const runCue = { run: at('He runs for a ravine') + 0.15, throw: at('throws them clear') - 0.5 };
  const fallCue = { gets: at('He gets up, runs'), again: at('He gets up, runs', 'falls') };

  // [starts at, set, shot, moments the shot plays to]. No 3D set stays on screen longer than 15 s at a stretch, and
  // 2D interactions never follow one another: environments and interactions alternate (checked below).
  const buried = line('In the end they put').end;
  const CUTS = [
    [0, lamp, 'close', lampCue],
    [cut('In the 1850s'), lamp, 'reader', lampCue],
    [cut('In the 1850s', 'Whale'), lamp, 'fuels', lampCue],
    [cut('In the 1850s', 'So'), TWO, 'shop'],
    [cut('Then someone works out'), lamp, 'fuels', lampCue],
    [cut('The only problem'), section, 'surface'],
    [S[1], yard, 'wide'],
    [cut('A well drilled'), section, 'drake'],
    [cut('It does not gush'), TWO, 'pump'],
    [cut('Ten barrels a day'), yard, 'pump'],
    [cut('A writer who checked'), TWO, 'writer'],
    [line('A writer who checked').start + 5.6, yard, 'pile'],
    [S[2], valley, 'rush'],
    [cut('By the summer of 1861'), TWO, 'rush'],
    [cut('Derricks replace'), valley, 'street'],
    [cut('Nearly all of those wells', 'Pumps'), TWO, 'stoker'],
    [cut('Remember the boilers'), valley, 'rush'],
    [S[3], section, 'fizz'],
    [cut('Oil in the rock', 'like'), bottle, 'sealed'],
    [cut('A shallow well'), section, 'deep'],
    [cut('But drill deeper', 'and'), bottle, 'open'],
    [cut('The gas expands'), section, 'deep'],
    [cut('A few small wells'), TWO, 'worried'],
    [cut('Because the oil'), section, 'gas'],
    [S[4], hotel, 'outside'],
    [cut('On the Buchanan farm'), fire, 'quiet'],
    [cut('On the Buchanan farm', 'It'), section, 'deep'],
    [cut('Just after supper'), fire, 'gusher'],
    [cut('It is later estimated'), fire, 'arrive'],
    [cut('Nobody here has seen'), TWO, 'celebrate'],
    [cut('A workman runs to Anthony'), hotel, 'outside'],
    [cut('A workman runs to Anthony', 'Eight'), TWO, 'argument'],
    [cut('A workman runs to Anthony', 'One'), hotel, 'room'],
    [cut('Seven of them run'), TWO, 'runout', { dimick: at('Dimick goes the other way') }],
    [cut('That errand is why'), fire, 'crowd'],
    [cut('They gather on a few'), TWO, 'gather'],
    [cut('The fires close by'), fire, 'gas'],
    [cut('The evening is damp'), TWO, 'fog'],
    [cut('Fifty yards away'), fire, 'boiler'],
    [S[5], section, 'gas'],
    [S[6], fire, 'acre'],
    [cut('An acre of ground', 'Two'), fire, 'burnyard'],
    [cut('a barn, and a great'), fire, 'barn'],
    [cut('So are the people'), TWO, 'candle', { from: cut('So are the people') }],
    [cut('Dimick is a hundred yards'), fire, 'edge'],
    [cut('He compares them'), TWO, 'candle', { from: cut('So are the people') }],
    [cut('One man has been watching'), fire, 'tiers'],
    [cut('He runs along the tops'), TWO, 'tiers', { run: at('He runs along the tops') + 0.25, fall: at('He falls into the gap') + 0.2 }],
    [line('One man has been watching').end + 0.2, fire, 'edge'],
    [cut('Another struggles out'), TWO, 'blanket'],
    [cut('He lives four hours'), fire, 'creekside'],
    [cut('A woman wades'), TWO, 'flee', { hill: at('A man climbs') }],
    [cut('Henry Rouse is within'), fire, 'near'],
    [cut('He runs for a ravine'), TWO, 'rouserun', runCue],
    [at('throws them clear') + 0.35, fire, 'wallet'],
    [cut('He falls. He pushes'), TWO, 'falls', fallCue],
    [cut('Two men go in'), fire, 'burning'],
    [cut('Two men go in', 'In'), TWO, 'drag'],
    [cut('Behind them the well'), fire, 'column'],
    [cut('Burning drops fly'), TWO, 'stillcoming', { flash: cut('Burning drops fly') - 6 }],
    [cut('Dimick says the roar'), fire, 'burning'],
    [S[7], TWO, 'roll', { count: S[7] + 0.2 }],
    [cut('Some die in the fire'), fire, 'burning'],
    [cut('A history of the oil region'), book, 'cover'],
    [cut('W. S. Skinner'), TWO, 'roll', rollCue],
    [cut('W. S. Skinner', 'George'), map, 'wide'],
    [cut('Judson Mason'), TWO, 'roll', rollCue],
    [cut('G. W. Bentley', 'James'), map, 'east'],
    [cut('A man written down'), TWO, 'roll', rollCue],
    [cut('Eight or ten more'), hotel, 'chairs'],
    [cut('And he is sure of one'), TWO, 'stillcoming', { flash: at('Ten minutes later') - 0.4, track: 1e9 }],
    [cut('One name on the list'), shanty, 'carried'],
    [cut('He lives five hours'), TWO, 'spoon'],
    [cut('Most of what he owns'), will, 'wide'],
    [cut('The county built a home'), county, 'home'],
    [cut('it is still running'), county, 'today'],
    [cut('So his is the name'), TWO, 'roll', { count: -99, names: rollCue.names.map(() => -99), others: at('There were eighteen') }],
    [S[8], fire, 'burning'],
    [cut('In the end they put'), TWO, 'bury'],
    [cut('Earth and manure', 'load'), after, 'buried'],
    [buried - 0.9, TWO, 'barrow'],
    [buried + 3.6, after, 'buried'],
    [buried + 5.6, TWO, 'smother', { out: buried + 7.0 }],
    [cut('What is left'), after, 'acre'],
    [cut('What is left', 'where'), after, 'barnleft'],
    [cut('And the well itself?'), TWO, 'flowing'],
    [cut('Then it stops for good'), after, 'stopped'],
    [S[9], valley, 'street2'],
    [cut('In February 1861'), valley, 'gushers'],
    [cut('By December the valley'), valley, 'street2'],
    [cut('Now there is more oil'), TWO, 'overflow'],
    [cut('In January 1861'), barrel, 'barrel', barrelCue],
    [cut('An entry from October'), valley, 'creek'],
    [cut('That is how you get'), valley, 'creekafter'],
    [cut('And nobody wrote'), TWO, 'buckets'],
    [cut('And nobody wrote', 'The'), valley, 'fires'],
    [S[10], stackSet, 'stacks'],
    [cut('And on one evening'), TWO, 'roll', { count: cut('And on one evening') + 0.1, names: rollCue.names.map((_, i) => at('And on one evening', 'Twelve') + i * 0.05), seven: at('And on one evening', 'Seven') }],
    [cut('One more clause'), will, 'clause'],
    [cut('Rouse does not name them'), TWO, 'gentlemen', { smith: at('Rouse does not name them', 'Uriah'), wheeler: at('Rouse does not name them', 'E.') }],
    [cut('The will was proved'), county, 'today', { bare: true }],   // the sum goes up over this one
    [cut('And the two men who carried'), TWO, 'named', { names: at('And the two men who carried') + 0.2, shake: at('A hundred dollars each') }],
  ];
  globalThis.CUTS_DEBUG = CUTS.map(([t, set, key]) => [t, Object.entries({ lamp, section, yard, bottle, valley, hotel, fire, after, will, shanty, barrel, county, stackSet, map, book }).find(([, v]) => v === set)?.[0] || '2d', key]);
  {
    const end = (i) => i + 1 < CUTS.length ? CUTS[i + 1][0] : tl.duration;
    let runStart = 0;
    const bad = [];
    CUTS.forEach(([t, set], i) => {
      if (i > 0 && !(t > CUTS[i - 1][0])) bad.push(`cut ${i} out of order at ${t.toFixed(1)}`);
      if (i > 0 && set.is2d && CUTS[i - 1][1].is2d) bad.push(`two 2D shots in a row at ${t.toFixed(1)}`);
      if (i === 0 || set !== CUTS[i - 1][1]) runStart = t;
      if (!set.is2d && end(i) - runStart > 15.05) bad.push(`one environment for ${(end(i) - runStart).toFixed(1)} s from ${runStart.toFixed(1)}`);
    });
    if (bad.length) throw new Error(bad.join('; '));
  }
  // No view is held longer than about 4.5 s: a longer shot is split into parts that re-frame the same subject from other
  // angles. The set still plays the whole shot (u and dur stay those of the shot); only the camera moves.
  const CLAUSE = [{ k: 1, dy: 0, dp: 0 }, { k: 0.96, dy: 0, dp: -0.1 }, { k: 1, dy: 0, dp: -0.05 }, { k: 0.96, dy: 0, dp: 0 }];   // straight on: the line has to be read
  const PRESETS = [{ k: 1, dy: 0, dp: 0 }, { k: 0.6, dy: 0.55, dp: 0.04 }, { k: 1.2, dy: -0.5, dp: 0.1 }, { k: 0.75, dy: -0.25, dp: -0.02 }];
  // The drone move: only on every fourth outdoor cut, and only on the first view of it.
  const DRONE_EVERY = 4, droneCut = new Set();
  CUTS.filter(([, set, key]) => !set.is2d && set.drone && (typeof set.drone === 'function' ? set.drone(key) : set.drone).low < 0.9)
    .forEach((c, k) => { if (k % DRONE_EVERY === 1) droneCut.add(c); });
  const SHOTS = [];
  CUTS.forEach((c, i) => {
    const [t0, set, key, times] = c;
    const t1 = i + 1 < CUTS.length ? CUTS[i + 1][0] : tl.duration, n = set === stackSet || set.is2d ? 1 : Math.ceil((t1 - t0) / 4.5);
    for (let j = 0; j < n; j++) SHOTS.push([t0 + ((t1 - t0) * j) / n, set, key, times, j, t0, t1, droneCut.has(c) && j === 0]);
  });
  for (let i = 1; i < SHOTS.length; i++) if (!(SHOTS[i][0] > SHOTS[i - 1][0])) throw new Error(`shot ${i} out of order`);

  // [from, to, draw(g, W, H, alpha, u, T)]: flat graphics, faded in and out.
  const word = at;
  const OVER = [
    [word('Ten barrels a day'), word('A writer who checked'), (g, W, H, a, u, T) => card(g, W, H, 0.5, 0.12, [[T < word('Ten barrels a day', 'Forty') ? '10 barrels a day' : '40 a day, briefly', GOLD, 84, 900], ['hand pump']], a)],
    [word('A writer who checked'), S[2] - 0.3, (g, W, H, a) => card(g, W, H, 0.5, 0.12, [['1859: about', CREAM, 56], ['2,000 barrels', GOLD, 92, 900]], a)],
    [word('It is enough to start'), S[3] - 0.3, (g, W, H, a, u, T) => card(g, W, H, 0.5, 0.1, [[fmt(valley.count(T)), GOLD, 110, 900], ['wells', CREAM, 52]], a)],
    [word('A few small wells'), word('Because the oil') - 0.2, (g, W, H, a) => card(g, W, H, 0.5, 0.11, [['1860: 40 barrels a day', GOLD, 64, 900], ['flowing by itself']], a)],
    [S[4], word('On the Buchanan farm') - 0.2, (g, W, H, a, u, T) => card(g, W, H, 0.5, 0.12, [['April 17, 1861', GOLD, 84, 900], ['Fort Sumter: April 12', CREAM, 52]], a, T > word('Five days earlier') ? 2 : 1)],
    [word('On the Buchanan farm'), word('Just after supper') - 0.2, (g, W, H, a, u, T) => card(g, W, H, 0.5, 0.1, [['The Buchanan farm', GOLD, 72, 900], ['east bank of Oil Creek'], ['an old well, being drilled deeper']], a, T > word('On the Buchanan farm', 'It') ? 3 : 2)],
    [word('It is later estimated'), word('Nobody here has seen'), (g, W, H, a, u, T) => card(g, W, H, 0.5, 0.12, [['3,000 barrels a day', GOLD, 76, 900], ['biggest well that week: 20', CREAM, 52]], a, T > word('The biggest well in') ? 2 : 1)],
    [word('A workman runs to Anthony', 'One'), word('Seven of them run') - 0.2, (g, W, H, a, u, T) => T < word('Another is his clerk')
      ? card(g, W, H, 0.5, 0.15, [['Henry Rouse, 37', GOLD, 72, 900], ['holds the lease on the well'], ['schoolteacher, lumberman,'], ['state legislator']], a, T > word('A workman runs to Anthony', 'once') ? 4 : 2)
      : card(g, W, H, 0.5, 0.12, [['George Dimick', GOLD, 72, 900], ['his clerk']], a)],
    [S[5], S[6] - 0.05, (g, W, H, a, u) => clockFace(g, W, H, Math.min(18, 18 * smooth(u / (S[6] - S[5] - 1.2))), a)],
    [word('An acre of ground', 'Two'), word('So are the people') - 0.1, (g, W, H, a, u, T) => card(g, W, H, 0.5, 0.14, [['Alight in the same instant', GOLD, 56, 900], ['2 wells and their tanks'], ['a barn'], ['a great many full barrels']], a,
      2 + (T > word('a barn, and a great') ? 1 : 0) + (T > word('a great many full') ? 1 : 0))],
    [word('Dimick is a hundred yards'), word('He compares them') - 0.1, (g, W, H, a) => card(g, W, H, 0.5, 0.1, [['George Dimick', GOLD, 64, 900], ['100 yards away, running back']], a)],
    [word('One man has been watching'), word('He runs along the tops') - 0.1, (g, W, H, a) => card(g, W, H, 0.5, 0.1, [['Two tiers of barrels', GOLD, 64, 900], ['against the foot of the hill']], a)],
    [word('He lives four hours'), word('A woman wades') - 0.1, (g, W, H, a) => card(g, W, H, 0.5, 0.1, [['He lives 4 hours', CREAM, 64, 900]], a)],
    [word('Henry Rouse is within'), word('He runs for a ravine') - 0.1, (g, W, H, a) => card(g, W, H, 0.5, 0.1, [['Henry Rouse', GOLD, 72, 900], ['20 feet from the well']], a)],
    [word('Behind them the well', 'under'), word('Dimick says the roar') - 0.1, (g, W, H, a, u, T) => card(g, W, H, 0.5, 0.08, [['Smoke: 100 feet higher', CREAM, 52, 900], ['burning oil falling in arcs', CREAM, 46]], a, T > word('Burning drops fly') ? 2 : 1)],
    [word('An older account'), word('Some die in the fire') - 0.1, (g, W, H, a) => card(g, W, H, LAND ? 1.13 : 0.5, LAND ? 0.4 : 0.5, [['15 in an older account (1865)', CREAM, 50, 900]], a)],
    [word('Eight or ten more'), word('And he is sure of one') - 0.2, (g, W, H, a, u, T) => T < word('Of the eight men who')
      ? card(g, W, H, 0.5, 0.1, [['8 or 10 more', GOLD, 80, 900], ['maimed or disfigured for life']], a)
      : card(g, W, H, 0.5, 0.1, [['8 men in the room', CREAM, 60, 900], ['1 not hurt', GOLD, 76, 900]], a, T > word('Of the eight men who', 'Dimick') ? 2 : 1)],
    [word('Ten minutes later'), word('One name on the list') - 0.2, (g, W, H, a) => card(g, W, H, 0.5, 0.1, [['Ten minutes later:', CREAM, 52], ['4 times as many', GOLD, 84, 900]], a)],
    [word('He lives five hours'), word('Most of what he owns') - 0.2, (g, W, H, a) => card(g, W, H, 0.5, 0.1, [['He lives 5 hours', CREAM, 60, 900]], a)],
    [word('it is still running'), word('So his is the name') - 0.2, (g, W, H, a) => card(g, W, H, 0.5, 0.1, [['The Rouse Estate', GOLD, 68, 900], ['still running']], a)],
    [word('What was left after'), word('And the two men who carried') - 0.2, (g, W, H, a) => card(g, W, H, 0.5, 0.1, [['$186,000', GOLD, 92, 900], ['the balance, to Warren County']], a)],
    [word('The well burns for three days'), word('In the end they put') - 0.1, (g, W, H, a, u, T) => days(g, W, H, clamp01(u / 2.2), a)],
    [word('What is left', 'where'), word('And the well itself?') - 0.2, (g, W, H, a) => card(g, W, H, 0.5, 0.12, [['Burned', GOLD, 60, 900], ['2 wells and their tanks'], ['a barn'], ['the barrels']], a)],
    [word('And the well itself?', 'about'), word('Then it stops for good') + 1.5, (g, W, H, a) => card(g, W, H, 0.5, 0.1, [['1,000 barrels a day', GOLD, 72, 900], ['for one more week']], a)],
    [word('In February 1861'), word('Now there is more oil'), (g, W, H, a, u, T) => card(g, W, H, 0.5, 0.12, T < word('By December the valley')
      ? [['February 1861', CREAM, 52], ['150 barrels a day', GOLD, 80, 900]] : [['December 1861', CREAM, 52], ['6,000+ a day', GOLD, 88, 900]], a)],
    [word('In January 1861'), word('The wooden barrel') - 0.2, (g, W, H, a, u, T) => {
      const k = smooth((T - word('Within a year or so', 'ten')) / 1.4);
      card(g, W, H, 0.5, 0.12, [['A barrel of oil', CREAM, 52], [k < 1 ? `$${(10 - 9.9 * k).toFixed(2)}` : '10¢', k > 0 ? RED : GOLD, 120, 900]], a);
    }],
    [word('The container was worth'), word('An entry from October') - 0.2, (g, W, H, a) => card(g, W, H, 0.5, 0.1, [['20x', GOLD, 130, 900], ['the barrel against its contents', CREAM, 46]], a)],
    [word('That is how you get'), word('And nobody wrote') - 0.1, (g, W, H, a) => card(g, W, H, 0.5, 0.12, [['1859: 2,000 barrels', CREAM, 64, 900], ['1861: 2 million', GOLD, 92, 900]], a)],
  ];

  let CUR = null;   // the 2D interaction on screen, if any
  const film = {
    scene: lamp.scene, camera: lamp.camera, fps: FPS, duration: tl.duration,
    update(T) {
      let i = SHOTS.length - 1;
      while (i > 0 && SHOTS[i][0] > T) i--;
      const [, set, key, times, v, start, end, drone] = SHOTS[i];
      CUR = set.is2d ? { name: key, start, cues: times } : null;
      if (set.camera.fov !== FOV && set.camera.isPerspectiveCamera) { set.camera.fov = FOV; set.camera.updateProjectionMatrix(); }
      LAST = null;
      if (LAND && set.camera.isPerspectiveCamera) widen(set.camera, ASPECT, ...((typeof set.crop === 'function' ? set.crop(key) : set.crop) || []));
      set.update(T, key, T - start, end - start, times);
      if (LAST && (v > 0 || drone)) {
        let { target, d, yaw, pitch, rise } = LAST;
        if (v > 0) { const P = (key === 'clause' ? CLAUSE : (typeof set.presets === 'function' ? set.presets(key) : set.presets) || PRESETS)[v % 4]; d *= P.k; yaw += P.dy; pitch += P.dp; }
        if (drone) {
          const D = typeof set.drone === 'function' ? set.drone(key) : set.drone;
          const t0 = SHOTS[i][0], t1 = i + 1 < SHOTS.length ? SHOTS[i + 1][0] : tl.duration, s = smooth((T - t0) / (t1 - t0));
          const side = i % 2 ? 1 : -1, fly = (i >> 1) % 2 ? 2 * s - 1 : 1 - 2 * s;
          set.camera.fov = D.fov; set.camera.updateProjectionMatrix();
          d *= 1 + D.dolly * fly; yaw += side * D.sweep * (2 * s - 1); pitch = Math.min(1.52, Math.max(0.04, pitch * D.low));
        }
        orbit(set.camera, target, d, yaw, pitch, rise);
        set.scene.traverse((o) => { if (o.isSprite && o.h && o.visible) fit([o], set.camera); });
      }
      film.scene = set.scene; film.camera = set.camera;
    },
    overlay(g, T, W, H) {
      if (CUR) {
        g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
        const rel = (t) => Array.isArray(t) ? t.map(rel) : t - CUR.start;
        const cues = CUR.cues ? Object.fromEntries(Object.entries(CUR.cues).map(([k, t]) => [k, k === 'zoom' ? t : rel(t)])) : {};
        draw2d(g, CUR.name, T - CUR.start, cues, W, H);
      }
      // Cards and counters are laid out on the portrait frame; in landscape that frame sits in the middle, scaled to the band.
      const land = W > H, k = land ? H / (1920 * BAND) : 1;
      g.save();
      if (land) { g.translate(W / 2 - 540 * k, 0); g.scale(k, k); }
      for (const [a, b, draw] of OVER) {
        if (T < a || T > b) continue;
        const alpha = smooth((T - a) / 0.3) * (1 - smooth((T - (b - 0.3)) / 0.3));
        draw(g, land ? 1080 : W, land ? 1920 : H, alpha, T - a, T);
      }
      g.restore();
      // A white flash at ignition; black at the start and the end.
      const flash = T > S[6] ? 0.85 * clamp01(1 - (T - S[6]) / 0.15) : 0;
      if (flash > 0) { g.fillStyle = `rgba(255,244,214,${flash})`; g.fillRect(0, 0, W, H); }
      const black = Math.max(1 - smooth(T / 0.6), smooth((T - (tl.duration - 2.2)) / 1.8));
      if (black > 0) { g.fillStyle = `rgba(0,0,0,${black})`; g.fillRect(0, 0, W, H); }
      if (land) { g.save(); g.translate(W / 2, H * CAPTION_Y / BAND); g.scale(CAPTION_K, CAPTION_K); drawCaptions(g, T, 0, 0, tl.captions, 0); g.restore(); }
      else drawCaptions(g, T, W, H, tl.captions, CAPTION_Y);
    },
  };
  return film;
}
