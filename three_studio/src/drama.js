// The drama film: the rescue, the will and what the father did, told with silhouettes and objects.
// Five sets (fire, room, table, land, house); the shot list at the bottom cuts between them on the narration's
// timings in drama_timeline.json, which drama_audio.py writes. Everything is a pure function of film time.
import * as THREE from 'three';
import { actor, loadFigures } from './actor.js';
import { drawCaptions } from './captions.js';
import { buildShot as well, blobSet, facetedBlob, rng } from './rouse_fire.js';

export const FPS = 30;
const CAPTION_Y = 0.68;   // every shot keeps its subject above this line
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
const pulse = (t, a, b, edge = 0.3) => smooth((t - a) / edge) * (1 - smooth((t - b) / edge));
const flat = (color) => new THREE.MeshLambertMaterial({ color, flatShading: true });
const basic = (color) => new THREE.MeshBasicMaterial({ color });
const INK = 0x0b0908;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

function box(parent, material, w, h, d, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
function view(aspect) { return new THREE.PerspectiveCamera(38, aspect, 0.1, 2000); }

// Sky as three bands of colour, each given for evening and for morning; day moves between them.
function sky(evening, morning) {
  const u = { day: { value: 0 } };
  ['a', 'b', 'c'].forEach((n, i) => { u[n + '0'] = { value: new THREE.Color(...evening[i]) }; u[n + '1'] = { value: new THREE.Color(...morning[i]) }; });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 12), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: u,
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      varying vec3 d; uniform float day; uniform vec3 a0, a1, b0, b1, c0, c1;
      void main(){
        float h = clamp(d.y, 0.0, 1.0);
        vec3 c = mix(mix(a0, a1, day), mix(b0, b1, day), smoothstep(0.0, 0.14, h));
        c = mix(c, mix(c0, c1, day), smoothstep(0.1, 0.55, h));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  return { mesh, day: u.day };
}

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d'), grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,214,140,1)'); grad.addColorStop(0.25, 'rgba(255,160,70,0.45)'); grad.addColorStop(1, 'rgba(255,120,30,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

// ---- The fire: two men drag a third away from the burning well.
function fireSet(aspect, gltf) {
  const b = well(aspect, { ignite: -30, figures: false, flash: false });
  const { scene } = b, camera = view(aspect);
  const rand = rng(417);
  const geo = facetedBlob(rand, 1);

  const smoke = Array.from({ length: 70 }, () => ({ off: rand() * 6, a: rand() * 6.28, r: 0.6 + rand() * 2.6, vy: 5 + rand() * 3, size: 1.6 + rand() * 1.8, shade: 0.03 + rand() * 0.05, spin: rand() * 6 }));
  const updateSmoke = blobSet(scene, smoke.length, geo, (i, t, o) => {
    const p = smoke[i], age = (t + 60 + p.off) % 6, r = p.r * (1 + age * 1.2);
    o.pos.set(Math.cos(p.a) * r + 0.45 * age * age + 0.8 * age, 10 + p.vy * age, Math.sin(p.a) * r - 1.5);
    o.rot.set(p.spin, p.spin * 1.3 + age * 0.4, 0);
    o.scale = p.size * smooth(age / 0.5) * (1 + age * 0.7) * (1 - smooth(age - 5));
    const lit = 0.5 * Math.exp(-age * 1.4);
    o.color.setRGB(p.shade + lit * 0.9, p.shade + lit * 0.3, p.shade + lit * 0.04);
  });
  const embers = Array.from({ length: 90 }, () => ({ x: -9 + rand() * 18, z: 4 + rand() * 20, off: rand() * 5, vy: 0.9 + rand() * 1.4, sway: rand() * 6, size: 0.03 + rand() * 0.05 }));
  const updateEmbers = blobSet(scene, embers.length, geo, (i, t, o) => {
    const p = embers[i], age = (t + 60 + p.off) % 5;
    o.pos.set(p.x + 0.5 * Math.sin(age * 1.7 + p.sway) + 0.4 * age, 0.2 + p.vy * age, p.z + 0.3 * Math.cos(age * 1.3 + p.sway));
    o.scale = p.size * (1 - age / 5);
    o.color.setRGB(1, 0.5 + 0.3 * Math.sin(age * 9 + p.sway), 0.1);
  });

  const cas = actor(gltf, scene, { hat: 0 }), r1 = actor(gltf, scene), r2 = actor(gltf, scene);
  const D = V(-0.72, 0, 0.69).normalize(), S = V(D.z, 0, -D.x), yaw = Math.atan2(D.x, D.z);
  const R = V(), g = V(), c = V(), head = V();
  const TILT = 0.36, REACH = 1.12;   // the casualty's shoulders are held off the ground; his head is REACH ahead of his heels

  return {
    scene, camera,
    update(T, key, u, dur) {
      b.update(T); updateSmoke(T); updateEmbers(T);
      const wide = key === 'into';
      cas.root.visible = !wide;
      if (wide) {
        // Going in: both men walk at the fire, an arm up against the heat.
        [r1, r2].forEach((r, i) => {
          r.at(1.5 + i * 1.1 - 0.25 * u, 0, 13.5 - i * 0.8 - 0.75 * u, Math.PI + 0.12, 0.16).pose('Walk_Loop', u * 0.85 + i * 0.5);
          r.bones.Head.getWorldPosition(head);
          r.reach(i ? 'l' : 'r', head.add(V(0, 0.22, -0.45)), 0.85);
        });
        camera.position.set(2.6, 1.3, 26 - 0.6 * u);
        camera.lookAt(1.2, 1.2, 0);
        return;
      }
      const s = 0.7 * u + 0.07 * Math.sin(u * 4.6);   // hauled in heaves
      R.set(7.2, 0, 13.5).addScaledVector(D, s);
      cas.at(R.x, 0.02, R.z, yaw + Math.PI, TILT).pose('Death01', 9);
      [[r1, 1, 'r', 'l'], [r2, -1, 'l', 'r']].forEach(([r, side, inner, outer], i) => {
        g.copy(R).addScaledVector(D, REACH + 0.3).addScaledVector(S, side * 0.3).setY(0.74);
        cas.reach(side > 0 ? 'r' : 'l', g);
        c.copy(R).addScaledVector(D, REACH + 0.85).addScaledVector(S, side * 0.46);
        r.at(c.x, 0, c.z, yaw, 0.3).pose('Walk_Loop', u * 0.9 + i * 0.6);
        r.reach(inner, g);
        r.bones.Head.getWorldPosition(head);
        r.reach(outer, head.addScaledVector(D, 0.4).add(V(0, 0.12, 0)), 0.7);
      });
      c.copy(R).addScaledVector(D, 1.3);
      const push = smooth(u / dur);
      camera.position.set(c.x + 2.0, 1.0, c.z + 10.5 - 1.5 * push);
      camera.lookAt(c.x, 0.35, c.z);
    },
  };
}

// ---- The room where he was carried: a cot, a lamp, the fire in the window.
function roomSet(aspect, gltf) {
  const scene = new THREE.Scene(), camera = view(aspect);
  scene.background = new THREE.Color(0x070504);
  const wall = flat(0x9a6a40), seam = flat(0x6f4a2b), floor = flat(0x4a3523), ink = basic(INK);
  box(scene, wall, 9, 3.4, 0.2, 0, 1.7, -2.8);
  for (let x = -4.25; x < 4.5; x += 0.55) box(scene, seam, 0.03, 3.4, 0.02, x, 1.7, -2.69);
  box(scene, floor, 9, 0.1, 10, 0, -0.05, 2);
  // Window, with the well burning outside.
  const pane = box(scene, basic(0xff7a1e), 0.8, 0.95, 0.02, 1.2, 1.85, -2.68);
  box(scene, ink, 0.96, 0.07, 0.05, 1.2, 2.36, -2.66); box(scene, ink, 0.96, 0.07, 0.05, 1.2, 1.34, -2.66);
  box(scene, ink, 0.07, 1.09, 0.05, 0.76, 1.85, -2.66); box(scene, ink, 0.07, 1.09, 0.05, 1.64, 1.85, -2.66);
  box(scene, ink, 0.04, 0.95, 0.05, 1.2, 1.85, -2.66); box(scene, ink, 0.8, 0.04, 0.05, 1.2, 1.85, -2.66);
  // Cot and blanket.
  box(scene, ink, 2.2, 0.12, 0.85, -0.15, 0.4, -1.0);
  for (const x of [-1.2, 0.9]) for (const z of [-1.38, -0.62]) box(scene, ink, 0.08, 0.4, 0.08, x, 0.2, z);
  box(scene, flat(0x3b2a1f), 1.0, 0.2, 0.82, 0.32, 0.58, -1.0);
  box(scene, flat(0x8b7a66), 0.42, 0.1, 0.6, -0.98, 0.5, -1.0);
  // Lamp on a stand at the head of the cot.
  const LAMP = V(-1.5, 1.12, -2.1);
  box(scene, ink, 0.5, 0.86, 0.5, LAMP.x, 0.43, LAMP.z);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.14, 8), ink);
  base.position.set(LAMP.x, 0.93, LAMP.z);
  const flame = new THREE.Mesh(new THREE.IcosahedronGeometry(0.055, 0), basic(0xffe2a0));
  flame.position.copy(LAMP);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  halo.position.copy(LAMP);
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.09, 8), ink);
  cup.position.set(-1.33, 0.905, -1.95);
  scene.add(base, flame, halo, cup);
  const lamp = new THREE.PointLight(0xffa24e, 0, 0, 1.7);
  lamp.position.set(LAMP.x + 0.3, 1.3, -1.6);
  const outside = new THREE.PointLight(0xff5a14, 0, 0, 1.7);
  outside.position.set(1.2, 1.8, -2.0);
  scene.add(lamp, outside, new THREE.HemisphereLight(0x6a5a70, 0x2a1c12, 0.12));

  const man = actor(gltf, scene, { hat: 0 });
  const w1 = actor(gltf, scene), w2 = actor(gltf, scene);
  const nurse = actor(gltf, scene, { hat: 0 }), doctor = actor(gltf, scene, { hat: 0.2 }), priest = actor(gltf, scene, { hat: 0 });
  doctor.attach('hand_r', new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.14)), 0, -0.2, 0);
  priest.attach('hand_l', new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.05)), 0, 0.02, 0.05);
  const spoon = new THREE.Group();
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), ink);
  bowl.scale.set(1, 0.4, 1.4);
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.016, 0.22), ink);
  handle.position.z = -0.14;
  spoon.add(bowl, handle);
  scene.add(spoon);
  const drop = new THREE.Mesh(new THREE.IcosahedronGeometry(0.022, 0), basic(0xd6ecf8));
  scene.add(drop);

  const mouth = V(), hand = V(), p = V();
  return {
    scene, camera,
    // times: film times of the moments a shot plays to
    update(T, key, u, dur, times = {}) {
      const dying = key === 'lamp' ? 1 - smooth((T - times.out) / 0.7) : 1;
      const flicker = 1 + 0.08 * Math.sin(T * 23) + 0.05 * Math.sin(T * 41 + 2);
      lamp.intensity = 5.5 * flicker * dying;
      flame.scale.setScalar(Math.max(0.001, dying * (1 + 0.15 * Math.sin(T * 31))));
      halo.scale.setScalar(1.1 * flicker); halo.material.opacity = dying;
      const burn = 0.8 + 0.2 * Math.sin(T * 7) * Math.sin(T * 13.7 + 1);
      pane.material.color.setRGB(1.0 * burn, 0.42 * burn, 0.08 * burn);
      outside.intensity = 1.6 * burn;

      man.at(0.4, 0.47, -1.0, Math.PI / 2).pose('Death01', 9);
      man.bones.Head.getWorldPosition(mouth).add(p.set(0.05, 0.16, 0.05));
      for (const a of [w1, w2, nurse, doctor, priest]) a.root.visible = false;
      spoon.visible = drop.visible = false;
      const push = smooth(u / dur);

      if (key === 'wide' || key === 'two') {
        // The men who carried him in stand at the wall.
        w1.root.visible = w2.root.visible = true;
        w1.at(0.55, 0, -2.1, -0.25, 0.05).pose('Idle_Loop', T);
        w2.at(1.5, 0, -2.0, -0.5, 0.05).pose('Idle_Loop', T + 0.7);
        if (key === 'wide') { camera.position.set(0.1, 1.5, 7.6 - 0.8 * push); camera.lookAt(-0.05, 0.5, -1.6); }
        else { camera.position.set(1.0, 1.5, 3.4 - 0.4 * push); camera.lookAt(1.0, 0.95, -2.2); }
      } else if (key === 'spoon') {
        nurse.root.visible = spoon.visible = true;
        // The spoon goes from the cup to his mouth on each of the two moments in times.
        const k = Math.max(pulse(T, times.a - 0.5, times.a + 0.5, 0.45), pulse(T, times.b - 0.45, times.b + 0.9, 0.45));
        p.copy(cup.position).add(V(0.05, 0.12, 0.1)).lerp(mouth, k);
        p.y += 0.12 * Math.sin(Math.PI * k);
        nurse.at(-0.45, 0, -1.8, -0.55, 0.14).pose('Idle_Loop', T).reach('r', p);
        nurse.bones.hand_r.getWorldPosition(hand);
        spoon.position.copy(hand).add(V(0.02, -0.03, 0.1));
        const fall = T - (times.b + 0.1);
        drop.visible = fall > 0 && fall < 0.22;
        drop.position.copy(spoon.position).add(V(0, -0.02 - 4.9 * fall * fall, 0.03));
        camera.position.set(-0.7, 1.3, 4.6 - 0.4 * push); camera.lookAt(-0.7, 0.6, -1.3);
      } else if (key === 'doctor') {
        doctor.root.visible = true;
        const walk = clamp01(u / 2.2), k = smooth((u - 1.9) / 0.5);
        doctor.at(lerp(2.5, -0.1, walk), 0, -1.85, lerp(-Math.PI / 2, -0.45, k), 0.22 * smooth((T - times.a) / 0.8))
          .pose('Walk_Formal_Loop', u, 'Idle_Loop', T, k);
        camera.position.set(0.25, 1.5, 7.2 - 0.9 * push); camera.lookAt(0.1, 0.5, -1.6);
      } else if (key === 'priest') {
        priest.root.visible = true;
        priest.at(-0.35, 0, -1.9, -0.15, 0.08).pose('Idle_Talking_Loop', T);
        // "He says no": the hand comes up, and is let fall.
        man.reach('r', p.set(-0.2, 1.25, -0.75), 0.9 * pulse(T, times.a - 0.1, times.a + 1.4, 0.5));
        camera.position.set(-0.4, 1.3, 4.4 - 0.5 * push); camera.lookAt(-0.4, 0.55, -1.4);
      } else {   // lamp
        camera.position.set(-1.25, 1.2, 1.3 - 0.35 * push); camera.lookAt(-1.25, 0.72, -1.9);
      }
    },
  };
}

