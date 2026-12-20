// Flat 2D scenes for the long Rouse film: the people. Stick figures (stick2d.js) with clothes, in simple painted
// rooms and landscapes, acting out what the narration says. Each scene is a pure function of its own clock u (seconds
// into the shot) and draws the whole frame; captions and cards go on top. Frame is 1080 x 1920; subjects stay above the
// caption line at 68% (y 1306).
import { stick, reach } from './stick2d.js';

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
const lerp = (a, b, k) => a + (b - a) * k;
const TAU = Math.PI * 2;
const GY = 1090;   // ground line

// ---- Poses. yaw 90 faces right, -90 faces left; limbs [flex, out, bend] in degrees (stick2d.js).
const STAND = { yaw: 90, lean: 2, legR: [2, 6, 2], legL: [-2, 6, 2], armR: [4, 10, 8], armL: [-4, 10, 8] };
const SIT = { yaw: 90, lean: 4, legR: [86, 6, 86], legL: [82, 6, 82], armR: [30, 8, 50], armL: [24, 8, 50] };
const LIE = { yaw: 90, lean: 0, legR: [0, 4, 0], legL: [0, 4, 0], armR: [8, 6, 6], armL: [-4, 6, 6] };
function mix(a, b, k) {
  const o = {};
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const x = a[key] ?? b[key], y = b[key] ?? a[key];
    o[key] = Array.isArray(x) ? x.map((v, i) => lerp(v, y[i] ?? v, k)) : typeof x === 'number' ? lerp(x, y, k) : (k < 0.5 ? x : y);
  }
  return o;
}
// Key poses [time, pose]: held, then a quick eased move to the next (snappy, like hand-keyed animation).
function keyed(u, keys, move = 0.35) {
  if (u <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, a] = keys[i], [t1, b] = keys[i + 1];
    if (u < t1) return mix(a, b, smooth((u - (t1 - Math.min(move, t1 - t0))) / Math.min(move, t1 - t0)));
  }
  return keys[keys.length - 1][1];
}
const face = (p, dir) => ({ ...p, yaw: dir > 0 ? Math.abs(p.yaw ?? 90) : -Math.abs(p.yaw ?? 90) });
function walk(ph, lean = 4) {
  const s = Math.sin(TAU * ph), c = Math.cos(TAU * ph);
  return { yaw: 90, lean, legR: [24 * s, 6, 6 + 30 * Math.max(0, c)], legL: [-24 * s, 6, 6 + 30 * Math.max(0, -c)], armR: [-18 * s, 8, 18], armL: [18 * s, 8, 18] };
}
function run(ph) {
  const s = Math.sin(TAU * ph), c = Math.cos(TAU * ph);
  return { yaw: 82, lean: 18, legR: [40 * s + 6, 6, 22 + 70 * Math.max(0, c)], legL: [-40 * s + 6, 6, 22 + 70 * Math.max(0, -c)], armR: [-50 * s, 12, 92], armL: [50 * s, 10, 88], air: 0.03 * Math.abs(Math.sin(TAU * ph)) };
}
// Talking on the spot: the hands come up and go down, the body shifts a little. seed varies one talker from another.
function talk(u, seed = 0, base = STAND, amount = 1) {
  const n = (a, b) => 0.5 + 0.5 * Math.sin(u * a + seed * 3.1) * Math.sin(u * b + seed * 1.7);
  return { ...base, lean: (base.lean || 0) + 4 * amount * (n(1.3, 0.7) - 0.5), curl: 6 * amount * (n(2.1, 0.9) - 0.5),
    armR: [lerp(base.armR[0], 55, amount * n(2.3, 0.8)), base.armR[1], lerp(base.armR[2], 85, amount * n(1.9, 1.1))],
    armL: [lerp(base.armL[0], 25, amount * n(1.5, 0.6) * 0.7), base.armL[1], lerp(base.armL[2], 60, amount * n(1.2, 0.5))] };
}
// Hip height above the ground for a pose standing on its lowest foot, so a figure can move between standing and
// sitting or lying with one anchor (the hip).
const hipUp = (pose, H) => { const m = stick(null, 0, 0, H, pose, '#000', { measure: true, hipAt: [0, 0] }); return Math.max(m.footR[1], m.footL[1]); };

// ---- People. The same coat and colours every time a person appears. Nothing is known of what they looked like.
const LOOK = {
  rouse: { skin: '#e8b890', hair: '#3a2416', coat: '#7a5434', shirt: '#efe6d2', trousers: '#9a8e78', shoes: '#1a1210' },
  dimick: { skin: '#f0c8a0', hair: '#8a6a4a', mustache: '#6a4a30', glasses: true, coat: '#2e3a4e', shirt: '#e8e2d4', tie: '#7a1e1e', trousers: '#4a4a52', shoes: '#141010' },
  work1: { skin: '#d8a070', hair: '#2a1a10', hat: 'cap', hatColor: '#3a3028', coat: '#9a3a2a', trousers: '#5a4a36', shoes: '#1a1210' },
  work2: { skin: '#c89060', hair: '#1a1210', beard: '#1a1210', hat: 'cap', hatColor: '#4a4038', coat: '#3a5a7a', trousers: '#6a5840', shoes: '#1a1210' },
  work3: { skin: '#e0b088', hair: '#a07040', hat: 'bowler', hatColor: '#2a2420', coat: '#6a6a3a', shirt: '#ddd4c0', trousers: '#3a3a40', shoes: '#1a1210' },
  work4: { skin: '#b07a50', hair: '#141010', mustache: '#141010', coat: '#5a4a6a', trousers: '#4a3c2c', shoes: '#1a1210' },
  gent1: { skin: '#ecc098', hair: '#4a3a2a', mustache: '#4a3a2a', coat: '#1e1e26', shirt: '#f0ece0', tie: '#1a1a1a', trousers: '#3a3a42', shoes: '#0e0c0c' },
  gent2: { skin: '#e4b48a', hair: '#6a4a2a', beard: '#5a3a22', coat: '#4a3a2e', shirt: '#ece4d0', trousers: '#5a5048', shoes: '#141010' },
  gent3: { skin: '#f0caa4', hair: '#2a2a2a', coat: '#3a4a3a', shirt: '#ece6d8', tie: '#2a3a5a', trousers: '#4a4438', shoes: '#141010' },
  shop: { skin: '#e8b48c', hair: '#5a3a1e', mustache: '#5a3a1e', coat: '#e2d8c2', trousers: '#3a3430', shoes: '#141010' },
  doctor: { skin: '#ecc49c', hair: '#8a8a8a', beard: '#9a9a9a', coat: '#16161c', shirt: '#f4f0e6', tie: '#16161c', trousers: '#24242c', shoes: '#0a0a0a' },
  clergy: { skin: '#e8bc94', hair: '#5a4a3a', coat: '#141418', shirt: '#f8f8f4', trousers: '#141418', shoes: '#0a0a0a' },
  father: { skin: '#e4b896', hair: '#d4d0c8', beard: '#dcd8d0', coat: '#3a3228', shirt: '#e6dcc8', trousers: '#3a342c', shoes: '#141010' },
  carer: { skin: '#c88a60', hair: '#1a1210', coat: '#7ab0d0', trousers: '#6a9ec0', shoes: '#f0f0f0' },
  elder: { skin: '#ecc8a8', hair: '#e8e6e0', coat: '#a07858', shirt: '#e8e0d0', trousers: '#5a5a62', shoes: '#2a2424' },
  child: { skin: '#e0a878', hair: '#3a2210', coat: '#d0382a', trousers: '#3a5a8a', shoes: '#f0f0f0' },
};
const fig = (g, x, y, H, pose, who, opts) => stick(g, x, y, H, pose, '#f2efe8', { look: LOOK[who], ...opts });
const at = (who, H, hip) => (g, pose, extra = {}) => fig(g, 0, 0, H, pose, who, { hipAt: hip, ...extra });

