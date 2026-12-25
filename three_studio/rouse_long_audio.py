#!/usr/bin/env python3
"""Narration, sound effects and timing for the long Rouse film (src/rouse_long.js), after drama_audio.py.
The narration is read from scripts/rouse_long.md: every paragraph after the cold open is one TTS line, word for word.
The cold open is the published 15 s film (samples/oil_1861_15s.mp4), which keeps its own sound.
  ./rouse_long_audio.py gen        narration with word timings + sound effects into out/long_audio/ (spends ElevenLabs credits)
  ./rouse_long_audio.py timeline   lay the lines end to end and write src/rouse_long_timeline.json (free)
  ./rouse_long_audio.py estimate   the same from word counts, no audio needed (for building the picture)
  ./rouse_long_audio.py mix        mix onto out/rouse_long.mp4, put the cold open first -> out/rouse_long_audio.mp4 (free)
  ./rouse_long_audio.py mix --land  the same on out/rouse_long_land.mp4, wide cold open (out/film_land.mp4) -> out/rouse_long_land_audio.mp4 (free)"""
import base64, hashlib, json, os, re, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
A = os.path.join(HERE, 'out', 'long_audio')
SCRIPT = os.path.join(HERE, 'scripts', 'rouse_long.md')
TIMELINE = os.path.join(HERE, 'src', 'rouse_long_timeline.json')
VOICE = 'vKTPT0THaTJraigygFKb'
API = 'https://api.elevenlabs.io/v1'
SPEED = 1.1
GAP, SECTION_GAP, LEAD, TAIL = 0.45, 1.1, 0.6, 4.5   # silences: between lines, before a section, at the start, picture after the end


BEATS = {}


def sections():
    """[(heading, [paragraph, ...]), ...] for every section after the cold open, text exactly as in the script."""
    body = open(SCRIPT).read().split('\n## Sources')[0]
    out = []
    for block in re.split(r'^## ', body, flags=re.M)[2:]:
        head, *rest = block.split('\n')
        paras = []
        for p in (q.strip() for q in rest):
            beat = re.fullmatch(r'\[beat ([\d.]+)\]', p)   # a pause for the picture, after the paragraph above it
            if beat: BEATS[paras[-1].replace('..', '.')] = float(beat.group(1))
            elif p and not p.startswith('['): paras.append(p)
        # The one typo in the approved script: a doubled full stop. Not a change of wording.
        out.append((head, [p.replace('..', '.') for p in paras]))
    return out


