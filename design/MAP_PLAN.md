# Port Sterling map rebuild: decisions and sources

## Decisions (Dec 6, 2026)
1. **Scale:** the browser prototype uses the same layout scaled down to about 8 × 8 km. The Unreal build uses the full 32 × 32 km.
2. **Order:** finish the fix list first (crosswalks, traffic stopping, carjacking, gangs, smarter NPCs), then rebuild on the new map.
3. **Street level:** use the user's street atlas for Ash Courts (canon-anchored), Morrow, The Exchange and Sterling Quay. Generate local streets for the other districts to match each district's character.

## Sources
- `port_sterling_world_atlas.png`: world planning atlas, 4096 × 3840. The map frame is about pixels 138–3399 wide and 368–3609 tall; 32 km across.
  - Sampled colours (RGB):
    | Area | RGB |
    |---|---|
    | rural | 119,112,77 |
    | urban | 76,93,114 |
    | suburban | 89,102,107 |
    | industrial / housing | 105,87,78 |
    | coastal | 71,119,122 |
    | green | 69,102,83 |
    | water | 23,59,75 |
    | regional road | 209,176,106 |
  - Districts: Mesquite, Lone Star, North Borough, Crown Island (Crown Park, Crown Medical), Bell Basin (Bell Basin Range, Bell Lake), Bell Shore Preserve, The Exchange (Exchange Tower, Courthouse, General, Sterling Zoo), Iron Reach (Iron Reach Jail, Container port), Morrow (West Mercy), Ash Courts, Southworks (stadium), Lumen Hills (Lumen Ridge Preserve, Cemetery), Arcadia (Studios), Meridian (Airport), Pacific Row (Sunset Pier), Sterling Quay (Quay terminal, Ferry), Palma, Sable Key. Water: The Sound, Sterling River, Sterling Bay.
  - Canon targets: 8 El lines, 107 stations, 144.5 km of rail, 16 districts plus Sable Key.
- `build_street_atlas.py` and `port_sterling_street_detail.png`: street-level atlas rev 0.1.
  - Ash Courts: 18 paired residential slabs in a 3 × 3 block group; West Mercy ER with ambulance bays; school; DIY skate lot; Ash Courts El station at the entrance; diagonal El spur to the south-west.
  - Morrow: commercial corridor with the El over the main street; storefronts, bus stop, corner store, parking.
  - The Exchange: viaduct with the station and a skate park under the El; civic frontage.
  - Sterling Quay: marina piers and ferry slips on the water side.
  - Local streets are 12–18 m right-of-way, with crosswalks at the station corners.

## Pipeline to build
1. Trace the atlas into vector data: coastline and water, district polygons, regional roads, El lines with stations, ferry links, landmarks. Store it in metres, at full scale, in `world.json`.
2. Browser: scale the data to about 8 km, generate local streets and lots for each district, and stream chunks around the player.
3. Unreal: use the same `world.json` at full scale with the procedural tools and City Sample kits.

## Vector source (received Dec 6, 2026)
- `build_port_sterling_atlas.py` is the authoritative world layout. Use it instead of tracing the PNG.
- Its coordinates are in atlas units: the map frame runs from 24 to 1160 on both axes, which is 1,136 units for 32 km (about 28.17 m per unit). North is up and y increases to the south.
- Contents:
  - `LAND`: 4 polygons — the mainland, Crown Island, Iron Reach and Sable Key.
  - `DISTRICTS`: 17 districts, each with a zone type, label position and polygon.
  - `RAIL`: 9 shared track corridors. Service lines aren't assigned yet; the canon target is 8 lines and 107 stations.
  - `ROADS`: 16 regional roads.
  - `CIVIC`: 16 landmarks.
  - Also: the Bell Lake and Sterling River paths, 3 park/preserve polygons and 2 ferry routes.
- Rendered as `port_sterling_world_atlas_vector.png`.
- Still to come from the user: street and El detail.

## Browser build (Dec 6, 2026)
- `js/atlas.js` holds the atlas data (land, districts, parks, lake, river, regional roads, civic positions, ferries) and the 8 El lines with a position for each of the 107 stations.
- `js/map.js` generates the city from it: 100 × 100 cells of 80 m (8 km), a zone per cell, street grid plus the regional roads as arterials, river bridges every third avenue, causeways to the islands, El routed over the streets.
- Ash Courts follows the street atlas: 3 × 3 superblocks with 18 paired slabs, West Mercy ER on the west edge, the school to the south-east, a DIY skate lot, a gate on the El arterial.
- The world is drawn in 400 m tiles; only nearby tiles render.