// ---- Painting.
function rng(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
const rect = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
const ell = (g, c, x, y, rx, ry) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fill(); };
const poly = (g, c, pts) => { g.fillStyle = c; g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) g.lineTo(p[0], p[1]); g.fill(); };
const seg = (g, c, w, a, b) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); };
function vgrad(g, stops, y0, y1, x = 0, w = 1080) {
  const gr = g.createLinearGradient(0, y0, 0, y1);
  stops.forEach((c, i) => gr.addColorStop(i / (stops.length - 1), c));
  g.fillStyle = gr; g.fillRect(x, y0, w, y1 - y0);
}
function glowAt(g, x, y, r, rgb, a = 0.5) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r);
}
function hills(g, y, amp, col, seed, off = 0) {
  g.fillStyle = col; g.beginPath(); g.moveTo(0, 1920);
  for (let x = 0; x <= 1080; x += 30) g.lineTo(x, y - amp * (0.6 * Math.sin((x + off) / 170 + seed) + 0.4 * Math.sin((x + off) / 61 + seed * 2)));
  g.lineTo(1080, 1920); g.fill();
}
function pines(g, n, y0, y1, h0, h1, col, seed, off = 0) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const x = ((r() * 1400 - off) % 1400 + 1400) % 1400 - 160, y = lerp(y0, y1, r()), h = lerp(h0, h1, r());
    poly(g, col, [[x, y - h], [x - h * 0.28, y], [x + h * 0.28, y]]);
  }
}
function derrick(g, x, y, h, col, w = 6) {
  const b = h * 0.17, t = h * 0.04;
  g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.beginPath();
  g.moveTo(x - b, y); g.lineTo(x - t, y - h); g.lineTo(x + t, y - h); g.lineTo(x + b, y);
  for (let k = 1; k < 5; k++) { const yy = y - (h * k) / 5, ww = lerp(b, t, k / 5), wp = lerp(b, t, (k - 1) / 5); g.moveTo(x - ww, yy); g.lineTo(x + ww, yy); g.moveTo(x - wp, yy + h / 5); g.lineTo(x + ww, yy); }
  g.stroke();
}
const flame = (g, x, y, w, h, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(x - w, y); g.quadraticCurveTo(x - w * 0.6, y - h * 0.5, x, y - h); g.quadraticCurveTo(x + w * 0.7, y - h * 0.45, x + w, y); g.fill(); };
function fire(g, x, y, s, u) {
  const f = (k) => 1 + 0.06 * Math.sin(u * 9 + k) + 0.04 * Math.sin(u * 17 + k * 2);
  flame(g, x, y, 190 * s, 620 * s * f(0), '#c8361a'); flame(g, x - 20 * s, y, 140 * s, 470 * s * f(1), '#f06a1e');
  flame(g, x + 20 * s, y, 110 * s, 380 * s * f(2), '#ff9a2a'); flame(g, x, y, 60 * s, 230 * s * f(3), '#ffd86a');
}
function barrel(g, x, y, r = 46, col = '#8a5a2c', tilt = 0) {   // standing, bottom centre at (x, y)
  g.save(); g.translate(x, y); g.rotate(tilt);
  g.fillStyle = col; g.beginPath(); g.moveTo(-r * 0.86, 0); g.quadraticCurveTo(-r * 1.08, -r * 1.1, -r * 0.86, -r * 2.2); g.lineTo(r * 0.86, -r * 2.2); g.quadraticCurveTo(r * 1.08, -r * 1.1, r * 0.86, 0); g.fill();
  for (const k of [0.25, 0.7, 1.5, 1.95]) rect(g, '#2a2420', -r * (k === 0.7 || k === 1.5 ? 1.02 : 0.92), -r * k - 4, r * (k === 0.7 || k === 1.5 ? 2.04 : 1.84), 8);
  g.restore();
}
function rollBarrel(g, x, y, r, a, col = '#8a5a2c') {   // on its side, seen end-on: a disc with hoops, turned by a
  ell(g, col, x, y - r, r, r); ell(g, '#2a2420', x, y - r, r * 0.82, r * 0.82); ell(g, col, x, y - r, r * 0.7, r * 0.7);
  for (let k = 0; k < 3; k++) { const b = a + (k * TAU) / 3; seg(g, '#5a3a1c', 5, [x, y - r], [x + Math.cos(b) * r * 0.66, y - r + Math.sin(b) * r * 0.66]); }
}
function table(g, x, y, w, col = '#4a2e1c', legH = 160) {
  rect(g, col, x - w / 2, y, w, 18);
  for (const dx of [-w / 2 + 14, w / 2 - 30]) rect(g, col, x + dx, y + 18, 16, legH);
}
function chair(g, x, floor, dir, col = '#5a3a22') {   // seat at floor - 100, back on the side away from dir
  rect(g, col, x - 44, floor - 104, 88, 12);
  rect(g, col, x - 40, floor - 92, 10, 92); rect(g, col, x + 30, floor - 92, 10, 92);
  rect(g, col, x - dir * 44 - 5, floor - 230, 10, 130);
}
function room(g, wall, floor, seams = 0) {
  rect(g, wall, 0, 0, 1080, GY); rect(g, floor, 0, GY, 1080, 830);
  if (seams) for (let x = 20; x < 1080; x += seams) rect(g, 'rgba(0,0,0,0.12)', x, 0, 4, GY);
  rect(g, 'rgba(0,0,0,0.25)', 0, GY - 14, 1080, 14);
}
function windowAt(g, x, y, w, h, glass, frame = '#2a1a10') {
  rect(g, glass, x, y, w, h);
  g.strokeStyle = frame; g.lineWidth = 12; g.strokeRect(x, y, w, h);
  seg(g, frame, 8, [x + w / 2, y], [x + w / 2, y + h]); seg(g, frame, 8, [x, y + h / 2], [x + w, y + h / 2]);
}
function oilLamp(g, x, y, u) {   // standing on a surface at y
  rect(g, '#b8862e', x - 16, y - 50, 32, 50); rect(g, 'rgba(255,240,200,0.5)', x - 12, y - 110, 24, 60);
  ell(g, '#fff2b0', x, y - 74, 6, 12 + Math.sin(u * 11));
  glowAt(g, x, y - 74, 260, '255,190,90', 0.32);
}
// Draw a tool held in two hands: a line from the back hand through the front hand, extending past it.
function tool(g, a, b, len, col = '#6a4a2a', w = 9) {
  const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1, tip = [b[0] + (dx / d) * len, b[1] + (dy / d) * len];
  seg(g, col, w, [a[0] - (dx / d) * 30, a[1] - (dy / d) * 30], tip);
  return { tip, dir: [dx / d, dy / d] };
}
// A shovel held in both hands: handle from the higher hand through the lower one, blade past it.
function shovel(g, j, len, load, w = 9) {
  const [a, b] = j.handL[1] < j.handR[1] ? [j.handL, j.handR] : [j.handR, j.handL];
  const t = tool(g, a, b, len, '#6a4a2a', w);
  shovelBlade(g, t, 0, '#3a3a40', load);
  return t;
}
function shovelBlade(g, t, dir, col = '#3a3a40', load = null) {
  g.save(); g.translate(t.tip[0], t.tip[1]); g.rotate(Math.atan2(t.dir[1], t.dir[0]));
  g.fillStyle = col; g.fillRect(-6, -22, 52, 44);
  if (load) { g.fillStyle = load; g.beginPath(); g.ellipse(22, -20, 26, 14, 0, 0, TAU); g.fill(); }
  g.restore();
}
// Something thrown: a parabola from a to b over [t0, t0 + d], in screen space; returns null before and after.
function arc(u, t0, d, a, b, h) {
  const k = (u - t0) / d;
  if (k < 0 || k > 1) return null;
  return [lerp(a[0], b[0], k), lerp(a[1], b[1], k) - h * 4 * k * (1 - k)];
}

