# Builds one smooth human body and saves it for the game's crowd shader.
# blender -b --factory-startup --python art/person.py -- <abs person.bin>
# Each vertex: position 3, normal 3, part, tone  (float32, y up, facing +x, feet on 0)
# part: 0 torso, 1/2 legs (+z/-z), 3/4 arms (+z/-z), 5 head; tone: 0 skin, 1 top, 2 bottoms, 3 hair, 4 eyes, 8 sleeve, 9 leg, 10 shoe
import bpy, bmesh, math, sys, struct
from mathutils import Matrix, Vector
out = sys.argv[sys.argv.index('--') + 1]
bpy.ops.wm.read_factory_settings(use_empty=True); C = bpy.context; data = []

def bake(o, tag):
    me = o.evaluated_get(C.evaluated_depsgraph_get()).to_mesh(); me.calc_loop_triangles(); mw = o.matrix_world; nm = mw.to_3x3().inverted().transposed(); n = 0
    for t in me.loop_triangles:
        for v in t.vertices:
            p = mw @ me.vertices[v].co; q = (nm @ me.vertices[v].normal).normalized(); part, tone = tag(p); data.append((p.x, p.z, -p.y, q.x, q.z, -q.y, part, tone)); n += 1
    print('part', o.name, n // 3)

def skin(name, J, E, R, root, sub=1):
    ks = list(J); me = bpy.data.meshes.new(name); me.from_pydata([J[k] for k in ks], [(ks.index(a), ks.index(b)) for a, b in E], [])
    o = bpy.data.objects.new(name, me); C.collection.objects.link(o); m = o.modifiers.new('s', 'SKIN'); m.branch_smoothing = .5; m.use_smooth_shade = True
    for i, k in enumerate(ks): me.skin_vertices[0].data[i].radius = R[k]; me.skin_vertices[0].data[i].use_root = k == root
    u = o.modifiers.new('u', 'SUBSURF'); u.levels = u.render_levels = sub; C.view_layer.update(); return o

# blender: x forward, y left/right, z up; the game's +z side is blender's -y
torso = skin('torso', dict(pel=(0, 0, .86), hip=(0, 0, .94), waist=(.01, 0, 1.08), rib=(.005, 0, 1.24), chest=(0, 0, 1.36), collar=(-.005, 0, 1.45), neck=(0, 0, 1.52), top=(.015, 0, 1.62)),
    [('pel', 'hip'), ('hip', 'waist'), ('waist', 'rib'), ('rib', 'chest'), ('chest', 'collar'), ('collar', 'neck'), ('neck', 'top')],
    dict(pel=(.11, .15), hip=(.125, .175), waist=(.1, .14), rib=(.118, .165), chest=(.122, .19), collar=(.075, .13), neck=(.056, .058), top=(.055, .055)), 'pel')
bake(torso, lambda p: (0, 0 if p.z > 1.475 else 1))
for s, leg, arm in ((-1, 1, 3), (1, 2, 4)):
    L = skin('leg', dict(h=(0, .09 * s, .93), t=(.012, .098 * s, .74), k=(.012, .1 * s, .5), c=(-.02, .1 * s, .36), a=(-.01, .1 * s, .1), e=(-.02, .1 * s, .045)), [('h', 't'), ('t', 'k'), ('k', 'c'), ('c', 'a'), ('a', 'e')],
        dict(h=(.095, .088), t=(.088, .082), k=(.06, .058), c=(.062, .056), a=(.038, .036), e=(.045, .04)), 'h')
    bake(L, lambda p, n=leg: (n, 9))
    F = skin('foot', dict(b=(-.055, .1 * s, .045), m=(.06, .105 * s, .045), t=(.17, .112 * s, .028)), [('b', 'm'), ('m', 't')], dict(b=(.042, .04), m=(.04, .048), t=(.024, .046)), 'b'); bake(F, lambda p, n=leg: (n, 10))
    A = skin('arm', dict(s=(0, .185 * s, 1.41), u=(0, .222 * s, 1.27), e=(-.012, .245 * s, 1.11), f=(.012, .252 * s, .99), w=(.035, .255 * s, .865)), [('s', 'u'), ('u', 'e'), ('e', 'f'), ('f', 'w')],
        dict(s=(.066, .062), u=(.05, .05), e=(.039, .039), f=(.038, .036), w=(.026, .024)), 's'); bake(A, lambda p, n=arm: (n, 8 if p.z > .9 else 0))
    H = skin('hand', dict(w=(.035, .255 * s, .87), p=(.045, .255 * s, .8), f=(.06, .25 * s, .7)), [('w', 'p'), ('p', 'f')], dict(w=(.025, .02), p=(.043, .019), f=(.027, .014)), 'w'); bake(H, lambda p, n=arm: (n, 0))
    T = skin('thumb', dict(a=(.06, .25 * s, .825), b=(.1, .24 * s, .77)), [('a', 'b')], dict(a=(.014, .013), b=(.011, .01)), 'a', 1); bake(T, lambda p, n=arm: (n, 0))

def ball(f, at, tone, u=22, v=16, cut=None):
    b = bmesh.new(); bmesh.ops.create_uvsphere(b, u_segments=u, v_segments=v, radius=1)
    for q in b.verts: q.co = Vector(f(q.co))
    if cut: bmesh.ops.delete(b, geom=[q for q in b.verts if cut(q.co)], context='VERTS')
    bmesh.ops.recalc_face_normals(b, faces=b.faces); me = bpy.data.meshes.new('b'); b.to_mesh(me); o = bpy.data.objects.new('ball', me); C.collection.objects.link(o); o.location = at; me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); C.view_layer.update(); bake(o, lambda p: (5, tone))
G = lambda x, c, w: math.exp(-((x - c) / w) ** 2)
def head(c):
    x, y, z = c; jaw = max(0, -z); fr = max(0, x); w = 1 - jaw * .34
    X = x * .098 * (1 - jaw * .12) + jaw * .014 * (x > 0)
    X += fr * (G(z, .24, .13) * .008 - G(z, .05, .12) * (.012 * G(abs(y), .38, .2)) + G(y, 0, .14) * G(z, -.2, .2) * .02 + G(y, 0, .3) * G(z, -.55, .1) * .008 + G(y, 0, .3) * G(z, -.85, .15) * .006) # brow, sockets, nose, lips, chin
    return X, y * .077 * w, z * .122
ball(head, (.022, 0, 1.7), 0, 24, 20)
for s in (1, -1):
    ball(lambda c: (c.x * .017, c.y * .009, c.z * .031), (.012, .079 * s, 1.695), 0, 7, 6)
    ball(lambda c: tuple(c * .0135), (.1, .031 * s, 1.708), 4, 6, 5)
ball(lambda c: (c.x * .109 * (1 + .03 * math.sin(c.y * 14)) - .014, c.y * .088 * (1 + .03 * math.sin(c.x * 17 + c.z * 9)), c.z * .124 + .022), (.022, 0, 1.705), 3, 18, 14, lambda v: (v.x > .03 and v.z < .062) or v.z < -.055)
with open(out, 'wb') as f:
    for d in data: f.write(struct.pack('<8f', *d))
print('triangles', len(data) // 3)
