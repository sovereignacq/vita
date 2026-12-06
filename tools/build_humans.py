#!/usr/bin/env python3
"""
VITA — build the citizen body kit from MakeHuman's CC0 data (hm08 base mesh).

    python3 tools/build_humans.py <makehuman-data-dir> <out.js> [--preview-dir DIR]

<makehuman-data-dir> mirrors makehuman/data: 3dobjs/base.obj, rigs/default.mhskel,
rigs/default_weights.mhw, targets/**.target, eyes/low-poly/low-poly.obj, eyes/materials/brown_eye.png
Source: github.com/makehumancommunity/makehuman (assets released CC0 by Data Collection AB, 2020).

Output: an ES module exporting one base64 string. Layout:
  u32 headerBytes | header JSON | (pad to 8) | binary sections (offsets in header)
The runtime (js/human.js) blends targets per citizen, re-poses the A-pose to a hanging-arm
rest pose, binds a 17-bone THREE.Skeleton and builds clothing / hair from MakeHuman's helpers.
"""
import base64, collections, io, json, math, os, struct, sys
import numpy as np

SRC = sys.argv[1]; OUT = sys.argv[2]
PREV = sys.argv[sys.argv.index('--preview-dir') + 1] if '--preview-dir' in sys.argv else None
P = lambda *a: os.path.join(SRC, *a)

# ---------------------------------------------------------------- base mesh
V, VT, faces = [], [], []          # faces: (group, [v...], [vt...])
cur = None
for line in open(P('3dobjs', 'base.obj')):
    if line.startswith('v '): V.append([float(x) for x in line.split()[1:4]])
    elif line.startswith('vt '): VT.append([float(x) for x in line.split()[1:3]])
    elif line.startswith('g '): cur = line.split()[1]
    elif line.startswith('f '):
        vs, ts = [], []
        for tok in line.split()[1:]:
            p = tok.split('/'); vs.append(int(p[0]) - 1); ts.append(int(p[1]) - 1 if len(p) > 1 and p[1] else -1)
        faces.append((cur, vs, ts))
V = np.array(V, np.float64); VT = np.array(VT, np.float64)
groups = collections.defaultdict(set)
for g, vs, _ in faces: groups[g].update(vs)
GROUND = np.mean(V[list(groups['joint-ground'])], axis=0)
def to_m(a):  # MakeHuman decimetres, centred → metres, feet on y=0
    a = np.array(a, np.float64); a = (a - [0, GROUND[1], 0]) / 10.0; return a

# ---------------------------------------------------------------- skeleton (17 bones)
BONES = [  # name, parent, joint group (bone head)
    ('hips', None, 'joint-pelvis'), ('spine', 'hips', 'joint-spine-4'), ('chest', 'spine', 'joint-spine-2'),
    ('neck', 'chest', 'joint-neck'), ('head', 'neck', 'joint-head'),
    ('upperarm.L', 'chest', 'joint-l-shoulder'), ('lowerarm.L', 'upperarm.L', 'joint-l-elbow'), ('hand.L', 'lowerarm.L', 'joint-l-hand'),
    ('upperarm.R', 'chest', 'joint-r-shoulder'), ('lowerarm.R', 'upperarm.R', 'joint-r-elbow'), ('hand.R', 'lowerarm.R', 'joint-r-hand'),
    ('upperleg.L', 'hips', 'joint-l-upper-leg'), ('lowerleg.L', 'upperleg.L', 'joint-l-knee'), ('foot.L', 'lowerleg.L', 'joint-l-ankle'),
    ('upperleg.R', 'hips', 'joint-r-upper-leg'), ('lowerleg.R', 'upperleg.R', 'joint-r-knee'), ('foot.R', 'lowerleg.R', 'joint-r-ankle'),
]
BI = {b[0]: i for i, b in enumerate(BONES)}
EXTRA_JOINTS = ['joint-l-eye', 'joint-r-eye', 'joint-mouth', 'joint-head-2', 'joint-l-foot-2', 'joint-r-foot-2']