# ---- Captions. The shown text is the spoken text with numbers in figures and keywords marked.
NUMBERS = [   # spoken -> shown, longest first; every one is read aloud exactly as on the left
    ('a dollar thirty and two dollars fifty', '$1.30 and $2.50'), ('sixty-nine and a half feet', '69½ feet'),
    ('a hundred and eighty-six thousand dollars', '$186,000'), ('a hundred and fifty barrels', '150 barrels'),
    ('three thousand barrels', '3,000 barrels'), ('two thousand barrels', '2,000 barrels'), ('three and four thousand', '3,000 and 4,000'),
    ('five hundred dollars', '$500'), ('one hundred dollars', '$100'), ('a thousand barrels', '1,000 barrels'),
    ('fifty cents', '50 cents'), ('ten dollars', '$10'), ('ten cents', '10 cents'), ('two dollars', '$2'), ('two million', '2 million'),
    ('twenty times', '20 times'), ('sixty or seventy feet', '60 or 70 feet'), ('eighteen or twenty minutes', '18 or 20 minutes'),
    ('twenty-three clauses', '23 clauses'), ('sixteen miles', '16 miles'), ('seventy-five wells', '75 wells'),
    ('eight hundred wells', '800 wells'), ('fifty yards', '50 yards'), ('twenty feet', '20 feet'), ('six-inch', '6-inch'),
    ('six thousand', '6,000'), ('Forty barrels', '40 barrels'), ('Ten barrels', '10 barrels'), ('Forty,', '40,'),
    ('Fifteen months', '15 months'), ('five hours', '5 hours'), ('Five hundred', '$500'), ('Nineteen people', '19 people'),
    ('says fifteen', 'says 15'), ('a dozen', 'a dozen'), ('eight men', '8 men'), ('thirty-seven', '37'), ('twenty-two', '22'), ('three days', '3 days'),
    ('April seventeenth', 'April 17'), ('Five days', '5 days'), ('twenty', '20'), ('one more week', 'one more week'),
]
KEYS = ['whale oil', 'camphene', 'coal', 'Edwin Drake', 'hand pump', 'kitchen', 'rush', 'Derricks', 'boiler', 'boilers',
        'natural gas', 'pressure', 'flows by itself', 'cannot see it at all', 'Civil War', 'Henry Rouse', 'shingles', 'George Dimick', 'Wisconsin', 'clerk and cashier',
        'monstrous', 'They need barrels', 'still lit', 'An acre', 'ravine', 'mud', 'Niagara Falls', 'manure', 'stops for good',
        'not burned', 'his will', 'spoon', 'his father', 'hired boy', 'black mare', 'roads', 'poor', 'mother', 'dead', 'creek',
        'contents', 'one fire at a time', 'will held', 'signed his claim away', 'Youngsville', 'still there', 'Clause nineteen',
        'Two gentlemen', 'hard enough times', 'Titusville', 'Oil Creek', 'gas', 'fizz', 'opened the bottle', "Anthony's Hotel",
        'Warren County', 'credits', 'die', 'cowardly', 'debtor', 'safe', 'nursing home', "children's centre", 'clause eight',
        'Fort Sumter', 'first great gusher', 'Rouse Estate', 'lamp', 'gallon', 'western Pennsylvania', 'safety rule']
WEAK = {'a', 'an', 'the', 'of', 'to', 'and', 'or', 'in', 'on', 'at', 'for', 'by', 'from', 'with', 'is', 'it', 'he', 'his', 'but',
        'as', 'that', 'so', 'into', 'than', 'its', 'their', 'be', 'you', 'we', 'they', 'what', 'who', 'which', 'has', 'was',
        'were', 'are', 'had', 'have', 'him', 'them', 'any', 'every', 'more', 'about', 'over', 'there', 'this', 'one', 'two'}
TARGET, MAX_CHARS = 18, 28


def width(words):
    return len(shown(' '.join(words)).replace('*', ''))


def chunks(para):
    """Split a paragraph into caption chunks of whole spoken words: [[word, ...], ...].
    Sentences always end a caption; inside a sentence the breaks are chosen to keep captions near TARGET characters,
    never inside a number or a name, and preferably after a comma and not after a small word."""
    words = para.split()
    protected = [n.lower() for n, _ in NUMBERS if len(n.split()) > 1] + [k.lower() for k in KEYS if len(k.split()) > 1]
    tokens, i = [], 0   # each token is a list of words that stay together
    while i < len(words):
        take = 1
        for ph in sorted(protected, key=lambda x: -len(x.split())):
            n = len(ph.split())
            if re.sub(r'[.,?!:;"]', '', ' '.join(words[i:i + n])).lower() == re.sub(r'[.,?!:;"]', '', ph):
                take = n; break
        tokens.append(words[i:i + take]); i += take
    sentences, cur = [], []
    for t in tokens:
        cur.append(t)
        if re.search(r'[.?!:;]"?$', t[-1]): sentences.append(cur); cur = []
    if cur: sentences.append(cur)

    def name_pair(a, b):
        return a[-1][:1].isupper() and b[0][:1].isupper() and not re.search(r'[.,?!:;"]$', a[-1])
    out = []
    for sent in sentences:
        n = len(sent)
        best = [0.0] + [float('inf')] * n
        prev = [0] * (n + 1)
        for j in range(1, n + 1):
            for i in range(j - 1, -1, -1):
                seg = [w for t in sent[i:j] for w in t]
                wd = width(seg)
                if wd > MAX_CHARS and j - i > 1: break
                cost = (wd - TARGET) ** 2 * 0.1 + (1000 if wd > MAX_CHARS else 0)
                if j < n:   # a break after this segment
                    last = seg[-1]
                    if last.lower().strip('"') in WEAK: cost += 40
                    if name_pair(sent[j - 1], sent[j]): cost += 80
                    if re.search(r',"?$', last): cost -= 12
                if j - i == 1 and len(seg) == 1 and wd < 8: cost += 25
                if best[i] + cost < best[j]: best[j], prev[j] = best[i] + cost, i
        segs, j = [], n
        while j: segs.append((prev[j], j)); j = prev[j]
        for i, j in reversed(segs): out.append([w for t in sent[i:j] for w in t])
    return out


