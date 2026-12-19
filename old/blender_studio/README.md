# Blender studio: headless render tests

Scripts for the animated-Shorts work (first subject: the 1861 Rouse oil well fire). They are unrelated to `cs2pipe`
and live here only until that work has its own repo. Background: `reports/Claude Blender fire animation pipeline.md`.

Everything targets **Blender 5.2 LTS** (tested on 5.2.5) and runs without a window:

```bash
blender -b --factory-startup --python-exit-code 1 -P <script>.py -- <args>
```

On a Mac, `blender` is `/Applications/Blender.app/Contents/MacOS/Blender`.

| script | what it does |
|---|---|
| `smoke_test.py` | builds a 1080x1920 30 fps scene from nothing, renders one frame, fails if it is black, flat or the wrong size |
| `mantaflow_bake_test.py` | bakes a small fire+smoke simulation to an OpenVDB sequence and reports time, memory and grid names |
| `fire_test.py` | imports any VDB sequence, shades it as fire with black smoke at dusk, renders a few frames in EEVEE and Cycles, and estimates the time for a 60 s video |
| `common.py` | shared scene, camera, engine and frame-check helpers |

## The 10-frame fire test on the Mac

1. Install Blender 5.2.5 LTS from blender.org.
2. Download **Gasoline Explosion** (751 MB, CC0) from <https://jangafx.com/software/embergen/download/free-vdb-animations>.
   It is a `.rar`; The Unarchiver opens it, or `brew install unar` then `unar Gasoline_Explosion_01.rar`.
3. Run, pointing `--vdb-dir` at the unpacked folder:

```bash
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 -P fire_test.py -- --vdb-dir ~/Downloads/Gasoline_Explosion_01 --out ~/fire_test
```

It prints seconds per frame and hours for 1,800 frames per engine, and writes the frames to `~/fire_test/eevee/` and
`~/fire_test/cycles/` with the numbers in `~/fire_test/fire_test.json`.

Things to check in the frames:
- **Fire lying on its side:** add `--up Y`.
- **No fire, only smoke (or the reverse):** the printed `grids:` line shows the grid names in the files and which two
  were picked. The script looks for names like `density` and `flame`/`flames`/`temperature`.
- **Empty frames:** pass `--first N` to start at a sequence frame where the explosion is under way.

This script has only been run on Linux with Cycles on the CPU, against a Mantaflow bake. The Mac path, Metal, EEVEE
and the JangaFX files are untested.

## Measured in the cloud container (4 CPU cores, 15 GB, no GPU), Blender 5.2.5

| test | result |
|---|---|
| Smoke test, Cycles CPU, 32 samples, 1080x1920 | 17 s for the frame |
| Mantaflow bake, 32 divisions, 40 frames | 1 s |
| Mantaflow bake, 64 divisions, 100 frames | 6 s, 355 MB peak memory, 39 MB cache |
| Mantaflow bake, 128 divisions, 100 frames | 35 s, 508 MB peak memory, 121 MB cache |
| Fire frame, Cycles CPU, 64 samples, 1080x1920 (128-division bake) | 74 s per frame, so about 37 h for 1,800 frames |
| Fire frame, EEVEE | does not run: EEVEE needs a GPU and aborts Blender without one |

`bpy.ops.fluid.bake_all()` works in background mode on 5.2.5 with cache type All and the domain active and selected.
`samples/` holds one frame from the smoke test and one from the fire test, plus the fire test's JSON.
