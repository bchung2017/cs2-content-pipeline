# Scripted / procedural Blender video pipelines and free assets (state as of 2026-12-14)

Method note for the report writer: about 20 search/fetch calls. Four pages were read in full (YouTube Help altered/synthetic page, Poly Haven licence page, google-research/kubric repo page, threedle/ll3m repo page). Everything else below is taken from search-result summaries of the linked pages, not from a full read; those items are marked "(search summary)". Nothing was installed or run. Items older than 2025 are marked "(older)".

## 1. Open-source frameworks for programmatic / procedural Blender scene and animation generation

### Takeaway
The well-known frameworks (Infinigen, BlenderProc, Kubric) are synthetic-data generators, not narrative-animation tools; for a 60 s historical short, plain `bpy` scripts run headless (optionally with Geometry Nodes authored via geometry-script) are the practical base, with Infinigen worth a look only as a source of procedural terrain/vegetation code under a permissive licence.

### Cited Findings
- Infinigen (Princeton) is a procedural generator of 3D scenes built on Blender, free and open source under BSD 3-Clause. (search summary) — [PyPI infinigen](https://pypi.org/project/infinigen/)
- The official docs are now titled "Infinigen 2.0"; 2.0 is alpha, the docs recommend pinning `infinigen==2.0.0a4` and warn that interfaces may change before the full 2.0 release. Release date of 2.0.0a4 not found. (search summary) — [Infinigen docs](https://infinigen.cs.princeton.edu/docs/latest/index.html)
- The 1.x changelog lists v1.11.0 "Update to Blender == 4.2.0" and a later v1.14.0. (search summary) — [Infinigen CHANGELOG](https://infinigen.cs.princeton.edu/docs/latest/_sources/CHANGELOG.md)
- Infinigen Indoors (2024, older) added procedural interiors; original Infinigen (2023, older) targets photorealistic natural worlds for computer-vision training data. — [CG Channel 2025 repost](https://www.cgchannel.com/2025/06/open-source-tool-infinigen-indoors-generates-procedural-3d-interiors/); [arXiv 2306.09310 (ar5iv)](https://ar5iv.labs.arxiv.org/html/2306.09310)
- BlenderProc (DLR) is GPL-3.0; newest release found is 2.8.0, which upgrades to Blender 4.2.1 and appears to date from 2024; no 2025 or 2026 release was found. (search summary) — [BlenderProc releases](https://github.com/DLR-RM/BlenderProc/releases)
- A third-party package-health page gives BlenderProc a maintenance sub-score of 5/25 with 2.8.0 as latest. Aggregator, low authority. (search summary) — [depscope.dev](https://depscope.dev/pkg/pypi/blenderproc)
- Kubric (Google Research) is Apache-2.0, 2.9k stars, 562 commits, 70 open issues, no GitHub releases; README says it employs Blender 2.93. Page read directly. — [google-research/kubric](https://github.com/google-research/kubric)
- Kubric is a Python framework that drives PyBullet (physics) and Blender (rendering) to generate annotated photorealistic scenes, designed to scale to thousands of machines (CVPR 2022, older). — [CVPR 2022 paper](https://openaccess.thecvf.com/content/CVPR2022/papers/Greff_Kubric_A_Scalable_Dataset_Generator_CVPR_2022_paper.pdf)
- Kubric PyPI builds found are `kubric-nightly` from 2021-2022 and describe it as not an official Google product. (search summary, older) — [PyPI kubric-nightly](https://pypi.org/project/kubric-nightly/2022.8.28)
- geometry-script (carson-katri) is a Python scripting API for Blender Geometry Nodes; its docs say new nodes in new Blender versions become available without updating the add-on. An aggregator lists last push as 2024-10-27 (synced April 2025). (search summary) — [geometry-script repo](https://github.com/carson-katri/geometry-script); [docs](https://carson-katri.github.io/geometry-script); [ecosyste.ms](https://awesome.ecosyste.ms/projects/github.com%2Fcarson-katri%2Fgeometry-script)
- Sverchok is described as node-based visual programming for parametric 3D modelling; no dated status found. (search summary) — [trendshift listing](https://trendshift.io/repositories/180490)
- The Blender developers held Geometry Nodes workshops in July and September 2025, i.e. the built-in node system is under active core development. (titles only, search summary) — [code.blender.org Sept 2025](https://code.blender.org/?p=13007); [July 2025](https://code.blender.org/?p=12790)

### Inferences
- Kubric (Blender 2.93, nightlies ending 2022) and BlenderProc (no release since about 2024, GPL-3.0) are poor foundations for a new narrative pipeline in late 2026: both are organised around dataset annotations (segmentation, depth, flow), not shots, cameras-as-storytelling or character animation.
- Infinigen is the only one with directly relevant content (terrain, water, trees, sky, fire/weather simulation were features of the 2023 release per the original paper), but 2.0 is alpha and it is heavy; treat it as a code quarry or an offline generator of a baked creek-valley `.blend`, not as a runtime dependency.
- BSD-3 (Infinigen) and Apache-2.0 (Kubric) code can be borrowed into a private pipeline freely; GPL-3.0 (BlenderProc, MPFB code, most Blender add-ons) only matters if the pipeline code itself is distributed, since rendered video is not covered by the GPL of the tool.
- For this project a thin in-house layer (scene builder functions + shot list JSON + `blender -b -P`) is likely less work than adapting any of these.

### Gaps
- Animation Nodes: no source on current status was found. From prior knowledge (unverified this session) it was largely unmaintained after Blender 2.9x/3.x; treat as deprecated until checked.
- Sverchok licence and 2025-2026 commit activity not confirmed.
- No maintained "Manim for Blender" library was found. A PyPI package named `nodebpy` surfaced in results but was not examined.
- "blender-cli-rendering" (yuki-koyama) was not looked up; status unknown.
- Whether Infinigen 2.0 still ships the fire/smoke and terrain modules of 1.x, and its supported Blender version, was not verified.
- Exact last-commit dates for Kubric, BlenderProc, geometry-script were not obtained.

## 2. LLM-to-Blender research and tools (text-to-scene, text-to-animation)

### Takeaway
Research systems (SceneCraft, 3D-GPT, BlenderAlchemy, L3GO, LL3M) show that LLMs can write and iteratively refine `bpy` code, but most have no usable code or depend on hosted/paid models; the practically useful artefact is blender-mcp (MIT), which lets a coding agent drive a live Blender session and pull Poly Haven assets during authoring.

### Cited Findings
- SceneCraft (Hu et al., ICML 2024, older): LLM agent that converts text to Blender Python; builds a scene graph, translates relations into numerical layout constraints, renders, and uses a vision-language model (GPT-V) to critique and refine; handles scenes with up to about a hundred assets; maintains a growing library of reusable "spatial skill" functions; reports 45.1% and 40.9% CLIP-score improvements over BlenderGPT. (search summary) — [arXiv 2403.01248](https://arxiv.org/abs/2403.01248v1); [PMLR v235](https://proceedings.mlr.press/v235/hu24g.html)
- SceneCraft authors state the code has not been released. (search summary) — [arXiv 2403.01248 HTML](https://arxiv.org/html/2403.01248v1)
- 3D-GPT (2023, older): LLM agents drive procedural 3D modelling in Blender (it builds on procedural generators rather than free-form code). Project page chuny1.github.io/3DGPT; one news article says code is on the project page, but no GitHub repo was found. (search summary) — [arXiv 2310.12945](https://arxiv.org/html/2310.12945v2); [The Decoder](https://the-decoder.com/3d-gpt-generates-3d-worlds-in-blender/)
- BlenderAlchemy (2024, older): VLM-guided iterative editing of Blender programs (materials, lighting); paper points to a project site for code. Repo not confirmed. (search summary) — [arXiv 2404.17672](https://arxiv.org/abs/2404.17672v3)
- L3GO (2024; NAACL 2025 demo): language agents with "chain-of-3D-thoughts" for unconventional objects, built on a Blender-based environment (SimpleBlenv); NAACL demo lists code at github.com/runopti/L3GO. Not verified by opening the repo. (search summary) — [NAACL 2025 demo PDF](https://preview.aclanthology.org/corrections-2025-06/2025.naacl-demo.37.pdf)
- BlenderGPT (gd3kr, 2023, older): add-on that turns prompts into `bpy` code via the OpenAI API; MIT per a Habr write-up; forks exist (CADgpt, hc-psy/blender-gpt). (search summary) — [CADgpt fork crediting gd3kr/BlenderGPT](https://github.com/kwlaial/CADgpt); [Habr](https://habr.com/ru/post/725196)
- LL3M (threedle, arXiv 2508.08228, August 2025): multi-agent system where pretrained LLMs write Python that generates 3D assets in Blender 4.4. The public repo contains only client code and a Blender add-on that depend on a hosted server; the repo states "we have discontinued the LL3M server" because the model used in the paper was retired. Licence is an "Academic and Evaluation License Agreement". Page read directly. — [threedle/ll3m](https://github.com/threedle/ll3m); [arXiv 2508.08228](https://arxiv.org/html/2508.08228v1)
- blender-mcp (ahujasid): MIT-licensed Model Context Protocol server + Blender add-on that lets an LLM client control Blender; optional Poly Haven integration downloads models, textures and HDRIs. Star counts reported by aggregators in Jan-Feb 2026 range from about 13.7k to 21.7k (sources disagree). (search summary) — [ahujasid/blender-mcp](https://github.com/ahujasid/blender-mcp); [Augment Code listing](https://www.augmentcode.com/mcp/blender-mcp); [ecosyste.ms](https://awesome.ecosyste.ms/projects/github.com%2Fahujasid%2Fblender-mcp)
- A Rodin (Hyper3D, paid generative 3D) integration fork of blender-mcp exists. (title only) — [DeemosTech/blender-mcp-rodin-integration](https://github.com/DeemosTech/blender-mcp-rodin-integration)
- mac999/blender-llm-addin is another LLM add-on surfaced by search; not examined. — [repo](https://github.com/mac999/blender-llm-addin)

### Inferences
- None of the research systems targets animation with narrative timing; they produce static scenes or single assets. No text-to-animated-short system with released code was found.
- The transferable ideas are architectural, not code: (a) scene graph then constraint solve then code (SceneCraft), (b) render-and-critique loop with a vision model, (c) a persistent library of vetted helper functions the LLM composes rather than writing raw `bpy` each time.
- Under a "$0 per video in paid AI generation" constraint, an LLM should be used at authoring time (a coding assistant writing reusable generator functions once, e.g. `make_derrick(height, style)`), not at render time per video. LL3M's shutdown is a concrete example of the risk of depending on a hosted model/server.
- blender-mcp is useful for interactive look development of the first scene (the operator already uses Claude Code); the result should be frozen into deterministic scripts, since MCP sessions are not reproducible batch jobs.

### Gaps
- Could not confirm public repos for BlenderAlchemy and 3D-GPT, nor whether L3GO's repo is complete.
- No search was run for other 2025-2026 work (e.g. text-to-4D, agentic "Blender copilots", official Blender or vendor MCP servers); there may be newer systems not captured here.
- No evidence gathered on how well current local/open-weight models write `bpy` code.

## 3. Existing automated short-form video pipelines that render with Blender

### Takeaway
No public end-to-end "script in, Blender-rendered vertical Short out" pipeline was found; open Shorts automation projects are ffmpeg/MoviePy compositors over stock or AI-generated footage, so the Blender stage has to be built in-house, with Blender Studio's open pipeline as the nearest structural reference for shot building.

### Cited Findings
- A targeted search for Blender + bpy + ffmpeg Shorts pipelines returned only ffmpeg/MoviePy-based projects; none used Blender headless as the render source. — [marvinvr/auto-yt-shorts](https://github.com/marvinvr/auto-yt-shorts); [addy-47/VideoOps README](https://raw.githubusercontent.com/addy-47/VideoOps/master/README.md); [the-rogue-marketing write-up](https://the-rogue-marketing.github.io/building-programmatic-short-form-video-engine-python-ffmpeg/)
- VideoOps: Python 3.10+, MoviePy on ffmpeg, ImageMagick for text effects, Google Cloud/Azure TTS modules, YouTube OAuth2 upload. (search summary) — [VideoOps README](https://raw.githubusercontent.com/addy-47/VideoOps/master/README.md)
- A self-hosted "FreeFaceless" pipeline is described as a strictly linear pipeline for faceless Shorts. (search summary) — [DEV write-up](https://dev.to/nils44344/how-i-built-a-free-self-hosted-pipeline-that-auto-generates-faceless-youtube-shorts-3je4)
- Typical documented architecture: script input, TTS, ffmpeg render compositing background video + subtitles + audio, upload via YouTube API. (search summary) — [DEV: 108 videos pipeline](https://dev.to/sakshi_bansal_02300624579/how-i-built-a-python-pipeline-that-publishes-youtube-videos-automatically-108-videos-proven-1536)
- One write-up describes a Python compositor calling ffmpeg via subprocess and suggests NVENC for faster encodes. (search summary) — [the-rogue-marketing](https://the-rogue-marketing.github.io/building-programmatic-short-form-video-engine-python-ffmpeg/)
- Blender Studio publishes its whole pipeline (docs, add-ons, scripts) as one open repository, `projects.blender.org/studio/blender-studio-pipeline`. (search summary) — [Blender Studio pipeline quick-start](https://studio.blender.org/pipeline/pipeline-overview/quick-start/setup); [blog](https://studio.blender.org/blog/the-blender-studio-pipeline)
- Its Blender Kitsu add-on enforces conventions, builds shots, manages production files and syncs with a Kitsu server; a Shot Builder creates task-specific shot files and is extended by per-project Python hooks. (search summary) — [Blender Kitsu add-on](https://studio.blender.org/tools/addons/blender_kitsu); [Building shots](https://studio.blender.org/pipeline/user-guide/project_tools/usage-build-shot)
- Flamenco is Blender Studio's distributed render manager; Kitsu is the task tracker. (search summary) — [pipeline usage](https://studio.blender.org/pipeline/pipeline-overview/quick-start/usage)
- Some Blender Studio pipeline docs are marked work in progress and last updated October 2023 (older). (search summary) — [pipeline introduction](https://studio.blender.org/tools/pipeline-overview/introduction)

### Inferences
- Blender Studio's tooling assumes a multi-artist studio with a Kitsu server; for a solo batch pipeline the reusable idea is the Shot Builder pattern (a script that assembles a shot `.blend` by linking assets + applying hooks), not the tooling itself.
- Because the operator's edit stage already consumes per-shot MP4s and handles captions, transitions and audio with ffmpeg/Pillow/numpy, Blender's Video Sequence Editor is unnecessary; Blender should emit one clip (or PNG sequence encoded by ffmpeg) per shot and nothing else.
- Narration timing should drive shot length: TTS audio durations per script beat give frame counts (seconds x 30), which become `frame_start`/`frame_end` in the shot list. This mirrors how the ffmpeg-based pipelines above sequence TTS then visuals.

### Gaps
- No GitHub repo, blog post or YouTube channel documenting a Blender-rendered automated Shorts pipeline was found in one search; a deeper search (YouTube, Blender Artists, Blender Conference 2024-2026 talk listings) was not done, so absence is weakly evidenced.
- No Blender Conference 2024-2026 talk on automated/procedural video production was retrieved.
- Render-time figures (EEVEE Next vs Cycles for 1800 frames at 1080x1920) were not researched.

## 4. Camera and shot automation in bpy

### Takeaway
Blender natively supports shot-list-style camera switching by binding cameras to timeline markers (data lives in `scene.timeline_markers[i].camera`), which a script can populate from JSON; no ready-made shot-list renderer was found, so the per-shot render loop is a small custom script.

### Cited Findings
- Markers are stored in the scene's `timeline_markers` collection and each marker has a `camera` attribute linking it to a camera object. (search summary) — [Blender Artists thread](https://blenderartists.org/t/python-api/691285)
- `bpy.ops.marker.camera_bind` binds the selected camera to a marker on the current frame (documented through Blender 5.1 API). (search summary) — [Blender 5.1 API, marker operators](https://docs.blender.org/api/5.1/bpy.ops.marker.html)
- Binding cameras to markers animates the active-camera selection, i.e. the value of `scene.camera`, during playback and render. (search summary) — [Blender PR 110139](https://projects.blender.org/blender/blender/pulls/110139)
- Blender will bind non-camera objects to markers and treat them as cameras, so scripts should validate object type. (search summary, older bug report) — [T79584](https://developer.blender.org/T79584)
- The existence of 5.1 API docs indicates Blender 5.x is the current series in 2026. — [Blender 5.1 API](https://docs.blender.org/api/5.1/bpy.ops.marker.html)

### Inferences
(The following are from general Blender Python API knowledge, not verified against docs in this session; property names should be checked against the 5.x API before coding.)
- Vertical framing: `scene.render.resolution_x = 1080`, `resolution_y = 1920`, `resolution_percentage = 100`, `scene.render.fps = 30`. With a portrait aspect, sensor fit and focal length need attention because the horizontal field of view becomes narrow; wide lenses (18-28 mm equivalent) or pulling back is typical for tall subjects like derricks, which suit 9:16 well.
- Shot list JSON to cameras: for each shot create a camera object, set `location`/`rotation_euler` or add a `TRACK_TO` constraint aimed at an empty, insert keyframes with `keyframe_insert(data_path="location", frame=...)` at shot start/end, and set interpolation/easing on the F-curves; simple dolly, crane and orbit moves are start/end pose pairs or a `FOLLOW_PATH` constraint on a curve.
- Depth of field: `cam.data.dof.use_dof = True`, `dof.focus_object = target`, `dof.aperture_fstop = ...`.
- Per-shot clips: rather than using marker binding plus one long render, loop over shots, set `scene.camera`, `scene.frame_start`, `scene.frame_end`, `scene.render.filepath`, then `bpy.ops.render.render(animation=True)`; writing PNG sequences and encoding with ffmpeg is more crash-tolerant than Blender's direct FFmpeg output and allows resuming. Marker binding remains useful for previewing the whole cut in the viewport.
- Run headless with `blender -b scene.blend -P render_shots.py -- shots.json` so the stage fits a batch pipeline; make each shot independently re-renderable so a changed shot does not force a full re-render.

### Gaps
- No complete open-source "shot list JSON to cameras to per-shot renders" script was found.
- API details above were not verified against Blender 5.x docs (there were API changes in 4.x/5.x, e.g. in the animation data model, that could affect F-curve access code).
- No sourced guidance found on camera-shake, easing libraries or cinematography presets for bpy.

## 5. Free asset sources and licences for monetised use; oil-field specific assets

### Takeaway
Poly Haven and ambientCG (both CC0) plus Megascans on Fab (free again since November 2026 under the Fab Standard License) cover terrain textures, skies and nature; no free CC-licensed 1860s wooden oil derrick was found, so derricks, engine houses and wooden tanks should be modelled procedurally in bpy.

### Cited Findings
- Poly Haven: all HDRIs, textures and 3D models are CC0; any purpose including commercial; no credit required; redistribution allowed. Site content other than assets (renders, logos, text) is protected and scraping without permission is prohibited by the ToS. Page read directly. — [Poly Haven licence](https://polyhaven.com/license)
- ambientCG: all assets under CC0 1.0 Universal; attribution optional. (search summary of official docs) — [ambientCG licence docs](https://docs.ambientcg.com/license)
- BlenderKit offers two licences, Royalty Free and CC0; everything downloaded can be used commercially; Royalty Free forbids reselling the asset in the same form (e.g. as a 3D model or in an asset pack). (search summary) — [BlenderKit licences](https://www.blenderkit.com/docs/licenses/); [licensing FAQ](https://www.blenderkit.com/docs/licenses/licensing-faq/)
- BlenderKit's free library was reported at over 48,000 models, materials and HDRIs in September 2025. (search summary) — [CG Channel](https://www.cgchannel.com/2025/09/get-over-48000-free-3d-models-materials-and-hdris-from-blenderkit/)
- Quixel Megascans: Epic made the library free again in November 2026, reported as permanent; the Fab Standard License allows commercial projects in "any game engine or tool", prohibits standalone redistribution, and the terms were updated to allow AI training on Megascans. (search summary) — [CG Channel Nov 2026](https://cgchannel.com/2026/11/epic-has-made-megascans-free-again-for-good-this-time); [Digital Production 2026-11-13](https://digitalproduction.com/2026/11/13/quixel-megascans-free-again)
- Megascans content obtained through the legacy Bridge route is covered by the old Epic Content License (free use limited to Unreal Engine); Fab Standard License was granted in addition for assets acquired via Quixel.com/Bridge per Epic's FAQ. (search summary; the two statements pull in different directions, check the FAQ) — [Quixel to Fab transition FAQ](https://forums.unrealengine.com/t/quixel-to-fab-transition-faqs/2033839)
- History: Megascans were free to claim only until end of 2024, then paid in 2025 (older). — [CG Channel Oct 2024](https://www.cgchannel.com/2024/10/epic-games-has-made-megascans-free-to-all-but-only-until-the-end-of-2024/)
- Sketchfab: licence is per model; filter for downloadable + CC0 or CC-BY and verify each; CC-BY requires credit; NC variants cannot be used commercially. A 2026 guide reports only CC-BY and Fab Standard content migrates to Fab. Secondary source, unverified against Sketchfab. (search summary) — [Cinevva comparison guide 2026](https://app.cinevva.com/guides/sketchfab-polyhaven-kenney)
- Kenney: catalogue listed as CC0 (all) by a secondary guide; Kenney's own licence page was not retrieved. (search summary) — [Cinevva free assets guide 2026](https://app.cinevva.com/guides/game-assets-guide)
- A curated list of CC0 asset sources exists. — [madjin/awesome-cc0](https://www.github.com/madjin/awesome-cc0)
- Derrick search: no free CC-licensed 19th-century wooden oil derrick turned up on Sketchfab; hits were a CC-BY stone-and-wood water well prop, oil drums and generic industrial packs. — [Sketchfab old well prop](https://sketchfab.com/3d-models/old-well-prop-asset-381848ce137c43ad945457dd5800497a); [Sketchfab industrial asset pack](https://sketchfab.com/3d-models/industrial-asset-pack-0edba07309ef4ff98e5bb4d0b858952c)
- Free3D lists oil derrick models as "royalty-free" (not CC; period/style unconfirmed); CGTrader and TurboSquid derricks are paid and mostly modern/steel. (search summary) — [Free3D oil derrick](https://free3d.com/3d-model/oil-derrick-112.html); [TurboSquid Oil Derrick 01 PBR](https://www.turbosquid.com/3d-models/oil-derrick-01-pbr-3d-model-2559082)
- The Oil Museum of Canada (Lambton County) publishes a 3D artifact of a wooden pulley that hung at the top of derricks; useful as period rigging reference. (search summary) — [Lambton Museums](https://lambtonmuseums.ca/en/oil-museum-of-canada/wooden-pulley-3d-artifact.aspx)

### Inferences
- An 1861 Oil Creek derrick is a tapered four-post timber tower with cross-bracing, a crown pulley, a walking beam and a small board-and-batten engine house; that is a few dozen scaled cubes and cylinders, i.e. about an afternoon of bpy code, parameterised by height, taper and bracing count. Wooden stave tanks (cylinder + hoops + plank normal map) and plank sheds are similar. Procedural modelling also yields unlimited variation for a crowded valley and avoids all licence tracking.
- Use CC0 libraries for what is hard to model: wood plank/bark/mud/grass PBR textures (ambientCG, Poly Haven), dusk HDRI skies (Poly Haven), trees, rocks and ground scatter (Poly Haven, Megascans via Fab).
- Licence hygiene for monetised Shorts: prefer CC0; if a CC-BY Sketchfab model is used, record author/URL/licence in the ledger and put the credit in the video description; avoid NC and "royalty-free" sites with unclear terms (Free3D).
- Keep a per-asset manifest (source URL, licence, date fetched) alongside the `.blend` library, since Fab/Megascans terms have changed three times in two years (free-to-claim 2024, paid 2025, free 2026).
- Fire and smoke are not an asset-library problem: Blender's Mantaflow simulation is costly at 1080x1920; stylised alternatives (emissive animated-noise shader planes, particle sprites, volumetric cubes with animated noise density) are cheaper and deterministic. This is from general knowledge, not sourced here.

### Gaps
- Smithsonian 3D (3d.si.edu, CC0 open-access subset) and Blender Studio open assets (CC-BY/CC0 character and prop libraries) were not searched; licences and relevant content unverified.
- No search was run for steam engine, horse/wagon, barrel, or period clothing models specifically.
- Kenney and Sketchfab licence statements come from a secondary guide, not the providers' pages.
- BlenderKit free-plan details (which assets are free vs paid "Full Plan") and whether the add-on can be driven headless were not checked.
- Fab Standard License Personal vs Professional tier thresholds come from forum posts only and were not verified against the Fab EULA.
- Historical accuracy references for the Rouse well site (photographs, Drake Well Museum material) were out of scope and not gathered.

## 6. Character options for crowds and period figures on a budget

### Takeaway
MPFB 2 (free Blender extension, GPL code, CC0 output) plus Mixamo animations (free, royalty-free for commercial video, no redistribution of raw files) gives $0 period figures; keeping them small, back-lit or silhouetted at dusk sidesteps both uncanny faces and the cost of period costume modelling.

### Cited Findings
- MPFB 2 (MakeHuman Plugin For Blender) is a free, open-source character generator available on the Blender Extensions platform; source is GPLv3, bundled assets are CC0. (search summary) — [CG Channel, March 2025](https://www.cgchannel.com/2025/03/check-out-open-source-blender-character-generation-plugin-mpfb-2); [Blender Extensions: MPFB](https://extensions.blender.org/add-ons/mpfb/)
- Content created with MPFB/MakeHuman is CC0 and can be used commercially, including in closed-source products; MakeHuman clarified and loosened its licence in September 2020. (search summary) — [MakeHuman licence](https://static.makehumancommunity.org/about/license.html); [2020 licence change FAQ](https://static.makehumancommunity.org/oldsite/faq/what_changed_regarding_the_license_in_2020.html)
- Mixamo characters and animations can be used royalty-free for personal, commercial and non-profit projects, including films and games; Mixamo is free with an Adobe ID and needs no subscription. (search summary) — [Adobe Mixamo FAQ](https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html)
- Mixamo restrictions per an Adobe-labelled community FAQ (2022, older): raw character/animation files may not be redistributed as assets; attribution not required; use for training machine-learning models is excluded. A 2026 commenter asked whether it still applies and no newer confirmation was found. (search summary) — [Adobe Community Mixamo licensing FAQ](https://community.adobe.com/t5/mixamo-discussions/mixamo-faq-licensing-royalties-ownership-eula-and-tos/td-p/13234775)
- Mixamo is unavailable to Enterprise/Federated IDs and to users with a China country code. (search summary) — [Adobe Mixamo FAQ](https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html)

### Inferences
- Pipeline fit: build 3-5 MPFB base figures once, give them simple period silhouettes (wide-brim hat, coat, boots as separate low-poly meshes), retarget a small set of Mixamo clips (walk, stand idle, point, run, panicked run) and bake them into a local action library; scripts then instance figures along paths with randomised offsets and scale. Mixamo is a manual web download step done once, so it does not break batch automation.
- Rendering Mixamo-animated figures into a video is the permitted "use inside a finished project"; do not commit raw Mixamo FBX files to a public repo (redistribution prohibition).
- Stylisation strategy against uncanny results: no close-ups of faces; figures under about 15% of frame height; rim-lit silhouettes against the dusk sky and later against the fire; flat or toon shading; slight motion blur. Dusk plus fire-light is historically apt for the Rouse fire (evening event) and hides low detail.
- Human Generator and similar paid add-ons are unnecessary at this figure size.

### Gaps
- Human Generator pricing/licence and free low-poly period figure packs (Kenney, Quaternius, Sketchfab) were not researched.
- Whether MPFB can be scripted headless to generate randomised characters was not verified.
- No current (2025-2026) official Adobe statement on Mixamo's long-term availability was found; the service has been described as a "technology preview" and should not be a runtime dependency.
- No sourced guidance on crowd instancing performance (Geometry Nodes instancing of armature-animated meshes is non-trivial; baked vertex-animation or Alembic caches may be needed).

## 7. Platform considerations affecting pipeline design

### Takeaway
A stylised, clearly animated re-creation does not require YouTube's altered/synthetic disclosure, while a photorealistic one arguably does (and on TikTok the realistic-AI label rule is about AI generation specifically); the larger monetisation risk is YouTube's July 2025 "inauthentic content" rule against templated, mass-produced videos, which argues for per-video variation and visible original research.

### Cited Findings
- YouTube requires disclosure when realistic or meaningfully altered/synthetic content "makes a real person appear to say or do something they didn't do", "alters footage of a real event or place", or "generates a realistic scene that didn't actually occur". Page read directly. — [YouTube Help: disclosing altered or synthetic content](https://support.google.com/youtube/answer/14328491)
- Disclosure is not required for clearly unrealistic content, with animation named explicitly (examples include "an AI-generated missile in a fully animated video"), nor for minor/aesthetic edits, captions, script or idea assistance, or cloning one's own voice for voice-over. — [YouTube Help](https://support.google.com/youtube/answer/14328491)
- Examples requiring disclosure include a realistic tornado moving toward a real city that did not happen and AI-generated extra footage of a real location. — [YouTube Help](https://support.google.com/youtube/answer/14328491)
- Creators who consistently fail to disclose may get a label applied manually or penalties including content removal or suspension from the YouTube Partner Program; disclosure by itself does not limit audience or monetisation eligibility. — [YouTube Help](https://support.google.com/youtube/answer/14328491)
- On 15 July 2025 YouTube updated YPP monetisation policy, renaming "repetitious" content to "inauthentic" content to make clear it covers mass-produced or repetitive content; YouTube called it a clarification, not a new policy. (search summary) — [TechCrunch 2025-07-09](https://techcrunch.com/2025/07/09/youtube-prepares-crackdown-on-mass-produced-and-repetitive-videos-as-concern-over-ai-slop-grows); [Search Engine Journal](https://www.searchenginejournal.com/youtube-targets-mass-produced-content-in-monetization-update/550337/)
- YouTube's examples: channels uploading narrated stories with only superficial differences, and slideshows that all share the same narration; channels with too much such content cannot monetise. The rule affects monetisation, not whether content may be uploaded. (search summary) — [TechCrunch](https://techcrunch.com/2025/07/09/youtube-prepares-crackdown-on-mass-produced-and-repetitive-videos-as-concern-over-ai-slop-grows); [Social Media Today](https://www.socialmediatoday.com/news/youtube-clarifies-monetization-update-inauthentic-repeated-content/752892/)
- Coverage notes YouTube gave no exhaustive definition, and that templated, repetitive formats, especially in Shorts, are a focus. (search summary) — [Search Engine Journal](https://www.searchenginejournal.com/youtube-monetization-update-spam-not-reaction-channels/550755/)
- TikTok requires creators to label AI-generated content that contains realistic images, audio or video; TikTok may auto-label detected AI content (including via Content Credentials metadata since May 2024) and an auto label cannot be removed; undisclosed realistic AI content can be removed. (search summary) — [TikTok Support: AI-generated content](https://support.tiktok.com/en/using-tiktok/creating-videos/ai-generated-content); [TikTok transparency](https://www.tiktok.com/transparency/en/supporting-responsible-transparent-ai-generated-content/); [Fortune 2024](https://fortune.com/2024/05/09/tiktok-ai-generated-content-label-misinformation/)

### Inferences
- The Rouse fire did occur, but any re-creation invents specifics (camera views, figures, exact look), so a photorealistic render sits close to YouTube's "realistic scene that didn't actually occur" / "footage of a real event or place" language. The YouTube rule is worded around altered or synthetic content appearing realistic, not around which tool made it, so hand-scripted CG is not automatically exempt. Safest design: a visibly stylised look (which is exempt as animation) and, if any shot could be mistaken for real footage, tick the disclosure box, which carries no monetisation penalty per YouTube.
- TikTok's rule as summarised targets AI-generated content. A Blender render with no generative-AI imagery is plausibly outside it, but AI TTS narration is AI-generated audio; labelling is low-cost and avoids an irremovable auto-label dispute. This is interpretation, not sourced policy text.
- An on-screen or description line such as "CG re-creation based on contemporary accounts" plus cited sources supports both authenticity and the historical-education framing, and is cheap to add in the existing caption stage.
- Inauthentic-content exposure is a design constraint on the generator: avoid one fixed template across episodes (same shot order, same camera moves, same voice cadence); vary shot grammar, scenes and pacing per story, and make the research/script visibly specific. A procedural pipeline that re-skins the same six shots for every disaster is exactly the pattern YouTube described.
- Depictions of a fatal disaster should avoid graphic burning figures: silhouettes and cutaways reduce risk under YouTube's separate advertiser-friendly and violent-content policies (not researched here).

### Gaps
- YouTube's advertiser-friendly guidelines for tragedy/disaster content and any Shorts-specific monetisation rules were not checked.
- TikTok's current (late 2026) Community Guidelines text was not read directly; a third-party checklist mentions September 2026 guidance on generated content for US TikTok Shop promotions, unverified.
- Whether YouTube applies the altered/synthetic disclosure requirement to non-AI CG re-creations of historical events in practice is not stated in any source found.
- Any policy changes between mid-2025 and December 2026 beyond those cited were not systematically searched.