def shown(text):
    marks = []
    def keep(fig):
        marks.append(fig); return f'\x01{len(marks) - 1}\x02'
    for spoken, fig in NUMBERS:
        text = re.sub(r'\b' + re.escape(spoken) + r'(?=\W|$)', lambda m: keep('*' + fig + '*'), text, flags=re.I)
    keys = '|'.join(re.escape(k) for k in sorted(KEYS, key=len, reverse=True))
    text = re.sub(r"(?<![\w'])(" + keys + r")(?![\w'])", lambda m: keep('*' + m.group(0) + '*'), text, flags=re.I)
    text = re.sub('\x01(\\d+)\x02', lambda m: marks[int(m.group(1))], text)
    # Punctuation after a keyword goes inside its marks, so the caption does not set it apart as a word.
    text = re.sub(r'(\*[^*]+)\*([.,?!:;"]+)', r'\1\2*', text)
    return re.sub(r'(^|\s)"\*', r'\1*"', text).replace('* *', ' ')


def lines():
    """[{'section': i, 'text': spoken, 'chunks': [[spoken words], ...]}, ...]"""
    out = []
    for s, (_, paras) in enumerate(sections()):
        for p in paras:
            out.append({'section': s, 'text': p, 'chunks': chunks(p)})
    return out


def clip(line):
    """File stem for a line's audio, named after its text: a line that has not changed is not generated again."""
    return 't' + hashlib.sha1(line['text'].encode()).hexdigest()[:12]


def post(url, body):
    key = os.environ.get('ELEVENLABS_API_KEY')
    cmd = ['curl', '-sS', '--fail-with-body', '-H', 'Content-Type: application/json', '-X', 'POST', url, '-d', json.dumps(body)]
    if key: cmd += ['-H', f'xi-api-key: {key}']
    return subprocess.run(cmd, check=True, capture_output=True).stdout


SFX = {
    'room': (12, 'Quiet room at night, an oil lamp hissing softly, faint wooden creaks, no voices, no music'),
    'valley': (12, 'Outdoor valley, distant steam engines chugging, a creek running, wind, no music'),
    'pump': (6, 'Slow creaking hand pump, wooden and iron, liquid gurgling, outdoors'),
    'gusher': (8, 'Deep ground rumble, then a powerful continuous roar of liquid blasting out of the earth under pressure, heavy spray'),
    'clock': (10, 'Old clock ticking steadily, close, quiet, outdoors at dusk'),
    'explosion': (5, 'Massive fuel explosion, deep boom, then roaring fire, distant'),
    'fire': (12, 'Huge oil fire roaring continuously, deep rumble, crackling, wind, no music'),
    'quill': (4, 'Quill pen scratching slowly on paper, close, quiet room'),
    'creek': (10, 'Slow creek water flowing over stones, quiet, outdoors'),
    'birds': (10, 'Quiet countryside morning, birds far away, light wind, no music'),
}


