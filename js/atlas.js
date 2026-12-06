// Port Sterling world layout, from the user's build_port_sterling_atlas.py (authoritative) and el_lines.json.
// Atlas units: the map frame runs 24..1160 on both axes = 32 km (≈28.17 m per unit). North is up, y grows south.
// The browser prototype uses the same layout at 1/4 scale (8 km); Unreal uses it at full scale.
export const FRAME = [24, 1160];
export const LAND = [[[24, 85], [879, 85], [885, 105], [868, 137], [880, 160], [891, 195], [875, 222], [854, 248], [850, 278], [860, 311], [843, 347], [827, 382], [838, 414], [832, 451], [820, 481], [815, 512], [795, 550], [817, 573], [808, 601], [822, 637], [850, 664], [846, 690], [870, 723], [899, 758], [889, 783], [865, 803], [851, 839], [858, 867], [881, 900], [876, 931], [861, 955], [884, 982], [891, 1012], [878, 1042], [850, 1073], [851, 1101], [836, 1130], [806, 1146], [779, 1138], [752, 1123], [727, 1134], [701, 1160], [670, 1170], [624, 1164], [583, 1156], [550, 1138], [520, 1113], [496, 1111], [465, 1130], [433, 1146], [396, 1156], [353, 1151], [318, 1160], [285, 1140], [260, 1125], [232, 1123], [199, 1139], [166, 1148], [130, 1151], [99, 1158], [63, 1172], [24, 1171]],
  [[927, 119], [963, 110], [1018, 117], [1055, 136], [1074, 171], [1080, 216], [1076, 275], [1066, 335], [1052, 391], [1032, 449], [1007, 488], [975, 504], [937, 499], [905, 484], [887, 459], [885, 424], [893, 375], [900, 326], [908, 275], [913, 225], [914, 170]],
  [[864, 585], [889, 576], [918, 584], [938, 608], [952, 641], [944, 655], [912, 662], [880, 650], [866, 629]],
  [[958, 697], [980, 692], [1002, 709], [1018, 745], [1028, 800], [1030, 860], [1024, 923], [1014, 985], [1000, 1040], [980, 1084], [956, 1105], [934, 1096], [915, 1069], [908, 1030], [915, 981], [926, 930], [938, 876], [944, 825], [944, 775], [949, 728]]];
