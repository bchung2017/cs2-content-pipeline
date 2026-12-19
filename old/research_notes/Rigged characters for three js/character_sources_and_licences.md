# Sources of rigged low-poly human character models and their licences (as of 14 Dec 2026)

Reading notes for the report writer:
- "Search summary" after a link means the page itself could not be fetched (HTTP 403) and the wording comes from a search-engine summary of that page; treat quoted words there as close paraphrase, not verified verbatim.
- Quotes without that flag were extracted from the fetched page by a summarising fetch tool; short phrases are reliable, but re-open the URL before pasting any into a legal/credits file.
- Use case assessed throughout: frames rendered in three.js into a monetised YouTube Short / TikTok (rendered 2D video, not a game, no model file shipped to viewers); separately, whether the model file may sit in a public GitHub repo.

## 1. Licence per source, and does it explicitly allow rendered commercial video?

### Takeaway
CC0 sources (Kenney, KayKit, MakeHuman core assets, most Quaternius kits, CC0-filtered Poly Pizza/Sketchfab/OpenGameArt items) are the only ones that clear both the video use and a public repo without conditions. Mixamo and Reallusion explicitly cover commercial video but forbid redistributing raw files; Synty's EULA covers videogames only (other productions need written agreement); Ready Player Me is shut down.

### Cited Findings

