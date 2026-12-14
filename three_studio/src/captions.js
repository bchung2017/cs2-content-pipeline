// Captions drawn over the picture, timed in film seconds. *word* marks a keyword: heavier, coloured, and it pops.
// The optional fourth item is the keyword colour for that caption.
export const CAPTIONS = [
  [0.00, 1.30, '*1859:* America produces'],
  [1.30, 2.95, '*2,000* barrels of oil.'],
  [3.05, 3.95, '*1861:* *2 million.*'],
  [4.05, 5.20, '*How?*'],
  [5.45, 6.00, 'The first wells'],
  [6.00, 6.75, 'had to be *pumped.*'],
  [6.90, 7.75, '*20* barrels a day.'],
  [7.95, 9.05, 'Then one hit *gas pressure*'],
  [9.05, 10.45, 'and flowed *3,000* a day.'],
  [10.57, 11.30, '*No pump.*'],
  [11.50, 12.90, 'But it came at a *price...*', '#ff5a36'],
];

const SIZE = 78, IN = 0.18, OUT = 0.1, MAX_WIDTH = 920;
const BASE = `700 ${SIZE}px Montserrat, sans-serif`;
const KEY = `900 ${Math.round(SIZE * 1.12)}px Montserrat, sans-serif`;
const clamp01 = (x) => Math.min(1, Math.max(0, x));

function words(text) {
  const out = [];
  text.split('*').forEach((part, i) => {
    for (const w of part.split(' ')) if (w) out.push({ text: w, key: i % 2 === 1 });
  });
  return out;
}

// list and y (height on screen, 0 top to 1 bottom) default to the 15 s film's.
export function drawCaptions(ctx, T, W, H, list = CAPTIONS, y = 0.6) {
  for (const [a, b, text, accent = '#ffd23f'] of list) {
    if (T < a || T > b) continue;
    const tin = clamp01((T - a) / IN), tout = clamp01((T - (b - OUT)) / OUT);
    const back = 1 + 2.2 * Math.pow(tin - 1, 3) + 1.2 * Math.pow(tin - 1, 2);   // eases in with a small overshoot

    const list = words(text);
    ctx.font = BASE;
    const space = ctx.measureText(' ').width * 1.6;   // wider than the font's own: the outline eats into the gap
    list.forEach((w, i) => {
      ctx.font = w.key ? KEY : BASE;
      w.width = ctx.measureText(w.text).width;
      w.delay = (i / list.length) * Math.min(0.5, (b - a) * 0.5);
    });
    // One line if it fits, otherwise two lines broken where they come out most even.
    // Heavy keywords need more room between them than the regular words do.
    const gap = (u, v) => space + (u.key && v.key ? SIZE * 0.26 : u.key || v.key ? SIZE * 0.08 : 0);
    const span = (ws) => ws.reduce((sum, w, i) => sum + w.width + (i ? gap(ws[i - 1], w) : 0), 0);
    let lines = [list];
    if (span(list) > MAX_WIDTH) {
      let best = 1;
      for (let k = 1; k < list.length; k++) {
        if (Math.max(span(list.slice(0, k)), span(list.slice(k))) < Math.max(span(list.slice(0, best)), span(list.slice(best)))) best = k;
      }
      lines = [list.slice(0, best), list.slice(best)];
    }

    ctx.save();
    ctx.translate(W / 2, H * y + (1 - tin) * 26 - tout * 10);
    ctx.scale((0.86 + 0.14 * back) * (1 - 0.06 * tout), (0.86 + 0.14 * back) * (1 - 0.06 * tout));
    ctx.globalAlpha = Math.min(1, tin * 1.6) * (1 - tout);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    lines.forEach((line, row) => {
      let x = -span(line) / 2;
      line.forEach((w, i) => {
        if (i) x += gap(line[i - 1], w);
        const p = (T - a - w.delay) / 0.26;
        const pop = w.key && p > 0 && p < 1 ? 1 + 0.14 * Math.sin(Math.PI * p) : 1;
        ctx.save();
        ctx.translate(x + w.width / 2, (row - (lines.length - 1) / 2) * SIZE * 1.2);
        ctx.scale(pop, pop);
        ctx.font = w.key ? KEY : BASE;
        ctx.shadowColor = 'rgba(0, 0, 0, 0.55)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 6;
        ctx.lineWidth = 13; ctx.strokeStyle = '#15101c';
        ctx.strokeText(w.text, 0, 0);
        ctx.shadowColor = 'transparent';
        ctx.fillStyle = w.key ? accent : '#fffaf0';
        ctx.fillText(w.text, 0, 0);
        ctx.restore();
        x += w.width;
      });
    });
    ctx.restore();
  }
}
