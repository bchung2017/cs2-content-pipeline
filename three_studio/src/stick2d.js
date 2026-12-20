// Flat stick figure on a 2D canvas, posed as a 3D skeleton and projected, so limbs foreshorten when they swing toward
// or away from the viewer and the body can turn. Proportions measured from the reference (fractions of standing
// height H): head diameter 0.15, stroke 0.062, torso 0.33, legs 0.48 (knee at half), arms 0.15 + 0.15.
// Angles in degrees. yaw: 0 faces the viewer, 90 faces screen right. lean: forward tilt of the torso. curl: extra
// forward bend of the upper back (the spine rounds, the head tucks a little more), drawn as one smooth curve.
// Legs and arms: flex (forward swing from hanging down), out (sideways), bend (knee bends back, elbow forward).
const D = Math.PI / 180;
export const P = { head: 0.15, stroke: 0.062, torso: 0.31, thigh: 0.24, shin: 0.24, upper: 0.15, fore: 0.15, shoulderW: 0.068, hipW: 0.04, neck: 0.03 };

// look (optional): { skin, hair, hairStyle: 'short'|'bald', beard, mustache, glasses, hat: 'top'|'bowler'|'cap', hatColor,
//   coat (torso and arms), shirt (shirt front at the chest), tie, trousers (legs and hips), shoes }
// Unset clothing falls back to `color`.
// Placement: by default the lowest foot stands on the ground line y at x. With hipAt: [x, y] the hip goes there instead
// (sitting, lying, falling). rot turns the whole figure about that point (degrees, clockwise on screen). measure: only
// return the joint positions, draw nothing. Returns { head, hip, neck, handR, handL, footR, footL } in screen space.
export function stick(g, x, y, H, pose, color, { depth = 0.12, alpha = 1, look = null, hipAt = null, rot = 0, measure = false } = {}) {
  if (hipAt) [x, y] = hipAt;
  const cr = Math.cos(rot * D), sr = Math.sin(rot * D);
  const L = look || {}, coat = L.coat || color, trousers = L.trousers || color;
  const yaw = (pose.yaw ?? 90) * D, cy = Math.cos(yaw), sy = Math.sin(yaw);
  // body frame (side, up, forward) -> screen x, screen y (down), depth toward the viewer
  const scr = ([s, u, f]) => { const wx = s * cy + f * sy, wz = -s * sy + f * cy, k = 1 + depth * wz, dx = wx * H * k, dy = -u * H * k; return [x + dx * cr - dy * sr, y + dx * sr + dy * cr, wz]; };
  const add = (a, b, l) => [a[0] + b[0] * l, a[1] + b[1] * l, a[2] + b[2] * l];
  const dir = (flex, out, side) => { const t = flex * D, o = out * D; return [Math.sin(o) * side, -Math.cos(t) * Math.cos(o), Math.sin(t) * Math.cos(o)]; };
  const lean = (pose.lean || 0) * D, tw = (pose.twist || 0);
  const hip = [0, 0, 0];
  const curl = (pose.curl || 0) * D, axis = (a) => [0, Math.cos(a), Math.sin(a)];
  const mid = add(hip, axis(lean), P.torso * 0.5), up2 = axis(lean + curl);
  // Shoulders sit below the base of the neck and slope down to it; a short neck carries the head clear of them.
  const sh = add(mid, up2, P.torso * 0.36), neckTop = add(mid, up2, P.torso * 0.5);
  const headAxis = axis(lean + curl * 1.4), neckEnd = add(neckTop, headAxis, P.neck);
  const head = add(neckEnd, headAxis, P.head * 0.45);
  const X = [1, 0, 0], fwd = [0, -Math.sin(lean + curl), Math.cos(lean + curl)];
  const shoulder = (side) => add(sh, X, side * P.shoulderW), hipSide = (side) => add(hip, X, side * P.hipW);
  const segs = [];   // [points, colour]
  for (const [side, Lg] of [[1, pose.legR], [-1, pose.legL]]) {
    const h0 = hipSide(side), k = add(h0, dir(Lg[0], Lg[1] ?? 6, side), P.thigh);
    segs.push([[h0, k, add(k, dir(Lg[0] - (Lg[2] ?? 0), Lg[1] ?? 6, side), P.shin)], trousers, 'leg']);
  }
  for (const [side, A] of [[1, pose.armR], [-1, pose.armL]]) {
    const s0 = shoulder(side), e = add(s0, dir(A[0] + side * tw, A[1] ?? 10, side), P.upper);
    segs.push([[s0, e, add(e, dir(A[0] + side * tw + (A[2] ?? 0), A[1] ?? 10, side), P.fore)], coat, 'arm']);
  }
  const shirtTop = add(neckTop, fwd, 0.012), shirtBot = add(add(mid, up2, P.torso * 0.12), fwd, 0.012);
  // Plant the lowest foot on the ground line (unless the pose is airborne, given as air: height off the ground).
  const [hR, hL, shR, shL] = [segs[0][0][0], segs[1][0][0], segs[2][0][0], segs[3][0][0]];
  const lift = hipAt ? 0 : -Math.min(...segs.slice(0, 2).map((q) => q[0][2][1])) + (pose.air || 0);
  for (const p of new Set([hip, mid, sh, neckTop, neckEnd, head, shirtTop, shirtBot, ...segs.flatMap((q) => q[0])])) p[1] += lift;
  const W = P.stroke * H;
  const out = { head: scr(head), hip: scr(hip), neck: scr(neckTop), handR: scr(segs[2][0][2]), handL: scr(segs[3][0][2]),
    elbowR: scr(segs[2][0][1]), elbowL: scr(segs[3][0][1]), footR: scr(segs[0][0][2]), footL: scr(segs[1][0][2]), W };
  if (measure) return out;
  const draw = segs.map(([p, c, kind]) => [p.map(scr), c, kind]).sort((a, b) => (a[0][1][2] + a[0][2][2]) - (b[0][1][2] + b[0][2][2]));
  g.save(); g.globalAlpha = alpha; g.lineCap = g.lineJoin = 'round'; g.lineWidth = W;
  const line = (q, c, w = W) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(q[0][0], q[0][1]); for (const p of q.slice(1)) g.lineTo(p[0], p[1]); g.stroke(); };
  const dot = (p, c, r) => { g.fillStyle = c; g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.fill(); };
  const limb = ([q, c, kind]) => {
    line(q, c);
    if (kind === 'leg' && L.shoes) { const f = q[2], t = Math.sin(yaw) * W * 0.55, toe = [f[0] + t * cr, f[1] + t * sr]; line([f, toe], L.shoes, W * 1.05); }
    if (kind === 'arm' && L.skin) dot(q[2], L.skin, W * 0.62);
  };
  // Order. Legs: both go under the torso in every view; its bottom tip is drawn in the trouser colour, so where it
  // overlaps them it reads as trousers. Arms: far arm under the body, near arm over it. Head over everything, except an arm whose hand is up in front
  // of the face.
  const hz = scr(head)[2], hy = scr(head)[1];
  const overHead = (q) => q[2] === 'arm' && q[0][2][2] > hz && q[0][2][1] < hy + (P.head * H);
  const legs = draw.filter((q) => q[2] === 'leg'), arms = draw.filter((q) => q[2] === 'arm' && !overHead(q));
  const near = arms.filter((q) => q[0][1][2] >= 0), top = draw.filter(overHead);
  arms.filter((q) => q[0][1][2] < 0).forEach(limb);
  const hips = () => { line([scr(hR), scr(hL)], trousers); legs.forEach(limb); };   // near leg drawn last
  hips();
  // The spine as a quadratic through hip, mid and neck, then the shoulders sloping down from the neck.
  const a = scr(hip), m = scr(mid), n = scr(neckTop);
  g.strokeStyle = coat; g.lineWidth = W * 1.15;
  g.beginPath(); g.moveTo(a[0], a[1]); g.quadraticCurveTo(2 * m[0] - (a[0] + n[0]) / 2, 2 * m[1] - (a[1] + n[1]) / 2, n[0], n[1]); g.stroke();
  line([a, scr(add(hip, axis(lean), P.torso * 0.08))], trousers, W * 1.22);   // the bottom tip is trousers, not coat
  line([scr(shR), scr(neckTop), scr(shL)], coat);
  if (L.shirt && cy > -0.15) {   // shirt front, seen whenever the chest is
    line([scr(shirtTop), scr(shirtBot)], L.shirt, W * 0.5);
    if (L.tie) line([scr(shirtTop), scr(add(shirtTop, [shirtBot[0] - shirtTop[0], shirtBot[1] - shirtTop[1], shirtBot[2] - shirtTop[2]], 0.6))], L.tie, W * 0.2);
  }
  near.forEach(limb);
  line([n, scr(neckEnd)], L.skin || color, W * 0.62);
  const h = scr(head), R = (P.head / 2) * H * (1 + depth * h[2]);
  dot(h, L.skin || color, R);
  if (look) face(g, h, R, Math.atan2(h[0] - n[0], n[1] - h[1]), Math.sin(yaw), Math.cos(yaw), look);
  top.forEach(limb);
  g.restore();
  return out;
}