def map_bone(n):
    """MakeHuman default-rig bone → list of (our bone, share)."""
    s = n.split('.')[-1] if '.' in n else ''
    side = '.L' if s == 'L' else '.R' if s == 'R' else ''
    b = n.split('.')[0]
    if b in ('root', 'pelvis', 'spine05'): return [('hips', 1)]
    if b in ('spine04', 'spine03'): return [('spine', 1)]
    if b in ('spine02', 'spine01', 'breast', 'clavicle', 'scapula'): return [('chest', 1)]
    if b == 'shoulder01': return [('chest', .45), ('upperarm' + side, .55)]
    if b.startswith('upperarm'): return [('upperarm' + side, 1)]
    if b.startswith('lowerarm'): return [('lowerarm' + side, 1)]
    if b in ('wrist',) or b.startswith(('metacarpal', 'finger')): return [('hand' + side, 1)]
    if b.startswith('neck'): return [('neck', 1)]
    if b.startswith('upperleg'): return [('upperleg' + side, 1)]
    if b.startswith('lowerleg'): return [('lowerleg' + side, 1)]
    if b in ('foot',) or b.startswith('toe'): return [('foot' + side, 1)]
    return [('head', 1)]   # head, jaw, eyes, tongue and every facial muscle bone

mhw = json.load(open(P('rigs', 'default_weights.mhw')))['weights']
NV = len(V)
Wfull = np.zeros((NV, len(BONES)), np.float32)
unmapped = set()
for bn, lst in mhw.items():
    for ours, share in map_bone(bn):
        if ours not in BI: unmapped.add(bn); continue
        for vi, w in lst: Wfull[vi, BI[ours]] += w * share
print('unmapped bones:', sorted(unmapped))

# ---------------------------------------------------------------- which vertices we ship
PARTS = {'body': 'body', 'tights': 'helper-tights', 'skirt': 'helper-skirt', 'hair': 'helper-hair'}
used = set()
for g, vs, _ in faces:
    if g in PARTS.values(): used.update(vs)
# eyes: low-poly proxy, 1:1 references to base verts
eye_ref = []
lines = [l.strip() for l in open(P('eyes', 'low-poly', 'low-poly.mhclo')) if l.strip() and not l.startswith('#')] if os.path.exists(P('eyes', 'low-poly', 'low-poly.mhclo')) else None
if lines is None:
    raise SystemExit('need eyes/low-poly/low-poly.mhclo')
i0 = lines.index('verts 0') + 1
for l in lines[i0:]:
    if not l.split()[0].isdigit(): break
    eye_ref.append(int(l.split()[0]))
used.update(eye_ref)
joint_groups = [b[2] for b in BONES] + EXTRA_JOINTS
for jg in joint_groups: used.update(groups[jg])
used = sorted(used)
remap = {o: n for n, o in enumerate(used)}
NS = len(used)
base = to_m(V[used]).astype(np.float32)
W = Wfull[used]
# top-4 weights per vertex
order = np.argsort(-W, axis=1)[:, :4]
wv = np.take_along_axis(W, order, axis=1)
wv[wv < 0.02] = 0
sums = wv.sum(1, keepdims=True); sums[sums == 0] = 1
wv = wv / sums
noweight = np.where(W.sum(1) == 0)[0]
print('shape verts', NS, ' with no weights:', len(noweight))
for i in noweight:   # helpers/joints without weights: nearest weighted vertex
    d = np.linalg.norm(base - base[i], axis=1); d[noweight] = 1e9; j = int(np.argmin(d)); order[i], wv[i] = order[j], wv[j]
skin_idx = order.astype(np.uint8)
skin_w = np.round(wv * 255).astype(np.uint8)

joints = {jg: [remap[v] for v in sorted(groups[jg])] for jg in joint_groups}
J = {jg: base[joints[jg]].mean(0) for jg in joint_groups}

# ---------------------------------------------------------------- render meshes (split on UV seams)
def build_part(gname, face_list, uv_src=VT):
    key2rv, rv2sv, uvs, tris, tri_face = {}, [], [], [], []
    for fi, (g, vs, ts) in enumerate(face_list):
        ids = []
        for v, t in zip(vs, ts):
            k = (v, t)
            if k not in key2rv:
                key2rv[k] = len(rv2sv); rv2sv.append(remap[v]); uvs.append(uv_src[t] if t >= 0 else (0, 0))
            ids.append(key2rv[k])
        for a in range(1, len(ids) - 1):
            tris.append((ids[0], ids[a], ids[a + 1])); tri_face.append(fi)
    return np.array(rv2sv, np.uint16), np.array(uvs, np.float32), np.array(tris, np.uint16), np.array(tri_face)