// ---- The table: the will being written, and later the word that voids it.
function tableSet(aspect, WRITE, STAMP) {
  const scene = new THREE.Scene(), camera = view(aspect);
  scene.background = new THREE.Color(0x070504);
  const rand = rng(23);
  const desk = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), flat(0x6b4526));
  desk.rotation.x = -Math.PI / 2;
  scene.add(desk);
  for (let x = -3.6; x < 4; x += 0.8) box(scene, flat(0x4a2f1a), 0.02, 0.002, 8, x, 0.001, 0);
  box(scene, flat(0xeadcb8), 1.0, 0.01, 1.45, 0, 0.006, 0);
  const lamp = new THREE.PointLight(0xffd6a0, 12, 0, 1.6);
  lamp.position.set(-1.1, 1.5, -1.2);
  scene.add(lamp, new THREE.HemisphereLight(0x8a7a8a, 0x2a1c12, 0.25));
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.12, 8), basic(INK));
  pot.position.set(0.72, 0.06, -0.6);
  scene.add(pot);

  // Each written line is a row of dashes, one per word, drawn in as the pen passes.
  const ink = basic(0x1c1510), dash = new THREE.PlaneGeometry(1, 0.03);
  dash.translate(0.5, 0, 0);
  dash.rotateX(-Math.PI / 2);
  const rows = WRITE.map((_, i) => {
    const z = -0.56 + i * 0.125, words = [];
    const end = -0.39 + 0.5 + rand() * 0.28;
    for (let x = -0.39 + (i === 0 ? 0.2 : 0); x < end;) {
      const w = 0.05 + rand() * 0.12;
      if (x + w > 0.42) break;
      const m = new THREE.Mesh(dash, ink);
      m.position.set(x, 0.013, z);
      scene.add(m);
      words.push({ m, x, w });
      x += w + 0.035;
    }
    return { z, words, x0: words[0].x, x1: words[words.length - 1].x + words[words.length - 1].w };
  });

  const quill = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.012, 0.75, 5), basic(0xe8e0d0));
  shaft.position.y = 0.375;
  const vane = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.5), new THREE.MeshBasicMaterial({ color: 0xf4eee0, side: THREE.DoubleSide }));
  vane.position.set(0.03, 0.5, 0);
  quill.add(shaft, vane);
  quill.rotation.set(0.5, 0, -0.7);
  scene.add(quill);

  const c = document.createElement('canvas');
  c.width = 640; c.height = 260;
  const g = c.getContext('2d');
  g.strokeStyle = g.fillStyle = '#b3261a'; g.lineWidth = 18;
  g.strokeRect(14, 14, 612, 232);
  g.font = '900 170px Montserrat, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('VOID', 320, 138);
  const stamp = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.325), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  stamp.material.map.colorSpace = THREE.SRGBColorSpace;
  stamp.rotation.set(-Math.PI / 2, 0, 0.2);
  stamp.position.set(0.02, 0.02, 0.05);
  scene.add(stamp);

  return {
    scene, camera,
    update(T, key, u, dur) {
      let pen = null;
      rows.forEach((row, i) => {
        const k = clamp01((T - WRITE[i][0]) / (WRITE[i][1] - WRITE[i][0]));
        const x = lerp(row.x0, row.x1, k);
        for (const w of row.words) w.m.scale.x = Math.max(0.0001, Math.min(w.w, x - w.x));
        if (k > 0 && (k < 1 || !pen)) pen = [x, row.z, k < 1];
      });
      if (pen) quill.position.set(pen[0], pen[2] ? 0.015 + 0.006 * Math.sin(T * 38) : 0.08, pen[1] + (pen[2] ? 0.012 * Math.sin(T * 27) : 0));
      else quill.position.set(-0.19, 0.08, -0.56);
      const hit = T - STAMP;
      stamp.visible = key === 'void' && hit > 0;
      stamp.scale.setScalar(1 + 1.6 * Math.pow(clamp01(1 - hit / 0.1), 2));
      const shake = hit > 0 && key === 'void' ? 0.03 * Math.exp(-hit * 9) : 0;
      const push = smooth(u / dur);
      camera.position.set(shake * Math.sin(T * 90), 2.75 - 0.25 * push, 1.65 + shake * Math.sin(T * 70));
      camera.lookAt(0, 0, 0.42);
    },
  };
}

