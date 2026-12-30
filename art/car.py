# Builds the car and its upgrades: blender -b --python art/car.py -- <out.glb> <preview.png>
# Blender axes: +x forward, +y left, +z up. Wheel centres sit at x=±.92, y=±.74 on a separate node each.
import bpy, bmesh, math, sys
from mathutils import Vector, Matrix
out, prev = sys.argv[sys.argv.index('--') + 1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
C = bpy.context; pi = math.pi
def mat(n, c, rough, metal=0, coat=0, alpha=1, emit=0):
    m = bpy.data.materials.new(n); m.use_nodes = True; b = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED')
    rgb = [((int(c[i:i + 2], 16) / 255 + .055) / 1.055) ** 2.4 for i in (1, 3, 5)]
    b.inputs['Base Color'].default_value = (*rgb, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .06; b.inputs['Alpha'].default_value = alpha
    if emit: b.inputs['Emission Color'].default_value = (*rgb, 1); b.inputs['Emission Strength'].default_value = emit
    if alpha < 1: m.surface_render_method = 'BLENDED'
    return m
PAINT = mat('paint', '#d9901a', .38, .15, 1); CREAM = mat('roof', '#efe6d2', .42, 0, .8); GLASS = mat('glass', '#0d1a20', .04, 0, 1, .55); RUB = mat('rubber', '#17161a', .88); PLA = mat('plastic', '#212126', .62)
CHR = mat('chrome', '#d6d8da', .16, 1); RIM = mat('rim', '#c9c5bb', .34, .85); LENS = mat('lens', '#fff4da', .08, 0, 1, 1, .35); RED = mat('tail', '#b3140c', .18, 0, 1, 1, .15); AMB = mat('amber', '#ff8a12', .2, 0, 1); DARK = mat('dark', '#0b0b0d', .8); LEA = mat('leather', '#6b4129', .7); WOOD = mat('wood', '#8a5c36', .75); ROPE = mat('canvas', '#a8926a', .95); BRASS = mat('brass', '#b98a36', .28, 1); WHITE = mat('white', '#f4f4ef', .35, 0, .6); SCREEN = mat('screen', '#58c8ff', .2, 0, 1, 1, 1.6); TEAL = mat('teal', '#4ff0d2', .2, 0, 0, 1, 2)
groups = {}
def add(me_or_bm, m, g='body', bevel=0, seg=3, smooth=True, sub=0, cut=None):
    if isinstance(me_or_bm, bmesh.types.BMesh): me = bpy.data.meshes.new('m'); bmesh.ops.recalc_face_normals(me_or_bm, faces=me_or_bm.faces); me_or_bm.to_mesh(me); me_or_bm.free()
    else: me = me_or_bm
    o = bpy.data.objects.new('p', me); C.collection.objects.link(o); me.materials.append(m)
    for c in cut or []: q = o.modifiers.new('b', 'BOOLEAN'); q.object = c; q.operation = 'DIFFERENCE'; q.solver = 'EXACT'
    if bevel: q = o.modifiers.new('v', 'BEVEL'); q.width = bevel; q.segments = seg; q.limit_method = 'ANGLE'; q.angle_limit = math.radians(28); q.harden_normals = False
    if sub: q = o.modifiers.new('s', 'SUBSURF'); q.levels = q.render_levels = sub
    if smooth:
        for f in me.polygons: f.use_smooth = True
        if bevel: o.modifiers.new('w', 'WEIGHTED_NORMAL').keep_sharp = False
    groups.setdefault(g, []).append(o); return o
def prism(pts, w, y=0, taper=0, zt=(0, 1)):
    """Side profile (x,z) stretched across the car; taper narrows it towards the top like real bodywork."""
    b = bmesh.new(); k = lambda z: 1 - taper * max(0, min(1, (z - zt[0]) / (zt[1] - zt[0]))); L = [b.verts.new((x, y - w / 2 * k(z), z)) for x, z in pts]; R = [b.verts.new((x, y + w / 2 * k(z), z)) for x, z in pts]; n = len(pts)
    b.faces.new(L); b.faces.new(R[::-1])
    for i in range(n): b.faces.new((L[i], R[i], R[(i + 1) % n], L[(i + 1) % n]))
    return b
def box(w, d, h, x, y, z, r=(0, 0, 0)):
    b = bmesh.new(); bmesh.ops.create_cube(b, size=1); from mathutils import Euler; bmesh.ops.transform(b, matrix=Matrix.Translation((x, y, z)) @ Euler(r).to_matrix().to_4x4() @ Matrix.Diagonal((w, d, h, 1)), verts=b.verts); return b
def cyl(r, l, x, y, z, ax='y', seg=32, r2=None):
    b = bmesh.new(); bmesh.ops.create_cone(b, cap_ends=True, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=l); R = {'z': Matrix(), 'y': Matrix.Rotation(pi / 2, 4, 'X'), 'x': Matrix.Rotation(pi / 2, 4, 'Y')}[ax]; bmesh.ops.transform(b, matrix=Matrix.Translation((x, y, z)) @ R, verts=b.verts); return b
def tube(path, r, m, g='body', res=3):
    c = bpy.data.curves.new('c', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = res; s = c.splines.new('POLY'); s.points.add(len(path) - 1)
    for p, q in zip(s.points, path): p.co = (*q, 1)
    c.use_fill_caps = True; o = bpy.data.objects.new('t', c); C.collection.objects.link(o); C.view_layer.update(); me = bpy.data.meshes.new_from_object(o); bpy.data.objects.remove(o)
    return add(me, m, g)
def lathe(prof, y, m, g, seg=40, x=0, z=0):
    b = bmesh.new(); rows = [[b.verts.new((x + r * math.cos(a), y + d, z + r * math.sin(a))) for a in [i / seg * 2 * pi for i in range(seg)]] for d, r in prof]
    for p, q in zip(rows, rows[1:]):
        for i in range(seg): b.faces.new((p[i], p[(i + 1) % seg], q[(i + 1) % seg], q[i]))
    return add(b, m, g)
arc = lambda cx, cz, r, a0, a1, n=14: [(cx + r * math.cos(a0 + (a1 - a0) * i / n), cz + r * math.sin(a0 + (a1 - a0) * i / n)) for i in range(n + 1)]
WX, WY, WZ, WR = .92, .74, -.5, .42
# ---- lower body, with real wheel arches; body floor at z=-.42, waistline at z=.2 ----
hid = []
def cutter(b): o = add(b, DARK, '_cut', smooth=False); o.hide_render = True; hid.append(o); return o
seams = [cutter(box(.012, 2, .56, x, 0, -.06)) for x in (.34, -.42)] + [cutter(box(.76, 2, .012, -.04, 0, -.335))]
AR = .5
low = [(1.375, -.24), (1.38, -.05), (1.34, .1), (1.24, .16), (.44, .235), (-1.3, .235), (-1.36, .18), (-1.38, -.2)] + arc(-WX, WZ, AR, pi * .83, pi * .06) + arc(WX, WZ, AR, pi * .94, pi * .16)
add(prism(low, 1.44, taper=.055, zt=(-.2, .24)), PAINT, bevel=.035, seg=4, cut=seams)
add(prism([(1.2, -.38), (1.2, .06), (-1.25, .1), (-1.25, -.38)], .98), DARK, smooth=False)
# bonnet: raised centre panel with a shut line, vents
add(prism([(1.27, .13), (1.24, .185), (.52, .262), (.46, .25), (.46, .17)], 1.12, taper=.03, zt=(.1, .26)), PAINT, bevel=.03, seg=4)
for s in (1, -1): add(box(.2, .1, .012, .62, s * .3, .257, (0, .1, 0)), PLA, bevel=.005)
add(box(.02, 1.1, .03, .45, 0, .245), PLA, bevel=.005)
# waist rail crease
for s in (1, -1): add(box(2.45, .018, .035, -.08, s * .713, .08), PAINT, bevel=.008)
# ---- cabin: pillars and roof cut from one shell, glass set inside ----
cab = [(.42, .2), (.16, .8), (.1, .85), (-1.2, .87), (-1.27, .82), (-1.33, .2)]; TP = .13
def side(pts): return cutter(prism(pts, 3))
wins = [side([(.27, .27), (.085, .74), (-.36, .75), (-.36, .27)]), side([(-.47, .27), (-.47, .75), (-1.14, .755), (-1.22, .27)]), cutter(prism([(.8, .28), (.2, .28), (.02, .765), (.8, .765)], 1.14, taper=.12, zt=(.2, .85))), cutter(prism([(-1.0, .3), (-1.0, .74), (-1.8, .74), (-1.8, .3)], 1.08, taper=.1, zt=(.2, .85))), cutter(prism([(.33, .1), (.09, .8), (-1.2, .81), (-1.27, .1)], 1.29, taper=TP, zt=(.2, .86)))]
add(prism(cab, 1.38, taper=TP, zt=(.2, .86)), PAINT, bevel=.022, seg=3, cut=wins)
add(prism([(.19, .835), (.13, .885), (-1.2, .912), (-1.28, .87), (-1.28, .845)], 1.25, taper=.06, zt=(.83, .92)), CREAM, bevel=.03, seg=4)
for s in (1, -1): add(box(1.3, .03, .03, -.55, s * .6, .845), PLA, bevel=.01)
add(prism([(.36, .25), (.12, .79), (-1.2, .8), (-1.275, .25), (-1.255, .25), (-1.18, .785), (.105, .775), (.34, .25)], 1.3, taper=TP, zt=(.2, .86)), GLASS)
for s in (1, -1):
    b = bmesh.new(); k = lambda z: (.655) * (1 - TP * (z - .2) / .66); b.faces.new([b.verts.new((x, s * k(z), z)) for x, z in [(.34, .24), (.1, .78), (-1.18, .79), (-1.26, .24)]]); add(b, GLASS)
# interior
for y in (.3, -.3):
    add(box(.42, .42, .14, -.12, y, .1), LEA, bevel=.05); add(box(.13, .42, .52, -.36, y, .36, (0, -.16, 0)), LEA, bevel=.05); add(box(.08, .22, .14, -.43, y, .68, (0, -.16, 0)), LEA, bevel=.035)
add(box(.4, 1.06, .14, -.9, 0, .12), LEA, bevel=.05); add(box(.12, 1.06, .42, -1.12, 0, .34, (0, -.14, 0)), LEA, bevel=.05); add(box(.2, 1.14, .16, .32, 0, .2), PLA, bevel=.05)
sw = [(.13 + .05 * math.cos(a), .3 + .15 * math.sin(a), .38 + .14 * math.cos(a)) for a in [i / 24 * 2 * pi for i in range(25)]]; tube(sw, .014, PLA); tube([(.3, .3, .24), (.13, .3, .38)], .015, PLA)
# ---- face ----
add(box(.05, .92, .235, 1.36, 0, -.02), PLA, bevel=.025)
for i in range(7): add(box(.03, .03, .17, 1.392, -.21 + i * .07, -.02), CHR, bevel=.006)
for s in (1, -1):
    add(cyl(.125, .06, 1.375, s * .36, -.01, 'x', 40), CHR, bevel=.016)
    b = bmesh.new(); bmesh.ops.create_uvsphere(b, u_segments=28, v_segments=14, radius=.104); bmesh.ops.transform(b, matrix=Matrix.Translation((1.392, s * .36, -.01)) @ Matrix.Diagonal((.38, 1, 1, 1)), verts=b.verts); add(b, LENS)
    add(cyl(.045, .05, 1.375, s * .545, -.02, 'x', 24), AMB, bevel=.01)
    add(box(.05, .075, .2, -1.375, s * .585, -.05), RED, bevel=.015); add(box(.052, .075, .06, -1.376, s * .585, .085), AMB, bevel=.012)
# bumpers, skid plate, tow hooks
for x, sx in ((1.46, 1), (-1.44, -1)):
    add(box(.13, 1.42, .13, x, 0, -.31), PLA, bevel=.04, seg=4)
    for s in (1, -1): add(box(.2, .1, .125, x - sx * .1, s * .695, -.31, (0, 0, sx * s * -.35)), PLA, bevel=.035)
for s in (1, -1): add(cyl(.05, .03, 1.53, s * .5, -.31, 'x', 24), LENS, bevel=.008); tube([(1.5, s * .3, -.36), (1.56, s * .3, -.36), (1.56, s * .3, -.42), (1.5, s * .3, -.42)], .012, CHR)
add(box(.3, .8, .02, 1.34, 0, -.42, (0, .5, 0)), CHR, bevel=.006)
# flares, liners, steps, mirrors, handles, wipers, exhaust, flaps
for x in (WX, -WX):
    for s in (1, -1):
        P = arc(x, WZ, AR + .005, pi * .97, pi * .03, 18); b = bmesh.new(); rows = [[b.verts.new((x + (px - x) * k, s * y, WZ + (pz - WZ) * k)) for px, pz in P] for y, k in ((.66, 1.0), (.73, 1.005), (.79, 1.03), (.8, 1.07), (.775, 1.115), (.7, 1.125))]
        for p, q in zip(rows, rows[1:]):
            for i in range(len(P) - 1): b.faces.new((p[i], p[i + 1], q[i + 1], q[i]))
        o = add(b, PLA); q = o.modifiers.new('t', 'SOLIDIFY'); q.thickness = .012
        b = bmesh.new(); r2 = [[b.verts.new((px, s * y, pz)) for px, pz in P] for y in (.4, .72)]
        for i in range(len(P) - 1): b.faces.new((r2[0][i], r2[0][i + 1], r2[1][i + 1], r2[1][i]))
        add(b, DARK)
for s in (1, -1):
    tube([(.34, s * .8, -.44), (-.34, s * .8, -.44)], .03, CHR); [tube([(x, s * .8, -.44), (x, s * .6, -.38)], .016, PLA) for x in (.25, -.25)]
    tube([(.26, s * .66, .28), (.3, s * .78, .33)], .014, PLA); add(box(.07, .17, .13, .31, s * .84, .37), PLA, bevel=.028); add(box(.008, .13, .095, .272, s * .84, .37), CHR, bevel=.003)
    for x in (-.32, -1.02): add(box(.12, .022, .026, x, s * .724, .125), CHR, bevel=.01)
    tube([(.42, s * .1 + .16, .27), (.27, s * .1 - .12, .56)], .008, PLA); add(box(.015, .24, .16, -1.4 + .02, s * .74, -.6), RUB, bevel=.005)
tube([(-1.2, -.42, -.42), (-1.5, -.42, -.44)], .032, CHR)
for x in (WX, -WX): tube([(x, -.66, WZ), (x, .66, WZ)], .045, DARK); add(cyl(.12, .2, x, .1, WZ, 'y', 20), DARK, bevel=.03)
# spare wheel is part of the body so it carries the same tyre
def wheel(g, cx=0, cy=0, cz=0, w=.27):
    k = w / 2; R = WR
    lathe([(-k * .8, R * .6), (-k, R * .72), (-k, R * .9), (-k * .8, R * .965), (0, R * .975), (k * .8, R * .965), (k, R * .9), (k, R * .72), (k * .8, R * .6)], cy, RUB, g, 48, cx, cz)
    for i in range(26):
        a = i / 26 * 2 * pi
        for y, da in ((-k * .62, 0), (0, pi / 26), (k * .62, 0)):
            b = box(.052, k * .56, .026, 0, 0, 0); bmesh.ops.transform(b, matrix=Matrix.Translation((cx, cy + y, cz)) @ Matrix.Rotation(a + da, 4, 'Y') @ Matrix.Translation((0, 0, R * .985)) @ Matrix.Rotation(.22 if y > 0 else -.22 if y < 0 else 0, 4, 'Z'), verts=b.verts); add(b, RUB, g, bevel=.006, seg=1)
    lathe([(-k * .86, R * .62), (-k * .8, R * .57), (-k * .1, R * .53), (k * .5, R * .55), (k * .86, R * .57), (k * .93, R * .62), (k * .86, R * .64)], cy, RIM, g, 40, cx, cz)
    return k
for i, (x, s) in enumerate(((WX, -1), (WX, 1), (-WX, -1), (-WX, 1))):   # glTF z = -y, so wheel 0 is at z=+.74
    g = f'wheel{i}'; k = wheel(g); f = s
    b = cyl(WR * .57, .02, 0, f * k * .2, 0, 'y', 40); add(b, RIM, g, bevel=.004)
    for j in range(6):
        a = j / 6 * 2 * pi; b = box(.085, .045, WR * .46, 0, 0, 0); bmesh.ops.transform(b, matrix=Matrix.Rotation(a, 4, 'Y') @ Matrix.Translation((0, f * k * .42, WR * .31)), verts=b.verts); add(b, RIM, g, bevel=.018, seg=2)
        b = cyl(.028, .03, 0, 0, 0, 'y', 12); bmesh.ops.transform(b, matrix=Matrix.Rotation(a + pi / 6, 4, 'Y') @ Matrix.Translation((0, f * k * .3, WR * .4)), verts=b.verts); add(b, DARK, g)
        b = cyl(.012, .03, 0, 0, 0, 'y', 6); bmesh.ops.transform(b, matrix=Matrix.Rotation(a + pi / 6, 4, 'Y') @ Matrix.Translation((0, f * k * .68, .062)), verts=b.verts); add(b, CHR, g)
    add(cyl(.088, .05, 0, f * k * .5, 0, 'y', 28), RIM, g, bevel=.012); add(cyl(.042, .07, 0, f * k * .62, 0, 'y', 24), PLA, g, bevel=.014)
wheel('spare'); add(cyl(WR * .57, .05, 0, -.02, 0, 'y', 40), PLA, 'spare', bevel=.012); add(cyl(.09, .1, 0, -.05, 0, 'y', 28), CHR, 'spare', bevel=.015)
for o in groups['spare']: o.matrix_world = Matrix.Translation((-1.53, .1, .06)) @ Matrix.Rotation(-pi / 2, 4, 'Z') @ Matrix.Diagonal((.84, .8, .84, 1))
groups['body'] += groups.pop('spare')
# ---- upgrades ----
g = 'up2'; add(box(.02, .42, .12, -1.515, 0, -.3), WHITE, g, bevel=.008); [add(box(.008, .035, .07, -1.527, -.14 + i * .056, -.3), DARK, g) for i in range(6)]
RX, RZ = (-1.15, .08), 1.0
for s in (.54, -.54): tube([(RX[0], s, RZ), (RX[1], s, RZ)], .018, PLA, g); tube([(RX[0], s, RZ + .11), (RX[1], s, RZ + .11)], .015, PLA, g); [tube([(x, s, .9), (x, s, RZ + .11)], .014, PLA, g) for x in (-1.1, -.53, .04)]
for x in RX: tube([(x, -.54, RZ + .11), (x, .54, RZ + .11)], .015, PLA, g)
for i in range(7): tube([(-1.12 + i * .195, -.54, RZ), (-1.12 + i * .195, .54, RZ)], .011, PLA, g)
for x, y, w, d, h in ((-.86, .2, .44, .46, .28), (-.86, -.3, .4, .34, .22)):
    add(box(w, d, h, x, y, RZ + .02 + h / 2), WOOD, g, bevel=.012, seg=2)
    for dz in (.25, .75): add(box(w + .012, d + .012, .02, x, y, RZ + .02 + h * dz), LEA, g)
b = bmesh.new(); bmesh.ops.create_uvsphere(b, u_segments=20, v_segments=12, radius=1); bmesh.ops.transform(b, matrix=Matrix.Translation((-.3, 0, RZ + .13)) @ Matrix.Diagonal((.17, .44, .13, 1)), verts=b.verts); add(b, ROPE, g); [tube([(-.3 + .178 * math.cos(a), y, RZ + .13 + .138 * math.sin(a)) for a in [i / 16 * 2 * pi for i in range(17)]], .012, LEA, g) for y in (.18, -.18)]
g = 'up3'; add(cyl(.105, .06, .22, 0, .99, 'x', 36), BRASS, g, bevel=.014); add(cyl(.09, .064, .222, 0, .99, 'x', 36), WHITE, g); add(box(.012, .01, .062, .258, 0, 1.015), DARK, g); add(box(.012, .045, .009, .258, -.02, .99), DARK, g); add(box(.05, .06, .08, .2, 0, .91), BRASS, g, bevel=.01)
for s in (1, -1): add(cyl(.085, .09, .24, s * .42, .97, 'x', 32, .1), BRASS, g, bevel=.014); add(cyl(.082, .012, .29, s * .42, .97, 'x', 32), LENS, g, bevel=.004); tube([(.2, s * .42, .85), (.22, s * .42, .9)], .016, PLA, g)
g = 'up4'; tube([(-1.24, .5, .86), (-1.32, .5, 1.25), (-1.46, .5, 1.72)], .008, PLA, g); add(box(.018, .2, .12, .27, 0, .37), DARK, g, bevel=.006); add(box(.006, .18, .1, .259, 0, .37), SCREEN, g); add(box(.12, .1, .05, -1.05, -.45, .945), PLA, g, bevel=.02)
g = 'up5'; add(cyl(.13, .07, -.1, 0, .94, 'z', 36), WHITE, g, bevel=.02); add(cyl(.1, .09, -.1, 0, 1.02, 'z', 36), DARK, g, bevel=.012); add(cyl(.103, .018, -.1, 0, 1.02, 'z', 36), TEAL, g); add(cyl(.12, .05, -.1, 0, 1.085, 'z', 36), WHITE, g, bevel=.02)
for s in (1, -1): add(box(.1, .05, .06, .7, s * .73, .06), DARK, g, bevel=.015); add(box(.03, .03, .03, .755, s * .73, .06), TEAL, g)
# ---- join each group, apply modifiers ----
C.view_layer.update(); dg = C.evaluated_depsgraph_get(); keep = []
for g, os_ in groups.items():
    if g == '_cut': continue
    ms = [(bpy.data.meshes.new_from_object(o.evaluated_get(dg)), o) for o in os_]; objs = []
    for me, o in ms: me.transform(o.matrix_world); q = bpy.data.objects.new(g, me); C.collection.objects.link(q); objs.append(q)
    for o in C.selected_objects: o.select_set(False)
    for o in objs: o.select_set(True)
    C.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    objs[0].name = g; keep.append(objs[0])
for o in list(bpy.data.objects):
    if o not in keep: bpy.data.objects.remove(o)
for o in keep: print(o.name, len(o.data.loop_triangles) or sum(len(p.vertices) - 2 for p in o.data.polygons), [round(v, 2) for v in o.dimensions])
for o in keep: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_yup=True, export_apply=True)
# ---- preview ----
for i, (x, y) in enumerate(((WX, -WY), (WX, WY), (-WX, -WY), (-WX, WY))): bpy.data.objects[f'wheel{i}'].location = (x, y, WZ)
UP = sys.argv[-1] == 'all'
for n in ('up2', 'up3', 'up4', 'up5'): bpy.data.objects[n].hide_render = not UP
bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, WZ - WR)); gm = mat('ground', '#a87a52', .95); C.object.data.materials.append(gm)
w = bpy.data.worlds.new('w'); C.scene.world = w; w.use_nodes = True; bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (.55, .7, .95, 1); bg.inputs[1].default_value = .7
s = bpy.data.lights.new('s', 'SUN'); s.energy = 4; s.angle = .03; s.color = (1, .87, .7); so = bpy.data.objects.new('s', s); so.rotation_euler = (.8, .15, 2.4); C.collection.objects.link(so)
cd = bpy.data.cameras.new('c'); cd.lens = 55; co = bpy.data.objects.new('c', cd); C.collection.objects.link(co); C.scene.camera = co; C.scene.render.engine = 'CYCLES'; C.scene.cycles.samples = 12; C.scene.cycles.use_denoising = True; C.scene.render.resolution_x, C.scene.render.resolution_y = 800, 500
for i, p in enumerate(((5.2, 4.2, 1.7), (-5, 4.4, 2.6))):
    co.location = p; co.rotation_euler = (Vector((0, 0, 0)) - Vector(p)).to_track_quat('-Z', 'Y').to_euler(); C.scene.render.filepath = prev.replace('.png', f'{i}.png'); bpy.ops.render.render(write_still=True)
