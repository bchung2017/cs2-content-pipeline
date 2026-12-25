// One shot of the Rouse well fire (17 April 1861) in a low-poly, flat-colour style.
// 0 - 1.8 s: the well flows, oil as high as the derrick, gas spreading. 1.8 s: ignition. Then fireball, fire, smoke.
// Every position is a pure function of time, so frames can be rendered in any order and always come out the same.
import * as THREE from 'three';

export const FPS = 30;
export const DURATION = 5.0;
const G = 9.8;

export function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };

const Y = new THREE.Vector3(0, 1, 0);
function beam(a, b, thick, material) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const m = new THREE.Mesh(new THREE.BoxGeometry(thick, dir.length(), thick), material);
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(Y, dir.clone().normalize());
  return m;
}

// Icosahedron whose faces each carry their own shade, so an unlit material still shows its facets.
export function facetedBlob(rand, detail = 0) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const n = g.attributes.position.count;
  const c = new Float32Array(n * 3);
  for (let f = 0; f < n / 3; f++) {
    const shade = 0.62 + 0.38 * rand();
    for (let v = 0; v < 3; v++) c.set([shade, shade, shade], (f * 3 + v) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

// A set of blobs drawn in one call. place(i, t, out) fills out.pos, out.scale (0 hides it) and out.color.
export function blobSet(scene, count, geometry, place, opts = {}) {
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, ...opts });
  const mesh = new THREE.InstancedMesh(geometry, mat, count);
  mesh.frustumCulled = false;
  mesh.setColorAt(0, new THREE.Color(1, 1, 1));
  scene.add(mesh);
  const dummy = new THREE.Object3D();
  const out = { pos: dummy.position, rot: dummy.rotation, scale: 0, color: new THREE.Color() };
  return (t) => {
    for (let i = 0; i < count; i++) {
      out.scale = 0;
      place(i, t, out);
      dummy.scale.setScalar(Math.max(0, out.scale));
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, out.color);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
  };
}

function ramp(stops, k, target) {
  k = clamp01(k);
  for (let i = 1; i < stops.length; i++) {
    if (k <= stops[i][0]) {
      const [k0, a] = stops[i - 1], [k1, b] = stops[i];
      const u = (k - k0) / (k1 - k0);
      return target.setRGB(lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u));
    }
  }
  const last = stops[stops.length - 1][1];
  return target.setRGB(last[0], last[1], last[2]);
}
const FIRE = [[0, [1.0, 0.93, 0.6]], [0.3, [1.0, 0.56, 0.08]], [0.65, [0.8, 0.16, 0.02]], [1, [0.05, 0.04, 0.04]]];
const FLAME = [[0, [1.0, 0.95, 0.62]], [0.4, [1.0, 0.55, 0.07]], [1, [0.72, 0.1, 0.02]]];
const OIL = [0.02, 0.016, 0.014];

function sky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { glow: { value: 0 } },
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      varying vec3 d; uniform float glow;
      void main(){
        float h = clamp(d.y, 0.0, 1.0);
        vec3 c = mix(vec3(0.90, 0.36, 0.10), vec3(0.20, 0.10, 0.17), smoothstep(0.0, 0.16, h));
        c = mix(c, vec3(0.012, 0.022, 0.07), smoothstep(0.12, 0.6, h));
        c += vec3(0.55, 0.2, 0.03) * glow * (1.0 - smoothstep(0.0, 0.7, h));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(900, 24, 12), mat);
}

function ground(rand) {
  const g = new THREE.PlaneGeometry(700, 700, 56, 56);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const r = Math.hypot(p.getX(i), p.getZ(i));
    p.setY(i, (rand() - 0.5) * 1.1 * smooth((r - 16) / 30));
  }
  return new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0x4a3a2a, flatShading: true }));
}

function hills(rand) {
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: 0x2b2338 });
  for (let i = 0; i < 16; i++) {
    const h = 26 + rand() * 34;
    const m = new THREE.Mesh(new THREE.ConeGeometry(55 + rand() * 50, h, 5 + Math.floor(rand() * 3), 1), mat);
    m.position.set(-260 + i * 35 + (rand() - 0.5) * 20, h / 2 - 2, -170 - rand() * 90);
    m.rotation.y = rand() * Math.PI;
    group.add(m);
  }
  return group;
}

export function derrick() {
  const group = new THREE.Group();
  const wood = new THREE.MeshLambertMaterial({ color: 0x7a5632, flatShading: true });
  const H = 11, base = 2.3, top = 0.55, levels = 5;
  const corner = (k, lv) => {
    const w = lerp(base, top, lv / levels);
    const sx = [-1, 1, 1, -1][k % 4], sz = [-1, -1, 1, 1][k % 4];
    return new THREE.Vector3(sx * w, (H * lv) / levels, sz * w);
  };
  for (let k = 0; k < 4; k++) {
    group.add(beam(corner(k, 0), corner(k, levels), 0.24, wood));
    for (let lv = 1; lv <= levels; lv++) group.add(beam(corner(k, lv), corner(k + 1, lv), 0.16, wood));
    for (let lv = 0; lv < levels; lv++) {
      const flip = (lv + k) % 2;
      group.add(beam(corner(k + flip, lv), corner(k + 1 - flip, lv + 1), 0.12, wood));
    }
  }
  const crown = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.35, 1.5), wood);
  crown.position.y = H + 0.18;
  group.add(crown);
  return group;
}

