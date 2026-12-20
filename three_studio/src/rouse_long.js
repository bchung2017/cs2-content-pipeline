// The long Rouse film (scripts/rouse_long.md), from 0:15 on; the cold open is the published 15 s film, joined on in
// rouse_long_audio.py mix. Infographic sets (a lamp, cross-sections, the valley, the well, the hotel, the will, the
// county), cut on the narration's word timings in rouse_long_timeline.json. Built after drama.js; no figures.
// Everything is a pure function of film time.
import * as THREE from 'three';
import { drawCaptions } from './captions.js';
import { buildShot as well, blobSet, facetedBlob, rng, derrick } from './rouse_fire.js';
import { buildShot as barrelStacks } from './barrel_stacks.js';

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
function orbit(camera, target, d, yaw, pitch, rise = 0.3) {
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
function lampSet(aspect) {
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
      const push = smooth(u / dur);
      if (key === 'close') orbit(camera, V(0, 1.6, 0), lerp(8.5, 7, push), 0.25, 0.2, 0.3);
      else orbit(camera, V(0, 1.2, 0), lerp(17, 15.5, push), 0.05 * Math.sin(u * 0.2), 0.55, 0.3);
      fit(tags, camera);
    },
  };
}

// ---- 2. Cross-section of the ground at a well. 1 unit = 2 feet. Drake's oil at 69.5 ft; a deeper sand full of gas.
function sectionSet(aspect, cue) {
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
function valleySet(aspect, cue) {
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
        const w = wells[i], k = late ? 1 : clamp01(n - i);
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
      big.forEach((t, i) => { t.visible = key === 'gushers' && u > 0.6 + i * 1.2; });
      const push = smooth(u / dur);
      if (key === 'rush') orbit(camera, V(0, 0, lerp(-80, -200, push)), lerp(330, 380, push), 0.15, 0.62, 0.25);
      else if (key === 'gushers') orbit(camera, V((wells[60].p.x + wells[69].p.x) / 2, 0, (wells[60].p.z + wells[69].p.z) / 2), lerp(200, 180, push), 0, 0.7, 0);
      else if (key === 'creek' || key === 'creekafter') orbit(camera, V(0, 0, lerp(-150, -330, push)), 380, 0.05, 0.75, 0.2);
      else orbit(camera, V(0, 0, lerp(-120, -220, push)), 360, -0.1, 0.6, 0.2);   // fires, wide
      fit(big, camera);
    },
  };
}