def dominant_bucket(svs):
    w = W[svs].sum(0); b = BONES[int(np.argmax(w))][0].split('.')[0]
    if b in ('upperarm', 'lowerarm', 'upperleg', 'lowerleg'):
        side = BONES[int(np.argmax(w))][0][-1]
        j0 = J[dict((x[0], x[2]) for x in BONES)[b + '.' + side]]
        child = {'upperarm': 'lowerarm', 'lowerarm': 'hand', 'upperleg': 'lowerleg', 'lowerleg': 'foot'}[b]
        j1 = J[dict((x[0], x[2]) for x in BONES)[child + '.' + side]]
        c = base[svs].mean(0); t = float(np.dot(c - j0, j1 - j0) / np.dot(j1 - j0, j1 - j0))
        return b + ('0' if t < .5 else '1')
    return b
BUCKETS = ['head', 'neck', 'chest', 'spine', 'hips', 'upperarm0', 'upperarm1', 'lowerarm0', 'lowerarm1', 'hand', 'upperleg0', 'upperleg1', 'lowerleg0', 'lowerleg1', 'foot', 'scalp', 'scalpLong']

eL, eR = J['joint-l-eye'], J['joint-r-eye']; EYE_Y = (eL[1] + eR[1]) / 2; HEAD = J['joint-head']; MOUTH = J['joint-mouth']
def scalp_kind(svs):
    c = base[svs].mean(0); rel = c - [0, 0, HEAD[2]]
    th = abs(math.atan2(rel[0], rel[2] - 0.0))      # 0 front, pi back
    s = min(1, max(0, (th - 0.95) / 1.5)); s = s * s * (3 - 2 * s)
    hairline = EYE_Y + 0.072 * (1 - s) - 0.055 * s   # 7 cm above the eyes at the front → nape at the back
    ear = abs(c[0]) > 0.062 and EYE_Y - 0.05 < c[1] < EYE_Y + 0.03 and -0.03 < c[2] - HEAD[2] < 0.05
    if c[1] > hairline and not ear: return 'scalp'
    if th > 1.2 and c[1] > EYE_Y - 0.13 and not ear: return 'scalpLong'
    return None

def part(name):
    fl = [f for f in faces if f[0] == PARTS[name]]
    rv2sv, uv, tris, tf = build_part(name, fl)
    fb = []
    for (g, vs, ts) in fl:
        svs = [remap[v] for v in vs]; b = dominant_bucket(svs)
        if name == 'body' and b == 'head':
            k = scalp_kind(svs); b = k or 'head'
        fb.append(BUCKETS.index(b))
    tb = np.array([fb[f] for f in tf])
    o = np.argsort(tb, kind='stable'); tris = tris[o]; tb = tb[o]
    ranges = {BUCKETS[b]: [int(np.searchsorted(tb, b)) * 3, int(np.searchsorted(tb, b, 'right') - np.searchsorted(tb, b)) * 3] for b in sorted(set(tb.tolist()))}
    return dict(rv2sv=rv2sv, uv=uv, idx=tris.reshape(-1), ranges=ranges)

parts = {n: part(n) for n in PARTS}
# eyes
evs, evt, ef = [], [], []
for l in open(P('eyes', 'low-poly', 'low-poly.obj')):
    if l.startswith('v '): evs.append(1)
    elif l.startswith('vt '): evt.append([float(x) for x in l.split()[1:3]])
    elif l.startswith('f '):
        ef.append(([int(t.split('/')[0]) - 1 for t in l.split()[1:]], [int(t.split('/')[1]) - 1 for t in l.split()[1:]]))
ef2 = [('eyes', [eye_ref[v] for v in vs], ts) for vs, ts in ef]
rv2sv, uv, tris, tf = build_part('eyes', ef2, np.array(evt))
parts['eyes'] = dict(rv2sv=rv2sv, uv=uv, idx=tris.reshape(-1), ranges={'all': [0, len(tris) * 3]})
for n, p in parts.items(): print(f'{n:7s} render verts {len(p["rv2sv"]):6d} tris {len(p["idx"]) // 3:6d} buckets {list(p["ranges"])}')

# ---------------------------------------------------------------- targets
def load_target(rel):
    path = P('targets', rel + '.target')
    if not os.path.exists(path): return None
    ix, d = [], []
    for l in open(path):
        if not l.strip() or l[0] == '#': continue
        a = l.split(); vi = int(a[0])
        if vi in remap: ix.append(remap[vi]); d.append([float(a[1]), float(a[2]), float(a[3])])
    if not ix: return None
    return np.array(ix, np.uint16), np.array(d, np.float64) / 10.0

