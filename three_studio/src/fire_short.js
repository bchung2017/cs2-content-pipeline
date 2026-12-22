// The fire in 15 s, upright: an edit of the long film. Every picture and every spoken sentence is the long film's own
// (rouse_long.js and its timeline). src/fire_short.json says which and when: `voice` places a sentence of the script
// (its opening words; `words` if it is not the whole paragraph), `picture` cuts to the long film at a sentence, a few
// tenths before or after it is spoken there. fire_short_audio.py cuts the sound from the same file.
import { buildShot as long, FPS, card, CREAM, GOLD, CAPTION_Y } from './rouse_long.js';
import { drawCaptions } from './captions.js';

const smooth = (x) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };

export async function buildShot(aspect) {
  const [film, edit] = await Promise.all([long(aspect), fetch('./src/fire_short.json').then((r) => r.json())]);
  const tl = film.timeline;
  const line = (p) => { const l = tl.lines.find((l) => l.text.startsWith(p)); if (!l) throw new Error(`not in the script: ${p}`); return l; };
  // A sentence keeps the captions it has in the long film, moved to where it is spoken here.
  const captions = edit.voice.flatMap(({ at, say, words }) => {
    const l = line(say), end = words ? l.words[words] : l.end + 0.3;
    return tl.captions.filter((c) => c[0] > l.start - 0.01 && c[0] < end - 0.01).map(([a, b, ...rest]) => [a - l.start + at, b - l.start + at, ...rest]);
  });
  const cuts = edit.picture.map(({ at, from: [say, lead] }) => [at, line(say).start + lead]);
  // No caption runs into the next one, or hangs on for a moment over the next picture.
  captions.forEach((c, i) => {
    if (captions[i + 1]) c[1] = Math.min(c[1], captions[i + 1][0] - 0.03);
    const next = cuts.find(([at]) => at > c[0]);
    if (next && c[1] > next[0] && c[1] - next[0] < 0.3) c[1] = next[0];
  });
  const there = (t) => { let i = cuts.length - 1; while (i > 0 && cuts[i][0] > t) i--; return cuts[i][1] + t - cuts[i][0]; };
  return {
    fps: FPS, duration: edit.duration,
    get scene() { return film.scene; }, get camera() { return film.camera; },
    update(t) { film.update(there(t)); },
    overlay(g, t, W, H) {
      film.overlay(g, there(t), W, H, []);
      card(g, W, H, 0.5, 0.12, [['April 17, 1861', GOLD, 84, 900], ['Oil Creek, Pennsylvania', CREAM, 52]], 1 - smooth((t - (cuts[1][0] - 0.35)) / 0.3));
      drawCaptions(g, t, W, H, captions, CAPTION_Y);
    },
  };
}
