# Humanoid animation / mocap clip sources, licences, and coverage of the required motions (as of 14 Dec 2026)

Motion groups referred to below:
G1 drag/carry an injured person · G2 panic run, stumble, fall, get up, crawl · G3 lying injured, rolled, weak arm · G4 kneel/crouch beside, feed, lean over · G5 sit and write, guided hand · G6 calm walk, knock on door, two men talking, hand over/sign, handshake, sitting old man · G7 sideways throw while running.

## Mixamo: which required clips exist, licence, status, formats, automation

### Takeaway
Mixamo covers most single-character motions in G2, G3, G5 and G6 and has a genuine paired carry set ("Carrying" + "Being Carried") and a paired handshake, but I found NO clip for dragging a person, knocking on a door, feeding a lying person, handing over/signing a document, or a throw while running. Adobe's FAQ (as indexed) still describes Mixamo as free and royalty-free for commercial projects; I could not load the official FAQ page directly to confirm its December 2026 wording.

### Cited Findings

Clip names below come from a community index of the Mixamo catalogue (2,446 entries: display name, description, Mixamo motion ID). I downloaded `animation_prompts.json` from it and filtered it by keyword. It is a third-party snapshot of unknown date, not Adobe's own listing; confirm each on mixamo.com before planning around it. Format is `Display name` (description). — [Hugging Face: tanish434/Mixamo-Animations-Characters](https://huggingface.co/datasets/tanish434/Mixamo-Animations-Characters)