function yard(rand, figures) {
  const group = new THREE.Group();
  const plank = new THREE.MeshLambertMaterial({ color: 0x5d4329, flatShading: true });
  const dark = new THREE.MeshLambertMaterial({ color: 0x33261a, flatShading: true });
  const house = new THREE.Mesh(new THREE.BoxGeometry(5, 3, 4), plank);
  house.position.set(-9.5, 1.5, -2);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.9, 1.8, 4, 1), dark);
  roof.position.set(-9.5, 3.9, -2);
  roof.rotation.y = Math.PI / 4;
  const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 4.2, 7), dark);
  stack.position.set(-11.2, 4.4, -2.6);
  group.add(house, roof, stack);
  for (const [x, z, r] of [[8.5, -3.5, 1.7], [12.2, 0.4, 1.4]]) {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.08, 2.3, 10), plank);
    tank.position.set(x, 1.15, z);
    group.add(tank);
  }
  const cloth = new THREE.MeshLambertMaterial({ color: 0x1c1712, flatShading: true });
  if (figures) for (const [x, z] of [[-5.2, 6.5], [-3.4, 8.2], [4.6, 7.4], [6.3, 5.2], [9.4, 8.8], [-13, 5.5]]) {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.15, 0.3), cloth);
    body.position.set(x, 0.6, z);
    body.rotation.y = rand() * 3;
    const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 0), cloth);
    head.position.set(x, 1.4, z);
    group.add(body, head);
  }
  return group;
}

