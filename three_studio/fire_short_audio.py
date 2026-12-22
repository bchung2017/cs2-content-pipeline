#!/usr/bin/env python3
"""Sound for the 15 s fire short (src/fire_short.js): the long film's narration and effects, cut as src/fire_short.json says.
Nothing is generated here. Every clip is already in out/long_audio (rouse_long_audio.py gen).

  ./fire_short_audio.py mix   out/fire_short.mp4 -> out/fire_short_audio.mp4"""
import json, subprocess, sys
from rouse_long_audio import A, HERE, TIMELINE, clip, word_times


def mix():
    edit, tl = json.load(open(f'{HERE}/src/fire_short.json')), json.load(open(TIMELINE))
    D = edit['duration']
    ins, parts, names = ['-i', f'{HERE}/out/fire_short.mp4'], [], []
    def add(file, chain, loop=False):
        nonlocal ins
        ins += (['-stream_loop', '-1'] if loop else []) + ['-i', f'{A}/{file}.mp3']
        n = len(names) + 1
        parts.append(f'[{n}]{chain}[a{n}]'); names.append(f'[a{n}]')
    for v in edit['voice']:
        l = next(l for l in tl['lines'] if l['text'].startswith(v['say']))
        chain = ''
        if 'words' in v:   # a sentence out of a longer paragraph: stop in the pause before the next one
            stop = word_times(0, l, False)[0][v['words']] - 0.03
            chain = f'atrim=0:{stop:.3f},afade=t=out:st={stop - 0.04:.3f}:d=0.04,'
        add(clip(l), f"{chain}adelay={int(v['at'] * 1000)}:all=1")
    for s in edit['sound']:
        if 'to' in s:
            a, n = s.get('from', 0), s['to'] - s['at']
            add(s['play'], f"atrim={a}:{a + n:.2f},asetpts=PTS-STARTPTS,volume={s['vol']},afade=t=in:d=0.3,afade=t=out:st={n - 0.4:.2f}:d=0.4,adelay={int(s['at'] * 1000)}:all=1", loop=True)
        else:
            add(s['play'], f"volume={s['vol']},adelay={int(s['at'] * 1000)}:all=1")
    graph = '; '.join(parts) + f"; {''.join(names)}amix=inputs={len(names)}:normalize=0,apad,afade=t=out:st={D - 0.1:.2f}:d=0.1,alimiter=limit=0.95[a]"
    subprocess.run(['ffmpeg', '-v', 'error', '-y', *ins, '-filter_complex', graph, '-map', '0:v', '-map', '[a]',
                    '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-t', str(D), '-movflags', '+faststart',
                    f'{HERE}/out/fire_short_audio.mp4'], check=True)
    print('wrote out/fire_short_audio.mp4')


if __name__ == '__main__':
    mix() if sys.argv[1:] == ['mix'] else sys.exit(__doc__)