// Pose the arm on `side` ('R' or 'L') so its hand lands as near as it can to the screen point target: a coarse then a
// fine search over the shoulder swing and elbow bend, with the same placement options as stick().
export function reach(pose, side, target, x, y, H, opts = {}) {
  const key = side === 'R' ? 'armR' : 'armL', hand = side === 'R' ? 'handR' : 'handL', out0 = (pose[key] && pose[key][1]) ?? 10;
  const m = { ...opts, measure: true };
  const cost = (f, b) => { const h = stick(null, x, y, H, { ...pose, [key]: [f, out0, b] }, '#000', m)[hand]; return (h[0] - target[0]) ** 2 + (h[1] - target[1]) ** 2; };
  let best = [0, 0], bc = Infinity;
  for (let f = -90; f <= 225; f += 15) for (let b = 0; b <= 150; b += 15) { const c = cost(f, b); if (c < bc) { bc = c; best = [f, b]; } }
  const [f0, b0] = best;
  for (let f = f0 - 12; f <= f0 + 12; f += 3) for (let b = Math.max(0, b0 - 12); b <= Math.min(160, b0 + 12); b += 3) { const c = cost(f, b); if (c < bc) { bc = c; best = [f, b]; } }
  return { ...pose, [key]: [best[0], out0, best[1]] };
}

