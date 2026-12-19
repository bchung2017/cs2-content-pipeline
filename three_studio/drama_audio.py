#!/usr/bin/env python3
"""Narration, sound effects and timing for the drama film (src/drama.js).
  ./drama_audio.py gen        narration with word timings + sound effects into out/drama_audio/ (spends ElevenLabs credits)
  ./drama_audio.py timeline   lay the lines end to end and write src/drama_timeline.json (free)
  ./drama_audio.py mix        mix the audio onto out/drama.mp4 -> out/drama_audio.mp4 (free)
A caption is "text shown" or ("text shown", "text spoken"). *word* is a keyword; a leading ~ marks a quotation."""
import base64, json, os, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
A = os.path.join(HERE, 'out', 'drama_audio')
TIMELINE = os.path.join(HERE, 'src', 'drama_timeline.json')
VOICE = 'vKTPT0THaTJraigygFKb'
API = 'https://api.elevenlabs.io/v1'
GAP, TAIL = 0.3, 2.2   # silence between lines, and picture held after the last one

LINES = [
    ['*Two men* are dragging', 'a third out of a *fire.*', 'They can stand the heat', 'for a *few seconds.*', "*It's enough.*"],
    ['The man they saved', 'is *not* going to live.', 'Everyone in the room', 'knows it.', '*So does he.*'],
    ['He asks for his *will*', 'to be written.', "He can't hold a *pen.*"],
    ['They feed him water', 'from a *teaspoon.*', '*A drop,*', 'then a *sentence.*'],
    ['First, his *family.*', 'Then his *friends.*', 'Then the *two men*', 'who just pulled him', 'out of the fire.', 'He puts them', '*in his will.*'],
    ["Then *everything* that's left:", 'to the *poor* of his county,', 'and to its *roads.*', 'He had walked into Pennsylvania', 'with *one dollar*', 'in his pocket.'],
    ['A *doctor* arrives.', 'He asks for the *truth.*', ('~"Henry, you will', 'Henry, you will'), '~have to *die,*', ('~and that *soon.*"', 'and that soon.')],
    ['A *clergyman* offers', 'to pray with him.', 'He says *no.*', ('~"My account is', 'My account is'), '~already *made up.*', '~If I am a *debtor,*',
     '~it would be *cowardly*', ('~to ask for *credits* now."', 'to ask for credits now.')],
    ['*Five hours*', 'after the explosion,', 'he is *dead.*'],
    ['And the will', 'is *worthless.*', 'Under the law,', 'a deathbed gift to charity', 'is *void.*', 'The money belongs', 'to his *father.*'],
    ['A *judge* goes', 'to tell the father', 'what his son *wanted.*'],
    ['The father takes', ('*$8,000,*', 'eight thousand dollars,'), 'and *gives up* the rest.'],
    ['*Two men* walked', 'into a fire.', 'A dying man', '*paid them back,*', 'then paid *everyone.*', 'His father', '*finished the job.*', 'That fund is', '*still running* today.'],
]
SFX = {
    'fire': (12, 'Huge oil fire roaring continuously, deep rumble, crackling, wind, no music'),
    'room': (10, 'Quiet wooden cabin at night, a large fire roaring far away outside, faint creaks, no voices, no music'),
    'quill': (4, 'Quill pen scratching slowly on paper, close, quiet room'),
    'stamp': (1, 'Single heavy rubber stamp thud on a wooden desk'),
    'steps': (5, 'Slow footsteps of one man walking on a gravel path, outdoors, quiet morning, birds far away'),
}

def shown(c): return c if isinstance(c, str) else c[0]
def spoken(c): return (c if isinstance(c, str) else c[1]).lstrip('~').replace('*', '')

def post(url, body):
    key = os.environ.get('ELEVENLABS_API_KEY')
    cmd = ['curl', '-sS', '--fail-with-body', '-H', 'Content-Type: application/json', '-X', 'POST', url, '-d', json.dumps(body)]
    if key: cmd += ['-H', f'xi-api-key: {key}']
    return subprocess.run(cmd, check=True, capture_output=True).stdout