**Mixamo (Adobe)**
- Adobe's Mixamo help page states characters and animations may be used royalty free for personal, commercial and non-profit projects, with creating films and video games among the listed examples; Mixamo is free and needs no purchase or subscription (search summary; page returned 403 to direct fetch) — [Adobe Mixamo FAQ](https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html)
- Adobe community FAQ (posted 29 Sep 2022): free "for unlimited commercial or non commercial use", "with no licensing or royalty fees" — [Adobe Community: Mixamo FAQ, licensing, royalties, ownership, EULA and TOS](https://community.adobe.com/questions-696/mixamo-faq-licensing-royalties-ownership-eula-and-tos-589400)
- Same FAQ, redistribution: "the only thing you can't do is distribute the raw character and animation files." and "You may not distribute the files to customers or non-team members however." — [Adobe Community FAQ](https://community.adobe.com/questions-696/mixamo-faq-licensing-royalties-ownership-eula-and-tos-589400)
- Same FAQ, AI: "The only research application Mixamo content can't be used in is training machine-learning models." — [Adobe Community FAQ](https://community.adobe.com/questions-696/mixamo-faq-licensing-royalties-ownership-eula-and-tos-589400)
- Same FAQ, credit: you "are not required to give credit to Adobe, Mixamo, or Fuse in any way." — [Adobe Community FAQ](https://community.adobe.com/questions-696/mixamo-faq-licensing-royalties-ownership-eula-and-tos-589400)
- Currency check: a Community Expert reply dated 8 Nov 2026 in that thread says "Yes, no rules are changed till now."; the replies are not labelled Adobe staff, and the 2022 post's "technology preview" wording may be stale — [Adobe Community FAQ](https://community.adobe.com/questions-696/mixamo-faq-licensing-royalties-ownership-eula-and-tos-589400)

**Quaternius**
- Licence is now per kit: "each kit uses either CC0 or the QAL License"; "Each kit's license is listed in the details panel on the right of its page" and is "also included as a .txt file in the download." — [Quaternius FAQ](https://quaternius.com/faq.html)
- "You can use any of them without the need for attribution in commercial, educational, and personal projects." — [Quaternius FAQ](https://quaternius.com/faq.html)
- "QAL does not allow direct reselling." The FAQ does not address non-sale redistribution (e.g. a public repo) of QAL kits — [Quaternius FAQ](https://quaternius.com/faq.html)
- Universal Base Characters: CC0, "Free to use in personal, educational and commercial projects." — [Quaternius Universal Base Characters](https://quaternius.com/packs/universalbasecharacters.html)
- Universal Animation Library 2: "Free to use in personal, educational and commercial projects. (CC0 License)" — [Quaternius UAL2](https://quaternius.com/packs/universalanimationlibrary2.html)
- Universal Animation Library (1) on itch.io: Creative Commons Zero v1.0 Universal — [itch.io: Universal Animation Library](https://quaternius.itch.io/universal-animation-library)
- A third-party guide describes "Quaternius Asset Licence (QAL v1.0) for current packs. Older packs were CC0", free, no attribution, no reselling — [Cinevva guide](https://app.cinevva.com/guides/free-rigged-3d-character-models); partly contradicted by Quaternius's own pages, which still label the current Universal Base Characters and UAL2 kits CC0 ([UBC](https://quaternius.com/packs/universalbasecharacters.html), [UAL2](https://quaternius.com/packs/universalanimationlibrary2.html))

**Kenney**
- "all game assets on the asset pages are public domain licensed (CC0)"; "You're free to use them, even in commercial projects."; "Attribution is not required." — [Kenney support](https://kenney.nl/support)
- Mini Characters asset page lists licence Creative Commons CC0 — [Kenney Mini Characters](https://kenney.nl/assets/mini-characters)

**KayKit (Kay Lousberg)**
- KayKit Adventurers: "Free for personal and commercial use, no attribution required. (CC0 Licensed)"; "But please don't resell unmodified copies or claim them as your own." (a request alongside a CC0 grant; itch licence field reads Creative Commons Zero v1.0 Universal) — [KayKit Adventurers on itch.io](https://kaylousberg.itch.io/kaykit-adventurers)

**Poly Pizza**
- Aggregator of 10,000+ free low-poly models; licence is per model, CC0 or CC-BY; the API exposes a per-model licence field that should be checked (third-party description; poly.pizza's own licence page returned 403) — [Tessl: poly-pizza-api skill](https://tessl.io/registry/skills/github/jasonkneen/tiny-world-builder/poly-pizza-api)
- Rigged characters are a minority of Poly Pizza's catalogue; it hosts the "100 Avatars" bundles — [Cinevva guide](https://app.cinevva.com/guides/free-rigged-3d-character-models)

**Sketchfab**
- Free downloads carry a Creative Commons licence chosen by the uploader; most downloadable models are CC BY, and over 2,000 are CC0 (search summary of Sketchfab blog posts) — [Sketchfab: An Introduction to Creative Commons Licenses](https://sketchfab.com/blogs/community/an-introduction-to-creative-commons-licenses), [Sketchfab: licence filters](https://sketchfab.com/blogs/community/refine-downloadable-model-searches-with-new-license-filters)
- Store "Standard" licence: prohibits to "sell, license, distribute or otherwise make available the Licensed Material as a stand-alone file"; "Editorial" licence "cannot be used for any commercial or promotional use" — [Sketchfab licences](https://sketchfab.com/licenses)
- Standard licence credit clause applies to audio/visual productions that credit other providers: "credit shall be accorded, where technically feasible, in equal size and comparable placement" — [Sketchfab licences](https://sketchfab.com/licenses)
- Sketchfab published a post titled "Restricting Generative AI Use of Free Models" (page body could not be retrieved) — [Sketchfab blog](https://sketchfab.com/blogs/community/restricting-generative-ai-use-of-free-models)

**Ready Player Me — discontinued**
- Netflix acquired Ready Player Me (announced 19 Dec 2025); RPM said it would shut down its services, including the online avatar creator and PlayerZero, on 31 Jan 2026 — [TechCrunch](https://techcrunch.com/2025/12/19/netflix-acquires-gaming-avatar-maker-ready-player-me/), [Road to VR](https://roadtovr.com/netflix-acquires-xr-avatar-startup-ready-player-me/)
- 2026 follow-ups (vendor blogs of competitors) treat the shutdown as having happened and publish migration guides — [Avatar SDK: Avatar platforms 2026](https://avatarsdk.com/blog/2026/08/31/avatar-platforms-2026-whos-alive-whos-gone/), [Avatar SDK migration guide](https://avatarsdk.com/blog/2026/07/07/ready-player-me-migration-guide/), [Genies](https://genies.com/blog/ready-player-me-shutdown)
- Whether already-exported GLBs remain usable is disputed between vendor sources: Avatar SDK says exported GLB files keep working ([Avatar SDK migration guide](https://avatarsdk.com/blog/2026/07/07/ready-player-me-migration-guide/)); contradicted by Genies, which says avatars cannot be exported for other platforms ([Genies](https://genies.com/blog/ready-player-me-shutdown)). Neither addresses licence terms.

**Synty Studios (POLYGON)**
- EULA grant: "to incorporate the Asset into Products produced under your direct control, and into promotional materials (graphics, videos or print media) for those Products" — [Synty EULA](https://syntystore.com/pages/end-user-licence-agreement)
- "Product" is defined as "any videogame (which will always be covered by your licence), or any other product or production that we agree with you in writing". Film/linear video is not named — [Synty EULA](https://syntystore.com/pages/end-user-licence-agreement)
- "You must not share the source files of any Assets outside your team." — [Synty EULA](https://syntystore.com/pages/end-user-licence-agreement)
- Prohibited: "Inclusion in datasets utilised by Generative AI Programs; or in the development of Generative AI Programs."; "Generation of 3D models utilising Generative AI Programs."; "You may not upload source files or models to third party services for the purpose of 3D model generation."; also NFT/blockchain and "Metaverse-related and/or Game Creation Software" uses — [Synty EULA](https://syntystore.com/pages/end-user-licence-agreement)
- Seats: "each single licence purchase you make includes five seats for your Team."; Humble Bundle purchases "are limited to one seat only." One Time Purchase Licence text is "As at 9 July 2026." — [Synty EULA](https://syntystore.com/pages/end-user-licence-agreement)

**Reallusion (ActorCore / Character Creator content)**
- Standard License table includes "Render image or video for commercial use" and "Export to 3rd party software" — [Reallusion Content Policy](https://www.reallusion.com/license/content.html)
- Exporting content to FBX/OBJ for use outside Reallusion software requires a Standard License; "royalty-free" is defined as a one-time payment with no future fees (search summary) — [Reallusion Content EULA](https://www.reallusion.com/Content/EULA/EULA.htm)
- Content may not be used in ways that compete with Reallusion, "including distribution through image libraries, stock videos, online market for 3D models."; resale or redistribution and embedding in applications/services require Enterprise licensing — [Reallusion Content Policy](https://www.reallusion.com/license/content.html)
- "Use for AI training and deep learning" is available only under the Enterprise licence — [Reallusion Content Policy](https://www.reallusion.com/license/content.html)
- The Content Policy page does not mention ActorCore by name — [Reallusion Content Policy](https://www.reallusion.com/license/content.html)

**MakeHuman / MPFB**
- "All core assets are shared under Creative Commons, CC0."; "The effective consequence of this is that you are free to do as you see fit with the asset or derivates of the assets."; no need to "include any copyright notices nor give attribution." — [MakeHuman licence page](http://static.makehumancommunity.org/about/license.html)
- "The source code of MPFB is shared under GPL and the source code of MakeHuman is shared under AGPL." (applies to the programs, not to the exported CC0 core assets) — [MakeHuman licence page](http://static.makehumancommunity.org/about/license.html)
- The CC0 statement covers "core assets" only; the page does not define the term or state how community/third-party assets are licensed — [MakeHuman licence page](http://static.makehumancommunity.org/about/license.html)

**itch.io asset packs**
- Licence is set by each creator (pack metadata "Release Info -> License for assets", or free-text terms in the description); many packs use custom terms, e.g. no redistribution/resale with attribution optional — [itch.io community post](https://itch.io/post/1710038), [example custom terms](https://verzatiledev.itch.io/terms-of-use)
- A "free / no attribution" pack is not necessarily CC0; itch.io threads show creators with stated restrictions being mistaken for CC0 — [itch.io community post](https://itch.io/post/15883873)

**OpenGameArt**
- Licence is per submission: CC0, CC-BY, CC-BY-SA, OGA-BY 3.0, GPL. OGA-BY 3.0 is CC-BY 3.0 minus the restriction on technical measures that prevent redistribution, and may be relicensed to CC-BY 3.0 — [OGA-BY 3.0 FAQ](https://opengameart.org/content/oga-by-30-faq)
- CC-BY-SA requires "derivative works must also be distributed under the same license."; GPL and CC-BY-SA for art are an acknowledged grey area on the site — [OpenGameArt FAQ](https://opengameart.org/content/faq)
- Kenney packs (Blocky Characters, Mini Character 1, Animated Characters 1/2) are mirrored there as CC0 — [OGA: Blocky Characters](https://opengameart.org/content/blocky-characters), [OGA: Animated Characters 1](https://opengameart.org/content/animated-characters-1)

**AI generators with auto-rigging (Meshy, Tripo)**
- Meshy Free plan: output is CC BY 4.0, commercial use allowed with attribution, user owns output; Pro/Premium/Ultra/Studio/Enterprise: private licence, full commercial use. "All paid plans include commercial use." — [Meshy docs: pricing and credits](https://docs.meshy.ai/en/webapp/pricing)
- Meshy asks free-plan users to credit Meshy in the description of the commercial page (search summary) — [Meshy help: Can I use Meshy assets commercially](https://intercom.help/meshy/en/articles/16102098-can-i-use-meshy-assets-commercially)
- Tripo: Tripo's own blog posts conflict on the free tier. Some say free outputs are public and CC BY 4.0 with attribution ([Tripo blog](https://www.tripo3d.ai/blog/commercial-use-ai-3d-models)); contradicted by others saying the pricing page labels the free plan non-commercial while the Terms (last updated 11 Jul 2025) may conflict with that label ([Tripo blog](https://www.tripo3d.ai/blog/illustration-to-stl-free-plan-limits), [Tripo blog](https://www.tripo3d.ai/blog/ai-3d-models-commercial-use-legal)). Paid Tripo plans are described as private models with commercial use ([Tripo blog](https://www.tripo3d.ai/blog/are-ai-3d-models-royalty-free)).

### Inferences
- Explicit "video/film" wording exists only for Mixamo ("films"), Reallusion ("Render image or video for commercial use") and, in the negative, Synty (video only as promotional material for a Product; standalone video needs written agreement). CC0 sources do not mention video because CC0 waives all rights; rendered monetised video is covered by that waiver.
- Synty is the one source where the stated use case is outside the default licence: a YouTube Short is not a videogame, and it is not promotional material for a videogame. Use would need Synty's written agreement.
- For CC-BY (Sketchfab, Poly Pizza, OGA, Meshy free) rendered commercial video is permitted by the licence itself, conditional on attribution; CC BY-NC items are excluded by monetisation, and CC BY-ND is risky if the model is restyled.
- Ready Player Me should be dropped from consideration: no service to generate from, and no retrievable terms for old exports.

### Gaps
- Adobe's current Mixamo help page and Adobe General Terms could not be fetched directly (403); the exact current sentence naming "films" is from a search summary. Re-open the page in a browser before relying on it.
- No ActorCore-specific licence page was retrieved; the findings are Reallusion's general content policy, which is assumed (not confirmed) to govern ActorCore purchases.
- poly.pizza's own licence/terms page was not retrievable (403).
- Sketchfab's own definitions of each CC option and its NoAI restriction text were not retrieved.
- The text of Quaternius's QAL licence, and which specific kits use it, was not retrieved.
- Ready Player Me's final terms for previously exported avatars: no reliable source found.
- Tripo's primary Terms and pricing page were not read; only its (self-interested, mutually inconsistent) blog posts.
- OpenGameArt and itch.io: nothing specific to video use found; depends entirely on each item's licence.

## 2. Which sources require attribution, and in what form?

### Takeaway
No attribution: Kenney, KayKit, Quaternius (CC0 and QAL), MakeHuman core assets, Mixamo, Synty, Reallusion, Meshy paid. Attribution required: any CC-BY item (Sketchfab, Poly Pizza, OpenGameArt, some itch.io packs) and Meshy's free tier.

### Cited Findings
- Kenney: "Attribution is not required." — [Kenney support](https://kenney.nl/support)
- Quaternius: "No, attribution is not necessary."; "credit is always appreciated." — [Quaternius FAQ](https://quaternius.com/faq.html)
- KayKit: "no attribution required" — [KayKit Adventurers](https://kaylousberg.itch.io/kaykit-adventurers)
- MakeHuman: no need to "include any copyright notices nor give attribution." — [MakeHuman licence page](http://static.makehumancommunity.org/about/license.html)
- Mixamo: credit is optional — [Adobe Community FAQ](https://community.adobe.com/questions-696/mixamo-faq-licensing-royalties-ownership-eula-and-tos-589400)
- Sketchfab: under a CC licence, anyone using a free model must credit the creator, except CC0; Sketchfab has a help article on crediting downloads (search summary) — [Sketchfab help: Crediting users for 3D model downloads](https://help.sketchfab.com/en/articles/16152215-crediting-users-for-3d-model-downloads)
- Sketchfab Standard (paid) licence: credit only where other providers are credited in an audio/visual production — [Sketchfab licences](https://sketchfab.com/licenses)
- Poly Pizza CC-BY items: suggested credit is title, creator, poly.pizza link, licence; a real-world example reads "Title by Author [CC-BY] via Poly Pizza" (third-party sources) — [Tessl: poly-pizza-api](https://tessl.io/registry/skills/github/jasonkneen/tiny-world-builder/poly-pizza-api), [itch.io post](https://itch.io/post/13088331)
- OpenGameArt suggested format: "[asset name]" by [author name] licensed [license(s)]: [asset url] (search summary) — [OpenGameArt FAQ](https://opengameart.org/content/faq)
- Meshy free plan: CC BY 4.0, attribution to Meshy, placed in the description of the commercial page — [Meshy docs](https://docs.meshy.ai/en/webapp/pricing), [Meshy help](https://intercom.help/meshy/en/articles/16102098-can-i-use-meshy-assets-commercially)

### Inferences
- For a Short, a CC-BY credit would go in the video description (title, author, source URL, licence name/link, note of modifications). That fits YouTube and TikTok descriptions but is a per-video obligation the pipeline would have to emit automatically; CC0 sources remove it.

### Gaps
- No platform-specific guidance found on whether a description-field credit satisfies CC BY "reasonable manner" for Shorts/TikTok; this is the common practice, not a cited rule.

## 3. Formats: which ship GLB/glTF directly?

### Takeaway
Direct glTF/GLB: KayKit, Quaternius (glTF; UAL2 lists GLB), Poly Pizza, Sketchfab, and Kenney per third-party description. FBX-only (needs conversion via Blender or FBX2glTF): Mixamo, Synty. MakeHuman/MPFB and Reallusion are export-from-tool workflows.

### Cited Findings
- KayKit Adventurers: "Included files are .FBX, .GLTF"; .blend source at the $11.95 tier — [KayKit Adventurers](https://kaylousberg.itch.io/kaykit-adventurers)
- Quaternius Universal Base Characters: FBX, OBJ, Blend, glTF; .blend source only in the paid Source version — [Quaternius UBC](https://quaternius.com/packs/universalbasecharacters.html)
- Quaternius UAL2: FBX, GLB, Blend — [Quaternius UAL2](https://quaternius.com/packs/universalanimationlibrary2.html)
- Quaternius FAQ: "You can open the .blend files directly or import the FBX files." — [Quaternius FAQ](https://quaternius.com/faq.html)
- Kenney character assets (itch.io listing): FBX (models, animations), Blender source, PNG textures, SVG/AI, Unity package (search summary) — [Kenney Character Assets on itch.io](https://kenney.itch.io/kenney-character-assets); a third-party guide lists Kenney as "FBX, glTF, and others" — [Cinevva guide](https://app.cinevva.com/guides/free-rigged-3d-character-models)
- Poly Pizza: API exposes GLB and FBX downloads and a format filter for glb, fbx, obj (third-party) — [Tessl: poly-pizza-api](https://tessl.io/registry/skills/github/jasonkneen/tiny-world-builder/poly-pizza-api)
- Mixamo: FBX — [Cinevva guide](https://app.cinevva.com/guides/free-rigged-3d-character-models)
- Sketchfab: glTF, FBX and others — [Cinevva guide](https://app.cinevva.com/guides/free-rigged-3d-character-models)
- Synty POLYGON Western: Unreal 5.3 project, Unity 2022.3 package, FBX source files — [Synty POLYGON Western Pack](https://syntystore.com/products/polygon-western-pack)
- Reallusion: export formats FBX, OBJ, USD named in the content policy — [Reallusion Content Policy](https://www.reallusion.com/license/content.html)
- 100 Avatars (Polygonal Mind): FBX, glTF — [Cinevva guide](https://app.cinevva.com/guides/free-rigged-3d-character-models)

### Inferences
- For a three.js pipeline, KayKit and Quaternius need no conversion step; Mixamo adds an FBX->GLB step per character/clip.

### Gaps
- Meshy/Tripo export formats and whether rigged exports are GLB were not confirmed (Meshy's "Export and file formats" guide was not read).
- Per-pack format lists on kenney.nl were not read; a user comment on OpenGameArt reports the Mini Character FBX losing animations on import when following the instructions ([OGA: Mini Character 1](https://opengameart.org/content/mini-character-1)).
- Mixamo's Collada option and FBX version variants: not sourced in this pass.

## 4. Skeleton / rig and Mixamo or humanoid-standard compatibility

### Takeaway
Quaternius's "universal humanoid rig" plus its CC0 Universal Animation Library is the only fully CC0 character-plus-motion stack found; Mixamo is its own de facto standard skeleton; KayKit uses its own shared rig with its own free animation pack. Retargeting between these families is possible but not turnkey in three.js.

### Cited Findings
- Quaternius Universal Base Characters: Humanoid rig, retargetable in any engine, stated to work with the Universal Animation Library; page does not mention Mixamo — [Quaternius UBC](https://quaternius.com/packs/universalbasecharacters.html)
- Quaternius UAL2: "created using a universal humanoid rig, which is compatible with Unreal Engine, Godot and Unity, ready for retargeting."; Source version: "All 130+ animations."; the quaternius.com page does not mention Mixamo — [Quaternius UAL2](https://quaternius.com/packs/universalanimationlibrary2.html); the itch.io listing for UAL2 is reported to say it is compatible with other common rigs, "Mixamo for example" (search summary) — [itch.io: UAL2](https://quaternius.itch.io/universal-animation-library-2)
- UAL (1): free Standard version has 45 animations; library has 120+ (search summary) — [80.lv](https://80.lv/articles/get-your-hands-on-over-120-ready-to-use-game-animations), [itch.io: UAL](https://quaternius.itch.io/universal-animation-library)
- KayKit Adventurers: "fully rigged and animated."; "Basic movement animations included, more free animations here." (separate free KayKit Character Animations pack); Source tier includes "75 animations." — [KayKit Adventurers](https://kaylousberg.itch.io/kaykit-adventurers)
- KayKit's five free adventurers share one rig, so animations transfer between them — [Cinevva guide](https://app.cinevva.com/guides/free-rigged-3d-character-models)
- Mixamo: rigged, textured humanoids ("a few dozen") with thousands of clips applied on download — [Cinevva guide](https://app.cinevva.com/guides/free-rigged-3d-character-models)
- 100 Avatars (Polygonal Mind, CC0): rigged humanoids described as compatible with Mixamo clips — [Cinevva guide](https://app.cinevva.com/guides/free-rigged-3d-character-models)
- Synty POLYGON Western: Unity "Characters set up with Mecanim (no animations included)"; Unreal version converted to the "UE4 mannequin rig." — [Synty POLYGON Western Pack](https://syntystore.com/products/polygon-western-pack)
- Kenney: Animated Characters packs (Protagonists, Retro, Survivors) ship rigged and animated; sources conflict on Mini Characters: kenney.nl lists an Animation feature ([Kenney Mini Characters](https://kenney.nl/assets/mini-characters)); contradicted by a third-party guide calling Blocky and Mini Characters unanimated ([Cinevva guide](https://app.cinevva.com/guides/free-rigged-3d-character-models)). OGA tags Blocky Characters "rigged" ([OGA: Blocky Characters](https://opengameart.org/content/blocky-characters)).
- Meshy: rigging costs 0 credits per model; animation clips beyond a free set need a paid plan — [Meshy docs](https://docs.meshy.ai/en/webapp/pricing)

### Inferences
- If Mixamo motion clips are wanted, any humanoid mesh can be uploaded to Mixamo's auto-rigger to obtain a Mixamo skeleton, but the resulting rigged FBX and clips then fall under Mixamo's "don't distribute raw files" rule, which conflicts with a public repo.
- A repo-safe stack is Quaternius base character + Quaternius UAL/UAL2 clips (same rig, both CC0) or KayKit character + KayKit animations (same rig, CC0).

### Gaps
- Bone naming/hierarchy of each rig (e.g. whether Quaternius's rig matches Mixamo bone names closely enough for three.js `SkeletonUtils.retargetClip`) was not verified from primary sources.
- MakeHuman/MPFB rig options (default, game-engine, Mixamo-style, Rigify) were not sourced in this pass; I believe MPFB offers several skeleton presets including a Mixamo-compatible one, but this is unverified here.
- ActorCore rig (CC3+/ActorCore skeleton) and its Mixamo compatibility: not sourced.
- Rig details for Kenney packs: not read from primary pages.

## 5. Poly counts, visual style, and 1860s / Western / frontier / worker clothing

### Takeaway
No CC0 pack with frock-coat/vest-and-hat 1860s men was found. The only on-theme packs located are paid: Synty POLYGON Western ($29.99, licence problem for video) and assorted CGTrader/Fab western packs with their own licences. The practical CC0 route is a neutral base body (Quaternius Universal Base Characters, MakeHuman) with period clothing/hat added or implied by silhouette.

### Cited Findings
- Quaternius Universal Base Characters: about 13k triangles average; 6 base models (Superhero, Regular, Teen proportions, male and female); 20 mix-and-match hairstyles; "topology optimized for animation" — [Quaternius UBC](https://quaternius.com/packs/universalbasecharacters.html)
- Quaternius sells/provides modular outfit kits, e.g. "Modular Character Outfits - Fantasy" (page title seen in search; contents not read) — [Quaternius Modular Character Outfits - Fantasy](https://quaternius.com/packs/modularcharacteroutfitsfantasy.html)
- KayKit Adventurers: "Low poly optimized models, suitable for all ranges of games, including mobile."; "single gradient atlas texture (1024x1024)"; 5 free characters, 8 with Extra tier; fantasy adventurer theme — [KayKit Adventurers](https://kaylousberg.itch.io/kaykit-adventurers)
- Synty POLYGON Western Pack: 8 characters with alternative colours: Cowboy, Cowgirl, Bad Guy, Gunman, Saloon Girl, Town Man, Town Woman, Sheriff; poly counts not stated; listed "Sold out" on Synty's own store at fetch time — [Synty POLYGON Western Pack](https://syntystore.com/products/polygon-western-pack)
- Synty POLYGON Western Frontier Pack exists as a separate product, listed at $49.99 on the Unity Asset Store, no animations (search summary) — [Synty Western Frontier](https://syntystore.com/products/polygon-western-frontier-pack), [Unity Asset Store](https://assetstore.unity.com/packages/3d/environments/historic/polygon-western-frontier-pack-130564)
- PSX Western Character Pack on CGTrader: 8 cowboy characters, rigged, Mixamo animations used for the demo, CC BY 4.0, $5.00 (search summary; unusual combination of paid + CC BY, verify on the listing) — [CGTrader: PSX Western Character Pack](https://www.cgtrader.com/3d-models/character/other/psx-western-character-pack)
- tt-3D Low Poly Western Complete Pack: 12 wild-west characters, rigged, not animated (Fab/Unreal marketplace; licence not read) — [Unreal forum listing](https://forums.unrealengine.com/t/tt-3d-low-poly-western-complete-pack-12-wild-west-characters/2738814)
- 100 Avatars (Polygonal Mind): 167 CC0 characters across two rounds, themes "professions, sports, fantasy" — [Cinevva guide](https://app.cinevva.com/guides/free-rigged-3d-character-models)
- A third-party guide lists Quaternius character packs as Animated Men, Knight, Robot, Zombie, Alien, none named western/worker/historical; and gives no poly counts for any source — [Cinevva guide](https://app.cinevva.com/guides/free-rigged-3d-character-models)

### Inferences
- Faceless/flat-shaded silhouette readability: KayKit (gradient-atlas, chunky proportions) and Kenney blocky/mini styles are the most abstract; Quaternius Universal Base Characters at ~13k tris are smoother, more realistic-proportioned mannequins that could be flat-shaded and rendered faceless in three.js with a custom material; Synty POLYGON is flat-coloured low-poly with faces. This is a judgement from pack descriptions, not from measured assets.
- Since frames are rendered at Shorts resolution with characters likely small, a hat + long-coat silhouette on a neutral base may be sufficient for 1860s readability; that would need custom modelling of 2-3 accessories in Blender rather than a ready-made pack.

### Gaps
- I recall that Quaternius's older "Ultimate Animated Character Pack" / "Ultimate Modular Men" packs include themed men (e.g. cowboy, worker, suit), but could not confirm it: the Ultimate Modular Men URL tried returned 404 and search did not surface a character list. Verify on quaternius.com or poly.pizza before relying on it.
- No source found for Victorian/1860s-specific (frock coat, waistcoat) rigged low-poly men under CC0 or CC-BY; a targeted Sketchfab search with the CC0/CC-BY + "rigged" filters was not run.
- Poly counts for Kenney, KayKit, Synty and Mixamo characters: not stated on the pages read.
- Reallusion ActorCore / Character Creator wardrobe (historical/western outfits) and poly counts: not researched; these are realistic rather than low-poly by default.

## 6. Blocking restrictions: public-repo redistribution, AI tools, non-game use, seats

### Takeaway
Committing model files to a public GitHub repo is clearly permitted only for CC0 (and CC-BY with attribution file) assets; it is prohibited for Mixamo, Synty, Reallusion and Sketchfab Standard-licence assets. Synty additionally blocks the non-game video use by default and bans generative-AI use.

### Cited Findings
- Mixamo: cannot "distribute the raw character and animation files"; not to "customers or non-team members"; the FAQ does not address open-source/public repos specifically, and a 2026 question on publishing research material has no official answer — [Adobe Community FAQ](https://community.adobe.com/questions-696/mixamo-faq-licensing-royalties-ownership-eula-and-tos-589400)
- Mixamo: content cannot be used for "training machine-learning models." — [Adobe Community FAQ](https://community.adobe.com/questions-696/mixamo-faq-licensing-royalties-ownership-eula-and-tos-589400)
- Synty: "You must not share the source files of any Assets outside your team."; Products = videogames unless agreed in writing; generative-AI dataset/model-generation uses prohibited; five seats per licence, one for Humble Bundle — [Synty EULA](https://syntystore.com/pages/end-user-licence-agreement)
- Reallusion: redistribution/resale and embedding require Enterprise licensing; no distribution via stock/3D-model marketplaces; AI training only under Enterprise; Standard licence covers commercial image/video rendering — [Reallusion Content Policy](https://www.reallusion.com/license/content.html)
- Sketchfab Standard licence: no making the asset available "as a stand-alone file" — [Sketchfab licences](https://sketchfab.com/licenses)
- Quaternius QAL kits: "QAL does not allow direct reselling."; FAQ is silent on free redistribution — [Quaternius FAQ](https://quaternius.com/faq.html)
- KayKit: CC0 with the request "please don't resell unmodified copies or claim them as your own." — [KayKit Adventurers](https://kaylousberg.itch.io/kaykit-adventurers)
- Kenney support page: silent on redistribution and AI beyond the CC0 dedication; refers to the licence file included with each asset — [Kenney support](https://kenney.nl/support)
- MakeHuman: code is AGPL (MakeHuman) / GPL (MPFB); exported core assets CC0 — [MakeHuman licence page](http://static.makehumancommunity.org/about/license.html)
- OpenGameArt CC-BY-SA items require derivatives to carry the same licence — [OpenGameArt FAQ](https://opengameart.org/content/faq)

### Inferences
- CC0 legally permits redistribution in a public repo regardless of the authors' polite requests (KayKit) or silence (Kenney); committing unmodified packs is lawful, though linking/downloading at build time respects the authors' wishes better.
- For Mixamo, Synty, Reallusion: keep files out of the repo (gitignore, fetch from private storage); the rendered video itself is not "raw file" distribution.
- "Use with AI tools" in this pipeline means an LLM writing scripts and possibly code, not training on or generating from the meshes; the Synty and Mixamo AI clauses target training/generation and would not obviously be triggered, but Synty's ban on uploading models to third-party 3D-generation services would block feeding a Synty mesh to Meshy/Tripo for restyling or auto-rigging.
- AGPL/GPL on MakeHuman/MPFB does not attach to exported meshes used in a video, per the CC0 statement for core assets; any non-core community asset needs an individual check.
- Whether a CC-BY-SA model makes the rendered video a share-alike "adaptation" is legally unsettled; avoid CC-BY-SA and GPL-licensed art for monetised video.

### Gaps
- Mixamo and public repositories: licence text is not explicit; the "non-team members" wording strongly implies prohibition but no official Adobe statement on GitHub was found.
- Quaternius QAL full text not read, so free redistribution of QAL kits is unknown.
- Meshy/Tripo terms on redistributing generated models (free-tier CC BY 4.0 implies allowed with attribution; paid "private licence" terms not read).
- A secondary source claims Meshy's Terms (updated 19 Sep 2026) say Meshy retains rights to free-plan output and licenses it to the user, which conflicts with the docs' "you own the output"; not verified against the primary Terms.

## 7. Price for paid options

### Takeaway
Everything needed can be had for $0 (Kenney, KayKit free tier, Quaternius Standard tiers, MakeHuman, Mixamo). Paid tiers are small one-off amounts ($8 to $50); Reallusion and AI-generator prices were not captured.

### Cited Findings
- Mixamo: free with an Adobe account, no subscription — [Adobe Mixamo FAQ](https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html) (search summary), [Cinevva guide](https://app.cinevva.com/guides/free-rigged-3d-character-models)
- KayKit Adventurers: free (5 characters); "Pay $7.95 or more and get 3 extra characters with accessories."; "Pay $11.95 or more to access the source files (.blend)" — [KayKit Adventurers](https://kaylousberg.itch.io/kaykit-adventurers)
- Quaternius Universal Animation Library (itch.io): Standard free; Pro $9.99 or more; Source $14.99 or more (search summary) — [itch.io: UAL](https://quaternius.itch.io/universal-animation-library)
- Quaternius Patreon: Silver $10/month (15 claim credits), Gold $20/month (30), Diamond $50/month (75); Patreon said to be 30% cheaper than buying kits individually; one-off Source prices appear only as images on the site — [Quaternius UBC](https://quaternius.com/packs/universalbasecharacters.html)
- Kenney: assets free (CC0) — [Kenney support](https://kenney.nl/support)
- Synty POLYGON Western Pack: $29.99 (5 seats per quantity) — [Synty POLYGON Western Pack](https://syntystore.com/products/polygon-western-pack); Western Frontier Pack $49.99 on Unity Asset Store (search summary) — [Unity Asset Store](https://assetstore.unity.com/packages/3d/environments/historic/polygon-western-frontier-pack-130564)
- CGTrader PSX Western Character Pack: $5.00 (search summary) — [CGTrader](https://www.cgtrader.com/3d-models/character/other/psx-western-character-pack)
- Meshy: Free plan includes 100 credits/month; paid plans Pro, Premium, Ultra, Studio, Enterprise (dollar amounts not on the docs page) — [Meshy docs](https://docs.meshy.ai/en/webapp/pricing)
- Reallusion: no dollar amounts on the policy page; iContent licence is "just 30 percent of the Standard License."; Extended prices shown per product — [Reallusion Content Policy](https://www.reallusion.com/license/content.html)
- MakeHuman/MPFB: open-source software (AGPL/GPL) with CC0 core assets — [MakeHuman licence page](http://static.makehumancommunity.org/about/license.html)

### Inferences
- Lowest-cost, lowest-risk combination for this use: Quaternius Universal Base Characters (free Standard, CC0, glTF) + Universal Animation Library Standard (free, CC0), optionally the $14.99 Source tier for .blend files to add period hats/coats.

### Gaps
- ActorCore per-item prices, Character Creator licence price, Meshy/Tripo monthly prices, and Sketchfab store price ranges were not captured.
- Whether Synty's "Sold out" status on the Western Pack is a storefront quirk or a withdrawal is unknown; Synty also offers a subscription (SyntyPass) whose terms were not read.
- Sources conflict on Meshy free-tier limits (100 credits/month per Meshy vs. third-party claims of 10 downloads/month, untextured only) — [3D AI Studio](https://www.3daistudio.com/3d-generator-ai-comparison-alternatives-guide/is-meshy-ai-free); not resolved.
