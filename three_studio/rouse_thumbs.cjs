// Thumbnails for the Rouse films, drawn from the films' own 2D scenes (src/rouse_2d.js).   node rouse_thumbs.cjs
//   publish/rouse_long_land_thumb.jpg  1920 x 1080: the same derrick cut down the middle, flowing on the left, burning on the right
//   publish/rouse_fire_15s_thumb.jpg   1080 x 1920: the burning well under a three-word headline ("lamp" is the operator's word; the script says boiler)
// The formats are from reference/thumbnail_formats (2: split reality, 11: caps banner).
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

(async () => {
  const { serve } = await import('./server.mjs');
  const server = await serve(0);
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => { console.error('page error:', e.message); process.exitCode = 1; });
  page.on('console', (m) => { if (m.type() === 'error') console.error('console:', m.text()); });
  await page.goto(`http://127.0.0.1:${server.address().port}/?capture&shot=barrel_stacks`);   // any shot: the page loads the fonts
  await page.waitForFunction('window.READY === true', null, { timeout: 30000 });
  const out = await page.evaluate(async () => {
    const { draw2d, wideView } = await import('./src/rouse_2d.js');
    const CREAM = '#fffaf0', GOLD = '#ffd23f', INK = '#15101c';
    const canvas = (W, H) => { const c = document.createElement('canvas'); c.width = W; c.height = H; return [c, c.getContext('2d')]; };
    const text = (g, s, x, y, px, fill, align = 'center') => {
      g.font = `900 ${px}px Montserrat, sans-serif`; g.textAlign = align; g.textBaseline = 'middle'; g.lineJoin = 'round';
      g.shadowColor = 'rgba(0,0,0,0.55)'; g.shadowBlur = px * 0.16; g.shadowOffsetY = px * 0.06;
      g.lineWidth = px * 0.2; g.strokeStyle = INK; g.strokeText(s, x, y);
      g.shadowColor = 'transparent'; g.fillStyle = fill; g.fillText(s, x, y);
    };
    const shade = (g, x, y0, w, y1, a) => {   // darkens from y0 (full) to y1 (none) so the type holds
      const grad = g.createLinearGradient(0, y0, 0, y1);
      grad.addColorStop(0, `rgba(12,6,10,${a})`); grad.addColorStop(1, 'rgba(12,6,10,0)');
      g.fillStyle = grad; g.fillRect(x, Math.min(y0, y1), w, Math.abs(y1 - y0));
    };
    // A scene drawn wide, at `px` output pixels per scene unit, with the scene point `from` put at `to` (mirrored about it if asked).
    const half = (g, clip, name, u, c, px, from, to, mirror) => {
      const W = 6000, H = 1080 * px / wideView(name, 1, 1080, u, c).k, [ax, ay] = wideView(name, W, H, u, c).at(...from);
      g.save(); g.beginPath(); g.rect(...clip); g.clip();
      g.translate(...to); if (mirror) g.scale(-1, 1); g.translate(-ax, -ay);
      draw2d(g, name, u, c, W, H);
      g.restore();
    };

    // Long film, 16:9. Left: the well flowing and the men cheering (mirrored, so they stand clear of the cut). Right: the same derrick alight.
    const [long, g] = canvas(1920, 1080), X = 960, BASE = 905, TALL = 640;
    half(g, [0, 0, X, 1080], 'celebrate', 2.85, {}, TALL / 640, [250, 1050], [X, BASE], true);
    const Z = 1.1;   // the fire scene's own zoom at its start
    half(g, [X, 0, X, 1080], 'arcs', 8.6, { dur: 1e6 }, TALL / (400 * Z), [540, 1100 + (1045 - 1100) * Z], [X, BASE], false);
    shade(g, 0, 0, 1920, 420, 0.7);
    g.fillStyle = CREAM; g.fillRect(X - 4, 0, 8, 1080);
    text(g, '3,000', 480, 130, 190, GOLD); text(g, 'BARRELS A DAY', 480, 290, 84, CREAM);
    text(g, 'AT A', 1440, 95, 84, CREAM); text(g, 'PRICE', 1440, 250, 190, CREAM);

    // The fire short, 9:16: the scene as the film frames it, closer.
    const [short, s] = canvas(1080, 1920);
    s.save(); s.translate(540, 1540); s.scale(1.42, 1.42); s.translate(-540, -1152);
    draw2d(s, 'arcs', 7.2, { dur: 11.5 }, 1080, 1920);
    s.restore();
    shade(s, 0, 0, 1080, 900, 0.85);
    text(s, 'ONE LIT', 540, 310, 222, CREAM); text(s, 'LAMP', 540, 590, 296, GOLD);
    return [long, short].map((c) => c.toDataURL('image/jpeg', 0.92).split(',')[1]);
  });
  const dir = path.join(__dirname, 'publish');
  fs.mkdirSync(dir, { recursive: true });
  ['rouse_long_land_thumb.jpg', 'rouse_fire_15s_thumb.jpg'].forEach((name, i) => { fs.writeFileSync(path.join(dir, name), Buffer.from(out[i], 'base64')); console.log('wrote', path.join(dir, name)); });
  await browser.close(); server.close();
})().catch((e) => { console.error(e); process.exit(1); });
