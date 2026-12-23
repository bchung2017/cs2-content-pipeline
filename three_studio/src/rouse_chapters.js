// The long film in upright chapters of a minute or two (--shot rouse_ch1 ... rouse_ch5): each is a run of whole sections of
// rouse_long.js, shown as it is there. src/rouse_chapters.json names the sections (from, up to); a chapter starts on its
// first word and stops `tail` seconds after its last. rouse_chapters_audio.py cuts the sound at the same two times.
import { buildShot as long, FPS } from './rouse_long.js';

export const chapter = (n) => async (aspect) => {
  const [film, edit] = await Promise.all([long(aspect), fetch('./src/rouse_chapters.json').then((r) => r.json())]);
  const tl = film.timeline, S = [...tl.sections, tl.duration], [a, b] = edit.chapters[n].sections;
  const last = tl.lines.filter((l) => l.start < S[b] - 0.01).pop();
  const from = S[a], to = Math.min(S[b], last.end + edit.tail);
  return {
    fps: FPS, duration: to - from,
    get scene() { return film.scene; }, get camera() { return film.camera; },
    update(t) { film.update(from + t); },
    overlay(g, t, W, H) { film.overlay(g, from + t, W, H); },
  };
};