TARGETS = []
for r in ('african', 'asian', 'caucasian'):
    for g in ('female', 'male'):
        for a in ('young', 'old'): TARGETS.append(f'macrodetails/{r}-{g}-{a}')
for g in ('female', 'male'):
    for a in ('young', 'old'):
        for m in ('minmuscle', 'averagemuscle', 'maxmuscle'):
            for w in ('minweight', 'averageweight', 'maxweight'):
                TARGETS.append(f'macrodetails/universal-{g}-{a}-{m}-{w}')
for a in ('young', 'old'):
    for c in ('mincup', 'maxcup'): TARGETS.append(f'breast/female-{a}-averagemuscle-averageweight-{c}-averagefirmness')
for root, _, fs in os.walk(P('targets')):
    for f in sorted(fs):
        rel = os.path.relpath(os.path.join(root, f), P('targets'))[:-7]
        if not rel.startswith(('macrodetails', 'breast')): TARGETS.append(rel)

tdata, theader = [], []
for t in TARGETS:
    r = load_target(t)
    if r is None: continue
    ix, d = r
    mx = float(np.abs(d).max()) or 1e-9
    if mx < 1e-7: continue
    scale = mx / 127.0
    q = np.clip(np.round(d / scale), -127, 127).astype(np.int8)
    keep = np.any(q != 0, axis=1); ix, q = ix[keep], q[keep]
    theader.append(dict(name=t, n=int(len(ix)), scale=scale)); tdata.append((ix, q))
print('targets', len(theader), 'total entries', sum(h['n'] for h in theader))

# ---------------------------------------------------------------- face-detail mask (UV space): R lips, G brows, B blush, A eyelid shadow
def vertex_masks():
    n = NS; m = np.zeros((n, 4), np.float32)
    oris = np.zeros(NV, np.float32)
    for bn, lst in mhw.items():
        if bn.startswith('oris'):
            for vi, w in lst: oris[vi] += w
    oris = oris[used]
    p = base
    # lips: an ellipse on the lip-muscle (oris) area, centred on the weighted centre of the oris bones
    ow = np.zeros(NV); oc = np.zeros(3); ot = 0.0
    for bn, lst in mhw.items():
        if bn.startswith('oris'):
            for vi, w in lst: ow[vi] += w; oc += to_m(V[vi]) * w; ot += w
    oc /= ot; ow = ow[used]
    ex = p[:, 0] / 0.0255; ey = (p[:, 1] - (oc[1] + 0.001)) / 0.0105
    ell = 1 - (ex ** 2 + ey ** 2)
    front = np.clip((p[:, 2] - (oc[2] - 0.010)) / 0.006, 0, 1)
    m[:, 0] = np.clip(ell * 2.2, 0, 1) * front * np.clip((ow - 0.25) * 3, 0, 1)
    print('lip centre (m):', np.round(oc, 4), ' lip verts:', int((m[:, 0] > .3).sum()))
    for E in (eL, eR):
        rx = (p[:, 0] - E[0]) * np.sign(E[0])           # + outward
        u = (rx + 0.022) / 0.052                         # 0 inner end → 1 outer end
        yc = E[1] + 0.0205 + 0.0055 * np.sin(np.clip(u, 0, 1) * math.pi * 0.85)
        thick = 0.0095 * (1 - 0.5 * np.clip(u, 0, 1))
        inside = np.clip(u * 6, 0, 1) * np.clip((1 - u) * 5, 0, 1)
        band = np.clip(1.25 - np.abs(p[:, 1] - yc) / thick, 0, 1) * inside * (p[:, 2] > E[2] - 0.016)
        m[:, 1] = np.maximum(m[:, 1], band)
        cc = np.array([E[0] * 1.3, E[1] - 0.040, E[2] - 0.006])
        m[:, 2] = np.maximum(m[:, 2], np.clip(1 - np.linalg.norm(p - cc, axis=1) / 0.028, 0, 1) ** 1.5 * (p[:, 2] > E[2] - 0.03))
        d = np.linalg.norm((p - E)[:, :2], axis=1)
        lid = np.clip(1 - np.abs(d - 0.0135) / 0.0035, 0, 1) * (p[:, 1] > E[1] + 0.003) * (p[:, 2] > E[2] - 0.006)
        m[:, 3] = np.maximum(m[:, 3], lid * 0.8)
    return m

