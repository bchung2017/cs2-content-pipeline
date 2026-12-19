"""Fire render timing test: imports a VDB sequence, shades it as fire with black smoke at dusk, renders a few
1080x1920 frames in EEVEE and Cycles, and estimates the time for a 60 s video (1,800 frames).

  blender -b --factory-startup --python-exit-code 1 -P fire_test.py -- --vdb-dir DIR [options]

  --vdb-dir DIR        folder holding the .vdb sequence (searched recursively; the largest numbered set is used)
  --engine BOTH        EEVEE, CYCLES or BOTH
  --frames 10          frames to render per engine
  --first N            first sequence frame to render (default: 40% into the sequence, where there is fire)
  --res-percent 100    render size as a percentage of 1080x1920
  --cycles-samples 64  --eevee-samples 32
  --height 30          metres the volume is scaled to
  --up Z               Z or Y: which axis is up in the VDB files (try Y if the fire lies on its side)
  --cpu                keep Cycles on the CPU even when a GPU is found
  --out DIR            default ./out/fire_test

Writes <out>/<engine>/f_NNNN.png and <out>/fire_test_<engine>.json. BOTH runs each engine in its own Blender
process (EEVEE aborts the whole process on a machine without a GPU) and merges them into <out>/fire_test.json.
"""
import argparse
import glob
import json
import math
import os
import re
import statistics
import subprocess
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
from mathutils import Vector  # noqa: E402
import common  # noqa: E402

VIDEO_FRAMES = 60 * common.FPS
DENSITY_NAMES = ('density', 'smoke', 'dens')
FLAME_NAMES = ('flame', 'flames', 'fire', 'temperature', 'heat', 'emission', 'fuel')

ap = argparse.ArgumentParser()
ap.add_argument('--vdb-dir', required=True)
ap.add_argument('--engine', choices=['EEVEE', 'CYCLES', 'BOTH'], default='BOTH')
ap.add_argument('--frames', type=int, default=10)
ap.add_argument('--first', type=int)
ap.add_argument('--res-percent', type=int, default=100)
ap.add_argument('--cycles-samples', type=int, default=64)
ap.add_argument('--eevee-samples', type=int, default=32)
ap.add_argument('--height', type=float, default=30.0)
ap.add_argument('--up', choices=['Z', 'Y'], default='Z')
ap.add_argument('--cpu', action='store_true')
ap.add_argument('--out', default=os.path.join(os.getcwd(), 'out', 'fire_test'))
a = ap.parse_args(common.script_args())


def summary(results):
    print(f'\ngrids: {results.get("grids")}  (density: {results.get("density_grid")}, flames: {results.get("flame_grid")})')
    for eng, r in results['engines'].items():
        if 'seconds_per_frame' in r:
            print(f'{eng:7s} {r["device"]:6s} {r["seconds_per_frame"]:8.2f} s/frame  ->  {r["hours_for_60s_video"]:.2f} h for '
                  f'{VIDEO_FRAMES} frames' + (f'   (stopped: {r["error"]})' if 'error' in r else ''))
        else:
            print(f'{eng:7s} did not render: {r.get("error")}')
    return any('seconds_per_frame' in r for r in results['engines'].values())


if a.engine == 'BOTH':
    args = common.script_args()
    if '--engine' in args:
        i = args.index('--engine')
        del args[i:i + 2]
    merged = {'engines': {}}
    for eng in ('EEVEE', 'CYCLES'):
        part = os.path.join(a.out, f'fire_test_{eng.lower()}.json')
        if os.path.exists(part):
            os.remove(part)
        code = subprocess.run([bpy.app.binary_path, '-b', '--factory-startup', '--python-exit-code', '1',
                               '-P', os.path.abspath(__file__), '--'] + args + ['--engine', eng, '--out', a.out]).returncode
        if os.path.exists(part):
            one = json.load(open(part))
            engines = merged['engines']
            merged = {**one, 'engines': {**engines, **one['engines']}}
        else:
            merged['engines'][eng] = {'error': f'Blender exited with code {code} before writing a result '
                                               '(EEVEE needs a GPU; on a CPU-only machine it aborts)'}
    os.makedirs(a.out, exist_ok=True)
    json.dump(merged, open(os.path.join(a.out, 'fire_test.json'), 'w'), indent=1)
    ok = summary(merged)
    print('FIRE TEST DONE' if ok else 'FIRE TEST FAILED', os.path.join(a.out, 'fire_test.json'))
    sys.exit(0 if ok else 1)


