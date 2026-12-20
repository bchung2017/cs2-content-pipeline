// People and set dressing for the long Rouse film: white low-poly figures that repeat one simple gesture or walk a
// path, and cheap scenery noise (rocks, grass, trees, birds, smoke, clouds, barrels). All pure functions of film time.
import * as THREE from 'three';
import { actor } from './actor.js';
import { blobSet, facetedBlob, rng } from './rouse_fire.js';

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
export const flat = (color) => new THREE.MeshLambertMaterial({ color, flatShading: true });
export const WHITE = new THREE.MeshLambertMaterial({ color: 0xf2efe8, flatShading: true });

// One figure, all white. scale: world units per metre.
export function person(gltf, scene, { hat = 0.1, scale = 1 } = {}) {
  const a = actor(gltf, scene, { hat, material: WHITE });
  a.root.scale.setScalar(scale);
  return a;
}

// A group of figures. Each spec is one of:
//   { at: [x, z], turn, clip, phase }                       a gesture on the spot
//   { path: [[x, z], [x, z]], speed, clip, phase }           walking back and forth along a line
//   { pose: (T, a) => {} }                                    anything else, posed by hand
// with optional y, hat, scale, from and to (film times it is shown between).
export function crowd(gltf, scene, specs) {
  const list = specs.map((s) => ({ s, a: person(gltf, scene, s) }));
  const p = new THREE.Vector3();
  const update = (T) => {
    for (const { s, a } of list) {
      a.root.visible = (s.from === undefined || T >= s.from) && (s.to === undefined || T < s.to);
      if (!a.root.visible) continue;
      const t = T + (s.phase || 0);
      if (s.pose) s.pose(T, a);
      else if (s.path) {
        const [[x0, z0], [x1, z1]] = s.path, len = Math.hypot(x1 - x0, z1 - z0) || 1;
        const k = ((t * (s.speed || 1.2)) / len) % 2, f = k < 1 ? k : 2 - k;
        p.set(x0 + (x1 - x0) * f, 0, z0 + (z1 - z0) * f);
        const back = k >= 1 ? Math.PI : 0;
        a.at(p.x, s.y || 0, p.z, Math.atan2(x1 - x0, z1 - z0) + back).pose(s.clip || 'Walk_Loop', t);
      } else a.at(s.at[0], s.y || 0, s.at[1], s.turn || 0).pose(s.clip || 'Idle_Loop', t);
    }
  };
  update.list = list;
  return update;
}

// Instanced copies of one shape. place(rand) returns [x, y, z, scale] or null to skip.
export function scatter(scene, geometry, material, count, place, seed = 1) {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  const rand = rng(seed), d = new THREE.Object3D();
  let k = 0;
  for (let tries = 0; tries < count * 4 && k < count; tries++) {
    const p = place(rand);
    if (!p) continue;
    d.position.set(p[0], p[1], p[2]);
    d.rotation.set(0, rand() * 6.28, 0);
    d.scale.set(p[3], p[4] ?? p[3], p[3]);
    d.updateMatrix();
    mesh.setMatrixAt(k++, d.matrix);
  }
  mesh.count = k;
  mesh.frustumCulled = false;
  scene.add(mesh);
  return mesh;
}

export const GEO = {
  rock: new THREE.DodecahedronGeometry(1, 0),
  tuft: (() => { const g = new THREE.ConeGeometry(0.12, 0.5, 3); g.translate(0, 0.25, 0); return g; })(),
  bush: (() => { const g = new THREE.IcosahedronGeometry(1, 0); g.scale(1, 0.7, 1); g.translate(0, 0.5, 0); return g; })(),
  pine: (() => { const g = new THREE.ConeGeometry(1, 3.2, 6); g.translate(0, 2.0, 0); return g; })(),
  trunk: (() => { const g = new THREE.CylinderGeometry(0.12, 0.16, 0.6, 5); g.translate(0, 0.3, 0); return g; })(),
  barrel: (() => { const g = new THREE.CylinderGeometry(0.42, 0.42, 1.1, 10); g.translate(0, 0.55, 0); return g; })(),
  crate: (() => { const g = new THREE.BoxGeometry(0.9, 0.7, 0.9); g.translate(0, 0.35, 0); return g; })(),
  stump: (() => { const g = new THREE.CylinderGeometry(0.3, 0.38, 0.4, 7); g.translate(0, 0.2, 0); return g; })(),
};

// Pines: a trunk and a crown per tree. area(rand) returns [x, z] or null.
export function forest(scene, count, area, { size = [2.5, 5], seed = 7, color = 0x2f5a2a } = {}) {
  const spots = [], rand = rng(seed);
  for (let i = 0; i < count * 4 && spots.length < count; i++) { const p = area(rand); if (p) spots.push([p[0], p[1], size[0] + rand() * (size[1] - size[0])]); }
  let i = 0;
  scatter(scene, GEO.pine, flat(color), spots.length, () => { const [x, z, s] = spots[i++]; return [x, 0, z, s * 0.45, s]; }, seed);
  i = 0;
  scatter(scene, GEO.trunk, flat(0x4a3424), spots.length, () => { const [x, z, s] = spots[i++]; return [x, 0, z, s * 0.6]; }, seed + 1);
}

