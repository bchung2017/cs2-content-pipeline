// Renders the shot to out/rouse_fire.mp4: steps the page one frame at a time in headless Chromium and pipes the
// frames to ffmpeg.   node render.cjs [--shot film|rouse_fire|barrel_stacks|rouse_long|fire_short|rouse_ch1..5] [--out out/<shot>.mp4] [--stills 20,54,60,90,149]
//   [--from N --to M]: only frames N to M-1, for rendering a long film in parallel parts.
//   [--land]: 1920 x 1080 instead of 1080 x 1920 (shots that take the frame's shape: rouse_long).
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : fallback; };
const name = arg('--shot', 'rouse_fire');
const land = process.argv.includes('--land');
const out = path.resolve(arg('--out', path.join(__dirname, 'out', `${name}${land ? '_land' : ''}.mp4`)));
const stills = arg('--stills', '').split(',').filter(Boolean).map(Number);

(async () => {
  const { serve } = await import('./server.mjs');
  const server = await serve(0);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  // Default: software WebGL, which works on a machine with no GPU. --gpu leaves the choice to the browser.
  const args = process.argv.includes('--gpu') ? ['--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  const browser = await chromium.launch({ args });
  const page = await browser.newPage({ viewport: land ? { width: 1920, height: 1080 } : { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => { console.error('page error:', e.message); process.exitCode = 1; });
  page.on('console', (m) => { if (m.type() === 'error') console.error('console:', m.text()); });
  await page.goto(`http://127.0.0.1:${server.address().port}/?capture&shot=${name}${land ? '&land' : ''}`);
  await page.waitForFunction('window.READY === true', null, { timeout: 30000 });
  const shot = await page.evaluate('window.SHOT');
  const gpu = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown';
  });

  const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(shot.fps), '-c:v', 'mjpeg', '-i', '-',
    '-c:v', 'libx264', '-crf', '17', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((resolve, reject) => ff.on('close', (code) => (code ? reject(new Error(`ffmpeg exited ${code}`)) : resolve())));

  const first = Number(arg('--from', 0)), last = Math.min(shot.frames, Number(arg('--to', shot.frames)));
  const t0 = Date.now();
  for (let i = first; i < last; i++) {
    const jpeg = Buffer.from(await page.evaluate((n) => window.frameJpeg(n), i), 'base64');
    if (stills.includes(i)) fs.writeFileSync(path.join(path.dirname(out), `${name}_${String(i).padStart(4, '0')}.jpg`), jpeg);
    if (!ff.stdin.write(jpeg)) await new Promise((r) => ff.stdin.once('drain', r));
  }
  const secs = (Date.now() - t0) / 1000;
  ff.stdin.end();
  await done;
  await browser.close();
  server.close();
  const perFrame = secs / (last - first);
  console.log(`wrote ${out}: ${last - first} frames, ${shot.width}x${shot.height}, ${shot.fps} fps`);
  console.log(`renderer: ${gpu}`);
  console.log(`${secs.toFixed(1)} s total, ${perFrame.toFixed(3)} s/frame -> ${(perFrame * 1800 / 60).toFixed(1)} min for a 60 s video`);
})().catch((e) => { console.error(e); process.exit(1); });