def find_sequence(root):
    """The largest set of .vdb files in one folder that differ only by a frame number."""
    sets = {}
    for p in glob.glob(os.path.join(root, '**', '*.vdb'), recursive=True):
        m = re.match(r'^(.*?)(\d+)(\.vdb)$', os.path.basename(p))
        key = (os.path.dirname(p), m.group(1) if m else os.path.basename(p))
        sets.setdefault(key, []).append((int(m.group(2)) if m else 0, p))
    if not sets:
        sys.exit(f'no .vdb files under {root}')
    return [p for _, p in sorted(max(sets.values(), key=len))]


def pick(names, wanted):
    low = {n.lower(): n for n in names}
    for w in wanted:
        for k, n in low.items():
            if k == w:
                return n
    for w in wanted:
        for k, n in low.items():
            if w in k:
                return n
    return None


def world_bounds(scene, obj):
    obj_eval = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    pts = [obj_eval.matrix_world @ Vector(c) for c in obj_eval.bound_box]
    lo = Vector(min(p[i] for p in pts) for i in range(3))
    hi = Vector(max(p[i] for p in pts) for i in range(3))
    return lo, hi


def fire_material(density_grid, flame_grid):
    mat = bpy.data.materials.new('fire')
    nt = common.node_tree(mat)
    n = nt.nodes
    out = n.new('ShaderNodeOutputMaterial')
    vol = n.new('ShaderNodeVolumePrincipled')
    vol.inputs['Color'].default_value = (0.015, 0.012, 0.01, 1)   # black oil smoke
    vol.inputs['Density'].default_value = 6.0
    vol.inputs['Density Attribute'].default_value = density_grid or ''
    vol.inputs['Blackbody Intensity'].default_value = 0.0
    if flame_grid:
        attr = n.new('ShaderNodeAttribute')
        attr.attribute_name = flame_grid
        ramp = n.new('ShaderNodeValToRGB')
        e = ramp.color_ramp.elements
        e[0].position, e[0].color = 0.0, (0.6, 0.03, 0.0, 1)
        e[1].position, e[1].color = 1.0, (1.0, 0.85, 0.45, 1)
        mid = e.new(0.35)
        mid.color = (1.0, 0.28, 0.02, 1)
        gain = n.new('ShaderNodeMath')
        gain.operation = 'MULTIPLY'
        gain.inputs[1].default_value = 40.0
        nt.links.new(attr.outputs['Fac'], ramp.inputs['Fac'])
        nt.links.new(attr.outputs['Fac'], gain.inputs[0])
        nt.links.new(ramp.outputs['Color'], vol.inputs['Emission Color'])
        nt.links.new(gain.outputs['Value'], vol.inputs['Emission Strength'])
    nt.links.new(vol.outputs['Volume'], out.inputs['Volume'])
    return mat


files = find_sequence(a.vdb_dir)
first = a.first or max(1, int(len(files) * 0.4))
first = min(first, max(1, len(files) - a.frames + 1))
frames = list(range(first, min(len(files), first + a.frames - 1) + 1))

scene = common.new_scene(a.res_percent)
scene.frame_start, scene.frame_end = 1, len(files)
common.dusk_world(scene, strength=0.25)

vol = bpy.data.volumes.new('fire')
vol.filepath = files[0]
vol.is_sequence = len(files) > 1
vol.frame_duration = len(files)
vol.frame_start = 1
fire = common.link(scene, bpy.data.objects.new('fire', vol))
if a.up == 'Y':
    fire.rotation_euler = (math.pi / 2, 0, 0)