// [zone type, label position, polygon]; later entries paint over earlier ones (Ash Courts over Morrow)
export const DISTRICTS = {
  'Mesquite': ['rural', [155, 290], [[24, 85], [350, 85], [345, 365], [24, 410]]], 'Lone Star': ['rural', [520, 247], [[350, 85], [674, 85], [674, 450], [345, 365]]],
  'North Borough': ['urban', [760, 241], [[674, 85], [900, 85], [900, 420], [674, 450]]], 'Bell Basin': ['rural', [265, 514], [[24, 410], [345, 365], [465, 450], [465, 650], [24, 690]]],
  'The Exchange': ['urban', [700, 467], [[465, 450], [900, 420], [900, 650], [465, 650]]], 'Morrow': ['residential', [560, 636], [[465, 650], [630, 650], [660, 775], [440, 775]]],
  'Ash Courts': ['residential', [480, 700], [[440, 650], [520, 650], [520, 725], [440, 725]]], 'Southworks': ['industrial', [640, 772], [[630, 650], [900, 650], [900, 850], [660, 850]]],
  'Lumen Hills': ['hills', [140, 750], [[24, 690], [275, 650], [310, 850], [24, 930]]], 'Arcadia': ['residential', [390, 820], [[275, 650], [440, 775], [660, 850], [500, 940], [310, 850]]],
  'Pacific Row': ['residential', [295, 1000], [[24, 930], [310, 850], [500, 940], [500, 1221], [24, 1221]]], 'Meridian': ['residential', [555, 969], [[500, 940], [660, 850], [650, 1080], [500, 1080]]],
  'Sterling Quay': ['coastal', [755, 914], [[660, 850], [900, 850], [900, 1030], [650, 1030]]], 'Palma': ['coastal', [705, 1060], [[500, 1080], [650, 1030], [900, 1030], [900, 1221], [500, 1221]]],
  'Crown Island': ['coastal', [985, 314], LAND[1]], 'Iron Reach': ['industrial', [903, 562], LAND[2]], 'Sable Key': ['coastal', [987, 852], LAND[3]],
};
export const PARKS = { 'Crown Park': [[975, 205], [1018, 209], [1010, 298], [970, 295]], 'Bell Shore Preserve': [[46, 535], [130, 534], [146, 570], [138, 650], [47, 649]], 'Lumen Ridge Preserve': [[58, 714], [144, 711], [150, 760], [133, 827], [48, 825]] };
export const LAKE = 'M145 581 Q165 560 204 562 Q247 546 285 560 Q324 575 303 606 Q278 640 225 650 Q178 650 151 633 Q126 614 145 581Z';
export const RIVER = 'M295 569 Q340 545 390 552 T490 587 Q540 605 585 607 Q626 637 660 611 T750 583 Q790 579 818 554';
export const RIVER_HALF = 8; // stroke 16
// shared track corridors (geometry reference only)
export const RAIL = [[[162, 352], [180, 324], [211, 278], [305, 260], [350, 253], [405, 266], [465, 268], [523, 267], [635, 282], [752, 271], [765, 260]], [[162, 352], [218, 345], [265, 332], [265, 410], [282, 493], [301, 499], [321, 495], [345, 535], [345, 635], [405, 648], [454, 655], [558, 655], [628, 666]], [[502, 522], [575, 534], [629, 539], [713, 529], [752, 533], [770, 478], [770, 345], [765, 260]], [[770, 345], [857, 332], [932, 327], [973, 328], [992, 337], [986, 361]], [[752, 533], [758, 636], [815, 633], [875, 619], [902, 618]], [[713, 529], [713, 762], [661, 751], [558, 655], [454, 655], [350, 755], [350, 821], [210, 839], [143, 846], [132, 797]], [[350, 821], [359, 838], [340, 875], [340, 908], [372, 970], [307, 1048]], [[372, 970], [411, 975], [500, 980], [498, 1062], [642, 1078], [730, 1073], [730, 983], [790, 931], [790, 862], [767, 843], [760, 772], [713, 772], [713, 802]], [[790, 931], [848, 914], [914, 897], [978, 894], [990, 872]]];
export const ROADS = [[[24, 277], [210, 277], [305, 260], [475, 270], [630, 282], [816, 272]], [[305, 85], [305, 260], [290, 350], [325, 450], [345, 550], [300, 700], [265, 820], [305, 1048], [300, 1150]], [[24, 478], [300, 466], [460, 450], [630, 466], [820, 455]], [[24, 665], [345, 650], [460, 650], [630, 666], [815, 635], [902, 618]], [[24, 845], [275, 825], [460, 835], [640, 850], [820, 839]], [[24, 1075], [300, 1050], [500, 1065], [640, 1078], [730, 1073], [880, 1040], [990, 1040]], [[475, 85], [475, 270], [460, 450], [460, 650], [460, 835], [500, 980]], [[635, 85], [635, 282], [630, 466], [630, 666], [640, 850], [640, 1078]], [[765, 85], [765, 260], [770, 345], [857, 332], [973, 328], [992, 337]], [[765, 260], [770, 478], [758, 636], [760, 772], [790, 931], [914, 897], [978, 894]], [[640, 770], [880, 753], [960, 753], [1010, 770]], [[475, 270], [630, 466], [770, 345]], [[460, 650], [275, 825], [120, 1070]], [[630, 666], [710, 762], [790, 839]], [[460, 835], [555, 925]], [[640, 1078], [790, 931]]];
export const ROAD_NAMES = ['Mesquite Road', 'Western Highway', 'Basin Road', 'Mercy Avenue', 'Arcadia Parkway', 'Bayshore Drive', 'Ash Avenue', 'Foundry Avenue', 'Borough Avenue', 'Sterling Boulevard', 'Causeway Road', 'Lone Star Diagonal', 'Lumen Diagonal', 'Stadium Way', 'Meridian Spur', 'Palma Diagonal'];
// [x, y, kind]  (* = proposed position in the atlas)
export const CIVIC = { 'West Mercy': [454, 655, 'H'], 'Exchange General': [752, 533, 'H'], 'Crown Medical': [992, 337, 'H'], 'Mesquite Clinic': [190, 255, 'H'], 'Sterling Courthouse': [730, 505, 'C'], 'Police HQ': [720, 480, 'P'], 'Iron Reach Jail': [886, 600, 'J'], 'Container port': [910, 646, 'I'], 'Meridian Airport': [555, 1010, 'A'], 'Sterling Zoo': [803, 471, 'Z'], 'Quay Aquarium': [848, 914, 'Q'], 'Bell Basin Range': [309, 455, 'R'], 'Stadium': [678, 735, 'S'], 'Wind farm': [140, 264, 'W'], 'Sunset Pier': [302, 1150, 'F'], 'Ferry terminal': [849, 885, 'F'] };
export const FERRIES = [{ name: 'Crown Island Ferry', pts: [[849, 885], [915, 770], [968, 490]], to: 'Crown Island' }, { name: 'Sable Key Ferry', pts: [[849, 885], [900, 920], [946, 925]], to: 'Sable Key' }];