def gen():
    os.makedirs(A, exist_ok=True)
    for i, line in enumerate(lines(), 1):
        if os.path.exists(f'{A}/{clip(line)}.json'): continue   # re-running only fetches what is missing
        r = json.loads(post(f'{API}/text-to-speech/{VOICE}/with-timestamps?output_format=mp3_44100_128',
                            {'text': line['text'], 'model_id': 'eleven_multilingual_v2', 'voice_settings': {'speed': SPEED}}))
        open(f'{A}/{clip(line)}.mp3', 'wb').write(base64.b64decode(r['audio_base64']))
        json.dump(r['alignment'], open(f'{A}/{clip(line)}.json', 'w'))
        print('line', i, len(line['text']), 'chars')
    for name, (secs, prompt) in SFX.items():
        if os.path.exists(f'{A}/{name}.mp3'): continue
        open(f'{A}/{name}.mp3', 'wb').write(post(f'{API}/sound-generation', {'text': prompt, 'duration_seconds': secs, 'prompt_influence': 0.5}))
        print('sfx', name)


def duration(path):
    return float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path],
                                check=True, capture_output=True, text=True).stdout)


def word_times(i, line, estimate):
    """Start and end of every spoken word, relative to the start of the line, and the line's audio length."""
    if estimate:   # about 3 words a second, as the voice reads at SPEED; longer after punctuation
        starts, ends, t = [], [], 0.0
        for w in line['text'].split():
            starts.append(t); t += 0.051 * len(w.strip('.,?!:;"')) + 0.064; ends.append(t)
            t += 0.22 if re.search(r'[.?!:]"?$', w) else 0.1 if w.endswith(',') else 0.013
        return starts, ends, t
    al = json.load(open(f'{A}/{clip(line)}.json'))
    starts, ends, inside = [], [], False
    for ch, a, b in zip(al['characters'], al['character_start_times_seconds'], al['character_end_times_seconds']):
        if ch.isspace(): inside = False
        elif not inside: starts.append(a); ends.append(b); inside = True
        else: ends[-1] = b
    return starts, ends, duration(f'{A}/{clip(line)}.mp3')


def timeline(estimate=False):
    t, out_lines, captions, section_starts = LEAD, [], [], []
    for i, line in enumerate(lines(), 1):
        if len(section_starts) <= line['section']:
            if out_lines: t += SECTION_GAP
            section_starts.append(round(t, 3))
        starts, ends, length = word_times(i, line, estimate)
        counts = [len(c) for c in line['chunks']]
        assert sum(counts) == len(starts), (i, sum(counts), len(starts))
        assert ' '.join(' '.join(c) for c in line['chunks']) == line['text'], i
        first = [sum(counts[:k]) for k in range(len(counts))]
        chunk_starts = [round(t + starts[k], 3) for k in first]
        end = round(t + ends[-1], 3)
        inside = False   # inside a quotation
        for k, c in enumerate(line['chunks']):
            stop = chunk_starts[k + 1] - 0.03 if k + 1 < len(counts) else end + 0.25
            text = ' '.join(c)
            quote = inside or '"' in text
            inside = (inside + text.count('"')) % 2 == 1
            captions.append([chunk_starts[k], round(stop, 3), shown(text), '#ff8a4d' if quote else '#ffd23f'])
        out_lines.append({'start': round(t, 3), 'end': end, 'chunks': chunk_starts, 'text': line['text'],
                          'words': [round(t + a, 3) for a in starts]})
        t += length + GAP + BEATS.get(line['text'], 0)
    out = {'estimate': estimate, 'duration': round(out_lines[-1]['end'] + TAIL, 2), 'sections': section_starts,
           'lines': out_lines, 'captions': captions}
    json.dump(out, open(TIMELINE, 'w'), indent=1)
    print('duration', out['duration'], 'sections', section_starts)


