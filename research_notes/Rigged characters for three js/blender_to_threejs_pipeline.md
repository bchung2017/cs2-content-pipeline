# Blender 5.2 -> glTF -> three.js 0.187 pipeline for rigged characters, deterministic offline rendering

Research date 2026-12-14. Evidence grades used below:

- **[SRC]** read this session in primary source code (Blender `blender-v5.2-release` branch on GitHub; three.js 0.187.0 as installed in `three_studio/node_modules/three`, `REVISION = '187'`).
- **[RUN]** behaviour observed by running a Node script against the installed three 0.187.0 (no WebGL needed for the mixer).
- **[DOC]** official documentation / release notes fetched or quoted via search this session.
- **[MEM]** from prior knowledge, not re-verified this session. Treat as a lead, not a fact.

Access note: `docs.blender.org`, `developer.blender.org` and `extensions.blender.org` returned HTTP 403 to direct fetches, and the GitHub API was not available for third-party repos. Blender operator names therefore come from the add-on source on the 5.2 release branch (stronger than the manual), but add-on compatibility for Rokoko / Auto-Rig Pro / Expy Kit could not be checked at source.

---

## 1. Importing Mixamo FBX into Blender 5.x

### Takeaway
Blender 5.2 ships two FBX importers: the C++ ufbx one (`bpy.ops.wm.fbx_import`, the default menu entry) and the Python one (`bpy.ops.import_scene.fbx`, labelled "FBX (.fbx) (Legacy)"). The new importer has far fewer knobs (no bone-axis options), so the Mixamo recipe reduces to: ignore leaf bones, keep animation, set scene fps first, apply scale afterwards. Mixamo-specific behaviour under the new importer was not found documented and needs a one-file test.

