# VITA: Architecture Gap Analysis and Improvement Roadmap

**Inputs**

- *Open-World Life-Sim & Sandbox Architecture Guide* (the user's 5-page blueprint PDF, "Sandbox_LifeSim_Game_Architecture_Blueprint"), read in full.
- The VITA concept document. It is the authority.
- The browser prototype in this repository, as of the Phase 2 QA build.

**Status:** analysis and plan only. No refactoring has started. The Phase 2 bug-fix assignment is being finished first, as instructed. Every item below is scheduled after it (§10).

**How to read this:**

| Section | Contents |
|---|---|
| §1 | Which of the blueprint's claims hold up |
| §2 | What kind of document it is |
| §3 | Side-by-side comparison with VITA |
| §4–§8 | The five lists the brief asked for |
| §9 | VITA's own core architecture: the parts the blueprint doesn't cover |
| §10 | The phased plan |

---

## 1. Verification of the blueprint's technical claims and references

I checked each claim against public sources before relying on it. Sources are listed in §11.

| # | Claim in the blueprint | Verdict | Notes |
|---|---|---|---|
| 1 | Volition rediscovered *Saints Row 2*'s PC source code in 2019; the studio closed in August 2023 without releasing an official patch; the code never leaked | **Confirmed** (the outcome comes from community reports) | Oct 2019 coverage (Kotaku, PC Gamer) reports the recovered code and a planned patch. The patch never shipped, but the evidence for that is community posts, not an official cancellation. "Never leaked publicly" is a negative claim that can't be proven. |
| 2 | Modders work from `.vpp_pc` archives, XML `.xtbl` tables and Lua scripts | **Confirmed** for `.vpp_pc` and `.xtbl` | Forum threads cite `Common.vpp_pc` and `notoriety_spawns.xtbl`. I could not confirm the role of `.str2_pc` (described as streamed district chunks). Treat it as unverified. |
| 3 | SR2 "tiered Heat meters (1–5 stars) swapping active spawn tables" | **Partly confirmed** | `notoriety_spawns.xtbl` holds per-level police spawn tables. Modders also report that roadblock units are hard-coded. In SR2, police and Ultor share one meter and gangs have their own. A "faction relationship matrix (Friendly/Neutral/Hostile)" is a generic pattern; I found no SR2-specific source for it. |
| 4 | SR2 Juiced Patch (kobraworksmodding on GitHub) | **Confirmed** | An active open-source runtime patch. |
| 5 | OpenRow2 (KairiFey) and StilwaterReclaimed (THE-W0RLD) | **Exist, but are off-limits** | These are a **decompilation** of the SR2 PC executable and a **static recompilation** of the Xbox 360 binary. Under the blueprint's own clean-room rule (§1), VITA must not read or derive from them. Reading decompiled code taints a clean-room effort. I recommend removing them from the reference list. |
| 6 | inZOI ModKit docs at `mod-docs.playinzoi.com` | **Confirmed** | Official documentation. Its Character Studio was released on Steam on 20 Aug 2024. |
| 7 | inZOI uses "Marvelous Designer cloth assets" | **Unverified** | The only link found is a 2024 CLO Virtual Fashion × inZOI style contest. CLO makes Marvelous Designer, but that is not evidence that the shipped garments use it. |
| 8 | inZOI has "over 250 facial/body blend sliders" | **Unverified** | No primary source found. |
| 9 | Sims 4 Deformer Maps and bone sliders mapped through a second UV channel (UV1) | **Confirmed** (community documentation) | Sims 4 Studio threads: UV1 sets how a mesh morphs, not how it is textured. Region maps and "slotray" offsets were not verified. |
| 10 | GTA V: 12 fixed component slots, `.ydd`/`.ytd`, parent-blend heads, torso/arm ID matching | **Confirmed** | Component IDs 0–11. Head blend uses `SetPedHeadBlendData`. Community sources disagree on the numbering of "uppr" and torso slots. Durty Cloth Tool is real (gta.clothing) and commercial. |
| 11 | GTA 6 patterns ("grounded world reactivity", "component slots & region masking (GTA 6 + inZOI)", "gameplay-driven physique (GTA 6 + The Sims)") | **Not verifiable** | GTA VI was dated 19 Nov 2026. I found no public technical documentation of its systems. These attributions are speculation and should not be cited as GTA 6 architecture. Gameplay-driven physique has public precedent in *GTA: San Andreas*, not GTA 6. |
| 12 | UE5 `SetLeaderPoseComponent`, Chaos Cloth, Groom, World Partition, Data Layers, `UDataTable`, `UPrimaryDataAsset`, StateTree, `IGenericTeamAgentInterface` | **Confirmed** | Epic's documentation adds an important caveat: Leader Pose saves Game Thread cost, **not** render cost, and follower meshes cannot run their own animation or physics. |
| 13 | "Drive vertex offsets via a shared Material Parameter Collection (emulating DMaps)" | **Incorrect as stated** | A Material Parameter Collection is **global**: changing it changes every material that references it. It cannot hold per-character body shape. Per-character offsets need per-instance material parameters (or Custom Primitive Data) or morph targets. |
| 14 | "Level Streaming Volumes for interiors" alongside World Partition | **Outdated pairing** | Level Streaming Volumes belong to the older persistent-level model. In a World Partition world, interiors are usually Level Instances or Data Layers. |
| 15 | `ULifestyleStatsComponent`, `DT_LifestyleEffects`, `DT_WardrobeCatalog`, `DT_FactionAndKarmaRules`, `DA_CharacterPreset` | **Proposed names, not engine classes** | Fine as design names. They are not UE types. |

---

## 2. What the blueprint is (and what it isn't)

**What it covers.** It is mainly a **character-pipeline** reference: body morphs, modular wardrobe, clipping, cloth and hair. It also maps a handful of sandbox patterns from Saints Row 2 to UE5 classes. Its recommended first milestone is a modular UE5 character pawn with 3–5 morph targets and two layered garments.

**What it lacks.** It says almost nothing about what makes VITA VITA: one shared world state, perception instead of omniscience, crime as evidence, physical responders, persistent people, and the near/far simulation split.

**Where it conflicts.** Its one systemic recommendation, "Dual Reputation & Heat Trackers … escalating patrol responses", contradicts VITA's design. See §8.

**Consequence:** the blueprint is useful for the character and data-table layers. §9 supplies the simulation architecture it lacks.

**Engine context.** The concept document settles UE5 for production. The simulation (needs, money, relationships, housing, crime) is written as plain code that can be tested without the engine, under a thin engine layer. The browser prototype already follows that split:

- `sim.js`, `life.js`, `people.js`, `nemesis.js`, `gangs.js` and `empire.js` run headless under Node.
- `game.js`, `world.js` and `human.js` are the presentation layer.

So the prototype doubles as the reference implementation for the future engine-independent simulation. Hardening its contracts (§9) is directly useful to the UE5 build.

---

## 3. Side-by-side comparison

Legend:

| Mark | Meaning |
|---|---|
| ✅ | Implemented correctly |
| 🟡 | Partial or incomplete |
| 🔌 | Exists but disconnected |
| ❌ | Missing |
| ⛔ | Conflicts with VITA |
| 🎮 | UE5-only |

| Blueprint pillar | Blueprint recommendation | VITA prototype today | Mark |
|---|---|---|---|
| Data-driven core | Stats and archetypes in tables, tuned without recompiling | Content lives in tables: `GUNS`/`AMMO`/`TIER` (guns.js), `CARS`/`PROFILES`/`TRAITS` (people.js), `JOBS`/`SKILLS`/`NEEDS`/`BIZ_VALUE` (sim.js), `ZONES`/`BIZ`/`CIVIC` and the new `CATCH` catchments (map.js), `GANGS`, `PRODUCTS`. **Behaviour tuning** is mostly inline literals: response times `T.police.*`, decision weights in `decide()`/`victimDecides()`, evidence thresholds `6 + sev`, perception radii. | 🟡 |
| Combat and camera | Upper/lower body blending; camera states | Mixamo clips retargeted onto the citizen rig; procedural swing; gun aim; camera that follows car speed and pulls in at walls. No per-bone layered blend: aiming and running are separate poses. | 🟡 |
| AI and notoriety | Faction matrix + 1–5 heat stars swapping spawn tables | VITA uses temperament dials (Heat/Nerve/Pride/Conscience), perception, and incidents with physical units. Gangs are a relationship web with turf (§28). There is no star meter, by design. | ⛔ (the stars) / ✅ (VITA's alternative) |
| Sandbox loops | Reusable activity templates; safehouses for storage and income | Jobs with shifts, gigs, castings, the drug empire (stash, crew, fronts), owned businesses, home and couch. Activities are written one by one, not built from a shared objective template. | 🟡 |
| World streaming | District chunks, interiors loaded on entry | 400 m render chunks (world.js); persistent population streamed within ~260 m; far simulation for units (`travel()`); bodies streamed from records; seamless walk-in interiors. | ✅ |
| Body sculpting | One rig + standard morph targets + safe bone scaling | `human.js`: one MakeHuman CC0 base mesh; morphs for sex, age, ancestry, muscle, weight and face shape, blended per citizen; one 17-bone skeleton; height by scale. Faces inherit from parents (`parentSeed`). | ✅ |
| Synchronized garment morphs | Same morph names on every garment | Clothes are MakeHuman fitting helpers that follow the body's morphs. Hidden body regions are **dropped from the index buffer**, which is the same idea as Region Maps / material region masking. | ✅ |
| Skin overlays | Tattoos, scars, makeup, body hair as layered decals | Skin tone, hair colour, greying with age and coats exist. No decal layer for tattoos, scars or makeup. Injuries are not shown on the skin. | ❌ |
| Modular wardrobe slots | Head/Hair/FaceWear/Undershirt/Outerwear/Gloves/Pants/Footwear/Accessories | A look record (top, pants, shoes, coat, hair, mask) with region cutting. No general slot table or wardrobe catalogue; the clothing store sells from inline lists. | 🟡 |
| Cloth and strand hair | Chaos Cloth, Groom | Not feasible in a browser at city scale; hair is a shell plus cards. | 🎮 |
| Functional wearables | Items that grant gameplay | The mask hides your identity (§15), the coat gives warmth, the phone is a full app layer. Headphones and similar are not modelled. | 🟡 |
| Gameplay-driven physique | Meals → fat, training → muscle, neglect decays | `refreshBody()`: Strength → build (muscle). Stats decay when untrained (`statTrained`). Diet has **no** effect on weight morphs, and stats don't drive the muscle morph directly. | 🟡 |
| Diegetic grooming | Barbers and salons; mirrors for trims and outfits | Barbers exist (a paid cut). Choosing the style there and mirror changes at home are not built. | 🟡 |
| Needs and traits | Hunger/Energy/Hygiene/Social/Stress; traits change idles and dialogue | `NEEDS`: hunger, energy, hygiene, social, fun, warmth. Traits and profiles change decisions and dialogue. Traits barely change idle and walk animations. | 🟡 |
| Dual reputation + heat | Karma score + law and faction heat escalating patrols | VITA: Fame and Notoriety as two meters (§8 of the concept doc); per-person Affection/Trust; grudges and nemesis; record and background checks; cases built on evidence. **Notoriety is barely wired**: only the gun background check reads it. The doc says it should make witnesses remember faces faster and draw police attention sooner. | ⛔ (karma/heat) / 🔌 (Notoriety) |

---

## 4. Patterns VITA already implements correctly

1. **One authoritative store for people and incidents** (`life.js`). It owns health state, possessions, where downed bodies lie, duty, incidents, units and scheduled reactions. The renderer only reports physical facts back (positions, line of sight). This is the Mesh Rule in code and is stronger than anything in the blueprint.
2. **Persistent entity identity.** 2,600 citizens are generated deterministically with stable ids. Records carry home, work, relationships, memory and inventory. Lots and businesses have stable ids. After Phase 2, every business name is unique and marker sets are tested to be identical across reloads.
3. **Near/far simulation split.** Far units travel on the road graph without being drawn; near ones are rendered within 260 m. Bodies are written to their record and stream back in. The concept doc calls this split non-optional at scale.
4. **Perception before reaction.** `perceive → witness → decide → react` with line of sight, distance, attention and temperament. Police learn through reports and their own eyes, never from a global flag.
5. **Physical emergency response.** Police, EMS and coroner units are dispatched, drive there and work the scene. Phase 2 removed the last two spawned-from-nowhere paths: the silent alarm and the "Two detectives" prompt.
6. **Runtime body morphs and region culling.** This is the same family of technique as Sims 4 DMaps/Region Maps and the blueprint's material region masking, done in a browser.
7. **Data tables for content.** Guns, cars, jobs, zones, businesses, gangs and products are tables, not code paths.
8. **Engine-independent simulation, tested headless.** `life_core`, `population`, `phase2_core` and `perf_life` run in Node, and browser suites drive real input. This matches the concept doc's "plain code that can be tested without the engine".

---

## 5. Missing, incomplete, disconnected or poorly implemented systems

The **Plan** column refers to the work items in §10.

| Area | Finding | Type | Plan |
|---|---|---|---|
| Notoriety | `S.notoriety` goes up on robberies and escapes but only the gun background check reads it. Concept §8 says it should make witnesses remember faces faster and police attention come sooner, close some doors and open others. | Disconnected | B3 |
| Off-screen investigation | `sim.js` day tick: every open case gains `Math.random() × (district wealth…)` evidence per day with no source, so the file grows from dice. Evidence should come only from things that exist: statements, recognitions, items left behind, footage, geotags, informants. Same family as the phantom prompt Phase 2 removed, but slower and harder to see. | Poorly implemented (abstract) | B2 |
| Physical evidence | Evidence is a number on a case. No evidence objects (dropped items, blood, casings, footage) that can be found, collected, destroyed or tied to a person. | Missing | C1 |
| Event communication | Systems talk through `Sim.hooks` (one callback per name) and `LF.host`. That works, but nothing records events, so "who knew what, when" can't be replayed or tested as a sequence, and a second listener needs a manual chain. | Incomplete | B1 |
| Tuning data | Response times, decision weights, thresholds and radii are literals inside logic. Tuning means editing code, and the UE5 port will need them as tables anyway. | Incomplete | B4 |
| Save format | One localStorage key with a single schema (`vita_save_v2`) and an ad-hoc map version (`S.mapv`); no migration chain. A failed write was silent until Phase 2 (now it warns). No backup slot; size untracked (264 KB for life state in the perf test; the limit is about 5 MB). | Incomplete | B5 |
| Incident list cap | Incident history is capped at 60 entries. Old incidents fall off while cases can still refer to them. | Poor (bounded memory, but lossy) | B2 |
| Activity templates | Each activity (job shift, gig, casting, robbery, sale) is hand-built. A shared objective grammar (place, actors, steps, outcomes, what it feeds) would make new activities cheap and keep the two-connection rule. | Incomplete | C3 |
| Stash raids | `empire.js` resolves raids off-screen at the day tick. It acts on stashes, not on the player, but no unit drives there. | Abstract | C2 |
| Traffic stop | A red light pulls the nearest real patrol car or officer within 45 m, but the panel opens without the car pulling up behind you. | Incomplete | C2 |
| Physique | Diet does not change weight; training only moves "build". | Incomplete | D1 |
| Wardrobe | No slot table or catalogue; no overlay layer (tattoos, scars, makeup, visible injuries). | Missing | D2 |
| Grooming | Barbers charge but don't style; no mirror. | Incomplete | D3 |
| Officer behaviour | Officers do not draw weapons or take cover when a suspect is armed. | Missing | C4 |
| Animation layering | No per-bone upper/lower body blending (aim-while-moving, carry-while-walking). | Missing | D4 |
| Real-device performance | Only headless timings and software GL (~1 fps) are measured; no real-GPU frame budget. | Untested | A2 |

---

## 6. Recommendations that improve the browser prototype

| Blueprint idea | Browser form for VITA | Phase |
|---|---|---|
| Data tables (`UDataTable`) | Move behaviour constants into frozen JSON-like tables (`data/tuning.js`): response times, decision weights, perception radii, evidence weights, catchments. Logic reads tables; tests pin the values. One-to-one portable to UE `UDataTable` rows later. | B4 |
| Faction matrix | Already better expressed as the gangs relationship web. Extend it with a per-gang stance toward the player and other sets, **derived from events** (grudges, deals, turf incidents), not a global slider. | C3 |
| Activity templates | One objective grammar shared by jobs, gigs, robberies, deliveries and castings: steps, place, actors, outcomes, and which systems each outcome writes to. | C3 |
| Safehouse hub | Home and couch already store and save inventory. Add home storage as a container (same `life.js` inventory) and a wardrobe at home. | D2 |
| Gameplay physique | Calories in (`groceries`, meals) vs. energy out, driving the weight morph, with training driving the muscle morph. Slow, bounded, and visible on the citizen mesh: `human.js` already takes `muscle` and `weight`. | D1 |
| Region masking | Already done by index-buffer culling. Formalise it as a table of **slots × hidden body regions**, so new garments declare what they cover. | D2 |
| Skin overlays | One overlay texture per citizen (canvas-composited): tattoos, scars, makeup and **injuries from `life.js`** (bruises fading over days). This connects health ↔ look ↔ witness descriptions, so it passes the two-connection test. | D2 |
| Diegetic grooming | The barber becomes a style picker; a mirror at home trims and changes outfits; a changed look updates the **description** witnesses hold (§15 identity). | D3 |
| Traits → idles and walks | Pick idle and walk variants by trait and mood from the existing Mixamo set. | D4 |
| Upper/lower body blending | Three.js `AnimationMixer` supports per-track masking: split the clip tracks by bone set for aim-while-moving. | D4 |

---

## 7. Recommendations that need Unreal Engine 5 (production build only)

These do not belong in the browser prototype. They should be built in the UE5 project the concept doc names, on top of the engine-independent simulation:

| Item | Notes |
|---|---|
| `SetLeaderPoseComponent` modular pawn | Followers cannot animate or simulate on their own, and it saves Game Thread cost only. Use Copy Pose From Mesh for parts that need their own animation. |
| Morph targets on body and garments, with per-instance material parameters for offsets | Not a Material Parameter Collection; see §1 #13. |
| Chaos Cloth for coats and skirts; Groom or physics hair cards | |
| World Partition + Data Layers; interiors as Level Instances | Not Level Streaming Volumes; see §1 #14. |
| StateTree / Behavior Tree | These run the **embodied** behaviour only: walking, fighting, kneeling, driving. Decisions stay in the simulation layer (§9.3) so near and far people decide the same way. |
| `IGenericTeamAgentInterface` | Only as a cheap **perception** filter (who notices whom), never as a global hostility switch. |
| Layered Blend Per Bone; spring-arm camera states | |
| `UPrimaryDataAsset` / `UDataTable` | Fed from the same tables the browser build uses after B4, so one data source serves both builds. |

The blueprint's recommended first milestone (a UE5 modular pawn with 3–5 morph targets and 2 layered garments) is reasonable **for the UE5 project**. It does not apply to this repository.

---

## 8. Conflicts with VITA's design philosophy

| Blueprint item | Conflict | VITA position (concept doc) |
|---|---|---|
| Law Enforcement Heat meter "escalating patrol responses in real time", and 1–5 stars swapping spawn tables | A wanted level is omniscient police plus spawning. Phase 2 just removed both. | No wanted level (§15, §42). Police know what witnesses reported, what officers saw, and what evidence exists. Units are dispatched and travel. More officers come because someone **called for backup**, not because a meter rose. |
| Long-term Karma / Public Reputation score affecting prices, trust and job access | A single global goodness number is "private machinery" and a simplified global reputation. | Reputation is **local and carried by people**: each citizen's Affection and Trust, memories, grudges, the record that background checks read, and Fame/Notoriety as *how fast you're recognised*, not *how good you are*. Prices and access come from the people and institutions that know about you. |
| Faction relationship matrix (Friendly/Neutral/Hostile) as a switch | A global stance table makes every member act on information they don't have. | Gangs are a relationship web of ordinary citizens (§28). Stance is what members have heard and remember. A table can exist as a **cached summary** of those memories, never as the source. |
| Spawn tables per heat level | Arbitrary spawning. | Population is persistent people. Responders come from stations and patrols. |
| "Replace scripted campaign missions" | No conflict: VITA has no linear campaign. | Agrees. |
| Citations of GTA 6 systems | Not a design conflict, but an evidence one: the claims are unverifiable. | Keep VITA's own rules as the authority. |
| Decompilation repositories as references | Conflicts with the blueprint's own clean-room rule. | Do not consult them. |

---

## 9. Supplementary core architecture (what VITA needs beyond the blueprint)

Each part states what exists today, the target, the **invariants** that tests enforce, and the migration step. "Invariant" means a rule that must hold at every frame and every load.

### 9.1 Authoritative world state

- **Now:** `S` (player and economy), `citizens[]` (people), `S.life` (incidents, units, homes, schedule), `M.lots` (places). `life.js` owns bodies, possessions and incidents; `game.js` renders and reports physical facts.
- **Target:** name one owner per field and enforce it. Write a registry table, *field → owning module → who may write → how other modules ask*. Writes go through owner functions (`LF.take`, `LF.injure`, `Sim.crime`, …), never direct mutation from the renderer.
- **Invariants:**
  - one body per person;
  - a person is in at most one place (street, interior or vehicle seat);
  - an item has exactly one holder (person, container, vehicle, ground, evidence locker);
  - a vehicle's seats match its occupants;
  - a unit exists only if dispatched from a station or patrol.
- **Step (B1):** an `assertWorld()` that checks these invariants, run in tests after every scenario step and in dev builds once a second. Several Phase 2 bugs (the same citizen indoors and outdoors, stacked spawns) would have failed it at once.

### 9.2 Event communication

- **Now:** direct calls and single-callback hooks.
- **Target:** keep direct calls for commands (they are clear and fast) and add an **event journal** for facts.
  - A fact looks like `{ t, kind, where, actors, witnesses?, inc?, case? }`, appended by the owner when something happens: hit, theft, report, dispatch, arrival, arrest, purchase, save.
  - Listeners subscribe by kind; the journal is a ring buffer and incidents keep references.
  - Tests assert sequences ("assault → victim call → report → dispatch → arrival → stop"), not end states.
- **Rules:**
  - Events are facts, not instructions.
  - A listener can't change the fact.
  - Perception still decides who **knows** about an event. The journal is not a broadcast to every NPC.
- **Step (B1):** a journal inside `sim.js`, fed from the existing hooks without behaviour change. The Phase 2 tests switch to sequence checks.

### 9.3 NPC perception and memory

- **Now:** `perceive()` uses line of sight, distance, attention and indoor state. Witness entries hold `saw`, `perp`, `sev` and `officer`. `decide()` runs on the temperament dials, with severe / middle / minor tiers. Memories are stored in each person's `mem`.
- **Target:**
  - **Memory decay and confidence:** a description fades over days unless refreshed; a mask or new outfit lowers recognition.
  - **Notoriety** raises how fast and how surely people recognise you (concept §8).
  - **Rumour:** people tell partners and coworkers, so knowledge spreads through relationships rather than globally.
  - **One decision pipeline** for near and far people: the renderer only animates the outcome.
- **Invariants:**
  - nobody acts on what they didn't perceive or weren't told;
  - every police action traces back to a report, a sighting or evidence (the journal makes this checkable).

### 9.4 Crime and evidence

- **Now:** `Sim.crime` cases with a scalar `ev`, `named`, severity and merged counts (Phase 2). Warrants are physical visits. A day tick adds random evidence.
- **Target:** an **evidence ledger** per case. Each entry has a source and a weight:
  - a witness statement and its confidence;
  - an officer sighting;
  - a recognition;
  - an item left behind or a body;
  - footage (cameras at businesses);
  - a geotag or post;
  - an informant;
  - a confession.
- The case's `ev` is the **sum of the ledger**; nothing adds evidence without an entry. Investigation is detectives (units) visiting places and people to *collect* entries. Wealthier districts collect faster because they have more cameras and more callers, not because of a multiplier.
- **Invariants:**
  - `case.ev == Σ ledger`;
  - every entry points to a real person, place, item or journal event;
  - a warrant needs a threshold *and* an identity (named, or a recognised description).
- **Step:**
  - **B2:** wrap the existing `ev +=` sites as ledger entries (no behaviour change), then replace the day-tick dice with detective canvass visits.
  - **C1:** physical evidence items.

### 9.5 Physical emergency response

- **Now:**
  - units with home stations travel on the road graph, park, step out and work the scene;
  - police dispatch two units for an assault on an officer;
  - chase lead and backups, handover when one is downed;
  - EMS treats and transports; the coroner removes the dead;
  - warrant visits; on-scene officers identify suspects through witnesses.
- **Target:**
  - **unit capacity and queueing** shown to the player (a slow response when everyone is busy is realistic and readable);
  - **backup requests** as explicit events from the officer on scene;
  - the **traffic stop** pulls up behind you before the panel;
  - **stash raids** as dispatched units;
  - **officers armed** with escalation rules (C4), keeping the hard line: children are never targets.
- **Invariant:** every prompt that involves an officer requires a specific, capable officer within reach. Already enforced in `copStop`; to be generalised for every encounter panel.

### 9.6 Inventory persistence

- **Now (after Phase 2):**
  - a signature-change save within ~1 s, on wall-clock time;
  - a 30 s heartbeat;
  - saves on pagehide, beforeunload and hidden;
  - position and car saved;
  - the HUD refreshed on load;
  - a failed write warns the player.
- **Target:**
  - **one item model** for player, citizens, homes, vehicles, ground and evidence: `life.js` already has `inv` for people and homes, while the player's guns and items live in `S`;
  - a **save schema version with a migration chain** (`v2 → v3 …`), replacing ad-hoc flags like `S.mapv`;
  - a **two-slot write** (write B, verify, then flip a pointer) so a crash mid-write can't corrupt the only copy;
  - a **save budget test** (fail above 2 MB).
- **Invariants:**
  - an item exists in exactly one holder;
  - a reload never duplicates or drops an item (Phase 2 tests check this for guns; extend to every category).

### 9.7 Population management

- **Now:**
  - 2,600 persistent citizens with schedules and roles;
  - a street bubble with an occupancy check (3–5 m);
  - door and interior spawns that check free space and that the person isn't embodied elsewhere;
  - traffic and parked cars persistent.
- **Target:**
  - **one embodiment registry** (`citizenId → body | null`) that every spawn path goes through. Phase 2 added `!c.body` checks at each call site; a registry makes them impossible to forget;
  - **demand-driven placement** of who is where by hour, from schedules (already partly there);
  - **despawn and respawn hand-off** writes the person's position to their record, so the same person reappears where they went.
- **Invariants:** no person has two bodies; no spawn within the occupancy radius; population is never reduced to hide a bug.

### 9.8 Simulation performance

- **Now:** `LF.update` 43 µs per frame with 177 active people; route 11.6 ms per dispatch; perceive 0.35 ms per event; per-second checks for discovery and recognition.
- **Target:** a budget per frame and a budget per second, enforced in `perf_life`:
  - LF.update ≤ 0.2 ms;
  - perceive ≤ 1 ms per event;
  - one route per frame at most, queued.
- Add a **real-device run**: the user's phone and desktop, with the frame-time HUD on (A2). Software GL in CI can't measure this.

### 9.9 Integration testing

- **Now:**
  - Node: `life_core` 50, `population` 25, `phase2_core` 31, `perf_life`;
  - Browser: `scenarios.cjs` 57, and `phase2.cjs`, which drives real keyboard, mouse and touch input in desktop and mobile portrait/landscape.
- **Target:**
  - invariant checks (9.1) after every step;
  - journal sequence assertions (9.2);
  - seeded fuzz runs: random walks of player actions for N game hours with invariants on;
  - save/load at random points in those runs;
  - a short **smoke suite** (< 5 min) before every publish and the full suites nightly or before major merges.
- **Rule kept from Phase 2:** expectations never change to make a test pass.

---

## 10. Phased improvement roadmap

Order follows the brief: finish the current bug assignment, then low-risk hardening that changes no behaviour, then features, then visuals. No phase rewrites the project. Each phase keeps every existing test green and adds its own.

### Phase A: finish Phase 2 QA (in progress; required before anything below)

- **A1.** Complete the desktop and mobile `phase2.cjs` runs and the regression reruns (`scenarios.cjs`, the Node suites, the legacy scripts). Write the reports. Commit. Publish.
- **A2.** Real-device check by the user on phone (portrait and landscape) and desktop: frame time, minigame layout, save after closing the tab.
- **Exit:** all suites green; audit and progress files updated; new version id reported.

### Phase B: hardening, no visible behaviour change (≈ 1–2 sessions each)

- **B1. World invariants + event journal.** `assertWorld()` (§9.1) and the journal (§9.2) fed from existing hooks. Tests move to sequence assertions.
  - Risk: low (read-only).
  - Exit: invariants pass across all suites.
- **B2. Evidence ledger.** Wrap every `ev +=` as a sourced entry. Keep incidents referenced by open cases beyond the cap of 60. Then replace the day-tick random evidence with detective canvass visits.
  - Risk: medium (case timing changes). Measured with `phase2_core`-style rates before and after.
- **B3. Wire Notoriety.** Recognition speed and confidence for witnesses and officers; doors that close (banks, upscale venues, background checks); doors that open (fences, the connect).
  - Exit: rates measured in Node tests with Notoriety 0 / 50 / 90.
- **B4. Tuning tables.** Move response times, decision weights, radii and thresholds into `js/data/tuning.js`. Tests pin values.
  - Risk: low.
- **B5. Save v3.** Schema version and migration chain, a two-slot write, a size budget test, and one item model for player inventory (migrated from `S.guns`/`S.items` with a duplicate/loss check).

### Phase C: systems (each must pass the two-connection test)

- **C1. Physical evidence items:** casings, dropped items, blood, footage. They can be found, picked up and destroyed, and feed the ledger, witnesses and looting.
- **C2. Physical stash raids and pulled-over traffic stops:** units drive there; the player sees them arrive.
- **C3. Activity grammar + derived gang stance:** shared objective templates; gang attitude derived from members' memories.
- **C4. Officer escalation:** draw, cover, warn and fire rules tied to the suspect's visible weapon and behaviour. Keeps the hard lines: children are never targets, and crew are adults.

### Phase D: character and presentation (browser versions of the blueprint's character layer)

- **D1.** Diet and training drive the weight and muscle morphs.
- **D2.** Wardrobe slot table and catalogue, an overlay layer (tattoos, scars, makeup, visible injuries from `life.js`), home wardrobe and storage.
- **D3.** Barber style picker, home mirror; a changed look updates what witnesses' descriptions match.
- **D4.** Trait and mood idles and walks; per-bone layered animation (aim while moving).

### Phase E: UE5 production track (separate project, uses this repo as the simulation reference)

- **E1.** Port the engine-independent simulation contracts (§9) with the same tables (B4) and the same scenario tests.
- **E2.** The blueprint's character milestone (modular pawn, morphs, two layered garments), with the §1 corrections: per-instance parameters, World Partition interiors.
- **E3.** StateTree for embodied behaviour, driven by the simulation's decisions.

**Not planned, by design:** wanted stars, karma or global reputation, heat-driven spawn tables, police who know without being told, units that appear without travelling.

---

## 11. Sources checked

- Kotaku, "Saints Row 2's source code has been rediscovered…" (Oct 2019): https://kotaku.com/saints-row-2s-source-code-has-been-rediscovered-so-the-1839044085
- PC Gamer, "Saints Row 2 for PC is finally being fixed": https://www.pcgamer.com/saints-row-2-is-getting-fixed-for-pc
- Steam community thread on the patch status (community, non-authoritative): https://steamcommunity.com/app/9480/discussions/0/4700161643034791248
- Saints Row 2 Juiced Patch: https://www.github.com/kobraworksmodding and PC Gamer coverage https://www.pcgamer.com/games/action/saints-row-2s-juiced-patch-makes-the-pc-port-so-much-better-its-criminal/
- SaintsRowMods notoriety spawn threads (`notoriety_spawns.xtbl`, `Common.vpp_pc`): https://www.saintsrowmods.com/forum/goto/post?id=99863 and https://www.saintsrowmods.com/forum/threads/modding-questions.6209
- OpenRow2 / StilwaterReclaimed: repository descriptions from a GitHub search (a decompilation and a static recompilation). Not opened, deliberately.
- inZOI ModKit docs: https://mod-docs.playinzoi.com ; KRAFTON Character Studio release: https://press.krafton.com/KRAFTON-Launches-inZOI-Character-Studio-on-Steam
- Sims 4 Studio threads on UV1 and deformer maps: https://sims4studio.com/thread/19464/uv-mapping and https://sims4studio.com/thread/7480/deformer-map-resource
- GTA V component slots and head blend (community references): https://www.lcpdfr.com/wiki/lspdfr/04/modding/doc/component/ and https://docs.altv.mp/gta/articles/ped/appearance.html ; Durty Cloth Tool: https://github.com/DurtyFree/durty-cloth-tool
- GTA VI date: https://www.engadget.com/gaming/grand-theft-auto-vi-is-delayed-to-november-19-2026-211848530.html
- Epic, Working with Modular Characters: https://dev.epicgames.com/documentation/unreal-engine/working-with-modular-characters-in-unreal-engine
- Epic, Using Material Parameter Collections: https://dev.epicgames.com/documentation/unreal-engine/using-material-parameter-collections-in-unreal-engine
- VITA concept document (Google Doc), Sections 2, 8, 15, 28, 34, 37, 42 and the engine decision.