// ---- The county: a road through a valley, the houses it serves, and a man walking it.
function landSet(aspect, gltf) {
  const scene = new THREE.Scene(), camera = view(aspect);
  const rand = rng(1862);
  const heaven = sky([[0.96, 0.5, 0.18], [0.45, 0.22, 0.33], [0.06, 0.07, 0.2]], [[1.0, 0.8, 0.5], [0.78, 0.62, 0.62], [0.3, 0.42, 0.68]]);
  scene.add(heaven.mesh);
  const sun = new THREE.Mesh(new THREE.CircleGeometry(26, 24), basic(0xffd9a0));
  scene.add(sun);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), basic(0x17131c));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);
  // Ridges, paler with distance.
  for (let layer = 0; layer < 4; layer++) {
    const tone = basic(new THREE.Color(0x1b1622).lerp(new THREE.Color(0x6a3f4a), layer / 3.4));
    for (let i = 0; i < 12; i++) {
      const h = 16 + rand() * 22 + layer * 9;
      const m = new THREE.Mesh(new THREE.ConeGeometry(50 + rand() * 45, h, 5 + Math.floor(rand() * 3), 1), tone);
      const x = -330 + i * 60 + (rand() - 0.5) * 30;
      if (layer === 0 && Math.abs(x) < 70) continue;   // the valley the road runs through
      m.position.set(x, h / 2 - 2, -150 - layer * 75 - rand() * 30);
      m.rotation.y = rand() * 3;
      scene.add(m);
    }
  }
  // The road, as a ribbon along a winding line.
  const roadX = (z) => 7 * Math.sin((30 - z) * 0.045) + 3 * Math.sin((30 - z) * 0.11 + 1);
  const pts = [], idx = [];
  for (let i = 0, z = 40; z >= -230; z -= 2, i++) {
    const w = 1.1;
    pts.push(roadX(z) - w, 0.03, z, roadX(z) + w, 0.03, z);
    if (i) idx.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i);
  }
  const ribbon = new THREE.BufferGeometry();
  ribbon.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  ribbon.setIndex(idx);
  const road = new THREE.Mesh(ribbon, new THREE.MeshBasicMaterial({ color: 0x8c6a5a, side: THREE.DoubleSide }));
  scene.add(road);
  // Houses along it, each with a window that can be lit.
  const dark = basic(0x0e0b12);
  const windows = [];
  for (let i = 0; i < 11; i++) {
    const z = 6 - i * 15 - rand() * 6, side = i % 2 ? 1 : -1, x = roadX(z) + side * (5 + rand() * 7), s = 1 + rand() * 0.5;
    box(scene, dark, 3.2 * s, 2.4 * s, 2.8 * s, x, 1.2 * s, z);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.6 * s, 1.5 * s, 4, 1), dark);
    roof.position.set(x, 3.1 * s, z); roof.rotation.y = Math.PI / 4;
    scene.add(roof);
    const pane = box(scene, basic(0x0e0b12), 0.7 * s, 0.8 * s, 0.05, x - 0.5 * s, 1.3 * s, z + 1.42 * s);
    windows.push({ pane, order: rand() });
  }
  const walker = actor(gltf, scene);
  const lit = new THREE.Color(0xffc45e), unlit = new THREE.Color(0x0e0b12);

  return {
    scene, camera,
    // lights: film time at which the windows start to come on (never, if not given)
    update(T, key, u, dur, times = {}) {
      const k = times.lights === undefined ? 0 : (T - times.lights) / 3.2;
      const day = key === 'morning' ? smooth(u / dur) : 0;
      heaven.day.value = day;
      sun.position.set(-40, lerp(-14, 26, day), -820);
      road.material.color.setHex(0x8c6a5a).lerp(new THREE.Color(0xd8b890), day);
      for (const w of windows) w.pane.material.color.copy(unlit).lerp(lit, smooth((k - w.order * 0.8) / 0.12));
      walker.root.visible = key === 'walker';
      if (key === 'walker') {
        const z = 16 - 1.25 * u;
        walker.at(roadX(z), 0, z, Math.atan2(roadX(z - 1) - roadX(z), -1)).pose('Walk_Loop', u);
        camera.position.set(roadX(z) + 0.6, 1.5, z + 8.5);
        camera.lookAt(roadX(z), 0.15, z);
      } else {
        const push = smooth(u / dur);
        camera.position.set(1.5, 15 - 2 * push, 52 - 6 * push);
        camera.lookAt(0, -3, -30);
      }
    },
  };
}