// ---- Settings shared by several scenes.
function nightFireBg(g, u, scroll = 0, fireX = 270) {   // the burning well at night; scroll moves the world left (tracking a runner)
  vgrad(g, ['#120c18', '#3a1a14', '#7a3018'], 0, 1100);
  hills(g, 930, 50, '#1e1216', 1, scroll * 0.1);
  pines(g, 26, 900, 960, 60, 130, '#140c10', 7, scroll * 0.2);
  const fx = fireX - scroll * 0.04;
  for (let i = 0; i < 14; i++) ell(g, i % 2 ? '#2a2026' : '#241c22', fx + i * 22 + 30 * Math.sin(i + u * 0.3), 620 - i * 48 - (u * 12) % 48, 90 + i * 9, (90 + i * 9) * 0.75);
  fire(g, fx, 1060, 1, u);
  derrick(g, fx, 1045, 400, '#120a0a', 9);
  for (const [x, w, h] of [[80, 90, 160], [430, 110, 200], [520, 70, 110], [20, 60, 120]]) { const xx = x + fireX - 270 - scroll * 0.04; flame(g, xx, 1062, w, h * (1 + 0.08 * Math.sin(u * 7 + x)), '#d8461c'); flame(g, xx, 1062, w * 0.55, h * 0.6, '#ffb03a'); }
  vgrad(g, ['#3a2016', '#1a100c'], 1050, 1920);
  const r = rng(31);
  for (let i = 0; i < 30; i++) { const x = ((r() * 2400 - scroll) % 2400 + 2400) % 2400 - 300; ell(g, '#120a08', x, 1080 + r() * 60, 40 + r() * 90, 6 + r() * 8); }
  for (let i = 0; i < 40; i++) { const y = 500 + ((r() * 560 - u * 60) % 560 + 560) % 560, x = 80 + r() * 700 + fireX - 270 - scroll * 0.04; g.fillStyle = `rgba(255,${150 + r() * 80 | 0},60,${0.4 + r() * 0.6})`; g.fillRect(x, y, 3 + r() * 4, 3 + r() * 4); }
}
function dayBg(g, sky = ['#8fb6d4', '#cfe0e8'], ground = '#6e6038', seed = 3) {
  vgrad(g, sky, 0, 1000);
  hills(g, 900, 60, '#6a8a6a', seed); pines(g, 40, 860, 960, 60, 140, '#3a5a36', seed + 1);
  hills(g, 990, 20, '#5a7a48', seed + 2);
  rect(g, ground, 0, 1040, 1080, 880); vgrad(g, [ground, '#3e3420'], 1040, 1920);
}
function shanty(g, u, out = 1) {   // the workman's shanty: board walls, a window full of fire, a lamp on a crate
  room(g, '#6a4a2c', '#2e2016', 54);
  const b = 0.8 + 0.2 * Math.sin(u * 7) * Math.sin(u * 13.7 + 1);
  windowAt(g, 610, 420, 220, 260, `rgb(${255 * b | 0},${110 * b | 0},${30 * b | 0})`);
  glowAt(g, 720, 550, 420, '255,110,30', 0.22 * b);
  rect(g, '#4a3220', 940, 960, 120, 130);
  oilLamp(g, 1000, 960, u);
  for (let i = 0; i < 3; i++) rect(g, '#2a1a10', 90 + i * 40, 560, 12, 160);   // tools on pegs
}
function bed(g, x0, x1) {   // a workman's bed: frame and a straw mattress, top at y 955
  rect(g, '#2a1a10', x0, 975, x1 - x0, 26); rect(g, '#2a1a10', x0, 975, 16, 115); rect(g, '#2a1a10', x1 - 16, 975, 16, 115);
  rect(g, '#2a1a10', x0, 880, 16, 100);
  rect(g, '#b49a6a', x0 + 10, 950, x1 - x0 - 20, 28); rect(g, '#d8ccb0', x0 + 20, 932, 90, 24);
}
// Rouse in the bed, face up, head on the pillow; returns his joints.
function rouseInBed(g, u, arm = null, x = 440) {
  let p = { ...LIE, yaw: 90 };
  if (arm) p = { ...p, armR: arm };
  return fig(g, 0, 0, 380, p, 'rouse', { hipAt: [x, 936], rot: -90 });
}
function scribeAt(g, u, x, writing = 1, look = 'gent3') {   // seated at a little table to the right, facing left, writing
  table(g, x - 170, 925, 200, '#4a2e1c', 165);
  const H = 360, hip = [x, GY - 0.27 * H];
  rect(g, '#efe4c8', x - 250, 915, 110, 10);
  const pen = [x - 215 + 30 * Math.sin(u * 4) * writing, 912 + 3 * Math.sin(u * 13) * writing];
  chair(g, x, GY, -1);
  let p = face({ ...SIT, lean: 16 }, -1);
  p = reach(p, 'R', pen, 0, 0, H, { hipAt: hip });
  const j = fig(g, 0, 0, H, p, look, { hipAt: hip });
  seg(g, '#1a1414', 4, j.handR, [j.handR[0] + 12, j.handR[1] - 26]);
  return j;
}

