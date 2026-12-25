"""15 App-Symbole als kleine 3D-Szenen, gerendert mit Blender (bpy). Aufruf: python icons3d.py <ziel> [name ...]"""
import bpy, sys, math, random, os
from math import sin, cos, pi, radians
from mathutils import Vector
OUT = sys.argv[1]; ONLY = sys.argv[2:]; RES = int(os.environ.get('RES', 512)); SPP = int(os.environ.get('SPP', 64))
G, GD, GL = '#7fae5c', '#4f8440', '#b5d487'; SAGE, SAGED = '#7ea066', '#4d7a45'
IV, IVD = '#f5e6c8', '#dcc8a0'; WOOD, WOODD = '#d99a55', '#a8683a'; BRN, BRND = '#7a4a2c', '#4b2d1c'
RED, YEL, GOLD, GREY, DARK, WHITE = '#dc4a3f', '#f2cf4e', '#f5b83a', '#aab2b8', '#3d444b', '#ffffff'

def lin(h):
    v = [int(h[i:i+2], 16)/255 for i in (1, 3, 5)]
    return [x/12.92 if x <= .04045 else ((x+.055)/1.055)**2.4 for x in v] + [1]
_m = {}
def mat(c, rough=.38, metal=0, alpha=1, bump=0, sss=.0):
    key = (c, rough, metal, alpha, bump)
    if key in _m: return _m[key]
    m = bpy.data.materials.new(str(key)); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = lin(c); b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal; b.inputs['Alpha'].default_value = alpha
    if bump:
        n = m.node_tree.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 14
        u = m.node_tree.nodes.new('ShaderNodeBump'); u.inputs['Strength'].default_value = bump; u.inputs['Distance'].default_value = .06
        m.node_tree.links.new(n.outputs[0], u.inputs['Height']); m.node_tree.links.new(u.outputs[0], b.inputs['Normal'])
    _m[key] = m; return m
def add(o): bpy.context.scene.collection.objects.link(o); return o
def mesh(name, v, f, ms, smooth=True, idx=None):
    me = bpy.data.meshes.new(name); me.from_pydata(v, [], f); me.update()
    for m in (ms if isinstance(ms, list) else [ms]): me.materials.append(m)
    for i, p in enumerate(me.polygons):
        p.use_smooth = smooth
        if idx: p.material_index = idx[i]
    return add(bpy.data.objects.new(name, me))
def shape(pts, m, depth=.12, bevel=.06, y=0, rot=0, at=(0, 0), smooth=False, holes=()):
    """Umriss in der Bildebene (x, z), extrudiert und weich abgerundet."""
    c = bpy.data.curves.new('s', 'CURVE'); c.dimensions = '2D'; c.fill_mode = 'BOTH'; c.extrude = depth/2; c.bevel_depth = bevel; c.bevel_resolution = 5; c.resolution_u = 10
    c.offset = -bevel*.9
    for ring in (pts, *holes):
        s = c.splines.new('BEZIER' if smooth else 'POLY'); P = s.bezier_points if smooth else s.points; P.add(len(ring)-1)
        for p, q in zip(P, ring):
            if smooth: p.co = (q[0], q[1], 0); p.handle_left_type = p.handle_right_type = 'AUTO'
            else: p.co = (q[0], q[1], 0, 1)
        s.use_cyclic_u = True
    c.materials.append(m); o = add(bpy.data.objects.new('s', c)); o.rotation_euler = (pi/2, 0, 0); o.location = (at[0], y, at[1])
    if rot: o.rotation_euler = (pi/2, -radians(rot), 0)
    return o
def rrect(w, h, r, n=8):
    p = []
    for cx, cz, a in ((w/2-r, h/2-r, 0), (-w/2+r, h/2-r, 90), (-w/2+r, -h/2+r, 180), (w/2-r, -h/2+r, 270)):
        p += [(cx+r*cos(radians(a+90*i/n)), cz+r*sin(radians(a+90*i/n))) for i in range(n+1)]
    return p
