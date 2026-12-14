"""Smoke test: build a 1080x1920 30 fps scene from factory-empty state, render one frame, check it.

  blender -b --factory-startup --python-exit-code 1 -P smoke_test.py -- [--out DIR] [--engine CYCLES|EEVEE] [--samples 32]
"""
import argparse
import json
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
import common  # noqa: E402

ap = argparse.ArgumentParser()
ap.add_argument('--out', default=os.path.join(os.getcwd(), 'out', 'smoke'))
ap.add_argument('--engine', choices=['CYCLES', 'EEVEE'], default='CYCLES')
ap.add_argument('--samples', type=int, default=32)
a = ap.parse_args(common.script_args())

scene = common.new_scene()
common.dusk_world(scene)

ground = common.link(scene, bpy.data.objects.new('ground', bpy.data.meshes.new('ground')))
ground.data.from_pydata([(-200, -200, 0), (200, -200, 0), (200, 200, 0), (-200, 200, 0)], [], [(0, 1, 2, 3)])

# stand-in for the derrick: a 4-sided tapered tower, 22 m tall
tower = common.link(scene, bpy.data.objects.new('tower', bpy.data.meshes.new('tower')))
b, t, h = 3.0, 0.6, 22.0
tower.data.from_pydata(
    [(-b, -b, 0), (b, -b, 0), (b, b, 0), (-b, b, 0), (-t, -t, h), (t, -t, h), (t, t, h), (-t, t, h)], [],
    [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)])

sun = common.link(scene, bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')))
sun.data.energy = 2.0
sun.data.color = (1.0, 0.55, 0.3)
sun.rotation_euler = (1.35, 0.0, 0.9)

common.camera(scene, (0, -55, 6), (0, 0, 13), lens=28)
device = common.use_cycles(scene, a.samples) if a.engine == 'CYCLES' else common.use_eevee(scene, a.samples)

path = os.path.join(a.out, 'smoke_0001.png')
t0 = time.time()
common.render_frame(scene, 1, path)
secs = time.time() - t0
stats = common.check_frame(path)
if stats['size'] != (common.W, common.H):
    raise RuntimeError(f'wrong size {stats["size"]}')
result = {'blender': bpy.app.version_string, 'engine': a.engine, 'device': device, 'samples': a.samples,
          'seconds': round(secs, 2), 'frame': path, **stats}
json.dump(result, open(os.path.join(a.out, 'smoke.json'), 'w'), indent=1)
print('SMOKE TEST OK', json.dumps(result))