// ---- The scenes. Each draws a full frame at shot time u (seconds); c holds film cue times relative to the shot.
export const SCENES = {
  // A shop: lamp oil sold by the gallon. The shopkeeper pours, the customer pays and goes.
  shop(g, u) {
    room(g, '#6a4a30', '#3a2818', 0);
    for (let s = 0; s < 3; s++) { rect(g, '#3a2414', 80, 560 + s * 130, 900, 14); for (let i = 0; i < 11; i++) rect(g, ['#8a8a90', '#5a3a2a', '#7a6a4a'][(i + s) % 3], 100 + i * 80, 500 + s * 130, 50, 60); }
    windowAt(g, 120, 160, 260, 280, '#d8e0d0');
    // The shopkeeper behind the counter pours from a measure into the customer's jug.
    const tilt = smooth((u - 0.6) / 0.6) * (1 - smooth((u - 3.0) / 0.5));
    const jug = [575, 900];
    const sk = keyed(u, [[0, { ...STAND, yaw: -90, lean: 6, armR: [30, 8, 60] }], [0.6, { ...STAND, yaw: -90, lean: 14, armR: [80, 8, 20] }], [3.0, { ...STAND, yaw: -90, lean: 14, armR: [80, 8, 20] }], [3.5, { ...STAND, yaw: -90, lean: 6, armR: [30, 8, 60] }]], 0.5);
    const sj = fig(g, 800, GY, 420, u > 5.0 && u < 5.8 ? reach(sk, 'L', [610, 884], 800, GY, 420) : sk, 'shop');
    g.save(); g.translate(sj.handR[0], sj.handR[1]); g.rotate(-1.4 * tilt); rect(g, '#8a8a90', -70, -20, 60, 80); rect(g, '#6a6a70', -14, -10, 14, 40); g.restore();
    const lip = [sj.handR[0] - 70 * Math.cos(1.4 * tilt) - 20 * Math.sin(1.4 * tilt), sj.handR[1] + 70 * Math.sin(1.4 * tilt) - 20 * Math.cos(1.4 * tilt)];
    if (tilt > 0.7) seg(g, '#3a2a12', 7, lip, [jug[0], jug[1] - 70]);
    rect(g, '#5a3a22', 480, 900, 560, 190); rect(g, '#6a4628', 470, 888, 580, 18);   // counter
    // The customer: waits, pays, takes the jug and walks out.
    const turn = smooth((u - 5.9) / 0.4), walkT = Math.max(0, u - 6.2), x = 400 - walkT * 170;
    let c = keyed(u, [[0, STAND], [4.0, STAND], [4.4, { ...STAND, lean: 10 }], [5.2, STAND]]);
    c = turn > 0.5 ? face(walk(walkT * 1.7), -1) : { ...c, yaw: lerp(90, 60, turn * 2) };
    const coin = u > 4.2 && u < 5.6;
    if (u > 4.1 && u < 5.3) c = reach(c, 'L', [600, 880], x, GY, 410);
    const holdJug = u > 5.6;
    if (holdJug && turn <= 0.5) c = reach(c, 'R', [jug[0], jug[1] - 20], x, GY, 410);
    const cj = fig(g, x, GY, 410, c, 'gent2');
    if (coin && u < 5.0) ell(g, '#e8c04a', cj.handL[0], cj.handL[1], 9, 9);
    if (u >= 5.0 && u < 5.4) ell(g, '#e8c04a', 610, 884, 9, 4);
    if (u >= 5.0 && u < 5.8) ell(g, '#e8c04a', sj.handL[0], sj.handL[1], 9, 9);
    const jp = holdJug ? [cj.handR[0], cj.handR[1] + 20] : jug;
    rect(g, '#7a4a26', jp[0] - 34, jp[1] - 70, 68, 70); rect(g, '#5a3418', jp[0] - 14, jp[1] - 86, 28, 18);
  },

  // Drake's well: oil lifted with a kitchen hand pump into a tub.
  pump(g, u) {
    dayBg(g);
    derrick(g, 250, 1060, 700, '#5a4026', 12);
    rect(g, '#5d4329', 0, 1040, 140, 60);
    const a = 0.32 * Math.sin(TAU * 0.75 * u), piv = [600, 900], end = [piv[0] + 240 * Math.cos(a), piv[1] - 240 * Math.sin(a)];
    rect(g, '#33261a', 585, 900, 30, 190);
    rect(g, '#4a3420', 470, 1010, 120, 80); ell(g, '#1a120a', 530, 1012, 56, 10);
    seg(g, '#33261a', 12, [588, 1000], [580, 1000]);
    if (Math.cos(TAU * 0.75 * u) < 0) seg(g, '#1a120a', 8, [584, 1000], [560, 1010]);
    let p = { ...STAND, yaw: -90, lean: 18 - 30 * Math.sin(a) };
    p = reach(p, 'R', end, 900, GY, 420); p = reach(p, 'L', [end[0] - 30, end[1] + 6], 900, GY, 420);
    fig(g, 900, GY, 420, p, 'work1');
    seg(g, '#5a4026', 14, piv, end);
    fig(g, 320, GY, 400, talk(u, 2, STAND, 0.6), 'work2');
  },

  // The writer who checked the arithmetic: works it out, stops, shrugs at the total.
  writer(g, u) {
    room(g, '#4e3e2e', '#2a2018', 0);
    windowAt(g, 640, 300, 240, 300, '#1a2238');
    table(g, 620, 900, 520);
    rect(g, '#efe4c8', 480, 886, 220, 14); rect(g, '#d8cca8', 588, 884, 4, 16);
    oilLamp(g, 820, 900, u);
    const H = 400, hip = [330, GY - 0.27 * H];
    chair(g, 330, GY, 1);
    const writing = u < 3.8 || u > 7.6;
    let p = keyed(u, [[0, { ...SIT, lean: 22 }], [3.8, { ...SIT, lean: 22 }], [4.4, { ...SIT, lean: 4, curl: -6 }], [5.6, { ...SIT, lean: -6, armR: [40, 40, 100], armL: [40, 40, 100] }], [6.8, { ...SIT, lean: -6, armR: [40, 40, 100], armL: [40, 40, 100] }], [7.6, { ...SIT, lean: 22 }]]);
    if (writing) p = reach(p, 'R', [560 + 50 * Math.sin(u * 3), 884 + 3 * Math.sin(u * 17)], 0, 0, H, { hipAt: hip });
    else if (u < 5.2) { const m = stick(null, 0, 0, H, p, '#000', { measure: true, hipAt: hip }); p = reach(p, 'R', [m.head[0] + 22, m.head[1] + 32], 0, 0, H, { hipAt: hip }); }
    const j = fig(g, 0, 0, H, p, 'gent3', { hipAt: hip });
    if (writing) seg(g, '#1a1414', 4, j.handR, [j.handR[0] + 12, j.handR[1] - 26]);
  },

  // The rush: men walk in with tools; one drives a stake.
  rush(g, u) {
    dayBg(g, ['#9ab8d0', '#d8e2e0'], '#6a5a34', 5);
    for (const [x, h] of [[120, 320], [300, 260], [860, 300], [990, 240]]) derrick(g, x, 1000, h, '#5a4430', 6);
    const men = [[380, 0.9, 250, 970, 'work3', 0.3], [-40, 1.05, 330, 1020, 'work4', 0.6], [150, 1.0, 330, 1020, 'gent2', 0.1], [-260, 0.95, 400, GY, 'work2', 0.8]];
    for (const [x0, sp, H, y, who, ph] of men) {
      const x = x0 + u * 120 * sp, j = fig(g, x, y, H, walk(u * 1.5 * sp + ph), who);
      seg(g, '#6a4a2a', H * 0.03, [j.handR[0] - 0.05 * H, j.handR[1] - 0.25 * H], [j.handR[0] + 0.12 * H, j.handR[1] + 0.3 * H]);
      rect(g, '#3a3a40', j.handR[0] + 0.1 * H, j.handR[1] + 0.28 * H, 0.08 * H, 0.06 * H);
    }
    // The man with the maul.
    const cyc = (u % 1.6) / 1.6, up = { ...STAND, lean: -4, armR: [168, 8, 40], armL: [162, 8, 40] }, down = { ...STAND, lean: 34, armR: [70, 8, 0], armL: [64, 8, 0] };
    const p = cyc < 0.55 ? mix(down, up, smooth(cyc / 0.55)) : mix(up, down, smooth((cyc - 0.55) / 0.25));
    const j = fig(g, 700, GY, 420, p, 'work1');
    const t = tool(g, j.elbowR, j.handR, 120, '#6a4a2a', 10);
    rect(g, '#2a2a2e', t.tip[0] - 22, t.tip[1] - 16, 44, 32);
    rect(g, '#8a6a40', 880, 1000, 18, 90);
  },

  // A boiler: the fire under it is kept fed with coal.
  stoker(g, u) {
    room(g, '#3a2c24', '#1e1612', 0);
    rect(g, '#4a4a50', 520, 640, 560, 280); ell(g, '#4a4a50', 520, 780, 70, 140); rect(g, '#2a2a2e', 760, 0, 70, 640);
    const fl = 0.8 + 0.2 * Math.sin(u * 9);
    rect(g, '#2a2a2e', 540, 930, 240, 160); rect(g, `rgb(255,${140 * fl | 0},40)`, 590, 960, 140, 90); glowAt(g, 660, 1000, 360, '255,120,40', 0.35 * fl);
    // The engine's flywheel turning beside it.
    const a = u * 2.2; ell(g, '#2a2a2e', 220, 620, 150, 150); ell(g, '#3a2c24', 220, 620, 124, 124);
    for (let k = 0; k < 6; k++) seg(g, '#2a2a2e', 14, [220, 620], [220 + 130 * Math.cos(a + (k * TAU) / 6), 620 + 130 * Math.sin(a + (k * TAU) / 6)]);
    ell(g, '#141010', 400, 1090, 120, 40);   // the coal heap
    const cyc = (u % 2.4) / 2.4;
    const scoop = { ...STAND, lean: 44, curl: 10, armR: [54, 8, 0], armL: [30, 8, 20] }, lift = { ...STAND, lean: 12, armR: [70, 8, 10], armL: [40, 8, 50] }, toss = { ...STAND, lean: 22, armR: [88, 8, 0], armL: [70, 8, 10] };
    const p = keyed(cyc * 2.4, [[0, lift], [0.4, scoop], [1.0, scoop], [1.5, lift], [1.9, toss], [2.4, lift]], 0.4);
    const j = fig(g, 250, GY, 420, p, 'work4');
    const loaded = cyc * 2.4 > 0.9 && cyc * 2.4 < 1.9;
    const t = shovel(g, j, 90, loaded ? '#141010' : null);
    for (let k = 0; k < 6; k++) { const q = arc(cyc * 2.4, 1.85 + k * 0.02, 0.3, t.tip, [640 + k * 10, 1000], 30); if (q) ell(g, '#141010', q[0], q[1], 9, 7); }
  },

  // 1860: a few small wells flowed on their own. Nobody was worried.
  worried(g, u) {
    dayBg(g, ['#9ab8d0', '#e0e4dc'], '#6a5a34', 9);
    derrick(g, 250, 1060, 560, '#5a4026', 10);
    rect(g, '#2a2a2e', 236, 1000, 28, 60);
    const bub = 10 * Math.sin(u * 6);
    ell(g, '#1a120a', 250, 1000 - bub * 0.3, 24, 12 + bub * 0.4); ell(g, '#1a120a', 330, 1070, 170, 22);
    for (let k = 0; k < 4; k++) { const q = arc((u + k * 0.4) % 1.6, 0, 1.6, [250, 990], [250 + (k - 1.5) * 50, 1060], 40); if (q) ell(g, '#1a120a', q[0], q[1], 6, 6); }
    barrel(g, 860, GY, 50);
    const laugh = u > 2.6 && u < 4.4;
    let a = talk(u, 1, { ...STAND, yaw: -80 }, 0.8);
    if (u < 2.4) a = { ...a, armR: [100, 10, 10] };
    if (laugh) a = { ...a, lean: -12 + 4 * Math.sin(u * 14), armR: [30, 30, 110], armL: [30, 30, 110] };
    fig(g, 560, GY, 410, a, 'work3');
    let b = { ...STAND, yaw: -90, lean: -6, legR: [-10, 6, 4], legL: [14, 6, 4], armR: [20, 20, 110], armL: [20, 20, 110] };
    if (u > 4.6 && u < 5.6) b = { ...b, armR: [40, 40, 120], armL: [40, 40, 120], curl: 10 };
    fig(g, 760, GY, 400, b, 'gent2');
  },

  // After supper in the sitting room of the hotel: the war.
  argument(g, u) {
    room(g, '#7a5a3c', '#3a2618', 0);
    for (let x = 40; x < 1080; x += 70) rect(g, 'rgba(0,0,0,0.07)', x, 0, 24, GY);
    windowAt(g, 760, 300, 220, 300, '#1a1e36');
    rect(g, '#3a2414', 120, 380, 200, 150); rect(g, '#b8a888', 140, 400, 160, 110);   // a picture
    const H = 390;
    // Standing man behind the table, then the table, then the seated men.
    const pound = (t) => Math.exp(-((u - t) ** 2) * 40);
    let s = talk(u, 4, { ...STAND, yaw: 30 }, 1);
    const hit = Math.max(pound(2.0), pound(4.6));
    s = { ...s, lean: s.lean + 14 * hit, armR: [lerp(s.armR[0], 70, hit), 10, lerp(s.armR[2], 10, hit)] };
    fig(g, 560, GY, H, s, 'gent1');
    table(g, 540, 930, 380);
    oilLamp(g, 470, 930, u);
    for (const [x, dir, who, seed, amt] of [[300, 1, 'gent3', 1, 0.9], [790, -1, 'rouse', 2, 0.5]]) {
      chair(g, x, GY, dir);
      const p = talk(u, seed, face({ ...SIT, lean: 6 }, dir), amt);
      fig(g, 0, 0, H, p, who, { hipAt: [x, GY - 0.27 * H] });
    }
  },

  // Rouse as a young schoolteacher, poling a raft of shingles down the river to sell.
  shingles(g, u) {
    vgrad(g, ['#a8c4d8', '#e0e8e4'], 0, 980);
    hills(g, 900, 70, '#5a7a52', 4); pines(g, 50, 880, 980, 70, 150, '#2e4a2a', 6);
    rect(g, '#3a6a8a', 0, 980, 1080, 330);
    for (let i = 0; i < 14; i++) { const y = 1000 + i * 22, x = ((i * 137 + u * 60) % 1300) - 200; rect(g, 'rgba(255,255,255,0.25)', x, y, 120 + (i % 3) * 40, 3); }
    vgrad(g, ['#4a5a30', '#2e3420'], 1310, 1920);
    const rx = 260 + u * 28, ry = 1062 + 3 * Math.sin(u * 2);
    rect(g, '#7a5a34', rx - 40, ry, 520, 28);
    for (let i = 0; i < 4; i++) for (let k = 0; k < 3 - (i % 2); k++) rect(g, ['#b08a5a', '#a07a4a'][(i + k) % 2], rx + 140 + i * 80, ry - 26 - k * 26, 72, 24);
    const cyc = (u % 3) / 3;
    const plant = { ...STAND, lean: 4, armR: [130, 10, 20], armL: [110, 10, 30] }, push = { ...STAND, lean: 28, armR: [20, 10, 10], armL: [10, 10, 20] };
    const p = keyed(cyc * 3, [[0, plant], [0.4, plant], [2.0, push], [2.6, plant], [3, plant]], 1.4);
    const j = fig(g, rx + 60, ry, 400, p, 'rouse');
    const t = tool(g, j.handL, j.handR, 0, '#8a6a40', 8);
    const d = Math.hypot(t.dir[0], t.dir[1]) || 1;
    seg(g, '#8a6a40', 8, [j.handL[0] - (t.dir[0] / d) * 120, j.handL[1] - (t.dir[1] / d) * 120], [j.handR[0] + (t.dir[0] / d) * 360, j.handR[1] + (t.dir[1] / d) * 360]);
  },

  // Everyone runs to see. Everyone but one.
  runout(g, u) {
    room(g, '#7a5a3c', '#3a2618', 0);
    for (let x = 40; x < 1080; x += 70) rect(g, 'rgba(0,0,0,0.07)', x, 0, 24, GY);
    windowAt(g, 600, 300, 220, 300, '#1a1e36');
    table(g, 470, 930, 300);
    oilLamp(g, 420, 930, u);
    const H = 380, seat = GY - 0.27 * H, stand = GY - hipUp(STAND, H);
    const men = [[340, 1, 'gent2', 0.6], [620, -1, 'gent1', 0.9], [700, -1, 'work3', 1.2], [270, 1, 'rouse', 1.5]];
    for (const [x0, dir, who, t0] of men) {
      const k = smooth((u - t0) / 0.35), tr = Math.max(0, u - t0 - 0.3);
      chair(g, x0 - dir * 30 * k, GY, dir);
      const x = x0 + tr * 640;
      if (x > 1200) continue;
      const pose = k < 1 ? mix(face({ ...SIT, lean: 6 }, dir), run(0), k) : run(tr * 2.4);
      fig(g, 0, 0, H, pose, who, { hipAt: [x, lerp(seat, GY - hipUp(pose, H), k)] });
    }
    // Dimick finishes where he is, then gets up and follows.
    const d = smooth((u - 5.4) / 1.0), tw = Math.max(0, u - 6.4);
    chair(g, 180, GY, 1);
    const pose = d < 1 ? mix({ ...SIT, lean: 6, armR: [20, 8, 60] }, STAND, d) : walk(tw * 1.5);
    fig(g, 0, 0, H, pose, 'dimick', { hipAt: [180 + tw * 150, lerp(seat, GY - hipUp(pose, H), d)] });
  },

  // The first great gusher: cheering, a hat in the air, then men running barrels up.
  celebrate(g, u) {
    vgrad(g, ['#2a2440', '#8a4a3a', '#d8864a'], 0, 1040);
    hills(g, 960, 50, '#2a2230', 8); pines(g, 30, 930, 990, 60, 130, '#1e1a24', 9);
    rect(g, '#2e2018', 0, 1040, 1080, 880);
    derrick(g, 250, 1050, 640, '#140c0c', 10);
    rect(g, '#0e0a08', 240, 380, 20, 670);
    for (let k = 0; k < 24; k++) { const q = arc((u + k * 0.13) % 1.4, 0, 1.4, [250, 400], [250 + (k % 2 ? 1 : -1) * (60 + (k * 37) % 180), 1050], 60); if (q) ell(g, '#0e0a08', q[0], q[1], 8, 8); }
    ell(g, '#0e0a08', 260, 1060, 220, 24);
    const cheer = (t, seed) => { const b = Math.abs(Math.sin(t * 5 + seed)); return { ...STAND, yaw: -70, lean: -4, armR: [150 + 20 * b, 14, 20], armL: [140 + 30 * (1 - b), 14, 20], air: 0.04 * b }; };
    fig(g, 560, 1040, 330, cheer(u, 1), 'work3');
    const hatT = u - 1.4;
    const thrower = fig(g, 690, GY, 400, hatT > 0 && hatT < 0.4 ? { ...STAND, yaw: -70, armR: [170, 10, 0], armL: [20, 10, 10] } : cheer(u, 2), 'work1');
    const hq = arc(u, 1.6, 1.6, [thrower.head[0], thrower.head[1] - 40], [760, 1080], 380);
    if (hq) ell(g, '#3a3028', hq[0], hq[1], 26, 12);
    if (u > 3.2) ell(g, '#3a3028', 760, 1080, 26, 10);
    fig(g, 860, 1060, 360, cheer(u, 3), 'gent2');
    // Men are running for barrels.
    for (const [t0, H, who] of [[4.6, 420, 'work2'], [5.6, 400, 'work4']]) {
      const tt = u - t0; if (tt < 0) continue;
      const x = -120 + tt * 260, bx = x + 0.42 * H, r = 0.12 * H;
      rollBarrel(g, bx, GY + 6, r, tt * 260 / r);
      let p = { ...walk(tt * 2.2, 34), armR: [80, 8, 10], armL: [74, 8, 10] };
      p = reach(p, 'R', [bx - r * 0.5, GY - r * 1.7], x, GY, H); p = reach(p, 'L', [bx - r * 0.7, GY - r * 1.4], x, GY, H);
      fig(g, x, GY, H, p, who);
    }
  },

  // The fires close by are put out; the gas creeps along the ground like fog.
  fog(g, u) {
    vgrad(g, ['#1e1e30', '#5a4a5a', '#8a6a60'], 0, 1040);
    hills(g, 960, 40, '#2a2632', 2); pines(g, 30, 930, 990, 60, 120, '#1e1c26', 3);
    rect(g, '#2a2420', 0, 1030, 1080, 890);
    derrick(g, 160, 1010, 420, '#141014', 7); rect(g, '#0e0a08', 154, 600, 12, 410);
    for (let i = 0; i < 5; i++) fig(g, 300 + i * 70, 1010, 240, { ...STAND, yaw: -60 + i * 8, lean: 2 * Math.sin(u + i) }, ['work3', 'gent1', 'work4', 'gent2', 'work2'][i]);
    // A fire stamped out with a bucket of water.
    const out = smooth((u - 1.6) / 0.8);
    if (out < 1) { flame(g, 860, GY, 50 * (1 - out), 110 * (1 - out) * (1 + 0.1 * Math.sin(u * 11)), '#f06a1e'); flame(g, 860, GY, 28 * (1 - out), 60 * (1 - out), '#ffd86a'); }
    for (let k = 0; k < 5; k++) { const a = clamp01((u - 2.0 - k * 0.3) / 3); if (a > 0 && a < 1) ell(g, `rgba(120,120,130,${0.4 * (1 - a)})`, 860 + 20 * Math.sin(k + u), GY - 40 - a * 300, 30 + a * 40, 20 + a * 30); }
    let b = keyed(u, [[0, { ...STAND, yaw: 90, lean: 10, armR: [40, 8, 30], armL: [30, 8, 40] }], [0.8, { ...STAND, yaw: 90, lean: 10, armR: [40, 8, 30], armL: [30, 8, 40] }], [1.4, { ...STAND, yaw: 90, lean: 30, armR: [100, 8, 0], armL: [80, 8, 20] }], [2.6, { ...STAND, yaw: 90, lean: 0 }]]);
    const bj = fig(g, 740, GY, 400, b, 'work1');
    const tilt = smooth((u - 0.8) / 0.6) * (1 - smooth((u - 2.4) / 0.3));
    g.save(); g.translate(bj.handR[0], bj.handR[1]); g.rotate(tilt * 1.6); rect(g, '#6a6a72', -26, 0, 52, 56); g.restore();
    for (let k = 0; k < 10; k++) { const q = arc(u, 1.3 + k * 0.03, 0.4, [bj.handR[0] + 30, bj.handR[1] + 20], [850 + k * 6, GY], 20); if (q) ell(g, '#b8d8f0', q[0], q[1], 6, 6); }
    // Dimick, near, watching the ground.
    fig(g, 520, GY, 420, { ...STAND, yaw: -40, lean: 8, curl: 14, armR: [10, 10, 20], armL: [-6, 10, 20] }, 'dimick');
    // The gas, seen as Dimick describes it: a low fog moving in along the ground.
    const front = -200 + u * 150;
    for (let i = 0; i < 8; i++) { const x = front - i * 140, y = 1030 + 30 * Math.sin(i * 1.7 + u * 0.6); ell(g, 'rgba(200,205,210,0.22)', x, y, 260, 60); ell(g, 'rgba(200,205,210,0.18)', x + 60, y + 50, 300, 50); }
  },

  // Rouse runs for the ravine and throws his papers and wallet clear. c.run: when he starts to run.
  rouserun(g, u, c) {
    const r0 = c.run, tr = Math.max(0, u - r0), speed = (t) => 520 * smooth(t / 0.5);
    const scroll = tr > 0 ? 520 * Math.max(0, tr - 0.25) : 0;
    nightFireBg(g, u, scroll);
    const H = 420, x = 560;
    let p;
    if (u < r0) p = { ...STAND, yaw: -50, lean: -4, curl: -4, armR: [10, 12, 10], armL: [-6, 12, 10] };
    else if (u < r0 + 0.35) p = mix({ ...STAND, yaw: -50 }, run(0), smooth((u - r0) / 0.35));
    else p = run(tr * 2.6);
    const pull = c.throw - 1.2, thr = c.throw;
    if (u > pull && u < thr) { const m = stick(null, x, GY, H, p, '#000', { measure: true }); p = reach(p, 'R', [m.neck[0] + 10, m.neck[1] + 70], x, GY, H); }
    else if (u >= thr && u < thr + 0.35) p = { ...p, armR: [160 - 120 * smooth((u - thr) / 0.35), 14, 10] };
    const j = fig(g, x, GY, H, p, 'rouse');
    if (u > pull + 0.4 && u < thr + 0.12) { rect(g, '#d8ccb0', j.handR[0] - 14, j.handR[1] - 10, 30, 22); rect(g, '#3a2414', j.handR[0] - 6, j.handR[1] + 6, 24, 14); }
    for (const [dx, col, w, h] of [[300, '#d8ccb0', 34, 24], [380, '#3a2414', 26, 16]]) {
      const land = thr + 1.1, worldX = x + dx + scroll + (u > land ? 0 : 0);
      const q = arc(u, thr + 0.1, 1.0, [x + 30, j.handR[1]], [x + dx, GY + 8], 220);
      if (q) rect(g, col, q[0] - w / 2, q[1] - h / 2, w, h);
      else if (u > thr + 1.1) { const sx = x + dx - (scroll - (520 * Math.max(0, thr + 1.1 - r0 - 0.25))); rect(g, col, sx - w / 2, GY + 8 - h / 2, w, h); }
    }
  },

  // He falls, pushes his face into the mud, gets up, runs, falls again.
  falls(g, u, c) {
    const H = 420, x0 = 560, g1 = 0.35, up = c.gets, again = c.again;
    // Distance run: runs until he falls, again between getting up and falling again.
    const runFor = (a, b) => Math.max(0, Math.min(u, b) - a);
    const scroll = 520 * (runFor(0, g1) + runFor(up + 0.5, again + 0.15)) + 9000;
    nightFireBg(g, u, scroll, 40);
    const ground = GY + 4, lie = { ...LIE, yaw: 90, armR: [160, 10, 30], armL: [150, 10, 40], legR: [4, 6, 10], legL: [-6, 6, 20] };
    const hipStand = GY - hipUp(run(0), H), hipLie = ground - 0.07 * H;
    let pose, hip, rot;
    const fallAt = (t0) => { const k = smooth((u - t0) / 0.45); pose = mix(run(t0 * 2.6), lie, k); hip = [x0 + 60 * k, lerp(hipStand, hipLie, k)]; rot = 86 * k; };
    if (u < g1) { pose = run(u * 2.6); hip = [x0, hipStand]; rot = 0; }
    else if (u < up) { fallAt(g1); if (u > g1 + 1.0 && u < up - 0.4) pose = { ...pose, curl: 10 + 6 * Math.sin(u * 5), armR: [120, 30, 80], armL: [120, 30, 80] }; }
    else if (u < up + 0.5) {
      const k = smooth((u - up) / 0.5), kneel = { ...STAND, lean: 30, legR: [70, 6, 120], legL: [10, 6, 80], armR: [60, 10, 20], armL: [40, 10, 30] };
      pose = k < 0.5 ? mix(lie, kneel, k * 2) : mix(kneel, run(0), k * 2 - 1);
      hip = [x0 + 60 * (1 - k), lerp(hipLie, hipStand, k)]; rot = 86 * (1 - k);
    } else if (u < again) { pose = run((u - up) * 2.6); hip = [x0, hipStand]; rot = 0; }
    else fallAt(again);
    if (u > g1 + 0.35 && u < up + 0.2) ell(g, '#0c0605', x0 + 220, GY + 6, 120, 12);
    fig(g, 0, 0, H, pose, 'rouse', { hipAt: hip, rot });
  },

  // Two men go in after him and drag him out by the arms.
  drag(g, u) {
    nightFireBg(g, u, 9600 + 90 * Math.max(0, u - 1.6), 0);
    const H = 420, pull = Math.max(0, u - 1.6) * 90;
    const rp = { ...LIE, yaw: 90, armR: [172, 8, 0], armL: [168, 8, 0], legR: [2, 6, 8], legL: [-4, 6, 16] };
    const rot = 86 - 14 * smooth((u - 1.6) / 0.6);
    const R = fig(g, 0, 0, H, rp, 'rouse', { hipAt: [190 + pull, GY - 0.07 * H - 30 * smooth((u - 1.6) / 0.6)], rot, measure: true });
    for (const [k, who, H2, dx, ph] of [[1, 'work2', 400, 70, 0.3], [0, 'work1', 420, 20, 0]]) {
      const arrive = smooth(u / 1.3), x = lerp(1200, R.handR[0] + 100 + dx, arrive);
      let p = arrive < 1 ? face(run(u * 2.4 + ph), -1) : face({ ...walk(-(u - 1.6) * 1.1 + ph, -16) }, -1);
      if (u > 1.2) { p = reach(p, 'R', R.handR, x, GY, H2); p = reach(p, 'L', R.handL, x, GY, H2); }
      if (k === 1) fig(g, x, GY, H2, p, who);
      else { fig(g, 0, 0, H, rp, 'rouse', { hipAt: [190 + pull, GY - 0.07 * H - 30 * smooth((u - 1.6) / 0.6)], rot }); fig(g, x, GY, H2, p, who); }
    }
  },

  // In the end they put it out by burying it, under earth and manure.
  bury(g, u) {
    vgrad(g, ['#6a6a70', '#a8a098'], 0, 1040);
    hills(g, 960, 40, '#5a5a52', 5); pines(g, 30, 930, 990, 60, 130, '#3a3a34', 4);
    rect(g, '#4a3a28', 0, 1040, 1080, 880);
    const m = 0.75 + 0.25 * clamp01(u / 4.5);
    ell(g, '#3a2c1e', 420, 1060, 260 * m, 160 * m); rect(g, '#4a3a28', 0, 1060, 1080, 40);
    derrick(g, 420, 1060 - 140 * m, 260, '#1e1612', 7);
    for (let k = 0; k < 6; k++) { const a = ((u * 0.4 + k / 6) % 1); ell(g, `rgba(80,80,84,${0.5 * (1 - a)})`, 420 + 40 * Math.sin(k * 2 + u), 900 - a * 600, 40 + a * 70, 30 + a * 50); }
    const cycle = (t) => { const c = (t % 2.2); const dig = { ...STAND, lean: 46, curl: 10, armR: [50, 8, 0], armL: [26, 8, 30] }, lift = { ...STAND, lean: 14, armR: [70, 8, 10], armL: [44, 8, 50] }, toss = { ...STAND, lean: 18, armR: [96, 8, 0], armL: [70, 8, 10] }; return keyed(c, [[0, lift], [0.4, dig], [0.9, dig], [1.4, lift], [1.75, toss], [2.2, lift]], 0.4); };
    for (const [x, y, H, dir, who, ph] of [[640, 1050, 300, -1, 'work4', 0.7], [150, GY, 400, 1, 'work2', 1.3], [800, GY, 420, -1, 'work1', 0]]) {
      const t = u + ph, p = face(cycle(t), dir), j = fig(g, x, y, H, p, who);
      const c = t % 2.2;
      const tt = shovel(g, j, 0.22 * H, c > 0.9 && c < 1.75 ? '#3a2c1e' : null, 0.022 * H);
      for (let k = 0; k < 5; k++) { const q = arc(c, 1.7 + k * 0.02, 0.5, tt.tip, [420 + (k - 2) * 30 + dir * 40, 940], 60); if (q) ell(g, '#3a2c1e', q[0], q[1], 10, 8); }
    }
  },

  // Rouse is carried in to the shanty and laid on a workman's bed. Also used, at night outside, for the last line.
  carried(g, u) {
    shanty(g, u);
    bed(g, 360, 880);
    rect(g, '#120c0a', 0, 560, 150, 530);   // the open door
    carry(g, u, 0, 620, 4.0);
  },
  // The two men who carried him out from the fire.
  gentlemen(g, u) {
    nightFireBg(g, u, 0);
    carry(g, u, 20, 1400, 99, 0.7);
  },

  // Water from a spoon; a man writing down the will.
  spoon(g, u, c, zoom = c.zoom || 1) {
    g.save(); g.translate(540, 900); g.scale(zoom, zoom); g.translate(-540, -900);
    shanty(g, u);
    bed(g, 230, 690);
    const R = rouseInBed(g, u, [8 + 6 * Math.sin(u * 0.9), 6, 10]);
    scribeAt(g, u, 930, 1);
    // The attendant on a stool: dips the spoon in the cup, takes it to his mouth.
    const H = 380, hip = [130, GY - 0.32 * H];
    rect(g, '#4a3220', 90, GY - 0.32 * H + 10, 90, 16); rect(g, '#4a3220', 100, GY - 0.32 * H + 20, 12, 0.32 * H); rect(g, '#4a3220', 160, GY - 0.32 * H + 20, 12, 0.32 * H);
    const cyc = (u % 3.6), cup = [205, 930], mouth = [R.head[0] + 10, R.head[1] - 20];
    const k = cyc < 0.8 ? 0 : cyc < 1.6 ? smooth((cyc - 0.8) / 0.8) : cyc < 2.6 ? 1 : 1 - smooth((cyc - 2.6) / 0.8);
    const spoonAt = [lerp(cup[0] + 6, mouth[0], k), lerp(cup[1] - 14, mouth[1], k) - 40 * Math.sin(Math.PI * k)];
    let p = { ...SIT, lean: 14, legR: [70, 6, 80], legL: [66, 6, 76] };
    p = reach(p, 'L', [cup[0] - 16, cup[1] + 8], 0, 0, H, { hipAt: hip });
    p = reach(p, 'R', [spoonAt[0] - 20, spoonAt[1] + 6], 0, 0, H, { hipAt: hip });
    const j = fig(g, 0, 0, H, p, 'work2', { hipAt: hip });
    rect(g, '#8a8a90', j.handL[0] - 2, j.handL[1] - 36, 34, 40);
    seg(g, '#c8c8d0', 5, j.handR, spoonAt); ell(g, '#c8c8d0', spoonAt[0], spoonAt[1], 9, 5);
    g.restore();
  },

  // He dictates; the man at the table writes, looks up, writes again.
  dictate(g, u) {
    g.save(); g.translate(560, 950); g.scale(1.15, 1.15); g.translate(-560, -950);
    shanty(g, u);
    bed(g, 230, 690);
    const lift = 0.5 + 0.5 * Math.sin(u * 1.3);
    rouseInBed(g, u, [lerp(10, 70, lift), 10, lerp(10, 60, lift)]);
    scribeAt(g, u, 930, u % 3 < 2.2 ? 1 : 0);
    g.restore();
  },

  // The doctor: "Henry, you will have to die, and that very soon."
  doctor(g, u) {
    shanty(g, u);
    bed(g, 220, 760);
    const R = rouseInBed(g, u);
    rect(g, '#3a2c20', 800, 1040, 90, 50);   // his bag
    let p = talk(u, 3, { ...STAND, yaw: 90, lean: 10, curl: 6 }, 0.35);
    if (u > 2.4) p = reach(p, 'R', [R.neck[0] + 30, R.neck[1] - 4], 150, GY, 420);
    const j = fig(g, 150, GY, 420, p, 'doctor');
    ell(g, '#16161c', j.handL[0], j.handL[1] + 10, 34, 14); rect(g, '#16161c', j.handL[0] - 22, j.handL[1] - 50, 44, 60);   // top hat in hand
  },

  // The clergyman offers to pray; Rouse lifts a hand: no.
  clergy(g, u) {
    shanty(g, u);
    bed(g, 220, 760);
    const no = smooth((u - 1.2) / 0.4) * (1 - smooth((u - 3.6) / 0.5));
    const R = rouseInBed(g, u, [lerp(8, 100, no), 10, lerp(6, 30, no) + 10 * Math.sin(u * 6) * no]);
    const offer = smooth(u / 0.6) * (1 - smooth((u - 2.4) / 0.6));
    let p = { ...STAND, yaw: -90, lean: 8 + 6 * offer, curl: 18 * smooth((u - 3.0) / 0.6) };
    const book = [lerp(800, 700, offer), lerp(860, 800, offer)];
    p = reach(p, 'R', book, 840, GY, 420); p = reach(p, 'L', [book[0] + 26, book[1] + 6], 840, GY, 420);
    fig(g, 840, GY, 420, p, 'clergy');
    rect(g, '#2a1414', book[0] - 30, book[1] - 22, 56, 40); rect(g, '#d8c070', book[0] - 30, book[1] - 4, 56, 3);
  },

  // More oil than anyone can hold.
  overflow(g, u) {
    dayBg(g, ['#a8bcc8', '#e0e0d8'], '#5a4a30', 11);
    for (let row = 0; row < 2; row++) for (let i = 0; i < 12; i++) barrel(g, 40 + i * 90 + row * 45, 1010 + row * 20, 34, row ? '#7a4e26' : '#6a4422');
    rect(g, '#2a2a2e', 0, 830, 560, 24); rect(g, '#2a2a2e', 540, 830, 24, 70);
    seg(g, '#1a120a', 14, [552, 900], [552, 980]);
    barrel(g, 552, GY, 54);
    ell(g, '#1a120a', 552, 970, 46, 10);
    for (const s of [-1, 1]) seg(g, '#1a120a', 8, [552 + s * 50, 975], [552 + s * 58, 1060]);
    ell(g, '#1a120a', 552, GY + 6, 120 + 40 * clamp01(u / 3), 14);
    const up = smooth((u - 0.5) / 0.4);
    const p = mix({ ...STAND, yaw: -90 }, { ...STAND, yaw: -60, lean: -8, armR: [165, 20, 20], armL: [160, 20, 20] }, up);
    fig(g, 780, GY, 420, u > 1.8 ? { ...p, armR: [150, 30, 150], armL: [150, 30, 150] } : p, 'work3');
  },

  // Wells went on catching fire: a bucket line, too small for it.
  buckets(g, u) {
    vgrad(g, ['#140e1a', '#3a1a16', '#6a2a14'], 0, 1060);
    hills(g, 960, 40, '#1e1418', 6);
    rect(g, '#22160e', 0, 1050, 1080, 870);
    fire(g, 240, 1060, 0.9, u); derrick(g, 240, 1050, 380, '#120a0a', 8);
    for (const [x, H, who, ph] of [[620, 380, 'work4', 0.6], [770, 390, 'work2', 0.3], [920, 400, 'work1', 0]]) {
      const c = ((u + ph) % 1.8) / 1.8;
      const back = { ...STAND, yaw: -90, lean: 6, armR: [-20, 10, 30], armL: [-10, 10, 40] }, fling = { ...STAND, yaw: -90, lean: 24, armR: [110, 10, 0], armL: [100, 10, 10] };
      const p = c < 0.6 ? mix(fling, back, smooth(c / 0.6)) : mix(back, fling, smooth((c - 0.6) / 0.25));
      const j = fig(g, x, GY, H, p, who);
      rect(g, '#6a6a72', j.handR[0] - 22, j.handR[1] - 6, 44, 46);
      if (x === 620) for (let k = 0; k < 10; k++) { const q = arc(c, 0.84 + k * 0.01, 0.16, [j.handR[0] - 20, j.handR[1]], [440 + k * 8, GY], 70); if (q) ell(g, '#b8d8f0', q[0], q[1], 7, 7); }
    }
  },

  // His father signs his claim away.
  father(g, u) {
    room(g, '#8a7a62', '#4a3a28', 0);
    windowAt(g, 650, 260, 260, 320, '#d8e4ec');
    table(g, 520, 920, 480);
    const H = 390, hip = [250, GY - 0.27 * H];
    chair(g, 250, GY, 1);
    const slide = smooth((u - 2.6) / 0.8), take = smooth((u - 3.8) / 0.6);
    const paper = [lerp(430, 640, slide), lerp(906, 820, take)];
    let p = { ...SIT, lean: 20 };
    if (u < 2.4) p = reach(p, 'R', [paper[0] + 40 * Math.sin(u * 3), 900], 0, 0, H, { hipAt: hip });
    else if (u < 3.6) p = reach(p, 'R', [paper[0] - 30, paper[1] - 4], 0, 0, H, { hipAt: hip });
    const j = fig(g, 0, 0, H, p, 'father', { hipAt: hip });
    if (u < 2.4) seg(g, '#1a1414', 4, j.handR, [j.handR[0] + 12, j.handR[1] - 26]);
    let q = { ...STAND, yaw: -90, lean: 6 };
    if (u > 3.4) q = reach(q, 'R', [paper[0] + 50, paper[1] + 2], 860, GY, 420);
    fig(g, 860, GY, 420, q, 'gent1');
    rect(g, '#f0e8d4', paper[0] - 60, paper[1] - 6, 120, 10);
  },

  // Today, on the same land: a nursing home, home care, a children's centre.
  today(g, u) {
    vgrad(g, ['#7fb0e0', '#d8e8f0'], 0, 960);
    rect(g, '#d8d4cc', 60, 560, 960, 420); rect(g, '#5a6470', 40, 540, 1000, 30);
    for (let i = 0; i < 7; i++) rect(g, '#7aa8c8', 110 + i * 130, 640, 80, 110);
    rect(g, '#5a6470', 470, 820, 140, 160);
    rect(g, '#6a9a48', 0, 980, 1080, 940); rect(g, '#c8bca0', 0, 1060, 1080, 60);
    pines(g, 6, 980, 990, 120, 180, '#3a6a34', 12);
    const x = 140 + u * 70, ph = u * 1.0;
    // Wheelchair and the person in it, pushed by a carer.
    const wx = x + 230;
    ell(g, '#2a2a2e', wx, GY - 50, 50, 50); ell(g, '#d8d4cc', wx, GY - 50, 38, 38); ell(g, '#2a2a2e', wx + 90, GY - 18, 18, 18);
    rect(g, '#3a3a40', wx - 20, GY - 120, 120, 12); rect(g, '#3a3a40', wx - 26, GY - 250, 12, 140);
    fig(g, 0, 0, 330, { ...SIT, lean: -4, armR: [40, 8, 50], armL: [36, 8, 50] }, 'elder', { hipAt: [wx + 20, GY - 130] });
    let p = walk(ph, 12);
    p = reach(p, 'R', [wx - 22, GY - 240], x, GY, 410); p = reach(p, 'L', [wx - 18, GY - 236], x, GY, 410);
    fig(g, x, GY, 410, p, 'carer');
    // A child kicks a ball and runs after it.
    const kick = (t) => Math.exp(-(((t % 2.6) - 0.3) ** 2) * 60);
    const cx = 760 + 40 * Math.sin(u * 0.5), k = kick(u);
    fig(g, cx, GY, 240, { ...run(u * 2.2), legR: [lerp(run(u * 2.2).legR[0], 70, k), 6, 0], air: 0 }, 'child');
    const bt = (u % 2.6), bx = cx + 60 + bt * 70, by = GY - 18 - Math.abs(Math.sin(bt * 3)) * 80 * Math.exp(-bt);
    ell(g, '#f0f0f0', bx, by, 18, 18); ell(g, '#d04030', bx - 5, by - 4, 6, 6);
  },
};

