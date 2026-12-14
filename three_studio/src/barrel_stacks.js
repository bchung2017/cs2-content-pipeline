// Opening shot: 2,000 barrels (1859) next to 2,000,000 barrels (1861) on a timeline.
// Each stack is a rectangular block drawn as flat faces; a shader paints the barrels on them, so only the outside
// of a stack costs anything. The small stack is 10 x 20 x 10 barrels, the big one 100 x 200 x 100.
import * as THREE from 'three';

export const FPS = 30;
export const DURATION = 4.0;
const D = 1.0, HB = 1.5;   // barrel diameter and height

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };

const FRAG = `
  varying vec2 vUv;
  uniform vec2 cells; uniform float fill; uniform float light; uniform float lid;
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  void main(){
    vec2 c = vUv * cells, id = floor(c), f = fract(c);
    if (lid < 0.5 && c.y > fill) discard;
    float px = max(fwidth(c.x), fwidth(c.y));            // barrels per pixel
    vec3 wood = vec3(0.56, 0.36, 0.18), gap = vec3(0.05, 0.035, 0.03), hoop = vec3(0.17, 0.15, 0.14);
    float tint = mix(0.8 + 0.4 * hash(id), 1.0, smoothstep(0.35, 0.9, px));
    vec3 col; float cover;
    if (lid > 0.5) {
      float r = length(f - 0.5);
      cover = 1.0 - smoothstep(0.46 - px, 0.46 + px, r);
      col = r > 0.37 ? hoop * 1.7 : wood * 1.15;
    } else {
      float hw = 0.40 + 0.07 * (1.0 - pow(2.0 * f.y - 1.0, 2.0));
      float x = abs(f.x - 0.5) / hw;
      cover = 1.0 - smoothstep(1.0 - px / hw, 1.0 + px / hw, x);
      float shade = 0.45 + 0.55 * floor(sqrt(max(0.0, 1.0 - x * x)) * 3.0 + 0.5) / 3.0;
      float h = min(min(abs(f.y - 0.1), abs(f.y - 0.3)), min(abs(f.y - 0.7), abs(f.y - 0.9)));
      col = (h < 0.035 ? hoop * 1.4 : wood) * shade;
    }
    col = mix(gap, col * tint, cover);
    vec3 far = mix(gap, wood * 0.82, lid > 0.5 ? 0.66 : 0.8);   // what a barrel averages to when smaller than a pixel
    col = mix(col, far, smoothstep(0.3, 0.8, px));
    gl_FragColor = vec4(col * light, 1.0);
    #include <colorspace_fragment>
  }`;
const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

function face(w, h, cu, cv, light, lid) {
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG,
    uniforms: { cells: { value: new THREE.Vector2(cu, cv) }, fill: { value: cv }, light: { value: light }, lid: { value: lid ? 1 : 0 } },
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
}

// A block of nx * ny * nz barrels centred on x, front face on z = 0. Back and bottom are never drawn.
function stack(scene, nx, ny, nz, x) {
  const w = nx * D, h = ny * HB, d = nz * D;
  const front = face(w, h, nx, ny, 0.9, false);
  front.position.set(x, h / 2, 0);
  const left = face(d, h, nz, ny, 0.62, false);
  left.rotation.y = -Math.PI / 2;
  left.position.set(x - w / 2, h / 2, -d / 2);
  const right = face(d, h, nz, ny, 0.62, false);
  right.rotation.y = Math.PI / 2;
  right.position.set(x + w / 2, h / 2, -d / 2);
  const top = face(w, d, nx, nz, 1.0, true);
  top.rotation.x = -Math.PI / 2;
  scene.add(front, left, right, top);
  return (rows) => {
    for (const m of [front, left, right]) m.material.uniforms.fill.value = rows;
    top.position.set(x, rows * HB, -d / 2);
    top.visible = rows > 0;
  };
}

export function label(scene, text, cy, px = 170) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  sprite.center.set(0.5, cy);
  sprite.renderOrder = 10;
  scene.add(sprite);
  let shown = null;
  sprite.setText = (s) => {
    if (s === shown) return;
    shown = s;
    ctx.clearRect(0, 0, 1024, 256);
    let size = px;
    ctx.font = `700 ${size}px Montserrat, sans-serif`;
    const wide = ctx.measureText(s).width;
    if (wide > 940) size *= 940 / wide;
    ctx.font = `700 ${size}px Montserrat, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 22; ctx.lineJoin = 'round'; ctx.strokeStyle = '#14101c';
    ctx.strokeText(s, 512, 136);
    ctx.fillStyle = '#fff2d8';
    ctx.fillText(s, 512, 136);
    tex.needsUpdate = true;
  };
  sprite.setText(text);
  return sprite;
}

export function buildShot(aspect) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x2b2338);
  const camera = new THREE.PerspectiveCamera(38, aspect, 0.5, 4000);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), new THREE.MeshBasicMaterial({ color: 0x3d3024 }));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  const SMALL_X = 0, BIG_X = 100;
  const fillSmall = stack(scene, 10, 20, 10, SMALL_X);
  const fillBig = stack(scene, 100, 200, 100, BIG_X);
  fillSmall(20);

  // Timeline: a bar on the ground in front of the stacks, with a tick under each year.
  const axisMat = new THREE.MeshBasicMaterial({ color: 0xfff2d8 });
  const axis = new THREE.Mesh(new THREE.BoxGeometry(340, 1, 1), axisMat);
  axis.position.set(70, 0.5, 14);
  const ticks = [SMALL_X, BIG_X].map((x) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), axisMat);
    m.position.set(x, 0.5, 14);
    scene.add(m);
    return m;
  });
  scene.add(axis);

  const labels = [
    [label(scene, '1859', 1.1), new THREE.Vector3(SMALL_X, 0, 18)],
    [label(scene, '1861', 1.1), new THREE.Vector3(BIG_X, 0, 18)],
    [label(scene, '2,000', -0.1), new THREE.Vector3(SMALL_X, 20 * HB, -5)],
    [label(scene, '0', -0.1), new THREE.Vector3(BIG_X, 0, -50)],
  ];
  const counter = labels[3];

  const from = new THREE.Vector3(-17, 30, 84), fromLook = new THREE.Vector3(0, 13, -5);
  const to = new THREE.Vector3(-95, 300, 640), toLook = new THREE.Vector3(82, 150, -50);
  const look = new THREE.Vector3();

  function update(t) {
    const rows = 200 * (1 - Math.pow(1 - clamp01((t - 1.2) / 2.2), 3));
    fillBig(rows);
    counter[0].visible = rows > 0;
    counter[0].setText((Math.round(rows) * 10000).toLocaleString('en-US'));
    counter[1].y = rows * HB;

    const k = smooth((t - 0.8) / 2.6);
    camera.position.lerpVectors(from, to, k);
    look.lerpVectors(fromLook, toLook, k);
    camera.lookAt(look);

    // Keep the line weight and the text the same size on screen while the camera pulls back.
    const s = camera.position.distanceTo(look);
    axis.scale.set(1, s * 0.006, s * 0.006);
    for (const m of ticks) m.scale.set(s * 0.006, s * 0.006, s * 0.05);
    for (const [sprite, at] of labels) {
      sprite.position.copy(at);
      const h = camera.position.distanceTo(at) * 0.045;
      sprite.scale.set(h * 4, h, 1);
    }
  }

  return { scene, camera, update, fps: FPS, duration: DURATION };
}
