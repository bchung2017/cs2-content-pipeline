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
// ---- Gaits. The feet are placed first and the legs solved to reach them, so a planted foot stays where it is on the
// ground while the body passes over it: no sliding. A gait covers `stride` body heights per cycle, so whoever moves a
// figure takes its phase from the distance covered: phase = steps(distance, H, stride).
const WALK = 0.62, RUN = 1.45;
const steps = (dist, H, stride = WALK) => dist / (stride * H);
const frac = (x) => x - Math.floor(x);
const RUN_V = 880;                                           // px/s for a 420 px runner: three footfalls a second
const ramp = (t, a = 0.5) => t <= 0 ? 0 : t < a ? t * t / (2 * a) : t - a / 2;   // time spent at full speed, easing in over a
const coast = (t, a = 0.16) => t <= 0 ? 0 : a * (1 - Math.exp(-t / a));         // the same for something stopping
const hermite = (k, p0, p1, m0, m1) => (2 * k ** 3 - 3 * k * k + 1) * p0 + (k ** 3 - 2 * k * k + k) * m0 + (-2 * k ** 3 + 3 * k * k) * p1 + (k ** 3 - k * k) * m1;
// A leg whose foot is fx ahead of the hip and fy below it (body heights): [flex, out, bend].
function legTo(fx, fy) {
  const l = 0.24, d = Math.min(2 * l - 0.001, Math.max(0.05, Math.hypot(fx, fy)));
  const bend = 180 - Math.acos(1 - (d * d) / (2 * l * l)) * 180 / Math.PI;
  return [Math.atan2(fx, fy) * 180 / Math.PI + bend / 2, 6, bend];
}
// One foot through a cycle: on the ground for the first `stance` of it, moving back under the hip from `ahead` to
// `behind` at the body's own speed, then lifted and swung forward so that it lands already moving with the ground.
function footAt(ph, stride, stance, ahead, behind, lift, skew = 1) {
  if (ph < stance) return [lerp(ahead, behind, ph / stance), 0];
  const k = (ph - stance) / (1 - stance), m = -stride * (1 - stance);
  return [hermite(k, behind, ahead, m, m), lift * Math.sin(Math.PI * k ** skew) ** 2];
}
function walk(ph, lean = 4, stride = WALK) {
  const reachX = 0.3 * stride, hip = Math.min(0.455, Math.sqrt(0.476 ** 2 - reachX ** 2)) - 0.006 * (1 - Math.cos(4 * Math.PI * ph));
  const R = footAt(frac(ph), stride, 0.6, reachX, -reachX, 0.05), L = footAt(frac(ph + 0.5), stride, 0.6, reachX, -reachX, 0.05);
  const sw = 22 * Math.cos(TAU * (ph + 0.08));
  return { yaw: 90, lean, legR: legTo(R[0], hip - R[1]), legL: legTo(L[0], hip - L[1]), armR: [-sw, 8, 18], armL: [sw, 8, 18] };
}
function run(ph, stride = RUN) {
  const st = 0.27, q = frac(2 * ph), ahead = 0.4 * st * stride, behind = -0.6 * st * stride;
  const hip = q < 2 * st ? 0.415 - 0.012 * Math.sin(Math.PI * q / (2 * st)) : 0.415 + 0.03 * Math.sin(Math.PI * (q - 2 * st) / (1 - 2 * st));
  const R = footAt(frac(ph), stride, st, ahead, behind, 0.2, 0.85), L = footAt(frac(ph + 0.5), stride, st, ahead, behind, 0.2, 0.85);
  const sw = 44 * Math.cos(TAU * (ph + 0.06));
  return { yaw: 84, lean: 16, legR: legTo(R[0], hip - R[1]), legL: legTo(L[0], hip - L[1]), armR: [6 - sw, 12, 92 - 0.2 * sw], armL: [6 + sw, 10, 92 + 0.2 * sw], air: Math.min(R[1], L[1]) };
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
  boy: { skin: '#e8b890', hair: '#8a5a2a', hat: 'cap', hatColor: '#5a4a3a', coat: '#6a7a5a', trousers: '#4a4030', shoes: '#1a1210' },
  woman: { skin: '#ecc4a0', hair: '#4a2a18', coat: '#7a3a4a', trousers: '#7a3a4a', shoes: '#1a1210' },
  burnt: { skin: '#8a5a44', hair: '#1a1210', coat: '#241812', trousers: '#241812', shoes: '#120c0a' },
  shade: { skin: '#4a4650', hair: '#4a4650', coat: '#4a4650', trousers: '#4a4650', shoes: '#4a4650' },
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
function barrel(g, x, y, r = 46, col = '#8a5a2c', tilt = 0) {   // standing, bottom centre at (x, y)
  g.save(); g.translate(x, y); g.rotate(tilt);
  g.fillStyle = col; g.beginPath(); g.moveTo(-r * 0.86, 0); g.quadraticCurveTo(-r * 1.08, -r * 1.1, -r * 0.86, -r * 2.2); g.lineTo(r * 0.86, -r * 2.2); g.quadraticCurveTo(r * 1.08, -r * 1.1, r * 0.86, 0); g.fill();
  for (const k of [0.25, 0.7, 1.5, 1.95]) rect(g, '#2a2420', -r * (k === 0.7 || k === 1.5 ? 1.02 : 0.92), -r * k - 4, r * (k === 0.7 || k === 1.5 ? 2.04 : 1.84), 8);
  g.restore();
}
function barrelHead(g, x, y, r, col = '#8a5a2c') {   // lying on its side, seen end-on and still: the head, its boards and the hoop round it
  ell(g, '#2a2420', x, y - r, r, r); ell(g, col, x, y - r, r * 0.86, r * 0.86);
  for (const k of [-0.45, 0, 0.45]) { const w = Math.sqrt(1 - k * k) * r * 0.84; rect(g, 'rgba(40,24,12,0.45)', x - w, y - r + k * r - 2, 2 * w, 4); }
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
// A long tool is moved as a thing in the world (where its working end is and which way it points) and the hands are
// then put on it, so it does what it is for: a shovel goes into the pile blade first. Feet at (x, y), figure H tall
// facing dir; tip = [forward, up] from the feet in body heights; ang = degrees the tool points below the horizontal.
// Returns the pose with both hands on the handle, and the tool's ends on screen.
function wield(body, x, y, H, dir, tip, ang, len, grips = [0.06, 0.5]) {
  const a = ang * Math.PI / 180, d = [dir * Math.cos(a), Math.sin(a)], end = [x + dir * tip[0] * H, y - tip[1] * H];
  const at = (k) => [end[0] - d[0] * len * H * (1 - k), end[1] - d[1] * len * H * (1 - k)];
  let p = face(body, dir);
  p = reach(p, 'R', at(grips[0]), x, y, H); p = reach(p, 'L', at(grips[1]), x, y, H);
  return { pose: p, butt: at(0), tip: end, d, grips: [at(grips[0]), at(grips[1])] };
}
// A body crouched over its work: hip `hip` body heights off the ground, feet apart.
const crouch = (lean, hip, curl = 0) => ({ ...STAND, lean, curl, legR: legTo(0.13, hip), legL: legTo(-0.15, hip) });
// The shovel itself, seen from the side: the blade a thin scoop past the end of the handle, with or without a load.
function drawShovel(g, w, H, load = null) {
  const up = [w.d[1] * Math.sign(w.d[0] || 1), -w.d[0] * Math.sign(w.d[0] || 1)], L = 0.13 * H, t = 0.02 * H;
  const P = (along, off) => [w.tip[0] + w.d[0] * along + up[0] * off, w.tip[1] + w.d[1] * along + up[1] * off];
  seg(g, '#6a4a2a', 0.022 * H, w.butt, w.tip);
  if (load) { g.fillStyle = load; g.beginPath(); const c = P(L * 0.5, t); g.ellipse(c[0], c[1], L * 0.5, L * 0.3, Math.atan2(w.d[1], w.d[0]), 0, TAU); g.fill(); }
  poly(g, '#3a3a40', [P(-0.01 * H, t), P(L, t * 0.4), P(L, -t), P(-0.01 * H, -t)]);
  return P(L * 0.5, t);
}
// One shovelful, t seconds into a 2.4 s cycle: ready, push the blade forward into the pile, lever it up loaded, lift,
// throw. `toss` is where the throw ends, [forward, up, angle].
const DIG = 2.4;
function digAt(t, toss = [0.6, 0.42, -8, 42, 20]) {
  const c = ((t % DIG) + DIG) % DIG;
  const K = (tip, ang, lean, hip, curl) => ({ tip, ang, lean, hip, curl });
  const ready = K([0.24, 0.3], 36, 26, 0.46, 0);
  const s = keyed(c, [[0, ready], [0.5, K([0.44, 0.13], 24, 46, 0.36, 20)], [1.0, K([0.44, 0.24], 12, 30, 0.36, 20)], [1.45, K([0.36, 0.5], 0, 18, 0.46, 0)],
    [1.75, K([toss[0], toss[1]], toss[2], toss[3], 0.46, toss[4])], [DIG, ready]], 0.3);
  return { ...s, c, loaded: c > 0.8 && c < 1.7, thrown: c - 1.68 };
}
// A man shovelling: digs at his feet in front of him and throws to `to` (screen point). Returns the blade position.
function digger(g, x, y, H, dir, who, t, load, to, toss) {
  const s = digAt(t, toss), w = wield(crouch(s.lean, s.hip, s.curl), x, y, H, dir, s.tip, s.ang, 0.55, [0.1, 0.6]);
  fig(g, x, y, H, w.pose, who);
  const blade = drawShovel(g, w, H, s.loaded ? load : null);
  for (let k = 0; k < 6; k++) { const q = arc(s.thrown, k * 0.02, 0.4, blade, [to[0] + (k - 2.5) * 0.03 * H, to[1]], 0.1 * H); if (q) ell(g, load, q[0], q[1], 0.022 * H, 0.018 * H); }
  return blade;
}
// Something thrown: a parabola from a to b over [t0, t0 + d], in screen space; returns null before and after.
function arc(u, t0, d, a, b, h) {
  const k = (u - t0) / d;
  if (k < 0 || k > 1) return null;
  return [lerp(a[0], b[0], k), lerp(a[1], b[1], k) - h * 4 * k * (1 - k)];
}

// ---- Settings shared by several scenes.

// The well being buried: a mound over it, the flame as high as `level` lets it be, smoke; out: 0..1, steam at the end.
function burial(g, u, level, out = 0) {
  vgrad(g, ['#6a6a70', '#a8a098'], 0, 1040);
  hills(g, 960, 40, '#5a5a52', 5); pines(g, 30, 930, 990, 60, 130, '#3a3a34', 4);
  rect(g, '#4a3a28', 0, 1040, 1080, 880);
  for (let k = 0; k < 8; k++) { const a = ((u * 0.4 + k / 8) % 1); ell(g, `rgba(${out > 0 ? '190,190,190' : '50,46,50'},${0.55 * (1 - a) * (0.3 + level + out * 0.5)})`, 420 + 60 * Math.sin(k * 2 + u) + a * 120, 880 - a * 700, 60 + a * 110, 44 + a * 80); }
  if (level > 0.02) { fire(g, 420, 1000, 0.62 * level, u); g.globalCompositeOperation = 'lighter'; glowAt(g, 420, 900, 500 * level + 100, '255,120,40', 0.3 * level); g.globalCompositeOperation = 'source-over'; }
  for (const [x, h, lean] of [[390, 250, 0.1], [455, 190, -0.16]]) { g.save(); g.translate(x, 1040); g.rotate(lean); rect(g, '#16100e', -8, -h, 16, h); g.restore(); }   // what is left of the derrick
  const m = 1.25 - 0.5 * level;
  ell(g, '#3a2c1e', 420, 1066, 250 * m, 130 * m); rect(g, '#4a3a28', 0, 1066, 1080, 60);
}
function label(g, s, x, y, px, col, weight = 700, align = 'left') {
  g.font = `${weight} ${px}px Montserrat, sans-serif`; g.textAlign = align; g.textBaseline = 'alphabetic'; g.fillStyle = col; g.fillText(s, x, y);
}
// The list of the dead in Henry (1873), with each home as printed there, in the order the narration reads them; the
// figure that stands for each (nothing is known of what any of them looked like), and where in the nineteen it stands.
const ROLL = [['W. S. Skinner', 'Wattsburg, Pa.', 'work2'], ['James Walker', 'Butler Co., Pa.', 'gent2'], ['George Hayes', 'Chautauqua Co., N.Y.', 'work3'],
  ['Philander Stevens', 'Chautauqua Co., N.Y.', 'gent1'], ['Albert Gardner', 'Pontiac, Mich.', 'work1'], ['Judson Mason', 'New York State', 'shop'],
  ['G. W. Bentley', 'Harlansburg, Pa.', 'gent3'], ['James Perry', 'Utica, N.Y.', 'work4'], ['Jos. Floyd', 'Utica, N.Y.', 'work2'], ['Easton', '', 'gent2'],
  ['Augustus Cummings', 'orphan boy', 'boy'], ['Henry R. Rouse', 'Enterprise, Pa.', 'rouse']];
const ROLL_AT = [1, 3, 4, 6, 8, 10, 11, 13, 15, 18, 16, 0];

// ---- Fire.
// One flame: a wide foot and a tip pulled sideways.
function tongue(g, col, x, y, w, h, sway) {
  g.fillStyle = col; g.beginPath(); g.moveTo(x - w / 2, y);
  g.bezierCurveTo(x - w * 0.62, y - h * 0.45, x + sway * 0.4 - w * 0.12, y - h * 0.7, x + sway, y - h);
  g.bezierCurveTo(x + sway * 0.5 + w * 0.22, y - h * 0.65, x + w * 0.66, y - h * 0.4, x + w / 2, y);
  g.fill();
}
// A body of fire w wide and h high: four colours of tongues, each licking at its own rate.
function blaze(g, x, y, w, h, u, seed = 0, n = 7) {
  const r = rng(seed * 97 + 13);
  for (const [col, sc] of [['#b82a14', 1], ['#f0601a', 0.78], ['#ffa42a', 0.56], ['#ffe07a', 0.3]]) {
    for (let i = 0; i < n; i++) {
      const o = n > 1 ? i / (n - 1) - 0.5 : 0, ph = r() * TAU, sp = 5 + r() * 6;
      const hh = h * sc * (1 - 0.9 * o * o) * (0.78 + 0.22 * Math.sin(u * sp + ph));
      tongue(g, col, x + o * w * sc, y, (w / n) * 2.4 * sc, hh, 0.12 * hh * Math.sin(u * sp * 0.6 + ph * 2) + 0.05 * hh);
    }
  }
}
// The burning well: a jet of fire twice the height of the derrick, balls of flame rolling up it into the smoke.
function fire(g, x, y, s, u) {
  blaze(g, x, y, 520 * s, 560 * s, u, 1, 9);
  for (let k = 0; k < 9; k++) {
    const a = (u * 0.55 + k / 9) % 1, yy = y - (250 + a * 760) * s, rr = (90 + a * 150) * s, xx = x + (40 * Math.sin(k * 2.3 + u * 1.3) + 90 * a) * s;
    const col = a < 0.3 ? '#ffb030' : a < 0.55 ? '#f06a1e' : a < 0.78 ? '#b02c14' : '#3a2022';
    ell(g, col, xx, yy, rr, rr * 0.9); if (a < 0.55) ell(g, a < 0.3 ? '#ffe890' : '#ffa42a', xx - rr * 0.1, yy + rr * 0.15, rr * 0.55, rr * 0.5);
  }
  blaze(g, x, y, 170 * s, 1000 * s, u, 2, 3);
}
// Smoke: a black column leaning downwind and spreading, lit from underneath.
function smokeColumn(g, x, y, u, s = 1) {
  for (let i = 0; i < 20; i++) {
    const a = i / 19, yy = y - a * 1250 * s - ((u * 40) % 64) * s, xx = x + (a * a * 520 + 50 * Math.sin(i * 1.7 + u * 0.4)) * s, rr = (150 + a * 330) * s;
    ell(g, `rgba(200,80,30,${0.5 * (1 - a) ** 2})`, xx, yy + rr * 0.25, rr * 0.95, rr * 0.7);
    ell(g, i % 2 ? '#1e171c' : '#181216', xx, yy, rr, rr * 0.72);
  }
}
// Burning oil thrown out of the column, falling in arcs.
function drops(g, x, y, u, n = 26, s = 1) {
  const r = rng(77);
  for (let i = 0; i < n; i++) {
    const T = 1.5 + r() * 0.9, t = ((u + r() * T) % T), vx = (r() - 0.45) * 900 * s, vy = (700 + r() * 500) * s;
    const at = (q) => [x + vx * q, y - vy * q + 900 * s * q * q];
    const p = at(t), q = at(Math.max(0, t - 0.06));
    if (p[1] > GY + 20) { blaze(g, x + vx * T * 0.9, GY + 20, 40, 60, u, i, 2); continue; }
    seg(g, '#ffb030', 7 * s, q, p); ell(g, '#ffe890', p[0], p[1], 6 * s, 6 * s);
  }
}
// What else is burning: the second well, the tanks, the barn, the barrels. Silhouettes with fire on them.
function burningYard(g, fx, u) {
  rect(g, '#120a0a', fx + 300, 960, 170, 100); blaze(g, fx + 385, 965, 190, 330, u, 5, 5);            // a tank
  rect(g, '#120a0a', fx + 500, 985, 120, 75); blaze(g, fx + 560, 990, 130, 240, u, 6, 4);
  blaze(g, fx + 760, 1060, 240, 520, u, 7, 5); derrick(g, fx + 760, 1050, 330, '#120a0a', 8);          // the second well
  poly(g, '#120a0a', [[fx - 470, 1060], [fx - 470, 940], [fx - 380, 880], [fx - 290, 940], [fx - 290, 1060]]); blaze(g, fx - 380, 950, 200, 300, u, 8, 5);   // the barn
  for (let i = 0; i < 4; i++) { ell(g, '#120a0a', fx - 190 + i * 34, 1040, 16, 22); } blaze(g, fx - 140, 1030, 150, 200, u, 9, 4);   // barrels
}
function nightFireBg(g, u, scroll = 0, fireX = 270, groundAt = 0) {   // the burning well; scroll moves the world left (tracking a runner)
  vgrad(g, ['#1a0e14', '#5a2014', '#c0481c'], 0, 1100);
  const fx = fireX - scroll * 0.04;
  smokeColumn(g, fx, 700, u);
  hills(g, 930, 50, '#22121a', 1, scroll * 0.1);
  pines(g, 26, 900, 960, 60, 130, '#160c10', 7, scroll * 0.2);
  g.globalCompositeOperation = 'lighter'; glowAt(g, fx, 800, 1100, '255,120,40', 0.5 + 0.08 * Math.sin(u * 11) + 0.05 * Math.sin(u * 23)); g.globalCompositeOperation = 'source-over';
  burningYard(g, fx, u);
  fire(g, fx, 1065, 1, u);
  derrick(g, fx, 1045, 400, '#120a0a', 9);
  drops(g, fx, 420, u);
  vgrad(g, ['#4a2416', '#1a100c'], 1050, 1920);
  const r = rng(31), gs = scroll + groundAt;
  for (let i = 0; i < 30; i++) { const x = ((r() * 2400 - gs) % 2400 + 2400) % 2400 - 300; ell(g, '#120a08', x, 1080 + r() * 60, 40 + r() * 90, 6 + r() * 8); }
  // The ground itself is burning: oil alight in pools, passing at the runner's speed.
  for (let i = 0; i < 9; i++) { const x = ((r() * 3200 - gs) % 3200 + 3200) % 3200 - 400, w = 90 + r() * 160; ell(g, '#2a0e08', x, 1072, w * 0.7, 9); blaze(g, x, 1074, w, 70 + r() * 120, u, 20 + i, 4); }
  for (let i = 0; i < 60; i++) { const y = 200 + ((r() * 860 - u * 90) % 860 + 860) % 860, x = fx - 300 + r() * 1100 + 60 * Math.sin(u + i); g.fillStyle = `rgba(255,${150 + r() * 80 | 0},60,${0.4 + r() * 0.6})`; g.fillRect(x, y, 3 + r() * 5, 3 + r() * 5); }
}
// Fire nearer than the figures, and the light on everything.
function nightFireFg(g, u, scroll = 0, groundAt = 0) {
  const r = rng(53), gs = (scroll + groundAt) * 1.35;
  for (let i = 0; i < 5; i++) { const x = ((r() * 3600 - gs) % 3600 + 3600) % 3600 - 500, w = 160 + r() * 200; ell(g, '#1a0806', x, 1262, w * 0.8, 14); blaze(g, x, 1266, w, 130 + r() * 130, u, 40 + i, 4); }
  g.fillStyle = `rgba(255,110,30,${0.07 + 0.03 * Math.sin(u * 13) + 0.02 * Math.sin(u * 29)})`; g.fillRect(-200, -400, 1500, 2600);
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
    c = turn > 0.5 ? face(walk(steps(walkT * 170, 410)), -1) : { ...c, yaw: lerp(90, 60, turn * 2) };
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
      const x = x0 + u * 150 * sp, j = fig(g, x, y, H, walk(steps(u * 150 * sp, H) + ph), who);
      seg(g, '#6a4a2a', H * 0.03, [j.handR[0] - 0.05 * H, j.handR[1] - 0.25 * H], [j.handR[0] + 0.12 * H, j.handR[1] + 0.3 * H]);
      rect(g, '#3a3a40', j.handR[0] + 0.1 * H, j.handR[1] + 0.28 * H, 0.08 * H, 0.06 * H);
    }
    // The man with the maul, driving a stake: every blow lands on it and sends it further in.
    const H = 420, X = 640, T = 1.4, n = Math.floor(u / T), c = u - n * T, len = 0.42;
    const sunk = (k) => Math.max(0.1, 0.34 - 0.04 * k), top = c < 0.86 ? sunk(n) : lerp(sunk(n), sunk(n + 1), smooth((c - 0.86) / 0.05));
    const hit = { butt: [0.1, top + 0.37], ang: 40, lean: 30, hip: 0.44 }, high = { butt: [-0.02, 0.9], ang: -104, lean: -6, hip: 0.465 };
    const k = c < 0.55 ? smooth(c / 0.55) : c < 0.72 ? 1 : c < 0.86 ? 1 - ((c - 0.72) / 0.14) ** 2 : 0;
    const m = mix(hit, high, k), ar = m.ang * Math.PI / 180, head = [m.butt[0] + len * Math.cos(ar), m.butt[1] - len * Math.sin(ar)];
    rect(g, '#8a6a40', X + 0.42 * H - 11, GY - top * H, 22, top * H + 6); rect(g, '#6a4e2c', X + 0.42 * H - 13, GY - top * H, 26, 8);
    ell(g, '#5a4a2a', X + 0.42 * H, GY + 4, 46, 9);
    const w = wield(crouch(m.lean, m.hip), X, GY, H, 1, head, m.ang, len, [0.04, 0.36]);
    fig(g, X, GY, H, w.pose, 'work1');
    seg(g, '#6a4a2a', 10, w.butt, w.tip);
    g.save(); g.translate(w.tip[0], w.tip[1]); g.rotate(ar); rect(g, '#2a2a2e', -20, -34, 40, 68); g.restore();
    if (c > 0.86 && c < 1.06) {   // the blow: chips and dust off the top of the stake
      const q = (c - 0.86) / 0.2, sx = X + 0.42 * H, sy = GY - top * H;
      for (let i = 0; i < 7; i++) { const a2 = -Math.PI * (0.08 + 0.84 * i / 6), r0 = 26 + 60 * q, r1 = r0 + 26 * (1 - q); seg(g, `rgba(255,240,200,${1 - q})`, 5, [sx + Math.cos(a2) * r0, sy + Math.sin(a2) * r0 * 0.7], [sx + Math.cos(a2) * r1, sy + Math.sin(a2) * r1 * 0.7]); }
      ell(g, `rgba(150,130,90,${0.5 * (1 - q)})`, sx, GY, 50 + 50 * q, 14 + 10 * q);
    }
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
    poly(g, '#141010', [[370, 1094], [430, 1040], [500, 1020], [560, 1046], [600, 1094]]);   // the coal heap
    digger(g, 290, GY, 420, 1, 'work4', u, '#141010', [660, 1000]);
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
  runout(g, u, c) {
    room(g, '#7a5a3c', '#3a2618', 0);
    for (let x = 40; x < 1080; x += 70) rect(g, 'rgba(0,0,0,0.07)', x, 0, 24, GY);
    windowAt(g, 600, 300, 220, 300, '#1a1e36');
    table(g, 470, 930, 300);
    oilLamp(g, 420, 930, u);
    const H = 380, seat = GY - 0.27 * H, stand = GY - hipUp(STAND, H);
    const men = [[560, 1, 'gent3', 0.5, 0.82], [760, -1, 'work4', 0.75, 0.82], [880, -1, 'shop', 1.0, 0.82],
      [340, 1, 'gent2', 0.6, 1], [620, -1, 'gent1', 0.9, 1], [700, -1, 'work3', 1.2, 1], [270, 1, 'rouse', 1.5, 1]];
    for (const [x0, dir, who, t0, sc] of men) {
      const Hm = H * sc, floor = GY - (1 - sc) * 200, seatY = floor - 0.27 * Hm, v = RUN_V * Hm / 420;
      const k = smooth((u - t0) / 0.35), tr = Math.max(0, u - t0 - 0.3), d = v * ramp(tr, 0.4);
      if (sc === 1) chair(g, x0 - dir * 30 * k, GY, dir);
      const x = x0 + d;
      if (x > 1250) continue;
      const pose = k < 1 ? mix(face({ ...SIT, lean: 6 }, dir), run(0), k) : run(steps(d, Hm, RUN));
      fig(g, 0, 0, Hm, pose, who, { hipAt: [x, lerp(seatY, floor - (pose.air || 0) * Hm - hipUp(pose, Hm), k)] });
    }
    // Dimick gets up last and goes out the other way, for the teams.
    const td = c.dimick ?? 2.6, d = smooth((u - td) / 0.6), tw = Math.max(0, u - td - 0.6), dd = 150 * ramp(tw, 0.4);
    chair(g, 960, GY, -1);
    const pose = d < 1 ? mix(face({ ...SIT, lean: 6, armR: [20, 8, 60] }, -1), face(STAND, -1), d) : face(walk(steps(dd, H), 8), -1);
    fig(g, 0, 0, H, pose, 'dimick', { hipAt: [930 - dd, lerp(seat, GY - hipUp(pose, H), d)] });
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
      let p = { ...walk(steps(tt * 260, H), 34), armR: [80, 8, 10], armL: [74, 8, 10] };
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
    // The gas, seen as Dimick describes it: a low fog moving in along the ground.
    const front = -200 + u * 150;
    for (let i = 0; i < 8; i++) { const x = front - i * 140, y = 1030 + 30 * Math.sin(i * 1.7 + u * 0.6); ell(g, 'rgba(200,205,210,0.22)', x, y, 260, 60); ell(g, 'rgba(200,205,210,0.18)', x + 60, y + 50, 300, 50); }
  },

  // Rouse runs for the ravine and throws his papers and wallet clear. c.run: when he starts to run.
  rouserun(g, u, c) {
    const r0 = c.run, tr = Math.max(0, u - r0), dist = (t) => RUN_V * ramp(t - r0);
    const scroll = dist(u);
    nightFireBg(g, u, scroll);
    const H = 420, x = 560;
    let p;
    if (u < r0) p = { ...STAND, yaw: -50, lean: -4, curl: -4, armR: [10, 12, 10], armL: [-6, 12, 10] };
    else if (u < r0 + 0.35) p = mix({ ...STAND, yaw: -50 }, run(steps(scroll, H, RUN)), smooth((u - r0) / 0.35));
    else p = run(steps(scroll, H, RUN));
    const pull = c.throw - 1.2, thr = c.throw;
    if (u > pull && u < thr) { const m = stick(null, x, GY, H, p, '#000', { measure: true }); p = reach(p, 'R', [m.neck[0] + 10, m.neck[1] + 70], x, GY, H); }
    else if (u >= thr && u < thr + 0.35) p = { ...p, armR: [160 - 120 * smooth((u - thr) / 0.35), 14, 10] };
    const j = fig(g, x, GY, H, p, 'rouse');
    if (u > pull + 0.4 && u < thr + 0.12) { rect(g, '#d8ccb0', j.handR[0] - 14, j.handR[1] - 10, 30, 22); rect(g, '#3a2414', j.handR[0] - 6, j.handR[1] + 6, 24, 14); }
    for (const [dx, col, w, h] of [[300, '#d8ccb0', 34, 24], [380, '#3a2414', 26, 16]]) {
      const q = arc(u, thr + 0.1, 1.0, [x + 30, j.handR[1]], [x + dx, GY + 8], 220);
      if (q) rect(g, col, q[0] - w / 2, q[1] - h / 2, w, h);
      else if (u > thr + 1.1) { const sx = x + dx - (scroll - dist(thr + 1.1)); rect(g, col, sx - w / 2, GY + 8 - h / 2, w, h); }
    }
    nightFireFg(g, u, scroll);
  },

  // He falls, pushes his face into the mud, gets up, runs, falls again.
  falls(g, u, c) {
    const H = 420, x0 = 560, g1 = 0.35, up = c.gets, again = c.again, go = up + 0.3;
    // Ground covered: he runs until he falls, and again between getting up and falling again; a fall carries on a little.
    const d1 = RUN_V * g1, d2 = RUN_V * ramp(again - go, 0.4);
    const dist = Math.min(u, g1) * RUN_V + RUN_V * coast(u - g1) + RUN_V * ramp(Math.min(u, again) - go, 0.4) + RUN_V * coast(u - again);
    nightFireBg(g, u, dist, 330, 9000);
    const ground = GY + 4, lie = { ...LIE, yaw: 90, armR: [160, 10, 30], armL: [150, 10, 40], legR: [4, 6, 10], legL: [-6, 6, 20] };
    const gait = (d) => run(steps(d, H, RUN)), hipOf = (p) => GY - (p.air || 0) * H - hipUp(p, H), hipLie = ground - 0.07 * H;
    let pose, hip, rot;
    const fallAt = (t0, d0) => { const k = smooth((u - t0) / 0.45), from = gait(d0); pose = mix(from, lie, k); hip = [x0 + 60 * k, lerp(hipOf(from), hipLie, k)]; rot = 86 * k; };
    if (u < g1) { pose = gait(dist); hip = [x0, hipOf(pose)]; rot = 0; }
    else if (u < up) { fallAt(g1, d1); if (u > g1 + 1.0 && u < up - 0.4) pose = { ...pose, curl: 10 + 6 * Math.sin(u * 5), armR: [120, 30, 80], armL: [120, 30, 80] }; }
    else if (u < up + 0.5) {
      const k = smooth((u - up) / 0.5), kneel = { ...STAND, lean: 30, legR: [70, 6, 120], legL: [10, 6, 80], armR: [60, 10, 20], armL: [40, 10, 30] };
      const to = gait(dist - d1 - RUN_V * 0.16);
      pose = k < 0.5 ? mix(lie, kneel, k * 2) : mix(kneel, to, k * 2 - 1);
      hip = [x0 + 60 * (1 - k), lerp(hipLie, hipOf(to), k)]; rot = 86 * (1 - k);
    } else if (u < again) { pose = gait(dist - d1 - RUN_V * 0.16); hip = [x0, hipOf(pose)]; rot = 0; }
    else fallAt(again, d2);
    if (u > g1 + 0.35 && u < up + 0.2) ell(g, '#0c0605', x0 + 220, GY + 6, 120, 12);
    fig(g, 0, 0, H, pose, 'rouse', { hipAt: hip, rot });
    nightFireFg(g, u, dist, 9000);
  },

  // Two men go in after him and drag him out by the arms.
  drag(g, u) {
    nightFireBg(g, u, 90 * Math.max(0, u - 1.6), 1150, 9600);
    const H = 420, pull = Math.max(0, u - 1.6) * 90;
    const rp = { ...LIE, yaw: 90, armR: [172, 8, 0], armL: [168, 8, 0], legR: [2, 6, 8], legL: [-4, 6, 16] };
    const rot = 86 - 14 * smooth((u - 1.6) / 0.6);
    const R = fig(g, 0, 0, H, rp, 'rouse', { hipAt: [190 + pull, GY - 0.07 * H - 30 * smooth((u - 1.6) / 0.6)], rot, measure: true });
    for (const [k, who, H2, dx, ph] of [[1, 'work2', 400, 70, 0.3], [0, 'work1', 420, 20, 0]]) {
      const arrive = smooth(u / 1.3), x = lerp(1300, R.handR[0] + 100 + dx, arrive);
      let p = arrive < 1 ? face(run(steps(1300 - x, H2, RUN) + ph), -1) : face(walk(-steps(pull, H2, 0.4) + ph, -16, 0.4), -1);
      if (u > 1.2) { p = reach(p, 'R', R.handR, x, GY, H2); p = reach(p, 'L', R.handL, x, GY, H2); }
      if (k === 1) fig(g, x, GY, H2, p, who);
      else { fig(g, 0, 0, H, rp, 'rouse', { hipAt: [190 + pull, GY - 0.07 * H - 30 * smooth((u - 1.6) / 0.6)], rot }); fig(g, x, GY, H2, p, who); }
    }
  },

  // In the end they put it out by burying it, under earth and manure: shovels first.
  bury(g, u) {
    burial(g, u, 0.85);
    for (const [x, y, H, dir, who, ph] of [[650, 1050, 300, -1, 'work4', 0.7], [160, GY, 400, 1, 'work2', 1.3], [830, GY, 420, -1, 'work1', 0]]) {
      poly(g, '#3a2c1e', [[x + dir * 0.2 * H, y + 4], [x + dir * 0.36 * H, y - 0.13 * H], [x + dir * 0.52 * H, y - 0.17 * H], [x + dir * 0.7 * H, y + 4]]);
      digger(g, x, y, H, dir, who, u + ph, '#3a2c1e', [430 + dir * -70, 930], [0.5, 0.66, -32, 30, 0]);
    }
  },
  // Load after load: barrows of earth and manure wheeled up and tipped on.
  barrow(g, u) {
    burial(g, u, 0.55);
    digger(g, 150, GY, 400, 1, 'work3', u + 0.4, '#3a2c1e', [370, 930], [0.5, 0.66, -32, 30, 0]);
    poly(g, '#3a2c1e', [[230, GY + 4], [290, GY - 52], [360, GY - 66], [430, GY + 4]]);
    for (const [t0, who, H] of [[-1.3, 'work1', 420], [1.5, 'work4', 400], [4.3, 'work2', 410]]) {
      const t = u - t0, stop = 640, v = 190, tIn = (1250 - stop) / v;
      if (t < 0) continue;
      const k = Math.min(t, tIn), tip = smooth((t - tIn - 0.15) / 0.45) * (1 - smooth((t - tIn - 1.3) / 0.4)), back = 150 * ramp(t - tIn - 1.7, 0.4);
      const x = 1250 - v * k + back, wx = x - 0.5 * H;   // the man, and the wheel ahead of him
      let p = face(walk(steps(v * k - back, H), 14), -1);
      const a = -tip * 0.9, hx = wx + Math.cos(a) * 0.34 * H, hy = GY - 0.07 * H - 0.2 * H + Math.sin(a) * 0.34 * H + (1 - Math.cos(a)) * 0.2 * H;
      p = reach(p, 'R', [hx, hy], x, GY, H); p = reach(p, 'L', [hx + 6, hy + 6], x, GY, H);
      fig(g, x, GY, H, p, who);
      g.save(); g.translate(wx, GY - 0.07 * H); g.rotate(a);
      seg(g, '#4a3220', 8, [0, 0], [0.36 * H, -0.2 * H]);                                              // the shafts
      poly(g, '#5a3e26', [[-0.04 * H, -0.06 * H], [0.26 * H, -0.06 * H], [0.3 * H, -0.2 * H], [-0.12 * H, -0.2 * H]]);   // the tray
      if (tip < 0.5) ell(g, '#3a2c1e', 0.09 * H, -0.21 * H, 0.17 * H, 0.06 * H);
      g.restore();
      ell(g, '#2a1e16', wx, GY - 0.07 * H, 0.07 * H, 0.07 * H); ell(g, '#5a3e26', wx, GY - 0.07 * H, 0.03 * H, 0.03 * H);
      for (let j = 0; j < 7; j++) { const q = arc(t, tIn + 0.35 + j * 0.05, 0.45, [wx - 0.05 * H, GY - 0.24 * H], [wx - 120 - j * 14, 960 + j * 6], 40); if (q) ell(g, '#3a2c1e', q[0], q[1], 13, 10); }
    }
  },
  // The last of it: the flame goes under, and the men stop.
  smother(g, u, c) {
    const out = c.out ?? 2.2, level = 0.3 * (1 - smooth((u - out + 0.8) / 0.8));
    burial(g, u, level, smooth((u - out) / 0.6));
    const done = smooth((u - out - 0.3) / 0.6);
    if (done < 0.5) digger(g, 170, GY, 400, 1, 'work2', u + 1.0, '#3a2c1e', [370, 900], [0.5, 0.66, -32, 30, 0]);
    else { const j = fig(g, 170, GY, 400, { ...STAND, lean: 10, curl: 14, armR: [30, 8, 40], armL: [40, 8, 60] }, 'work2'); seg(g, '#6a4a2a', 9, [j.handR[0] + 10, j.handR[1] - 60], [j.handR[0] + 40, GY]); }
    poly(g, '#3a2c1e', [[250, GY + 4], [310, GY - 52], [380, GY - 66], [450, GY + 4]]);
    // One leans on his shovel; one sits down where he is.
    const j = fig(g, 800, GY, 420, mix({ ...STAND, yaw: -90, lean: 20, armR: [60, 8, 30], armL: [50, 8, 40] }, { ...STAND, yaw: -70, lean: 6, armR: [50, 8, 70], armL: [150, 20, 110] }, done), 'work1');
    seg(g, '#6a4a2a', 9, [j.handR[0], j.handR[1] - 30], [j.handR[0] - 16, GY]); rect(g, '#3a3a40', j.handR[0] - 36, GY - 30, 40, 34);
    const sit = smooth((u - out - 0.6) / 0.7), sp = mix({ ...STAND, yaw: -90, lean: 14 }, { ...SIT, yaw: -90, lean: 24, curl: 16, legR: [70, 6, 60], legL: [60, 6, 50], armR: [50, 8, 30], armL: [44, 8, 30] }, sit);
    fig(g, 0, 0, 380, sp, 'work4', { hipAt: [650, lerp(GY - hipUp(STAND, 380), GY - 0.25 * 380, sit)] });
  },
  // Once it is out the well goes on flowing by itself: men filling barrels at it.
  flowing(g, u) {
    vgrad(g, ['#8a96a4', '#c8ccc8'], 0, 1040);
    hills(g, 960, 40, '#5a6258', 5); pines(g, 24, 930, 990, 60, 130, '#3a4238', 4);
    rect(g, '#3a3028', 0, 1040, 1080, 880);
    for (const [x, h, lean] of [[200, 210, 0.12], [262, 150, -0.2], [150, 120, 0.3]]) { g.save(); g.translate(x, 1050); g.rotate(lean); rect(g, '#16100e', -7, -h, 14, h); g.restore(); }   // what is left of the derrick
    ell(g, '#3a2c1e', 330, 1070, 300, 110); rect(g, '#3a3028', 0, 1070, 1080, 60);
    rect(g, '#2a2a2e', 318, 900, 24, 80); rect(g, '#2a2a2e', 318, 900, 150, 22);                       // the pipe, and its spout
    for (let k = 0; k < 9; k++) { const a = (u * 1.6 + k / 9) % 1; ell(g, '#0e0a08', 470 + 26 * a, 912 + a * a * 120, 11, 14); }
    rect(g, '#4a3220', 440, 1030, 330, 26); rect(g, '#0e0a08', 446, 1024, 318, 10);                    // a trough
    barrel(g, 720, GY + 4, 46); barrel(g, 930, 1050, 40); barrel(g, 990, 1056, 40);
    const j = fig(g, 600, GY, 410, { ...STAND, yaw: 90, lean: 22, armR: [70, 8, 20 + 10 * Math.sin(u * 3)], armL: [60, 8, 30] }, 'work3');
    rect(g, '#6a6a72', j.handR[0] - 10, j.handR[1], 50, 50);
    const tt = u - 0.8, x = 760 + Math.max(0, tt) * 150, H = 400, r = 48;
    if (x < 1300) {
      rollBarrel(g, x + 0.42 * H, GY + 6, r, Math.max(0, tt) * 150 / r);
      let p = tt < 0 ? { ...STAND, lean: 30 } : walk(steps(tt * 150, H), 34);
      p = reach(p, 'R', [x + 0.42 * H - r * 0.5, GY - r * 1.7], x, GY, H); p = reach(p, 'L', [x + 0.42 * H - r * 0.7, GY - r * 1.4], x, GY, H);
      fig(g, x, GY, H, p, 'work2');
    }
  },

  // People come running from up and down the creek, and stand on the few rises in the swamp while it fills with oil.
  gather(g, u) {
    vgrad(g, ['#2a2440', '#8a4a3a', '#d8864a'], 0, 1040);
    hills(g, 960, 50, '#2a2230', 8); pines(g, 30, 930, 990, 60, 130, '#1e1a24', 9);
    rect(g, '#3a3220', 0, 1040, 1080, 880);
    derrick(g, 170, 1060, 640, '#140c0c', 10); rect(g, '#0e0a08', 160, 390, 20, 680);
    for (let k = 0; k < 24; k++) { const q = arc((u + k * 0.13) % 1.4, 0, 1.4, [170, 410], [170 + (k % 2 ? 1 : -1) * (60 + (k * 37) % 200), 1070], 60); if (q) ell(g, '#0e0a08', q[0], q[1], 8, 8); }
    const rises = [[430, 150, 44], [690, 170, 60], [935, 140, 40]];
    const up = (x) => Math.max(0, ...rises.map(([cx, w, h]) => Math.abs(x - cx) < w ? h * Math.cos((x - cx) / w * Math.PI / 2) ** 2 : 0));
    for (const [cx, w, h] of rises) { g.fillStyle = '#4a4028'; g.beginPath(); g.moveTo(cx - w, GY + 10); g.quadraticCurveTo(cx, GY - h * 2 + 10, cx + w, GY + 10); g.fill(); }
    // The oil rising round them.
    const lvl = 34 * smooth(u / 7);
    rect(g, '#0e0a08', 0, GY + 8 - lvl, 1080, 150 + lvl); vgrad(g, ['#3a3220', '#1e1a12'], GY + 158, 1920); ell(g, '#3a3220', 540, GY + 162, 700, 26); for (let i = 0; i < 6; i++) ell(g, 'rgba(216,134,74,0.25)', 240 + i * 150 + 30 * Math.sin(u + i), GY + 30 - lvl + (i % 3) * 16, 50, 4);
    const people = [[400, 'work3', 330, 0, 0], [455, 'gent2', 350, 0, 1], [660, 'work1', 360, 0, 2], [905, 'woman', 330, 0, 3], [960, 'work4', 350, 0, 4],
      [720, 'gent1', 370, 0.2, 5], [690, 'boy', 250, 1.3, 6], [760, 'work2', 380, 2.4, 7], [500, 'gent3', 360, 3.3, 8], [860, 'shop', 350, 4.2, 9]];
    for (const [tx, who, H, t0, i] of people) {
      const y = (x) => GY + 6 - up(x);
      if (!t0) { fig(g, tx, y(tx), H, { ...STAND, yaw: -70, lean: -2 + 2 * Math.sin(u * 1.3 + i), armR: i % 2 ? [120 + 14 * Math.sin(u * 4 + i), 14, 20] : [8, 10, 10], armL: [-4, 10, 10] }, who); continue; }
      const D = 1250 - tx, T = 1.9 * D / (RUN_V * H / 420), k = clamp01((u - t0) / T), d = D * (1 - (1 - k) ** 2), x = 1250 - d;
      if (u < t0) continue;
      const pose = k < 0.9 ? face(run(steps(d, H, RUN)), -1) : mix(face(run(steps(d, H, RUN)), -1), { ...STAND, yaw: -70, armR: [130, 14, 10], armL: [-4, 10, 10] }, smooth((k - 0.9) / 0.1));
      fig(g, x, y(x), H, pose, who);
    }
  },

  // The people who had been watching come out of the fire alight, one after another, in every direction.
  candle(g, u, c) {
    if (c.from !== undefined) u -= c.from;
    nightFireBg(g, u, 0, 540);
    const cast = ['work4', 'gent2', 'work2', 'work3', 'gent3', 'work1', 'shop', 'gent1', 'woman', 'boy'];
    const men = Array.from({ length: 46 }, (_, i) => { const d = (i * 7) % 10 / 10, t0 = 0.1 + i * 0.3; return [t0, i % 2 ? 1 : -1, (i % 10 === 9 ? 0.7 : 1) * lerp(250, 410, d), lerp(1056, GY + 14, d), cast[i % 10], i % 5 === 1 ? t0 + 0.9 + d : 0]; })
      .filter((m) => u > m[0] && u < m[0] + 6).sort((a, b) => a[3] - b[3]);
    for (const [t0, dir, H, y, who, fallAt] of men) {
      const tt = u - t0; if (tt < 0) continue;
      const v = RUN_V * H / 420, stop = fallAt ? fallAt - t0 : 1e9, d = v * ramp(Math.min(tt, stop), 0.3) + v * coast(tt - stop), x = 540 + dir * (30 + d);
      if (x < -200 || x > 1280) continue;
      const fl = (seed, sx, sy, w, h) => blaze(g, sx, sy, w, h, u * 1.4 + seed, seed, 3);
      let pose = face({ ...run(steps(d, H, RUN)), armR: [150 + 30 * Math.sin(u * 14 + t0), 20, 30], armL: [130 + 30 * Math.cos(u * 12 + t0), 20, 40] }, dir), hipAt, rot = 0;
      const k = smooth((tt - stop) / 0.45);
      if (k > 0) { pose = mix(pose, face({ ...LIE, armR: [160, 10, 30], armL: [150, 10, 40], legR: [4, 6, 10], legL: [-6, 6, 20] }, dir), k); rot = dir * 86 * k; }
      hipAt = [x + dir * 50 * k, lerp(y - (pose.air || 0) * H - hipUp(pose, H), y - 0.07 * H, k)];
      const m = fig(null, 0, 0, H, pose, who, { hipAt, rot, measure: true });
      fl(t0 * 10, m.neck[0] - dir * 0.16 * H, m.hip[1] + 0.12 * H, 0.5 * H, 1.5 * H * (1 - 0.5 * k));       // the sheet of flame, far above the head
      fig(g, 0, 0, H, pose, who, { hipAt, rot });
      fl(t0 * 10 + 5, m.hip[0] - dir * 0.04 * H, m.hip[1] + 0.05 * H, 0.22 * H, 0.42 * H);
      for (let j = 1; j < 5; j++) { const bx = x - dir * j * 0.5 * H; if (dir * (bx - 540) > 40) blaze(g, bx, y + 6, 0.16 * H, 0.2 * H * (1 - j / 6), u, j + t0 * 7, 2); }   // fire dripped behind
    }
    nightFireFg(g, u, 0);
  },

  // The man on the tiers of barrels. c.run: when he turns and runs; c.fall: when he reaches the gap.
  tiers(g, u, c) {
    const H = 300, x0 = 300, V = RUN_V * H / 420, r = 44, top = GY - 3.73 * r;
    const D = V * ramp(c.fall - c.run, 0.4), dist = V * ramp(Math.min(u, c.fall) - c.run, 0.4) + V * coast(u - c.fall, 0.1);
    nightFireBg(g, u, dist * 0.6, -60, 5000);
    poly(g, '#1a1014', [[0, 880], [1080, 620], [1080, 1100], [0, 1100]]);                              // the foot of the hill behind
    pines(g, 14, 760, 860, 90, 150, '#120a0e', 21, dist * 0.5);
    const gap = x0 + D + 26, base = -dist - 600, n0 = Math.floor((-80 - base) / (2 * r)), gapEnd = gap + 5.4 * r, last = gap + 10.5 * r;
    const lit = clamp01((u - c.run + 2) / 2);
    for (let k = n0; k < n0 + 16; k++) {
      const cx = base + k * 2 * r, wx = cx + dist;   // wx: where it stands in the world
      if (wx > last) continue;
      if (!(wx > gap - r * 0.4 && wx < gapEnd - r)) barrelHead(g, cx, GY, r, k % 3 ? '#8a5a2c' : '#7a5026');
      if (!(wx + r > gap && wx + r < gapEnd) && wx + r < last - r) barrelHead(g, cx + r, GY - 1.73 * r, r, k % 2 ? '#8a5a2c' : '#946230');
      if (k % 3 === 0 && wx < gap - 200) blaze(g, cx + r, top + 6, 70, 110 + 50 * lit, u, k, 3);         // the near end already alight
    }
    // Friends, a dozen feet off, held back by the heat.
    const fx = gap - dist + 520, held = smooth((u - c.fall) / 0.5);
    for (const [dx, who, Hf, ph] of [[0, 'work3', 310, 0], [90, 'gent2', 320, 1.2]]) {
      const step = 26 * Math.sin(u * 2.2 + ph) * held;
      fig(g, fx + dx - step, GY, Hf, { ...STAND, yaw: -80, lean: lerp(4, -8 + 14 * Math.max(0, Math.sin(u * 2.2 + ph)), held), legR: [14 + step * 0.4, 6, 8], legL: [-12, 6, 6],
        armR: lerp(20, ph ? 150 : 96, held) === 0 ? [0, 10, 0] : [lerp(20, ph ? 150 : 96, held), 14, ph ? 110 : 10], armL: [lerp(0, 140, held), 16, 100] }, who);
    }
    for (let i = 0; i < 6; i++) { const hx = gap - dist + 150 + i * 60; g.strokeStyle = `rgba(255,170,90,${0.22 * held})`; g.lineWidth = 6; g.beginPath(); for (let y = top - 260; y < GY; y += 20) g.lineTo(hx + 12 * Math.sin(y * 0.05 + u * 6 + i), y); g.stroke(); }
    // The man.
    const stand = { ...STAND, yaw: -80, lean: -4, armR: [150, 14, 30], armL: [20, 10, 20] };
    let pose, hip, rot = 0;
    const gait = run(steps(dist, H, RUN)), k = smooth((u - c.fall) / 0.4);
    if (u < c.run) pose = stand; else if (u < c.run + 0.3) pose = mix(stand, gait, smooth((u - c.run) / 0.3)); else pose = gait;
    if (k > 0) { pose = mix(pose, { ...STAND, lean: 40, curl: 20, armR: [170, 20, 10], armL: [160, 20, 20], legR: [50, 6, 80], legL: [10, 6, 40] }, k); rot = 30 * k; }
    hip = [x0 + (gap - dist - x0 + 2.2 * r) * k, lerp(top - (pose.air || 0) * H - hipUp(pose, H), GY - 0.2 * H, k * k)];
    const m = fig(null, 0, 0, H, pose, 'work1', { hipAt: hip, rot, measure: true });
    if (u > c.run - 0.6) blaze(g, m.neck[0] - 30, m.hip[1], 110, 330, u * 1.4, 3, 3);
    fig(g, 0, 0, H, pose, 'work1', { hipAt: hip, rot });
    if (k > 0) { const gx = gap - dist + 2.2 * r; blaze(g, gx, GY + 6, 4.4 * r, 520 * k, u, 9, 5); for (const dx of [-2.2, 2.2]) barrelHead(g, gx + dx * r * 1.45, GY, r); }
    nightFireFg(g, u, dist, 5000);
  },

  // One struggles out by himself; they wrap him in a blanket and carry him away.
  blanket(g, u, c) {
    if (c.skip !== undefined) u -= c.skip;
    nightFireBg(g, u, 0, 60);
    const H = 400, wrap = 2.6, d = 110 * Math.min(u, 1.5), x = 330 + d;
    const st = { ...walk(steps(d, H, 0.36), 22, 0.36), curl: 16, armR: [70 + 14 * Math.sin(u * 5), 14, 30], armL: [50 + 14 * Math.cos(u * 4), 14, 40] };
    const kneel = { ...STAND, lean: 34, curl: 24, legR: [84, 6, 150], legL: [14, 6, 110], armR: [40, 12, 20], armL: [30, 12, 30] };
    const blanketCol = '#9a968a';
    if (u < wrap) {
      const k = smooth((u - 1.5) / 0.6), pose = mix(st, kneel, k);
      const m = fig(g, 0, 0, H, pose, 'burnt', { hipAt: [x, lerp(GY - hipUp(st, H), GY - 0.25 * H, k)] });
      blaze(g, m.neck[0] - 30, m.hip[1], 60, 130 * (1 - smooth((u - 0.4) / 1.4)), u, 4, 2);
      for (let j = 0; j < 4; j++) { const a = (u * 0.7 + j / 4) % 1; ell(g, `rgba(120,110,110,${0.4 * (1 - a)})`, m.neck[0] - 10 + 20 * Math.sin(j + u), m.neck[1] - 30 - a * 220, 24 + a * 40, 18 + a * 30); }
      // Two men come for him with a blanket held between them.
      const kk = smooth((u - 0.7) / 1.5), ax = lerp(1300, x + 170, kk), bx = lerp(1420, x + 290, kk);
      const A = fig(g, ax, GY, 410, reach(face(run(steps(1300 - ax, 410, RUN)), -1), 'R', [ax - 70, GY - 250], ax, GY, 410), 'work2');
      const B = fig(g, bx, GY, 400, reach(face(run(steps(1420 - bx, 400, RUN)), -1), 'R', [bx - 80, GY - 240], bx, GY, 400), 'work3');
      const over = smooth((u - 2.2) / 0.4);
      g.fillStyle = blanketCol; g.beginPath(); g.moveTo(lerp(A.handR[0], x - 70, over), lerp(A.handR[1], GY - 330, over)); g.lineTo(lerp(B.handR[0], x + 90, over), lerp(B.handR[1], GY - 310, over));
      g.quadraticCurveTo(lerp(B.handR[0], x + 120, over), lerp(B.handR[1] + 170, GY - 60, over), lerp((A.handR[0] + B.handR[0]) / 2 + 30, x + 80, over), lerp(A.handR[1] + 190, GY - 10, over));
      g.quadraticCurveTo(lerp(A.handR[0] - 10, x - 100, over), lerp(A.handR[1] + 170, GY - 60, over), lerp(A.handR[0], x - 70, over), lerp(A.handR[1], GY - 330, over)); g.fill();
    } else carry(g, u - wrap - 0.7, x + 10, 1500, 99, 0.85, 'burnt', blanketCol, smooth((u - wrap) / 0.7));
    nightFireFg(g, u, 0);
  },

  // A woman wades nearly across the creek before she knows what she is doing; a man climbs the hill behind the well,
  // sure it is the day of judgment. c.hill: when he is spoken of.
  flee(g, u, c) {
    vgrad(g, ['#1a0e14', '#5a2014', '#c0481c'], 0, 1010);
    smokeColumn(g, 240, 640, u, 0.7);
    g.globalCompositeOperation = 'lighter'; glowAt(g, 240, 800, 800, '255,120,40', 0.45 + 0.06 * Math.sin(u * 11)); g.globalCompositeOperation = 'source-over';
    fire(g, 240, 960, 0.5, u); derrick(g, 240, 955, 200, '#120a0a', 6);
    blaze(g, 400, 962, 110, 150, u, 5, 4); blaze(g, 110, 962, 130, 120, u, 6, 4);
    // The hill behind the well.
    poly(g, '#1c1016', [[330, 1010], [600, 800], [1080, 330], [1080, 1010]]);
    for (let i = 0; i < 16; i++) { const k = i / 15, hx = 420 + k * 640 + (i % 3) * 14, hy = 930 - k * 560 + (i % 2) * 40; poly(g, '#120a0e', [[hx, hy - 110], [hx - 30, hy], [hx + 30, hy]]); }
    const th = c.hill ?? 3.5, tc = Math.max(0, u - th + 0.6), cd = 95 * tc, cx = 560 + cd * 0.76, cy = 838 - cd * 0.66;
    if (cx < 1120) {
      const look = Math.sin(tc * 1.4) > 0.86;
      const p = { ...walk(steps(cd, 190, 0.5), 30, 0.5), yaw: 90, armR: [120 + 30 * Math.sin(tc * 7), 14, 30], armL: [110 + 30 * Math.cos(tc * 7), 14, 40], curl: look ? -20 : 10 };
      fig(g, cx, cy, 190, look ? { ...p, twist: 30 } : p, 'gent3', { rot: -30 });
    }
    // The creek, in front.
    rect(g, '#22140e', 0, 1000, 1080, 40);
    vgrad(g, ['#2a2030', '#14101c'], 1030, 1920);
    for (let i = 0; i < 9; i++) ell(g, `rgba(255,${130 + (i % 3) * 30},50,${0.2 + 0.1 * Math.sin(u * 3 + i)})`, 120 + i * 105 + 20 * Math.sin(u * 0.8 + i), 1070 + (i % 4) * 38, 70 - (i % 3) * 14, 5);
    const stop = 4.2, wd = 135 * (Math.min(u, stop) + coast(u - stop, 0.3)), wx = 170 + wd, turn = smooth((u - stop - 0.5) / 0.6);
    const bob = 8 * Math.sin(wd / 28);
    const wp = { ...STAND, yaw: lerp(90, -60, turn), lean: lerp(14, 0, turn), legR: [20 * Math.sin(wd / 28), 6, 14], legL: [-20 * Math.sin(wd / 28), 6, 14],
      armR: [lerp(100 + 20 * Math.sin(wd / 28), 60, turn), 40, lerp(30, 120, turn)], armL: [lerp(100 - 20 * Math.sin(wd / 28), 20, turn), 40, 30] };
    fig(g, 0, 0, 400, wp, 'woman', { hipAt: [wx, 1078 + bob] });
    g.fillStyle = 'rgba(30,22,36,0.93)'; g.fillRect(0, 1066, 1080, 900);                                // the water she is waist-deep in
    for (let j = 0; j < 3; j++) { const a = ((u * 0.9 + j / 3) % 1); g.strokeStyle = `rgba(255,170,110,${0.5 * (1 - a) * (u < stop + 0.5 ? 1 : 0.4)})`; g.lineWidth = 4; g.beginPath(); g.ellipse(wx - 20 * a, 1068, 50 + a * 90, 6 + a * 8, 0, 0, TAU); g.stroke(); }
    for (let i = 0; i < 5; i++) ell(g, `rgba(255,150,60,${0.16 + 0.08 * Math.sin(u * 3 + i)})`, 200 + i * 190 + 20 * Math.sin(u + i), 1120 + (i % 3) * 40, 80, 5);
  },

  // Hundreds more were on their way. c.flash: the explosion, seen from the road.
  stillcoming(g, u, c) {
    const fl = c.flash ?? 1.4, lit = smooth((u - fl) / 0.3), bang = Math.exp(-Math.max(0, u - fl) * 3) * (u > fl ? 1 : 0);
    vgrad(g, ['#2a2440', lit > 0 ? '#7a3424' : '#6a4a4a', lit > 0 ? '#e0662a' : '#b8845a'], 0, 1040);
    if (lit > 0) { smokeColumn(g, 70, 760, u - fl, 0.5 * lit); g.globalCompositeOperation = 'lighter'; glowAt(g, 60, 900, 700 + 500 * bang, '255,130,50', 0.5 * lit + 0.4 * bang); g.globalCompositeOperation = 'source-over'; blaze(g, 60, 990, 260 * lit, 420 * lit, u, 3, 5); }
    // With c.track the view runs alongside them until the flash; without it they run into a standing view.
    const VREF = 520, pan = c.track ? VREF * (Math.min(u, fl) + coast(u - fl, 0.2)) : 0;
    hills(g, 960, 50, '#2a2230', 8, -pan * 0.08); pines(g, 34, 930, 1000, 70, 150, '#1a1620', 9);
    rect(g, '#3a3024', 0, 1040, 1080, 880); rect(g, '#4a3e2c', 0, 1070, 1080, 70);
    if (c.track) for (let k = 0; k < 14; k++) { const y = 1052 + (k * 37) % 120, f = 0.6 + (y - 1052) / 150; rect(g, 'rgba(20,14,10,0.5)', ((k * 211 + pan * f) % 1500) - 200, y, 90 * f, 6); }
    const r = rng(91), who = ['work1', 'gent2', 'work3', 'woman', 'work4', 'gent1', 'boy', 'work2', 'shop', 'gent3'];
    const crowd = Array.from({ length: 16 }, (_, i) => ({ xf: 120 + ((i * 7) % 16) * 54 + r() * 30, depth: r(), delay: r() * 0.5, i })).sort((a, b) => a.depth - b.depth);
    for (const p of crowd) {
      const H = (p.i % 10 === 6 ? 0.7 : 1) * lerp(250, 410, p.depth), y = lerp(1050, GY + 30, p.depth), v = RUN_V * H / 420, ts = fl + p.delay * 0.4;
      const d = v * Math.min(u, ts) + v * coast(u - ts, 0.2), x = c.track ? p.xf + (v - VREF) * 0.25 * (ts + 0.2 - Math.min(u, ts) - coast(u - ts, 0.2)) : p.xf + v * (ts + 0.2) - d, k = smooth((u - ts) / 0.5);
      const awe = { ...STAND, yaw: -75, lean: -8, armR: p.i % 3 ? [130, 20, 110] : [10, 10, 10], armL: p.i % 2 ? [120, 20, 100] : [-4, 10, 10] };
      fig(g, x, y, H, k > 0 ? mix(face(run(steps(d, H, RUN)), -1), awe, k) : face(run(steps(d, H, RUN)), -1), who[p.i % 10]);
    }
    if (lit > 0) { g.fillStyle = `rgba(255,120,40,${0.08 * lit + 0.3 * bang})`; g.fillRect(-200, -400, 1500, 2600); }
  },

  // The nineteen. Twelve take their names from the list as they are read; seven have none on it.
  // c.count: when they appear; c.names: when each of ROLL is read; c.seven: the unnamed; c.others: all but Rouse.
  roll(g, u, c) {
    rect(g, '#16121a', -200, -400, 1500, 2600);
    glowAt(g, 540, 560, 700, '90,60,60', 0.35);
    const t0 = c.count ?? -9, names = c.names || [], seven = c.seven ?? 1e9, others = c.others ?? 1e9;
    const place = (i) => [150 + (i % 10) * 87 + (i >= 10 ? 43 : 0), i < 10 ? 440 : 628];
    let named = 0;
    for (let i = 0; i < 19; i++) {
      const [x, y] = place(i), appear = smooth((u - t0 - i * 0.07) / 0.3), n = ROLL_AT.indexOf(i);
      if (appear <= 0) continue;
      const read = n >= 0 && names[n] !== undefined ? smooth((u - names[n]) / 0.35) : 0, boy = n === 10, H = boy ? 118 : 160;
      const hop = read > 0 && read < 1 ? 0.06 * Math.sin(Math.PI * read) : 0;
      const pose = { ...STAND, yaw: 20 - (i % 5) * 9, air: hop };
      const pulse = n < 0 && u > seven ? 0.35 + 0.25 * Math.sin((u - seven) * 3 + i) : 0;
      const dim = n === 11 && u > others ? 0.45 * smooth((u - others) / 0.5) : 0;
      stick(g, x, y, H, pose, pulse ? `rgb(${74 + 90 * pulse | 0},${70 + 86 * pulse | 0},${80 + 90 * pulse | 0})` : '#4a4650', { alpha: appear * (1 - read) });
      if (read > 0) { fig(g, x, y, H, pose, ROLL[n][2], { alpha: read * (1 - dim) }); named++; }
    }
    // The list, as it is read.
    names.forEach((t, n) => {
      const k = smooth((u - t) / 0.3); if (k <= 0) return;
      const slot = n === 11 ? 0 : n + 1, x = slot < 6 ? 104 : 556, y = 722 + (slot % 6) * 74, fresh = u - t < 1.2 && n !== 11;
      g.globalAlpha = k * (n === 11 && u > others ? 0.55 : 1);
      label(g, ROLL[n][0], x, y, 37, fresh ? '#ffd23f' : '#f6efe2', 800);
      if (ROLL[n][1]) label(g, ROLL[n][1], x, y + 30, 24, '#c8c0b6', 600);
      g.globalAlpha = 1;
    });
    if (u > t0 + 0.4) { g.globalAlpha = smooth((u - t0 - 0.4) / 0.4); label(g, '19', 540, 222, 130, '#ffd23f', 900, 'center'); label(g, 'died of the fire', 540, 264, 34, '#f6efe2', 700, 'center'); g.globalAlpha = 1; }
  },

  // Rouse is carried in to the shanty and laid on a workman's bed. Also used, at night outside, for the last line.
  carried(g, u) {
    shanty(g, u);
    bed(g, 360, 880);
    rect(g, '#120c0a', 0, 560, 150, 530);   // the open door
    carry(g, u, 0, 620, 4.0);
  },
  // The two men who carried him out from the fire.
  gentlemen(g, u, c) {
    nightFireBg(g, u, 0);
    const [head, feet] = carry(g, u, 20, 1400, 99, 0.7);
    nightFireFg(g, u, 0);
    for (const [x, name, t] of [[feet, 'Uriah Smith', c.smith], [head, 'E. N. Wheeler', c.wheeler]]) {
      if (t === undefined || u < t) continue;
      g.globalAlpha = clamp01((u - t) / 0.35); label(g, name, x, GY - 470, 46, '#f4e6c8', 800, 'center'); g.globalAlpha = 1;
    }
  },
  // The two of them afterwards, by day: named, and a hundred dollars each.
  named(g, u, c) {
    dayBg(g);
    const H = 430, shake = clamp01((u - (c.shake ?? 1.2)) / 0.5), pump = shake * 10 * Math.sin(u * 7), mid = [540, GY - 0.52 * H + pump];
    const men = [[410, 1, 'work2', 'Uriah Smith', 5], [670, -1, 'work1', 'E. N. Wheeler', 6]];
    for (const [x, dir, who, name, seed] of men) {
      let p = face(talk(u, seed, { ...STAND, lean: 4 }, 0.5), dir);
      if (shake > 0) p = mix(p, reach(p, 'R', mid, x, GY, H), shake);
      fig(g, x, GY, H, p, who);
      const a = clamp01((u - (c.names ?? 0.3)) / 0.4);
      g.globalAlpha = a; label(g, name, x + dir * -60, GY - H - 50, 46, '#1c1410', 800, 'center');
      label(g, '$100', x + dir * -60, GY - H - 110, 84, '#7a4a08', 900, 'center'); g.globalAlpha = 1;
    }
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
    const x = 140 + u * 70, ph = steps(u * 70, 410);
    // Wheelchair and the person in it, pushed by a carer.
    const wx = x + 230;
    ell(g, '#2a2a2e', wx, GY - 50, 50, 50); ell(g, '#d8d4cc', wx, GY - 50, 38, 38); ell(g, '#2a2a2e', wx + 90, GY - 18, 18, 18);
    rect(g, '#3a3a40', wx - 20, GY - 120, 120, 12); rect(g, '#3a3a40', wx - 26, GY - 250, 12, 140);
    fig(g, 0, 0, 330, { ...SIT, lean: -4, armR: [40, 8, 50], armL: [36, 8, 50] }, 'elder', { hipAt: [wx + 20, GY - 130] });
    let p = walk(ph, 12);
    p = reach(p, 'R', [wx - 22, GY - 240], x, GY, 410); p = reach(p, 'L', [wx - 18, GY - 236], x, GY, 410);
    fig(g, x, GY, 410, p, 'carer');
    // A child kicks a ball and runs after it.
    const cx = 380 + u * 250;
    fig(g, cx, GY, 240, run(steps(u * 250, 240, 1.0), 1.0), 'child');
    const bt = (u % 2.6), bx = cx + 110 + 40 * Math.sin(u * 2.4), by = GY - 18 - Math.abs(Math.sin(bt * 3)) * 80 * Math.exp(-bt);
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
function carry(g, u, x0, x1, tEnd, speed = 1, who = 'rouse', blanket = null, lift = 1) {
  const H = 400, dur = Math.min(tEnd - 0.8, (x1 - x0) / (170 * speed));
  const k = clamp01(u / dur), mid = lerp(x0, x1, k), lower = smooth((u - dur) / 0.8);
  const walking = k < 1;
  const rh = [mid, lerp(GY - 30, lerp(890, 935, lower), lift)];
  const R = fig(g, 0, 0, 380, { ...LIE, yaw: -90, legR: [6, 6, 14], legL: [10, 6, 20], armR: [24, 8, 10], armL: [30, 8, 10] }, who, { hipAt: rh, rot: 90, measure: true });
  const knees = [lerp(R.hip[0], (R.footR[0] + R.footL[0]) / 2, 0.55), lerp(R.hip[1], (R.footR[1] + R.footL[1]) / 2, 0.55) + 10];
  const shoulders = [R.neck[0] - 20, R.neck[1] + 14];
  const men = [[shoulders[0] + 110, 'work1', 0, shoulders], [knees[0] - 120, 'work2', 0.5, knees]];
  for (const [x, who, ph, grip] of men.slice(1)) drawCarrier(x, who, ph, grip);
  fig(g, 0, 0, 380, { ...LIE, yaw: -90, legR: [6, 6, 14], legL: [10, 6, 20], armR: [24, 8, 10], armL: [30, 8, 10] }, who, { hipAt: rh, rot: 90 });
  if (blanket) { g.fillStyle = blanket; g.beginPath(); g.moveTo(shoulders[0] + 24, shoulders[1] - 34); g.lineTo(knees[0] - 30, knees[1] - 40); g.quadraticCurveTo(knees[0] - 20, knees[1] + 60, lerp(knees[0], shoulders[0], 0.5), knees[1] + 44); g.quadraticCurveTo(shoulders[0] + 30, shoulders[1] + 50, shoulders[0] + 24, shoulders[1] - 34); g.fill(); }
  for (const [x, who, ph, grip] of men.slice(0, 1)) drawCarrier(x, who, ph, grip);
  return men.map((m) => m[0]);
  function drawCarrier(x, who, ph, grip) {
    let p = walking ? walk(steps(Math.max(0, u) * 170 * speed, H) + ph, 8) : { ...STAND, lean: lerp(8, 30, lower) };
    p = reach(p, 'R', grip, x, GY, H); p = reach(p, 'L', [grip[0] - 10, grip[1] + 4], x, GY, H);
    fig(g, x, GY, H, p, who);
  }
}
export const GAIT = { walk, run, steps, WALK, RUN, wield, crouch, digAt };
