"""Shared helpers for the headless Blender scripts. Target: Blender 5.2 LTS.

Run every script as:
  blender -b --factory-startup --python-exit-code 1 -P <script>.py -- <args>
"""
import os
import sys

import bpy
import numpy as np

W, H, FPS = 1080, 1920, 30
GPU_TYPES = ('METAL', 'OPTIX', 'CUDA', 'HIP', 'ONEAPI')


def script_args():
    return sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def new_scene(res_percent=100):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    r = scene.render
    r.resolution_x, r.resolution_y, r.resolution_percentage = W, H, res_percent
    r.fps = FPS
    r.image_settings.media_type = 'IMAGE'   # 5.0+: must be set before file_format
    r.image_settings.file_format = 'PNG'
    return scene


def link(scene, obj):
    scene.collection.objects.link(obj)
    return obj


def node_tree(datablock):
    """Empty node tree of a material or world."""
    if datablock.node_tree is None:
        datablock.use_nodes = True
    nt = datablock.node_tree
    nt.nodes.clear()
    return nt


def dusk_world(scene, strength=0.6):
    """Orange horizon fading to deep blue overhead."""
    world = bpy.data.worlds.new('dusk')
    scene.world = world
    nt = node_tree(world)
    n = nt.nodes
    coord = n.new('ShaderNodeTexCoord')
    sep = n.new('ShaderNodeSeparateXYZ')
    ramp = n.new('ShaderNodeValToRGB')
    bg = n.new('ShaderNodeBackground')
    out = n.new('ShaderNodeOutputWorld')
    e = ramp.color_ramp.elements
    e[0].position, e[0].color = 0.0, (0.95, 0.38, 0.12, 1)
    e[1].position, e[1].color = 0.45, (0.02, 0.035, 0.11, 1)
    mid = e.new(0.12)
    mid.color = (0.30, 0.16, 0.22, 1)
    bg.inputs['Strength'].default_value = strength
    nt.links.new(coord.outputs['Generated'], sep.inputs[0])
    nt.links.new(sep.outputs['Z'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], bg.inputs['Color'])
    nt.links.new(bg.outputs['Background'], out.inputs['Surface'])
    return world


def camera(scene, location, target, lens=35.0):
    cam = link(scene, bpy.data.objects.new('camera', bpy.data.cameras.new('camera')))
    cam.data.lens = lens
    cam.data.clip_end = 5000
    cam.location = location
    aim = link(scene, bpy.data.objects.new('aim', None))
    aim.location = target
    c = cam.constraints.new('TRACK_TO')
    c.target, c.track_axis, c.up_axis = aim, 'TRACK_NEGATIVE_Z', 'UP_Y'
    scene.camera = cam
    return cam


def use_cycles(scene, samples=64, want_gpu=True):
    """Returns the device actually used: a GPU backend name or 'CPU'."""
    scene.render.engine = 'CYCLES'
    cy = scene.cycles
    cy.samples = samples
    cy.use_adaptive_sampling = True
    cy.use_denoising = True
    device = 'CPU'
    if want_gpu:
        prefs = bpy.context.preferences.addons['cycles'].preferences
        for t in GPU_TYPES:
            try:
                prefs.compute_device_type = t
            except TypeError:
                continue   # backend not in this build
            prefs.get_devices()   # the device list is empty in background mode until this is called
            devs = [d for d in prefs.devices if d.type == t]
            if devs:
                for d in prefs.devices:
                    d.use = d.type == t
                device = t
                break
        else:
            prefs.compute_device_type = 'NONE'
    cy.device = 'GPU' if device != 'CPU' else 'CPU'
    return device


def use_eevee(scene, samples=32):
    scene.render.engine = 'BLENDER_EEVEE'
    scene.eevee.taa_render_samples = samples
    return 'GPU'


def render_frame(scene, frame, path):
    scene.frame_set(frame)
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    return path


def frame_stats(path):
    """mean, max and standard deviation of a rendered frame's RGB, 0..1."""
    if not os.path.exists(path):
        raise RuntimeError(f'render did not write {path}')
    img = bpy.data.images.load(path)
    px = np.empty(img.size[0] * img.size[1] * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    size = tuple(img.size)
    bpy.data.images.remove(img)
    rgb = px.reshape(-1, 4)[:, :3]
    return {'size': size, 'mean': float(rgb.mean()), 'max': float(rgb.max()), 'std': float(rgb.std())}


def check_frame(path, min_max=0.05, min_std=0.01):
    """Fails on a black or flat frame."""
    s = frame_stats(path)
    if s['max'] < min_max or s['std'] < min_std:
        raise RuntimeError(f'{path} looks black or flat: {s}')
    return s


def box(scene, name, size, location):
    """Axis-aligned box mesh, size = (x, y, z) full extents, centred on location."""
    sx, sy, sz = (s / 2 for s in size)
    v = [(x, y, z) for z in (-sz, sz) for y in (-sy, sy) for x in (-sx, sx)]
    f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    me = bpy.data.meshes.new(name)
    me.from_pydata(v, [], f)
    ob = link(scene, bpy.data.objects.new(name, me))
    ob.location = location
    return ob