def circle(r, n=48): return [(r*cos(2*pi*i/n), r*sin(2*pi*i/n)) for i in range(n)]
def chaikin(p, k=3):
    for _ in range(k):
        q = [p[0]]
        for a, b in zip(p, p[1:]): q += [(a[0]*.8+b[0]*.2, a[1]*.8+b[1]*.2), (a[0]*.2+b[0]*.8, a[1]*.2+b[1]*.8)]
        p = q + [p[-1]]
    return p
def lathe(prof, m, at=(0, 0, 0), k=3, n=72, cut=None, m2=None, tilt=(0, 0, 0)):
    p = chaikin(prof, k) if k else prof; v = []; f = []; ix = []
    for r, z in p: v += [(r*cos(2*pi*i/n), r*sin(2*pi*i/n), z) for i in range(n)]
    for j in range(len(p)-1):
        for i in range(n):
            f.append((j*n+i, j*n+(i+1) % n, (j+1)*n+(i+1) % n, (j+1)*n+i)); ix.append(1 if cut is not None and (p[j][1]+p[j+1][1])/2 < cut else 0)
    o = mesh('l', v, f, [m, m2] if m2 else m, idx=ix if m2 else None); o.location = at; o.rotation_euler = tilt; return o
def tube(pts, r, m, radii=None):
    c = bpy.data.curves.new('t', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = 6; c.resolution_u = 14; c.use_fill_caps = True
    s = c.splines.new('BEZIER'); s.bezier_points.add(len(pts)-1)
    for i, (p, q) in enumerate(zip(s.bezier_points, pts)):
        p.co = q; p.handle_left_type = p.handle_right_type = 'AUTO'; p.radius = radii[i] if radii else 1
    c.materials.append(m); add(bpy.data.objects.new('t', c))
    for i in (0, -1): ball((pts[i]), r*(radii[i] if radii else 1), m)
def ball(at, r, m, s=(1, 1, 1), rot=(0, 0, 0), seg=40):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg//2, radius=r, location=at, rotation=rot); o = bpy.context.object; o.scale = s; o.data.materials.append(m); bpy.ops.object.shade_smooth(); return o
def leaf(at, ang, L, W, c=G, vein=GD, edge=None, y=0, bend=.12, veins=4, stem=.2, bulge=.16, paint=None):
    """Blatt mit Mittelrippe. Gibt eine Funktion zurueck, die (u, v) auf die Oberflaeche abbildet."""
    a = radians(ang); d = (cos(a), sin(a)); n = (-sin(a), cos(a))
    wid = lambda u: W/2*(sin(pi*min(1, u)**.78)**.85 if 0 < u < 1 else 0)
    def P(u, v, lift=0):
        side = v*wid(u)+bend*L*sin(pi*u)*.5; h = bulge*(1-v*v)*sin(pi*u)**.6 - .07*math.exp(-(v*6)**2)*sin(pi*u) if 0 < u < 1 else 0
        return (at[0]+d[0]*u*L+n[0]*side, y-h*W-lift, at[1]+d[1]*u*L+n[1]*side)
    N, M = (170, 90) if edge or paint else (60, 34); v = [P(i/N, 2*j/M-1) for i in range(N+1) for j in range(M+1)]
    f = [(i*(M+1)+j, (i+1)*(M+1)+j, (i+1)*(M+1)+j+1, i*(M+1)+j+1) for i in range(N) for j in range(M)]
    if edge: paint = lambda u, v: (edge, min(1, max(0, (abs(v)-.7+.05*sin(u*23)+max(0, u-.8)*1.6)/.12)))
    m = mat(c)
    if paint:
        m = mat(c, .4); m = m.copy(); nt = m.node_tree; at_ = nt.nodes.new('ShaderNodeVertexColor'); at_.layer_name = 'c'; nt.links.new(at_.outputs[0], nt.nodes['Principled BSDF'].inputs['Base Color'])
    o = mesh('leaf', v, f, m)
    if paint:
        ca = o.data.color_attributes.new('c', 'FLOAT_COLOR', 'POINT'); base = lin(c)
        for k in range(len(v)):
            h, q = paint(k//(M+1)/N, 2*(k % (M+1))/M-1); h = lin(h); ca.data[k].color = [base[i]*(1-q)+h[i]*q for i in range(3)]+[1]
    s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = .05*W; s.offset = 0
    vm = mat(vein); t = .016*W+.006
    tube([P(u, 0, .02*W) for u in (.03, .25, .5, .75, .93)], t*1.35, vm, [1.3, 1.1, .9, .6, .3])
    for k in range(veins):
        u = .2+.62*k/max(1, veins-1)*.85
        for sg in (1, -1): tube([P(min(.96, u+.17*q), sg*.72*q, .03*W) for q in (0, .2, .4, .6, .8, 1)], t*.8, vm, [1, .95, .85, .7, .5, .3])
    if stem: tube([(at[0]-d[0]*stem*L, y, at[1]-d[1]*stem*L-.02), (at[0]-d[0]*stem*L*.4, y, at[1]-d[1]*stem*L*.4), P(.05, 0)], t*2.1, vm)
    return P
def sprout(x, z, h, s=1, y=0, stem=GL, c='#a5cf72'):
    m = mat(stem); tube([(x, y, z), (x-.03*s, y, z+h*.55), (x+.02*s, y, z+h)], .05*s, m, [1.2, 1, .9])
    leaf((x, z+h-.02), 38, .62*s, .36*s, c, '#7fb055', y=y-.02, veins=3, stem=0); leaf((x, z+h-.02), 152, .52*s, .32*s, c, '#7fb055', y=y-.02, veins=3, stem=0, bend=-.12)
def spray(x, z, s, top, low, trig, y=0):
    lathe([(0, 0), (.44*s, 0), (.52*s, .06*s), (.52*s, .62*s), (.46*s, .84*s), (.2*s, 1.0*s), (.17*s, 1.12*s), (0, 1.12*s)], mat(top), (x, y, z), cut=.5*s, m2=mat(low))
    lathe([(0, 0), (.24*s, 0), (.24*s, .17*s), (0, .17*s)], mat(trig), (x, y, z+1.02*s), k=2)
    H = [(-.24, 0), (.2, 0), (.24, .14), (.74, .2), (.8, .3), (.76, .44), (.1, .47), (-.34, .44), (-.52, .3), (-.42, .16)]
    shape([(a*s, b*s) for a, b in H], mat('#d5dadd'), .24*s, .07*s, y, at=(x, z+1.17*s), smooth=True)
    shape([(a*s, b*s) for a, b in [(.72, .22), (.9, .22), (.9, .42), (.72, .42)]], mat(trig), .24*s, .05*s, y, at=(x, z+1.17*s))
    tube([(x+.38*s, y, z+1.36*s), (x+.5*s, y, z+1.14*s), (x+.66*s, y, z+.94*s)], .06*s, mat(trig), [1.3, 1.1, .8])
def flower(x, z, r, y):
    for ring, n, rr, yy in ((0, 13, 1, 0), (1, 11, .74, -.09)):
        for i in range(n):
            a = 2*pi*(i+ring*.5)/n; ball((x+cos(a)*r*rr*.62, y+yy*r, z+sin(a)*r*rr*.62), r*rr*.4, mat('#fffdf6' if ring else '#f1ece0'), (1, .32, .36), (0, -a, 0), 24)
    ball((x, y-.13*r, z), r*.3, mat(GOLD, bump=.5), (1, .6, 1))

def beneficial():
    leaf((-1.0, -.95), 45, 2.75, 1.75, y=.25, stem=.1)
    r = .62; X, Z, Y = .02, -.02, -.32; a = radians(45); d = (cos(a), sin(a)); n = (-sin(a), cos(a)); blk = mat('#2c2a2b', .3); at = lambda u, v, y: (X+d[0]*u+n[0]*v, y, Z+d[1]*u+n[1]*v)
    for sg in (1, -1):
        for u in (-.28, .06, .38): tube([at(u, sg*.45, Y+.1), at(u+(.05 if u > 0 else -.05), sg*.74, Y), at(u+(.14 if u > 0 else -.14), sg*.86, Y+.12)], .055, blk)
        tube([at(.8, sg*.12, Y-.05), at(1.0, sg*.2, Y-.08), at(1.1, sg*.32, Y-.06)], .032, blk); ball(at(1.1, sg*.32, Y-.06), .06, blk)
    ball(at(.66, 0, Y), .33, blk, (.85, .85, 1.1), (0, -a, 0)); ball((X, Y, Z), r, mat(RED, .22), (1.08, .72, .98), (0, -a, 0))
    f = lambda u, v: Y-.72*r*math.sqrt(max(0, 1-(u/1.08/r)**2-(v/.98/r)**2))
    tube([at(u, 0, f(u, 0)+.012) for u in (-.6, -.3, 0, .3, .58)], .03, blk)
    for sg in (1, -1):
        for u, v, q in ((-.3, .26, .115), (.05, .37, .125), (.33, .2, .1)): ball(at(u, sg*v, f(u, v)+.02), q, blk, (1, .45, 1))
        ball(at(.76, sg*.15, Y-.23), .075, mat(WHITE), (1, .6, 1))
def pestSpruzit(): spray(-.12, -1.1, 1.36, '#dfe6d8', '#8fb86b', SAGED, .2); flower(.52, -.62, .62, -.62)
def ai():
    B = rrect(2.3, 1.7, .5); i = min(range(len(B)), key=lambda k: (B[k][0]+.62)**2+(B[k][1]+.85)**2)
    P = rrect(2.3, 1.7, .5, 10); left = [p for p in P]; j = 21
    P = left[:22] + left[22:33] + [(-.6, -.85), (-.72, -1.32), (-.05, -.85)] + left[33:]
    shape(P, mat(SAGED), .34, .13, .1, at=(-.08, 0)); leaf((-.76, -.54), 36, 1.5, .92, c='#f3ecd6', vein='#8fae78', y=-.24, stem=.12)
    star = []
    for k in range(4):
        a = pi/2*k; star += [(.52*cos(a), .52*sin(a)), (.15*cos(a+pi/4), .15*sin(a+pi/4))]
    shape(star, mat(GOLD, .25), .16, .07, -.34, at=(.98, .82)); 
def leafCheck():
    leaf((-1.05, -1.0), 50, 2.75, 1.85, edge='#efcb4a', y=.1, stem=.08)
    shape(circle(.56), mat(SAGED), .16, .08, -.42, at=(.62, -.62)); tube([(.36, -.62, -.62), (.55, -.62, -.82), (.9, -.62, -.4)], .085, mat(IV))
def compat():
    k = .27; hx, hz = .66, .98; arc = lambda cx, cz, a0, a1, n=26: [(cx+k*cos(radians(a0+(a1-a0)*i/n)), cz+k*sin(radians(a0+(a1-a0)*i/n))) for i in range(n+1)]
    L = [(-hx, -hz), (hx, -hz)]+arc(hx+.17, 0, 230, 490)+[(hx, hz)]+arc(0, hz-.14, 400, 140)+[(-hx, hz)]
    R = [(-hx, -hz)]+arc(0, -hz-.15, 140, 400)[::1]+[(hx, -hz), (hx, hz), (-hx, hz)]+arc(-hx+.17, 0, 130, -130)
    a = 12; D = hx+.02; r_ = radians(a)
    shape(L, mat(SAGE), .32, .07, 0, rot=a, at=(-D*cos(r_), -D*sin(r_))); shape(R, mat(IV), .32, .07, 0, rot=a, at=(D*cos(r_), D*sin(r_)))
def mildew():
    random.seed(5); C = [(.27, .4, .085), (.4, -.42, .1), (.56, .42, .095), (.63, -.3, .075), (.78, .2, .055), (.19, -.3, .045), (.42, .16, .035), (.8, -.35, .04), (.42, .62, .03), (.52, -.66, .03)]
    def powder(u, v):
        q = 0
        for i, (a, b, rr) in enumerate(C):
            x, y = u-a, (v-b)*.36; t = math.atan2(y, x); e = rr*(1+.08*sin(3*t+i)+.05*sin(5*t+2*i)); q = max(q, min(1, max(0, (e-math.hypot(x, y))/.028)))
        return '#fbfbf5', q*random.uniform(.82, 1)
    leaf((-1.0, -1.0), 47, 2.85, 1.95, y=0, stem=.1, paint=powder)
def knowledge():
    page = lambda s, g=0: [(s*x, z) for x, z in [(0, -.62-g), (.45, -.5-g), (.95, -.5-g), (1.28+g, -.6-g), (1.28+g, .72+g), (.95, .84+g), (.45, .82+g), (0, .66+g)]]
    for s in (1, -1):
        c = page(s, .1); shape(c, mat(SAGED), .12, .05, .2); shape(page(s), mat(IVD), .16, .05, .06); shape([(x*.985, z+.03) for x, z in page(s)], mat(IV), .16, .06, -.08)
    tube([(0, -.2, -.6), (0, -.2, .66)], .045, mat(IVD)); ln = mat('#c9b48c')
    for z in (.42, .16, -.1, -.34): tube([(-1.0, -.24, z+.02), (-.6, -.24, z+.04), (-.24, -.24, z-.04)], .035, ln)
    leaf((.3, -.32), 52, 1.05, .66, y=-.24, stem=.12)
def tutorials():
    shape(rrect(2.3, 1.45, .2), mat(IV), .3, .1, 0, at=(0, -.42)); st = mat('#4b555d')
    def bar(z, rot, ox):
        r = radians(rot); shape(rrect(2.3, .38, .1), mat(IV), .32, .07, -.02, rot=rot, at=(ox, z))
        for k in range(4):
            x = -.86+k*.56; shape([(-.2, -.19), (.08, -.19), (.24, .19), (-.04, .19)], st, .5, .02, -.03, rot=rot, at=(ox+x*cos(r), z+x*sin(r)))
    bar(.36, 0, 0); bar(.86, 13, -.03); ball((-1.0, -.24, .5), .09, mat(GREY, .3, .6))
    T = []; R = .52
    for k in range(3):
        a = radians(120*k); cx, cz = R*.72*cos(a), R*.72*sin(a); T += [(cx+.13*cos(a+radians(t)), cz+.13*sin(a+radians(t))) for t in range(-60, 61, 12)]
    shape(T, mat(SAGED), .2, .06, -.24, at=(-.05, -.5))
def dome():
    b = mat('#6b4a34'); shape(rrect(2.5, .52, .14), b, .9, .08, 0, at=(0, -.92)); shape(rrect(2.72, .2, .09), mat('#8a6246'), 1.06, .06, 0, at=(0, -.66)); 
    for x in (-.72, 0, .72): ball((x, 0, -.58), .3, mat(BRND, .8, bump=.6), (1.1, 1, .4))
    sprout(-.72, -.5, .5, .72); sprout(.02, -.5, .78, .86, -.05); sprout(.74, -.5, .46, .7)
    D = [(-1.16, -.55)] + [(-1.16+.55-.55*cos(radians(t)), .55+.55*sin(radians(t))) for t in range(0, 91, 9)] + [(1.16-.55+.55*sin(radians(t)), .55+.55*cos(radians(t))) for t in range(0, 91, 9)] + [(1.16, -.55)]
    shape(D, mat('#a9d3da', .1, alpha=.34), .8, .06, -.05)
    tube([(x, -.55, z) for x, z in D[::3]+[D[-1]]], .05, mat('#b4d6db', .15, alpha=.95)); tube([(-.86, -.62, .06), (-.82, -.62, .5), (-.6, -.62, .8)], .045, mat(WHITE, .2, alpha=.85)); ball((0, -.1, 1.16), .15, mat('#b4d6db', .2), (1.5, 1, .8))
def fertilizerPowder():
    lathe([(0, 0), (.78, 0), (.82, .05), (1.0, 1.5), (0, 1.5)], mat(IV), (0, 0, -1.2)); lathe([(.9, 0), (1.1, 0), (1.12, .22), (.94, .24), (.9, .1)], mat(SAGED), (0, 0, .16), k=2)
    ball((0, 0, .3), .92, mat('#cfe0a8', .85, bump=.5), (1, 1, .42)); 
    lathe([(0, 0), (.24, .02), (.29, .34), (.24, .34), (.2, .1), (0, .08)], mat(WOOD), (.16, -.5, .48), tilt=(radians(20), radians(-38), 0)); tube([(.36, -.5, .66), (.66, -.5, .96), (.95, -.45, 1.22)], .075, mat(WOOD), [1, 1, 1.25])
    shape(rrect(.98, .86, .14), mat('#e3edcd'), .04, .02, -.95, at=(0, -.6)); leaf((-.3, -.86), 48, .78, .46, y=-1.0, veins=3, stem=.1)
def mineralSalt():
    lathe([(0, 0), (.6, 0), (1.0, .32), (1.2, .85), (1.08, .87), (.85, .4), (0, .3)], mat(WOOD, .45), (0, 0, -1.0)); random.seed(9)
    ball((0, 0, -.22), 1.02, mat('#e6eff3', .5), (1, 1, .55)); top = lambda q: -.22+1.02*.55*math.sqrt(max(0, 1-(q/1.02)**2))
    for k in range(90):
        a = random.uniform(0, 2*pi); q = .93*math.sqrt(random.random()); w = random.uniform(.2, .34); bpy.ops.mesh.primitive_cube_add(size=w, location=(q*cos(a), q*sin(a), top(q)), rotation=[random.uniform(0, 3) for _ in range(3)])
        o = bpy.context.object; o.scale = (1, .8, 1.3); m = o.modifiers.new('b', 'BEVEL'); m.width = .04; m.segments = 2; o.data.materials.append(mat(random.choice(['#ffffff', '#f1f7fa', '#dbe9f0']), .15))
def rootBooster():
    lathe([(0, 0), (.52, 0), (.58, .06), (.58, 1.12), (.5, 1.34), (.25, 1.5), (.25, 1.62), (0, 1.62)], mat(SAGE), (-.5, .2, -1.1)); lathe([(0, 0), (.32, 0), (.33, .06), (.32, .4), (0, .42)], mat(SAGED), (-.5, .2, .46), k=2)
    shape(rrect(.8, .74, .1), mat(IV), .05, .02, -.38, at=(-.5, -.52)); tube([(-.5, -.44, -.3), (-.5, -.44, -.75)], .05, mat(WOODD)); [tube([(-.5, -.44, -.5), (-.5+s*.2, -.44, -.62), (-.5+s*.24, -.44, -.8)], .04, mat(WOODD)) for s in (1, -1)]
    x = .62; sprout(x, .02, .55, 1.05, -.5, G, '#8fc05f'); r = mat('#fbf1da', .5); ball((x, -.5, 0), .1, mat(GL))
    for dx, dz, w in ((-.52, -.72, .06), (-.26, -1.02, .075), (.02, -1.12, .085), (.3, -.98, .075), (.52, -.66, .06)):
        tube([(x, -.5, .02), (x+dx*.35, -.55, dz*.4), (x+dx*.95, -.55, dz*.72), (x+dx, -.5, dz)], w, r, [1.2, 1, .7, .3])
def plug():
    p = mat('#8a5a38', .95, bump=.9); lathe([(0, 0), (.62, 0), (.8, .1), (.9, .55), (.9, .82), (.8, .95), (.3, .96), (.16, .8), (0, .8)], p, (0, 0, -1.2)); random.seed(3)
    for k in range(46):
        a = random.uniform(pi, 2*pi); z = random.uniform(-1.05, -.4); q = .8+.1*min(1, (z+1.15)/.4); ball((q*cos(a), q*sin(a), z), random.uniform(.025, .045), mat(random.choice(['#a06d45', '#6b432a']), .9), (1.4, .6, .7), (0, random.uniform(0, 3), 0), 12)
    sprout(0, -.42, .72, 1.5, -.05, '#a9cf7a', '#97c766')
def syringe():
    objs = set(bpy.context.scene.objects); cl = mat('#dcebf0', .12, alpha=.42); g = mat(SAGED)
    lathe([(0, -.9), (.36, -.9), (.36, .72), (0, .72)], cl, k=1); lathe([(0, -.86), (.3, -.86), (.3, 0), (0, 0)], mat('#8cc6df', .2), k=1); lathe([(0, 0), (.32, 0), (.32, .2), (0, .2)], mat(DARK), k=1)
    lathe([(0, .2), (.11, .2), (.11, 1.2), (0, 1.2)], g, k=0); lathe([(0, 1.16), (.4, 1.16), (.4, 1.32), (0, 1.32)], g, k=2); shape(rrect(1.16, .17, .08), mat('#e8f0f2'), .5, .05, 0, at=(0, .74))
    lathe([(0, -1.2), (.12, -1.2), (.14, -1.0), (.36, -.88), (0, -.88)], mat('#e8f0f2'), k=1)
    for z in (-.6, -.3, 0, .3): tube([(-.3, -.33, z), (-.08, -.37, z)], .025, mat('#4b6672'))
    tube([(.25, -.3, -.7), (.25, -.3, .5)], .03, mat(WHITE, .2, alpha=.8))
    e = add(bpy.data.objects.new('e', None))
    for o in set(bpy.context.scene.objects)-objs-{e}: o.parent = e
    e.rotation_euler = (0, radians(40), 0); e.location = (.12, 0, .1); a = radians(40); p = (.12-1.18*sin(a), 0, .1-1.18*cos(a))
    tube([p, (p[0]-.16, 0, p[2]-.2), (p[0]+.12, 0, p[2]-.45), (p[0]+.75, 0, p[2]-.36), (p[0]+1.1, -.05, p[2]-.08), (p[0]+1.55, 0, p[2]-.14)], .085, mat('#b9cdd3', .25))
def tray():
    m = mat('#5d666e', .4); objs = set(bpy.context.scene.objects); w = rrect(2.7, 1.9, .3)
    shape(w, m, .1, .04, .22); shape(rrect(2.72, 1.92, .32), m, .42, .05, 0, holes=[rrect(2.4, 1.6, .22)[::-1]]); shape(rrect(2.94, 2.14, .4), mat('#77828b', .35), .07, .04, -.24, holes=[rrect(2.42, 1.62, .24)[::-1]])
    for z in (-.45, -.15, .15, .45): shape(rrect(1.9, .09, .04), mat('#7f8991'), .06, .02, .14, at=(0, z))
    e = add(bpy.data.objects.new('e', None))
    for o in set(bpy.context.scene.objects)-objs-{e}: o.parent = e
    e.rotation_euler = (radians(-46), 0, 0); 

def mushroom():
    """Buschel aus drei Pilzen auf einem Substratblock."""
    def cap(x, z, r, h, y, tone, gill):
        lathe([(0, 0), (r*.96, .02*h), (r*.99, .2*h), (r*.86, .58*h), (r*.52, .9*h), (0, h)], mat(tone, .34, bump=.25), (x, y, z), k=3)
        lathe([(0, 0), (r*.9, 0), (r*.6, -.1*h), (0, -.12*h)], mat(gill, .5), (x, y, z), k=2)
    def stem(x, z, h, w, y, lean=0):
        tube([(x, y, z), (x+lean*.4, y, z+h*.55), (x+lean, y, z+h)], w, mat(IV, .42, bump=.3), [1.25, 1, .88])
    stem(-.62, -1.08, 1.18, .19, -.1, .12); cap(-.5, .08, .86, .52, -.1, BRN, IVD)
    stem(.58, -1.1, .82, .16, .18, -.1); cap(.48, -.3, .62, .4, .18, '#9c6038', IVD)
    stem(.04, -1.12, .48, .12, -.34, .04); cap(.08, -.66, .36, .26, -.34, '#a9714a', IVD)
    shape(rrect(2.9, .46, .2), mat(WOODD, .55, bump=.6), .95, .12, 0, at=(0, -1.26), smooth=True)

def contam():
    """Substratblock mit grunem Schimmelfleck als Warnzeichen."""
    shape(rrect(2.5, 2.0, .36), mat(IV, .5, bump=.5), 1.0, .12, 0, at=(0, -.12), smooth=True)
    random.seed(7)
    for i in range(26):
        a = 2*pi*i/26; q = .18+.52*random.random()
        ball((-.52+cos(a)*q*1.25, -.6-.1*random.random(), .22+sin(a)*q*.85), .1+.11*random.random(), mat('#4f8f3b' if i % 3 else '#76b24a', .62), (1, .55, 1))
    ball((-.52, -.74, .22), .46, mat('#5d9c40', .6, bump=.9), (1.5, .45, 1.05))
    T = [(0, .92), (.92, -.68), (-.92, -.68)]
    shape([(x*.72+.86, y*.72-.52) for x, y in T], mat(YEL, .3), .3, .09, -.62, smooth=False)
    shape([(.1, .02), (.1, .42), (-.1, .42), (-.1, .02)], mat(DARK, .4), .34, .04, -.8, at=(.86, -.42))
    ball((.86, -.82, -.56), .12, mat(DARK, .4), (1, .45, 1))

ALL = [mushroom, contam, beneficial, pestSpruzit, ai, leafCheck, compat, mildew, knowledge, tutorials, dome, fertilizerPowder, mineralSalt, rootBooster, plug, syringe, tray]

def render(fn):
    global _m; _m = {}; bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; fn(); bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get()
    el = radians(9); up = Vector((0, sin(el), cos(el))); lo, hi = [9, 9], [-9, -9]
    for o in s.objects:
        if o.type not in ('MESH', 'CURVE'): continue
        ev = o.evaluated_get(dg); me = ev.to_mesh()
        for v in me.vertices:
            w = o.matrix_world @ v.co; q = (w.x, w.dot(up)); lo = [min(a, b) for a, b in zip(lo, q)]; hi = [max(a, b) for a, b in zip(hi, q)]
    cx, cz = (lo[0]+hi[0])/2, (lo[1]+hi[1])/2; cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = max(hi[0]-lo[0], hi[1]-lo[1])*1.03
    c = add(bpy.data.objects.new('c', cam)); c.rotation_euler = (pi/2-el, 0, 0); c.location = Vector((cx, 0, 0))+up*cz+Vector((0, -cos(el), sin(el)))*12; s.camera = c
    def area(loc, e, size, col=(1, 1, 1)):
        l = bpy.data.lights.new('a', 'AREA'); l.energy = e; l.size = size; l.color = col; o = add(bpy.data.objects.new('a', l)); o.location = loc; o.rotation_euler = (Vector((0, 0, 0))-Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    area((-4, -5, 6), 430, 3.5, (1, .97, .92)); area((5, -6, 1.5), 150, 5, (.94, .97, 1)); area((0, 3, 6), 200, 4)
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, .985, .96, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .62
    s.render.engine = 'CYCLES'; s.cycles.samples = SPP; s.cycles.use_denoising = True; s.cycles.max_bounces = 6; s.cycles.transparent_max_bounces = 24; s.render.film_transparent = True; s.view_settings.view_transform = 'Standard'
    s.render.resolution_x = s.render.resolution_y = RES; s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'; s.render.filepath = os.path.join(OUT, fn.__name__+'.png'); bpy.ops.render.render(write_still=True)
for fn in ALL:
    if not ONLY or fn.__name__ in ONLY: render(fn)