// ---- 4. Anthony's Hotel: the outside at dusk, and the sitting room with its eight chairs.
function hotelSet(aspect, cue) {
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
  const panes = [];
  for (const [x, y] of [[-5.5, 2.3], [-2, 2.3], [2, 2.3], [5.5, 2.3], [-5.5, 6.6], [-2, 6.6], [2, 6.6], [5.5, 6.6]]) {
    const p = box(out, basic(0x2a2030), 1.8, 2.2, 0.1, x, y, -15.95);
    panes.push(p);
  }
  const sitting = panes[2];
  const c = document.createElement('canvas'); c.width = 1024; c.height = 160;
  const g = c.getContext('2d');
  g.fillStyle = '#2a1e16'; g.fillRect(0, 0, 1024, 160);
  g.textAlign = 'center'; g.textBaseline = 'middle'; setFont(g, 84, 900); g.fillStyle = '#e8d8b0'; g.fillText("ANTHONY'S HOTEL", 512, 84);
  const signTex = new THREE.CanvasTexture(c); signTex.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(10, 1.56), new THREE.MeshBasicMaterial({ map: signTex }));
  sign.position.set(0, 5.4, -13.0); out.add(sign);
  for (let i = 0; i < 14; i++) {
    const h = 30 + rand() * 30;
    const m = new THREE.Mesh(new THREE.ConeGeometry(50 + rand() * 30, h, 5, 1), basic(0x221a2c));
    m.position.set(-300 + i * 45, h / 2 - 2, -200 - rand() * 60); out.add(m);
  }
  const windowGlow = glow(out, V(2, 2.3, -15.4), 7);
  // The sitting room.
  const room = new THREE.Group(); room.position.set(0, 0, 100); scene.add(room);
  box(room, flat(0x7a5a3c), 14, 6, 0.2, 0, 3, -5);
  box(room, flat(0x6a4a30), 0.2, 6, 12, -7, 3, 1);
  box(room, flat(0x4a3523), 14, 0.1, 12, 0, -0.05, 1);
  const door = new THREE.Group(); door.position.set(4.2, 0, -4.9); room.add(door);
  box(door, flat(0x4a3020), 1.6, 3.2, 0.12, 0.8, 1.6, 0);
  const night = box(room, basic(0x2a2440), 1.6, 3.2, 0.05, 5.0, 1.6, -4.97);
  box(room, flat(0x5a3a22), 3.4, 0.14, 1.8, 0, 1.2, 0);
  for (const [x, z] of [[-1.5, -0.6], [1.5, -0.6], [-1.5, 0.6], [1.5, 0.6]]) box(room, flat(0x3a2414), 0.12, 1.2, 0.12, x, 0.6, z);
  const lampAt = V(0, 1.6, 0);
  const lamp = new THREE.Mesh(new THREE.IcosahedronGeometry(0.1, 0), basic(0xffe2a0)); lamp.position.copy(lampAt); room.add(lamp);
  glow(room, lampAt, 2.6);
  const light = new THREE.PointLight(0xffb060, 9, 0, 1.4); light.position.set(0, 2.2, 0.5); room.add(light);
  const chairMat = () => flat(0x6a4426);
  const chairs = Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2 + 0.2, ch = new THREE.Group(), mat = chairMat();
    box(ch, mat, 0.7, 0.08, 0.7, 0, 0.7, 0);
    box(ch, mat, 0.7, 0.9, 0.08, 0, 1.15, -0.32);
    for (const [x, z] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) box(ch, mat, 0.07, 0.7, 0.07, x, 0.35, z);
    const r = 2.5, x = Math.cos(a) * r * 1.15, z = Math.sin(a) * r * 0.8;
    ch.position.set(x, 0, z); ch.rotation.y = Math.atan2(-x, -z) + Math.PI;
    room.add(ch);
    return { ch, mat, x, z, yaw: ch.rotation.y, kick: (rand() - 0.5) * 1.2, back: 0.6 + rand() * 0.8 };
  });
  const DIMICK = 3;
  const lit = new THREE.Color(0xffc46a), unlit = new THREE.Color(0x2a2030), wood = new THREE.Color(0x6a4426), burnt = new THREE.Color(0x140c08);

  return {
    scene, camera,
    update(T, key, u, dur) {
      out.visible = key === 'outside'; room.visible = !out.visible;
      const f = 1 + 0.06 * Math.sin(T * 19);
      panes.forEach((p, i) => p.material.color.copy(unlit).lerp(lit, i === 2 || i === 0 || i === 5 ? 1 : 0.35 * (i % 2)));
      sitting.material.color.copy(lit).multiplyScalar(f);
      windowGlow.material.opacity = 0.8;
      light.intensity = 9 * f;
      door.rotation.y = -1.4 * smooth((T - cue.workman) / 0.4);
      night.material.color.setHex(T > cue.workman ? 0x6a7aa0 : 0x2a2440);
      chairs.forEach((c, i) => {
        const go = i === DIMICK ? cue.dimick : cue.runs + i * 0.06;
        const k = smooth((T - go) / 0.5);
        c.ch.position.set(c.x * (1 + 0.25 * c.back * k), 0, c.z * (1 + 0.25 * c.back * k));
        c.ch.rotation.y = c.yaw + c.kick * k;
        const scorch = key === 'chairs' && i !== DIMICK ? smooth((u - 1.2 - i * 0.15) / 0.8) : 0;
        c.mat.color.copy(wood).lerp(burnt, scorch);
        c.mat.emissive = c.mat.emissive || new THREE.Color();
      });
      const push = smooth(u / dur);
      if (key === 'outside') orbit(camera, V(0, 5, -18), lerp(52, 46, push), 0.25, 0.1, 0.35);
      else if (key === 'chairs') orbit(camera, V(0, 0.6, 100), lerp(14, 13, push), 0.4, 0.85, 0.3);
      else orbit(camera, V(0.6, 0.8, 99.6), lerp(15, 13.5, push), 0.35, 0.62, 0.3);
    },
  };
}

// ---- 5. The well on the Buchanan farm, from its first flow to the fire and after (rouse_fire.js, plus a boiler).
function wellSet(aspect, cue) {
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
  return {
    scene, camera,
    update(T, key, u, dur) {
      b.update(T); updateSmoke(T); updateEmbers(T);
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
      else if (key === 'wallet') orbit(camera, V(2.6, 0.4, 29), lerp(10, 9, push), 0.1, 0.22, 0.5);
      else orbit(camera, V(0, 14, 0), lerp(120, 110, push), -0.15, 0.12, 0.3);   // burning, wide
      camera.position.x += shake * Math.sin(T * 53); camera.position.y += shake * Math.sin(T * 71 + 1);
      fit([boilerTag, heightTag, acreTag], camera);
    },
  };
}