- Catalogue size: 2,446 animation files (2,317 moving, 129 static poses). — [Hugging Face dataset card](https://huggingface.co/datasets/tanish434/Mixamo-Animations-Characters)

G1, drag/carry:
- PRESENT (carrier side, one person carrying another): `Carrying` (Carrying Someone Idle), `Carrying Turn` (Carrying Someone To Turn Left), `Walking` (Walking While Carrying Someone), `Running` (Running While Carrying Someone), `Walk To Stop` (Walk To Stop While Carrying Someone). — [index](https://huggingface.co/datasets/tanish434/Mixamo-Animations-Characters)
- PRESENT (carried side, three variants): `Being Carried` (Injured And Being Carried To A Safer Place / Being Picked Up And Carried By Someone / Being Carried By Someone To A Stop). — [index](https://huggingface.co/datasets/tanish434/Mixamo-Animations-Characters)
- Nearest to dragging, object not a person: `Pull Heavy Object` (Pulling A Heavy Object), `Pull Heavy Object Stop`, `Pulling A Rope` (Mime Pulling A Rope), `Lifting Object` (Lifting A Heavy Object With Both Hands). — [index](https://huggingface.co/datasets/tanish434/Mixamo-Animations-Characters)
- Related paired clips: `Pull Pilot From Seat` / `Pulled From Seat`, `Helping Out` (Helping Someone Into A Vehicle), `Administering Cpr` / `Receiving Cpr`. — [index](https://huggingface.co/datasets/tanish434/Mixamo-Animations-Characters)
- NOT FOUND in the index: any entry containing "drag"; any two-person carry (two carriers, one casualty); fireman carry by name.

G2, panic run / stumble / fall / get up / crawl:
- Run: `Evading A Threat` (Clumsily Running To Evade A Threat), `Look Behind Run` (Running While Looking Behind), `Run Look Back`, `Fast Run`, `Running Tired` (Running Tired To Dizzy), `Injured Run`, `Goofy Running` (Feminine Scared Cartoon-Like Goofy Run), `Terrified` (Being Terrified While Standing). — [index](https://huggingface.co/datasets/tanish434/Mixamo-Animations-Characters)
- Stumble/fall forward: `Jogging Stumble` (Brief Stumble While Jogging), `Stumbling` (Stumbling Over Crate), `Tripping` (Tripping Forward While Walking / Walk To Tripping And Falling), `Fall Flat` (Falling Flat On Face From A Hit To The Back While Running), `Falling Flat Impact` (Falling Flat On Face), `Slipping` (Frantically Slip And Fall To Stomach), `Falling Down` (Knocked Over And Falling To The Ground), `Falling Forward Death` (Dying Falling Forward), `Knocked Down` (Knocked Down To Stomach). — [index](https://huggingface.co/datasets/tanish434/Mixamo-Animations-Characters)
- Get up: `Getting Up` (four variants: From Being Knocked Down On The Ground / Standing From A Lying Prone / Getting Up From Back / Getting Up From Stomach), `Standing Up` (Standing Up From Lying On Stomach), `Stand Up` (Standing Up From Back). — [index](https://huggingface.co/datasets/tanish434/Mixamo-Animations-Characters)
- Crawl: `Crawling` (Crawling Forward On Hands And Knees), `Crawl Forward`, `Low Crawl`, `Prone Forward` (Moving Forward While In Prone Position), `Crawl Backwards` (Crawling Backwards In Fear), `Crawling Backwards` (Frantically Crawling Backwards On Stomach). — [index](https://huggingface.co/datasets/tanish434/Mixamo-Animations-Characters)

G3, lying injured:
- `Laying` (Laying On Back / Laying On Back Idle / Laying Looking Behind), `Laying Breathless`, `Laying Moaning` (Laying Squirming And Moaning), `Writhing In Pain` (Laying On Back Writhing In Pain), `Laying Hand Gesture` (Laying On A Bed Gesturing With Hand), `Stroke Hand Gesture` (Stroke Victim Laying Gesturing With Hand), `Laying Mild Cough`, `Laying Severe Cough`, `Picking At Shirt` (Laying Picking At Shirt), `Dying` (Laying On The Ground Dying), `Male Laying Pose` (static poses on left/right side). — [index](https://huggingface.co/datasets/tanish434/Mixamo-Animations-Characters)
- NOT FOUND: a clip of a body being rolled onto its side by someone else.

G4, kneel / crouch / feed / lean over:
- `Kneeling Down` (Standing To Kneeling Down), `Kneeling` (Kneeling On One Knee Idle), `Kneeling Idle`, `Kneeling Inspecting` (Kneeling And Inspecting Element With Hands), `Kneeling Pointing`, `Holding Down` (Kneeling To Holding Down Moving Object), `Standing` (Standing Up From A Kneeling Position), `Crouching` (Crouching From Standing Position), `Crouching Idle`, `Crouch To Stand`, `Administering Cpr` (Administering Cpr To A Victim On The Ground). — [index](https://huggingface.co/datasets/tanish434/Mixamo-Animations-Characters)
- Lying-side counterparts for taking something by mouth: `Taking A Pill` (Laying Taking A Pill), `Using An Inhaler` (Laying Using An Inhaler). — [index](https://huggingface.co/datasets/tanish434/Mixamo-Animations-Characters)
- NOT FOUND: a kneeling person feeding/holding something to another's mouth.

G5, writing:
- `Writing` (Male Writing While Seated) is present. Related seated clips: `Seated Idle` (Seated Idle With Hands On A Table), `Sit To Type`, `Typing`. — [index](https://huggingface.co/datasets/tanish434/Mixamo-Animations-Characters)
- NOT FOUND: a hand being guided by another person to make a mark.

G6, walk / knock / talk / document / handshake / old man:
- Walk: `Walking` (Male Standard Walk / Male Careful Walk / Male Hurried Walk), `Standard Walk`, `Start Walking`, `Stop Walking` (Walking To Standing Idle). — [index](https://huggingface.co/datasets/tanish434/Mixamo-Animations-Characters)
- Door: `Opening` (Attempting To Open A Door), `Opening Door Inwards` (Male Walking And Opening A Door Inwards), `Open Door Outwards`. NO entry for knocking on a door ("Knock..." entries are all combat). Nearest hand action: `Button Pushing` (Pushing A Button With The Right Hand). — [index](https://huggingface.co/datasets/tanish434/Mixamo-Animations-Characters)
- Talking: `Talking` (General Conversation / Asking A Question / Asking A Question With One Hand / With Two Hands / Talking Finding Something Funny / Male Talking While Seated), `Sitting Talking` (Sitting And Talking To Another Person), `Standing Arguing` (two variants), `Talking At Watercooler`, `Standing Greeting`. — [index](https://huggingface.co/datasets/tanish434/Mixamo-Animations-Characters)
- Handshake (paired): `Shaking Hands 1` (2 People Shaking Hands Part 1 - Female) and `Shaking Hands 2` (2 People Shaking Hands Part 2 - Male). — [index](https://huggingface.co/datasets/tanish434/Mixamo-Animations-Characters)
- Old man: `Old Man Idle` (Old Man Standing Idle), `Old Man Walk` (Slow Old Man Shuffle Walk). No seated old-man clip; generic seated: `Sitting Idle` (Sitting Still In A Chair / Sitting In Chair Hands Resting On Thighs), `Stand To Sit`, `Sit To Stand`. — [index](https://huggingface.co/datasets/tanish434/Mixamo-Animations-Characters)
- NOT FOUND: handing over a document, signing while standing. Nearest: `Holding Idle` (Holding An Object Idle), `Holding Walk`.

G7, throw:
- `Throw` (Throwing An Object From A Standard Pose), `Throwing` (Throwing And Object), `Throw Object` (Picking Up Object And Throwing), `Frisbee Throw` (Throwing Frisbee Forward; a sideways arm action). — [index](https://huggingface.co/datasets/tanish434/Mixamo-Animations-Characters)
- NOT FOUND: a throw performed while running.

Licence and status:
- Adobe's Mixamo FAQ, as returned by search: characters and animations can be used royalty-free for personal, commercial, and non-profit projects, including films and video games; Mixamo is available free and requires no purchase or subscription. — [Adobe HelpX Mixamo FAQ](https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html)
- Adobe community FAQ (2022 thread): the only case where Mixamo content can't be used is when it is the main product, e.g. packaging the animations with a character and selling that pack on an asset store; raw files may be shared within a project team but not distributed outside it; credit to Adobe/Mixamo is not required; training machine-learning models on Mixamo content is excluded. — [Adobe Community: Mixamo FAQ, licensing, royalties, ownership, EULA and TOS](https://community.adobe.com/questions-696/mixamo-faq-licensing-royalties-ownership-eula-and-tos-589400)
- A commenter on that thread asked in August 2026 whether it was still accurate; no answer was visible in search results. — [same thread](https://community.adobe.com/questions-696/mixamo-faq-licensing-royalties-ownership-eula-and-tos-589400)
- Automation: there is no documented public API; community tools drive the site's internal endpoints from a logged-in session to bulk-download and name clips. — [gnuton/mixamo_anims_downloader](https://github.com/gnuton/mixamo_anims_downloader); [UnderFusion/mixamo-downloader](https://github.com/underfusion/mixamo-downloader/blob/master/README.md)

### Inferences
- A rendered Short is the "film" case the FAQ names, so Mixamo clips are usable in the monetised video. Shipping the retargeted glTF to a public three.js page would expose the raw animation data, which sits closer to the "distribution of files" restriction; rendering to MP4 avoids that question.
- Mixamo alone can fill G2, G3, most of G4, the solo half of G5, and G6 except knocking and the document exchange. G1 dragging, G4 feeding, G5 guided hand, G6 knock/document and G7 need another source, hand keyframing, or self-recorded mocap.
- The one-person carry set (carrier + `Being Carried`) is the only ready-made casualty transport; the script's "two people drag a third" would have to be restaged as a one-man carry or built by hand.
- Knocking can plausibly be built from `Button Pushing` or a standing idle with a hand-keyed forearm; this is my suggestion, not a tested result.

### Gaps
- Official FAQ page returned HTTP 403 to my fetch, so the quoted licence wording comes from search-result summaries, not the page itself. I found no announcement of a Mixamo shutdown or pricing change in 2026, but absence of results is not confirmation that it is still operating unchanged; log in and check.
- Download options were not verified from a source in this session. From prior knowledge only (unverified here): FBX Binary, FBX 7.4, FBX for Unity, Collada; "with skin" / "without skin"; 24, 30 or 60 fps; keyframe reduction; an "In Place" checkbox on locomotion clips only.
- Whether using unofficial bulk-download scripts complies with Adobe's terms was not established.
- The index's snapshot date is unknown, and the Hugging Face mirror itself redistributes Mixamo FBX files, which appears to conflict with the redistribution limit above; I used only its name list.

## Other free and paid clip libraries: licence, formats, coverage

### Takeaway
For a monetised video, the clearly usable free sources are Quaternius (CC0), Mesh2Motion (CC0 assets), CMU mocap (unrestricted) and ActorCore's free packs; the research datasets (Bandai Namco, LAFAN1, AMASS, InterAct) are non-commercial and should not be used. None of the free libraries was confirmed to contain a drag/assist clip.

### Cited Findings

Quaternius Universal Animation Library (UAL1) and UAL2:
- Licence, verbatim: "Free to use in personal, educational and commercial projects. (CC0 License)". — [Quaternius UAL](https://quaternius.com/packs/universalanimationlibrary.html)
- 120+ animations; formats FBX, GLB and Blend; universal humanoid rig set up for Unreal, Godot and Unity retargeting; exported both with root motion and with root motion disabled. — [Quaternius UAL](https://quaternius.com/packs/universalanimationlibrary.html)
- Listed categories: locomotion in 8 directions, jog, sprint, push, crawling, swimming, sitting, death, combat and gun, emotes. Individual clip names are not listed on the page. — [Quaternius UAL](https://quaternius.com/packs/universalanimationlibrary.html)
- Tiers: free Standard (a portion of the kit), paid Pro (full kit), paid Source (all clips plus rigged .blend). — [Quaternius UAL](https://quaternius.com/packs/universalanimationlibrary.html)
- UAL2: released January 2026, 130+ animations, CC0; melee and armed combos, parkour, farming, fishing, zombie locomotion; free Standard version has about 70 percent of the set. — [Quaternius UAL2](https://quaternius.com/packs/universalanimationlibrary2.html); [Digital Production, 10 Feb 2026](https://digitalproduction.com/2026/02/10/130-animations-one-rig-zero-drama/)
- Coverage (by category only): G2 crawl/sprint/death falls, G6 walk and sitting. No evidence of G1, G4 feeding, G5 or door knock.

Mesh2Motion:
- Code is MIT; art assets (models, rigs, animations) are CC0; some human animations come from Quaternius. — [Mesh2Motion docs via GameFromScratch](https://gamefromscratch.com/mesh2motion-free-open-source-animation-app/); [mesh2motion-app repo mirror](https://gitee.com/yanminchun/mesh2motion-app)
- Exports multiple animations packed into one GLB; README says GLB/GLTF is the only export format. A third-party listing claims a 25 Sep 2026 update added FBX 7.4 export and reports "over 170 animations"; single unofficial source. — [macmyths.com listing](https://macmyths.com/apps/mesh2motion/)
- Coverage: not established; overlaps Quaternius.

CMU Graphics Lab Motion Capture Database:
- Verbatim from the FAQ: "The motion capture data may be copied, modified, or redistributed without permission." — [CMU mocap FAQ](https://mocap.cs.cmu.edu/faqs.php)
- Native formats C3D (markers) and ASF/AMC (joint angles); captured with Vicon at 120 Hz; BVH conversions are hosted by third parties. — [CMU mocap FAQ](https://mocap.cs.cmu.edu/faqs.php)
- Bruce Hahne (cgspeed) BVH conversion: over 2,500 files, 120 fps, and he adds no restrictions beyond CMU's; states the data is free for research and commercial projects. — [cgspeed announcement](https://groups.google.com/g/bvhacker/c/r906SGjjcTA)
- CMU's listing says the data can be used in commercially sold products but not resold directly, even in converted form. — [Papers with Code summary of CMU terms](https://paperswithcode.com/dataset/cmu-motion-capture)
- A Hugging Face dataset card reports 55 two-person interaction sequences in CMU (secondary, unverified count). — [ckinpdx/CMUMDB](https://huggingface.co/datasets/ckinpdx/CMUMDB)
- Coverage: walking, running and general daily actions are well represented; specific carry/drag trials not confirmed (see Gaps).

Reallusion ActorCore:
- Free assets are licensed for commercial use. — [CG Channel, Jan 2022](https://www.cgchannel.com/?p=121885)
- Reallusion staff: "You can use these assets in commercial videos without any restrictions"; games/apps need a free Mass Distribution License; motions may not be resold even when edited. — [Reallusion forum](https://forum.reallusion.com/Topic493214.aspx)
- Motions export as FBX configured for Blender, Maya, Unity, Unreal and others; a free pack is described as "100% royalty-free" with FBX or BVH export. — [ActorCore upload/export page](https://actorcore.reallusion.com/static-page/auto-rig/pre_page/upload-export/upload-export.html); [Reallusion: Free Fight ActorCore Pack](https://discussions.reallusion.com/t/free-fight-actorcore-pack-now-available/13717)
- Coverage: not established clip by clip.

Rokoko Motion Library:
- Pricing page, verbatim: "Find pre-recorded animations for free or at low cost in the world's biggest library of character animations." and "Export and use in any of your projects, including commercial ones." — [Rokoko pricing](https://rokoko.com/pricing/)
- Asset count, per-clip prices and clip names not stated on that page.

Non-commercial research datasets (do not use in a monetised video):
- Bandai Namco Research Motiondataset 1 and 2: CC BY-NC 4.0 per the repository README; BVH; dataset 1 has 17 content types (daily activities, fighting, dancing), dataset 2 has 10 (locomotion, hand actions). One news article reported CC BY-NC-ND instead. — [GitHub README](https://github.com/BandaiNamcoResearchInc/Bandai-Namco-Research-Motiondataset/blob/master/README.md); contradicted on the ND point by [Automaton, Apr 2022](https://automaton-media.com/en/news/20220430-12213/)
- LAFAN1 (Ubisoft): Attribution-NonCommercial-NoDerivatives 4.0. — [Papers with Code mirror](https://astro.paperswithcode.com/dataset/lafan1); [repo mirror](https://github.com/NeoZng/LAFAN)
- AMASS: non-commercial scientific research licence; commercial use needs a separate licence by request. — [AMASS licence](https://amass.is.tue.mpg.de/license.html)
- InterAct (HKU): 241 two-person daily-interaction sequences in BVH, CC BY-NC-SA 4.0. — [InterAct project page](https://hku-cg.github.io/interact)

Other:
- Meshy publishes an animation library reference for its API. — [Meshy docs](https://docs.meshy.ai/en/api/animation-library)
- A third-party browser tool serves Quaternius clips and claims "All 260 clips" are CC0; the count does not match Quaternius's own 120+/130+ figures. — [Cinevva animations tool](https://app.cinevva.com/tools/animations)

### Inferences
- Because Quaternius and Mesh2Motion ship GLB directly and are CC0, they are the lowest-friction, lowest-risk sources for the three.js path, and the only ones whose files could also be served publicly without a redistribution question.
- CMU is the only large, unrestricted mocap set, but it needs BVH retargeting and cleanup (120 fps, older marker data).
- The NC datasets are tempting for interactions (InterAct especially) but are ruled out by monetisation.

### Gaps
- Not researched in this session, so no licence or coverage claims: Truebones free BVH pack, 100STYLE (licence not confirmed; a search did not show its licence field), Cascadeur, Blender motion-library add-ons, Kinetix, Plask, QuickMagic, Meshy's commercial terms.
- No clip-level lists obtained for Quaternius, Mesh2Motion, ActorCore or Rokoko, so their coverage of G1-G7 is by category at best.
- ActorCore licence statements are from 2022-2024 forum posts; current 2026 licence page not checked. Paid ActorCore pricing not gathered.
- CMU: the motion index page I fetched did not list two-subject trials, so I could not name subject/trial numbers for carry, handshake or object-passing.

## Multi-person interaction clips (drag / carry / assist) and the practical approach

### Takeaway
The only confirmed commercially usable, ready-made casualty interaction is Mixamo's one-person carry pair; I found no commercially licensed clip of two people dragging or carrying a third. The realistic route is to assemble it from separate clips with constraints in Blender, or to record it.

### Cited Findings
- Mixamo paired interaction clips confirmed in the index: `Carrying`/`Walking`/`Running`/`Walk To Stop`/`Carrying Turn` (all "...Carrying Someone") with `Being Carried` x3; `Shaking Hands 1` + `Shaking Hands 2`; `Administering Cpr` + `Receiving Cpr`; `Pull Pilot From Seat` + `Pulled From Seat`. — [Mixamo index](https://huggingface.co/datasets/tanish434/Mixamo-Animations-Characters)
- InterAct has 241 two-person scenario sequences but is CC BY-NC-SA 4.0 (non-commercial). — [InterAct](https://hku-cg.github.io/interact)
- CMU reportedly has 55 two-person interaction sequences under its unrestricted terms (count unverified). — [ckinpdx/CMUMDB](https://huggingface.co/datasets/ckinpdx/CMUMDB)
- Inter-X is about 11K interaction sequences; search returned only a fragment "perpetual non-exclusive license" with no context. — [arXiv 2312.16051](https://arxiv.org/abs/2312.16051)

### Inferences
- Practical build for "two men drag a third" (my proposal, not sourced): draggers use `Pull Heavy Object` or a backwards walk with arms keyed down; the casualty uses a `Laying`/`Being Carried` pose; in Blender, parent the casualty's root to an empty that follows the midpoint of the draggers' hands, add IK or Copy Location constraints from the casualty's wrists to the draggers' hand bones, bake all three armatures to keyframes, then export. Constraints do not survive glTF export, so baking is required.
- Mixamo's carrier and carried clips were presumably captured as matched pairs, but which `Being Carried` variant lines up with which carrier clip, and at what offset, has to be found by trial.
- Restaging the beat as one man carrying the victim uses existing matched clips and is far less work than a three-body drag; stylised framing (silhouette, tight crop, short cut) hides contact errors.

### Gaps
- No commercial marketplace pack (Fab, Unity Asset Store, MoCap Online, ActorCore paid) was checked for drag/rescue/fireman-carry clips; such packs likely exist but none is confirmed here.
- InterHuman, CHI3D, Hi4D licences not retrieved.

## Recording it yourself: phone/video markerless mocap and text-to-motion

### Takeaway
Self-recording is the most direct way to get the missing motions (knock, hand over a paper, feed, sideways throw), but free tiers are tight or non-commercial: Rokoko's free plan gives 30 s of AI video per month, and DeepMotion's and Move's free/personal tiers are reported as non-commercial. Pricing figures conflict across sources and must be rechecked on the vendors' pages.

### Cited Findings

Rokoko Vision / Studio (fetched from Rokoko's pricing page):
- Starter: $0 "free forever", 30 s/month of Vision AI video processing, FBX export. Basic: 600 s/month, adds BVH. Plus: 3,000 s/month. Pro: 15,000 s/month, adds CSV. — [Rokoko pricing](https://rokoko.com/pricing/)
- Prices as read from the page: Basic $10/month annual or $12 monthly; Plus $20 or $28; Pro $50 or $70; Enterprise from $100. The same page also showed a different summary ($20 and $50 yearly, "Contact us" for Pro), so the page read was internally inconsistent. — [Rokoko pricing](https://rokoko.com/pricing/)
- The only commercial-use sentence on the page sits under the Motion Library ("Export and use in any of your projects, including commercial ones"); nothing explicit on commercial use of free-tier Vision exports. — [Rokoko pricing](https://rokoko.com/pricing/)

Move.ai (Move One, single camera):
- Official docs, per search summary: credits are charged at 6 per second (Gen 1 / s1) and 12 per second (Gen 2 / s2); free users are capped at 30 s clips and paid users at 60 s; commercial use (client work, monetised content) is listed as allowed on paid tiers. — [Move docs: pricing plans and credits](https://docs.move.ai/knowledge/move-ai-pricing-plans-credits); [Move One pricing](https://docs.move.ai/knowledge/move-one-pricing)
- Plan prices conflict: official docs summary shows an Advanced plan at $490/month + VAT with 700 credits; aggregators (around March 2026) show Advanced $250/month, a $15/month Personal plan restricted to non-commercial use, a Standard tier at $46 per seat per month, and a free tier of 30 one-time credits. — [Move docs](https://docs.move.ai/knowledge/move-one-pricing); contradicted by [aitoolsatlas](https://aitoolsatlas.ai/tools/move-ai/pricing)

DeepMotion Animate 3D and SayMotion (text-to-motion):
- Animate 3D free tier reported as 60 seconds (or 60 credits) per month, personal/non-commercial only; a paid plan is required to license output. — [Toolradar](https://toolradar.com/tools/deepmotion/pricing)
- One guide lists Animate 3D Starter at $9/month billed annually with 180 credits/month. — [Cinevva paid tools guide 2026](https://app.cinevva.com/guides/paid-rigging-animation-tools-2026)
- SayMotion: Freemium (no card), Starter $9, Professional $39, Studio $83 per month billed annually. — [DeepMotion SayMotion pricing](https://deepmotion.com/pricing-saymotion)

FreeMoCap (open source):
- Licensed under AGPL v3; maintainers offer to discuss a different agreement for uses the AGPL does not cover; it does not run in real time. — [FreeMoCap FAQ](https://freemocap.github.io/documentation/frequently-asked-questions-faq.html); [PyPI](https://pypi.org/project/freemocap)

### Inferences
- Budget view: the script needs roughly 60 s of motion per character across several characters, so Rokoko Starter's 30 s/month cannot cover it; one month of Rokoko Basic (600 s) would, at the lowest confirmed price point among the commercial tools, if its exports are cleared for commercial use.
- AGPL governs FreeMoCap's software, not normally the data a user records with it, so recorded motion should be the user's own to use commercially; this is my reading, not a statement found in FreeMoCap's docs.
- Single-camera video mocap handles solo upright motions (walk, knock, throw, hand over) far better than floor contact, occlusion and two-body contact, so G1 and the lying/rolling beats in G3 are the least likely to come out clean; this is general experience, not sourced here.
- Recording the two halves of an interaction (handing a paper, guiding a hand) separately against a stand-in and aligning them in Blender is the workable pattern for single-person capture tools.

### Gaps
- Move.ai's official pricing page returned 404 to my fetch; all Move figures are from search summaries and conflict. Recheck move.ai/pricing.
- DeepMotion's own Animate 3D pricing page was not read; one source says it publishes no dollar amounts. SayMotion's free-tier commercial rights not found.
- Export formats for Move One and DeepMotion (FBX/BVH/GLB) not confirmed in this session.
- Not researched: QuickMagic, Plask, Kinetix, Meshy animation terms, Cascadeur's video mocap, FreeMoCap single-camera quality and Blender export path.
- No quality comparisons or tests were found or run; all quality remarks are inference.