// Head details in the head's own frame: rotated by tilt (screen angle of the neck-to-head line), face offset toward
// where the figure looks (side = sin yaw, front = cos yaw; facing away shows only hair).
function face(g, h, R, tilt, side, front, L) {
  g.save(); g.translate(h[0], h[1]); g.rotate(tilt);
  const fx = side * R * 0.42, vis = front > -0.25;
  g.save(); g.beginPath(); g.arc(0, 0, R, 0, 7); g.clip();
  g.fillStyle = L.skin || '#f2efe8'; g.fillRect(-R, -R, 2 * R, 2 * R);
  if (L.hair && L.hairStyle !== 'bald') {
    g.fillStyle = L.hair;
    if (!vis) g.fillRect(-R, -R, 2 * R, 2 * R);
    else {   // hair over the top and back of the head, the face left clear
      g.beginPath(); g.rect(-R, -R, 2 * R, 2 * R);
      g.ellipse(fx * 0.9, R * 0.32, R * (0.62 + 0.3 * Math.max(0, front)), R * 0.92, 0, 0, 7);
      g.fill('evenodd');
    }
  }
  if (vis && L.beard) { g.fillStyle = L.beard; g.beginPath(); g.ellipse(fx, R * 0.78, R * (0.5 + 0.25 * Math.max(0, front)), R * 0.5, 0, 0, 7); g.fill(); }
  g.restore();
  if (vis && L.mustache) { g.fillStyle = L.mustache; g.beginPath(); g.ellipse(fx * 1.25, R * 0.36, R * (0.2 + 0.18 * Math.max(0, front)), R * 0.1, 0, 0, 7); g.fill(); }
  if (vis && L.glasses) {
    g.strokeStyle = '#1a1414'; g.lineWidth = R * 0.1;
    const eyes = front > 0.5 ? [-0.32, 0.32] : [0];
    for (const e of eyes) { g.beginPath(); g.arc(fx * 1.2 + e * R * front, -R * 0.05, R * 0.19, 0, 7); g.stroke(); }
  }
  if (L.hat) {
    g.fillStyle = L.hatColor || '#1a1414';
    if (L.hat === 'top') { g.fillRect(-R * 1.25, -R * 0.78, R * 2.5, R * 0.2); g.fillRect(-R * 0.78, -R * 2.3, R * 1.56, R * 1.6); }
    else if (L.hat === 'bowler') { g.fillRect(-R * 1.18, -R * 0.62, R * 2.36, R * 0.18); g.beginPath(); g.ellipse(0, -R * 0.62, R * 0.88, R * 0.82, 0, Math.PI, 0); g.fill(); }
    else { g.beginPath(); g.ellipse(-side * R * 0.1, -R * 0.55, R * 1.02, R * 0.55, 0, Math.PI, 0); g.fill(); g.beginPath(); g.ellipse(side * R * 0.9, -R * 0.55, R * 0.55 * Math.abs(side) + 0.01, R * 0.13, 0, 0, 7); g.fill(); }
  }
  g.restore();
}
