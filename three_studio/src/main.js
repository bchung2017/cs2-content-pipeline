// Opens as a looping preview in a browser. With ?capture in the URL nothing plays on its own:
// render.cjs calls window.frameJpeg(i) for each frame.
import * as THREE from 'three';
import { buildShot as rouseFire } from './rouse_fire.js';
import { buildShot as barrelStacks } from './barrel_stacks.js';
import { buildShot as film } from './film.js';
import { buildShot as drama } from './drama.js';
import { buildShot as rouseLong } from './rouse_long.js';
import { buildShot as fireShort } from './fire_short.js';
import { chapter } from './rouse_chapters.js';

const SHOTS = { rouse_fire: rouseFire, barrel_stacks: barrelStacks, film, drama, rouse_long: rouseLong, fire_short: fireShort };
for (let n = 1; n <= 5; n++) SHOTS[`rouse_ch${n}`] = chapter(n - 1);
const params = new URLSearchParams(location.search);

// Portrait by default; ?land renders the same film 1920 x 1080.
const LAND = params.has('land');
const W = LAND ? 1920 : 1080, H = LAND ? 1080 : 1920;
const canvas = document.getElementById('c');
if (LAND) Object.assign(canvas.style, params.has('capture') ? { width: `${W}px`, height: `${H}px` } : { width: '100vw', height: 'auto', aspectRatio: '16 / 9' });
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H, false);

// Fonts first: the shots draw their labels as they are built.
await Promise.all([700, 900].map(async (weight) => {
  const url = `url(./node_modules/@fontsource/montserrat/files/montserrat-latin-${weight}-normal.woff2)`;
  document.fonts.add(await new FontFace('Montserrat', url, { weight: String(weight) }).load());
}));

const shot = await (SHOTS[params.get('shot')] || rouseFire)(W / H);   // drama loads its figures first
window.SHOT = { fps: shot.fps, frames: Math.round(shot.duration * shot.fps), width: W, height: H };
// Captions and other flat graphics: a shot may draw them on a 2D canvas that is laid over the picture.
const hud = document.createElement('canvas');
hud.width = W; hud.height = H;
const hudCtx = hud.getContext('2d');
const hudTexture = new THREE.CanvasTexture(hud);
hudTexture.colorSpace = THREE.SRGBColorSpace;
const hudScene = new THREE.Scene();
hudScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2),
  new THREE.MeshBasicMaterial({ map: hudTexture, transparent: true, depthTest: false })));
const hudCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
renderer.autoClear = false;

window.renderFrame = (i) => {
  const t = i / shot.fps;
  shot.update(t);
  renderer.clear();
  renderer.render(shot.scene, shot.camera);
  if (shot.overlay) {
    hudCtx.clearRect(0, 0, W, H);
    shot.overlay(hudCtx, t, W, H);
    hudTexture.needsUpdate = true;
    renderer.render(hudScene, hudCamera);
  }
};
window.frameJpeg = (i, quality = 0.95) => {
  window.renderFrame(i);
  return canvas.toDataURL('image/jpeg', quality).split(',')[1];
};

if (params.has('capture')) {
  document.body.classList.add('capture');
} else {
  const t0 = performance.now();
  const tick = () => {
    const t = ((performance.now() - t0) / 1000) % (shot.duration + 1);   // hold the last frame for a second
    window.renderFrame(Math.min(window.SHOT.frames - 1, Math.floor(t * shot.fps)));
    requestAnimationFrame(tick);
  };
  tick();
}
window.READY = true;