scene.frame_set(frames[len(frames) // 2])
vol.grids.load()
grid_names = [g.name for g in vol.grids]
density_grid, flame_grid = pick(grid_names, DENSITY_NAMES), pick(grid_names, FLAME_NAMES)
if not density_grid and not flame_grid:
    sys.exit(f'no density or flame grid among {grid_names}')
fire.data.materials.append(fire_material(density_grid, flame_grid))

# scale the volume to --height metres and stand it on the ground at the origin
lo, hi = world_bounds(scene, fire)
if hi.z - lo.z < 1e-6:
    sys.exit(f'the volume is empty at frame {scene.frame_current}; pass --first')
s = a.height / (hi.z - lo.z)
fire.scale = (s, s, s)
bpy.context.view_layer.update()
lo, hi = world_bounds(scene, fire)
fire.location -= Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))

ground = common.box(scene, 'ground', (2000, 2000, 0.2), (0, 0, -0.1))
gm = bpy.data.materials.new('ground')
gt = common.node_tree(gm)
bsdf = gt.nodes.new('ShaderNodeBsdfPrincipled')
bsdf.inputs['Base Color'].default_value = (0.05, 0.04, 0.03, 1)
bsdf.inputs['Roughness'].default_value = 0.9
gt.links.new(bsdf.outputs['BSDF'], gt.nodes.new('ShaderNodeOutputMaterial').inputs['Surface'])
ground.data.materials.append(gm)
common.box(scene, 'derrick_stand_in', (3, 3, 12), (-a.height * 0.35, 0, 6)).data.materials.append(gm)

lens = 35.0
dist = (a.height * 1.35 / 2) / math.tan(math.atan(18.0 / lens))   # portrait: the 36 mm sensor side is vertical
common.camera(scene, (0, -dist, a.height * 0.2), (0, 0, a.height * 0.48), lens=lens)

results = {'blender': bpy.app.version_string, 'vdb_dir': os.path.abspath(a.vdb_dir), 'sequence_files': len(files),
           'grids': grid_names, 'density_grid': density_grid, 'flame_grid': flame_grid, 'frames': frames,
           'resolution': [common.W * a.res_percent // 100, common.H * a.res_percent // 100], 'engines': {}}
for eng in [a.engine]:
    r = {'frames': []}
    results['engines'][eng] = r
    try:
        if eng == 'CYCLES':
            r['device'] = common.use_cycles(scene, a.cycles_samples, want_gpu=not a.cpu)
            r['samples'] = a.cycles_samples
        else:
            r['device'] = common.use_eevee(scene, a.eevee_samples)
            r['samples'] = a.eevee_samples
            ee = scene.eevee
            for prop, val in (('volumetric_end', 2000.0), ('volumetric_tile_size', '2'), ('volumetric_samples', 128)):
                if hasattr(ee, prop):
                    setattr(ee, prop, val)
        for fr in frames:
            path = os.path.join(a.out, eng.lower(), f'f_{fr:04d}.png')
            t0 = time.time()
            common.render_frame(scene, fr, path)
            secs = time.time() - t0
            r['frames'].append({'frame': fr, 'seconds': round(secs, 2), **common.check_frame(path)})
            print(f'[{eng}] frame {fr}: {secs:.1f} s', flush=True)
    except Exception as ex:   # an engine that cannot run here (EEVEE without a GPU) must not hide the other one
        r['error'] = f'{type(ex).__name__}: {ex}'
        print(f'[{eng}] FAILED: {r["error"]}', flush=True)
    t = [f['seconds'] for f in r['frames']]
    if t:
        steady = t[1:] or t   # the first frame also pays for shader compilation and scene sync
        r['first_frame_seconds'] = t[0]
        r['seconds_per_frame'] = round(statistics.mean(steady), 2)
        r['hours_for_60s_video'] = round(statistics.mean(steady) * VIDEO_FRAMES / 3600, 2)

os.makedirs(a.out, exist_ok=True)
part = os.path.join(a.out, f'fire_test_{a.engine.lower()}.json')
json.dump(results, open(part, 'w'), indent=1)
if not summary(results):
    sys.exit(1)
print('FIRE TEST DONE', part)
