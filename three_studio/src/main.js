// Opens as a looping preview in a browser. With ?capture in the URL nothing plays on its own:
// render.cjs calls window.frameJpeg(i) for each frame.
import * as THREE from 'three';
import { buildShot as rouseFire } from './rouse_fire.js';
import { buildShot as barrelStacks } from './barrel_stacks.js';
import { buildShot as film } from './film.js';

const SHOTS = { rouse_fire: rouseFire, barrel_stacks: barrelStacks, film };
const params = new URLSearchParams(location.search);

const W = 1080, H = 1920;
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H, false);

const shot = (SHOTS[params.get('shot')] || rouseFire)(W / H);
window.SHOT = { fps: shot.fps, frames: Math.round(shot.duration * shot.fps), width: W, height: H };
window.renderFrame = (i) => {
  shot.update(i / shot.fps);
  renderer.render(shot.scene, shot.camera);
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
