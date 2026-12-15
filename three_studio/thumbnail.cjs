// Thumbnail for the 15 s film: the fire frame with the hook set over it.  node thumbnail.cjs [--frame 408] -> out/thumbnail.jpg
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : fallback; };

(async () => {
  const { serve } = await import('./server.mjs');
  const server = await serve(0);
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => { console.error('page error:', e.message); process.exitCode = 1; });
  await page.goto(`http://127.0.0.1:${server.address().port}/?capture&shot=film`);
  await page.waitForFunction('window.READY === true', null, { timeout: 30000 });
  const jpeg = await page.evaluate(async (frame) => {
    window.renderFrame(frame);
    const W = 1080, H = 1920, c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.drawImage(document.getElementById('c'), 0, 0);
    // Darken the top and bottom so the type holds against the fire.
    for (const [y0, y1, a] of [[0, 760, 0.82], [H, 1250, 0.88]]) {
      const grad = g.createLinearGradient(0, y0, 0, y1);
      grad.addColorStop(0, `rgba(10,6,14,${a})`); grad.addColorStop(1, 'rgba(10,6,14,0)');
      g.fillStyle = grad; g.fillRect(0, Math.min(y0, y1), W, Math.abs(y1 - y0));
    }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    const text = (s, y, px, fill, weight = 900) => {
      g.font = `${weight} ${px}px Montserrat, sans-serif`;
      g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = 24; g.shadowOffsetY = 10;
      g.lineWidth = px * 0.16; g.strokeStyle = '#15101c'; g.strokeText(s, W / 2, y);
      g.shadowColor = 'transparent'; g.fillStyle = fill; g.fillText(s, W / 2, y);
    };
    text('OIL OUTPUT WENT UP', 210, 76, '#fffaf0', 700);
    text('1,000x', 420, 272, '#ffd23f');
    text('IN TWO YEARS', 640, 96, '#fffaf0', 700);
    text('HOW?', 1560, 250, '#ff5a36');
    return c.toDataURL('image/jpeg', 0.93).split(',')[1];
  }, Number(arg('--frame', '408')));
  const out = path.join(__dirname, 'out', 'thumbnail.jpg');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, Buffer.from(jpeg, 'base64'));
  await browser.close(); server.close();
  console.log('wrote', out);
})().catch((e) => { console.error(e); process.exit(1); });
