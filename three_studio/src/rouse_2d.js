// Flat 2D scenes for the long Rouse film: the people. Stick figures with clothes, in simple painted rooms and
// landscapes, acting out what the narration says. Each scene is a pure function of its own clock u (seconds into the
// shot) and draws the whole frame; captions and cards go on top. Frame is 1080 x 1920; subjects stay above the caption
// line at 68% (y 1306). In a wide frame each scene is seen through its own window (LANDVIEW): X0..X1 is what shows, the
// backdrops run to those edges, and `land` switches on the extra dressing and the longer entrances that the width needs.
// The figure, the motion kit and every action that has an entry in the dictionary come from stickbook (the submodule
// at three_studio/stickbook): a scene places an action with act() and paints the place around it. Motion that has no
// entry there yet (running, walking, sitting, wading) is still posed here from the same kit.
import { stick, reach, clamp01, smooth, lerp, TAU, STAND, SIT, LIE, mix, keyed, face, WALK, RUN, RUN_V, steps, frac, ramp, coast, legTo,
  footAt, walk, run, talk, hipUp, fig as figure, rect, ell, poly, seg, rollBarrel, table, chair, tool, wield, crouch, drawShovel, DIG, digAt,
  arc } from '../stickbook/src/kit.js';
import { play, GY } from '../stickbook/src/play.js';
import { ACTIONS } from '../stickbook/actions/index.js';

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
// ---- Entrances and starts (CLAUDE.md). Nobody appears inside the frame: a figure is there from the first frame of its
// cut or comes in over an edge. And a cut never opens on a figure in the rest pose, or on the first frames of an action
// that starts from it: the cut comes in with the motion under way. Every figure drawn is noted in canvas pixels;
// draw2d compares each frame with the one before and reports through console.error, which `node check.cjs` collects.
let NOW = 0, FRAME = [], LAST = null;
const TOLD = new Set(), tell = (msg) => { if (!TOLD.has(msg)) { TOLD.add(msg); console.error(msg); } };
const near = (pose, keys) => keys.every((k) => (pose[k] || STAND[k]).every((v, i) => Math.abs(v - STAND[k][i]) < 4));
const REST = (pose) => near(pose, ['armR', 'armL', 'legR', 'legL']) && Math.abs(pose.lean || 0) < 4 && !pose.air;
const UPRIGHT = (pose) => near(pose, ['legR', 'legL']) && Math.abs(pose.lean || 0) < 8 && !pose.air;   // standing on straight legs
const seen = (g, hip, H, who, rest, upright, sig) => {
  if (!g || !hip) return;
  const m = g.getTransform(), k = Math.hypot(m.a, m.b);
  FRAME.push({ x: m.a * hip[0] + m.c * hip[1] + m.e, y: m.b * hip[0] + m.d * hip[1] + m.f, H: H * k, who: String(who), rest, upright, sig });
};
function entrances(name, u, W, H) {
  const now = FRAME; FRAME = [];
  // In the frame: enough of the figure to be seen. Whoever comes in over an edge was drawn outside it the frame before.
  const inside = (f) => Math.min(f.x + 0.2 * f.H, W) - Math.max(f.x - 0.2 * f.H, 0) > 0.15 * f.H && Math.min(f.y + 0.45 * f.H, H) - Math.max(f.y - 0.5 * f.H, 0) > 0.3 * f.H;
  const cont = LAST && LAST.name === name && u > LAST.u && u - LAST.u < 0.25;
  if (!cont) for (const f of now) f.stood = u < 0.12 && f.upright === true && inside(f);
  if (u < 0.12) for (const f of now) if (f.rest && inside(f)) tell(`start error: ${name}: the cut opens on ${f.rest} (cut in with the motion under way)`);
  if (cont) {
    const old = LAST.figs.slice();
    for (const f of now) {   // each figure is the nearest one of the same look in the frame before, or it is new
      let best = -1, bd = Math.max(0.9 * f.H, 110);
      old.forEach((o, i) => { const d = Math.hypot(o.x - f.x, o.y - f.y); if (o.who === f.who && d < bd) { bd = d; best = i; } });
      if (best >= 0) {
        f.stood = old[best].stood && !(u < 0.25 && Math.abs(f.sig - old[best].sig) > 1);   // already moving at the cut
        old.splice(best, 1);
        if (f.stood && u < 1 && f.upright === false) { f.stood = false; tell(`start error: ${name}: a figure (${f.who}) stands at the cut and only starts to move ${u.toFixed(1)} s in (cut in with the motion under way)`); }
      } else if (inside(f)) tell(`entrance error: ${name}: a figure (${f.who}) appears inside the frame ${u.toFixed(1)} s into the cut, at ${Math.round(f.x)},${Math.round(f.y)} px`);
    }
  }
  LAST = { name, u, figs: now };
}
const fig = (g, x, y, H, pose, who, opts) => {
  const j = figure(g, x, y, H, pose, LOOK[who], opts);
  if (g && !(opts && opts.measure)) seen(g, j && j.hip, H, who, REST(pose) && 'a figure in the rest pose', UPRIGHT(pose), ['armR', 'armL', 'legR', 'legL'].reduce((a, k) => a + (pose[k] || STAND[k]).reduce((b, v) => b + v, 0), (pose.lean || 0) + (pose.yaw || 0)));
  return j;
};
// A stickbook action, placed: t seconds into it, anchor at (x, y), main figure H tall, dressed as `who` (one name per actor).
const act = (g, name, t, who, at = {}) => {
  const a = ACTIONS[name], out = play(g, a, t, { ...at, looks: [].concat(who).map((w) => LOOK[w]) });
  if (a.actors === 1) seen(g, out.hip, at.H || a.film.H, [].concat(who)[0], !a.loop && !at.from && t < 0.1 && `the first frame of '${name}'`);
  return out;
};
// A man shovelling at (x, y), facing dir, throwing to the screen point `to`: shovel_dig, with `to` put into its own coordinates.
const shovel = (g, t, who, x, y, H, dir, load, to) => act(g, 'shovel_dig', t, who,
  { x, y, H, mirror: dir < 0, load, to: [290 + (to[0] - x) / (dir * H / 420), GY + (to[1] - y) / (H / 420)] });
const at = (who, H, hip) => (g, pose, extra = {}) => fig(g, 0, 0, H, pose, who, { hipAt: hip, ...extra });
// Contact: a hand on a thing is posed backwards from the thing. hold() solves the arm from the contact point on the
// object and reports, once per scene, when the arm cannot get there; the pose or the object then has to change until
// it can. Every hand that touches something goes through this (or through an action that does the same).
let SCENE = '';
const MISSED = new Map();
const hold = (pose, side, target, x, y, H, opts = {}) => {
  const p = reach(pose, side, target, x, y, H, opts), h = stick(null, x, y, H, p, '#000', { ...opts, measure: true })[side === 'R' ? 'handR' : 'handL'];
  const miss = Math.hypot(h[0] - target[0], h[1] - target[1]);
  if (miss > 0.03 * H && miss > (MISSED.get(SCENE) || 0) + 8) { MISSED.set(SCENE, miss); console.error(`contact error: ${SCENE}: hand ${side} ${Math.round(miss)} px off its object at ${Math.round(target[0])},${Math.round(target[1])} (figure ${Math.round(H)} px at ${Math.round(opts.hipAt ? opts.hipAt[0] : x)})`); }
  return p;
};
// A man rolling a barrel along the ground on its side, at v px/s for a 420 px man: bent right over it with both hands on its back
// upper quarter. The barrel is barrel-sized (a third of his height across) so that his hands can get to it.
function pushBarrel(g, tt, who, x0, H, v = 260, y = GY) {
  const d = tt * v * H / 420, x = x0 + d, r = 0.17 * H, bx = x + 0.4 * H, cy = y + 6 - r, on = (a) => [bx + r * Math.cos(a), cy + r * Math.sin(a)];
  rollBarrel(g, bx, y + 6, r, d / r);
  let p = { ...walk(steps(d, H), 60), armR: [80, 8, 10], armL: [74, 8, 10] };
  p = hold(hold(p, 'R', on(-1.9), x, y, H), 'L', on(-2.25), x, y, H);
  return fig(g, x, y, H, p, who);
}

