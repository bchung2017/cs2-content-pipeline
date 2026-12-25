#!/usr/bin/env python3
"""Sound for the chapter shorts (src/rouse_chapters.js): the long film's own mix, cut where src/rouse_chapters.json cuts
the picture. Nothing is generated here. Every clip is already in out/long_audio (rouse_long_audio.py gen).

  ./rouse_chapters_audio.py mix   out/rouse_ch<N>.mp4 -> out/rouse_ch<N>_audio.mp4, for every chapter that has been rendered"""
import json, os, subprocess, sys
from rouse_long_audio import HERE, TIMELINE, sound


def spans():
    edit, tl = json.load(open(f'{HERE}/src/rouse_chapters.json')), json.load(open(TIMELINE))
    S = tl['sections'] + [tl['duration']]
    for c in edit['chapters']:
        a, b = c['sections']
        last = [l for l in tl['lines'] if l['start'] < S[b] - 0.01][-1]
        yield S[a], min(S[b], last['end'] + edit['tail'])


def mix():
    tl = json.load(open(TIMELINE))
    ins, graph = sound(tl)
    body = f'{HERE}/out/rouse_body.wav'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo', *ins, '-filter_complex', graph,
                    '-map', '[a]', '-ar', '48000', '-ac', '2', '-t', str(tl['duration']), body], check=True)
    for n, (a, b) in enumerate(spans(), 1):
        video, d = f'{HERE}/out/rouse_ch{n}.mp4', b - a
        if not os.path.exists(video):
            print(f'no out/rouse_ch{n}.mp4: skipped'); continue
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', video, '-ss', f'{a:.3f}', '-t', f'{d:.3f}', '-i', body,
                        '-af', f'afade=t=in:d=0.03,afade=t=out:st={d - 0.35:.3f}:d=0.35', '-map', '0:v', '-map', '1:a',
                        '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-t', f'{d:.3f}', '-movflags', '+faststart',
                        f'{HERE}/out/rouse_ch{n}_audio.mp4'], check=True)
        print(f'wrote out/rouse_ch{n}_audio.mp4  ({a:.2f} to {b:.2f} of the body, {d:.1f} s)')


if __name__ == '__main__':
    mix() if sys.argv[1:] == ['mix'] else sys.exit(__doc__)
