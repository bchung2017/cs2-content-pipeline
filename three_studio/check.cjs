// node check.cjs [--land]: the picture rules that can be tested, over the whole long film.
// Contact: draws every 2D cut (each frame of its first 1.2 s, as the render does, then 0.1 s steps); hold() in src/rouse_2d.js reports a hand that does not reach its object.
// Entrances and starts: the same pass reports a figure that appears inside the frame, and a cut that opens on a figure
// in the rest pose or on the first frame of an action that starts from it.
// Void: casts a grid of camera rays through every 3D cut and counts those that go below the horizon and end on nothing.
// Outdoor sets must have none; the dark backdrops of the diagram sets are listed but do not fail the check.
const { chromium } = require('playwright');
const OUTDOOR = ['valley', 'yard', 'fire', 'after', 'hotel', 'county'];
(async () => {
  const land = process.argv.includes('--land');
  const { serve } = await import('./server.mjs');
  const server = await serve(0);
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: land ? { width: 1920, height: 1080 } : { width: 1080, height: 1920 } });
  const bad = [];
  page.on('pageerror', (e) => bad.push('page error: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') bad.push(m.text()); });
  await page.goto(`http://127.0.0.1:${server.address().port}/?capture&shot=rouse_long${land ? '&land' : ''}`);
  await page.waitForFunction('window.READY === true', null, { timeout: 60000 });
  const rows = await page.evaluate(async () => {
    const THREE = await import('three'), d = globalThis.CUTS_DEBUG, rc = new THREE.Raycaster(), out = [];
    for (let i = 0; i < d.length; i++) {
      const [t0, set, key] = d[i], end = d[i + 1] ? d[i + 1][0] : t0 + 1;
      if (set === '2d') { for (let f = Math.ceil(t0 * 30); f < end * 30 - 0.5; f += f < t0 * 30 + 36 ? 1 : 3) window.renderFrame(f); continue; }
      let worst = 0;
      for (const t of [t0 + 0.2, (t0 + end) / 2, end - 0.15]) {
        window.renderFrame(Math.round(t * 30));
        const S = globalThis.VIEW_DEBUG; S.scene.updateMatrixWorld(true); S.camera.updateMatrixWorld(true);
        let v = 0;
        for (let ix = 0; ix < 16; ix++) for (let iy = 0; iy < 10; iy++) {
          rc.setFromCamera(new THREE.Vector2(-0.97 + 1.94 * ix / 15, -0.97 + 1.94 * iy / 9), S.camera);
          if (rc.ray.direction.y < -0.02 && !rc.intersectObjects(S.scene.children, true).some((h) => h.object.visible && !h.object.isSprite && !h.object.isPoints)) v++;
        }
        worst = Math.max(worst, v / 160);
      }
      if (worst > 0) out.push([t0, set, key, worst]);
    }
    return out;
  });
  for (const [t, set, key, v] of rows) {
    const line = `void: ${set} ${key} at ${t.toFixed(1)} s: ${(100 * v).toFixed(0)}% of the frame`;
    if (OUTDOOR.includes(set)) bad.push(line); else console.log('(backdrop) ' + line);
  }
  bad.forEach((b) => console.log(b));
  console.log(bad.length ? `${bad.length} problem(s)` : 'contact, entrance, start and void checks pass');
  await browser.close(); server.close();
  process.exit(bad.length ? 1 : 0);
})();