def gen():
    os.makedirs(A, exist_ok=True)
    for i, line in enumerate(LINES, 1):
        text = ' '.join(spoken(c) for c in line)
        r = json.loads(post(f'{API}/text-to-speech/{VOICE}/with-timestamps?output_format=mp3_44100_128',
                            {'text': text, 'model_id': 'eleven_multilingual_v2', 'voice_settings': {'speed': 1.2}}))
        open(f'{A}/line{i}.mp3', 'wb').write(base64.b64decode(r['audio_base64']))
        json.dump(r['alignment'], open(f'{A}/line{i}.json', 'w'))
        print('line', i, len(text), 'chars')
    for name, (secs, prompt) in SFX.items():
        open(f'{A}/{name}.mp3', 'wb').write(post(f'{API}/sound-generation', {'text': prompt, 'duration_seconds': secs, 'prompt_influence': 0.5}))
        print('sfx', name)

def duration(path):
    return float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path],
                                check=True, capture_output=True, text=True).stdout)

def timeline():
    t, lines, captions = 0.25, [], []
    for i, line in enumerate(LINES, 1):
        al = json.load(open(f'{A}/line{i}.json'))
        starts, ends, inside = [], [], False
        for ch, a, b in zip(al['characters'], al['character_start_times_seconds'], al['character_end_times_seconds']):
            if ch.isspace(): inside = False
            elif not inside: starts.append(a); ends.append(b); inside = True
            else: ends[-1] = b
        counts = [len(spoken(c).split()) for c in line]
        assert sum(counts) == len(starts), (i, sum(counts), len(starts))
        first = [sum(counts[:k]) for k in range(len(line))]
        chunk_starts = [round(t + starts[k], 3) for k in first]
        end = round(t + ends[-1], 3)
        for k, c in enumerate(line):
            stop = chunk_starts[k + 1] - 0.03 if k + 1 < len(line) else end + 0.25
            captions.append([chunk_starts[k], round(stop, 3), shown(c).lstrip('~'), '#ff8a4d' if shown(c).startswith('~') else '#ffd23f'])
        lines.append({'start': round(t, 3), 'end': end, 'chunks': chunk_starts})
        t += duration(f'{A}/line{i}.mp3') + GAP
    out = {'duration': round(lines[-1]['end'] + TAIL, 2), 'lines': lines, 'captions': captions}
    json.dump(out, open(TIMELINE, 'w'), indent=1)
    print('duration', out['duration'], 'lines', [l['start'] for l in lines])

def mix():
    tl = json.load(open(TIMELINE))
    L, D = tl['lines'], tl['duration']
    ins, parts, names = ['-i', f'{HERE}/out/drama.mp4'], [], []
    def add(file, chain, loop=False):
        nonlocal ins
        ins += (['-stream_loop', '-1'] if loop else []) + ['-i', f'{A}/{file}.mp3']
        n = len(names) + 1
        parts.append(f'[{n}]{chain}[a{n}]'); names.append(f'[a{n}]')
    for i, l in enumerate(L, 1):
        add(f'line{i}', f"adelay={int(l['start'] * 1000)}:all=1")
    def bed(file, a, b, vol):   # a looped background between film times a and b
        add(file, f'atrim=0:{b - a:.2f},volume={vol},afade=t=in:d=0.5,afade=t=out:st={b - a - 0.7:.2f}:d=0.7,adelay={int(a * 1000)}:all=1', loop=True)
    def hit(file, a, vol):
        add(file, f'volume={vol},adelay={int(a * 1000)}:all=1')
    bed('fire', 0, L[1]['start'], 0.42)
    bed('room', L[1]['start'], L[5]['start'], 0.30)
    bed('room', L[6]['start'], L[10]['start'], 0.30)
    hit('quill', L[2]['start'] + 0.2, 0.35)
    hit('quill', L[4]['start'], 0.35)
    hit('stamp', L[9]['chunks'][4] + 0.25, 0.9)
    bed('steps', L[10]['start'], L[11]['start'], 0.45)
    bed('fire', L[12]['start'], L[12]['chunks'][2], 0.30)
    graph = '; '.join(parts) + f"; {''.join(names)}amix=inputs={len(names)}:normalize=0,apad,afade=t=out:st={D - 1.2:.2f}:d=1.2,alimiter=limit=0.95[a]"
    subprocess.run(['ffmpeg', '-v', 'error', '-y', *ins, '-filter_complex', graph, '-map', '0:v', '-map', '[a]',
                    '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-t', str(D), f'{HERE}/out/drama_audio.mp4'], check=True)
    print('wrote out/drama_audio.mp4')

{'gen': gen, 'timeline': timeline, 'mix': mix}.get(sys.argv[1] if len(sys.argv) > 1 else '', lambda: sys.exit(__doc__))()