// Ground clutter: rocks, grass tufts and bushes in an area.
export function clutter(scene, area, { rocks = 60, tufts = 300, bushes = 30, seed = 11, scale = 1, grass = 0x6a7a3a, stone = 0x7a7468, bush = 0x3e5a2e } = {}) {
  scatter(scene, GEO.rock, flat(stone), rocks, (r) => { const p = area(r); return p && [p[0], 0, p[1], (0.15 + r() * r() * 0.6) * scale, (0.1 + r() * 0.3) * scale]; }, seed);
  scatter(scene, GEO.tuft, flat(grass), tufts, (r) => { const p = area(r); return p && [p[0], 0, p[1], (0.7 + r() * 0.8) * scale]; }, seed + 1);
  scatter(scene, GEO.bush, flat(bush), bushes, (r) => { const p = area(r); return p && [p[0], 0, p[1], (0.4 + r() * 0.7) * scale]; }, seed + 2);
}

// Birds wheeling slowly overhead: two flat wings that flap.
export function birds(scene, count, centre, radius, height, seed = 5, color = 0x1a1820) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.15, -0.6, 0, -0.1, 0, 0, -0.15, 0, 0, 0.15, 0.6, 0, -0.1, 0, 0, -0.15], 3));
  g.computeVertexNormals();
  const mesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }), count);
  mesh.frustumCulled = false;
  scene.add(mesh);
  const rand = rng(seed);
  const b = Array.from({ length: count }, () => ({ r: radius * (0.4 + rand() * 0.6), a: rand() * 6.28, w: (0.08 + rand() * 0.1) * (rand() < 0.5 ? -1 : 1), h: height * (0.8 + rand() * 0.4), f: 6 + rand() * 4, s: 0.6 + rand() * 0.5 }));
  const d = new THREE.Object3D();
  return (T) => {
    b.forEach((p, i) => {
      const a = p.a + p.w * T;
      d.position.set(centre.x + Math.cos(a) * p.r, p.h + 0.6 * Math.sin(T * 0.7 + p.a), centre.z + Math.sin(a) * p.r);
      d.rotation.set(0, -a + (p.w > 0 ? 0 : Math.PI), 0);
      d.scale.set(p.s * 2, p.s * 2 * (0.3 + 0.7 * Math.abs(Math.sin(T * p.f + p.a))), p.s * 2);
      d.updateMatrix();
      mesh.setMatrixAt(i, d.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
}

// Smoke or steam rising from a list of points (each [x, y, z]).
export function puffs(scene, points, { per = 5, rise = 3, size = 0.6, life = 3, shade = [0.8, 0.8, 0.82], drift = 0.6, seed = 3 } = {}) {
  const rand = rng(seed), geo = facetedBlob(rand, 0);
  const n = points.length * per;
  const off = Array.from({ length: n }, () => rand() * life);
  return blobSet(scene, n, geo, (i, t, o) => {
    const [x, y, z] = points[Math.floor(i / per)], age = (t + off[i]) % life, k = age / life;
    o.pos.set(x + drift * age, y + rise * age, z);
    o.rot.set(i, age, 0);
    o.scale = size * (0.4 + 1.6 * k) * Math.sin(Math.PI * Math.min(1, k * 1.2));
    o.color.setRGB(shade[0], shade[1], shade[2]);
  });
}

// Flat low clouds drifting across.
export function clouds(scene, count, { y = 120, span = 800, z = [-600, 100], seed = 9, color = 0xf0f0f4, speed = 2 } = {}) {
  const rand = rng(seed), geo = new THREE.IcosahedronGeometry(1, 0);
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85 }), count);
  mesh.frustumCulled = false;
  scene.add(mesh);
  const c = Array.from({ length: count }, () => ({ x: (rand() - 0.5) * span, z: z[0] + rand() * (z[1] - z[0]), y: y * (0.8 + rand() * 0.4), s: 20 + rand() * 30 }));
  const d = new THREE.Object3D();
  return (T) => {
    c.forEach((p, i) => {
      d.position.set(((p.x + speed * T + span / 2) % span) - span / 2, p.y, p.z);
      d.scale.set(p.s * 1.8, p.s * 0.35, p.s);
      d.updateMatrix();
      mesh.setMatrixAt(i, d.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
}

// A barrel that rolls on its side from a to b over [t0, t1], then stays.
export function roller(scene, a, b, t0, t1, color = 0x8a5a2c) {
  const g = new THREE.Group(), spin = new THREE.Group();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.1, 10), flat(color));
  m.rotation.z = Math.PI / 2;
  spin.add(m); g.add(spin); scene.add(g);
  spin.position.y = 0.42;
  g.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
  return (T) => {
    const k = smooth((T - t0) / (t1 - t0));
    g.position.lerpVectors(a, b, k);
    spin.rotation.x = (k * a.distanceTo(b)) / 0.42;
    g.visible = T >= t0 - 0.01;
    return g;
  };
}
