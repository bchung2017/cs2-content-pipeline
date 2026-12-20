// Set dressing for the long Rouse film: static white figures and cheap scenery noise (rocks, grass, trees, birds,
// smoke, clouds, barrels). All pure functions of film time.
import * as THREE from 'three';
import { actor } from './actor.js';
import { blobSet, facetedBlob, rng } from './rouse_fire.js';

export const flat = (color) => new THREE.MeshLambertMaterial({ color, flatShading: true });
export const WHITE = new THREE.MeshLambertMaterial({ color: 0xf2efe8, flatShading: true });

// Ground already taken, per parent object, so that nothing is put through anything else: circles [x, z, r] and
// rectangles [x0, z0, x1, z1] in the parent's own coordinates. Sets claim their buildings and machines; scatter(),
// forest() and statues() keep clear of every claim and claim what they place.
const CLAIMS = new WeakMap();
const claims = (parent) => { if (!CLAIMS.has(parent)) CLAIMS.set(parent, []); return CLAIMS.get(parent); };
export function claim(parent, x, z, r) { claims(parent).push([x, z, r]); }
export function claimBox(parent, x, z, w, d) { claims(parent).push([x - w / 2, z - d / 2, x + w / 2, z + d / 2]); }
export function clear(parent, x, z, r) {
  for (const c of claims(parent)) {
    if (c.length === 3) { if ((x - c[0]) ** 2 + (z - c[1]) ** 2 < (r + c[2]) ** 2) return false; }
    else { const dx = Math.max(c[0] - x, 0, x - c[2]), dz = Math.max(c[1] - z, 0, z - c[3]); if (dx * dx + dz * dz < r * r) return false; }
  }
  return true;
}

// Static white figures: each is posed once, here, and never moves. Spec: { at: [x, z], y, turn, clip, t, scale, hat },
// with optional from and to (film times it is shown between). A standing figure steps aside if its spot is taken.
// seat: the figure is sitting, and at/y give the middle of the seat's top: the hips are put there, wherever the clip
// holds them relative to the root. lie: lying down, and at/y give the middle of the bed's top. The coat's skirt is a
// rigid piece that only suits a standing figure, so it is hidden on the rest.
// Returns update(T, show = true), which only shows or hides.
const P = new THREE.Vector3(), Q = new THREE.Vector3();
export function statues(gltf, scene, specs) {
  const list = specs.map((s) => {
    const a = actor(gltf, scene, { hat: s.hat ?? 0.1, material: WHITE }), k = s.scale || 1, clip = s.clip || 'Idle_Loop';
    a.root.scale.setScalar(k);
    let [x, z] = s.at;
    const r = 0.32 * k, standing = !s.seat && !s.lie;
    if (standing) for (let i = 1; i < 300 && !clear(scene, x, z, r); i++) { const d = 0.25 * k * Math.sqrt(i); x = s.at[0] + Math.cos(i * 2.4) * d; z = s.at[1] + Math.sin(i * 2.4) * d; }
    a.at(x, s.y || 0, z, s.turn || 0).pose(clip, s.t || 0);
    if (!clip.startsWith('Idle')) a.coat[1].visible = false;
    if (!standing) {
      scene.updateMatrixWorld(true);
      const local = (bone) => scene.worldToLocal(a.bones[bone].getWorldPosition(new THREE.Vector3()));
      if (s.seat) P.copy(local('pelvis'));
      else {
        P.copy(local('Head')).add(local('foot_l')).multiplyScalar(0.5);
        P.y = Math.min(...['Head', 'pelvis', 'spine_02', 'foot_l', 'foot_r', 'hand_l', 'hand_r'].map((b) => local(b).y));
      }
      a.root.position.add(Q.set(s.at[0] - P.x, (s.y || 0) + 0.1 * k - P.y, s.at[1] - P.z));
      a.root.updateMatrixWorld(true);
    }
    claim(scene, x, z, s.lie ? 0.9 * k : r);
    return { s, a };
  });
  const update = (T, show = true) => {
    for (const { s, a } of list) a.root.visible = show && (s.from === undefined || T >= s.from) && (s.to === undefined || T < s.to);
  };
  update.list = list;
  return update;
}

// Instanced copies of one shape. place(rand) returns [x, y, z, scale] or null to skip. With avoid (the default when
// place draws on rand; a place() that reads a fixed list is taken as deliberate), a copy is skipped where the ground is
// claimed, and claims its own footprint unless it is as small as grass.
export function scatter(scene, geometry, material, count, place, seed = 1, avoid = place.length > 0) {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  const rand = rng(seed), d = new THREE.Object3D();
  geometry.computeBoundingBox();
  const bb = geometry.boundingBox, foot = Math.max(-bb.min.x, bb.max.x, -bb.min.z, bb.max.z);
  let k = 0;
  for (let tries = 0; tries < count * 10 && k < count; tries++) {
    const p = place(rand);
    if (!p) continue;
    if (avoid) {
      if (!clear(scene, p[0], p[2], foot * p[3])) continue;
      if (foot * p[3] > 0.2) claim(scene, p[0], p[2], foot * p[3]);
    }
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
  for (let i = 0; i < count * 10 && spots.length < count; i++) {
    const p = area(rand);
    if (!p) continue;
    const h = size[0] + rand() * (size[1] - size[0]);
    if (!clear(scene, p[0], p[1], h * 0.45)) continue;
    claim(scene, p[0], p[1], h * 0.3);   // crowns may brush each other; trunks and what stands under them may not
    spots.push([p[0], p[1], h]);
  }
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