def sound(tl):
    """The body's sound for ffmpeg: the inputs that follow input 0, and a filter graph that ends in [a]."""
    assert not tl['estimate'], 'timeline is an estimate: run gen and timeline first'
    L, S, D = tl['lines'], tl['sections'], tl['duration']
    ins, parts, names = [], [], []
    def add(file, chain, loop=False):
        nonlocal ins
        ins += (['-stream_loop', '-1'] if loop else []) + ['-i', f'{A}/{file}.mp3']
        n = len(names) + 1
        parts.append(f'[{n}]{chain}[a{n}]'); names.append(f'[a{n}]')
    for i, l in enumerate(L, 1):
        add(clip(l), f"adelay={int(l['start'] * 1000)}:all=1")
    def bed(file, a, b, vol):
        add(file, f'atrim=0:{b - a:.2f},volume={vol},afade=t=in:d=0.8,afade=t=out:st={b - a - 1:.2f}:d=1,adelay={int(a * 1000)}:all=1', loop=True)
    def hit(file, a, vol):
        add(file, f'volume={vol},adelay={int(a * 1000)}:all=1')
    cue = cues(tl)
    bed('room', 0, S[1], 0.22)                       # the lamp
    hit('pump', cue['pump'], 0.3)
    bed('valley', S[2], S[3], 0.22)                  # the rush
    bed('valley', S[4] + 4, cue['gush'], 0.16)       # the hotel evening
    hit('gusher', cue['gush'], 0.35)
    bed('clock', S[5], S[6], 0.3)                    # eighteen minutes
    hit('explosion', S[6], 0.9)
    bed('fire', S[6] + 1.5, S[7], 0.32)
    bed('fire', S[7], S[8], 0.1)                     # the nineteen: the fire, far off
    bed('fire', S[8], cue['out'], 0.26)              # three days, until it is buried
    bed('birds', cue['out'], S[9], 0.2)
    bed('creek', S[9], S[10], 0.22)
    bed('birds', S[10], D, 0.2)
    return ins, '; '.join(parts) + f"; {''.join(names)}amix=inputs={len(names)}:normalize=0,apad,afade=t=out:st={D - 1.5:.2f}:d=1.5,alimiter=limit=0.95[a]"


def mix(land=False):
    sfx = '_land' if land else ''
    tl = json.load(open(TIMELINE))
    D = tl['duration']
    ins, graph = sound(tl)
    body = f'{HERE}/out/rouse_long{sfx}_body.mp4'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{HERE}/out/rouse_long{sfx}.mp4', *ins, '-filter_complex', graph, '-map', '0:v', '-map', '[a]',
                    '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-t', str(D), body], check=True)
    # The cold open, unchanged, then the body. Both are 1080x1920 (or 1920x1080 with --land) at 30 fps; re-encode once so the join is clean.
    if land:
        # The landscape cold open: the wide picture of the film, with the published film's sound.
        ins0 = ['-i', f'{HERE}/out/film_land.mp4', '-i', f'{HERE}/samples/oil_1861_15s.mp4']
        fg = '[0:v][1:a][2:v][2:a]concat=n=2:v=1:a=1[v][a]'
        ins0 += ['-i', body]
    else:
        ins0 = ['-i', f'{HERE}/samples/oil_1861_15s.mp4', '-i', body]
        fg = '[0:v][0:a][1:v][1:a]concat=n=2:v=1:a=1[v][a]'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', *ins0, '-filter_complex', fg, '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-crf', '20',
                    '-preset', 'medium', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart',
                    f'{HERE}/out/rouse_long{sfx}_audio.mp4'], check=True)
    print(f'wrote out/rouse_long{sfx}_audio.mp4')


def cues(tl):
    """Film times the sound is laid to; the same moments rouse_long.js cuts on."""
    def at(text, k=0):
        for l in tl['lines']:
            if l['text'].startswith(text): return l['chunks'][k]
        raise KeyError(text)
    buried = next(l for l in tl['lines'] if l['text'].startswith('In the end they put'))['end']
    return {'pump': at('It does not gush'), 'gush': at('Just after supper'), 'out': buried + 7.0}


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else ''
    {'gen': gen, 'timeline': timeline, 'estimate': lambda: timeline(True), 'mix': lambda: mix('--land' in sys.argv[2:])}.get(cmd, lambda: sys.exit(__doc__))()