def bake_mask(size=1024):
    vm = vertex_masks(); img = np.zeros((size, size, 4), np.float32)
    bp = parts['body']; uv = bp['uv']; sv = bp['rv2sv']; idx = bp['idx'].reshape(-1, 3)
    for a, b, c in idx:
        P0 = uv[[a, b, c]] * (size - 1); P0[:, 1] = (size - 1) - P0[:, 1]
        vals = vm[sv[[a, b, c]]]
        if vals.max() < 0.01: continue
        x0, y0 = np.floor(P0.min(0)).astype(int); x1, y1 = np.ceil(P0.max(0)).astype(int)
        xs, ys = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        v0, v1 = P0[1] - P0[0], P0[2] - P0[0]; den = v0[0] * v1[1] - v1[0] * v0[1]
        if abs(den) < 1e-9: continue
        px, py = xs - P0[0, 0], ys - P0[0, 1]
        l1 = (px * v1[1] - v1[0] * py) / den; l2 = (v0[0] * py - px * v0[1]) / den; l0 = 1 - l1 - l2
        ins = (l0 >= -0.02) & (l1 >= -0.02) & (l2 >= -0.02)
        val = l0[..., None] * vals[0] + l1[..., None] * vals[1] + l2[..., None] * vals[2]
        xs, ys, val = xs[ins], ys[ins], val[ins]
        ok = (xs >= 0) & (xs < size) & (ys >= 0) & (ys < size)
        img[ys[ok], xs[ok]] = np.maximum(img[ys[ok], xs[ok]], val[ok])
    # small blur (separable 5-tap) for soft edges
    k = np.array([1, 4, 6, 4, 1], np.float32) / 16
    for ax in (0, 1):
        img = sum(np.roll(img, s - 2, axis=ax) * k[s] for s in range(5))
    from PIL import Image
    im = Image.fromarray(np.clip(img * 255, 0, 255).astype(np.uint8), 'RGBA')
    buf = io.BytesIO(); im.save(buf, 'PNG', optimize=True)
    if PREV: im.save(os.path.join(PREV, 'human_mask.png'))
    return buf.getvalue(), vm
mask_png, vmask = bake_mask()
eye_png = open(P('eyes', 'materials', 'brown_eye.png'), 'rb').read()

# ---------------------------------------------------------------- pack
sections, blob = {}, io.BytesIO()
def add(name, arr):
    arr = np.ascontiguousarray(arr)
    while blob.tell() % 8: blob.write(b'\0')
    sections[name] = dict(off=blob.tell(), len=int(arr.nbytes), type=str(arr.dtype), count=int(arr.size)); blob.write(arr.tobytes())
def add_bytes(name, b):
    while blob.tell() % 8: blob.write(b'\0')
    sections[name] = dict(off=blob.tell(), len=len(b), type='bytes'); blob.write(b)
add('base', base.reshape(-1)); add('skinIndex', skin_idx.reshape(-1)); add('skinWeight', skin_w.reshape(-1))
for n, p in parts.items():
    add(f'{n}.rv2sv', p['rv2sv']); add(f'{n}.uv', p['uv'].reshape(-1)); add(f'{n}.idx', p['idx'])
for h, (ix, q) in zip(theader, tdata):
    add(f't:{h["name"]}.ix', ix); add(f't:{h["name"]}.d', q.reshape(-1))
add_bytes('mask.png', mask_png); add_bytes('eye.png', eye_png)
header = dict(version=1, source='MakeHuman hm08 base mesh, default rig weights and targets (CC0, makehumancommunity/makehuman)',
              units='metres, feet at y=0, faces +z', shapeVerts=NS, bones=[dict(name=b[0], parent=b[1], joint=b[2]) for b in BONES],
              joints=joints, buckets=BUCKETS, parts={n: dict(ranges=p['ranges'], renderVerts=int(len(p['rv2sv']))) for n, p in parts.items()},
              targets=theader, sections=sections)
hj = json.dumps(header, separators=(',', ':')).encode()
pad = (8 - (4 + len(hj)) % 8) % 8
# section offsets are relative to the start of the binary area
out = struct.pack('<I', len(hj) + pad) + hj + b' ' * pad + blob.getvalue()
b64 = base64.b64encode(out).decode()
with open(OUT, 'w') as f:
    f.write('// VITA citizen body kit — generated by tools/build_humans.py from MakeHuman CC0 data. Do not edit.\n')
    f.write('export default "' + b64 + '";\n')
print(f'wrote {OUT}: {len(out) / 1e6:.2f} MB binary, {len(b64) / 1e6:.2f} MB base64')
if PREV:
    np.save(os.path.join(PREV, 'vmask.npy'), vmask)