// ---- Painting.
// How far the picture reaches to either side, in scene coordinates: the portrait frame's own width, or as far as a
// landscape view shows (set by draw2d). Skies, hills, floors and walls are painted from X0 to X1.
let X0 = 0, X1 = 1080;
const band = (g, col, y, h) => rect(g, col, X0, y, X1 - X0, h);
const wash = (g, col) => { g.fillStyle = col; g.fillRect(X0 - 200, -400, X1 - X0 + 400, 2600); };
// Where a figure comes in from or goes out to: just off the portrait frame (the x given), or just off the wide one.
const offR = (x) => land ? X1 + 170 : x, offL = (x) => land ? X0 - 170 : x;
const from = (start, step) => start + step * Math.ceil((X0 - start) / step);   // the first of a row of things spaced `step` apart that is in the picture
function rng(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
function vgrad(g, stops, y0, y1, x = X0, w = X1 - X0) {
  const gr = g.createLinearGradient(0, y0, 0, y1);
  stops.forEach((c, i) => gr.addColorStop(i / (stops.length - 1), c));
  g.fillStyle = gr; g.fillRect(x, y0, w, y1 - y0);
}
function glowAt(g, x, y, r, rgb, a = 0.5) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r);
}
// The last hill painted, as its height at x: pines() plants on it, so that no tree stands in the sky above the ridge.
let RIDGE = null;
function hills(g, y, amp, col, seed, off = 0) {
  RIDGE = (x) => y - amp * (0.6 * Math.sin((x + off) / 170 + seed) + 0.4 * Math.sin((x + off) / 61 + seed * 2));
  g.fillStyle = col; g.beginPath(); g.moveTo(X0, 1920);
  for (let x = from(0, 30) - 30; x <= X1 + 30; x += 30) g.lineTo(x, RIDGE(x));
  g.lineTo(X1 + 30, 1920); g.fill();
}
function pines(g, n, y0, y1, h0, h1, col, seed, off = 0) {
  // The same n trees every 1400 across, a different stand in each stretch, so a wide view and a long scroll never run out.
  for (let k = Math.floor((X0 + off - 160) / 1400); k <= Math.floor((X1 + off + 160) / 1400); k++) {
    const r = rng(seed + ((k % 89) + 89) % 89 * 131);
    for (let i = 0; i < n; i++) {
      const x = r() * 1400 - 160 + k * 1400 - off, yr = lerp(y0, y1, r()), h = lerp(h0, h1, r());
      const y = RIDGE ? Math.max(yr, RIDGE(x - h * 0.28), RIDGE(x + h * 0.28)) + 4 : yr;   // its whole foot on the hillside
      poly(g, col, [[x, y - h], [x - h * 0.28, y], [x + h * 0.28, y]]);
    }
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
function room(g, wall, floor, seams = 0) {
  band(g, wall, 0, GY); band(g, floor, GY, 830);
  if (seams) for (let x = from(20, seams); x < X1; x += seams) rect(g, 'rgba(0,0,0,0.12)', x, 0, 4, GY);
  band(g, 'rgba(0,0,0,0.25)', GY - 14, 14);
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

// ---- Settings shared by several scenes.

// The well being buried: a mound over it, the flame as high as `level` lets it be, smoke; out: 0..1, steam at the end.
function burial(g, u, level, out = 0) {
  vgrad(g, ['#6a6a70', '#a8a098'], 0, 1040);
  hills(g, 960, 40, '#5a5a52', 5); pines(g, 30, 930, 990, 60, 130, '#3a3a34', 4);
  band(g, '#4a3a28', 1040, 880);
  for (let k = 0; k < 8; k++) { const a = ((u * 0.4 + k / 8) % 1); ell(g, `rgba(${out > 0 ? '190,190,190' : '50,46,50'},${0.55 * (1 - a) * (0.3 + level + out * 0.5)})`, 420 + 60 * Math.sin(k * 2 + u) + a * 120, 880 - a * 700, 60 + a * 110, 44 + a * 80); }
  if (level > 0.02) { fire(g, 420, 1000, 0.62 * level, u); g.globalCompositeOperation = 'lighter'; glowAt(g, 420, 900, 500 * level + 100, '255,120,40', 0.3 * level); g.globalCompositeOperation = 'source-over'; }
  for (const [x, h, lean] of [[390, 250, 0.1], [455, 190, -0.16]]) { g.save(); g.translate(x, 1040); g.rotate(lean); rect(g, '#16100e', -8, -h, 16, h); g.restore(); }   // what is left of the derrick
  const m = 1.25 - 0.5 * level;
  ell(g, '#3a2c1e', 420, 1066, 250 * m, 130 * m); band(g, '#4a3a28', 1066, 60);
}
function label(g, s, x, y, px, col, weight = 700, align = 'left') {
  g.font = `${weight} ${px}px Montserrat, sans-serif`; g.textAlign = align; g.textBaseline = 'alphabetic'; g.fillStyle = col; g.fillText(s, x, y);
}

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
  pines(g, 26, 900, 960, 60, 130, '#160c10', 7, -scroll * 0.1);
  g.globalCompositeOperation = 'lighter'; glowAt(g, fx, 800, 1100, '255,120,40', 0.5 + 0.08 * Math.sin(u * 11) + 0.05 * Math.sin(u * 23)); g.globalCompositeOperation = 'source-over';
  burningYard(g, fx, u);
  fire(g, fx, 1065, 1, u);
  derrick(g, fx, 1045, 400, '#120a0a', 9);
  drops(g, fx, 420, u);
  vgrad(g, ['#4a2416', '#1a100c'], 1050, 1920);
  const r = rng(31), gs = scroll + groundAt;
  for (let i = 0; i < 30; i++) { const x = ((r() * 2400 - gs) % 2400 + 2400) % 2400 + Math.min(-300, X0 - 100); ell(g, '#120a08', x, 1080 + r() * 60, 40 + r() * 90, 6 + r() * 8); }
  // The ground itself is burning: oil alight in pools, passing at the runner's speed.
  for (let i = 0; i < 9; i++) { const x = ((r() * 3200 - gs) % 3200 + 3200) % 3200 + Math.min(-400, X0 - 150), w = 90 + r() * 160; ell(g, '#2a0e08', x, 1072, w * 0.7, 9); blaze(g, x, 1074, w, 70 + r() * 120, u, 20 + i, 4); }
  for (let i = 0; i < 60; i++) { const y = 200 + ((r() * 860 - u * 90) % 860 + 860) % 860, x = fx - 300 + r() * 1100 + 60 * Math.sin(u + i); g.fillStyle = `rgba(255,${150 + r() * 80 | 0},60,${0.4 + r() * 0.6})`; g.fillRect(x, y, 3 + r() * 5, 3 + r() * 5); }
}
// Fire nearer than the figures, and the light on everything.
function nightFireFg(g, u, scroll = 0, groundAt = 0) {
  const r = rng(53), gs = (scroll + groundAt) * 1.35;
  for (let i = 0; i < 5; i++) { const x = ((r() * 3600 - gs) % 3600 + 3600) % 3600 + Math.min(-500, X0 - 200), w = 160 + r() * 200; ell(g, '#1a0806', x, 1262, w * 0.8, 14); blaze(g, x, 1266, w, 130 + r() * 130, u, 40 + i, 4); }
  wash(g, `rgba(255,110,30,${0.07 + 0.03 * Math.sin(u * 13) + 0.02 * Math.sin(u * 29)})`);
}
// The same fire from a hundred yards off: the yard small across the flat, and the view closing on it.
// lit: 0 before it goes up, 1 after. k: how far in the view has come (0 the whole flat, 1 the yard filling the frame).
const FAR = { x: 700, y: 1040, s: 0.3 };
function farFire(g, u, lit, k, burst = 0, people = null) {
  const z = lerp(1, 2.7, k), wx = lerp(FAR.x, 540, k), wy = lerp(FAR.y, 1085, k), on = lit > 0, x0 = X0, x1 = X1;
  vgrad(g, on ? ['#1a0e14', '#5a2014', '#c0481c'] : ['#2a2440', '#6a4a4a', '#b8845a'], 0, 1100);
  g.save(); g.translate(wx, wy); g.scale(z, z); g.translate(-FAR.x, -FAR.y);
  X0 = FAR.x + (x0 - wx) / z; X1 = FAR.x + (x1 - wx) / z;
  const yard = () => { g.save(); g.translate(FAR.x, FAR.y); g.scale(FAR.s, FAR.s); g.translate(-FAR.x, -1065); };
  if (on) { yard(); smokeColumn(g, FAR.x, 700, u, lit); g.restore(); }
  hills(g, 1004, 34, on ? '#22121a' : '#2a2230', 8); pines(g, 44, 992, 1024, 26, 64, on ? '#160c10' : '#1a1620', 9);
  if (on) { g.globalCompositeOperation = 'lighter'; glowAt(g, FAR.x, FAR.y - 70, 380 + 300 * burst, '255,120,40', 0.5 * lit + 0.4 * burst + 0.06 * Math.sin(u * 11)); g.globalCompositeOperation = 'source-over'; }
  vgrad(g, on ? ['#4a2416', '#1a100c'] : ['#4a3e2c', '#241e18'], 1030, 2600);
  yard();
  const dark = on ? '#120a0a' : '#16101a';
  if (on) { burningYard(g, FAR.x, u); fire(g, FAR.x, 1065, lit, u); }
  else {   // standing, and the well flowing over the top of its derrick
    rect(g, dark, FAR.x + 300, 960, 170, 100); rect(g, dark, FAR.x + 500, 985, 120, 75); derrick(g, FAR.x + 760, 1050, 330, dark, 8);
    poly(g, dark, [[FAR.x - 470, 1060], [FAR.x - 470, 940], [FAR.x - 380, 880], [FAR.x - 290, 940], [FAR.x - 290, 1060]]);
    for (let i = 0; i < 4; i++) ell(g, dark, FAR.x - 190 + i * 34, 1040, 16, 22);
    tongue(g, '#0e0a10', FAR.x, 1045, 70, 640 + 30 * Math.sin(u * 9), 30 * Math.sin(u * 5));
  }
  derrick(g, FAR.x, 1045, 400, dark, 9);
  if (people) people();
  if (on) drops(g, FAR.x, 420, u);
  g.restore(); g.restore();
  X0 = x0; X1 = x1;
}
// A figure on fire: the sheet of flame behind and above it, the figure, and the fire on its clothes. k: how far the fire has died.
function aflame(g, u, seed, H, pose, who, opts, dir, k = 0) {
  const m = fig(null, 0, 0, H, pose, who, { ...opts, measure: true }), f = 1 - k;
  if (f > 0.02) blaze(g, m.neck[0] - dir * 0.16 * H, m.hip[1] + 0.12 * H, 0.5 * H * f, 1.5 * H * f, u * 1.4 + seed, seed, 3);
  const j = fig(g, 0, 0, H, pose, who, opts);
  if (f > 0.02) blaze(g, m.hip[0] - dir * 0.04 * H, m.hip[1] + 0.05 * H, 0.22 * H * f, 0.42 * H * f, u * 1.4 + seed + 5, seed + 5, 3);
  return j;
}
function dayBg(g, sky = ['#8fb6d4', '#cfe0e8'], ground = '#6e6038', seed = 3) {
  vgrad(g, sky, 0, 1000);
  hills(g, 900, 60, '#6a8a6a', seed); pines(g, 40, 860, 960, 60, 140, '#3a5a36', seed + 1);
  hills(g, 990, 20, '#5a7a48', seed + 2);
  band(g, ground, 1040, 880); vgrad(g, [ground, '#3e3420'], 1040, 1920);
}
function shanty(g, u, out = 1) {   // the workman's shanty: board walls, a window full of fire, a lamp on a crate
  room(g, '#6a4a2c', '#2e2016', 54);
  const b = 0.8 + 0.2 * Math.sin(u * 7) * Math.sin(u * 13.7 + 1);
  windowAt(g, 610, 420, 220, 260, `rgb(${255 * b | 0},${110 * b | 0},${30 * b | 0})`);
  glowAt(g, 720, 550, 420, '255,110,30', 0.22 * b);
  rect(g, '#4a3220', 940, 960, 120, 130);
  oilLamp(g, 1000, 960, u);
  for (let i = 0; i < 3; i++) rect(g, '#2a1a10', 90 + i * 40, 560, 12, 160);   // tools on pegs
  if (land) { rect(g, '#120c0a', -270, 560, 170, 530); rect(g, '#3a2818', 1150, 700, 230, 12); for (const [x, w, h] of [[1170, 40, 60], [1230, 30, 44], [1290, 50, 70]]) rect(g, '#2a2420', x, 700 - h, w, h); }   // the door; a shelf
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
  rect(g, '#efe4c8', x - 190, 915, 110, 10);
  const pen = [x - 118 + 20 * Math.sin(u * 4) * writing, 912 + 3 * Math.sin(u * 13) * writing];
  chair(g, x, GY, -1);
  let p = face({ ...SIT, lean: 24 }, -1);
  p = hold(p, 'R', pen, 0, 0, H, { hipAt: hip });
  const j = fig(g, 0, 0, H, p, look, { hipAt: hip });
  seg(g, '#1a1414', 4, j.handR, [j.handR[0] + 12, j.handR[1] - 26]);
  return j;
}

// ---- The scenes. Each draws a full frame at shot time u (seconds); c holds film cue times relative to the shot.
export const SCENES = {
  // A shop: lamp oil sold by the gallon. The shopkeeper pours, the customer pays and goes.
  shop(g, u) {
    room(g, '#6a4a30', '#3a2818', 0);
    const sw = land ? X1 - 80 : 900;   // the shelves and the counter run on along the wall in the wide frame
    if (land) { rect(g, '#2a1a10', -160, 500, 190, 590); rect(g, '#4a3220', -146, 514, 162, 576); ell(g, '#b8862e', -10, 820, 9, 9); }   // the street door
    for (let s = 0; s < 3; s++) { rect(g, '#3a2414', 80, 560 + s * 130, sw, 14); for (let i = 0; i < (land ? Math.floor(sw / 80) : 11); i++) rect(g, ['#8a8a90', '#5a3a2a', '#7a6a4a'][(i + s) % 3], 100 + i * 80, 500 + s * 130, 50, 60); }
    windowAt(g, 120, 160, 260, 280, '#d8e0d0');
    // The shopkeeper behind the counter pours from a measure into the customer's jug.
    const tilt = smooth((u + 0.3) / 0.6) * (1 - smooth((u - 3.0) / 0.5));   // the pour is under way when the cut comes
    const jug = [575, 900];
    const sk = keyed(Math.max(u, 0.6), [[0, { ...STAND, yaw: -90, lean: 6, armR: [30, 8, 60] }], [0.6, { ...STAND, yaw: -90, lean: 14, armR: [80, 8, 20] }], [3.0, { ...STAND, yaw: -90, lean: 14, armR: [80, 8, 20] }], [3.5, { ...STAND, yaw: -90, lean: 6, armR: [30, 8, 60] }]], 0.5);
    const sj = fig(g, 800, GY, 420, sk, 'shop');
    g.save(); g.translate(sj.handR[0], sj.handR[1]); g.rotate(-1.4 * tilt); rect(g, '#8a8a90', -70, -20, 60, 80); rect(g, '#6a6a70', -14, -10, 14, 40); g.restore();
    const lip = [sj.handR[0] - 70 * Math.cos(1.4 * tilt) - 20 * Math.sin(1.4 * tilt), sj.handR[1] + 70 * Math.sin(1.4 * tilt) - 20 * Math.cos(1.4 * tilt)];
    if (tilt > 0.7) seg(g, '#3a2a12', 7, lip, [jug[0], jug[1] - 70]);
    rect(g, '#5a3a22', 480, 900, land ? X1 - 480 : 560, 190); rect(g, '#6a4628', 470, 888, land ? X1 - 470 : 580, 18);   // counter
    // The customer: waits, pays, takes the jug and walks out.
    const turn = smooth((u - 5.9) / 0.4), walkT = Math.max(0, u - 6.2), x = 440 - walkT * 170;
    const waits = { ...talk(u, 5, { ...STAND, lean: 5 }, 0.5), armL: [24, 10, 96] };   // waiting: a word with the shopkeeper, one hand at his lapel
    let c = keyed(u, [[0, waits], [4.0, waits], [4.4, { ...STAND, lean: 28 }], [5.9, { ...STAND, lean: 28 }]]);
    c = turn > 0.5 ? face(walk(steps(walkT * 170, 410)), -1) : { ...c, yaw: lerp(90, 60, turn * 2) };
    const coin = u > 4.2 && u < 5.6;
    if (u > 4.4 && u < 5.3) c = hold(c, 'L', [556, 880], x, GY, 410);
    const holdJug = u > 5.6;
    if (holdJug && turn <= 0.5) c = hold(c, 'R', [jug[0], jug[1] - 20], x, GY, 410);
    const cj = fig(g, x, GY, 410, c, 'gent2');
    if (coin && u < 5.0) ell(g, '#e8c04a', cj.handL[0], cj.handL[1], 9, 9);
    if (u >= 5.0) ell(g, '#e8c04a', 556, 884, 9, 4);   // the coin stays on the counter
    const jp = holdJug ? [cj.handR[0], cj.handR[1] + 20] : jug;
    rect(g, '#7a4a26', jp[0] - 34, jp[1] - 70, 68, 70); rect(g, '#5a3418', jp[0] - 14, jp[1] - 86, 28, 18);
  },

  // Drake's well: oil lifted with a kitchen hand pump into a tub.
  pump(g, u) {
    dayBg(g);
    if (land) {   // the engine house, and the first barrels
      rect(g, '#6a4e30', 1170, 800, 300, 262); poly(g, '#4a3420', [[1140, 800], [1320, 700], [1500, 800]]); rect(g, '#2a1c12', 1280, 900, 80, 162);
      for (let x = 1216; x < 1470; x += 46) rect(g, 'rgba(0,0,0,0.12)', x, 800, 3, 262);
      for (const [x, r] of [[-190, 42], [-95, 46], [-142, 40]]) barrel(g, x, 1068, r);
    }
    derrick(g, 250, 1060, 700, '#5a4026', 12);
    rect(g, '#5d4329', 0, 1040, 140, 60);
    rect(g, '#4a3420', 470, 1010, 120, 80); ell(g, '#1a120a', 530, 1012, 56, 10);
    seg(g, '#33261a', 12, [588, 1000], [580, 1000]);
    if (Math.cos(TAU * 0.75 * u) < 0) seg(g, '#1a120a', 8, [584, 1000], [560, 1010]);
    act(g, 'pump_lever', u, 'work1', { x: 900 });
    act(g, 'talk', u, 'work2', { x: 320, H: 400, seed: 2, amount: 0.6 });
  },

  // The writer who checked the arithmetic: works it out, stops, shrugs at the total.
  writer(g, u) {
    room(g, '#4e3e2e', '#2a2018', 0);
    windowAt(g, 640, land ? 500 : 300, 240, land ? 250 : 300, '#1a2238');
    if (land) {   // his books, and his coat by the door
      rect(g, '#2e2016', -170, 540, 220, 550);
      for (let k = 0; k < 4; k++) { rect(g, '#1c140e', -156, 556 + k * 132, 192, 112); for (let i = 0; i < 9; i++) rect(g, ['#6a2e24', '#2e4a5a', '#6a5a2e', '#3a3a40'][(i * 3 + k) % 4], -150 + i * 20, 578 + k * 132 + (i % 3) * 6, 15, 90 - (i % 3) * 6); }
      seg(g, '#2a1a10', 12, [1120, GY], [1120, 600]); seg(g, '#2a1a10', 10, [1080, GY], [1160, GY]);
      poly(g, '#1e1e26', [[1120, 640], [1070, 700], [1080, 900], [1155, 900], [1165, 700]]); ell(g, '#1e1e26', 1120, 606, 44, 12); rect(g, '#1e1e26', 1096, 566, 48, 40);
    }
    table(g, 620, 900, 520);
    rect(g, '#efe4c8', 400, 886, 220, 14); rect(g, '#d8cca8', 508, 884, 4, 16);
    oilLamp(g, 820, 900, u);
    const H = 400, hip = [330, GY - 0.27 * H];
    chair(g, 330, GY, 1);
    const writing = u < 3.8 || u > 7.6;
    let p = keyed(u, [[0, { ...SIT, lean: 28 }], [3.8, { ...SIT, lean: 28 }], [4.4, { ...SIT, lean: 4, curl: -6 }], [5.6, { ...SIT, lean: -6, armR: [40, 40, 100], armL: [40, 40, 100] }], [6.8, { ...SIT, lean: -6, armR: [40, 40, 100], armL: [40, 40, 100] }], [7.6, { ...SIT, lean: 28 }]]);
    if (writing) p = hold(p, 'R', [462 + 30 * Math.sin(u * 3), 882 + 3 * Math.sin(u * 17)], 0, 0, H, { hipAt: hip });
    else if (u < 5.2) { const m = stick(null, 0, 0, H, p, '#000', { measure: true, hipAt: hip }); p = hold(p, 'R', [m.head[0] + 22, m.head[1] + 32], 0, 0, H, { hipAt: hip }); }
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
    act(g, 'swing_maul', u, 'work1', { x: 640 });   // driving a stake: every blow lands on it and sends it further in
  },

  // A boiler: the fire under it is kept fed with coal.
  stoker(g, u) {
    room(g, '#3a2c24', '#1e1612', 0);
    rect(g, '#4a4a50', 520, 640, land ? X1 - 520 : 560, 280); ell(g, '#4a4a50', 520, 780, 70, 140);
    if (land) { for (let x = 700; x < X1; x += 190) rect(g, '#3e3e44', x, 640, 10, 280); poly(g, '#141012', [[X0, GY], [X0, 860], [-70, 930], [70, GY]]); rect(g, '#2a2018', 60, 950, 16, 140); }   // the boiler runs on; the coal bunker rect(g, '#2a2a2e', 760, 0, 70, 640);
    const fl = 0.8 + 0.2 * Math.sin(u * 9);
    rect(g, '#2a2a2e', 540, 930, 240, 160); rect(g, `rgb(255,${140 * fl | 0},40)`, 590, 960, 140, 90); glowAt(g, 660, 1000, 360, '255,120,40', 0.35 * fl);
    // The engine's flywheel turning beside it.
    const a = u * 2.2; ell(g, '#2a2a2e', 220, 620, 150, 150); ell(g, '#3a2c24', 220, 620, 124, 124);
    for (let k = 0; k < 6; k++) seg(g, '#2a2a2e', 14, [220, 620], [220 + 130 * Math.cos(a + (k * TAU) / 6), 620 + 130 * Math.sin(a + (k * TAU) / 6)]);
    act(g, 'shovel_dig', u, 'work4', { x: 290 });   // coal from the heap into the firebox
  },

  // 1860: a few small wells flowed on their own. Nobody was worried.
  worried(g, u) {
    dayBg(g, ['#9ab8d0', '#e0e4dc'], '#6a5a34', 9);
    if (land) {   // a tank, more barrels, another rig down the creek
      derrick(g, -130, 1010, 330, '#6a5238', 6);
      rect(g, '#5d4329', 1130, 900, 210, 172); for (const y of [930, 990, 1040]) rect(g, '#2a2420', 1126, y, 218, 8);
      barrel(g, 1010, GY + 4, 46); barrel(g, 1400, GY, 50);
    }
    derrick(g, 250, 1060, 560, '#5a4026', 10);
    rect(g, '#2a2a2e', 236, 1000, 28, 60);
    const bub = 10 * Math.sin(u * 6);
    ell(g, '#1a120a', 250, 1000 - bub * 0.3, 24, 12 + bub * 0.4); ell(g, '#1a120a', 330, 1070, 170, 22);
    for (let k = 0; k < 4; k++) { const q = arc((u + k * 0.4) % 1.6, 0, 1.6, [250, 990], [250 + (k - 1.5) * 50, 1060], 40); if (q) ell(g, '#1a120a', q[0], q[1], 6, 6); }
    barrel(g, 860, GY, 50);
    const laugh = u > 2.6 && u < 4.4;
    if (u < 2.4) act(g, 'point', u, 'work3', { x: 560 });
    else {
      let a = talk(u, 1, { ...STAND, yaw: -80 }, 0.8);
      if (laugh) a = { ...a, lean: -12 + 4 * Math.sin(u * 14), armR: [30, 30, 110], armL: [30, 30, 110] };
      fig(g, 560, GY, 410, a, 'work3');
    }
    let b = { ...STAND, yaw: -90, lean: -6, legR: [-10, 6, 4], legL: [14, 6, 4], armR: [20, 20, 110], armL: [20, 20, 110] };
    if (u > 4.6 && u < 5.6) b = { ...b, armR: [40, 40, 120], armL: [40, 40, 120], curl: 10 };
    fig(g, 760, GY, 400, b, 'gent2');
  },

  // Anthony's Hotel from the street at dusk: men on the porch with the news. c.runner: a workman comes running, shouting.
  hotelfront(g, u, c) {
    vgrad(g, ['#1a1830', '#5a3a4a', '#c8784a'], 0, 1040);
    hills(g, 950, 50, '#241c2a', 14); pines(g, 26, 940, 1000, 60, 130, '#1a1620', 15);
    band(g, '#2a2019', 1040, 880);
    if (land) { derrick(g, -300, 1030, 420, '#18121a', 6); rect(g, '#2a2018', 1290, 760, 300, 300); poly(g, '#1e1612', [[1265, 760], [1440, 660], [1615, 760]]); rect(g, '#e8a850', 1400, 860, 70, 90); }
    g.save(); g.translate(600, 1060); g.scale(1.6, 1.6); g.translate(-600, -1060);
    rect(g, '#5a4634', 300, 560, 600, 500); poly(g, '#3a2c20', [[270, 560], [600, 440], [930, 560]]);
    for (let y = 590; y < 1060; y += 34) rect(g, 'rgba(0,0,0,0.12)', 300, y, 600, 3);
    for (const x of [360, 500, 640, 780]) { rect(g, '#2a2018', x - 6, 606, 72, 102); rect(g, '#f0b458', x, 612, 60, 90); rect(g, '#2a2018', x + 27, 612, 6, 90); }
    for (const x of [350, 770]) { rect(g, '#2a2018', x - 6, 854, 92, 122); rect(g, '#f0b458', x, 860, 80, 110); rect(g, '#2a2018', x + 37, 860, 6, 110); }
    rect(g, '#1a120c', 555, 850, 90, 210); rect(g, '#e8a850', 563, 858, 74, 60);   // the door, a lit light over it
    rect(g, '#e8dcc0', 420, 722, 360, 52); label(g, "ANTHONY'S HOTEL", 600, 759, 30, '#2a2018', 900, 'center');
    rect(g, '#3a2c20', 270, 780, 660, 22); for (const x of [290, 480, 700, 890]) rect(g, '#3a2c20', x, 800, 16, 260);   // the porch
    rect(g, '#3a2c20', 270, 1052, 660, 14);
    g.restore();
    glowAt(g, 600, 840, 700, '240,170,80', 0.2);
    const H = 380;
    if (c.runner) {   // he runs up from the well side, stops at the porch and points back the way he came
      const v = RUN_V * H / 420, stop = 360, x0 = offL(-140), ta = 0.2 + (stop - x0) / v, d = Math.min(Math.max(0, u - 0.2) * v, stop - x0), turned = u > ta + 0.25;
      for (const [x, who, seed, dir] of [[760, 'gent1', 3, 1], [870, 'work3', 4, -1]]) fig(g, x, GY, H, talk(u, seed, { ...STAND, yaw: (turned ? -1 : dir) * 72, lean: turned ? 8 : 2 }, turned ? 0.3 : 0.8), who);
      if (u < ta) { const p = run(steps(d, H, RUN)); fig(g, 0, 0, H, p, 'work2', { hipAt: [x0 + d, GY - (p.air || 0) * H - hipUp(p, H)] }); }
      else fig(g, stop, GY, H, { ...STAND, yaw: 60, lean: 10, armL: [-70, 24, 0], armR: [140 + 22 * Math.sin(u * 10), 14, 26] }, 'work2');
    } else {   // the war news: a third man comes along the street with a paper
      const w = Math.min(u * 150, offR(1250) - 990), x = offR(1250) - w, there = w >= offR(1250) - 990;
      for (const [x2, who, seed, dir] of [[760, 'gent1', 3, 1], [870, 'work3', 4, there ? 1 : -1]]) fig(g, x2, GY, H, talk(u, seed, { ...STAND, yaw: dir * 72 }, 0.8), who);
      const j = fig(g, x, GY, H, there ? { ...STAND, yaw: -78, lean: 6, armR: [70 + 6 * Math.sin(u * 5), 10, 30] } : { ...face(walk(steps(w, H), 8), -1), armR: [50, 10, 50] }, 'gent2');
      g.save(); g.translate(j.handR[0], j.handR[1]); g.rotate(-0.25); rect(g, '#e8e2d0', -30, -44, 40, 54); rect(g, '#8a8478', -24, -36, 28, 3); rect(g, '#8a8478', -24, -28, 28, 3); g.restore();
    }
  },

  // After supper in the sitting room of the hotel: the war.
  argument(g, u, c) {
    if (c.focus && !land) { g.translate(540, 1000); g.scale(1.35, 1.35); g.translate(c.focus === 'rouse' ? -700 : -900, -1000); X1 = 1300; }
    room(g, '#7a5a3c', '#3a2618', 0);
    for (let x = from(40, 70); x < X1; x += 70) rect(g, 'rgba(0,0,0,0.07)', x, 0, 24, GY);
    windowAt(g, 760, land ? 470 : 300, 220, land ? 240 : 300, '#1a1e36');
    rect(g, '#3a2414', 120, land ? 500 : 380, 200, 150); rect(g, '#b8a888', 140, land ? 520 : 400, 160, 110);   // a picture
    const H = 390;
    // Standing man behind the table, then the table, then the seated men.
    const pound = (t) => Math.exp(-((u - t) ** 2) * 40);
    let s = talk(u, 4, { ...STAND, yaw: 30 }, 1);
    const hit = Math.max(pound(2.0), pound(4.6));
    s = { ...s, lean: s.lean + 14 * hit, armR: [lerp(s.armR[0], 70, hit), 10, lerp(s.armR[2], 10, hit)] };
    fig(g, 560, GY, H, s, 'gent1');
    // The wide frame holds all eight: two more pairs in their chairs, and Dimick by the wall.
    if (land) for (const [x, dir, who, seed, amt] of [[-200, 1, 'work3', 5, 0.7], [30, -1, 'gent2', 6, 0.4], [1030, 1, 'shop', 7, 0.5], [1250, -1, 'work4', 8, 0.8], [1400, -1, 'dimick', 9, 0.15]]) {
      chair(g, x, GY, dir);
      fig(g, 0, 0, H, talk(u, seed, face({ ...SIT, lean: 6 }, dir), amt), who, { hipAt: [x, GY - 0.27 * H] });
    }
    else { chair(g, 1030, GY, -1); fig(g, 0, 0, H, talk(u, 9, face({ ...SIT, lean: 6 }, -1), 0.15), 'dimick', { hipAt: [1030, GY - 0.27 * H] }); }
    table(g, 540, 930, 380);
    oilLamp(g, 470, 930, u);
    for (const [x, dir, who, seed, amt] of [[300, 1, 'gent3', 1, 0.9], [790, -1, 'rouse', 2, c.focus === 'rouse' ? 1 : 0.5]]) {
      chair(g, x, GY, dir);
      const p = talk(u, seed, face({ ...SIT, lean: 6 }, dir), amt);
      fig(g, 0, 0, H, p, who, { hipAt: [x, GY - 0.27 * H] });
    }
    if (c.focus) { const x = c.focus === 'rouse' ? 790 : land ? 1400 : 1030, y = GY - 0.27 * H - 0.62 * H + 6 * Math.sin(u * 3); poly(g, '#ffd23f', [[x - 16, y - 22], [x + 16, y - 22], [x, y]]); }   // which of them
  },

  // A schoolroom: c.who ('rouse' in Pennsylvania, 'dimick' in Milwaukee) teaching, c.place the name over it.
  school(g, u, c) {
    room(g, '#8a7458', '#4a3624', 90);
    windowAt(g, land ? -150 : 60, 380, 200, 260, '#b8d4e4');
    rect(g, '#2a1c12', 330, 360, 470, 300); rect(g, '#1e2a26', 344, 374, 442, 272);
    label(g, 'A  B  C', 565, 480, 76, '#e8e4d8', 700, 'center'); label(g, '1  2  3', 565, 590, 76, '#e8e4d8', 700, 'center');
    if (c.place) label(g, c.place, 565, 326, 44, '#f6efe2', 800, 'center');
    const H = 400, tap = 0.5 + 0.5 * Math.sin(u * 2.4), tip = [lerp(430, 700, smooth((u % 5.2) / 5.2)), 640];
    let t = talk(u, 3, { ...STAND, yaw: 60, lean: 4 }, 0.6);
    t = { ...t, armR: [lerp(118, 132, tap), 12, 14] };
    const j = fig(g, 200, GY, H, t, c.who || 'rouse');
    seg(g, '#c8a878', 5, j.handR, [j.handR[0] + 0.7 * (tip[0] - j.handR[0]) * 0.5 + 60, j.handR[1] - 70 - 20 * tap]);
    // The class, on its bench: one hand goes up, then another.
    rect(g, '#3a2a1c', 560, GY - 70, 470, 16); for (const x of [580, 1010]) rect(g, '#3a2a1c', x, GY - 70, 14, 70);
    for (const [i, x, who] of [[0, 640, 'boy'], [1, 790, 'boy'], [2, 940, 'boy']]) {
      const up = smooth((Math.sin(u * 1.3 + i * 2.1) - 0.55) / 0.3);
      const p = { ...face({ ...SIT, lean: 4 }, -1), armR: [lerp(SIT.armR?.[0] ?? 20, 165, up), 10, lerp(SIT.armR?.[2] ?? 60, 6, up)] };
      fig(g, 0, 0, 250, p, who, { hipAt: [x, GY - 70 - 2] });
    }
  },
  // The newcomer: Dimick walks in to the oil creek with his bag. c.place: the name over it.
  newcomer(g, u, c) {
    dayBg(g, ['#b8a888', '#e4d8bc'], '#7a6238', 9);
    for (const [x, h] of [[150, 300], [330, 240], [820, 330], [985, 260]]) derrick(g, x, 1010, h, '#5a4430', 6);
    if (c.place) label(g, c.place, 540, 330, 46, '#3a2a1c', 800, 'center');
    act(g, 'swing_maul', u, 'work2', { x: 880, H: 330 });
    const H = 420, d = 150 * (Math.min(u, 3.2) + coast(u - 3.2, 0.3)), x = 120 + d;
    const m = stick(null, x, GY, H, walk(steps(d, H)), '#000', { measure: true });
    const grip = [x + 0.03 * H, m.hip[1] - 0.04 * H];
    const j = fig(g, x, GY, H, hold({ ...walk(steps(d, H)), yaw: 90 }, 'R', grip, x, GY, H), 'dimick');
    seg(g, '#2a1c12', 6, j.handR, [j.handR[0], j.handR[1] + 16]);
    g.fillStyle = '#6a3a2a'; g.beginPath(); g.moveTo(j.handR[0] - 62, j.handR[1] + 16); g.lineTo(j.handR[0] + 62, j.handR[1] + 16); g.lineTo(j.handR[0] + 54, j.handR[1] + 96); g.lineTo(j.handR[0] - 54, j.handR[1] + 96); g.fill();
    rect(g, '#4a2418', j.handR[0] - 62, j.handR[1] + 40, 124, 8);
  },
  // Rouse's clerk and cashier: Dimick at the ledger, the cash box beside it, Rouse giving him the day's business.
  clerk(g, u) {
    room(g, '#6a5a44', '#2e2218', 0);
    windowAt(g, 660, land ? 480 : 300, 240, land ? 250 : 300, '#b0c8d4');
    table(g, 620, 900, 520);
    rect(g, '#efe4c8', 400, 886, 220, 14); rect(g, '#d8cca8', 508, 884, 4, 16);
    rect(g, '#3a3a40', 690, 846, 120, 54); rect(g, '#55555c', 690, 846, 120, 10); rect(g, '#c8a040', 742, 864, 16, 14);
    const H = 400, hip = [330, GY - 0.27 * H];
    chair(g, 330, GY, 1);
    const p = hold({ ...SIT, lean: 28 }, 'R', [462 + 30 * Math.sin(u * 3), 882 + 3 * Math.sin(u * 17)], 0, 0, H, { hipAt: hip });
    const j = fig(g, 0, 0, H, p, 'dimick', { hipAt: hip });
    seg(g, '#1a1414', 4, j.handR, [j.handR[0] + 12, j.handR[1] - 26]);
    fig(g, 960, GY, 420, talk(u, 6, { ...STAND, yaw: -60, lean: 4 }, 0.9), 'rouse');
  },

  // Rouse as a young schoolteacher, poling a raft of shingles down the river to sell.
  shingles(g, u) {
    vgrad(g, ['#a8c4d8', '#e0e8e4'], 0, 980);
    hills(g, 900, 70, '#5a7a52', 4); pines(g, 50, 880, 980, 70, 150, '#2e4a2a', 6);
    band(g, '#3a6a8a', 980, 330);
    for (let i = 0; i < 14; i++) { const y = 1000 + i * 22, x = ((i * 137 + u * 60) % 1300) - 200; rect(g, 'rgba(255,255,255,0.25)', x, y, 120 + (i % 3) * 40, 3); }
    vgrad(g, ['#4a5a30', '#2e3420'], 1310, 1920);
    const rx = 260 + u * 28, ry = 1062 + 3 * Math.sin(u * 2);
    rect(g, '#7a5a34', rx - 40, ry, 520, 28);
    for (let i = 0; i < 4; i++) for (let k = 0; k < 3 - (i % 2); k++) rect(g, ['#b08a5a', '#a07a4a'][(i + k) % 2], rx + 140 + i * 80, ry - 26 - k * 26, 72, 24);
    const cyc = ((u + 1.2) % 3) / 3;   // the cut opens with the push under way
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
    for (let x = from(40, 70); x < X1; x += 70) rect(g, 'rgba(0,0,0,0.07)', x, 0, 24, GY);
    windowAt(g, 600, land ? 470 : 300, 220, land ? 240 : 300, '#1a1e36');
    if (land) { rect(g, '#3a2414', -70, 500, 200, 150); rect(g, '#b8a888', -50, 520, 160, 110); }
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
      if (x > offR(1250)) continue;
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
    band(g, '#2e2018', 1040, 880);
    if (land) { derrick(g, 1290, 1010, 300, '#1a1014', 6); derrick(g, -200, 1000, 240, '#1a1014', 5); }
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
      const x = offL(-120), tt = u - t0 + (-120 - x) / 260; if (tt < 0) continue;   // in the wide frame they set off sooner, from further out
      pushBarrel(g, tt, who, x, H);   // not the dictionary's roll_barrel: its hands stop short of the barrel
    }
  },

  // The fires close by are put out; the gas creeps along the ground like fog.
  fog(g, u) {
    vgrad(g, ['#1e1e30', '#5a4a5a', '#8a6a60'], 0, 1040);
    hills(g, 960, 40, '#2a2632', 2); pines(g, 30, 930, 990, 60, 120, '#1e1c26', 3);
    band(g, '#2a2420', 1030, 890);
    if (land) { derrick(g, 1260, 1000, 330, '#18141a', 6); rect(g, '#18141a', 1010, 940, 150, 80); poly(g, '#18141a', [[990, 940], [1085, 890], [1180, 940]]); }
    derrick(g, 160, 1010, 420, '#141014', 7); rect(g, '#0e0a08', 154, 600, 12, 410);
    for (let i = 0; i < 5; i++) fig(g, 300 + i * 70, 1010, 240, talk(u, 11 + i, { ...STAND, yaw: -60 + i * 8 }, 0.45), ['work3', 'gent1', 'work4', 'gent2', 'work2'][i]);
    // A fire put out with a bucket of water: the bucket is already coming up when the cut comes.
    { const u0 = u; u = u0 + 0.7;
    const out = smooth((u - 1.6) / 0.8);
    if (out < 1) { flame(g, 860, GY, 50 * (1 - out), 110 * (1 - out) * (1 + 0.1 * Math.sin(u * 11)), '#f06a1e'); flame(g, 860, GY, 28 * (1 - out), 60 * (1 - out), '#ffd86a'); }
    for (let k = 0; k < 5; k++) { const a = clamp01((u - 2.0 - k * 0.3) / 3); if (a > 0 && a < 1) ell(g, `rgba(120,120,130,${0.4 * (1 - a)})`, 860 + 20 * Math.sin(k + u), GY - 40 - a * 300, 30 + a * 40, 20 + a * 30); }
    let b = keyed(u, [[0, { ...STAND, yaw: 90, lean: 10, armR: [40, 8, 30], armL: [30, 8, 40] }], [0.8, { ...STAND, yaw: 90, lean: 10, armR: [40, 8, 30], armL: [30, 8, 40] }], [1.4, { ...STAND, yaw: 90, lean: 30, armR: [100, 8, 0], armL: [80, 8, 20] }], [2.6, { ...STAND, yaw: 90, lean: 0 }]]);
    const bj = fig(g, 740, GY, 400, b, 'work1');
    const tilt = smooth((u - 0.8) / 0.6) * (1 - smooth((u - 2.4) / 0.3));
    g.save(); g.translate(bj.handR[0], bj.handR[1]); g.rotate(tilt * 1.6); rect(g, '#6a6a72', -26, 0, 52, 56); g.restore();
    for (let k = 0; k < 10; k++) { const q = arc(u, 1.3 + k * 0.03, 0.4, [bj.handR[0] + 30, bj.handR[1] + 20], [850 + k * 6, GY], 20); if (q) ell(g, '#b8d8f0', q[0], q[1], 6, 6); }
    u = u0; }
    // The gas, seen as Dimick describes it: a low fog moving in along the ground.
    const front = -200 + u * 150;
    for (let i = 0; i < (land ? 16 : 8); i++) { const x = front - i * 140, y = 1030 + 30 * Math.sin(i * 1.7 + u * 0.6); ell(g, 'rgba(200,205,210,0.22)', x, y, 260, 60); ell(g, 'rgba(200,205,210,0.18)', x + 60, y + 50, 300, 50); }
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
    if (u > pull && u < thr) { const m = stick(null, x, GY, H, p, '#000', { measure: true }); p = hold(p, 'R', [m.neck[0] + 10, m.neck[1] + 70], x, GY, H); }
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
    const gait = (d) => run(steps(d, H, RUN)), running = (d) => { const p = gait(d); fig(g, 0, 0, H, p, 'rouse', { hipAt: [x0, GY - (p.air || 0) * H - hipUp(p, H)] }); };
    if (u > g1 + 0.35 && u < up + 0.2) ell(g, '#0c0605', x0 + 220, GY + 6, 120, 12);
    if (u < g1) running(dist);
    else if (u < up) act(g, 'fall', u - g1, 'rouse', { x: x0, from: gait(d1), struggle: u < up - 0.4 });
    else if (u < up + 0.5) act(g, 'get_up', u - up, 'rouse', { x: x0, to: gait(dist - d1 - RUN_V * 0.16) });
    else if (u < again) running(dist - d1 - RUN_V * 0.16);
    else act(g, 'fall', u - again, 'rouse', { x: x0, from: gait(d2) });
    nightFireFg(g, u, dist, 9000);
  },

  // Two men go in after him and drag him out by the arms.
  drag(g, u) {
    nightFireBg(g, u, 90 * Math.max(0, u - 1.9), 1150, 9600);
    act(g, 'drag_person', u, ['rouse', 'work2', 'work1'], { x: 190 });   // they take him by the hands and drag him out
  },

  // In the end they put it out by burying it, under earth and manure: shovels first.
  bury(g, u) {
    burial(g, u, 0.85);
    for (const [x, y, H, dir, who, ph] of [[650, 1050, 300, -1, 'work4', 0.7], [160, GY, 400, 1, 'work2', 1.3], [830, GY, 420, -1, 'work1', 0]]) {
      shovel(g, u + ph, who, x, y, H, dir, '#3a2c1e', [430 + dir * -70, 930]);
    }
  },
  // Load after load: barrows of earth and manure wheeled up and tipped on.
  barrow(g, u) {
    burial(g, u, 0.55);
    shovel(g, u + 0.4, 'work3', 150, GY, 400, 1, '#3a2c1e', [370, 930]);
    for (const [t0, who, H] of [[-1.3, 'work1', 420], [1.5, 'work4', 400], [4.3, 'work2', 410]]) {
      const E = offR(1250), stop = 640, v = 190, tIn = (E - stop) / v, t = u - t0 + (E - 1250) / v;   // from further out in the wide frame, and sooner by as much
      if (t < 0) continue;
      const k = Math.min(t, tIn), tip = smooth((t - tIn - 0.15) / 0.45) * (1 - smooth((t - tIn - 1.3) / 0.4)), back = 150 * ramp(t - tIn - 1.7, 0.4);
      const x = E - v * k + back, wx = x - 0.5 * H;   // the man, and the wheel ahead of him
      let p = face(walk(steps(v * k - back, H), 20 + 12 * tip), -1);
      const a = -tip * 0.6, hx = wx + (Math.cos(a) * 0.38 + Math.sin(a) * 0.38) * H, hy = GY - 0.07 * H + (Math.sin(a) * 0.38 - Math.cos(a) * 0.38) * H;   // the handle end of the shafts, turned with the barrow
      p = hold(p, 'R', [hx, hy], x, GY, H); p = hold(p, 'L', [hx + 6, hy + 6], x, GY, H);
      fig(g, x, GY, H, p, who);
      g.save(); g.translate(wx, GY - 0.07 * H); g.rotate(a);
      seg(g, '#4a3220', 8, [0, 0], [0.4 * H, -0.4 * H]);                                               // the shafts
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
    shovel(g, u + 1.0, 'work2', 170, GY, 400, 1, '#3a2c1e', [370, 900]);   // he goes on heaping earth over it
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
    band(g, '#3a3028', 1040, 880);
    for (const [x, h, lean] of [[200, 210, 0.12], [262, 150, -0.2], [150, 120, 0.3]]) { g.save(); g.translate(x, 1050); g.rotate(lean); rect(g, '#16100e', -7, -h, 14, h); g.restore(); }   // what is left of the derrick
    ell(g, '#3a2c1e', 330, 1070, 300, 110); band(g, '#3a3028', 1070, 60);
    rect(g, '#2a2a2e', 318, 900, 24, 80); rect(g, '#2a2a2e', 318, 900, 150, 22);                       // the pipe, and its spout
    for (let k = 0; k < 9; k++) { const a = (u * 1.6 + k / 9) % 1; ell(g, '#0e0a08', 470 + 26 * a, 912 + a * a * 120, 11, 14); }
    rect(g, '#4a3220', 440, 1030, 330, 26); rect(g, '#0e0a08', 446, 1024, 318, 10);                    // a trough
    barrel(g, 720, GY + 4, 46); barrel(g, 930, 1050, 40); barrel(g, 990, 1056, 40);
    if (land) { for (let i = 0; i < 7; i++) barrel(g, 1085 + i * 64, 1040, 36, '#7a4e26'); for (let i = 0; i < 6; i++) barrel(g, 1118 + i * 64, 1062, 40); }   // the filled ones, waiting
    const j = fig(g, 600, GY, 410, { ...STAND, yaw: 90, lean: 22, armR: [70, 8, 20 + 10 * Math.sin(u * 3)], armL: [60, 8, 30] }, 'work3');
    rect(g, '#6a6a72', j.handR[0] - 10, j.handR[1], 50, 50);
    if (u < 4.4) pushBarrel(g, Math.max(0, u - 0.8), 'work2', 760, 400, 150);   // a full one rolled away, at a walk
  },

  // People come running from up and down the creek, and stand on the few rises in the swamp while it fills with oil.
  gather(g, u) {
    vgrad(g, ['#2a2440', '#8a4a3a', '#d8864a'], 0, 1040);
    hills(g, 960, 50, '#2a2230', 8); pines(g, 30, 930, 990, 60, 130, '#1e1a24', 9);
    band(g, '#3a3220', 1040, 880);
    derrick(g, 170, 1060, 640, '#140c0c', 10); rect(g, '#0e0a08', 160, 390, 20, 680);
    for (let k = 0; k < 24; k++) { const q = arc((u + k * 0.13) % 1.4, 0, 1.4, [170, 410], [170 + (k % 2 ? 1 : -1) * (60 + (k * 37) % 200), 1070], 60); if (q) ell(g, '#0e0a08', q[0], q[1], 8, 8); }
    const rises = [[430, 150, 44], [690, 170, 60], [935, 140, 40], ...(land ? [[1230, 160, 50], [1490, 150, 42]] : [])];
    const up = (x) => Math.max(0, ...rises.map(([cx, w, h]) => Math.abs(x - cx) < w ? h * Math.cos((x - cx) / w * Math.PI / 2) ** 2 : 0));
    for (const [cx, w, h] of rises) { g.fillStyle = '#4a4028'; g.beginPath(); g.moveTo(cx - w, GY + 10); g.quadraticCurveTo(cx, GY - h * 2 + 10, cx + w, GY + 10); g.fill(); }
    // The oil rising round them.
    const lvl = 34 * smooth(u / 7);
    band(g, '#0e0a08', GY + 8 - lvl, 150 + lvl); vgrad(g, ['#3a3220', '#1e1a12'], GY + 158, 1920); ell(g, '#3a3220', (X0 + X1) / 2, GY + 162, (X1 - X0) * 0.65, 26); for (let i = 0; i < (land ? 10 : 6); i++) ell(g, 'rgba(216,134,74,0.25)', 240 + i * 150 + 30 * Math.sin(u + i), GY + 30 - lvl + (i % 3) * 16, 50, 4);
    const people = [[400, 'work3', 330, 0, 0], [455, 'gent2', 350, 0, 1], [660, 'work1', 360, 0, 2], [905, 'woman', 330, 0, 3], [960, 'work4', 350, 0, 4],
      ...(land ? [[1195, 'gent3', 340, 0, 10], [1262, 'shop', 350, 0, 11], [1478, 'work2', 345, 0, 12]] : []),
      [720, 'gent1', 370, 0.2, 5], [690, 'boy', 250, 1.3, 6], [760, 'work2', 380, 2.4, 7], [500, 'gent3', 360, 3.3, 8], [860, 'shop', 350, 4.2, 9]];
    for (const [tx, who, H, t0, i] of people) {
      const y = (x) => GY + 6 - up(x);
      if (!t0) { fig(g, tx, y(tx), H, { ...STAND, yaw: -70, lean: -2 + 2 * Math.sin(u * 1.3 + i), armR: i % 2 ? [120 + 14 * Math.sin(u * 4 + i), 14, 20] : [8, 10, 10], armL: [-4, 10, 10] }, who); continue; }
      const E = offR(1250), D = E - tx, T = 1.9 * D / (RUN_V * H / 420), k = clamp01((u - t0) / T), d = D * (1 - (1 - k) ** 2), x = E - d;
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
      if (x < X0 - 200 || x > X1 + 200) continue;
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

  // ---- The fire as one man saw it. Dimick is a hundred yards off: the yard goes up far across the flat, he flinches,
  // and the view goes past him and closes on it. With c.out the view comes back out to him, hands to his ears.
  witness(g, u, c) {
    const t = c.out ? 9 : u - (c.bang ?? 0), lit = smooth(t / 0.2), burst = t > 0 ? Math.exp(-t * 2.5) : 0;
    const k = c.out ? 1 - smooth((u - 0.3) / (c.dur - 1.8)) : smooth((t - 0.9) / (c.dur - (c.bang ?? 0) - 0.9));
    // Everyone who was standing round the well, seen from here: already running out of it, alight, when the cut comes.
    farFire(g, u, lit, k, burst, c.out ? null : () => [[-330, 'work4'], [-250, 'gent2'], [-170, 'work2'], [150, 'woman'], [230, 'gent3'], [310, 'boy'], [390, 'work1'], [-420, 'shop'], [470, 'gent1']].forEach(([dx, who], i) => {
      const dir = Math.sign(dx), h = who === 'boy' ? 120 : 170, v = RUN_V * h / 420, d = v * ramp(t + 0.5 + 0.06 * i, 0.3), x = FAR.x + dx * 0.5 + dir * d;
      const p = face({ ...run(steps(d, h, RUN)), armR: [150 + 30 * Math.sin(u * 14 + i), 20, 30], armL: [130 + 30 * Math.cos(u * 12 + i), 20, 40] }, dir);
      aflame(g, u, i * 7, h, p, who, { hipAt: [x, 1068 - (p.air || 0) * h - hipUp(p, h)] }, dir);
    }));
    const zf = lerp(1, 5, k), px = lerp(FAR.x, 540, k) + (250 - FAR.x) * zf, py = lerp(FAR.y, 1085, k) + (GY + 90 - FAR.y) * zf, H = 480 * zf;
    if (px > X0 - 0.6 * H) {
      ell(g, lit > 0 ? '#140c0a' : '#1c1814', px + 40 * zf, py + 70 * zf, 560 * zf, 90 * zf);   // the rise he stands on
      if (c.out) fig(g, px, py, H, { ...STAND, yaw: 78, lean: -6, curl: 8, armR: [128, 18, 150], armL: [140, 18, 150] }, 'dimick');   // the roar
      else if (t < 0) fig(g, px, py, H, STAND, 'dimick');
      else act(g, 'recoil', t + 0.15, 'dimick', { x: px, y: py, H });
    }
    if (lit > 0) wash(g, `rgba(255,120,40,${0.05 + 0.3 * burst + 0.02 * Math.sin(u * 13)})`);
  },

  // They come out of the fire alight, towards us: each one once, each with what happens to him. One falls; the man
  // ahead of him, who is not burning, turns back, kneels and beats the fire out with his coat.
  alight(g, u) {
    nightFireBg(g, u, 0, 540);
    const T = 2.5, FELL = 1.1, at = (x, q, small) => [x, lerp(1066, GY + 120, q), (small ? 0.7 : 1) * lerp(170, 640, q)];
    const list = [];
    // Nobody appears out of the flames: the first of them are already running out of the fire when the cut comes, and
    // the later ones come in over the edges of the frame, from the burning ground to either side (depth qa to qb).
    for (const [t0, xa, xb, who, role, qa, qb] of [[-1.1, 500, -320, 'shop'], [-0.7, 590, 1380, 'woman'], [-0.5, 520, 250, 'gent2', 'falls'], [-0.8, 470, 60, 'work2', 'helps'],
      [0.5, X0 - 260, X1 + 260, 'gent3', '', 0.45, 0.8], [1.3, X1 + 260, X0 - 260, 'boy', '', 0.6, 0.9], [2.4, X0 - 260, X1 + 260, 'work1', '', 0.35, 0.6],
      [3.1, X1 + 260, X0 - 260, 'work4', '', 0.7, 1.0], [3.9, X0 - 260, X1 + 260, 'gent1', '', 0.5, 0.75], [4.4, X1 + 260, X0 - 260, 'work3', '', 0.4, 0.7]]) {
      const tt = u - t0; if (tt <= 0) continue;
      const dir = xb > xa ? 1 : -1, stop = role === 'falls' ? FELL - t0 : role === 'helps' ? FELL + 0.25 - t0 : 9, p = Math.min(tt, stop) / T, e = qa === undefined ? p ** 1.5 : p;
      const [x, y, H] = at(lerp(xa, xb, e), qa === undefined ? e : lerp(qa, qb, e), who === 'boy');
      if (p > (qa === undefined ? 1.3 : 1)) continue;
      const gait = face(run(steps(RUN_V * Math.min(tt, stop), 420, RUN)), dir), seed = t0 * 10;
      list.push({ y, draw() {
        if (role === 'falls' && tt > stop) {   // down, and burning until the coat is over him
          const out = smooth((u - FELL - 1.3) / 1.6);
          if (out < 0.98) blaze(g, x + dir * 0.2 * H, y, 0.9 * H * (1 - out), 0.9 * H * (1 - out), u * 1.4, 3, 4);
          act(g, 'fall', tt - stop, who, { x, y, H, from: gait, mirror: dir < 0 });
          if (out < 0.98) blaze(g, x + dir * 0.25 * H, y + 4, 0.5 * H * (1 - out), 0.4 * H * (1 - out), u * 1.4, 4, 3);
        } else if (role === 'helps' && tt > stop) {   // back to him, bent over him: the coat brought down on the fire again and again
          const k = smooth((tt - stop) / 0.5), ef = (1.6 / T) ** 1.5, [fx, fy, fH] = at(lerp(520, 250, ef), ef), kx = lerp(x, fx - 0.95 * fH, k), ky = lerp(y, fy, k), kH = lerp(H, fH, k);
          const b = Math.abs(Math.sin((tt - stop - 0.5) * 7)), cx = fx - 0.5 * fH, cy = fy - (0.2 + 0.22 * b) * fH;
          let p = face(mix(STAND, crouch(lerp(70, 35, b), lerp(0.22, 0.3, b), 10), k), 1);
          if (k >= 1) {   // the coat is in his hands: the arms are solved back from where it is held
            poly(g, LOOK[who].coat, [[cx - 0.3 * fH, cy], [cx + 0.34 * fH, cy - 0.05 * fH], [cx + 0.4 * fH, cy + 0.14 * fH], [cx - 0.24 * fH, cy + 0.16 * fH]]);
            p = hold(hold(p, 'R', [cx - 0.28 * fH, cy + 0.03 * fH], kx, ky, kH), 'L', [cx - 0.2 * fH, cy + 0.13 * fH], kx, ky, kH);
          }
          fig(g, kx, ky, kH, p, who);
        } else {
          const opts = { hipAt: [x, y - (gait.air || 0) * H - hipUp(gait, H)] };
          if (role === 'helps') fig(g, 0, 0, H, gait, who, opts);
          else aflame(g, u, seed, H, { ...gait, armR: [150 + 30 * Math.sin(u * 14 + t0), 20, 30], armL: [130 + 30 * Math.cos(u * 12 + t0), 20, 40] }, who, opts, dir);
        }
      } });
    }
    list.sort((a, b) => a.y - b.y).forEach((f) => f.draw());
    nightFireFg(g, u, 0);
  },

  // Dimick runs back towards it, against the ones coming out, until the heat stops him.
  runback(g, u, c) {
    const H = 300, V = 0.7 * RUN_V, stop = c.dur - 2.2, d = V * (ramp(Math.min(u, stop), 0.3) + coast(u - stop, 0.3)), x = 330;
    nightFireBg(g, u, d, 960 - d * 0.06);
    const list = [{ y: GY, draw() {
      if (u < stop + 0.25) { const p = run(steps(d, H, RUN)); fig(g, 0, 0, H, p, 'dimick', { hipAt: [x, GY - (p.air || 0) * H - hipUp(p, H)] }); }
      else act(g, 'recoil', u - stop - 0.25, 'dimick', { x, y: GY, H });
    } }];
    for (const [t0, depth, who] of [[0.2, 0.9, 'work3'], [1.0, 0.15, 'gent1'], [1.7, 0.6, 'woman'], [2.6, 1, 'work1'], [3.4, 0.3, 'shop'], [4.3, 0.75, 'gent3']]) {
      const tt = u - t0; if (tt <= 0) continue;
      const h = lerp(250, 480, depth), y = lerp(1068, GY + 80, depth), v = RUN_V * h / 420, px = X1 + 160 - v * tt - (d - V * ramp(Math.min(t0, stop), 0.3)) * (0.6 + 0.6 * depth);
      if (px < X0 - 300) continue;
      const p = face({ ...run(steps(v * tt, h, RUN)), armR: [150 + 30 * Math.sin(u * 14 + t0), 20, 30], armL: [130 + 30 * Math.cos(u * 12 + t0), 20, 40] }, -1);
      list.push({ y, draw() { aflame(g, u, t0 * 10, h, p, who, { hipAt: [px, y - (p.air || 0) * h - hipUp(p, h)] }, -1); } });
    }
    list.sort((a, b) => a.y - b.y).forEach((f) => f.draw());
    nightFireFg(g, u, d);
  },

  // The column, sixty or seventy feet of it, and the burning oil coming off it in arcs; in front, the three leaving.
  arcs(g, u, c) {
    const z = lerp(1.1, 0.8, smooth(u / c.dur)), x0 = X0, x1 = X1, wx = 540, wy = 1100;
    vgrad(g, ['#1a0e14', '#5a2014', '#c0481c'], 0, 1100);
    g.save(); g.translate(wx, wy); g.scale(z, z); g.translate(-wx, -wy); X0 = wx + (x0 - wx) / z; X1 = wx + (x1 - wx) / z;
    smokeColumn(g, 540, 640, u, 1.15);
    hills(g, 930, 50, '#22121a', 1); pines(g, 26, 900, 960, 60, 130, '#160c10', 7);
    g.globalCompositeOperation = 'lighter'; glowAt(g, 540, 760, 1200, '255,120,40', 0.5 + 0.08 * Math.sin(u * 11)); g.globalCompositeOperation = 'source-over';
    vgrad(g, ['#4a2416', '#1a100c'], 1050, 2600);
    fire(g, 540, 1065, 1, u); derrick(g, 540, 1045, 400, '#120a0a', 9);
    const r = rng(205);
    for (let i = 0; i < 28; i++) {
      const t0 = -1.8 + i * 0.42 + r() * 0.3, vx = (i % 2 ? 1 : -1) * (90 + r() * 280), vy = 480 + r() * 330, G = 760, y0 = 330 + r() * 120, ly = 1085 + r() * 150, hh = 110 + 70 * r();
      const tt = u - t0; if (tt < 0) continue;
      const T = (vy + Math.sqrt(vy * vy + 2 * G * (ly - y0))) / G, pt = (s) => [540 + vx * s, y0 - vy * s + G * s * s / 2];
      if (tt > T) { const a = smooth((tt - T) / 0.3); ell(g, '#2a0e08', 540 + vx * T, ly, 70 * a, 9 * a); blaze(g, 540 + vx * T, ly + 2, 100 * a, hh * a, u, 60 + i, 3); }
      const s1 = Math.min(tt, T), s0 = Math.max(0, tt - 1.5);
      for (let s = s0; s < s1; s += 0.035) { const f = (s - s0) / 1.5; seg(g, f > 0.7 ? '#ffe890' : f > 0.35 ? '#ffa42a' : '#c0401a', 5 + 13 * f, pt(s), pt(Math.min(s1, s + 0.045))); }
      if (tt < T) { const p = pt(tt); ell(g, '#fff4c0', p[0], p[1], 10, 10); }
    }
    act(g, 'drag_person', 4.9 + u, ['rouse', 'work2', 'work1'], { x: 150, y: GY + 30, H: 230 });
    const a = smooth((u - 0.8) / 0.4) * (1 - smooth((u - 5) / 0.5));   // how tall: a mark beside it while the line gives the figure
    if (a > 0) { g.save(); g.globalAlpha = a; seg(g, '#ffd23f', 6, [800, 1060], [800, 150]); seg(g, '#ffd23f', 6, [770, 1060], [830, 1060]); seg(g, '#ffd23f', 6, [770, 150], [830, 150]); label(g, '60 - 70 feet', 772, 240, 46, '#ffd23f', 900, 'right'); g.restore(); }
    g.restore(); X0 = x0; X1 = x1;
    wash(g, `rgba(255,110,30,${0.07 + 0.03 * Math.sin(u * 13)})`);
  },

  // Hundreds more were still on their way to it, seen from behind them. c.flash: when it goes up; they stop where they are.
  coming(g, u, c) {
    const fl = c.calm ? 1e9 : c.flash ?? 5, t = u - fl, lit = smooth(t / 0.2), burst = t > 0 ? Math.exp(-t * 2.5) : 0, span = c.calm ? 16 : fl + 7;   // c.calm: the gusher before the fire, people coming to look
    farFire(g, u, lit, 0.3, burst);
    const r = rng(47), who = ['work1', 'gent2', 'work3', 'woman', 'work4', 'gent1', 'boy', 'work2', 'shop', 'gent3'], N = land ? 96 : 64, list = [];
    for (let i = 0; i < N; i++) {
      const lane = r(), t0 = -7.5 + r() * span, wait = r() * 0.35, tt = Math.min(u, fl + wait) - t0;
      if (tt <= 0) continue;
      const e = Math.min(0.86, tt / 8), s = (1 - e) ** 1.6;   // 1 beside us, 0 at the yard
      const fx = 652 + (lane - 0.5) * 560, sx = lane < 0.5 ? X0 - 220 - 900 * lane : X1 + 220 + 900 * (1 - lane), x = lerp(fx, sx, s),   // from beside the camera: in over the edge of the frame
      y = lerp(1056, GY + 230, s), H = (i % 10 === 6 ? 0.7 : 1) * lerp(70, 520, s), dir = fx > x ? 1 : -1;
      list.push({ y, draw() {
        if (u < fl + wait) { const p = { ...run(steps(RUN_V * tt, 420, RUN)), yaw: dir * 122 }; fig(g, 0, 0, H, p, who[i % 10], { hipAt: [x, y - (p.air || 0) * H - hipUp(p, H)] }); }
        else act(g, 'recoil', u - fl - wait, who[i % 10], { x, y, H, mirror: dir < 0 });
      } });
    }
    list.sort((a, b) => a.y - b.y).forEach((f) => f.draw());
    if (lit > 0) wash(g, `rgba(255,120,40,${0.06 + 0.3 * burst})`);
  },

  // The man on the tiers of barrels. c.run: when he turns and runs; c.fall: when he reaches the gap.
  tiers(g, u, c) {
    const H = 300, x0 = 300, V = RUN_V * H / 420, r = 44, top = GY - 3.73 * r;
    const D = V * ramp(c.fall - c.run, 0.4), dist = V * ramp(Math.min(u, c.fall) - c.run, 0.4) + V * coast(u - c.fall, 0.1);
    nightFireBg(g, u, dist * 0.6, -60, 5000);
    poly(g, '#1a1014', [[X0, 880 - 0.24 * X0], [X1, 880 - 0.24 * X1], [X1, 1100], [X0, 1100]]);                              // the foot of the hill behind
    pines(g, 14, 760, 860, 90, 150, '#120a0e', 21, dist * 0.5);
    const gap = x0 + D + 26, base = -dist - 600, n0 = Math.floor((X0 - 80 - base) / (2 * r)), gapEnd = gap + 5.4 * r, last = gap + 10.5 * r;
    const lit = clamp01((u - c.run + 2) / 2);
    for (let k = n0; k < n0 + 6 + (X1 - X0) / (2 * r); k++) {
      const cx = base + k * 2 * r, wx = cx + dist;   // wx: where it stands in the world
      if (wx > last) continue;
      if (!(wx > gap - r * 0.4 && wx < gapEnd - r)) barrelHead(g, cx, GY, r, k % 3 ? '#8a5a2c' : '#7a5026');
      if (!(wx + r > gap && wx + r < gapEnd) && wx + r < last - r) barrelHead(g, cx + r, GY - 1.73 * r, r, k % 2 ? '#8a5a2c' : '#946230');
      if (k % 3 === 0 && wx < gap - 200) blaze(g, cx + r, top + 6, 70, 110 + 50 * lit, u, k, 3);         // the near end already alight
    }
    // Friends, a dozen feet off, held back by the heat.
    const fx = gap - dist + 520, held = smooth((u - c.fall) / 0.5);
    for (const [dx, who, Hf, late] of [[0, 'work3', 310, 0], [90, 'gent2', 320, 0.12]]) act(g, 'recoil', Math.max(0, u - c.fall - late), who, { x: fx + dx, H: Hf, mirror: true });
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
      const kk = smooth((u - 0.7) / 1.5), ax = lerp(offR(1300), x + 170, kk), bx = lerp(offR(1300) + 120, x + 290, kk);
      const A = fig(g, ax, GY, 410, hold(face(run(steps(offR(1300) - ax, 410, RUN)), -1), 'R', [ax - 70, GY - 250], ax, GY, 410), 'work2');
      const B = fig(g, bx, GY, 400, hold(face(run(steps(offR(1300) + 120 - bx, 400, RUN)), -1), 'R', [bx - 80, GY - 240], bx, GY, 400), 'work1');
      const over = smooth((u - 2.2) / 0.4);
      g.fillStyle = blanketCol; g.beginPath(); g.moveTo(lerp(A.handR[0], x - 70, over), lerp(A.handR[1], GY - 330, over)); g.lineTo(lerp(B.handR[0], x + 90, over), lerp(B.handR[1], GY - 310, over));
      g.quadraticCurveTo(lerp(B.handR[0], x + 120, over), lerp(B.handR[1] + 170, GY - 60, over), lerp((A.handR[0] + B.handR[0]) / 2 + 30, x + 80, over), lerp(A.handR[1] + 190, GY - 10, over));
      g.quadraticCurveTo(lerp(A.handR[0] - 10, x - 100, over), lerp(A.handR[1] + 170, GY - 60, over), lerp(A.handR[0], x - 70, over), lerp(A.handR[1], GY - 330, over)); g.fill();
    } else carry(g, u - wrap - 0.7, x + 10, 1500, 99, 0.85, 'burnt', blanketCol, smooth((u - wrap) / 0.7));
    nightFireFg(g, u, 0);
  },

  // Hundreds more were on their way. c.flash: the explosion, seen from the road.
  stillcoming(g, u, c) {
    const fl = c.flash ?? 1.4, lit = smooth((u - fl) / 0.3), bang = Math.exp(-Math.max(0, u - fl) * 3) * (u > fl ? 1 : 0);
    vgrad(g, ['#2a2440', lit > 0 ? '#7a3424' : '#6a4a4a', lit > 0 ? '#e0662a' : '#b8845a'], 0, 1040);
    if (lit > 0) { smokeColumn(g, 70, 760, u - fl, 0.5 * lit); g.globalCompositeOperation = 'lighter'; glowAt(g, 60, 900, 700 + 500 * bang, '255,130,50', 0.5 * lit + 0.4 * bang); g.globalCompositeOperation = 'source-over'; blaze(g, 60, 990, 260 * lit, 420 * lit, u, 3, 5); }
    // With c.track the view runs alongside them until the flash; without it they run into a standing view.
    const VREF = 520, pan = c.track ? VREF * (Math.min(u, fl) + coast(u - fl, 0.2)) : 0;
    hills(g, 960, 50, '#2a2230', 8, -pan * 0.08); pines(g, 34, 930, 1000, 70, 150, '#1a1620', 9);
    band(g, '#3a3024', 1040, 880); band(g, '#4a3e2c', 1070, 70);
    if (c.track) for (let k = 0; k < 14; k++) { const y = 1052 + (k * 37) % 120, f = 0.6 + (y - 1052) / 150; rect(g, 'rgba(20,14,10,0.5)', ((k * 211 + pan * f) % 1500) - 200, y, 90 * f, 6); }
    const r = rng(91), who = ['work1', 'gent2', 'work3', 'woman', 'work4', 'gent1', 'boy', 'work2', 'shop', 'gent3'];
    const N = land ? 27 : 16, crowd = Array.from({ length: N }, (_, i) => ({ xf: (land ? 20 : 120) + ((i * 7) % N) * (land ? 58 : 54) + r() * 30, depth: r(), delay: r() * 0.5, i })).sort((a, b) => a.depth - b.depth);
    for (const p of crowd) {
      const H = (p.i % 10 === 6 ? 0.7 : 1) * lerp(250, 410, p.depth), y = lerp(1050, GY + 30, p.depth), v = RUN_V * H / 420, ts = fl + p.delay * 0.4;
      // Running until the flash reaches them; then each stops where he is and recoils from it.
      const tr = Math.min(u, ts), x = (c.track ? p.xf + (v - VREF) * 0.25 * (ts - tr) : p.xf + v * (ts - tr)) + (c.track ? pan - VREF * tr : 0);
      if (u < ts) fig(g, x, y, H, face(run(steps(v * tr, H, RUN)), -1), who[p.i % 10]);
      else act(g, 'recoil', u - ts, who[p.i % 10], { x, y, H, mirror: true });
    }
    if (lit > 0) { wash(g, `rgba(255,120,40,${0.08 * lit + 0.3 * bang})`); }
  },

  // The nineteen, counted: nothing is known of what any of them looked like. c.count: when they appear.
  roll(g, u, c) {
    wash(g, '#16121a');
    const L = land, mx = L ? 960 : 540, t0 = c.count ?? -9;
    glowAt(g, mx, 560, 700, '90,60,60', 0.35);
    for (let i = 0; i < 19; i++) {
      const x = mx - (L ? 480 : 392) + (i % 10) * (L ? 104 : 87) + (i >= 10 ? (L ? 52 : 43) : 0), y = i < 10 ? (L ? 600 : 560) : (L ? 850 : 800);
      const appear = smooth((u - t0 - i * 0.07) / 0.3); if (appear <= 0) continue;
      const lit = 0.3 + 0.2 * Math.sin(u * 1.6 + i * 1.3);
      stick(g, x, y, L ? 200 : 170, { ...STAND, yaw: 20 - (i % 5) * 9 }, `rgb(${74 + 70 * lit | 0},${70 + 66 * lit | 0},${80 + 70 * lit | 0})`, { alpha: appear });
    }
    if (u > t0 + 0.4) { g.globalAlpha = smooth((u - t0 - 0.4) / 0.4); label(g, '19', mx, L ? 300 : 290, L ? 170 : 150, '#ffd23f', 900, 'center'); label(g, 'died of the fire', mx, L ? 352 : 338, L ? 40 : 36, '#f6efe2', 700, 'center'); g.globalAlpha = 1; }
  },

  // Rouse is carried in to the shanty and laid on a workman's bed. Also used, at night outside, for the last line.
  carried(g, u) {
    shanty(g, u);
    bed(g, 360, 880);
    rect(g, '#120c0a', 0, 560, 150, 530);   // the open door
    carry(g, u - 0.6, 0, 620, 99);
  },
  // The two men who carried him out from the fire.
  gentlemen(g, u, c) {
    nightFireBg(g, u, 0);
    const { hip } = carry(g, u, 20, 1400, 99, 0.7);
    nightFireFg(g, u, 0);
    for (const [x, name, t] of [[hip[0] - 220, 'Uriah Smith', c.smith], [hip[0] + 208, 'E. N. Wheeler', c.wheeler]]) {
      if (t === undefined || u < t) continue;
      g.globalAlpha = clamp01((u - t) / 0.35); label(g, name, land ? x : Math.max(260, x), GY - 470, 46, '#f4e6c8', 800, 'center'); g.globalAlpha = 1;
    }
  },
  // The two of them afterwards, by day: named, and a hundred dollars each.
  named(g, u, c) {
    dayBg(g);
    // Smith offers his hand; Wheeler is placed from it. They meet at c.shake.
    const { hand } = act(g, 'handshake', u - (c.shake ?? 1.2) + 0.4, ['work2', 'work1'], { x: 420, H: 430, otherH: 410 });
    const a = clamp01((u - (c.names ?? 0.3)) / 0.4);
    g.globalAlpha = a;
    for (const [x, name] of [[hand[0] - 215, 'Uriah Smith'], [hand[0] + 215, 'E. N. Wheeler']]) { label(g, name, x, GY - 430 - 50, 44, '#1c1410', 800, 'center'); label(g, '$100', x, GY - 430 - 110, 84, '#7a4a08', 900, 'center'); }
    g.globalAlpha = 1;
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
    let p = { ...SIT, lean: 14 + 16 * k, legR: [70, 6, 80], legL: [66, 6, 76] };
    p = hold(p, 'L', [cup[0] - 16, cup[1] + 8], 0, 0, H, { hipAt: hip });
    p = hold(p, 'R', [spoonAt[0] - 20, spoonAt[1] + 6], 0, 0, H, { hipAt: hip });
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
    if (u > 2.4) p = hold(p, 'R', [R.neck[0] + 30, R.neck[1] - 4], 150, GY, 420);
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
    p = hold(p, 'R', book, 840, GY, 420); p = hold(p, 'L', [book[0] + 26, book[1] + 6], 840, GY, 420);
    fig(g, 840, GY, 420, p, 'clergy');
    rect(g, '#2a1414', book[0] - 30, book[1] - 22, 56, 40); rect(g, '#d8c070', book[0] - 30, book[1] - 4, 56, 3);
  },

  // More oil than anyone can hold.
  overflow(g, u) {
    dayBg(g, ['#a8bcc8', '#e0e0d8'], '#5a4a30', 11);
    for (let row = 0; row < 2; row++) for (let i = land ? Math.floor((X0 - 130) / 90) : 0; i < (land ? (X1 + 60) / 90 : 12); i++) barrel(g, 40 + i * 90 + row * 45, 1010 + row * 20, 34, row ? '#7a4e26' : '#6a4422');
    rect(g, '#2a2a2e', X0, 830, 560 - X0, 24); rect(g, '#2a2a2e', 540, 830, 24, 70);
    seg(g, '#1a120a', 14, [552, 900], [552, 980]);
    barrel(g, 552, GY, 54);
    ell(g, '#1a120a', 552, 970, 46, 10);
    for (const s of [-1, 1]) seg(g, '#1a120a', 8, [552 + s * 50, 975], [552 + s * 58, 1060]);
    ell(g, '#1a120a', 552, GY + 6, 120 + 40 * clamp01(u / 3), 14);
    const up = smooth((u + 0.5) / 0.4), head = smooth((u - 1.8) / 0.35);   // hands already up at the cut; then to his head
    const p = mix({ ...STAND, yaw: -90 }, { ...STAND, yaw: -60, lean: -8, armR: [165, 20, 20], armL: [160, 20, 20] }, up);
    fig(g, 780, GY, 420, mix(p, { ...p, armR: [150, 30, 150], armL: [150, 30, 150] }, head), 'work3');
  },

  // Wells went on catching fire: a bucket line, too small for it.
  buckets(g, u) {
    vgrad(g, ['#140e1a', '#3a1a16', '#6a2a14'], 0, 1060);
    hills(g, 960, 40, '#1e1418', 6);
    band(g, '#22160e', 1050, 870);
    fire(g, 240, 1060, 0.9, u); derrick(g, 240, 1050, 380, '#120a0a', 8);
    for (const [x, H, who, ph] of [[620, 380, 'work4', 0.6], [770, 390, 'work2', 0.3], [920, 400, 'work1', 0], ...(land ? [[1070, 385, 'work3', 1.5], [1220, 395, 'gent2', 1.2], [1370, 380, 'shop', 0.9], [1520, 400, 'work4', 0.6]] : [])]) {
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
    if (u < 2.4) p = hold(p, 'R', [paper[0] + 40 * Math.sin(u * 3), 900], 0, 0, H, { hipAt: hip });
    else if (u < 3.6) p = hold(p, 'R', [paper[0] - 30, paper[1] - 4], 0, 0, H, { hipAt: hip });
    const j = fig(g, 0, 0, H, p, 'father', { hipAt: hip });
    if (u < 2.4) seg(g, '#1a1414', 4, j.handR, [j.handR[0] + 12, j.handR[1] - 26]);
    let q = { ...STAND, yaw: -90, lean: 6 };
    if (u > 3.4) q = hold(q, 'R', [paper[0] + 50, paper[1] + 2], 860, GY, 420);
    fig(g, 860, GY, 420, q, 'gent1');
    rect(g, '#f0e8d4', paper[0] - 60, paper[1] - 6, 120, 10);
  },

  // Today, on the same land: a nursing home, home care, a children's centre.
  today(g, u, c) {
    if (c.then) {   // 1865: the home for the poor, new
      vgrad(g, ['#b8c4c8', '#e8e0cc'], 0, 960);
      rect(g, '#8a5a44', 60, 560, 960, 420); poly(g, '#4a3a34', [[30, 560], [540, 420], [1050, 560]]);
      for (let y = 590; y < 980; y += 30) rect(g, 'rgba(0,0,0,0.1)', 60, y, 960, 3);
      for (let i = 0; i < 7; i++) { rect(g, '#e8dcc0', 104 + i * 130, 634, 92, 122); rect(g, '#3a3430', 110 + i * 130, 640, 80, 110); rect(g, '#e8dcc0', 147 + i * 130, 640, 6, 110); }
      rect(g, '#3a2a20', 470, 820, 140, 160);
      band(g, '#7a8a4a', 980, 940); band(g, '#b8a888', 1060, 60);
      pines(g, 6, 980, 990, 120, 180, '#3a5a34', 12);
      label(g, '1865', land ? X0 + 90 : 90, 330, 84, '#ffd23f', 900); label(g, 'a home for the poor', land ? X0 + 90 : 90, 384, 40, '#3a2a20', 800);
      // An old man comes up the path on a stick; a woman at the door takes his bundle.
      const d = Math.min(u * 60, 330), x = 900 - d, p = { ...face(walk(steps(d, 380, 0.3), 16, 0.3), -1), curl: 12, armR: [36, 8, 30] };
      const j = fig(g, x, GY, 380, p, 'elder'); seg(g, '#4a3220', 7, [j.handR[0], j.handR[1] - 10], [j.handR[0] - 14, GY]);
      fig(g, 500, GY - 30, 370, talk(u, 6, { ...STAND, yaw: 70 }, 0.4), 'woman');
      return;
    }
    vgrad(g, ['#7fb0e0', '#d8e8f0'], 0, 960);
    rect(g, '#d8d4cc', 60, 560, 960, 420); rect(g, '#5a6470', 40, 540, 1000, 30);
    for (let i = 0; i < 7; i++) rect(g, '#7aa8c8', 110 + i * 130, 640, 80, 110);
    rect(g, '#5a6470', 470, 820, 140, 160);
    band(g, '#6a9a48', 980, 940); band(g, '#c8bca0', 1060, 60);
    pines(g, 6, 980, 990, 120, 180, '#3a6a34', 12);
    const x = 140 + u * 70, ph = steps(u * 70, 410);
    // Wheelchair and the person in it, pushed by a carer.
    const wx = x + 150;   // near enough that the handles are in the carer's hands
    ell(g, '#2a2a2e', wx, GY - 50, 50, 50); ell(g, '#d8d4cc', wx, GY - 50, 38, 38); ell(g, '#2a2a2e', wx + 90, GY - 18, 18, 18);
    rect(g, '#3a3a40', wx - 20, GY - 120, 120, 12); rect(g, '#3a3a40', wx - 26, GY - 250, 12, 140);
    fig(g, 0, 0, 330, { ...SIT, lean: -4, armR: [40, 8, 50], armL: [36, 8, 50] }, 'elder', { hipAt: [wx + 20, GY - 130] });
    let p = walk(ph, 16);
    p = hold(p, 'R', [wx - 22, GY - 240], x, GY, 410); p = hold(p, 'L', [wx - 18, GY - 236], x, GY, 410);
    fig(g, x, GY, 410, p, 'carer');
    // A child kicks a ball and runs after it.
    const cx = 380 + u * 250;
    fig(g, cx, GY, 240, run(steps(u * 250, 240, 1.0), 1.0), 'child');
    const bt = (u % 2.6), bx = cx + 110 + 40 * Math.sin(u * 2.4), by = GY - 18 - Math.abs(Math.sin(bt * 3)) * 80 * Math.exp(-bt);
    ell(g, '#f0f0f0', bx, by, 18, 18); ell(g, '#d04030', bx - 5, by - 4, 6, 6);
  },
};

// Draw scene `name` at shot time u into a W x H frame. Portrait: scaled up 1.2x about the middle, ground line at y 1200.
// Landscape: through the scene's own window in LANDVIEW ({ s: scale, cx: the scene x at the middle of the frame, gy: where
// the ground line sits, as a fraction of the frame height }; a function of (u, c) pans or pushes in). The default is the
// portrait picture's top four fifths with more to either side.
const WIDE = { s: 0.844, cx: 540, gy: 0.78 };
let land = false;   // scenes stage themselves differently for the wide frame where they need to
export function draw2d(g, name, u, c = {}, W, H) {
  g.save();
  land = W > H;
  if (land) {
    const v = { ...WIDE, ...(typeof LANDVIEW[name] === 'function' ? LANDVIEW[name](u, c) : LANDVIEW[name]) }, k = v.s * H / 1080;
    X0 = v.cx - W / 2 / k; X1 = v.cx + W / 2 / k;
    g.translate(W / 2, H * v.gy); g.scale(k, k); g.translate(-v.cx, -GY);
  } else {
    X0 = 0; X1 = 1080;
    g.scale(W / 1080, H / 1920); g.translate(540, 1200); g.scale(1.2, 1.2); g.translate(-540, -GY);
  }
  SCENE = name; RIDGE = null; NOW = u; FRAME = [];
  SCENES[name](g, u, c || {});
  g.restore();
  entrances(name, u, W, H);
}
const LANDVIEW = {
  school: { s: 1.0, cx: 560, gy: 0.82 }, clerk: { s: 1.35, cx: 560 },
  shop: { s: 1.3, cx: 520 }, pump: { s: 1.05, cx: 600 }, writer: { s: 1.35, cx: 510 }, rush: { s: 1.05, cx: 560 }, stoker: { s: 1.3, cx: 560 },
  worried: { s: 1.15, cx: 620 }, celebrate: { s: 1.05, cx: 560 }, argument: (u, c) => c.focus === 'rouse' ? { s: 1.5, cx: 570, gy: 0.86 } : c.focus === 'dimick' ? { s: 1.5, cx: 1180, gy: 0.86 } : { s: 1.1, cx: 590 }, runout: { s: 1.2, cx: 640 }, gather: { s: 1.0, cx: 700 },
  fog: { s: 1.05, cx: 540 }, candle: { s: 0.95, cx: 540 }, tiers: { s: 1.0, cx: 560 }, blanket: { s: 1.05, cx: 620 },
  rouserun: { s: 1.05, cx: 600 }, falls: { s: 1.05, cx: 600 }, drag: { s: 1.1, cx: 640 }, stillcoming: { s: 1.0, cx: 740 },
  roll: { s: 1, cx: 960, gy: GY / 1080 },   // laid out on the wide frame itself
  hotelfront: { s: 0.8, cx: 640 }, carried: { s: 1.15, cx: 540 }, today: { s: 0.95, cx: 560 },
  witness: { s: 1.0, cx: 540 }, alight: { s: 1.0, cx: 540 }, runback: { s: 1.05, cx: 620 }, arcs: { s: 0.95, cx: 540 }, coming: { s: 1.0, cx: 620 },
  spoon: { s: 1.15, cx: 540 }, bury: { s: 1.05, cx: 500 }, barrow: { s: 1.05, cx: 500 }, smother: { s: 1.05, cx: 500 }, flowing: { s: 1.1, cx: 600 },
  overflow: { s: 1.1, cx: 600 }, buckets: { s: 1.05, cx: 660 }, gentlemen: { s: 1.05, cx: 640 }, named: { s: 1.2, cx: 520 },
};

// Two men carry Rouse, lying face up between them, along the floor from x0 to x1, then lay him down by tEnd.
function carry(g, u, x0, x1, tEnd, speed = 1, who = 'rouse', blanket = null, lift = 1) {
  const H = 400, dur = Math.min(tEnd - 0.8, (x1 - x0) / (170 * speed));
  const k = clamp01(u / dur), mid = lerp(x0, x1, k), lower = smooth((u - dur) / 0.8);
  const walking = k < 1;
  const rh = [mid, lerp(GY - 30, lerp(868, 935, lower), lift)];
  const R = fig(g, 0, 0, 380, { ...LIE, yaw: -90, legR: [6, 6, 14], legL: [10, 6, 20], armR: [24, 8, 10], armL: [30, 8, 10] }, who, { hipAt: rh, rot: 90, measure: true });
  const knees = [lerp(R.hip[0], (R.footR[0] + R.footL[0]) / 2, 0.55), lerp(R.hip[1], (R.footR[1] + R.footL[1]) / 2, 0.55) + 10];
  const shoulders = [R.neck[0] - 20, R.neck[1] + 14];
  const men = [[shoulders[0] + 50, 'work1', 0, shoulders, 1], [knees[0] - 75, 'work2', 0.5, knees, 0]];
  for (const m of men.slice(1)) drawCarrier(...m);
  fig(g, 0, 0, 380, { ...LIE, yaw: -90, legR: [6, 6, 14], legL: [10, 6, 20], armR: [24, 8, 10], armL: [30, 8, 10] }, who, { hipAt: rh, rot: 90 });
  if (blanket) { g.fillStyle = blanket; g.beginPath(); g.moveTo(shoulders[0] + 24, shoulders[1] - 34); g.lineTo(knees[0] - 30, knees[1] - 40); g.quadraticCurveTo(knees[0] - 20, knees[1] + 60, lerp(knees[0], shoulders[0], 0.5), knees[1] + 44); g.quadraticCurveTo(shoulders[0] + 30, shoulders[1] + 50, shoulders[0] + 24, shoulders[1] - 34); g.fill(); }
  for (const m of men.slice(0, 1)) drawCarrier(...m);
  return { hip: rh, men: men.map((m) => m[0]) };
  // Bent to the ground to take him up, and again to set him down; the man ahead faces him for both and turns to walk.
  function drawCarrier(x, who, ph, grip, front) {
    const going = walking && lift >= 1, e = clamp01((GY - grip[1]) / H / 0.5) ** 1.4;   // how far up his hold is: his crouch follows it
    let p = going ? walk(steps(Math.max(0, u) * 170 * speed, H) + ph, 8) : crouch(lerp(70, 8, e), lerp(0.2, 0.48, e), 10 * (1 - e));
    if (front && !going) p = face(p, -1);
    p = hold(p, 'R', grip, x, GY, H); p = hold(p, 'L', [grip[0] - 10, grip[1] + 4], x, GY, H);
    fig(g, x, GY, H, p, who);
  }
}
// A scene in a wide frame W x H: its scale there, and where a scene point lands (stills built from scenes: rouse_thumbs.cjs).
export const wideView = (name, W, H, u = 0, c = {}) => {
  const v = { ...WIDE, ...(typeof LANDVIEW[name] === 'function' ? LANDVIEW[name](u, c) : LANDVIEW[name]) }, k = v.s * H / 1080;
  return { k, at: (x, y) => [W / 2 + k * (x - v.cx), H * v.gy + k * (y - GY)] };
};
export const GAIT = { walk, run, steps, WALK, RUN, wield, crouch, digAt };