// ---- El: 8 service lines, 107 stations (139 listings, 25 transfers). Running order from el_lines.json.
// Positions are placed on the atlas by district, landmark and corridor; transfers share one platform.
export const EL = [
  { id: 'R', color: '#d6293b', name: 'Red Line', full: 'River Line', stations: ['Bell Basin Range', 'Bell Basin', 'Bell Lake', 'Bell Basin School', 'West Mercy', 'Ash Courts', 'Morrow', 'Foundry Crossing', 'The Exchange', 'Exchange General', 'Courthouse', 'Sterling Zoo', 'Iron Reach Bridge', 'Iron Reach Jail', 'Iron Reach Port', 'South Docks', 'Smelter Row', 'Iron Reach School'] },
  { id: 'B', color: '#2f6fd6', name: 'Blue Line', full: 'Meridian Line', stations: ['Northgate', 'North Borough', 'Canal Row', 'Soundview', 'North Exchange', 'The Exchange', 'Exchange General', 'Bullion Row', 'Southworks Market', 'Southworks Stadium', 'Southworks', 'Southworks School', 'Arcadia North', 'Meridian North', 'Meridian International', 'Meridian School', 'Quay School', 'Quay Market', 'Palma School', 'Palma', 'Palma South'] },
  { id: 'G', color: '#2e9e55', name: 'Green Line', full: 'Bayshore Line', stations: ['Sunset Pier', 'Pacific Row', 'Beach Gym', 'Pacific North', 'The Studios', 'Arcadia South', 'Arcadia Boulevard', 'Meridian West', 'Palma', 'Palm Row', 'Palma North', 'Quay Junction', 'Sterling Quay', 'Harborwalk', 'Quay Aquarium', 'Sterling Quay Ferry Terminal', 'Quay Marina', 'Causeway Gate', 'Hotel Strip', 'Sable Key Marina', 'Sable Key', 'Sable Key School'] },
  { id: 'O', color: '#ee8a1e', name: 'Orange Line', full: 'Crosstown Line', stations: ['Lumen Hills', 'Lumen Hills School', 'Lumen Market', 'Sterling Park Cemetery', 'Arcadia', 'Arcadia School', 'Morrow South', 'Morrow', 'Foundry', 'Champion Row', 'Southworks Stadium', 'Southworks East', 'Quay Junction', 'Exchange South', 'The Exchange', 'Courthouse', 'Viaduct Park', 'Lakefront Park', 'Sterling Zoo'] },
  { id: 'P', color: '#7b3fb5', name: 'Purple Line', full: 'Crown Line', stations: ['Exchange School', 'The Exchange', 'North Exchange', 'Soundview', 'North Borough', 'Borough Heights', 'Sound Gate', 'Crown Park', 'Crown Medical', 'Crown Island'] },
  { id: 'K', color: '#e05a9c', name: 'Pink Line', full: 'Northwest Line', stations: ['The Exchange', 'North Exchange', 'North Borough', 'Borough Market', 'North Borough School', 'Northgate', 'Lone Star South', 'Lone Star', 'Lone Star Substation', 'Lone Star School', 'Ranch Row', 'Wind Farm', 'Mesquite', 'Mesquite School', 'Mesquite Clinic'] },
  { id: 'Y', color: '#e8c21c', name: 'Yellow Line', full: 'West Side Line', stations: ['Bell Basin North', 'Bell Basin', 'Bell Shore Preserve', 'Bell Lake', 'West Mercy', 'West Morrow', 'Lumen Ridge', 'Lumen Hills', 'Sterling Park Cemetery', 'Ridgeview', 'Arcadia West', 'Arcadia', 'The Studios', 'Pacific Row School', 'Shoreline', 'Pacific Row', 'Dune Row', 'Sunset Pier'] },
  { id: 'N', color: '#8a5a33', name: 'Brown Line', full: 'Southern Crosstown Line', stations: ['Morrow Riverfront', 'Morrow School', 'Ash Courts School', 'Ash Courts', 'Arcadia East', 'Ridge Junction', 'Southworks South', 'Warehouse Row', 'Meridian West', 'Meridian International', 'Meridian East', 'Palma East', 'Palma Heights', 'Palma', 'Quay Junction', 'Sterling Quay'] },
];
export const STATION_AT = {
  // Red / west side
  'Bell Basin Range': [312, 448], 'Bell Basin North': [268, 410], 'Bell Basin': [300, 492], 'Bell Shore Preserve': [158, 538], 'Bell Lake': [262, 540], 'Bell Basin School': [338, 600],
  'West Mercy': [452, 650], 'Ash Courts': [500, 650], 'Morrow': [562, 650], 'Foundry Crossing': [640, 600], 'The Exchange': [712, 528], 'Exchange General': [752, 528], 'Courthouse': [740, 498],
  'Sterling Zoo': [800, 468], 'Iron Reach Bridge': [858, 600], 'Iron Reach Jail': [884, 598], 'Iron Reach Port': [910, 640], 'South Docks': [930, 648], 'Smelter Row': [936, 616], 'Iron Reach School': [912, 596],
  // north
  'Northgate': [690, 205], 'North Borough': [766, 292], 'Canal Row': [800, 318], 'Soundview': [800, 372], 'North Exchange': [770, 432], 'Borough Heights': [822, 300], 'Sound Gate': [862, 330],
  'Crown Park': [960, 300], 'Crown Medical': [992, 340], 'Crown Island': [978, 420], 'Borough Market': [800, 236], 'North Borough School': [758, 178], 'Lone Star South': [600, 262], 'Lone Star': [522, 262],
  'Lone Star Substation': [470, 240], 'Lone Star School': [420, 266], 'Ranch Row': [345, 262], 'Wind Farm': [252, 272], 'Mesquite': [204, 300], 'Mesquite School': [166, 338], 'Mesquite Clinic': [118, 330],
  // Exchange / Southworks
  'Exchange School': [676, 500], 'Exchange South': [716, 610], 'Viaduct Park': [760, 488], 'Lakefront Park': [790, 500], 'Bullion Row': [758, 590], 'Southworks Market': [742, 680],
  'Southworks Stadium': [692, 742], 'Southworks': [650, 790], 'Southworks School': [622, 828], 'Southworks East': [770, 762], 'Champion Row': [652, 716], 'Foundry': [610, 690],
  'Southworks South': [630, 845], 'Warehouse Row': [600, 900],
  // south-west
  'Lumen Hills': [178, 760], 'Lumen Hills School': [138, 790], 'Lumen Market': [172, 834], 'Sterling Park Cemetery': [226, 816], 'Lumen Ridge': [262, 712], 'West Morrow': [420, 698],
  'Ridgeview': [282, 836], 'Arcadia West': [330, 842], 'Arcadia': [392, 822], 'Arcadia School': [432, 790], 'Morrow South': [520, 760], 'Morrow Riverfront': [590, 616], 'Morrow School': [560, 700],
  'Ash Courts School': [514, 714], 'Arcadia East': [452, 792], 'Ridge Junction': [520, 840], 'Arcadia North': [560, 878], 'The Studios': [382, 900], 'Arcadia South': [440, 920], 'Arcadia Boulevard': [480, 948],
  'Pacific Row School': [332, 950], 'Shoreline': [262, 990], 'Pacific Row': [296, 1046], 'Dune Row': [292, 1100], 'Sunset Pier': [302, 1136], 'Beach Gym': [338, 1076], 'Pacific North': [358, 970],
  // Meridian / Palma / Quay / Sable Key
  'Meridian West': [514, 988], 'Meridian North': [560, 930], 'Meridian International': [556, 1000], 'Meridian East': [604, 996], 'Meridian School': [600, 1024], 'Quay School': [680, 1000], 'Quay Market': [722, 980],
  'Palma School': [676, 1060], 'Palma': [642, 1094], 'Palma South': [640, 1140], 'Palm Row': [690, 1076], 'Palma North': [722, 1040], 'Palma East': [632, 1052], 'Palma Heights': [604, 1080],
  'Quay Junction': [744, 880], 'Sterling Quay': [790, 900], 'Harborwalk': [820, 930], 'Quay Aquarium': [846, 914], 'Sterling Quay Ferry Terminal': [846, 884], 'Quay Marina': [866, 858],
  'Causeway Gate': [900, 880], 'Hotel Strip': [940, 884], 'Sable Key Marina': [950, 930], 'Sable Key': [984, 852], 'Sable Key School': [978, 780],
};