### Cited Findings
- [SRC] Legacy Python importer is still present in 5.2 with `bl_idname = "import_scene.fbx"`; its menu label is `"FBX (.fbx) (Legacy)"`; add-on version (5, 15, 0). — [io_scene_fbx/__init__.py @ blender-v5.2-release](https://github.com/blender/blender/blob/blender-v5.2-release/scripts/addons_core/io_scene_fbx/__init__.py)
- [SRC] Legacy `import_scene.fbx` parameters and defaults in 5.2: `use_manual_orientation=False`, `global_scale=1.0`, `bake_space_transform=False`, `use_custom_normals=True`, `colors_type='SRGB'`, `use_image_search=True`, `use_alpha_decals=False`, `decal_offset=0.0`, `use_anim=True`, `anim_offset=1.0`, `use_subsurf=False`, `use_custom_props=True`, `use_custom_props_enum_as_string=True`, `ignore_leaf_bones=False`, `force_connect_children=False`, `automatic_bone_orientation=False`, `primary_bone_axis='Y'`, `secondary_bone_axis='X'`, `use_prepost_rot=True`, `mtl_name_collision_mode='MAKE_UNIQUE'`, plus `axis_forward` / `axis_up` (used when `use_manual_orientation`). — [same file](https://github.com/blender/blender/blob/blender-v5.2-release/scripts/addons_core/io_scene_fbx/__init__.py)
- [SRC] New importer operator is `WM_OT_fbx_import` (Python: `bpy.ops.wm.fbx_import`). Its properties in 5.2: `filepath`/`directory`/`files`, `global_scale`, `mtl_name_collision_mode`, `import_colors`, `use_custom_normals`, `use_custom_props`, `use_custom_props_enum_as_string`, `import_subdivision`, `ignore_leaf_bones`, `validate_meshes`, `use_anim`, `anim_offset` ("Offset to apply to animation timestamps, in frames"). There is **no** `automatic_bone_orientation`, `primary_bone_axis`, `force_connect_children`, `use_prepost_rot` or `bake_space_transform` on it. — [io_fbx_ops.cc @ blender-v5.2-release](https://github.com/blender/blender/blob/blender-v5.2-release/source/blender/editors/io/io_fbx_ops.cc)
- [DOC] Blender 4.5 introduced the C++/ufbx FBX importer as experimental; the legacy importer is deprecated in its favour; release notes say automatic bone orientation is off and that either setting "often gives bone directions that don't point toward children"; the FBX file's own axis data is used. — [Blender 4.5 Pipeline & I/O release notes](https://developer.blender.org/docs/release_notes/4.5/pipeline_assets_io/); discussion in [devtalk: New FBX importer feedback](https://devtalk.blender.org/t/new-fbx-importer-feedback-and-discussion/39753)
- [SRC] three.js strips `:` (and `[ ] . /`) from node names and turns whitespace into `_` (`PropertyBinding.sanitizeNodeName`), and GLTFLoader passes every node name through it. A Mixamo bone `mixamorig:RightHand` is therefore `mixamorigRightHand` at runtime. — [PropertyBinding.js r187](https://github.com/mrdoob/three.js/blob/r187/src/animation/PropertyBinding.js), [GLTFLoader.js r187](https://github.com/mrdoob/three.js/blob/r187/examples/jsm/loaders/GLTFLoader.js)

### Inferences
- Recommended headless import for Blender 5.2 (new importer first, legacy as fallback when bone orientation matters for retargeting):
  ```python
  bpy.context.scene.render.fps = 30          # Mixamo clips are 30 fps [MEM]; set before import
  bpy.ops.wm.fbx_import(filepath=p, use_anim=True, ignore_leaf_bones=True, anim_offset=0.0)
  # fallback:
  # bpy.ops.import_scene.fbx(filepath=p, use_anim=True, anim_offset=0.0, ignore_leaf_bones=True,
  #                          automatic_bone_orientation=False, use_prepost_rot=True)
  ```
  `anim_offset` defaults to 1.0 on the legacy operator, which puts the first key on frame 1; setting 0.0 (or `export_anim_slide_to_zero=True` at export) keeps clip time 0 at the first key.
- Bone orientation only matters inside Blender (Rigify-style tools, manual posing, retarget add-ons). For a pure Mixamo-character-plus-Mixamo-clips path into glTF, leave orientation as imported: glTF stores joint transforms and inverse bind matrices, not Blender bone head/tail axes.
- [MEM] Mixamo FBX armature objects typically arrive with object scale 0.01 (cm units) and bones prefixed `mixamorig:`. Applying scale (`bpy.ops.object.transform_apply(scale=True)`) on an animated armature also requires scaling the Hips location F-curves by 0.01, otherwise root translation is 100x too large. Simplest robust option: leave scale unapplied (glTF export handles a scaled armature node) and normalise size in three.js, or apply scale and rescale location curves in the same script.
- [MEM] Root motion vs in-place is chosen at download time on mixamo.com (the "In Place" checkbox, offered on locomotion clips only). For clips without the checkbox, strip root motion in Blender by deleting/flattening the Hips X/Z (Blender X/Y) location curves, or strip the `.position` track in three.js (section 12).
- [MEM] Download the character once "With Skin" (T-pose) and all further clips "Without Skin" so every clip targets identical bone names and rest pose.

### Gaps
- No source found that documents Mixamo-specific results (scale, leaf bones, bone roll) under the 5.x ufbx importer. Needs a one-file test in Blender 5.2; Blender is not installed in this environment.
- Defaults of `wm.fbx_import` properties were not extracted (only names/descriptions).
- Whether either importer sets scene fps from the FBX was not verified.

---

## 2. Combining many Mixamo clips on one character; slotted actions; naming glTF animations

### Takeaway
In Blender 5.2 the exporter's default mode is `export_animation_mode='ACTIONS'`: every action that is active on an object or stashed/pushed onto an NLA track becomes its own glTF animation, named after the action (or the NLA track if renamed). Since 4.4 (slotted actions), tracks are merged **by action**, not by track name, by default (`export_merge_animation='ACTION'`). Orphan actions are not exported.

### Cited Findings
- [DOC] "An action will be exported if it is the active action on an object, or it is stashed to an NLA track ... Actions which are **not** associated with an object in one of these ways are **not exported**. If you have multiple actions you want to export, make sure they are stashed!" — [glTF add-on manual source (scene_gltf2.rst)](https://github.com/KhronosGroup/glTF-Blender-IO/blob/main/docs/blender_docs/scene_gltf2.rst)
- [DOC] "A glTF animation can have a name, which is the action name by default. You can override it by renaming its NLA track from `NLATrack`/`[Action Stash]` to the name you want to use." "Each action must be on its own NLA track." — [same](https://github.com/KhronosGroup/glTF-Blender-IO/blob/main/docs/blender_docs/scene_gltf2.rst)
- [DOC] "Before Blender 4.4, tracks were merged regarding their name. With Blender 4.4, and the introduction of slotted actions, this default behavior has been changed. Now, tracks are merged by the action they are using, and not by their name." — [same](https://github.com/KhronosGroup/glTF-Blender-IO/blob/main/docs/blender_docs/scene_gltf2.rst)
- [DOC] 4.4 release notes: the glTF exporter manages slotted Actions at export and import; "you can define your actions in Blender, with slots, and export them directly to glTF"; several exporter hooks changed signature to take a slot / slot handle. — [Blender 4.4 Pipeline & I/O release notes](https://developer.blender.org/docs/release_notes/4.4/pipeline_assets_io/)
- [SRC] 5.2 animation-mode enum: `'ACTIONS'` ("Export actions (actives and on NLA tracks) as separate animations", default), `'ACTIVE_ACTIONS'` ("All the currently assigned actions become one glTF animation"), `'BROADCAST'` ("Broadcast all compatible actions to all objects ..."), `'NLA_TRACKS'` ("Export individual NLA Tracks as separate animation"), `'SCENE'` ("Export baked scene as a single animation"). — [io_scene_gltf2/__init__.py @ blender-v5.2-release](https://github.com/blender/blender/blob/blender-v5.2-release/scripts/addons_core/io_scene_gltf2/__init__.py)
- [SRC] `export_merge_animation` enum: `'NLA_TRACK'` (Merge by NLA Track Names), `'ACTION'` (default), `'NONE'`. — [same](https://github.com/blender/blender/blob/blender-v5.2-release/scripts/addons_core/io_scene_gltf2/__init__.py)
- [SRC] **`export_nla_strips` is dead.** Source comment directly above it: "This option does nothing, and is not displayed in UI. What you are looking for is probably `export_animation_mode`". It still exists as a property (default True) so old scripts do not error. — [same](https://github.com/blender/blender/blob/blender-v5.2-release/scripts/addons_core/io_scene_gltf2/__init__.py)
- [SRC] `export_anim_single_armature=True` by default: "Export all actions, bound to a single armature. WARNING: Option does not support exports including multiple armatures". `export_reset_pose_bones=True`: "Reset pose bones between each action exported. This is needed when some bones are not keyed on some animations". — [same](https://github.com/blender/blender/blob/blender-v5.2-release/scripts/addons_core/io_scene_gltf2/__init__.py)
- [DOC] On import, "Each animation will be imported as a single action, with multiple slots if the animation affects multiple objects. One slot will be created for TRS, one for shape keys". — [scene_gltf2.rst](https://github.com/KhronosGroup/glTF-Blender-IO/blob/main/docs/blender_docs/scene_gltf2.rst)
- [SRC] three.js names each clip from `animationDef.name`, else `'animation_' + index`; clips are returned in `gltf.animations`. — [GLTFLoader.js r187](https://github.com/mrdoob/three.js/blob/r187/examples/jsm/loaders/GLTFLoader.js)
- Third-party, unverified against Blender's own notes: the legacy `action.fcurves` API was removed in 5.0 (F-curves live under `action.layers[].strips[].channelbag(slot).fcurves`). — [Cinevva: Blender 5 for game artists](https://app.cinevva.com/guides/blender-5-for-game-artists)

### Inferences
- With one armature and `export_anim_single_armature=True`, the wording implies every action in the file compatible with that armature is exported even if not stashed. Do not rely on it: stash explicitly, and turn it **off** whenever the file holds more than one armature.
- Two workable layouts for a clip library:
  1. **One GLB, many animations.** Import character with skin; import each clip FBX (armature only), rename its action to the clip name, assign it to the main armature via an NLA track of the same name, delete the temporary armature; export with `export_animation_mode='ACTIONS'`.
  2. **One character GLB + one animation-only GLB per clip.** Simpler and needs no NLA work: export each clip file with its single active action. In three.js a clip is only a list of tracks addressed by bone *name*, so a clip loaded from file B plays on the skeleton from file A if bone names match. This also keeps slotted-action details out of the pipeline entirely.
- Action names become clip names verbatim; use lowercase snake case with no dots (Blender appends `.001` on collisions, and that suffix would be exported).
- Script sketch for layout 1 (the NLA calls are long-standing API but the slot auto-assignment on `strips.new` in 5.x was **not verified**):
  ```python
  act = tmp_arm.animation_data.action
  act.name = clip_name
  ad = main_arm.animation_data or main_arm.animation_data_create()
  tr = ad.nla_tracks.new(); tr.name = clip_name
  strip = tr.strips.new(clip_name, int(act.frame_range[0]), act)
  # 5.x: check strip.action_slot is set; if None assign act.slots[0]   [unverified]
  ```

### Gaps
- Could not read the 5.2 manual page or 5.x animation release notes directly (403). Whether 5.1/5.2 changed anything further in exporter slot handling beyond 4.4 is unconfirmed; the option set above is from 5.2 source, so names are right even if nuances are missing.
- Exact slot behaviour when an action imported for armature X is reused on armature Y (slot "Legacy Slot" / identifier matching) not verified.

---

## 3. Retargeting between different skeletons (Mixamo motion onto Quaternius / custom rig)

### Takeaway
As of December 2026 the best-evidenced free option for Blender 5.x is the "Retarget" extension on extensions.blender.org (a fork of Expy Kit + AnimAide, Blender 5.0+ only). Status of Rokoko, Auto-Rig Pro and upstream Expy Kit on 5.2 could not be confirmed. Cheapest route overall is to avoid retargeting: use a Mixamo-rigged character (auto-rig a custom low-poly mesh on mixamo.com) so all Mixamo clips apply directly.

### Cited Findings
- "Retarget" add-on listing: described as a fork of Expy Kit and AnimAide, limited to Blender 5 and later, with retargeting, Rigify conversion and an action manager; version history shows compatibility "Blender 5.0 and newer". Listing dates seen in search were inconsistent (5.0.1 dated 2026-05-28 vs 5.1.1 dated December 2025). — [extensions.blender.org/add-ons/retarget](https://extensions.blender.org/add-ons/retarget/), [versions](https://extensions.blender.org/add-ons/retarget/versions/)
- "Mixamo Rig" extension (community re-upload of Adobe's add-on): listing shows Blender 4.2 LTS as minimum and an upper bound marking newer 5.x as unsupported (search summary reported "5.5 and above"; exact bound not verified). — [extensions.blender.org/add-ons/mixamo-rig](https://extensions.blender.org/add-ons/mixamo-rig/)
- Adobe community thread (January 2026) titled "Mixamo add-on does not work in 5.0+". — [community.adobe.com](https://community.adobe.com/questions-696/mixamo-add-on-does-not-work-in-5-0-1614894)
- "Import Mixamo Root Motion" extension: listed for 4.2 LTS, marked unsupported for 5.1 and above. — [extensions.blender.org](https://extensions.blender.org/add-ons/import-mixamo-root-motion/versions/)
- Mixaify: community add-on retargeting Mixamo animation to Rigify, stated for Blender 5. — [blenderartists thread](https://blenderartists.org/t/addon-mixaify-mixamo-to-rigify/1630129), [GitHub](https://github.com/netherby/mixaify-retarget)
- Rokoko: support site lists "Release Notes - Blender Plugin 1.4.1"; no Blender 5 statement found. — [Rokoko support: plugins](https://support.rokoko.com/hc/en-us/categories/4410420388113-Rokoko-Plugins), [install guide](https://support.rokoko.com/hc/en-us/articles/4410463492241-Install-the-Blender-plugin)
- [SRC] three.js itself ships runtime retargeting: `SkeletonUtils.retarget( target, source, options )` and `SkeletonUtils.retargetClip( target, source, clip, options )` in 0.187. — [SkeletonUtils.js r187](https://github.com/mrdoob/three.js/blob/r187/examples/jsm/utils/SkeletonUtils.js)

### Inferences
- [MEM] Built-in Blender has no one-click retargeter. The manual method is: Copy Rotation (and Copy Location on hips) constraints from target bones to source bones, then `bpy.ops.nla.bake(..., visual_keying=True, clear_constraints=True, bake_types={'POSE'})`. It works on any version and is scriptable, but different rest poses (A-pose vs T-pose, bone roll) need per-bone offset handling, which is what the add-ons automate.
- [MEM] Auto-Rig Pro (paid, Blender Market / Superhive) includes "Remap" with Mixamo presets and is actively updated; Rokoko Studio Live is free with a free account and has "Retargeting" with auto bone-name detection. Neither claim was verified for 5.2.
- For a faceless low-poly silhouette, uploading the custom mesh to Mixamo's auto-rigger sidesteps retargeting completely; Quaternius characters use their own bone names and would need retargeting or a name map.
- `SkeletonUtils.retargetClip` is a last resort: it resamples at a fixed fps and is sensitive to rest-pose differences; prefer fixing in Blender once.

### Gaps
- Rokoko add-on, Auto-Rig Pro and upstream Expy Kit compatibility with Blender 5.2: not verified (extension pages and GitHub API inaccessible).
- Rigify compatibility of these tools in 5.2: only the "Retarget" listing's own claim of "Rigify conversion" was seen.
- Mixamo licence terms for redistribution of clips in published video were not researched here.

---

## 4. Headless / batch FBX -> GLB conversion

### Takeaway
Yes: `blender -b --python script.py -- args` with `bpy.ops.wm.fbx_import` (or legacy `bpy.ops.import_scene.fbx`) and `bpy.ops.export_scene.gltf` is the reliable path, and the 5.2 parameter names are confirmed below. Non-Blender converters are weak in 2026: FBX2glTF (both Meta's and Godot's fork) is unmaintained, and gltf-transform does not read FBX.

### Cited Findings
- [SRC] `bpy.ops.export_scene.gltf` parameters confirmed in 5.2 (add-on version 5.2.42), with defaults:
  - Format/scope: `export_format` (`'GLB'`, `'GLTF_SEPARATE'`; `'GLTF_EMBEDDED'` only if enabled in prefs), `use_selection=False`, `use_visible=False`, `use_renderable=False`, `use_active_collection=False`, `use_active_scene=False`, `collection=''`, `export_yup=True`, `export_apply=False` ("Apply modifiers (excluding Armatures) ... WARNING: prevents exporting shape keys"), `export_extras=False`, `export_cameras=False`, `export_lights=False`.
  - Mesh: `export_texcoords=True`, `export_normals=True`, `export_tangents=False`, `export_materials='EXPORT'` (`'EXPORT' | 'PLACEHOLDER' | 'VIEWPORT' | 'NONE'`), `export_vertex_color='MATERIAL'` (`'MATERIAL' | 'ACTIVE' | 'NAME' | 'NONE'`), `export_vertex_color_name='Color'`, `export_all_vertex_colors=True`, `export_active_vertex_color_when_no_material=True`, `export_image_format='AUTO'` (`'AUTO' | 'JPEG' | 'WEBP' | 'NONE'`), `export_shared_accessors=False`.
  - Skin: `export_skins=True`, `export_influence_nb=4`, `export_all_influences=False`, `export_def_bones=False`, `export_hierarchy_flatten_bones=False`, `export_armature_object_remove=False`, `export_leaf_bone=False`, `export_rest_position_armature=True` ("Export armatures using rest position as joints' rest pose. When off, current frame pose is used as rest pose").
  - Animation: `export_animations=True`, `export_animation_mode='ACTIONS'`, `export_nla_strips_merged_animation_name='Animation'`, `export_merge_animation='ACTION'`, `export_frame_range=False`, `export_frame_step=1` ("How often to evaluate animated values (in frames)"), `export_force_sampling=True`, `export_sampling_interpolation_fallback='LINEAR'` (`'LINEAR' | 'STEP'`), `export_bake_animation=False`, `export_anim_single_armature=True`, `export_reset_pose_bones=True`, `export_current_frame=False`, `export_anim_slide_to_zero=False`, `export_negative_frame='SLIDE'` (`'SLIDE' | 'CROP'`), `export_optimize_animation_size=True`, `export_optimize_animation_keep_anim_armature=True`, `export_optimize_animation_keep_anim_object=False`, `export_anim_scene_split_object=True`, `export_action_filter=False`, `export_extra_animations=False`, `export_pointer_animation=False`, `export_convert_animation_pointer=False`.
  - Shape keys: `export_morph=True`, `export_morph_normal=True`, `export_morph_tangent=False`, `export_morph_animation=True`, `export_try_sparse_sk=True`.
  - Compression: `export_draco_mesh_compression_enable=False` (+ `export_draco_mesh_compression_level=6`, `export_draco_position_quantization=14`, `export_draco_normal_quantization=10`, `export_draco_texcoord_quantization=12`, `export_draco_color_quantization=10`, `export_draco_generic_quantization=12`), `export_meshopt_compression_enable=False` (+ `export_meshopt_extension='EXT_meshopt_compression'`), `export_use_gltfpack=False` (+ `export_gltfpack_*`).
  — [io_scene_gltf2/__init__.py @ blender-v5.2-release](https://github.com/blender/blender/blob/blender-v5.2-release/scripts/addons_core/io_scene_gltf2/__init__.py)
- [SRC] There is no "sampling rate in Hz" parameter. Sampling density is `export_frame_step` in scene frames, so output key rate = `scene.render.fps / export_frame_step`. — [same](https://github.com/blender/blender/blob/blender-v5.2-release/scripts/addons_core/io_scene_gltf2/__init__.py)
- [DOC] "Only Actions (default) and Active Actions merged mode can handle not sampled animations." — [scene_gltf2.rst](https://github.com/KhronosGroup/glTF-Blender-IO/blob/main/docs/blender_docs/scene_gltf2.rst)
- FBX2glTF: Godot docs state upstream (Meta) FBX2glTF is no longer maintained and Godot's fork had to be used; the Godot fork's README says the repository is no longer actively maintained and that Godot 4.3+ no longer uses it (ufbx importer instead). Last packaged version seen: 0.13.1 (2023). Prebuilt binaries include the proprietary Autodesk FBX SDK 2020. — [godotengine/FBX2glTF](https://github.com/godotengine/FBX2glTF), [Godot: ufbx importer in 4.3](https://godotengine.org/article/introducing-the-improved-ufbx-importer-in-godot-4-3/), [AUR package](https://aur.archlinux.org/packages/godot-fbx2gltf-bin)

### Inferences
- Minimal batch script for Blender 5.2 (all export parameter names confirmed in source; import per section 1):
  ```python
  # blender -b --factory-startup --python fbx2glb.py -- in.fbx out.glb clip_name
  import bpy, sys
  src, dst, name = sys.argv[sys.argv.index("--") + 1:]
  bpy.ops.wm.read_factory_settings(use_empty=True)
  bpy.context.scene.render.fps = 30
  bpy.ops.wm.fbx_import(filepath=src, use_anim=True, ignore_leaf_bones=True, anim_offset=0.0)
  for ob in bpy.context.scene.objects:
      if ob.type == 'ARMATURE' and ob.animation_data and ob.animation_data.action:
          ob.animation_data.action.name = name
  bpy.ops.export_scene.gltf(
      filepath=dst, export_format='GLB', export_yup=True,
      export_animations=True, export_animation_mode='ACTIONS',
      export_force_sampling=True, export_frame_step=1,
      export_anim_slide_to_zero=True, export_optimize_animation_size=True,
      export_skins=True, export_influence_nb=4, export_def_bones=False,
      export_rest_position_armature=True, export_morph=False,
      export_materials='PLACEHOLDER', export_image_format='NONE',
      export_vertex_color='NONE', export_cameras=False, export_lights=False)
  ```
  Do not pass `export_nla_strips`; it is a no-op.
- `export_optimize_animation_size=True` drops duplicate keys; with linear interpolation between remaining keys the evaluated pose is unchanged, so it is safe for deterministic playback.
- [MEM] gltf-transform (`@gltf-transform/cli`) is glTF-in/glTF-out only (optimise, `resample`, `prune`, `dedup`, `meshopt`, `draco`, merge documents); useful after Blender, not instead of it. assimp can convert FBX to glTF2 but has a long record of skinned-animation problems (bone pivots/pre-rotation "$AssimpFbx$" helper nodes). Neither statement was re-verified this session.
- If Blender must be avoided entirely, three.js `FBXLoader` can read Mixamo FBX directly in the page; that trades a build step for runtime parse cost and less control.

### Gaps
- No 2026 source evaluating a maintained standalone FBX->glTF converter (e.g. a ufbx-based CLI). Not found; may exist.
- Blender 5.2 binary not available here, so the script above was not executed.

---

## 5. Authoring multi-character interaction (two figures dragging a third)

### Takeaway
glTF carries no constraints or IK, only sampled TRS per node. Author the drag in Blender with constraints, then export so that all three armatures land in **one** glTF animation on one timeline: either `export_animation_mode='SCENE'` (bakes the viewport result) or an explicit `nla.bake` followed by merging. The alternative is to do the attachment at runtime in three.js (section 13) and keep only in-place clips in the files.

### Cited Findings
- [SRC] `'SCENE'` mode: "Export baked scene as a single animation"; `export_anim_scene_split_object` (default True): "Export Scene as seen in Viewport, But split animation by Object" - set False for one combined animation; its name comes from `export_nla_strips_merged_animation_name` ("Name of single glTF animation to be exported", default `'Animation'`). — [io_scene_gltf2/__init__.py @ blender-v5.2-release](https://github.com/blender/blender/blob/blender-v5.2-release/scripts/addons_core/io_scene_gltf2/__init__.py)
- [SRC] `export_bake_animation`: "Force exporting animation on every object. Can be useful when using constraints or driver. Also useful when exporting only selection". — [same](https://github.com/blender/blender/blob/blender-v5.2-release/scripts/addons_core/io_scene_gltf2/__init__.py)
- [DOC] "Using Scene option, animations will be exported as you can see them in viewport. You can choose to export a single glTF animation, or each object separately." Only object transforms, pose bones and shape key values are animated; "physics, lights, or materials, will be ignored". — [scene_gltf2.rst](https://github.com/KhronosGroup/glTF-Blender-IO/blob/main/docs/blender_docs/scene_gltf2.rst)
- [DOC] In NLA Tracks mode, "If you rename two tracks on two different objects to the same name, they will become part of the same glTF animation and will play together." — [same](https://github.com/KhronosGroup/glTF-Blender-IO/blob/main/docs/blender_docs/scene_gltf2.rst)
- [SRC] `export_anim_single_armature` "does not support exports including multiple armatures" - must be False for a three-character file. — [io_scene_gltf2/__init__.py](https://github.com/blender/blender/blob/blender-v5.2-release/scripts/addons_core/io_scene_gltf2/__init__.py)

### Inferences
- Recommended export for the three-figure shot: one GLB, `export_animation_mode='SCENE'`, `export_anim_scene_split_object=False`, `export_nla_strips_merged_animation_name='drag'`, `export_anim_single_armature=False`, `export_frame_range=True` with the scene range set to the shot. One clip then drives all three skeletons from a single `AnimationMixer` rooted at `gltf.scene`, so a single `t` poses everything consistently.
- Bone names must be unique across the whole GLB when one mixer is rooted at the scene: three.js resolves tracks by node name and GLTFLoader de-duplicates colliding names by appending `_1`, `_2` (`createUniqueName`). Three copies of a Mixamo rig in one file will therefore load as `mixamorigHips`, `mixamorigHips_1`, `mixamorigHips_2`; the loader builds track names from the already de-duplicated node name (`const targetName = node.name ? node.name : node.uuid;` [SRC]), so the clip still resolves to the right bones, but hand-written lookups by name must account for the suffixes. Renaming bones per character in Blender (prefix `a_`, `b_`, `c_`) removes the ambiguity.
- Constraint setup that survives baking: IK constraints on the draggers' hands targeting empties parented to the victim's wrist/ankle bones (or the reverse: victim's limb IK targets parented to draggers' hand bones); the victim's root follows via Child Of / Copy Location to an empty averaged between the two draggers. [MEM] Explicit pre-bake: `bpy.ops.nla.bake(frame_start=, frame_end=, step=1, only_selected=False, visual_keying=True, clear_constraints=True, use_current_action=True, bake_types={'POSE','OBJECT'})`.
- Whether default sampled export in `'ACTIONS'` mode already captures bone constraints/IK (it samples evaluated pose matrices) is likely but was not confirmed in source this session; `'SCENE'` mode or an explicit bake removes the doubt.
- One GLB vs three files: one GLB guarantees a shared timeline and a shared world origin; separate files allow reuse of the same character asset but then relative placement and timing are code-side responsibilities.

### Gaps
- Exact `bpy.ops.nla.bake` signature in 5.2 not checked at source.
- No source found on best practice for hand-contact fidelity after sampling at 30 fps; sample at `export_frame_step=1` with scene fps 30 to match output frames exactly.

---

## 6. Faceless flat-shaded silhouette style

### Takeaway
Do the style in three.js, not in the asset: export geometry + skin only (no images, placeholder or no materials) and replace materials at load. For a faceted look either omit normals at export (GLTFLoader then sets `flatShading = true` automatically) or set `material.flatShading = true` at runtime.

### Cited Findings
- [SRC] GLTFLoader: `const useFlatShading = geometry.attributes.normal === undefined;` and, if so, clones the material with `flatShading = true`; likewise `useVertexColors = geometry.attributes.color !== undefined` sets `vertexColors = true`. — [GLTFLoader.js r187](https://github.com/mrdoob/three.js/blob/r187/examples/jsm/loaders/GLTFLoader.js)
- [SRC] Exporter switches: `export_normals` ("Export vertex normals with meshes"), `export_materials` `'PLACEHOLDER'` ("Do not export materials, but write multiple primitive groups per mesh, keeping material slot information") or `'NONE'`, `export_image_format='NONE'` (images omitted), `export_vertex_color` `'NONE' | 'ACTIVE' | 'NAME' | 'MATERIAL'`, `export_texcoords`. — [io_scene_gltf2/__init__.py @ blender-v5.2-release](https://github.com/blender/blender/blob/blender-v5.2-release/scripts/addons_core/io_scene_gltf2/__init__.py)
- [DOC] "Discontinuous UVs and flat-shaded edges may result in moderately higher vertex counts in glTF" (flat-shaded faces exported with normals split vertices). — [scene_gltf2.rst](https://github.com/KhronosGroup/glTF-Blender-IO/blob/main/docs/blender_docs/scene_gltf2.rst)
- [SRC] `export_apply=True` applies modifiers except armatures (so a Decimate modifier can be applied at export) but "prevents exporting shape keys". — [io_scene_gltf2/__init__.py](https://github.com/blender/blender/blob/blender-v5.2-release/scripts/addons_core/io_scene_gltf2/__init__.py)

### Inferences
- Smallest, cheapest asset for a silhouette: `export_normals=False, export_texcoords=False, export_materials='NONE', export_image_format='NONE', export_vertex_color='NONE', export_morph=False`. Vertices stay shared (no normal splits), so skinning cost in software WebGL is minimal, and `flatShading` derives face normals in the fragment shader from screen-space derivatives.
- [MEM] Decimate (Collapse) keeps vertex groups, so skin weights survive; check for collapsed fingers/face. Removing the head detail ("faceless") is just deleting/merging face geometry before export; for a pure black silhouette, interior detail is invisible anyway and only the outline matters.
- If two tones are wanted (e.g. body vs clothing) without textures, use vertex colours (`export_vertex_color='ACTIVE'`) and `vertexColors: true`, or keep material slots via `'PLACEHOLDER'` and assign per-slot colours in code.

### Gaps
- No measurement of how low a triangle count still reads well at 1080x1920; visual judgement required.

---

## 7. glTF limits: influences, bones, morphs, constraints, sampling, compression

### Takeaway
Practical limits here are 4 joint influences per vertex (exporter default and what three.js consumes), no constraints/IK, and animation stored as sampled keyframes. Bone count is not a practical limit in three.js (bone matrices live in a float texture). Draco/meshopt/KTX2 are irrelevant for local offline rendering of small untextured characters and only add decoder setup.

### Cited Findings
- [SRC] Exporter: `export_influence_nb=4` ("Choose how many Bone influences to export"), `export_all_influences=False` ("Allow export of all joint vertex influences. Models may appear incorrectly in many viewers"). — [io_scene_gltf2/__init__.py @ blender-v5.2-release](https://github.com/blender/blender/blob/blender-v5.2-release/scripts/addons_core/io_scene_gltf2/__init__.py)
- [SRC] three.js GLTFLoader 0.187 contains no handling of `JOINTS_1` / `WEIGHTS_1` (grep finds neither), i.e. only the first set of 4 influences is used; it calls `mesh.normalizeSkinWeights()` on skinned meshes. — [GLTFLoader.js r187](https://github.com/mrdoob/three.js/blob/r187/examples/jsm/loaders/GLTFLoader.js)
- [SRC] three.js stores bone matrices in an RGBA `FloatType` `DataTexture`, sized `ceil(sqrt(bones*4)/4)*4` (min 4) per side, 4 texels per bone. A 65-bone Mixamo skeleton needs a 20x20 texture. — [Skeleton.js r187](https://github.com/mrdoob/three.js/blob/r187/src/objects/Skeleton.js)
- [SRC] glTF samplers map to three interpolation `LINEAR` -> `InterpolateLinear`, `STEP` -> `InterpolateDiscrete`, `CUBICSPLINE` -> custom `GLTFCubicSplineInterpolant`. — [GLTFLoader.js r187](https://github.com/mrdoob/three.js/blob/r187/examples/jsm/loaders/GLTFLoader.js)
- [SRC] Compressed inputs need explicit decoders: `loader.setDRACOLoader()`, `loader.setMeshoptDecoder()` ("setMeshoptDecoder must be called before loading compressed files"), `loader.setKTX2Loader()` ("setKTX2Loader must be called before loading KTX2 textures"). — [GLTFLoader.js r187](https://github.com/mrdoob/three.js/blob/r187/examples/jsm/loaders/GLTFLoader.js)
- [SRC] Blender 5.2 exporter has built-in Draco, meshopt (`EXT_meshopt_compression`) and gltfpack hooks (gltfpack can convert textures to KTX2/BasisU). — [io_scene_gltf2/__init__.py](https://github.com/blender/blender/blob/blender-v5.2-release/scripts/addons_core/io_scene_gltf2/__init__.py)
- [DOC] Exporter animates only object transforms, pose bones and shape key values. — [scene_gltf2.rst](https://github.com/KhronosGroup/glTF-Blender-IO/blob/main/docs/blender_docs/scene_gltf2.rst)
- [DOC] r181 migration: `KTX2Loader.detectSupportAsync()` deprecated. — [three.js Migration Guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide)

### Inferences
- [MEM] The glTF 2.0 spec requires implementations to support at least one set of 4 joint influences (`JOINTS_0`/`WEIGHTS_0`); more sets are optional. Consistent with the exporter warning and the three.js loader behaviour above. Spec: https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html (not fetched this session).
- File size: a sampled clip is roughly `bones x frames x (4 floats rotation)` plus translation for the root; 65 bones x 150 frames x 16 bytes is about 156 kB uncompressed before `export_optimize_animation_size` removes static channels. Tens of clips stay in the low MB range, loaded from localhost; compression is not worth a decoder dependency.
- Draco does not compress animation data at all [MEM]; meshopt can. KTX2 only matters for textures, and the silhouette style has none.
- Morph targets are supported by both sides but unnecessary for faceless figures; `export_morph=False` avoids accidental shape-key export.

### Gaps
- glTF spec text not re-read this session.
- Blender exporter behaviour when a vertex has more than 4 weights (drops smallest and renormalises?) not verified.

---

## 8. GLTFLoader usage with ES modules; core animation classes

### Takeaway
With `three@0.187` installed, import the loader from `three/addons/loaders/GLTFLoader.js` (maps to `examples/jsm`). `gltf.scene` holds the node tree with `SkinnedMesh` + `Bone`s; `gltf.animations` is an array of `AnimationClip`. One `AnimationMixer` per independently-timed character root.

### Cited Findings
- [SRC] The repo's `three_studio` already serves `three` 0.187.0 from `node_modules` and has a frame-stepped harness (`render.cjs` calls `window.frameJpeg(i)`; renderer created with `preserveDrawingBuffer: true`). — local files `/home/user/cs2-content-pipeline/three_studio/render.cjs`, `/home/user/cs2-content-pipeline/three_studio/src/main.js`
- [DOC] `mixer.clipAction( clip, optionalRoot, blendMode )` returns a cached `AnimationAction` per (clip, root); `mixer.existingAction`, `stopAllAction`, `uncacheClip`, `uncacheRoot`, `uncacheAction`, `getRoot`; properties `time`, `timeScale`. — [AnimationMixer docs](https://threejs.org/docs/pages/AnimationMixer.html)
- [DOC] `AnimationAction` members: `time`, `weight`, `timeScale`, `loop`, `repetitions`, `clampWhenFinished`, `enabled`, `paused`, `zeroSlopeAtStart/End`, `blendMode`; methods `play`, `stop`, `reset`, `setLoop(mode, repetitions)`, `setEffectiveWeight`, `getEffectiveWeight`, `setEffectiveTimeScale`, `crossFadeTo/From(action, duration, warp)`, `fadeIn/fadeOut(duration)`, `stopFading`, `warp`, `syncWith`, `setDuration`, `startAt`, `isRunning`, `isScheduled`. — [AnimationAction docs](https://threejs.org/docs/pages/AnimationAction.html)
- [SRC] `SkinnedMesh.boundingSphere` is computed once on demand (`if ( this.boundingSphere === null ) this.computeBoundingSphere()`), not per frame. — [SkinnedMesh.js r187](https://github.com/mrdoob/three.js/blob/r187/src/objects/SkinnedMesh.js)

### Inferences
- Loader skeleton for this project (served by the existing local server with an import map or relative `node_modules` path):
  ```js
  import * as THREE from 'three';
  import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
  import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

  const gltf = await new GLTFLoader().loadAsync('/assets/figure.glb');
  const clips = Object.fromEntries(gltf.animations.map(c => [c.name, c]));
  gltf.scene.traverse(o => { if (o.isSkinnedMesh) o.frustumCulled = false; });
  ```
- Set `frustumCulled = false` on animated skinned meshes (or recompute the bounding sphere after posing): the cached sphere reflects the pose at first render, so a figure that travels or is dragged away from that pose can be culled on some frames, which would be a silent per-frame glitch in an offline render.
- Await all loads before setting `window.READY = true`; nothing in the per-frame path may be async.

### Gaps
- None material; the classes are stable across r170-r187 (see section 16).

---

## 9. Deterministic frame stepping and pure-function crossfades

### Takeaway
`mixer.setTime(t)` is **not** a pure function of `t`: it zeroes `mixer.time` and each `action.time`, then calls `update(t)`, but leaves `paused`, `enabled`, `_loopCount`, scheduled start times and fade/warp interpolants as earlier calls left them. Confirmed by test: after a `LoopOnce` + `clampWhenFinished` action runs past its end, seeking backwards returns the wrong pose; `crossFadeTo` evaluated out of order also returns wrong poses. The safe pattern is to treat the mixer as a stateless evaluator: for every frame, set `action.time`, `enabled`, `paused` and weight explicitly from `t`, then call `mixer.update(0)`.

### Cited Findings
- [SRC] `setTime( time ) { this.time = 0; for each action: action.time = 0; return this.update( time ); }`; `update(deltaTime)` multiplies by `mixer.timeScale`, calls `action._update(...)` for each active action, then applies bindings. — [AnimationMixer.js r187](https://github.com/mrdoob/three.js/blob/r187/src/animation/AnimationMixer.js)
- [DOC] `setTime`: "Sets the global mixer to a specific time and updates the animation accordingly ... The input parameter will be scaled by `AnimationMixer#timeScale`". — [AnimationMixer docs](https://threejs.org/docs/pages/AnimationMixer.html)
- [SRC] `_updateTimeScale` returns 0 when `action.paused`; `_updateTime` on reaching the end of `LoopOnce` (or the last repetition) sets `paused = true` if `clampWhenFinished` else `enabled = false`, and fires `'finished'`; `_updateWeight` evaluates the fade interpolant against mixer time and, once past its end, calls `stopFading()` and sets `enabled = false` if the faded value is 0. None of these flags are reset by `setTime`. — [AnimationAction.js r187](https://github.com/mrdoob/three.js/blob/r187/src/animation/AnimationAction.js)
- [SRC] `_updateTime( deltaTime )` has an early return for `deltaTime === 0`: it returns `this.time` (mirrored for odd ping-pong rounds) without wrapping, clamping, changing `paused`/`enabled`, or firing events. So `mixer.update(0)` evaluates each enabled action at whatever `action.time` holds. — [AnimationAction.js r187](https://github.com/mrdoob/three.js/blob/r187/src/animation/AnimationAction.js)
- [RUN] three 0.187.0, clip A moves x 0->2 over 2 s:
  - `LoopOnce` + `clampWhenFinished`: `setTime(0.5)` -> x=0.5; `setTime(5)` -> x=2, `paused=true`; `setTime(0.5)` again -> **x=0** (wrong; expected 0.5). After manually setting `paused=false; enabled=true`, `setTime(0.5)` -> 0.5.
  - `LoopOnce` without clamp: `setTime(5)` -> action disabled, object restored to its original value; `setTime(0.5)` afterwards -> stays at original value (wrong).
  - `LoopRepeat` (infinite): `setTime(7.3)`, `setTime(1.1)`, `setTime(7.3)` -> identical results (x=1.3). `setTime` is order-independent **only** in this case. At exact multiples of the duration (`t=2`, `t=4`) it wraps to x=0, not the clip's end pose.
  - `crossFadeTo(b, 0.5)` issued at t=1.0: `setTime(1.25)` -> blended pose; `setTime(3)` -> A disabled; `setTime(1.25)` again -> **different pose from the first time**; `setTime(0.5)` -> not pure A. Built-in fades are unusable for random-access frames.
  - Manual pattern (`action.time = f(t)`, `setEffectiveWeight(w(t))`, `mixer.update(0)`) evaluated at t = 0.5, 1.25, 3, 1.25, 0.5 gave identical results for repeated times.
  - A single action at weight 0.5 blends 50/50 with the object's original (pre-animation) value, not with nothing: weights that sum to less than 1 pull toward the bind/rest state.
  — test script run locally against [three 0.187 AnimationMixer/AnimationAction](https://github.com/mrdoob/three.js/blob/r187/src/animation/AnimationAction.js)
- [DOC] r183: `Clock` deprecated in favour of `Timer`; r179: `Timer` moved into core. Neither is needed for offline rendering. — [three.js Migration Guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide)

### Inferences
- Reference implementation, a pure function of frame index:
  ```js
  // setup, once
  const mixer = new THREE.AnimationMixer(root);
  const act = {};
  for (const [name, clip] of Object.entries(clips)) {
    const a = mixer.clipAction(clip);
    a.setLoop(THREE.LoopRepeat, Infinity);   // never let the mixer "finish" anything
    a.clampWhenFinished = false;
    a.play();                                 // activate once; never stop()/reset() per frame
    a.setEffectiveWeight(0);
    act[name] = a;
  }

  // timeline: [{ clip, start, fadeIn, loop }] sorted by start; segment i fades in over segment i-1
  const smooth = x => x * x * (3 - 2 * x);
  function pose(frame, fps = 30) {
    const t = frame / fps;                              // never accumulate dt
    for (const a of Object.values(act)) { a.enabled = true; a.paused = false; a.weight = 0; }
    let remaining = 1;
    for (let i = timeline.length - 1; i >= 0 && remaining > 0; i--) {
      const s = timeline[i];
      if (t < s.start) continue;
      const a = act[s.clip], d = a.getClip().duration, local = t - s.start;
      a.time = s.loop ? local % d : Math.min(local, d);  // clamp == hold last frame
      const k = s.fadeIn > 0 ? smooth(Math.min(1, local / s.fadeIn)) : 1;
      a.weight += remaining * k;                         // weights always sum to 1
      remaining *= 1 - k;
    }
    mixer.update(0);                                    // evaluate at the times/weights just set
    root.updateMatrixWorld(true);
  }
  ```
  Notes: set `a.weight` directly or use `setEffectiveWeight(w)` (which also clears any fade); keep `mixer.timeScale = 1` and every `action.timeScale = 1` since time is computed in code; do not use `startAt`, `fadeIn/Out`, `crossFadeTo/From`, `warp`, `syncWith`, or mixer events (`finished`/`loop`) for logic.
- Keep weights summing to exactly 1 during blends (see the weight-0.5 test). If the same clip appears twice in overlapping segments it has only one `AnimationAction` per root (clipAction caches), so it cannot be at two times at once; `clip.clone()` gives a second action.
- For `loop` clips the `% d` in code replaces the mixer's wrap; choose explicitly whether `local == d` shows the first or last frame. For one-shots, clamp at `d` (optionally `d - 1e-6`).
- Frame time must be `frame / fps`, not a running sum, so frame N is identical whether rendered first, last, or alone (float accumulation would differ).
- Quaternion blending in the mixer is slerp-based accumulation; with two actions the result is order-independent in practice, with three or more simultaneously weighted actions the accumulation order (activation order) matters, so keep action activation order fixed at setup (as above) and never re-`play()`/`stop()` conditionally.
- Anything else time-dependent in the scene (procedural fire, particles, camera) must also be derived from `frame`; avoid `Math.random()` without a seeded PRNG, `performance.now()`, `Date.now()`, and `requestAnimationFrame` timestamps.

### Gaps
- discourse.threejs.org threads on frame-by-frame capture were not fetched; conclusions above rest on source and local tests instead.
- Not tested: additive blend mode (`AdditiveAnimationBlendMode`) under this pattern.

---

## 10. Cloning skinned characters; InstancedMesh / BatchedMesh; limits for 10-30 figures

### Takeaway
Use `SkeletonUtils.clone(gltf.scene)` once per figure: it shares geometry and materials and gives each clone its own bones and `Skeleton`. Core `InstancedMesh` and `BatchedMesh` have no skinning support in 0.187 under `WebGLRenderer`, so 10-30 figures means 10-30 `SkinnedMesh` draw calls, which is fine. No sourced benchmark for SwiftShader was found; measure with the existing harness.

### Cited Findings
- [SRC] `SkeletonUtils.clone( source )` does `source.clone()`, then for every `SkinnedMesh` creates `sourceMesh.skeleton.clone()`, remaps `skeleton.bones` to the cloned bones, and re-binds with the source `bindMatrix`. Exports of the module: `retarget`, `retargetClip`, `clone` (plus helpers). — [SkeletonUtils.js r187](https://github.com/mrdoob/three.js/blob/r187/examples/jsm/utils/SkeletonUtils.js)
- [SRC] `Mesh.copy` assigns `this.geometry = source.geometry` and `this.material = source.material` (array is shallow-copied): clones share both by reference. — [Mesh.js r187](https://github.com/mrdoob/three.js/blob/r187/src/objects/Mesh.js)
- [SRC] No reference to skinning/`SkinnedMesh` exists in `src/objects/InstancedMesh.js` or `src/objects/BatchedMesh.js` in 0.187; the WebGL program parameter is `skinning: object.isSkinnedMesh === true`. — [InstancedMesh.js](https://github.com/mrdoob/three.js/blob/r187/src/objects/InstancedMesh.js), [BatchedMesh.js](https://github.com/mrdoob/three.js/blob/r187/src/objects/BatchedMesh.js), [WebGLPrograms.js](https://github.com/mrdoob/three.js/blob/r187/src/renderers/webgl/WebGLPrograms.js)
- [SRC] Plain `Object3D.clone()` copies the `animations` array reference but not skeleton bindings, which is why `SkeletonUtils.clone` is required for skinned hierarchies. — [Object3D.js r187](https://github.com/mrdoob/three.js/blob/r187/src/core/Object3D.js)

### Inferences
- Per-figure setup:
  ```js
  function spawn(gltf, material) {
    const root = SkeletonUtils.clone(gltf.scene);
    root.traverse(o => { if (o.isSkinnedMesh) { o.material = material; o.frustumCulled = false; } });
    return { root, mixer: new THREE.AnimationMixer(root) };
  }
  ```
  One shared material for all silhouettes means one shader program; give a figure its own material instance only when it needs a different colour/uniform. Clips are shared across mixers (a clip is immutable data; each mixer creates its own bindings).
- Cost model for software WebGL: per figure per frame = CPU bone-matrix update (65 bones, negligible) + one small float-texture upload + vertex shader skinning of every vertex (4 influences x 4 texel fetches) + rasterisation. With 1-3k-vertex figures, 30 figures is under 100k skinned vertices per frame, small next to shading 2 megapixels in software. Fragment fill (fire, post-processing, shadows) will dominate; expect figure count to be a second-order cost. This is reasoning, not measurement.
- A crowd beyond what `SkinnedMesh` handles would need baked vertex-animation textures or a custom instanced-skinning shader; not needed for 10-30.
- For background figures, a cheap deterministic alternative is to pose the figure, call `SkeletonUtils`-free static baking (e.g. `mesh.getVertexPosition` per vertex into a plain `Mesh`) when they hold a static pose.

### Gaps
- No published SwiftShader timings for skinned meshes found. The harness already prints seconds per frame (`render.cjs`); test with 1, 10, 30 clones.
- Did not check whether `WebGPURenderer` (irrelevant here) supports instanced skinning in 0.187.

---

## 11. Root motion

### Takeaway
For timeline-driven video, prefer in-place clips and move the figure's root `Object3D` in code as a function of `t`; it keeps position a pure function of time and makes looping walk cycles trivial. Use baked root translation only for one-shot authored shots (e.g. the drag) exported as a single scene clip.

### Cited Findings
- [RUN] A looping clip with baked translation snaps back at each wrap (clip A's x returns to 0 at t = duration multiples). — local test against [three 0.187 AnimationAction](https://github.com/mrdoob/three.js/blob/r187/src/animation/AnimationAction.js)
- [SRC] Tracks are plain named arrays on `AnimationClip.tracks` (e.g. `mixamorigHips.position`), built by GLTFLoader per channel, so they can be filtered or edited after load. — [GLTFLoader.js r187](https://github.com/mrdoob/three.js/blob/r187/examples/jsm/loaders/GLTFLoader.js)

### Inferences
- Stripping horizontal root motion at load when a clip was not downloaded in-place:
  ```js
  function inPlace(clip, hips = 'mixamorigHips') {
    const tr = clip.tracks.find(k => k.name === `${hips}.position`);
    if (!tr) return clip;
    const v = tr.values, x0 = v[0], z0 = v[2];
    for (let i = 0; i < v.length; i += 3) { v[i] = x0; v[i + 2] = z0; }   // keep Y bob
    return clip;
  }
  ```
  To avoid foot sliding, translate the root at the clip's native stride speed: measure it once from the original hips track (`(v_end - v_start) / duration`) and store it next to the clip.
- Units: if the armature node carries a 0.01 scale, hips translation values are in centimetres in bone-local space; do speed measurements in world space (`bone.getWorldPosition`) to stay unit-safe.
- Rotation of the root (turning) should likewise be code-driven on the figure root, not on the hips bone, so that blends between clips do not fight over it.

### Gaps
- No source consulted on Mixamo's in-place option coverage per clip.

---

## 12. Attaching props to bones; attaching one character to another's hand at runtime

### Takeaway
Props: parent the prop to the hand `Bone` (`bone.add(prop)` with a tuned local offset). Character-to-hand: either parent the dragged figure's root under an anchor, or better, compute its root transform each frame from the dragger's hand world position after the draggers have been posed. Both are deterministic as long as the update order is fixed: pose draggers -> update world matrices -> place victim -> pose victim.

### Cited Findings
- [SRC] `Object3D.attach( object )` "adds object as a child of this, while maintaining the object's world transform". — [Object3D.js r187](https://github.com/mrdoob/three.js/blob/r187/src/core/Object3D.js)
- [SRC] Bone names at runtime are sanitised (`mixamorig:RightHand` -> `mixamorigRightHand`), and duplicates in one file get `_1`, `_2` suffixes via `createUniqueName`. — [PropertyBinding.js r187](https://github.com/mrdoob/three.js/blob/r187/src/animation/PropertyBinding.js), [GLTFLoader.js r187](https://github.com/mrdoob/three.js/blob/r187/examples/jsm/loaders/GLTFLoader.js)
- [SRC] `SkinnedMesh.bindMode` defaults to `AttachedBindMode` ("the skinned mesh shares the same world space as the skeleton"); `DetachedBindMode` exists for sharing a skeleton across meshes. — [SkinnedMesh.js r187](https://github.com/mrdoob/three.js/blob/r187/src/objects/SkinnedMesh.js)

### Inferences
- Prop in hand:
  ```js
  const hand = figure.root.getObjectByName('mixamorigRightHand');
  hand.add(wallet);                       // wallet local transform = grip offset
  wallet.position.set(0, 8, 3);           // units are bone-local (cm if armature scale is 0.01)
  wallet.scale.setScalar(1 / 0.01);       // undo armature scale if the prop is authored in metres
  ```
  A prop under a bone inherits the 0.01 armature scale; either author the prop in the same units or compensate as above. Use `hand.attach(prop)` when the prop is already placed in world space on the reference frame.
- Dragged figure, runtime method (no Blender constraints):
  ```js
  poseFigure(draggerA, frame); poseFigure(draggerB, frame);
  scene.updateMatrixWorld(true);
  const pa = handA.getWorldPosition(new THREE.Vector3());
  const pb = handB.getWorldPosition(new THREE.Vector3());
  victim.root.position.copy(pa).add(pb).multiplyScalar(0.5).add(victimOffset);
  victim.root.quaternion.copy(dragHeading);          // from the path, a function of t
  poseFigure(victim, frame);                         // e.g. a limp "dragged" clip, in place
  ```
  This gives a plausible drag without exact hand-to-limb contact. Exact contact (hands gripping wrists) needs IK. three 0.187 ships `three/addons/animation/CCDIKSolver.js` ([SRC]: file present; API not reviewed); it is iterative but deterministic if run a fixed number of iterations from the freshly posed skeleton each frame. Baking in Blender (section 5) is the lower-risk route when contact must be exact.
- Parenting a whole character root under another character's hand bone works with `AttachedBindMode` (skin matrices are computed from bone world matrices relative to the mesh's own world matrix), but the child inherits hand rotation and armature scale; copying position only, as above, is easier to control.
- Do not attach across figures that are driven by one mixer rooted at a common parent if their bone names collide (see section 5).

### Gaps
- `CCDIKSolver` API and determinism in 0.187 not reviewed (file presence only).

---

## 13. Silhouette materials, rim light, outlines, ShaderMaterial skinning, shadows

### Takeaway
Pure black silhouettes: one shared `MeshBasicMaterial({ color: 0x000000 })` on all `SkinnedMesh`es (skinning is automatic for built-in materials). Rim-lit variant: `MeshLambertMaterial({ color: 0x050505, flatShading: true })` plus a warm `PointLight` at the fire. Shadow maps are the expensive option in software rendering and a point light is the worst case; fake the ground shadow instead.

### Cited Findings
- [SRC] Skinning is enabled per draw from the object, not the material: `skinning: object.isSkinnedMesh === true` -> `#define USE_SKINNING`. There is no `material.skinning` flag in 0.187. — [WebGLPrograms.js r187](https://github.com/mrdoob/three.js/blob/r187/src/renderers/webgl/WebGLPrograms.js), [WebGLProgram.js r187](https://github.com/mrdoob/three.js/blob/r187/src/renderers/webgl/WebGLProgram.js)
- [SRC] Shader chunks available for custom shaders: `skinning_pars_vertex`, `skinbase_vertex`, `skinnormal_vertex`, `skinning_vertex`. — [ShaderChunk directory r187](https://github.com/mrdoob/three.js/tree/r187/src/renderers/shaders/ShaderChunk)
- [SRC] In 0.187 `WebGLShadowMap` warns "PCFSoftShadowMap has been removed. Using PCFShadowMap instead." and imports `WebGLCubeRenderTarget` (point-light shadows render to a cube target). Constants present: `BasicShadowMap`, `PCFShadowMap`, `PCFSoftShadowMap`, `VSMShadowMap`. — [WebGLShadowMap.js r187](https://github.com/mrdoob/three.js/blob/r187/src/renderers/webgl/WebGLShadowMap.js)
- [DOC] r182: `PCFSoftShadowMap` deprecated with WebGLRenderer; use `PCFShadowMap`. — [three.js Migration Guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide)
- [SRC] GLTFLoader auto-applies `flatShading` only when normals are absent; otherwise set it yourself on the replacement material. — [GLTFLoader.js r187](https://github.com/mrdoob/three.js/blob/r187/examples/jsm/loaders/GLTFLoader.js)

### Inferences
- A `ShaderMaterial` on a `SkinnedMesh` gets `USE_SKINNING` defined automatically, but must include the chunks itself:
  ```glsl
  #include <common>
  #include <skinning_pars_vertex>
  void main() {
    #include <skinbase_vertex>
    #include <begin_vertex>
    #include <skinning_vertex>
    #include <project_vertex>
  }
  ```
  (add `beginnormal_vertex` + `skinnormal_vertex` + `defaultnormal_vertex` if normals are needed). `onBeforeCompile` on a built-in material is usually less work than a full `ShaderMaterial`.
- Outline options, cheapest first: (a) none needed for black-on-bright; (b) rim via Lambert + point light behind the figures (N.L only lights faces turned toward the fire, giving a natural edge glow with `flatShading`); (c) inverted hull: second skinned draw with `side: THREE.BackSide`, vertices pushed along normals in `onBeforeCompile` (requires exported normals); (d) post-process edge detection (`OutlinePass` in addons) which adds several full-screen passes and is the slowest under SwiftShader.
- Shadows in SwiftShader: each shadow-casting directional/spot light re-renders (and re-skins) all casters once; a point light does so six times into a cube map; all on CPU. Cheaper deterministic substitutes: a dark radial-gradient decal under each figure, or a flattened "planar shadow" copy of each figure (second draw with a projection matrix that squashes onto the ground plane away from the fire position), which costs one extra skinned draw per figure and no render target.
- `MeshBasicMaterial` black is unaffected by lights, tone mapping and colour management, so it is the most reproducible choice.

### Gaps
- No measured cost of `PCFShadowMap` vs fake shadows under SwiftShader at 1080x1920; measure in the harness.
- `OutlinePass` behaviour with skinned meshes in 0.187 not verified.

---

## 14. Skinning performance in SwiftShader / headless Chromium pitfalls

### Takeaway
Skinning works in software WebGL2 with no special handling: three.js 0.187 is WebGL2-only and its bone texture is an RGBA32F texture sampled in the vertex shader, which WebGL2 supports natively. The main headless risk is context creation, not skinning: since Chrome 130 the automatic SwiftShader fallback is deprecated and WebGL on software requires the explicit `--enable-unsafe-swiftshader` opt-in, which the repo's `render.cjs` already passes.

### Cited Findings
- [SRC] Bone matrices are uploaded as `new DataTexture( boneMatrices, size, size, RGBAFormat, FloatType )`. — [Skeleton.js r187](https://github.com/mrdoob/three.js/blob/r187/src/objects/Skeleton.js)
- [SRC] `WebGLCapabilities` reports `isWebGL2: true` unconditionally ("keeping this for backwards compatibility"); `WebGLExtensions` requests `EXT_color_buffer_float` and `OES_texture_float_linear` at init. — [WebGLCapabilities.js r187](https://github.com/mrdoob/three.js/blob/r187/src/renderers/webgl/WebGLCapabilities.js), [WebGLExtensions.js r187](https://github.com/mrdoob/three.js/blob/r187/src/renderers/webgl/WebGLExtensions.js)
- Chromium's SwiftShader doc: the opt-in software WebGL path is SwANGLE (ANGLE on SwiftShader Vulkan), launched with `--use-gl=angle --use-angle=swiftshader-webgl --enable-unsafe-swiftshader`; SwiftShader is described as a security risk because of JIT-ed code in the GPU process. — [Chromium docs: Using Chromium with SwiftShader](https://chromium.googlesource.com/chromium/src/+/da170c2267b2201954efe1c8fa5d2d89ab09f7bf/docs/gpu/swiftshader.md)
- Blink "Intent to Remove: SwiftShader Fallback": automatic fallback to SwiftShader for WebGL is deprecated starting Chrome 130 and to be removed; context creation fails instead unless opted in. — [blink-dev thread](https://groups.google.com/a/chromium.org/g/blink-dev/c/yhFguWS_3pM)
- three.js forum thread on the same change. — [discourse.threejs.org: Swiftshader is going away, what to do?](https://discourse.threejs.org/t/swiftshader-is-going-away-what-to-do/76140)
- Chromium-dev report: SwiftShader WebGL in headless was disabled on ARM Macs (since M111). — [chromium-dev thread](https://groups.google.com/a/chromium.org/g/chromium-dev/c/8eR2GctzGuw)
- [SRC] Existing harness launches Chromium with `['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']`, viewport 1080x1920, `deviceScaleFactor: 1`, captures via `canvas.toDataURL('image/jpeg', 0.95)` with `preserveDrawingBuffer: true`, and logs the unmasked renderer string and seconds per frame. — local `/home/user/cs2-content-pipeline/three_studio/render.cjs`, `/home/user/cs2-content-pipeline/three_studio/src/main.js`
- [DOC] r187: WebGLRenderer uses `WeakRef` and `FinalizationRegistry`; `setViewport()`/`setScissor()` no longer scale by pixel ratio when a render target is bound. — [three.js Migration Guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide)

### Inferences
- Chromium's doc names the flag value `swiftshader-webgl` while the harness uses `swiftshader`; the harness evidently works today (it has produced renders), but the logged `UNMASKED_RENDERER_WEBGL` string should be asserted to contain "SwiftShader" so a silent switch to another backend is caught. Pin the Playwright/Chromium version: software rasteriser output is reproducible for a fixed binary and flags, but no source guarantees bit-identical pixels across Chromium versions or CPU architectures.
- "Reproducible from index alone" requires, beyond section 9: no dependence on previous frames' GPU state (no temporal accumulation, no ping-pong feedback buffers unless re-simulated from frame 0), all assets loaded before `READY`, shader compilation finished before frame 0 is captured (render one warm-up frame; `renderer.compile` / `renderer.compileAsync( scene, camera )` exist in 0.187 [SRC]), fonts loaded, and capture done synchronously in the same task as `renderer.render` (already the case).
- `antialias: true` (MSAA) works under SwiftShader but multiplies fill cost; for black silhouettes MSAA matters visually (edges), so keep it and budget for it, or render at 1x and accept JPEG softening. `renderer.setPixelRatio(1)` explicitly.
- Skinning cost itself is vertex-bound (section 10). Texture uploads of a 20x20 float texture per figure per frame are negligible.
- JPEG-through-base64 capture is lossy and slow-ish; PNG or `gl.readPixels` raw RGBA piped to ffmpeg `-f rawvideo` avoids generation loss. Not a skinning issue, but relevant to "reproducible" if byte-identical frames are expected.

### Gaps
- No authoritative statement found on SwiftShader determinism across runs/machines; no benchmark numbers for skinned meshes.
- Did not verify which exact Chrome version removes (rather than deprecates) the opt-in flag; if `--enable-unsafe-swiftshader` disappears in a future Chromium, the fallback is Mesa llvmpipe via `--use-angle=gl`/EGL or a real GPU. Pinning Playwright avoids the question for now.

---

## 15. Breaking changes r170-r187 relevant here

### Takeaway
Nothing in r170-r187 breaks the GLTFLoader -> SkinnedMesh -> AnimationMixer path on `WebGLRenderer`. The relevant items are housekeeping: `Clock` deprecated (r183), `PCFSoftShadowMap` deprecated/removed for WebGL (r182, removal warning in r187 source), colour-management method renames (r177), and a TSL-only skinning change for `WebGPURenderer` (r186). Stay on `WebGLRenderer` for software rendering.

### Cited Findings
All from the [three.js Migration Guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide) unless noted:
- r171: `three/webgpu` and `three/tsl` are the import paths for `WebGPURenderer` and TSL (core `three` stays WebGL).
- r174: `Timer` no longer uses the Page Visibility API automatically; `RenderTarget.clone()` is now a full structural clone.
- r175: `AnimationClip.parseAnimation()` deprecated (legacy JSON format; does not affect glTF).
- r176: WebP/AVIF support detection removed from `GLTFLoader`.
- r177: `ColorManagement.fromWorkingColorSpace()` -> `workingToColorSpace()`, `toWorkingColorSpace()` -> `colorSpaceToWorking()`.
- r179: `Timer` moved into core; `WebGLRenderer` parameter `reverseDepthBuffer` -> `reversedDepthBuffer`.
- r181: `renderAsync()`/`computeAsync()` on WebGPURenderer deprecated; `KTX2Loader.detectSupportAsync()` deprecated.
- r182: `PCFSoftShadowMap` deprecated with WebGLRenderer, use `PCFShadowMap`. [SRC] r187 `WebGLShadowMap` prints "PCFSoftShadowMap has been removed" and substitutes `PCFShadowMap`. — [WebGLShadowMap.js r187](https://github.com/mrdoob/three.js/blob/r187/src/renderers/webgl/WebGLShadowMap.js)
- r183: `Clock` deprecated in favour of `Timer`; `WebGLCubeRenderTarget` not usable with WebGPURenderer.
- r185: WebGPURenderer changed premultiplied-alpha handling.
- r186: `LightProbeGrid` renamed `LightProbeGridWebGL` for WebGLRenderer; **`SkinnedMesh` TSL behaviour changed: `positionLocal` no longer updates skinned transforms, use `positionGeometry`** (WebGPURenderer/TSL node materials only); `PCFSoftShadowMap` removed from WebGPURenderer.
- r187: PMREMs based on cube render targets, `CubeUVReflectionMapping` removed; WebGPURenderer and WebGLRenderer use `WeakRef`/`FinalizationRegistry`; `setViewport()`/`setScissor()` no longer scale by pixel ratio when a render target is bound.
- The guide already lists a "187 -> 188" section (`builtinGIContext()` removed), i.e. r188 exists as of this research; `package.json` uses `^0.187.0`, and the lockfile pins the actual version.
- [SRC] `SkeletonUtils` in 0.187 still exports `clone`, `retarget`, `retargetClip`; `AnimationMixer.setTime`/`update` and `AnimationAction` internals are as quoted in section 9. — [SkeletonUtils.js r187](https://github.com/mrdoob/three.js/blob/r187/examples/jsm/utils/SkeletonUtils.js)

### Inferences
- Because three is pre-1.0 semver, `^0.187.0` resolves only to 0.187.x patch releases, so an accidental jump to r188 is not possible without editing `package.json`; keep `package-lock.json` committed for reproducibility.
- [MEM] Colour management defaults (since r152): `ColorManagement.enabled = true`, `renderer.outputColorSpace = SRGBColorSpace`, glTF base-colour textures and vertex colours treated as sRGB/linear per spec by GLTFLoader. For silhouettes with `MeshBasicMaterial` black this is moot; for fire-coloured lights remember `Color` hex inputs are sRGB and lighting math is linear.
- `WebGPURenderer` offers no benefit here: headless software Chromium does not expose a WebGPU adapter by default, so it would fall back to its WebGL2 backend with a different (node-material) shader path and the r186 skinning caveat. `WebGLRenderer` remains fully supported in r187.

### Gaps
- The last ~17k characters of the migration guide page were not read (older releases, below r170), so nothing in the r170-r187 range is missing, but GLTFLoader-specific PR-level changes (not listed in the migration guide) were not audited.
- three.js release notes for r187 itself (GitHub releases page) were not fetched.