// ---- The father's house.
function houseSet(aspect, gltf) {
  const scene = new THREE.Scene(), camera = view(aspect);
  const heaven = sky([[0.9, 0.8, 0.66], [0.66, 0.7, 0.76], [0.36, 0.47, 0.62]], [[0.9, 0.8, 0.66], [0.66, 0.7, 0.76], [0.36, 0.47, 0.62]]);
  scene.add(heaven.mesh, new THREE.HemisphereLight(0xb8c4d8, 0x4a4436, 2.0));
  const sunlight = new THREE.DirectionalLight(0xffe0b0, 1.6);
  sunlight.position.set(30, 40, 30);
  scene.add(sunlight);
  const rand = rng(8000);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), flat(0x6b6a4c));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);
  const far = basic(0x8d97a8);
  for (let i = 0; i < 9; i++) {
    const h = 22 + rand() * 26;
    const m = new THREE.Mesh(new THREE.ConeGeometry(60 + rand() * 40, h, 6, 1), far);
    m.position.set(-280 + i * 70, h / 2 - 2, -220 - rand() * 60);
    scene.add(m);
  }
  const board = flat(0x7a6a58), slate = flat(0x35302f), ink = basic(INK);
  box(scene, board, 6, 3.2, 4, -1.2, 1.6, -2);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(4.8, 2.2, 4, 1), slate);
  roof.position.set(-1.2, 4.3, -2); roof.rotation.y = Math.PI / 4; roof.scale.z = 0.8;
  scene.add(roof);
  box(scene, slate, 0.6, 1.6, 0.6, 0.6, 4.6, -2.4);
  box(scene, basic(0xe3a85c), 1.0, 2.0, 0.08, -0.75, 1.0, 0.02);   // open door, lit from inside
  box(scene, basic(0xffc870), 0.8, 0.9, 0.06, -2.9, 1.75, 0.02); // window
  box(scene, ink, 0.05, 0.9, 0.08, -2.9, 1.75, 0.03); box(scene, ink, 0.8, 0.05, 0.08, -2.9, 1.75, 0.03);
  box(scene, flat(0x8a8064), 1.3, 0.02, 16, 0.1, 0.012, 8.2);   // path
  for (let z = 2; z < 15; z += 1.6) for (const x of [-1.6, 1.9]) box(scene, slate, 0.1, 0.9, 0.1, x, 0.45, z);
  for (const x of [-1.6, 1.9]) box(scene, slate, 0.05, 0.06, 13, x, 0.7, 8.4);
  // A bare tree beside the house.
  const trunk = V(3.6, 0, -1.5);
  box(scene, ink, 0.3, 3.2, 0.3, trunk.x, 1.6, trunk.z);
  for (let i = 0; i < 9; i++) {
    const m = box(scene, ink, 0.09, 1.6 + rand(), 0.09, trunk.x + (rand() - 0.5) * 1.6, 3.4 + rand() * 1.2, trunk.z + (rand() - 0.5));
    m.rotation.z = (rand() - 0.5) * 1.8; m.rotation.x = (rand() - 0.5) * 0.8;
  }
  const judge = actor(gltf, scene, { hat: 0.2 }), father = actor(gltf, scene, { hat: 0 });
  judge.attach('hand_r', new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.3, 0.22)), 0, -0.05, 0.1).material = basic(0xf2ead6);

  const p = V();
  return {
    scene, camera,
    update(T, key, u, dur, times = {}) {
      const push = smooth(u / dur);
      father.root.visible = key === 'door';
      if (key === 'walk') {
        judge.at(0.1, 0, 7.5 - 1.3 * u, Math.PI).pose('Walk_Formal_Loop', u);
        camera.position.set(1.3, 1.7, 15.5 - 1.2 * push);
        camera.lookAt(-0.3, -0.3, 0);
      } else {
        father.at(-0.72, 0, 0.75, Math.PI / 2).pose('Idle_Loop', T);
        judge.at(0.55, 0, 0.75, -Math.PI / 2).pose('Idle_Talking_Loop', T);
        // He hands the paper back: an arm out, palm down, and lowered again.
        if (times.give !== undefined) father.reach('r', p.set(0.1, 1.15, 0.85), 0.9 * pulse(T, times.give, times.give + 1.5, 0.45));
        camera.position.set(0.1, 1.35, 6.4 - 0.6 * push);
        camera.lookAt(-0.1, 0.42, 0.75);
      }
    },
  };
}

