// The 15 s film: the barrel stacks (0 - 4 s), then one continuous take at the well (4 - 15 s):
// pumping at 20 barrels a day, the well starts to flow, gas spreads, it ignites, fade to black.
import * as THREE from 'three';
import { buildShot as barrelStacks, label } from './barrel_stacks.js';
import { drawCaptions } from './captions.js';
import { buildShot as well, blobSet, facetedBlob, rng } from './rouse_fire.js';

export const FPS = 30;
export const DURATION = 15;
// Timed to the narration: line 1 ends at 5.1 s, line 3 starts at 7.9 s, line 4 ends at 12.4 s, ignition at 13.0 s.
const CUT = 5.3;                              // film time at which the well take starts
const GUSH = 2.6, GAS = 5.6, IGNITE = 7.7;    // times within the well take
const END = DURATION - CUT;

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };

function wellExtras(scene, camera) {
  const rand = rng(1859);
  const wood = new THREE.MeshLambertMaterial({ color: 0x7a5632, flatShading: true });

  // Walking beam: rocks while the well is pumped, stops when it starts to flow.
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.3, 0.35), wood);
  post.position.set(-3.4, 1.65, 0.9);
  const pivot = new THREE.Group();
  pivot.position.set(-3.4, 3.35, 0.9);
  pivot.add(new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.28, 0.28), wood));
  scene.add(post, pivot);

  // Steam from the engine house stack, for as long as the engine runs.
  const puffs = blobSet(scene, 8, facetedBlob(rand, 0), (i, t, o) => {
    const age = (t + i * 0.2) % 1.6;
    if (t - age > GUSH - 0.3) return;
    o.pos.set(-11.2 + 0.5 * age, 6.6 + 2.4 * age, -2.6);
    o.rot.set(i, age * 2, 0);
    o.scale = 0.3 + 0.8 * Math.sin(Math.PI * age / 1.6);
    o.color.setRGB(0.78, 0.78, 0.8);
  });

  // Barrels, lying on their sides in a pile three deep: two in the pumping years, then as fast as they can be rolled in.
  const slots = [];
  for (let row = 0; row < 6; row++) for (let deep = 0; deep < 3; deep++) for (let i = 0; i < 6 - row; i++) {
    slots.push([3.0 + (i + row * 0.5) * 0.92, 0.45 + row * 0.8, 4.2 + deep * 1.25]);
  }
  const COUNT = slots.length;
  const barrels = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.45, 0.45, 1.15, 10),
    new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), COUNT);
  barrels.frustumCulled = false;
  const tone = new THREE.Color();
  for (let k = 0; k < COUNT; k++) barrels.setColorAt(k, tone.setHex(0x8a5a2c).multiplyScalar(0.7 + 0.6 * rand()));
  scene.add(barrels);
  const arrive = (k) => (k === 0 ? -1 : k === 1 ? 1.4 : GUSH + 0.7 + 3.0 * Math.pow((k - 2) / (COUNT - 3), 0.8));
  const dummy = new THREE.Object3D();
  function placeBarrels(t) {
    for (let k = 0; k < COUNT; k++) {
      const s = clamp01((t - (arrive(k) - 0.6)) / 0.6);
      const e = 1 - Math.pow(1 - s, 3);
      const [x, y, z] = slots[k];
      dummy.position.set(x + (1 - e) * 13, y + (1 - e) * 2, z);
      dummy.rotation.set(Math.PI / 2, (1 - e) * 14, 0);   // on its side, end towards the camera, rolling in
      dummy.scale.setScalar(s > 0 ? 1 : 0);
      dummy.updateMatrix();
      barrels.setMatrixAt(k, dummy.matrix);
    }
    barrels.instanceMatrix.needsUpdate = true;
  }

  const rate = label(scene, '20 a day', 0.5, 140);

  // People: standing until it ignites, then running away from the well and towards the camera.
  const cloth = new THREE.MeshLambertMaterial({ color: 0x3a3026, flatShading: true });
  const people = [[-5.2, 6.5], [-3.4, 8.2], [1.2, 9], [-7, 4.5], [-1, 6.8], [-9, 8.8], [2.2, 11], [-13, 5.5]].map(([x, z], i) => {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.15, 0.3), cloth);
    body.position.y = 0.6;
    const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 0), cloth);
    head.position.y = 1.4;
    g.add(body, head);
    g.scale.setScalar(1.35);
    scene.add(g);
    const len = Math.hypot(x, z + 8);
    return { g, x, z, dx: x / len, dz: (z + 8) / len, delay: 0.12 + i * 0.04, face: rand() * 3 };
  });

  // Full-frame overlays fixed to the camera: a white flash at ignition and the fade to black at the end.
  scene.add(camera);
  const overlay = (color, order) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(6, 6),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthTest: false, depthWrite: false }));
    m.position.z = -1;
    m.renderOrder = order;
    camera.add(m);
    return m.material;
  };
  const white = overlay(0xfff4d6, 999), black = overlay(0x000000, 1000);

  const look = new THREE.Vector3();
  return (t) => {
    const u = t - IGNITE;
    pivot.rotation.z = 0.2 * Math.sin(t * 5.5) * (1 - smooth((t - (GUSH - 0.6)) / 0.5));
    puffs(t);
    placeBarrels(t);

    for (const p of people) {
      const r = u - p.delay;
      const d = r > 0 ? 14 * (r - (1 - Math.exp(-3 * r)) / 3) : 0;
      p.g.position.set(p.x + p.dx * d, r > 0 ? 0.18 * Math.abs(Math.sin(r * 16)) : 0, p.z + p.dz * d);
      p.g.rotation.set(r > 0 ? 0.35 : 0, r > 0 ? Math.atan2(p.dx, p.dz) : p.face, 0);
    }

    // Camera: close on the pumping well, back a little for the gusher, back and up for the gas, then up to the fire.
    const k1 = smooth((t - (GUSH - 0.5)) / 1.6), k2 = smooth((t - (GAS + 0.4)) / 1.6), k3 = smooth(u / 1.4);
    const r0 = GUSH - 0.4;
    const rumble = t > r0 && t < r0 + 1 ? 0.18 * Math.pow(Math.sin(Math.PI * (t - r0)), 2) : 0;
    const shake = rumble + (u > 0 ? 0.45 * Math.exp(-u * 3.5) : 0);
    const lx = -1.5 * (1 - k2);
    camera.position.set(lx + shake * Math.sin(t * 53), 2.4 + 1.6 * k2 + shake * Math.sin(t * 71 + 1), 40 + 6 * k1 + 12 * k2);
    look.set(lx, 6 + 2 * k1 + k2 + 6 * k3, 0);
    camera.lookAt(look);

    const flowing = t >= GUSH + 0.5;
    rate.setText(flowing ? '3,000 a day' : '20 a day');
    rate.visible = t > 0.3 && t < GAS + 0.8;
    rate.position.set(lx, 15.5 + 3 * k1, 0);
    const h = camera.position.distanceTo(rate.position) * 0.06 * (flowing ? 1 + 0.5 * Math.exp(-(t - GUSH - 0.5) * 6) : 1);
    rate.scale.set(h * 4, h, 1);

    white.opacity = u > 0 ? 0.85 * clamp01(1 - u / 0.12) : 0;
    black.opacity = smooth((t - (END - 0.85)) / 0.75);
  };
}

export function buildShot(aspect) {
  const a = barrelStacks(aspect);
  const b = well(aspect, { gush: GUSH, gasStart: GAS, ignite: IGNITE, figures: false, flash: false });
  const extras = wellExtras(b.scene, b.camera);
  const film = {
    scene: a.scene, camera: a.camera, fps: FPS, duration: DURATION, overlay: drawCaptions,
    update(T) {
      const first = T < CUT;
      if (first) a.update(T * 4 / CUT); else { b.update(T - CUT); extras(T - CUT); }
      film.scene = first ? a.scene : b.scene;
      film.camera = first ? a.camera : b.camera;
    },
  };
  return film;
}