// gush: when the well starts flowing (default: already flowing). gasStart: when gas starts to spread.
export function buildShot(aspect, opts = {}) {
  const { gush = -10, gasStart = 0, ignite: IGNITE = 1.8, figures = true, flash: flashOn = true } = opts;
  const rand = rng(1861);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, aspect, 0.5, 2000);

  const skyMesh = sky();
  scene.add(skyMesh, ground(rand), hills(rand), derrick(), yard(rand, figures));
  scene.add(new THREE.HemisphereLight(0x7a86c0, 0x3a2a1c, 2.6));
  const dusk = new THREE.DirectionalLight(0xff9a5a, 2.2);
  dusk.position.set(-60, 30, 40);
  scene.add(dusk);
  const fireLight = new THREE.PointLight(0xff7418, 0, 0, 1.6);
  fireLight.position.set(0, 8, 4);
  scene.add(fireLight);

  const blob = facetedBlob(rand, 0);
  const blobFine = facetedBlob(rand, 1);

  // The well flowing: oil thrown as high as the top of the derrick. It keeps flowing after ignition, burning.
  const oil = Array.from({ length: 150 }, () => {
    const a = rand() * Math.PI * 2, s = 0.25 + rand() * rand() * 2.6;
    return { phase: rand() * 3.4, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: 13.2 + rand() * 3.2, size: 0.26 + rand() * 0.38, spin: rand() * 6 };
  });
  const updateOil = blobSet(scene, oil.length, blob, (i, t, o) => {
    const p = oil[i];
    const age = (t + p.phase) % 3.4;
    if (t - age < gush) return;
    const y = 0.4 + p.vy * age - 0.5 * G * age * age;
    if (y < 0) return;
    o.pos.set(p.vx * age, y, p.vz * age);
    o.rot.set(p.spin + age * 2, p.spin * 2, 0);
    o.scale = p.size * (1 + age * 0.25);
    const burn = smooth((t - IGNITE) / 0.25);
    ramp(FLAME, 0.15 + 0.6 * clamp01(age / 2.6), o.color);
    o.color.setRGB(lerp(OIL[0], o.color.r, burn), lerp(OIL[1], o.color.g, burn), lerp(OIL[2], o.color.b, burn));
  });

  // Gas spreading low over the ground before it finds a flame. Really invisible; drawn faintly so the cause reads.
  const gas = Array.from({ length: 16 }, () => ({ a: rand() * Math.PI * 2, reach: 5 + rand() * 11, y: 0.9 + rand() * 1.8, size: 1.6 + rand() * 1.8 }));
  const updateGas = blobSet(scene, gas.length, blobFine, (i, t, o) => {
    if (t >= IGNITE || t < gasStart) return;
    const p = gas[i], k = (t - gasStart) / (IGNITE - gasStart);
    const r = 2 + p.reach * Math.sqrt(k);
    o.pos.set(Math.cos(p.a) * r, p.y, Math.sin(p.a) * r * 0.7);
    o.scale = p.size * (0.5 + k);
    o.color.setRGB(0.8, 0.84, 0.74);
  }, { transparent: true, opacity: 0.1, depthWrite: false });

  // The explosion: blobs thrown outward from the well, cooling from white to red and ending as the smoke canopy.
  const ball = Array.from({ length: 170 }, () => {
    const a = rand() * Math.PI * 2, e = Math.acos(rand() * 1.15 - 0.15);
    return { dx: Math.sin(e) * Math.cos(a), dy: Math.cos(e), dz: Math.sin(e) * Math.sin(a), reach: 4.5 + rand() * 7.5, size: 0.8 + rand() * 1.1, cool: 1.5 + rand() * 1.3, spin: rand() * 6 };
  });
  const updateBall = blobSet(scene, ball.length, blobFine, (i, t, o) => {
    const u = t - IGNITE;
    if (u < 0) return;
    const p = ball[i];
    const d = p.reach * (1 - Math.exp(-u * 3.4));
    o.pos.set(p.dx * d + 1.3 * u * u * 0.4, 5.5 + 6.2 * Math.pow(u, 0.85) + p.dy * d, p.dz * d);
    o.rot.set(p.spin + u * 0.6, p.spin * 1.7, u * 0.4);
    o.scale = p.size * (0.35 + 1.0 * (1 - Math.exp(-u * 5))) * (1 + 0.12 * u);
    ramp(FIRE, u / p.cool, o.color);
  });

  // The fire that followed: a column of flame from the well, far taller than the derrick.
  const flame = Array.from({ length: 130 }, () => {
    const a = rand() * Math.PI * 2;
    return { a, r: rand() * 1.5, life: 0.8 + rand() * 0.8, off: rand() * 2, vy: 9 + rand() * 9, size: 0.9 + rand() * 1.5, spin: rand() * 6 };
  });
  const updateFlame = blobSet(scene, flame.length, blob, (i, t, o) => {
    const u = t - IGNITE;
    if (u < 0) return;
    const p = flame[i];
    const age = (u + p.off) % p.life, k = age / p.life;
    const grow = smooth(u / 0.6);
    const r = p.r * (1 + age * 1.4);
    o.pos.set(Math.cos(p.a + age * 2) * r + 0.5 * age * age, 0.8 + p.vy * age * grow, Math.sin(p.a + age * 2) * r);
    o.rot.set(p.spin + age * 3, p.spin, age * 2);
    o.scale = p.size * (1 - 0.75 * k) * (0.4 + 0.6 * grow);
    ramp(FLAME, k, o.color);
  });

  // Black oil smoke, leaning downwind and spreading as it climbs.
  const smoke = Array.from({ length: 120 }, () => {
    const a = rand() * Math.PI * 2;
    return { born: 0.25 + rand() * 2.9, a, r: 0.6 + rand() * 2.4, vy: 6 + rand() * 4, size: 1.3 + rand() * 1.6, shade: 0.035 + rand() * 0.05, spin: rand() * 6 };
  });
  const updateSmoke = blobSet(scene, smoke.length, blobFine, (i, t, o) => {
    const p = smoke[i];
    const age = t - IGNITE - p.born;
    if (age < 0) return;
    const y = 9 + p.vy * Math.pow(age, 0.9);
    const r = p.r * (1 + age * 1.3);
    o.pos.set(Math.cos(p.a) * r + 1.6 * age * age * 0.5 + 0.8 * age, y, Math.sin(p.a) * r - 1.5);
    o.rot.set(p.spin, p.spin * 1.3 + age * 0.4, 0);
    o.scale = p.size * smooth(age / 0.35) * (1 + age * 0.75);
    const lit = 0.5 * Math.exp(-age * 1.6);   // lit from below while it is still close to the fire
    o.color.setRGB(p.shade + lit * 0.9, p.shade + lit * 0.3, p.shade + lit * 0.04);
  });

  const flash = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3),
    new THREE.MeshBasicMaterial({ color: 0xfff2c4, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  flash.position.set(0, 6, 0);
  scene.add(flash);

  const look = new THREE.Vector3();
  function update(t) {
    const u = t - IGNITE;
    updateOil(t); updateGas(t); updateBall(t); updateFlame(t); updateSmoke(t);

    const flicker = 1 + 0.13 * Math.sin(u * 37) + 0.08 * Math.sin(u * 61 + 1.3);
    fireLight.intensity = u < 0 ? 0 : 420 * (1 + 2.5 * Math.exp(-u * 5)) * flicker;
    skyMesh.material.uniforms.glow.value = u < 0 ? 0 : 0.35 + 0.65 * Math.exp(-u * 4);
    flash.material.opacity = u < 0 || !flashOn ? 0 : 0.95 * clamp01(1 - u / 0.14);
    flash.scale.setScalar(u < 0 ? 0.001 : 3 + 60 * u);

    const push = smooth(t / DURATION);
    const shake = u < 0 ? 0 : 0.4 * Math.exp(-u * 3.5);
    camera.position.set(shake * Math.sin(u * 53), 2.6 + shake * Math.sin(u * 71 + 1), lerp(50, 46, push));
    look.set(0, lerp(9.5, 15, smooth(u / 1.6)), 0);
    camera.lookAt(look);
  }

  return { scene, camera, update, fps: FPS, duration: DURATION };
}