// ---- 6. After: the well buried under earth, then flowing on its own for a week, then still.
function afterSet(aspect, cue) {
  const b = well(aspect, { gush: cue.flow, gasStart: 1e6, ignite: 1e6, figures: false, flash: false });
  const { scene } = b, camera = view(aspect, 3000);
  scene.traverse((m) => { if (m.isMesh && m.material.color && m.material.color.getHex() === 0x7a5632) m.material = flat(0x241a14); });
  const mound = new THREE.Mesh(new THREE.SphereGeometry(7, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), flat(0x3a2c1e));
  scene.add(mound);
  const flowTag = tag(scene, [['1,000 a day', GOLD, 1, 900], ['for one more week']], 0.08);
  flowTag.position.set(0, 14.5, 0);
  return {
    scene, camera,
    update(T, key, u, dur) {
      // Stopped: freeze the flow by holding the well's clock before its start.
      b.update(key === 'stopped' ? cue.flow - 1 : T);
      mound.scale.set(1, key === 'buried' ? smooth(u / 2.5) * 0.6 + 0.001 : 0.25, 1);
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
function shantySet(aspect, cue) {
  const scene = new THREE.Scene(), camera = view(aspect);
  scene.background = new THREE.Color(0x070504);
  const wall = flat(0x8a5e38), seam = flat(0x6f4a2b), ink = basic(INK);
  box(scene, wall, 9, 3.4, 0.2, 0, 1.7, -2.8);
  for (let x = -4.25; x < 4.5; x += 0.55) box(scene, seam, 0.03, 3.4, 0.02, x, 1.7, -2.69);
  box(scene, flat(0x4a3523), 9, 0.1, 10, 0, -0.05, 2);
  const pane = box(scene, basic(0xff7a1e), 0.8, 0.95, 0.02, 1.2, 1.85, -2.68);
  for (const [w, h, x, y] of [[0.96, 0.07, 1.2, 2.36], [0.96, 0.07, 1.2, 1.34], [0.07, 1.09, 0.76, 1.85], [0.07, 1.09, 1.64, 1.85], [0.04, 0.95, 1.2, 1.85], [0.8, 0.04, 1.2, 1.85]]) box(scene, ink, w, h, 0.05, x, y, -2.66);
  box(scene, ink, 2.2, 0.12, 0.85, -0.15, 0.4, -1.0);
  for (const x of [-1.2, 0.9]) for (const z of [-1.38, -0.62]) box(scene, ink, 0.08, 0.4, 0.08, x, 0.2, z);
  box(scene, flat(0x3b2a1f), 2.0, 0.14, 0.82, -0.15, 0.53, -1.0);
  box(scene, flat(0x8b7a66), 0.42, 0.1, 0.6, -0.98, 0.6, -1.0);
  const LAMP = V(-1.5, 1.12, -2.1);
  box(scene, ink, 0.5, 0.86, 0.5, LAMP.x, 0.43, LAMP.z);
  const flame = new THREE.Mesh(new THREE.IcosahedronGeometry(0.055, 0), basic(0xffe2a0)); flame.position.copy(LAMP); scene.add(flame);
  const halo = glow(scene, LAMP, 1.1);
  const lamp = new THREE.PointLight(0xffa24e, 0, 0, 1.7); lamp.position.set(LAMP.x + 0.3, 1.3, -1.6);
  const outside = new THREE.PointLight(0xff5a14, 0, 0, 1.7); outside.position.set(1.2, 1.8, -2.0);
  scene.add(lamp, outside, new THREE.HemisphereLight(0x6a5a70, 0x2a1c12, 0.12));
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
      if (key === 'lamp') orbit(camera, V(-1.3, 0.95, -1.9), lerp(3.0, 2.5, push), 0.15, 0.12, 0.2);
      else orbit(camera, V(-0.05, 0.9, -1.6), lerp(7.4, 6.6, push), 0.05, 0.12, 0.3);
    },
  };
}

// ---- 9. A barrel of oil and what it was worth.
function barrelSet(aspect) {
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
function countySet(aspect) {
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

  const lamp = lampSet(aspect);
  const sCue = {
    drill: [at('August 1859'), at('August 1859', 'strikes') + 0.6], pump: at('They lift it out'),
    deep: [at('But drill deeper'), at('But drill deeper', 'opened')], open: at('The gas expands'),
    gas: at('Because the oil'), unseen: at('Because the oil', 'cannot'),
  };
  const section = sectionSet(aspect, sCue);
  const vCue = {
    start: at('It is enough to start'), n75: at('Fifteen months after'), n800: at('By the summer of 1861', 'about'),
    trees: at('Derricks replace'), boilers: at('And every steam engine', 'boiler'), remember: at('Remember the boilers'),
    fires: at('And nobody wrote'),
  };
  const valley = valleySet(aspect, vCue);
  const hotel = hotelSet(aspect, { workman: at('A workman runs in') + 0.2, runs: at('Everyone runs to see') + 0.2, dimick: at('Everyone but one', 'who') });
  const wCue = {
    gush: at('What they find') - 4, gas: at('A crowd gathers'), ignite: S[6], wallet: at('As he runs he pulls', 'throws'),
    out: at('It burns for three days', 'days') + 10,
  };
  const fire = wellSet(aspect, wCue);
  const after = afterSet(aspect, { flow: at('And the well itself?') });
  const wCues = {
    father: at('Five hundred dollars a year'), friends: at('Two friends owe him'), boy: at('Five hundred dollars to his hired'),
    namesake: at('Five hundred to a child'), mare: at('His black mare'), eight: at('Then, clause eight'),
    half: at('Half for the roads'), mother: at('His last instruction', 'Bury'), nineteen: at('Clause nineteen, in full'),
  };
  const will = willSet(aspect, wCues);
  const shanty = shantySet(aspect, { out: at('About five hours after', 'dead') + 0.2 });
  const barrel = barrelSet(aspect);
  const county = countySet(aspect);
  const stacks = barrelStacks(aspect);
  const stackSet = { scene: stacks.scene, camera: stacks.camera, update(T, key, u) { stacks.update(Math.min(3.99, u * 0.9)); } };
  const lampCue = { whale: at('In the 1850s', 'Whale'), camphene: at('In the 1850s', 'camphene'), coal: at('In the 1850s', 'coal.'),
    rock: at('Then someone works out', 'black'), rockPrice: at('For the same') };
  const barrelCue = { barrel: at('The wooden barrel'), oil: at('The container was worth') };

  // [starts at, set, shot, moments the shot plays to]
  const SHOTS = [
    [0, lamp, 'close', lampCue],
    [cut('In the 1850s', 'Whale'), lamp, 'fuels', lampCue],
    [cut('The only problem'), section, 'surface'],
    [S[1], section, 'drake'],
    [cut('They lift it out'), section, 'pump'],
    [S[2], valley, 'rush'],
    [S[3], section, 'fizz'],
    [cut('A shallow well'), section, 'deep'],
    [cut('Because the oil'), section, 'gas'],
    [S[4], hotel, 'outside'],
    [cut('One of them is Henry'), hotel, 'room'],
    [cut('They need barrels') + 0.2, fire, 'gusher'],
    [cut('Everyone runs to see'), hotel, 'room'],
    [cut('What they find'), fire, 'gusher'],
    [cut('A crowd gathers'), fire, 'crowd'],
    [cut('The evening is damp'), fire, 'gas'],
    [cut('Fifty yards away'), fire, 'boiler'],
    [S[5], fire, 'clock'],
    [S[6], fire, 'acre'],
    [cut('As he runs he pulls'), fire, 'wallet'],
    [cut('Two men go in'), fire, 'burning'],
    [cut('Behind them the well'), fire, 'column'],
    [cut('It burns for three days'), fire, 'burning'],
    [cut('In the end they put'), after, 'buried'],
    [cut('And the well itself?'), after, 'flowing'],
    [cut('Then it stops for good'), after, 'stopped'],
    [cut('Nineteen people die'), shanty, 'room'],
    [cut('Of the eight men'), hotel, 'chairs'],
    [S[7], shanty, 'room'],
    [cut('He cannot hold a pen'), will, 'wide'],
    [cut('A doctor comes'), shanty, 'room'],
    [cut('His last instruction'), will, 'close'],
    [cut('About five hours after'), shanty, 'lamp'],
    [S[8], valley, 'gushers'],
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
      const [start, set, key, times] = SHOTS[i];
      const end = i + 1 < SHOTS.length ? SHOTS[i + 1][0] : tl.duration;
      set.update(T, key, T - start, end - start, times);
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