// Draw scene `name` at shot time u into a W x H frame: scaled up 1.2x about the middle, ground line at y 1200.
export function draw2d(g, name, u, c, W, H) {
  g.save(); g.scale(W / 1080, H / 1920); g.translate(540, 1200); g.scale(1.2, 1.2); g.translate(-540, -GY);
  SCENES[name](g, u, c || {});
  g.restore();
}

// Two men carry Rouse, lying face up between them, along the floor from x0 to x1, then lay him down by tEnd.
function carry(g, u, x0, x1, tEnd, speed = 1) {
  const H = 400, dur = Math.min(tEnd - 0.8, (x1 - x0) / (170 * speed));
  const k = clamp01(u / dur), mid = lerp(x0, x1, k), lower = smooth((u - dur) / 0.8);
  const walking = k < 1;
  const rh = [mid, lerp(890, 935, lower)];
  const R = fig(g, 0, 0, 380, { ...LIE, yaw: -90, legR: [6, 6, 14], legL: [10, 6, 20], armR: [24, 8, 10], armL: [30, 8, 10] }, 'rouse', { hipAt: rh, rot: 90, measure: true });
  const knees = [lerp(R.hip[0], (R.footR[0] + R.footL[0]) / 2, 0.55), lerp(R.hip[1], (R.footR[1] + R.footL[1]) / 2, 0.55) + 10];
  const shoulders = [R.neck[0] - 20, R.neck[1] + 14];
  const men = [[shoulders[0] + 110, 'work1', 0, shoulders], [knees[0] - 120, 'work2', 0.5, knees]];
  for (const [x, who, ph, grip] of men.slice(1)) drawCarrier(x, who, ph, grip);
  fig(g, 0, 0, 380, { ...LIE, yaw: -90, legR: [6, 6, 14], legL: [10, 6, 20], armR: [24, 8, 10], armL: [30, 8, 10] }, 'rouse', { hipAt: rh, rot: 90 });
  for (const [x, who, ph, grip] of men.slice(0, 1)) drawCarrier(x, who, ph, grip);
  function drawCarrier(x, who, ph, grip) {
    let p = walking ? walk(u * 1.4 * speed + ph, 8) : { ...STAND, lean: lerp(8, 30, lower) };
    p = reach(p, 'R', grip, x, GY, H); p = reach(p, 'L', [grip[0] - 10, grip[1] + 4], x, GY, H);
    fig(g, x, GY, H, p, who);
  }
}