// ---- helpers: atlas units <-> metres (browser scale), point-in-polygon, SVG path sampling
export const UNIT = 32000 / 1136; // full-scale metres per atlas unit
export function makeXf(scale) { const k = UNIT * scale, c = (FRAME[0] + FRAME[1]) / 2; return { k, x: u => (u - c) * k, z: v => (v - c) * k, u: x => x / k + c, v: z => z / k + c }; }
export function inPoly(pts, x, y) { let ins = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) ins = !ins; } return ins; }
// sample an SVG path with M, Q, T and Z into points
export function samplePath(d, per = 12) { const tok = d.match(/[MQTZ]|-?[\d.]+/g); const out = []; let i = 0, cmd = '', cur = [0, 0], ctl = null;
  const num = () => +tok[i++]; const quad = (p0, p1, p2) => { for (let s = 1; s <= per; s++) { const t = s / per, a = (1 - t) ** 2, b = 2 * (1 - t) * t, c = t * t; out.push([a * p0[0] + b * p1[0] + c * p2[0], a * p0[1] + b * p1[1] + c * p2[1]]); } };
  while (i < tok.length) { if (/[MQTZ]/.test(tok[i])) cmd = tok[i++];
    if (cmd === 'M') { cur = [num(), num()]; out.push(cur); ctl = null; }
    else if (cmd === 'Q') { const c1 = [num(), num()], p = [num(), num()]; quad(cur, c1, p); ctl = c1; cur = p; }
    else if (cmd === 'T') { const c1 = ctl ? [2 * cur[0] - ctl[0], 2 * cur[1] - ctl[1]] : cur, p = [num(), num()]; quad(cur, c1, p); ctl = c1; cur = p; }
    else if (cmd === 'Z') { out.push(out[0]); } }
  return out; }
export function distToPolyline(pts, x, y) { let b = 1e9; for (let i = 0; i < pts.length - 1; i++) { const [ax, ay] = pts[i], [bx, by] = pts[i + 1]; const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy || 1; const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l)); b = Math.min(b, Math.hypot(ax + t * dx - x, ay + t * dy - y)); } return b; }
