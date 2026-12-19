"""Bakes a small Mantaflow fire+smoke sim headless and writes it as an OpenVDB sequence.

  blender -b --factory-startup --python-exit-code 1 -P mantaflow_bake_test.py -- --cache DIR [--res 32] [--frames 40]

DIR must not already hold a cache: clearing a bake from a script crashes Blender (issue #89063), so use a fresh
folder per run. Prints wall time, peak memory, the VDB files written and their grid names.
"""
import argparse
import glob
import json
import os
import resource
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
import common  # noqa: E402

ap = argparse.ArgumentParser()
ap.add_argument('--cache', required=True)
ap.add_argument('--res', type=int, default=32)
ap.add_argument('--frames', type=int, default=40)
a = ap.parse_args(common.script_args())
if os.path.isdir(a.cache) and os.listdir(a.cache):
    sys.exit(f'{a.cache} is not empty. Use a fresh cache folder per bake.')
os.makedirs(a.cache, exist_ok=True)

scene = common.new_scene()
scene.frame_start, scene.frame_end = 1, a.frames

dom = common.box(scene, 'domain', (8, 8, 16), (0, 0, 8))
d = dom.modifiers.new('fluid', 'FLUID')
d.fluid_type = 'DOMAIN'
d = d.domain_settings
d.domain_type = 'GAS'
d.resolution_max = a.res
d.cfl_condition = 4.0            # the default is unstable since 4.2 (Quick Smoke sets the same)
d.use_noise = False
d.vorticity = 0.2
d.burning_rate = 0.75
d.flame_smoke = 1.0
d.cache_type = 'ALL'             # REPLAY cannot be baked from a script
d.cache_data_format = 'OPENVDB'
d.cache_directory = a.cache
d.cache_frame_start, d.cache_frame_end = 1, a.frames

src = common.box(scene, 'source', (1.2, 1.2, 0.6), (0, 0, 0.6))
f = src.modifiers.new('fluid', 'FLUID')
f.fluid_type = 'FLOW'
f = f.flow_settings
f.flow_type = 'BOTH'
f.flow_behavior = 'INFLOW'
f.fuel_amount = 1.5
f.temperature = 2.0
f.smoke_color = (0.02, 0.02, 0.02)
f.use_initial_velocity = True
f.velocity_coord = (0, 0, 6)

for o in scene.objects:
    o.select_set(False)
dom.select_set(True)
bpy.context.view_layer.objects.active = dom
t0 = time.time()
with bpy.context.temp_override(active_object=dom, object=dom, selected_objects=[dom]):
    r = bpy.ops.fluid.bake_all()
secs = time.time() - t0

vdbs = sorted(glob.glob(os.path.join(a.cache, '**', '*.vdb'), recursive=True))
if len(vdbs) < a.frames:
    raise RuntimeError(f'bake returned {r} but wrote {len(vdbs)} VDB files, expected {a.frames}')
import openvdb  # noqa: E402  (bundled with Blender)
grids = sorted(g.name for g in openvdb.readAllGridMetadata(vdbs[-1]))
result = {'blender': bpy.app.version_string, 'resolution': a.res, 'frames': a.frames, 'bake_seconds': round(secs, 1),
          'vdb_files': len(vdbs), 'vdb_dir': os.path.dirname(vdbs[0]), 'grids': grids,
          'cache_mb': round(sum(os.path.getsize(p) for p in vdbs) / 1e6, 1),
          'peak_rss_mb': round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / (1e6 if sys.platform == 'darwin' else 1e3))}
json.dump(result, open(os.path.join(a.cache, 'bake.json'), 'w'), indent=1)
print('BAKE OK', json.dumps(result))
