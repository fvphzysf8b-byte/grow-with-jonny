/* The own pots in 3D, part 3: the picture. Draws the tent with its pots, plants, lamp and equipment, one pot is cut open.
   Gets plain values and draws them, it calculates nothing. three.js is loaded only when the page opens. Units: cm. */
const POT_THREE = 'assets/vendor/three.min.js';

const PotScene = (() => {
  const OPEN = 1.08;
  const TONES = {teal: 0x2aa198, indigo: 0x5b66c9, olive: 0x8a9a3c, steel: 0x4d86b5, brown: 0x9a7048};
  const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
  let T, G = null, loading = null;

  const load = () => window.THREE ? Promise.resolve() : loading ||= new Promise((done, fail) => {
    const script = document.createElement('script'); script.src = POT_THREE; script.onload = done;
    script.onerror = () => { loading = null; script.remove(); fail(new Error('3D-Bibliothek fehlt')); };
    document.head.append(script);
  });

  /* Coloring of the cut: dry to wet coco, salt from amber to pink and white, or where the roots drink. */
  const CUT_VERTEX = 'varying vec2 u,w;varying float d;uniform vec2 size;void main(){u=uv;w=abs(uv.y-.01)<.0001?position.xz:uv*size;vec4 p=modelViewMatrix*vec4(position,1.);d=-p.z;gl_Position=projectionMatrix*p;}';
  const CUT_FRAGMENT = `precision highp float;
uniform sampler2D field;uniform float view,time,flow,day;varying vec2 u,w;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fibre(vec2 p){float v=0.;for(int i=0;i<4;i++){float a=float(i)*.83+.3;mat2 m=mat2(cos(a),-sin(a),sin(a),cos(a));v=max(v,smoothstep(.70,.95,noise(m*p*vec2(.55,5.)+float(i)*17.)));}return v;}
vec3 salt(float e){vec3 a=vec3(.98,.66,.20),b=vec3(.90,.10,.36),c=vec3(1.,.84,.90);return e<4.5?mix(a,b,smoothstep(1.7,4.5,e)):mix(b,c,smoothstep(5.5,11.,e));}
void main(){
 vec4 f=texture2D(field,u);float wet=f.r,ec=f.g*f.g*20.;vec2 p=w+40.;
 float n=noise(p*1.6)*.5+noise(p*4.)*.5,fi=fibre(p*1.5),lump=noise(p*.55);
 vec3 dry=vec3(.66,.44,.27),damp=vec3(.24,.12,.07),c=mix(dry,damp,smoothstep(.2,.8,wet))*(.62+.35*n+.25*lump)+fi*vec3(.20,.14,.08);
 if(view<.5)c=mix(c,salt(ec)*(.66+.38*n+.12*lump),smoothstep(1.,2.8,ec)*.82);
 else if(view<1.5)c=mix(vec3(.95,.83,.64),vec3(.03,.30,.60),smoothstep(.2,.86,wet))*(.74+.32*n);
 else c=mix(vec3(.17,.10,.08),vec3(.56,.92,.34),pow(f.b,.7))*(.74+.36*n);
 float stream=smoothstep(.74,.98,noise(vec2(w.x*2.1+7.,w.y*.55-time*5.)))*flow;
 c+=stream*vec3(.35,.62,.85)*.75;
 float shine=smoothstep(.55,.9,wet)*smoothstep(.86,1.,noise(p*6.))*.35;
 gl_FragColor=vec4((c+shine)*(.80+.20*smoothstep(0.,.16,u.x))*(.42+.62*day),1.);
}`;

  const random = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const around = (r, y, a) => [r * Math.sin(a), y, r * Math.cos(a)];

  function init() {
    T = window.THREE;
    const canvas = document.createElement('canvas'); canvas.className = 'pot-canvas'; canvas.setAttribute('role', 'img');
    const renderer = new T.WebGLRenderer({canvas, antialias: true, alpha: true, powerPreference: 'high-performance'});
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap; renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(30, 1, 5, 2200), field = new Uint8Array(PotModel.N * 4), texture = new T.DataTexture(field, PotModel.NR, PotModel.NZ);
    texture.minFilter = texture.magFilter = T.LinearFilter;
    const cut = new T.ShaderMaterial({uniforms: {field: {value: texture}, view: {value: 0}, time: {value: 0}, flow: {value: 0}, day: {value: 1}, size: {value: new T.Vector2(12, 24)}}, vertexShader: CUT_VERTEX, fragmentShader: CUT_FRAGMENT, side: T.DoubleSide});
    const sky = new T.HemisphereLight(0xffffff, 0x8a7a68, 1), lamp = new T.DirectionalLight(0xfff0d8, 3), front = new T.DirectionalLight(0xffffff, .5);
    lamp.castShadow = true; lamp.shadow.mapSize.set(1024, 1024); lamp.shadow.bias = -.002; lamp.shadow.normalBias = .6;
    scene.add(sky, lamp, lamp.target, front);
    G = {canvas, renderer, scene, camera, field, texture, cut, sky, lamp, front, sway: {time: {value: 0}, droop: {value: 0}, burn: {value: 0}, wind: {value: 1}}, turn: .28, want: .28, tilt: .2, zoom: 1, near: 1, wantNear: 1, stageKey: '', last: 0};
    gestures(canvas);
    canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); G = null; });
  }

  /* Turn with one finger, zoom with two. Vertical swipes still scroll the page. */
  function gestures(canvas) {
    const touches = new Map(); let spread = 0;
    canvas.onpointerdown = event => { touches.set(event.pointerId, [event.clientX, event.clientY]); if (event.pointerType === 'mouse') canvas.setPointerCapture(event.pointerId); };
    canvas.onpointermove = event => {
      const before = touches.get(event.pointerId); if (!before || !G) return;
      touches.set(event.pointerId, [event.clientX, event.clientY]);
      const [a, b] = [...touches.values()];
      if (b) { const distance = Math.hypot(a[0] - b[0], a[1] - b[1]); if (spread) G.zoom = PotModel.clamp(G.zoom * distance / spread, .7, 2.2); spread = distance; }
      else G.want = PotModel.clamp(G.want + (event.clientX - before[0]) * .008, -1.25, 1.25);
    };
    canvas.onpointerup = canvas.onpointercancel = canvas.onpointerleave = event => { touches.delete(event.pointerId); spread = 0; };
    canvas.onwheel = event => { if (!event.ctrlKey || !G) return; event.preventDefault(); G.zoom = PotModel.clamp(G.zoom * Math.exp(-event.deltaY * .01), .7, 2.2); };
  }

  const solid = (color, more = {}) => new T.MeshStandardMaterial({color, roughness: .85, side: T.DoubleSide, ...more});
  function mesh(parent, geometry, material, [x, y, z] = [0, 0, 0], shadow = true) {
    const item = new T.Mesh(geometry, material); item.position.set(x, y, z); item.castShadow = item.receiveShadow = shadow; parent.add(item); return item;
  }

  /* Leaves move with the air, hang when the plant cannot drink and get brown tips from salt. All of it happens on the graphics card. */
  function alive(material, leaf) {
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, {time: G.sway.time, droop: G.sway.droop, burn: G.sway.burn, wind: G.sway.wind});
      shader.vertexShader = 'uniform float time,droop,wind;varying float tip;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        tip=${leaf ? 'length(position.xz)' : '0.'};vec3 root=(instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
        ${leaf ? 'transformed.y-=droop*tip*tip*1.1;transformed.y+=sin(time*1.7+root.x*.21+root.z*.17+tip*2.)*.035*wind*tip;' : ''}`)
        .replace('#include <project_vertex>', `vec4 mvPosition=vec4(transformed,1.);mvPosition=instanceMatrix*mvPosition;
        float high=max(0.,mvPosition.y-30.);mvPosition.x+=sin(time*1.1+root.x*.05+root.z*.07)*high*.012*wind;mvPosition.z+=cos(time*.9+root.x*.06)*high*.008*wind;
        mvPosition=modelViewMatrix*mvPosition;gl_Position=projectionMatrix*mvPosition;`);
      shader.fragmentShader = 'uniform float burn;varying float tip;\n' + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        ${leaf ? 'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.22,.06),burn*smoothstep(1.-burn*.75,1.05-burn*.35,tip));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.55,.52,.12),burn*.35);' : ''}`);
    };
    return material;
  }

  /* One hand-shaped leaf with seven fingers, length 1. */
  function leafShape() {
    const at = [], color = [], index = [];
    [[0, 1], [.55, .88], [-.55, .88], [1.1, .66], [-1.1, .66], [1.75, .38], [-1.75, .38]].forEach(([angle, length]) => {
      const from = at.length / 3, parts = 7;
      for (let i = 0; i <= parts; i++) {
        const t = i / parts, width = Math.pow(Math.sin(Math.PI * Math.pow(t, .82)), .9) * .105 * length * (i % 2 ? 1.12 : .92), r = t * length, y = .1 * Math.sin(t * 2.4) - .24 * t * t;
        for (const side of [-1, 0, 1]) {
          const x = side * width, tone = side ? .8 + .1 * t : 1.12;
          at.push(Math.sin(angle) * r + Math.cos(angle) * x, y + Math.abs(side) * width * .35, Math.cos(angle) * r - Math.sin(angle) * x); color.push(tone, tone, tone);
        }
        if (i < parts) for (const k of [0, 1]) { const o = from + 3 * i + k; index.push(o, o + 3, o + 1, o + 1, o + 3, o + 4); }
      }
    });
    const shape = new T.BufferGeometry();
    shape.setAttribute('position', new T.Float32BufferAttribute(at, 3)); shape.setAttribute('color', new T.Float32BufferAttribute(color, 3)); shape.setIndex(index); shape.computeVertexNormals();
    return shape;
  }
  /* One bud: a tapered body of small bumps. */
  function budShape() {
    const shape = new T.IcosahedronGeometry(1, 3), at = shape.attributes.position, colors = [];
    for (let i = 0; i < at.count; i++) {
      const x = at.getX(i), y = at.getY(i), z = at.getZ(i), bump = Math.sin(x * 9 + y * 5) * Math.sin(y * 11 + z * 3) * Math.sin(z * 9 - x * 4), r = 1 + .2 * bump, taper = 1 - .38 * Math.max(0, y);
      at.setXYZ(i, x * r * taper * .62, y * r * 1.25, z * r * taper * .62);
      const hair = bump > .32 ? 1 : 0; colors.push(.72 + .5 * hair, .92 - .28 * hair, .6 - .3 * hair);
    }
    shape.setAttribute('color', new T.Float32BufferAttribute(colors, 3)); shape.computeVertexNormals();
    return shape;
  }

  /* A bushy plant as a list of stems, leaves and buds. size: 0 to 1, flower: day of flowering. */
  function growPlant(seed, size, flower, reach) {
    const next = random(seed), stems = [], leaves = [], buds = [], height = 16 + 74 * size + Math.min(18, flower * .6), wide = Math.min(reach, 9 + 34 * size), count = Math.round(4 + 7 * size);
    const ripe = PotModel.clamp((flower - 6) / 45);
    stems.push([[0, 0, 0], [0, height * .92, 0], 1 + size * .2]);
    for (let i = 0; i < count; i++) {
      const f = (i + .6) / count, angle = i * 2.4 + next() * .5, foot = [0, height * (.12 + .5 * f), 0], out = wide * (1 - .55 * f) * (.85 + .3 * next());
      const top = [Math.sin(angle) * out, Math.min(height, foot[1] + height * (.42 + .16 * next())), Math.cos(angle) * out], bend = [top[0] * .7, foot[1] + (top[1] - foot[1]) * .32, top[2] * .7];
      stems.push([foot, bend, .55 + size * .2], [bend, top, .4 + size * .15]);
      for (let k = 0; k < 3 + Math.round(3 * size); k++) { const s = (k + 1) / (4 + 3 * size), at = bend.map((v, n) => v + (top[n] - v) * s); leaves.push([at, angle + (k % 2 ? 1.2 : -1.2) + next() - .5, .15 + .5 * next(), (11 + 9 * size) * (1.1 - .45 * s) * (.8 + .4 * next())]); }
      for (let k = 0; k < 3; k++) leaves.push([top, angle + k * 2.1, -.2 + .2 * next(), (6 + 5 * size) * (.8 + .3 * next())]);
      if (ripe > 0) for (let k = 0; k < 3; k++) { const at = top.map((v, n) => v + (bend[n] - v) * k * .24); buds.push([[at[0], at[1] + 1, at[2]], next() * 6, (1.4 + 4.4 * ripe) * (1 - k * .22)]); }
    }
    for (let k = 0; k < 5 + 5 * size; k++) { const f = k / (5 + 5 * size); leaves.push([[0, height * (.22 + .72 * f), 0], k * 2.4, .1 + .4 * f, (12 + 10 * size) * (1.1 - .6 * f)]); }
    if (ripe > 0) for (let k = 0; k < 5; k++) buds.push([[0, height * (.95 - k * .07), 0], k, (1.8 + 5.4 * ripe) * (1 - k * .14)]);
    return {stems, leaves, buds, height};
  }

  function dispose(root) { root.traverse(item => { item.geometry?.dispose(); if (item.material && item.material !== G.cut) [].concat(item.material).forEach(material => { material.map?.dispose(); material.dispose(); }); }); }

  /* Tent, pots and equipment. Rebuilt only when one of them changes. */
  function build(data, nodes) {
    const key = JSON.stringify([data.env, data.plant, data.liters, data.plants.map(plant => plant.pot), data.tent, data.gear, data.lamps, data.door, data.tone, data.flowerDay > 0, Math.round(data.flowerDay / 4), data.days[Math.floor(data.now / 24)]?.canopy]);
    if (key === G.stageKey) return;
    G.stageKey = key;
    if (G.root) { G.scene.remove(G.root); dispose(G.root); }
    const root = G.root = new T.Group(); G.scene.add(root);
    const {width: W, depth: D, height: H} = data.tent, tone = TONES[data.tone] || TONES.steel, {R, H: P} = PotModel.potSize(data.liters), next = random(11);
    G.size = {W, D, H, R, P}; G.cut.uniforms.size.value.set(R, P);

    /* Silver lining with a soft crumple, black poles, colored edge of the tent. */
    const crumple = new Uint8Array(64 * 64 * 4).map((_, i) => i % 4 === 3 ? 255 : 205 + Math.floor(50 * Math.abs(Math.sin((i >> 2) % 64 * .8 + Math.sin((i >> 8) * .9) * 2))));
    const foil = new T.DataTexture(crumple, 64, 64); foil.wrapS = foil.wrapT = T.RepeatWrapping; foil.repeat.set(5, 4); foil.minFilter = foil.magFilter = T.LinearFilter; foil.needsUpdate = true;
    const lining = solid(0xdfe3e6, {map: foil, roughness: .5, metalness: .25}), pole = solid(0x23262a, {roughness: .4, metalness: .5}), trim = solid(tone, {roughness: .6});
    G.shell = new T.Group(); root.add(G.shell);
    mesh(G.shell, new T.PlaneGeometry(W, H), lining, [0, H / 2, -D / 2]);
    for (const side of [-1, 1]) mesh(G.shell, new T.PlaneGeometry(D, H), lining, [side * W / 2, H / 2, 0]).rotation.y = -side * Math.PI / 2;
    mesh(G.shell, new T.BoxGeometry(W + 6, 5, D + 6), trim, [0, -5.5, 0]);
    mesh(root, new T.PlaneGeometry(W, D), solid(0x34373b, {roughness: .55}), [0, -2.6, 0]).rotation.x = -Math.PI / 2;
    for (const x of [-1, 1]) for (const z of [-1, 1]) mesh(G.shell, new T.CylinderGeometry(1.4, 1.4, H, 10), pole, [x * W / 2, H / 2, z * D / 2]);
    for (const z of [-1, 1]) mesh(G.shell, new T.CylinderGeometry(1.4, 1.4, W, 10), pole, [0, H, z * D / 2]).rotation.z = Math.PI / 2;
    for (const x of [-1, 1]) mesh(G.shell, new T.CylinderGeometry(1.4, 1.4, D, 10), pole, [x * W / 2, H, 0]).rotation.x = Math.PI / 2;

    /* Places of the pots. The chosen one stands in the middle of the front row. */
    const count = data.plants.length, columns = Math.min(count, Math.max(1, Math.round(Math.sqrt(count * W / D)))), rows = Math.ceil(count / columns), places = [];
    for (let i = 0; i < count; i++) { const row = Math.floor(i / columns), inRow = Math.min(columns, count - row * columns); places.push([(i % columns + .5 - inRow / 2) * W / columns, 0, D / 2 - (row + .5) * D / rows]); }
    const middle = Math.floor(Math.min(columns, count) / 2), chosen = Math.max(0, data.plants.findIndex(plant => plant.id === data.plant)), order = data.plants.map((_, i) => i).filter(i => i !== chosen); order.splice(middle, 0, chosen);
    const spot = places[middle];
    G.spot = spot;

    const pot = G.pot = new T.Group(); pot.position.set(...spot); root.add(pot);
    const fabric = solid(0x2a2b2f, {roughness: .42}), seam = solid(0x1d1e21, {roughness: .35}), span = 2 * Math.PI - 2 * OPEN;
    const face = (at, uv, index) => { const shape = new T.BufferGeometry(); shape.setAttribute('position', new T.Float32BufferAttribute(at, 3)); shape.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); shape.setIndex(index); const item = new T.Mesh(shape, G.cut); pot.add(item); };
    for (const a of [-OPEN, OPEN]) face([...around(0, P, a), ...around(R, P, a), ...around(R, 0, a), ...around(0, 0, a)], [0, 0, 1, 0, 1, 1, 0, 1], [0, 1, 2, 0, 2, 3]);
    const at = [], uv = [], index = [];
    for (let i = 0; i <= 40; i++) { const a = OPEN + span * i / 40; at.push(...around(0, P, a), ...around(R, P, a)); uv.push(0, .01, 1, .01); if (i < 40) index.push(2 * i, 2 * i + 1, 2 * i + 3, 2 * i, 2 * i + 3, 2 * i + 2); }
    face(at, uv, index);
    mesh(pot, new T.CylinderGeometry(R * 1.05, R * 1.02, P * 1.08, 56, 1, true, OPEN, span), fabric, [0, P * .53, 0]);
    mesh(pot, new T.TorusGeometry(R * 1.05, R * .035, 8, 56, span).rotateX(-Math.PI / 2).rotateY(OPEN - Math.PI / 2), seam, [0, P * 1.07, 0]);
    mesh(pot, new T.CylinderGeometry(R * 1.02, R * 1.02, P * .025, 56), fabric, [0, -P * .013, 0]);

    /* The other pots stay closed. */
    const others = order.map((id, place) => [data.plants[id], places[place]]).filter((_, place) => place !== middle), dirt = solid(0x5a3a24, {roughness: 1});
    G.others = new T.Group(); root.add(G.others);
    for (const [plant, [x, , z]] of others) {
      const {R: r, H: h} = PotModel.potSize(plant.pot || data.liters);
      mesh(G.others, new T.CylinderGeometry(r * 1.05, r * 1.02, h * 1.08, 28, 1, true), fabric, [x, h * .53, z]); mesh(G.others, new T.CircleGeometry(r * 1.03, 28).rotateX(-Math.PI / 2), dirt, [x, h, z]);
      mesh(G.others, new T.TorusGeometry(r * 1.05, r * .035, 6, 28).rotateX(-Math.PI / 2), seam, [x, h * 1.07, z]);
    }

    /* Saucer with the drain water. */
    mesh(pot, new T.CylinderGeometry(R * 1.42, R * 1.3, 2.6, 56, 1, true), solid(0x17181a, {roughness: .5}), [0, -1.3, 0]);
    G.pool = mesh(pot, new T.CircleGeometry(R * 1.36, 56).rotateX(-Math.PI / 2), solid(0xc98a5c, {roughness: .12, metalness: .1, transparent: true, opacity: .85}), [0, -1.5, 0]);

    /* Roots as thin cylinders, only those in the cut. */
    const seen = nodes.filter((o, n) => n && Math.abs(Math.atan2(o.x, o.z)) < OPEN + .08), dummy = new T.Object3D(), up = new T.Vector3(0, 1, 0), v = new T.Vector3();
    G.seen = seen; G.roots = new T.InstancedMesh(new T.CylinderGeometry(1, 1, 1, 6, 1), solid(0xffffff, {roughness: .55}), seen.length); G.roots.castShadow = true;
    seen.forEach((o, i) => {
      const q = nodes[o.up]; v.set(o.x - q.x, q.y - o.y, o.z - q.z); const l = v.length(), thick = R * .0052 * Math.min(9, o.r);
      dummy.position.set((o.x + q.x) / 2, P - (o.y + q.y) / 2, (o.z + q.z) / 2); dummy.quaternion.setFromUnitVectors(up, v.normalize()); dummy.scale.set(thick, l * 1.1, thick); dummy.updateMatrix();
      G.roots.setMatrixAt(i, dummy.matrix); G.roots.setColorAt(i, new T.Color(1, 1, 1));
    });
    pot.add(G.roots);

    /* Salt crystals on the cut, the surface and the rim. They grow with the EC at their place. */
    G.crystals = Array.from({length: 420}, (_, i) => {
      const kind = i % 7 < 4 ? 'cut' : i % 7 < 6 ? 'top' : 'rim', r = kind === 'rim' ? 1 : .08 + .9 * Math.sqrt(next()), z = kind === 'cut' ? Math.pow(next(), 1.4) : 0, a = kind === 'cut' ? (i % 2 ? OPEN - .02 : .02 - OPEN) : OPEN + .05 + (span - .1) * next();
      const place = kind === 'rim' ? around(R * 1.07, P * (.72 + .36 * next()), a) : around(R * r, P * (1 - z), a);
      return {cell: Math.min(PotModel.NZ - 1, Math.floor(z * PotModel.NZ)) * PotModel.NR + Math.min(PotModel.NR - 1, Math.floor(r * PotModel.NR)), place, turn: [next() * 6, next() * 6, next() * 6], big: .5 + next(), level: 2.6 + 4.5 * next()};
    });
    G.salt = new T.InstancedMesh(new T.OctahedronGeometry(1), new T.MeshPhysicalMaterial({color: 0xffffff, roughness: .15, clearcoat: 1, emissive: 0x6a4a55, emissiveIntensity: .35}), G.crystals.length); pot.add(G.salt);

    /* Plants: three shapes shared by all pots. */
    const age = data.days[Math.max(0, Math.floor(data.now / 24))], size = data.phase === 'flower' ? 1 : PotModel.clamp(age.canopy * 1.9, .12, .8), reach = Math.sqrt(data.share) * 50;
    const kinds = [3, 17, 29].map(seed => growPlant(seed, size, data.phase === 'flower' ? data.flowerDay : 0, Math.max(14, reach)));
    const all = order.map((id, place) => ({at: places[place], kind: kinds[place === middle ? 0 : place % 3], turn: place * 1.9, base: PotModel.potSize(place === middle ? data.liters : data.plants[id].pot || data.liters).H}));
    const total = name => all.reduce((sum, plant) => sum + plant.kind[name].length, 0);
    const leaf = new T.InstancedMesh(leafShape(), alive(solid(0xffffff, {roughness: .5, vertexColors: true}), true), total('leaves')), stem = new T.InstancedMesh(new T.CylinderGeometry(.6, 1, 1, 7), alive(solid(0x6f9a4a), false), total('stems'));
    const bud = total('buds') ? new T.InstancedMesh(budShape(), alive(solid(0xffffff, {roughness: .75, vertexColors: true}), false), total('buds')) : null, counts = {leaves: 0, stems: 0, buds: 0}, color = new T.Color();
    for (const plant of all) {
      const group = new T.Matrix4().makeRotationY(plant.turn).setPosition(plant.at[0], plant.base, plant.at[2]), put = (list, item, tint) => { dummy.updateMatrix(); list.setMatrixAt(item, dummy.matrix.premultiply(group)); if (tint) list.setColorAt(item, tint); };
      for (const [place, turn, tilt, scale] of plant.kind.leaves) { dummy.position.set(...place); dummy.rotation.set(tilt, turn, 0, 'YXZ'); dummy.scale.setScalar(scale); put(leaf, counts.leaves++, color.setHSL(.29 + next() * .035, .5 + next() * .12, .25 + next() * .09)); }
      for (const [a, b, thick] of plant.kind.stems) { v.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const l = v.length(); dummy.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); dummy.quaternion.setFromUnitVectors(up, v.normalize()); dummy.scale.set(thick, l, thick); put(stem, counts.stems++); }
      for (const [place, turn, scale] of plant.kind.buds) { dummy.position.set(...place); dummy.rotation.set(0, turn, 0); dummy.scale.setScalar(scale); put(bud, counts.buds++, color.setHSL(.25 - .05 * PotModel.clamp(data.flowerDay / 60), .4, .52 + next() * .1)); }
    }
    for (const item of [leaf, stem, bud]) if (item) { item.castShadow = item.receiveShadow = true; item.frustumCulled = false; root.add(item); }
    const tall = G.tall = Math.max(...all.map(plant => plant.base + plant.kind.height));

    /* Lamps: frames with light bars above the canopy, each at its place, with soft light below. */
    const high = Math.min(H - 14, tall + 34); G.lamps = [];
    for (const {x: left, z: front, w: lw, d: ld, level} of data.lamps) {
      const lamp = new T.Group(), bars = Math.max(2, Math.round(lw / 18)), glow = new T.MeshStandardMaterial({color: 0xfff6e2, emissive: 0xffdf9e, emissiveIntensity: 3}); lamp.position.set(left, high, front); root.add(lamp);
      for (let i = 0; i < bars; i++) { const x = (i + .5 - bars / 2) * lw / bars; mesh(lamp, new T.BoxGeometry(5, 3, ld), solid(0xd6d9dc, {metalness: .6, roughness: .35}), [x, 0, 0], false); mesh(lamp, new T.BoxGeometry(3.4, .8, ld * .97), glow, [x, -1.8, 0], false); }
      for (const z of [-1, 1]) mesh(lamp, new T.BoxGeometry(lw, 2.4, 4), solid(0x8d9296, {metalness: .6, roughness: .4}), [0, 2.4, z * ld * .3], false);
      for (const x of [-1, 1]) mesh(lamp, new T.CylinderGeometry(.35, .35, H - high, 5), pole, [x * lw * .4, (H - high) / 2, 0], false);
      const beam = mesh(root, new T.CylinderGeometry(Math.SQRT1_2, Math.SQRT1_2, 1, 4, 1, true).rotateY(Math.PI / 4), new T.ShaderMaterial({transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: {power: {value: 0}}, vertexShader: 'varying float h;void main(){h=position.y+.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform float power;varying float h;void main(){gl_FragColor=vec4(1.,.86,.58,h*h*.16*power);}'}), [left, high * .5, front], false);
      beam.scale.set(lw, high, ld); G.lamps.push({glow, beam, level});
    }

    /* The entrance: zipped open, the flap is rolled up. Only in the view of the whole tent. */
    const entrance = G.door = new T.Group(), {x: doorway, w: opening} = data.door, top = H * .84, zip = solid(0xd9483b, {roughness: .5}); entrance.position.set(doorway, 0, D / 2 + 1); root.add(entrance);
    for (const side of [-1, 1]) mesh(entrance, new T.BoxGeometry(1.8, top, 1), zip, [side * opening / 2, top / 2 - 3, 0], false);
    mesh(entrance, new T.CylinderGeometry(4, 4, opening + 4, 18), solid(0x24272b, {roughness: .8}), [0, top, 0], false).rotation.z = Math.PI / 2;
    for (const side of [-.3, .3]) mesh(entrance, new T.CylinderGeometry(4.3, 4.3, 3, 18), trim, [side * opening, top, 0], false).rotation.z = Math.PI / 2;
    mesh(entrance, new T.BoxGeometry(opening, 1.6, 5), zip, [0, -2.4, 3], false);

    gear(data, root, {W, D, H, tall, high});

    const round = material => { material.onBeforeCompile = shader => { shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a*=smoothstep(.5,.15,length(gl_PointCoord-.5));'); }; return material; };
    const points = (number, tint, large) => { const shape = new T.BufferGeometry(); shape.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(number * 3).fill(-9999), 3)); const item = new T.Points(shape, round(new T.PointsMaterial({color: tint, size: large, transparent: true, opacity: .9, depthWrite: false}))); item.frustumCulled = false; root.add(item); return item; };
    G.rain = points(150, 0xbfe6ff, 1.7); G.drip = points(26, 0xd58a55, 1.3); G.air = points(data.gear.includes('circ') ? 70 : 0, 0xffffff, 1.1); G.air.material.opacity = .28; G.mist = points(data.gear.includes('hum') ? 60 : 0, 0xe6f4ff, 3); G.mist.material.opacity = .22;
    const center = data.lamps.reduce((sum, lamp) => sum + lamp.x, 0) / data.lamps.length; G.lamp.position.set(center + W * .12, high + 60, D * .35); G.lamp.target.position.set(center * .5, 0, 0);
    Object.assign(G.lamp.shadow.camera, {left: -W * .6, right: W * .6, top: D, bottom: -D, near: 10, far: H + 160}); G.lamp.shadow.camera.updateProjectionMatrix();
    G.front.position.set(W * .3, H * .7, D * 3); G.sway.wind.value = data.gear.includes('circ') ? 1.7 : .7;
  }

  /* The equipment entered for this tent, where it usually hangs or stands. */
  function gear(data, root, {W, D, H, tall}) {
    const has = type => data.gear.includes(type), dark = solid(0x2b2e33, {roughness: .5}), light = solid(0xe8eaec, {roughness: .5}), metal = solid(0xa9afb4, {metalness: .7, roughness: .35});
    G.blades = [];
    if (has('fan') || has('filter')) {
      const duct = new T.Group(); duct.position.set(0, H - 13, -D * .3); root.add(duct);
      if (has('filter')) { const filter = mesh(duct, new T.CylinderGeometry(9, 9, W * .3, 28), solid(0x6d7378, {roughness: .7, metalness: .35}), [-W * .16, 0, 0], false); filter.rotation.z = Math.PI / 2; for (const x of [-.31, -.01]) mesh(duct, new T.CylinderGeometry(9.6, 9.6, 3, 28), metal, [W * x, 0, 0], false).rotation.z = Math.PI / 2; }
      const x = W * .1; mesh(duct, new T.CylinderGeometry(8, 8, 17, 28), dark, [x, 0, 0], false).rotation.z = Math.PI / 2;
      mesh(duct, new T.CylinderGeometry(6.2, 6.2, W * .5 - x - 8, 20), solid(0xc9cdd1, {metalness: .75, roughness: .4}), [(W * .5 + x + 8) / 2, 0, 0], false).rotation.z = Math.PI / 2;
    }
    if (has('circ')) {
      const fan = new T.Group(); fan.position.set(-W * .5 + 14, Math.min(H - 40, tall + 8), D * .28); fan.rotation.y = 1.15; root.add(fan);
      mesh(fan, new T.TorusGeometry(12, .9, 8, 32), dark, [0, 0, 0], false); mesh(fan, new T.TorusGeometry(7, .4, 6, 28), dark, [0, 0, 1], false); mesh(fan, new T.CylinderGeometry(3.6, 4.2, 9, 18).rotateX(Math.PI / 2), dark, [0, 0, -4], false);
      const blades = new T.Group(); for (let i = 0; i < 3; i++) { const blade = mesh(blades, new T.PlaneGeometry(5, 9).translate(0, 6, 0), solid(TONES[data.tone] || TONES.steel, {roughness: .4}), [0, 0, 0], false); blade.rotation.set(0, .5, i * 2.094, 'ZYX'); }
      fan.add(blades); G.blades.push(blades); G.fan = fan;
    }
    if (has('hum')) { const box = new T.Group(); box.position.set(W * .5 - 17, 0, D * .5 - 14); root.add(box); mesh(box, new T.CylinderGeometry(8, 9, 24, 28), light, [0, 10, 0]); mesh(box, new T.CylinderGeometry(7.6, 8.4, 10, 28), solid(0x74b9e8, {transparent: true, opacity: .7, roughness: .15}), [0, 25, 0]); mesh(box, new T.CylinderGeometry(2, 3, 4, 16), dark, [0, 32, 0]); G.humidifier = [box.position.x, 34, box.position.z]; }
    if (has('dehum') || has('ac')) { mesh(root, new T.BoxGeometry(24, 38, 18), light, [-W * .5 + 16, 17, -D * .5 + 13]); for (let i = 0; i < 5; i++) mesh(root, new T.BoxGeometry(18, 1, .6), dark, [-W * .5 + 16, 24 + i * 2.4, -D * .5 + 22.2], false); }
    if (has('heat')) { mesh(root, new T.BoxGeometry(18, 22, 10), dark, [W * .5 - 14, 9, -D * .5 + 10]); for (let i = 0; i < 4; i++) mesh(root, new T.BoxGeometry(13, 1, .6), new T.MeshStandardMaterial({color: 0xff7a3c, emissive: 0xff5a1c, emissiveIntensity: 1.6}), [W * .5 - 14, 4 + i * 3.6, -D * .5 + 15.3], false); }
    if (has('ctrl')) mesh(root, new T.BoxGeometry(9, 13, 2.5), dark, [W * .5 - 3, H * .55, D * .1]).rotation.y = Math.PI / 2;
  }

  /* Values of one moment: two neighboring pictures of the calculation, blended. */
  function show({a, b, mix = 0}, {view, light, power, burn}) {
    const {N} = PotModel, field = G.field, blend = (key, k) => a[key][k] + (b[key][k] - a[key][k]) * mix;
    let most = 1e-9; for (let k = 0; k < N; k++) most = Math.max(most, blend('up', k));
    for (let k = 0; k < N; k++) { field[4 * k] = blend('wet', k) * 255; field[4 * k + 1] = Math.min(255, Math.sqrt(blend('ec', k) / 20) * 255); field[4 * k + 2] = blend('up', k) / most * 255; field[4 * k + 3] = 255; }
    G.texture.needsUpdate = true; G.cut.uniforms.view.value = view;
    const color = new T.Color(), good = new T.Color(0xfff0d2), bad = new T.Color(0x7d421e), {R, P} = G.size, {NR, NZ, clamp} = PotModel, dummy = new T.Object3D();
    G.seen.forEach((o, i) => { const k = Math.min(NZ - 1, Math.floor(o.y / P * NZ)) * NR + Math.min(NR - 1, Math.floor(Math.hypot(o.x, o.z) / R * NR)); G.roots.setColorAt(i, color.lerpColors(good, bad, clamp((blend('ec', k) - 3) / 4))); });
    G.roots.instanceColor.needsUpdate = true;
    G.crystals.forEach((crystal, i) => { const grown = view ? 0 : clamp((blend('ec', crystal.cell) - crystal.level) / 2.5), s = R * .024 * crystal.big * grown; dummy.position.set(...crystal.place); dummy.rotation.set(...crystal.turn); dummy.scale.set(s, s * 1.5, s); dummy.updateMatrix(); G.salt.setMatrixAt(i, dummy.matrix); });
    G.salt.instanceMatrix.needsUpdate = true;
    G.pool.material.color.setHSL(.09 - .11 * clamp((b.bottom / 1000 - 1.5) / 3) + (b.bottom > 3200 ? 1 : 0), .6, .5);
    G.state = {light, power, burn, droop: clamp((1 - (a.ratio + (b.ratio - a.ratio) * mix)) * .9), pour: a.pour || b.pour && mix > .5, drain: a.drain + (b.drain - a.drain) * mix};
  }

  const follow = (from, to, dt, speed) => from + (to - from) * Math.min(1, dt * speed);
  function draw(now) {
    if (!G?.root || !G.state) return;
    const dt = Math.min(.1, (now - G.last) / 1000) || .016, time = now / 1000, still = calm(), {W, D, H, R, P} = G.size, state = G.state, day = G.day = follow(G.day ?? +state.light, state.light ? 1 : 0, dt, 2.5);
    G.last = now; G.sway.time.value = still ? 0 : time; G.sway.droop.value = follow(G.sway.droop.value, state.droop, dt, 3); G.sway.burn.value = follow(G.sway.burn.value, state.burn, dt, 3);
    G.lamp.intensity = day * (1.7 + 1.9 * state.power); G.sky.intensity = .42 + 1.05 * day; G.sky.color.setHSL(.6, .35 * (1 - day), .9); G.front.intensity = .25 + .55 * day;
    for (const {glow, beam, level} of G.lamps) { glow.emissiveIntensity = day * (1 + 3 * state.power) * level; beam.material.uniforms.power.value = day * (.4 + .8 * state.power) * level; } G.cut.uniforms.day.value = .35 + .65 * day;
    G.cut.uniforms.time.value = still ? 0 : time; const pouring = follow(G.pouring || 0, state.pour ? 1 : 0, dt, 6), dripping = PotModel.clamp(state.drain / 900); G.pouring = pouring; G.cut.uniforms.flow.value = Math.max(pouring, Math.min(.7, dripping));
    G.pool.scale.setScalar(.35 + .65 * follow(G.pooled || 0, dripping > .02 ? 1 : 0, dt, 1.2)); G.pooled = follow(G.pooled || 0, dripping > .02 ? 1 : 0, dt, 1.2); G.pool.visible = G.pooled > .04;
    for (const blades of G.blades) blades.rotation.z = still ? 0 : time * 14;
    const [sx, , sz] = G.spot, move = (points, place) => { const at = points.geometry.attributes.position; for (let i = 0; i < at.count; i++) at.setXYZ(i, ...(place(i, at.count) || [0, -9999, 0])); at.needsUpdate = true; };
    move(G.rain, (i, n) => { if (pouring < .3) return null; const q = (time * 1.7 + i * .7549) % 1, a = i * 2.4, r = R * .92 * Math.sqrt(i / n); return [sx + r * Math.sin(a), P + R * 1.5 * (1 - q * q), sz + r * Math.cos(a)]; });
    move(G.drip, i => { if (dripping < .02) return null; const q = (time * 2 + i * .7549) % 1, a = i * 2.4; return [sx + R * 1.06 * Math.sin(a), 1.5 - 3 * q * q, sz + R * 1.06 * Math.cos(a)]; });
    if (G.air.geometry.attributes.position.count && !still) move(G.air, i => { const q = (time * .22 + i * .618) % 1, lane = Math.sin(i * 12.9) * 26; return [-W * .5 + 16 + q * W * .94, G.fan.position.y - 6 - q * 16 + Math.sin(i * 7 + q * 9) * 7, D * .28 - q * D * .42 + lane * q]; });
    if (G.mist.geometry.attributes.position.count && !still) move(G.mist, i => { const q = (time * .16 + i * .618) % 1; return [G.humidifier[0] + Math.sin(i * 5 + q * 4) * 16 * q, G.humidifier[1] + q * 46, G.humidifier[2] + Math.cos(i * 3 + q * 3) * 13 * q]; });

    /* Two views: into the pot, or the whole tent. */
    G.near = follow(G.near, G.wantNear, dt, 4); G.door.visible = G.near < .6; G.turn = follow(G.turn, G.want, dt, 9);
    const n = G.near * G.near * (3 - 2 * G.near), aspect = G.camera.aspect, tan = Math.tan(G.camera.fov * Math.PI / 360), fit = (wide, tall) => Math.max(tall / 2, wide / 2 / aspect) / tan;
    const potTall = P * 1.5 + Math.min(34, G.tall - P) , close = fit(R * 3.3, potTall) * 1.04, far = fit(W * 1.12, H * 1.32) + D * .45, lerp = (x, y) => x + (y - x) * n;
    const target = [lerp(0, sx), lerp(H * .4, P * .28 + Math.min(34, G.tall - P) * .3), lerp(0, sz)], distance = lerp(far, close) / G.zoom, turn = G.turn * lerp(.45, 1), tilt = lerp(.03, .24);
    G.camera.position.set(target[0] + Math.sin(turn) * Math.cos(tilt) * distance, target[1] + Math.sin(tilt) * distance, target[2] + Math.cos(turn) * Math.cos(tilt) * distance); G.camera.lookAt(...target);
    G.renderer.render(G.scene, G.camera);
  }

  function resize(box) {
    if (!G) return;
    const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return;
    G.renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1)); G.renderer.setSize(w, h, false); G.camera.aspect = w / h; G.camera.updateProjectionMatrix();
  }

  return {
    load,
    /* Puts the canvas into the box. False when the device has no WebGL. */
    mount(box, data, nodes) {
      try { if (!G) init(); } catch (error) { console.warn('3D', error); G = null; return false; }
      box.prepend(G.canvas); G.canvas.setAttribute('aria-label', `Aufgeschnittener Topf im Zelt ${data.name}`); build(data, nodes); resize(box); return true;
    },
    resize, show, draw, near(value) { if (G) { G.wantNear = value; G.zoom = 1; } }, get ready() { return !!G?.root; },
  };
})();