export async function buildShot(aspect) {
  const [tl, gltf] = await Promise.all([fetch('./src/drama_timeline.json').then((r) => r.json()), loadFigures()]);
  const at = (line, chunk = 0) => tl.lines[line - 1].chunks[chunk];   // when a caption of a line is spoken
  const cut = (line, chunk = 0) => at(line, chunk) - 0.12;

  // When each line of the will is written: nine lines over lines 3 to 6 of the narration.
  const WRITE = [
    [at(3) + 0.3, at(3, 1) + 0.5], [at(3, 2), at(4) - 0.1], [at(4, 3) - 0.1, at(5) - 0.2],
    [at(5) + 0.1, at(5, 1) - 0.1], [at(5, 1) + 0.1, at(5, 2) - 0.1], [at(5, 5), at(5, 6) + 0.2], [at(5, 6) + 0.3, at(6) - 0.1],
    [at(6), at(6, 1)], [at(6, 1), at(6, 2)],
  ];
  const fire = fireSet(aspect, gltf), room = roomSet(aspect, gltf), table = tableSet(aspect, WRITE, at(10, 4) + 0.3);
  const land = landSet(aspect, gltf), house = houseSet(aspect, gltf);

  // [starts at, set, shot, moments the shot plays to]
  const SHOTS = [
    [0, fire, 'drag'],
    [cut(2), room, 'wide'],
    [cut(3), table, 'write'],
    [cut(4), room, 'spoon', { a: at(4, 1) + 0.3, b: at(4, 2) + 0.1 }],
    [cut(4, 3), table, 'write'],
    [cut(5, 2), room, 'two'],
    [cut(5, 5), table, 'write'],
    [cut(6), land, 'valley'],
    [cut(6, 3), land, 'walker'],
    [cut(7), room, 'doctor', { a: at(7, 2) }],
    [cut(8), room, 'priest', { a: at(8, 2) }],
    [cut(9), room, 'lamp', { out: at(9, 2) + 0.35 }],
    [cut(10), table, 'void'],
    [cut(11), house, 'walk'],
    [cut(12), house, 'door', { give: at(12, 2) }],
    [cut(13), fire, 'into'],
    [cut(13, 2), table, 'write'],
    [cut(13, 5), house, 'door'],
    [cut(13, 7), land, 'morning', { lights: at(13, 7) }],
  ];

  const film = {
    scene: fire.scene, camera: fire.camera, fps: FPS, duration: tl.duration,
    update(T) {
      let i = SHOTS.length - 1;
      while (i > 0 && SHOTS[i][0] > T) i--;
      const [start, set, key, times] = SHOTS[i];
      const end = i + 1 < SHOTS.length ? SHOTS[i + 1][0] : tl.duration;
      set.update(T, key, T - start, end - start, times);
      film.scene = set.scene; film.camera = set.camera;
    },
    overlay(ctx, T, W, H) {
      const black = Math.max(1 - smooth(T / 0.5), smooth((T - (tl.duration - 1.7)) / 1.4));
      if (black > 0) { ctx.fillStyle = `rgba(0,0,0,${black})`; ctx.fillRect(0, 0, W, H); }
      drawCaptions(ctx, T, W, H, tl.captions, CAPTION_Y);
    },
  };
  return film;
}
