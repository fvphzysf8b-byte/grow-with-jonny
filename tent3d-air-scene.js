/* The air in the tent or in the whole room in 3D: plants and a slice colored by the calculated values, and streaks that drift with the air,
   bands along the ways of the air, and mist where it stands.
   Gets plain values and draws them, it calculates nothing. Tent, pots, plants and lamps have the places and looks of pot3d-scene.js. Units: cm. */
const AirScene = (() => {
  const TONES = {teal: 0x2aa198, indigo: 0x5b66c9, olive: 0x8a9a3c, steel: 0x4d86b5, brown: 0x9a7048}, STREAKS = 700, LINES = 64, MIST = 700, DUST = 6000;
  const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  let T, G = null;

  /* The four color scales, the same for leaves, slice and streaks. v: temperature, humidity, speed, risk, each 0 to 1. */
  const SCALE = `
vec3 mix4(float x,vec3 a,vec3 b,vec3 c,vec3 d){return x<.333?mix(a,b,x*3.):x<.667?mix(b,c,x*3.-1.):mix(c,d,x*3.-2.);}
vec3 tone(vec4 v,float mode){
 if(mode<.5)return mix4(v.r,vec3(.10,.36,.86),vec3(.16,.74,.72),vec3(.98,.78,.24),vec3(.92,.20,.12));
 if(mode<1.5)return mix4(v.g,vec3(.96,.82,.55),vec3(.52,.80,.78),vec3(.12,.50,.86),vec3(.16,.14,.60));
 if(mode<2.5)return mix4(clamp(v.b*1.5,0.,1.),vec3(.86,.16,.30),vec3(.98,.72,.26),vec3(.36,.82,.60),vec3(.72,.96,1.));
 return mix4(v.a,vec3(.20,.62,.36),vec3(.72,.80,.28),vec3(.98,.62,.16),vec3(.86,.10,.16));}
`;
  const FIELD = `precision highp sampler3D;uniform sampler3D field;uniform vec3 room;uniform float mode;
vec4 value(vec3 p){return texture(field,vec3(p.x/room.x+.5,p.y/room.y,p.z/room.z+.5));}` + SCALE;

  function init() {
    T = window.THREE;
    const canvas = document.createElement('canvas'); canvas.setAttribute('role', 'img');
    const renderer = new T.WebGLRenderer({canvas, antialias: true, alpha: true, powerPreference: 'high-performance'});
    if (!renderer.capabilities.isWebGL2) throw new Error('WebGL 2 fehlt');
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false; renderer.toneMapping = T.ACESFilmicToneMapping;
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(30, 1, 10, 4000), sky = new T.HemisphereLight(0xffffff, 0x8a7a68, 1), lamp = new T.DirectionalLight(0xfff0d8, 2), front = new T.DirectionalLight(0xffffff, .6);
    lamp.castShadow = true; lamp.shadow.mapSize.set(1024, 1024); lamp.shadow.bias = -.002; lamp.shadow.normalBias = .6; scene.add(sky, lamp, lamp.target, front);
    const view = View3D.create(canvas, () => { if (canvas.parentElement) resize(canvas.parentElement); });
    G = {canvas, renderer, view, scene, camera, sky, lamp, front, uniforms: {field: {value: null}, room: {value: new T.Vector3(1, 1, 1)}, mode: {value: 0}, detailMode: {value: 0}, time: {value: 0}, wind: {value: 1}, day: {value: 1}, dim: {value: 1}, veil: {value: 1}}, scale: {value: 500}, look: 'bands', cut: 0, axis: 'vertical', last: 0, light: true, pins: []};
    canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); G = null; });
  }
  const solid = (color, more = {}) => new T.MeshStandardMaterial({color, roughness: .85, side: T.DoubleSide, ...more});
  function mesh(parent, geometry, material, [x, y, z] = [0, 0, 0], shadow = true) { const item = new T.Mesh(geometry, material); item.position.set(x, y, z); item.castShadow = item.receiveShadow = shadow; parent.add(item); return item; }

  /* Plants take the color of the air around each leaf and move with the fan. */
  function alive(material, leaf) {
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, G.uniforms);
      shader.vertexShader = 'uniform float time,wind;varying vec3 at;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        float tip=${leaf ? 'length(position.xz)' : '0.'};vec3 root=(instanceMatrix*vec4(0.,0.,0.,1.)).xyz;${leaf ? 'transformed.y+=sin(time*1.7+root.x*.21+root.z*.17+tip*2.)*.035*wind*tip;' : ''}`)
        .replace('#include <project_vertex>', `vec4 mvPosition=instanceMatrix*vec4(transformed,1.);float high=max(0.,mvPosition.y-30.);mvPosition.x+=sin(time*1.1+root.x*.05+root.z*.07)*high*.012*wind;at=mvPosition.xyz;
        mvPosition=modelViewMatrix*mvPosition;gl_Position=projectionMatrix*mvPosition;`);
      shader.fragmentShader = FIELD + 'uniform float dim,detailMode;varying vec3 at;\n' + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        vec3 shade=diffuseColor.rgb;diffuseColor.rgb=mix(shade,pow(tone(value(at),mode),vec3(2.2))*(.4+1.6*dot(shade,vec3(.33))),.8*(1.-detailMode))*dim;`);
    };
    return material;
  }
  function clear() { if (G.root) { G.scene.remove(G.root); SceneMaterials.disposeTree(G.root); G.mask?.dispose(); G.mask = null; } }
  const tube = (parent, points, r, material) => mesh(parent, new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)), false, 'catmullrom', .2), 40, r, 12), material, [0, 0, 0], false);
  /* Slice, streaks and the box they live in. */
  function air(W, D, H, flat) {
    G.box = {W, D, H}; G.uniforms.room.value.set(W, H, D);
    const shape = new T.PlaneGeometry(1, 1);
    const uniforms = {...G.uniforms, mask: {value: null}, stillLayer: {value: 0}, stillAt: {value: AirModel.STILL / (flat ? .4 : .9)}};
    G.slice = new T.Mesh(shape, new T.ShaderMaterial({uniforms, transparent: true, depthWrite: false, side: T.DoubleSide, vertexShader: 'varying vec3 at;void main(){vec4 p=modelMatrix*vec4(position,1.);at=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
      fragmentShader: `precision highp float;uniform float veil,stillLayer,stillAt;uniform highp sampler3D mask;${FIELD}varying vec3 at;
      void main(){
        vec4 v=value(at);
        if(stillLayer>.5){
          vec3 pos=vec3(at.x/room.x+.5,at.y/room.y,at.z/room.z+.5);
          if(texture(mask,pos).r>.5 || v.b>=stillAt)discard;
          vec2 uv=vec2(at.x,abs(dFdx(at.z))+abs(dFdy(at.z))>.001?at.z:at.y);
          float stripe=smoothstep(.71,.95,fract((uv.x+uv.y)/9.));
          gl_FragColor=vec4(mix(vec3(.84,.34,.08),vec3(1.,.79,.38),stripe),.42+.4*(1.-v.b/stillAt));return;
        }
        float x=mode<.5?v.r:mode<1.5?v.g:mode<2.5?v.b*1.5:v.a;float line=abs(fract(x*10.)-.5)/max(fwidth(x*10.),.0001);
        gl_FragColor=vec4(tone(v,mode)*(1.-.22*(1.-smoothstep(.6,1.6,line))),${flat ? '.72' : '.5'}*veil);
      }`}));
    G.flat = flat; G.slice.renderOrder = 2; G.root.add(G.slice);
    makeArrows();
    const quad = new T.InstancedBufferGeometry(); quad.setAttribute('position', new T.Float32BufferAttribute([0, -1, 0, 0, 1, 0, 1, -1, 0, 1, 1, 0], 3)); quad.setIndex([0, 1, 2, 2, 1, 3]);
    G.head = new T.InstancedBufferAttribute(new Float32Array(STREAKS * 4), 4); G.tail = new T.InstancedBufferAttribute(new Float32Array(STREAKS * 3), 3); quad.setAttribute('head', G.head); quad.setAttribute('tail', G.tail); quad.instanceCount = STREAKS;
    const streak = new T.Mesh(quad, new T.ShaderMaterial({uniforms: {...G.uniforms, thick: {value: flat ? 2.6 : 1.25}}, transparent: true, depthWrite: false, side: T.DoubleSide, vertexShader: `precision highp float;${FIELD}
      attribute vec4 head;attribute vec3 tail;uniform float thick;varying vec3 c;varying float a;varying vec2 q;
      void main(){vec4 h=viewMatrix*vec4(head.xyz,1.),t=viewMatrix*vec4(tail,1.);vec2 d=h.xy-t.xy;float l=length(d);vec2 n=l>.001?vec2(-d.y,d.x)/l:vec2(0.,1.);vec4 p=mix(t,h,position.x);float slim=thick*clamp(-p.z/220.,.1,1.);p.xy+=n*position.y*slim*(.25+.75*position.x)+(l>.001?d/l:vec2(1.,0.))*(position.x-.5)*slim;
      c=mix(tone(value(head.xyz),mode),vec3(1.),.6);a=head.w*(.25+.75*position.x);q=vec2(position.x,position.y);gl_Position=projectionMatrix*p;}`, fragmentShader: 'varying vec3 c;varying float a;varying vec2 q;void main(){gl_FragColor=vec4(c,a*(1.-q.y*q.y));}'}));
    streak.frustumCulled = false; streak.renderOrder = 3; G.root.add(streak);
    G.streak = streak; bands(flat); mist(flat); dust(flat);
    G.bits = Array.from({length: STREAKS}, (_, i) => fresh({}, i / STREAKS)); G.sources = G.sources || [];
  }
  /* Bands along the ways of the air, shaded like tubes. Bright pulses run along them as fast as the air. */
  function bands(flat) {
    const shape = new T.InstancedBufferGeometry(); shape.setAttribute('position', new T.Float32BufferAttribute([0, -1, 0, 0, 1, 0, 1, -1, 0, 1, 1, 0], 3)); shape.setIndex([0, 1, 2, 2, 1, 3]);
    const buffer = new T.InstancedBufferAttribute(new Float32Array(LINES * 90 * 4), 4), next = new T.InstancedBufferAttribute(new Float32Array(LINES * 90 * 4), 4), more = new T.InstancedBufferAttribute(new Float32Array(LINES * 90 * 2), 2); for (const [name, list] of [['from', buffer], ['to', next], ['more', more]]) { list.setUsage(T.DynamicDrawUsage); shape.setAttribute(name, list); }
    shape.instanceCount = 0; G.band = {shape, from: buffer, to: next, more};
    const item = new T.Mesh(shape, new T.ShaderMaterial({uniforms: {...G.uniforms, thick: {value: flat ? 3.2 : 1.35}}, transparent: true, depthWrite: false, side: T.DoubleSide, vertexShader: `precision highp float;${FIELD}
      attribute vec4 from,to;attribute vec2 more;uniform float thick;varying vec3 c;varying float side,age,fade,sort;
      void main(){vec4 a=viewMatrix*vec4(from.xyz,1.),b=viewMatrix*vec4(to.xyz,1.);vec2 d=b.xy-a.xy;float l=length(d);d=l>.001?d/l:vec2(1.,0.);vec4 p=mix(a,b,position.x);float slim=thick*clamp(-p.z/220.,.1,1.);p.xy+=vec2(-d.y,d.x)*position.y*slim*mix(1.,.45,more.x)+d*(position.x-.5)*slim*.35;
      vec3 at=mix(from.xyz,to.xyz,position.x);c=tone(value(at),mode);side=position.y;age=mix(from.w,to.w,position.x);fade=1.-smoothstep(.65,1.,more.x);sort=more.y;gl_Position=projectionMatrix*p;}`,
      fragmentShader: `uniform float time;varying vec3 c;varying float side,age,fade,sort;void main(){float run=fract((sort>1.5?-age:age)*.9-time*.9),pulse=smoothstep(.55,.95,run)*(1.-smoothstep(.95,1.,run)),round=sqrt(max(0.,1.-side*side));gl_FragColor=vec4(mix(c,vec3(1.),.12+.55*pulse)*(.45+.65*round),fade*(sort>1.5?.42:.6+.35*pulse));}`}));
    item.frustumCulled = false; item.renderOrder = 4; G.root.add(item); G.band.item = item;
    /* The part behind plants shines through faintly. */
    const behind = new T.Mesh(shape, item.material.clone()); behind.material.uniforms = {...item.material.uniforms, ...{}}; behind.material.depthTest = false; behind.material.fragmentShader = item.material.fragmentShader.replace('fade*(', '.32*fade*('); behind.frustumCulled = false; behind.renderOrder = 6; item.add(behind);
  }
  function lay({line, kinds, points}) {
    const {shape, from, to, more} = G.band; let n = 0;
    for (let k = 0; k < Math.min(LINES, kinds.length); k++) { let end = 1; while (end < points && line[4 * (k * points + end) + 3] >= 0) end++; for (let i = 0; i < end - 1; i++, n++) { const o = 4 * (k * points + i); for (let e = 0; e < 4; e++) { from.array[4 * n + e] = line[o + e]; to.array[4 * n + e] = line[o + 4 + e]; } more.array[2 * n] = i / end; more.array[2 * n + 1] = kinds[k]; } }
    shape.instanceCount = n; from.needsUpdate = to.needsUpdate = more.needsUpdate = true;
  }
  /* Soft mist between the leaves: red where the air stands, and in the mold view where flowers stay too moist. */
  function mist(flat) {
    if (flat) { G.mist = null; return; }
    const shape = new T.InstancedBufferGeometry(); shape.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); shape.setIndex([0, 1, 2, 2, 1, 3]);
    const at = new T.InstancedBufferAttribute(new Float32Array(MIST * 4), 4); at.setUsage(T.DynamicDrawUsage); shape.setAttribute('at', at); shape.instanceCount = 0; G.mist = {shape, at};
    const item = new T.Mesh(shape, new T.ShaderMaterial({uniforms: G.uniforms, transparent: true, depthWrite: false, vertexShader: 'attribute vec4 at;uniform float time;varying vec2 q;varying float a;void main(){vec4 p=viewMatrix*vec4(at.xyz+vec3(sin(time*.5+at.y),sin(time*.4+at.x)*.8,cos(time*.45+at.z))*2.,1.);p.xy+=position.xy*15.;q=position.xy;a=at.w;gl_Position=projectionMatrix*p;}',
      fragmentShader: 'uniform float mode;varying vec2 q;varying float a;void main(){float r=max(0.,1.-dot(q,q));gl_FragColor=vec4(mode<2.5?vec3(.93,.22,.36):vec3(.90,.16,.14),a*r*r*.2);}'}));
    item.frustumCulled = false; item.renderOrder = 5; G.root.add(item); G.mist.item = item;
  }
  function settle() {
    const p = G.air; if (!G.mist || !p) return; const {shape, at} = G.mist, {W, D, H} = G.box, mode = G.uniforms.mode.value; let n = 0;
    if (mode >= 2) for (let k = 0, c = 0; k < p.nz; k++) for (let j = 0; j < p.ny; j++) for (let i = 0; i < p.nx; i++, c++) { if (p.leaf[c] < .8 || n >= MIST) continue; const much = mode < 3 ? clamp((.1 - p.value[3 * c + 2]) / .05) : clamp((G.mold[c] - 80) / 8); if (much > .02) at.array.set([((i + .5) / p.nx - .5) * W, (j + .5) / p.ny * H, ((k + .5) / p.nz - .5) * D, much], 4 * n++); }
    shape.instanceCount = n; at.needsUpdate = true;
  }
  /* Dust that floats with the air: fast where it blows, almost still where it stands. */
  function dust(flat) {
    const shape = new T.BufferGeometry(), at = new T.BufferAttribute(new Float32Array(DUST * 3), 3), glow = new T.BufferAttribute(new Float32Array(DUST), 1); at.setUsage(T.DynamicDrawUsage); glow.setUsage(T.DynamicDrawUsage); shape.setAttribute('position', at); shape.setAttribute('glow', glow);
    const item = new T.Points(shape, new T.ShaderMaterial({uniforms: {...G.uniforms, size: {value: flat ? 5 : 2}, scale: G.scale}, transparent: true, depthWrite: false, depthTest: false, vertexShader: `precision highp float;${FIELD}
      attribute float glow;uniform float size,scale;varying vec3 c;varying float a;
      void main(){vec4 p=viewMatrix*vec4(position,1.);c=mix(tone(value(position),mode),vec3(1.),.22);a=glow;gl_Position=projectionMatrix*p;gl_PointSize=clamp(size*scale*projectionMatrix[1][1]/-p.z,2.,scale*.03);}`,
      fragmentShader: 'varying vec3 c;varying float a;void main(){vec2 q=gl_PointCoord*2.-1.;float r=1.-dot(q,q);if(r<0.)discard;gl_FragColor=vec4(c*(.7+.5*r),a*min(1.,r*1.8));}'}));
    item.frustumCulled = false; item.renderOrder = 7; G.root.add(item); G.dust = {item, at, glow, age: new Float32Array(DUST), life: new Float32Array(DUST)};
    for (let i = 0; i < DUST; i++) { puff(i); G.dust.age[i] = Math.random() * G.dust.life[i]; } looks();
  }
  function puff(i) { const {at, age, life} = G.dust, bit = fresh({}); at.array.set(bit.p, 3 * i); age[i] = 0; life[i] = 5 + Math.random() * 9; }
  function looks() {
    if (!G.dust) return;
    G.dust.item.visible = G.look === 'dust';
    G.band.item.visible = G.streak.visible = G.look === 'bands';
    if (G.mist) G.mist.item.visible = G.look === 'bands';
    const flow = G.uniforms.mode.value === 2;
    G.slice.material.uniforms.stillLayer.value = Number(G.look === 'still');
    G.uniforms.detailMode.value = airIsLayer(G.look) ? .92 : 0;
    G.uniforms.dim.value = G.look === 'dust' ? .42 : 1;
    G.uniforms.veil.value = G.look === 'arrows' ? .09 : G.flat ? (flow || G.look === 'dust' ? .45 : 1) : G.look === 'dust' ? .22 : flow ? .5 : 1;
  }

  /* Sample the same plane as the color layer. Arrows retain their full 3D direction. */
  function makeArrows() {
    const shaft = new T.CylinderGeometry(.076, .076, .64, 8).translate(0, .32, 0);
    const head = new T.ConeGeometry(.19, .36, 8).translate(0, .82, 0);
    const make = shape => {
      const item = new T.InstancedMesh(shape, new T.MeshBasicMaterial({color: 0xffffff, toneMapped: false}), 108);
      item.count = 0; item.frustumCulled = false; item.renderOrder = 3;
      item.instanceMatrix.setUsage(T.DynamicDrawUsage); G.root.add(item);
      return item;
    };
    G.arrows = {shaft: make(shaft), head: make(head), pose: new T.Object3D(), up: new T.Vector3(0, 1, 0), direction: new T.Vector3(), tint: new T.Color(), frame: null};
  }
  function drawArrows(horizontal, at) {
    const {arrows, air: p, box: {W, D, H}} = G, {shaft, head, pose, up, direction, tint} = arrows;
    shaft.visible = head.visible = G.look === 'arrows' && !!p;
    if (!shaft.visible || arrows.frame === p && arrows.horizontal === horizontal && arrows.at === at) return;
    Object.assign(arrows, {frame: p, horizontal, at});
    const {nx, ny, nz, solid, flow} = p;
    const cols = Math.min(12, nx), rows = Math.min(9, horizontal ? nz : ny);
    const spaced = Math.min(W / cols, (horizontal ? D : H) / rows);
    const yIndex = clamp(Math.floor(at / H * ny), 0, ny - 1), zIndex = clamp(Math.floor((at / D + .5) * nz), 0, nz - 1);
    let count = 0;
    for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
      const x = (col + .5) / cols, along = (row + .5) / rows;
      const j = horizontal ? yIndex : Math.floor(along * ny), k = horizontal ? Math.floor(along * nz) : zIndex;
      const cell = Math.floor(x * nx) + nx * (j + ny * k), i = 3 * cell;
      if (solid?.[cell]) continue;
      direction.set(flow[i], flow[i + 1], flow[i + 2]);
      const speed = direction.length();
      if (!(speed >= (G.flat ? .004 : .013))) continue;
      const part = Math.sqrt(clamp(speed / (G.flat ? .27 : .6)));
      const length = spaced * (.48 + .53 * part);
      direction.multiplyScalar(1 / speed);
      pose.position.set((x - .5) * W, horizontal ? at : along * H, horizontal ? (along - .5) * D : at);
      pose.position.addScaledVector(direction, -.42 * length);
      pose.quaternion.setFromUnitVectors(up, direction);
      pose.scale.set(length, length, length); pose.updateMatrix();
      tint.setRGB(.08 + .36 * part, .69 + .26 * part, .96);
      for (const item of [shaft, head]) { item.setMatrixAt(count, pose.matrix); item.setColorAt(count, tint); }
      count++;
    }
    for (const item of [shaft, head]) {
      item.count = count; item.instanceMatrix.needsUpdate = true;
      if (item.instanceColor) item.instanceColor.needsUpdate = true;
    }
  }

  function float(dt) {
    const p = G.air; if (!p) return; const {W, D, H} = G.box, {nx, ny, nz, flow} = p, {at, glow, age, life} = G.dust, P = at.array, speed = 100 * dt * (G.flat ? 1.7 : 1), sy = 3 * nx, sz = sy * ny, wobble = (G.flat ? 14 : 5) * Math.sqrt(dt);
    for (let i = 0, o = 0; i < DUST; i++, o += 3) {
      const a = clamp((P[o] / W + .5) * nx - .5, 0, nx - 1.001), b = clamp(P[o + 1] / H * ny - .5, 0, ny - 1.001), c = clamp((P[o + 2] / D + .5) * nz - .5, 0, nz - 1.001), I = a | 0, J = b | 0, K = c | 0, x = a - I, y = b - J, z = c - K, q = 3 * I + sy * J + sz * K; let fast = 0;
      for (let e = 0; e < 3; e++) { const r = q + e, l = (flow[r] * (1 - x) + flow[r + 3] * x) * (1 - y) + (flow[r + sy] * (1 - x) + flow[r + sy + 3] * x) * y, h = (flow[r + sz] * (1 - x) + flow[r + sz + 3] * x) * (1 - y) + (flow[r + sz + sy] * (1 - x) + flow[r + sz + sy + 3] * x) * y, v = l + (h - l) * z; P[o + e] += v * speed; fast += v * v; }
      /* Small swirls the boxes cannot show: a little trembling, more in fast air. */
      const shake = wobble * Math.min(1, Math.sqrt(fast)); for (let e = 0; e < 3; e++) P[o + e] += (Math.random() - .5) * shake;
      age[i] += dt; if (age[i] > life[i] || (G.flat && fast < 1e-7) || Math.abs(P[o]) > W / 2 || Math.abs(P[o + 2]) > D / 2 || P[o + 1] < 0 || P[o + 1] > H) puff(i);
      glow.array[i] = .9 * Math.min(1, age[i] * 1.5, (life[i] - age[i]) * 1.5);
    }
    at.needsUpdate = glow.needsUpdate = true;
  }
  /* A new streak starts anywhere, or often at an opening, so the fresh air can be followed. */
  function fresh(bit, age = 0) {
    const {W, D, H} = G.box, source = G.sources?.length && Math.random() < (G.look === 'dust' ? .06 : .3) ? G.sources[Math.floor(Math.random() * G.sources.length)] : null;
    bit.p = source ? [source.x + (Math.random() - .5) * 24, source.y + (Math.random() - .5) * 20, source.z + (Math.random() - .5) * 14] : [(Math.random() - .5) * W * .97, Math.random() * H * .96 + 2, (Math.random() - .5) * D * .97];
    bit.t = [...bit.p]; bit.life = 3 + Math.random() * 4; bit.age = age * bit.life; return bit;
  }

  /* The entrance of a tent: the arch of its zip in the front, closed by a thin veil. */
  function entrance(parent, {x, w}, H, D, thick) {
    const top = H * .84, r = w * .3;
    const points = [[-w / 2, 3], [-w / 2, top - r], [-w / 2 + r * .3, top - r * .3], [-w / 2 + r, top], [w / 2 - r, top], [w / 2 - r * .3, top - r * .3], [w / 2, top - r], [w / 2, 3]].map(([a, y]) => [x + a, y, D / 2 + 1]);
    tube(parent, points, thick, new T.MeshBasicMaterial({color: 0xf2f6f3, transparent: true, opacity: .46, depthWrite: false}));
    SceneDetails.zipCurve(T, parent, points, thick);
    mesh(parent, new T.PlaneGeometry(w - 2, top - 6), new T.MeshBasicMaterial({color: 0xdfe8e4, transparent: true, opacity: .07, depthWrite: false, side: T.DoubleSide}), [x, top / 2, D / 2 + 1], false);
  }

  const random = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647;
  function tent(data, o, place, openings) {
    const {W, D, H} = data, next = random(11), tone = TONES[data.tone] || TONES.steel, root = G.root, dark = solid(0x2b2e33, {roughness: .5}), metal = solid(0xa9afb4, {metalness: .7, roughness: .35});
    const wall = width => SceneMaterials.surface(T, 'foil', 0xc3cbd1, width, H, {side: T.FrontSide});
    const pole = solid(0x252c31, {roughness: .32, metalness: .46});
    const sideWall = wall(D);
    mesh(root, new T.PlaneGeometry(W, H), wall(W), [0, H / 2, -D / 2]);
    for (const side of [-1, 1]) mesh(root, new T.PlaneGeometry(D, H), sideWall, [side * W / 2, H / 2, 0]).rotation.y = -side * Math.PI / 2;
    mesh(root, new T.BoxGeometry(W + 6, 5, D + 6), SceneMaterials.surface(T, 'oxford', tone, W, 26), [0, -5.5, 0]);
    mesh(root, new T.PlaneGeometry(W, D).rotateX(-Math.PI / 2), SceneMaterials.surface(T, 'vinyl', 0x454947, W, D), [0, -2.6, 0]);
    for (const x of [-1, 1]) for (const z of [-1, 1]) mesh(root, new T.CylinderGeometry(1.3, 1.3, H, 10), pole, [x * W / 2, H / 2, z * D / 2]);
    for (const z of [-1, 1]) mesh(root, new T.CylinderGeometry(1.3, 1.3, W, 10), pole, [0, H, z * D / 2]).rotation.z = Math.PI / 2;
    for (const x of [-1, 1]) mesh(root, new T.CylinderGeometry(1.3, 1.3, D, 10), pole, [x * W / 2, H, 0]).rotation.x = Math.PI / 2;
    SceneDetails.liningSeams(T, root, W, D, H);
    const pot = SceneMaterials.surface(T, 'plastic', 0x393e40, 64, 24), dirt = SceneMaterials.surface(T, 'coco', 0x6a462d, 25, 25);
    for (const {x, z, R, H: h} of o.pots) { mesh(root, new T.CylinderGeometry(R * 1.05, R * 1.02, h * 1.08, 28, 1, true), pot, [x, h * .53, z]); mesh(root, new T.CircleGeometry(R * 1.03, 28).rotateX(-Math.PI / 2), dirt, [x, h, z]); }

    const {leafShape, budShape, growPlant} = PotScene.shapes(), kinds = [3, 17, 29].map(seed => { const kind = growPlant(seed, o.size, data.phase === 'flower' ? data.flowerDay : 0, o.reach), lift = ([x, y, z]) => [x, y * o.tall / kind.height, z]; return {leaves: kind.leaves.map(([at, ...rest]) => [lift(at), ...rest]), buds: kind.buds.map(([at, ...rest]) => [lift(at), ...rest]), stems: kind.stems.map(([from, to, thick]) => [lift(from), lift(to), thick])}; }), all = o.pots.map((at, i) => ({at, kind: kinds[i % 3], turn: i * 1.9})), total = name => all.reduce((sum, plant) => sum + plant.kind[name].length, 0);
    const leaf = new T.InstancedMesh(leafShape(), alive(SceneMaterials.surface(T, 'leaf', 0xffffff, 1, 1, {vertexColors: true}), true), total('leaves')), stem = new T.InstancedMesh(new T.CylinderGeometry(.6, 1, 1, 6), alive(solid(0x6f9a4a), false), total('stems')), bud = total('buds') ? new T.InstancedMesh(budShape(), alive(solid(0xffffff, {roughness: .75, vertexColors: true}), false), total('buds')) : null;
    const counts = {leaves: 0, stems: 0, buds: 0}, color = new T.Color(), dummy = new T.Object3D(), up = new T.Vector3(0, 1, 0), v = new T.Vector3();
    for (const plant of all) {
      const group = new T.Matrix4().makeRotationY(plant.turn).setPosition(plant.at.x, plant.at.H, plant.at.z), put = (list, item, tint) => { dummy.updateMatrix(); list.setMatrixAt(item, dummy.matrix.premultiply(group)); if (tint) list.setColorAt(item, tint); };
      for (const [at, turn, tilt, scale] of plant.kind.leaves) { dummy.position.set(...at); dummy.rotation.set(tilt, turn, 0, 'YXZ'); dummy.scale.setScalar(scale); put(leaf, counts.leaves++, color.setHSL(.29 + next() * .035, .5 + next() * .12, .27 + next() * .12)); }
      for (const [a, b, thick] of plant.kind.stems) { v.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const l = v.length(); dummy.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); dummy.quaternion.setFromUnitVectors(up, v.normalize()); dummy.scale.set(thick, l, thick); put(stem, counts.stems++); }
      for (const [at, turn, scale] of plant.kind.buds) { dummy.position.set(...at); dummy.rotation.set(0, turn, 0); dummy.scale.setScalar(scale); put(bud, counts.buds++, color.setHSL(.22, .35, .6 + next() * .1)); }
    }
    for (const item of [leaf, stem, bud]) if (item) { item.castShadow = item.receiveShadow = true; item.frustumCulled = false; root.add(item); }

    if (data.door) entrance(root, data.door, H, D, .55);
    G.glow = [];
    for (const lamp of o.lamps) {
      const group = new T.Group(); group.position.set(lamp.x, lamp.y, lamp.z); root.add(group); const bars = lamp.w > 80 ? 6 : 3, glow = new T.MeshStandardMaterial({color: 0xfff6e2, emissive: 0xffdf9e, emissiveIntensity: 3}); G.glow.push(glow);
      SceneDetails.lamp(T, group, lamp.w, lamp.d, bars, glow);
      for (const x of [-1, 1]) mesh(group, new T.CylinderGeometry(.35, .35, H - lamp.y, 5), pole, [x * lamp.w * .4, (H - lamp.y) / 2, 0], false);
    }
    /* Exhaust: filter, fan and hose. */
    const side = place.sink.x > 0 ? 1 : -1, duct = new T.Group(); duct.position.set(place.sink.x, place.sink.y, place.sink.z); root.add(duct);
    mesh(duct, new T.CylinderGeometry(9, 9, 40, 28), SceneMaterials.surface(T, 'filter', 0x838a8d, 57, 40), [0, 0, 0], false).rotation.z = Math.PI / 2; for (const x of [-20, 20]) mesh(duct, new T.CylinderGeometry(9.6, 9.6, 3, 28), metal, [x, 0, 0], false).rotation.z = Math.PI / 2;
    SceneDetails.hose(T, root, [[place.sink.x + side * 20, place.sink.y, place.sink.z], [side * (W / 2 - 2), place.sink.y + 2, place.sink.z], [side * (W / 2 + 26), place.sink.y + 8, place.sink.z]], 6, metal);
    G.blades = place.fans.map(q => {
      const fan = new T.Group(); fan.position.set(q.x, q.y, q.z); fan.lookAt(q.x + q.dx, q.y + q.dy, q.z + q.dz); fan.scale.setScalar(q.r / AirTent.FAN.r); root.add(fan);
      mesh(fan, new T.TorusGeometry(12, .9, 8, 32), dark, [0, 0, 0], false); mesh(fan, new T.TorusGeometry(7, .4, 6, 28), dark, [0, 0, 1], false); mesh(fan, new T.CylinderGeometry(3.6, 4.2, 9, 18).rotateX(Math.PI / 2), dark, [0, 0, -4], false);
      const blades = new T.Group(); for (let i = 0; i < 3; i++) mesh(blades, new T.PlaneGeometry(5, 9).translate(0, 6, 0), solid(tone, {roughness: .4}), [0, 0, 0], false).rotation.set(0, .5, i * 2.094, 'ZYX'); fan.add(blades); SceneDetails.grille(T, fan, metal); return blades;
    });
    /* Openings for fresh air: a blue ring. */
    for (const q of openings) { const ring = mesh(root, new T.TorusGeometry(11, 2, 10, 36), new T.MeshStandardMaterial({color: 0x9adfff, emissive: 0x2f9fe0, emissiveIntensity: .9}), [q.x, q.y, q.z], false); if (q.side !== 'front') ring.rotation.y = Math.PI / 2; }
    G.sources = openings.map(q => ({x: q.x - Math.sign(q.x) * (q.side === 'front' ? 0 : 10), y: q.y, z: q.z - (q.side === 'front' ? 10 : 0)}));
    G.walk = View3D.inTent(data); air(W, D, H, false); G.uniforms.wind.value = place.fans.length ? 1.6 : .4;
    G.lamp.position.set(W * .12, H + 40, D * .35); Object.assign(G.lamp.shadow.camera, {left: -W * .6, right: W * .6, top: D, bottom: -D, near: 10, far: H + 160}); G.lamp.shadow.camera.updateProjectionMatrix(); G.front.position.set(W * .3, H * .7, D * 3);
    G.pins = [{key: 'in', text: 'Zuluft', at: [openings[0].x, openings[0].y + 20, openings[0].z]}, {key: 'out', text: 'Abluft', at: [place.sink.x, place.sink.y - 24, place.sink.z]}];
  }

  /* The room from above and in front, tents as glass boxes. links: hose of each tent, shafts: places in the wall. */
  function room(plan, looks, links, sources) {
    const {W, D, H} = plan, root = G.root, metal = solid(0xb9c0c6, {metalness: .7, roughness: .4}), edge = color => new T.LineBasicMaterial({color, transparent: true, opacity: .95});
    mesh(root, new T.PlaneGeometry(W, D), SceneMaterials.surface(T, 'tile', 0x697478, W, D), [0, -1, 0]).rotation.x = -Math.PI / 2;
    /* Walls and ceiling are only drawn from inside, so they never cover the view from outside. */
    const wall = (width, height) => SceneMaterials.surface(T, 'plaster', 0xbfc6bf, width, height, {side: T.FrontSide});
    mesh(root, new T.PlaneGeometry(W, H), wall(W, H), [0, H / 2, -D / 2], false);
    mesh(root, new T.PlaneGeometry(W, D), wall(W, D), [0, H, 0], false).rotation.x = Math.PI / 2;
    const sideWall = wall(D, H);
    for (const side of [-1, 1]) mesh(root, new T.PlaneGeometry(D, H), sideWall, [side * W / 2, H / 2, 0], false).rotation.y = -side * Math.PI / 2;
    const [l, r] = [plan.door.x - plan.door.w / 2, plan.door.x + plan.door.w / 2]; for (const [a, b] of [[-W / 2, l], [r, W / 2]]) mesh(root, new T.BoxGeometry(b - a, 14, 6), solid(0xc9cfcc), [(a + b) / 2, 6, D / 2 + 3], false);
    for (const [a, b, low] of [[-W / 2, l, 0], [r, W / 2, 0], [l, r, Math.min(205, H - 5)]]) if (b - a > 1) mesh(root, new T.PlaneGeometry(b - a, H - low), wall(b - a, H - low), [(a + b) / 2, (H + low) / 2, D / 2], false).rotation.y = Math.PI;
    G.pins = []; G.roomObjects = new Map();
    for (const tent of plan.tents) {
      const look = looks[tent.key], color = TONES[look.tone] || TONES.steel, group = new T.Group(); group.position.set(tent.x, 0, tent.z); group.rotation.y = tent.turn * Math.PI / 180; root.add(group); G.roomObjects.set('tent:' + tent.key, group);
      const shape = new T.BoxGeometry(tent.W - 2, tent.H, tent.D - 2), body = mesh(group, shape, SceneMaterials.surface(T, 'oxford', color, tent.W, tent.H, {transparent: true, opacity: look.ghost ? .1 : .34, depthWrite: false}), [0, tent.H / 2, 0], false); body.renderOrder = 4;
      group.add(new T.LineSegments(new T.EdgesGeometry(shape), edge(look.ghost ? 0x9aa39f : color)).translateY(tent.H / 2));
      if (look.watt) for (const lamp of look.lamps) {
        const fixture = new T.Group(); fixture.position.set(lamp.x, 165, lamp.z); group.add(fixture);
        const glow = new T.MeshStandardMaterial({color: 0xfff6e2, emissive: 0xffdf9e, emissiveIntensity: 2.4});
        SceneDetails.lamp(T, fixture, lamp.w, lamp.d, Math.max(2, Math.round(lamp.w / 17)), glow);
      }
      if (look.door) entrance(group, look.door, tent.H, tent.D, 2);
      /* Fresh air of the tent: a blue ring at the place, pale while the tent draws nothing. */
      for (const q of look.inlets || []) { const ring = mesh(group, new T.TorusGeometry(15, 4, 10, 36), new T.MeshStandardMaterial({color: 0x9adfff, emissive: 0x2f9fe0, emissiveIntensity: look.idle ? .25 : 1.1, transparent: true, opacity: look.idle ? .5 : 1, depthTest: false}), [q.x, 20, q.z], false); if (q.side !== 'front') ring.rotation.y = Math.PI / 2; ring.renderOrder = 6; }
      G.pins.push({key: tent.key, text: look.name, at: look.ghost ? [tent.x, 40, tent.z + tent.D / 2] : [tent.x, tent.H + 14, tent.z]});
    }
    for (const link of links) SceneDetails.hose(T, root, link.points, 7, link.open ? solid(0xe08a4a, {metalness: .3}) : metal);
    for (const shaft of plan.shafts) {
      const item = mesh(root, new T.CylinderGeometry(12, 12, 10, 28).rotateX(Math.PI / 2), solid(0x22272a), [shaft.x, shaft.y, D / 2 + 2], false);
      G.roomObjects.set('shaft:' + shaft.key, item);
    }
    for (const device of plan.equipment || []) {
      const group = new T.Group(); root.add(group); group.position.set(device.x, device.y || 0, device.z);
      group.rotation.y = (device.turn || 0) * Math.PI / 180;
      G.roomObjects.set('device:' + device.device, group);
      const fan = device.kind === 'circ', dark = solid(0x263e43), trim = solid(0x9eb7b4, {roughness: .52});
      mesh(group, new T.BoxGeometry(device.w, device.h, device.d), dark, [0, device.h / 2, 0]);
      if (fan) {
        const grille = new T.Group(); group.add(grille);
        grille.position.set(0, .68 * device.h, device.d / 2 + 1);
        grille.scale.setScalar(Math.min(device.w, device.h * .6) / 25);
        mesh(grille, new T.TorusGeometry(11.9, .8, 8, 32), trim, [0, 0, 0], false);
        SceneDetails.grille(T, grille, trim);
      } else {
        mesh(group, new T.BoxGeometry(device.w * .72, 1.8, device.d * .64), trim, [0, device.h, 0], false);
      }
      G.pins.push({key: 'device:' + device.device, at:[device.x, device.h + 9, device.z], text:device.name});
    }
    /* The curtain in the door hangs in folds, the blue strip below it is where the air is drawn in. */
    if (plan.door.gap) {
      const {x, w, gap} = plan.door, high = 205 - gap;
      const fold = u => 3.5 * Math.sin(u / w * Math.PI * 14) + .55 * Math.sin(u / w * Math.PI * 28 + .6);
      const folded = (height, makeHem = false) => {
        const cloth = new T.PlaneGeometry(w, height, 60, 4), at = cloth.attributes.position;
        for (let i = 0; i < at.count; i++) {
          const u = at.getX(i), y = at.getY(i);
          const drape = makeHem ? 0 : (y / height + .5);
          at.setZ(i, fold(u) * (1 - .24 * drape) + (makeHem ? .37 : 0));
        }
        cloth.computeVertexNormals();
        return cloth;
      };
      const linen = SceneMaterials.surface(T, 'linen', 0xe9d8b8, w, high, {transparent: true, opacity: .74, depthWrite: false});
      mesh(root, folded(high), linen, [x, gap + high / 2, D / 2 + 3], false).renderOrder = 5;
      const hem = SceneMaterials.surface(T, 'seam', 0xb5a986, w, 2.2, {transparent: true, opacity: .8, depthWrite: false});
      mesh(root, folded(2.2, true), hem, [x, gap + 1.12, D / 2 + 3], false).renderOrder = 6;
      mesh(root, new T.BoxGeometry(w + 10, 4, 4), metal, [x, 206, D / 2 + 3], false);
      mesh(root, new T.BoxGeometry(w - 4, 5, 3), new T.MeshStandardMaterial({color: 0x9adfff, emissive: 0x2f9fe0, emissiveIntensity: 1.1}), [x, 4, D / 2 + 3], false);
    }
    G.pins.push({key: 'door', text: plan.door.gap ? 'Vorhang' : 'Eingang', at: plan.door.gap ? [plan.door.x, 120, D / 2 + 8] : [plan.door.x, 24, D / 2 + 8]});
    G.sources = sources; air(W, D, H, true); G.glow = []; G.blades = []; G.walk = stroll(plan);
    G.lamp.position.set(W * .2, 600, D); Object.assign(G.lamp.shadow.camera, {left: -W * .6, right: W * .6, top: W * .4, bottom: -W * .4, near: 10, far: 1200}); G.lamp.shadow.camera.updateProjectionMatrix(); G.front.position.set(W * .3, 400, D * 4);
  }

  /* Walking in the room: around the tents, not through them. Starts at the door, or at the nearest free place. */
  function stroll({W, D, H, door, tents}) {
    const wide = 20, gap = 14, boxes = tents.map(tent => { const across = tent.turn % 180 !== 0, w = (across ? tent.D : tent.W) / 2 + gap, d = (across ? tent.W : tent.D) / 2 + gap; return [tent.x - w, tent.x + w, tent.z - d, tent.z + d]; });
    const inside = (x, z) => Math.abs(x) < W / 2 - wide && Math.abs(z) < D / 2 - wide, open = (x, z) => inside(x, z) && !boxes.some(([a, b, c, d]) => x > a && x < b && z > c && z < d);
    const from = {x: clamp(door.x, wide + 1 - W / 2, W / 2 - wide - 1), z: D / 2 - wide - 5}; let best = null;
    for (let x = wide + 1 - W / 2; x < W / 2 - wide; x += 10) for (let z = wide + 1 - D / 2; z < D / 2 - wide; z += 10) if (open(x, z)) { const far = Math.hypot(x - from.x, z - from.z); if (!best || far < best.far) best = {x, z, far}; }
    const start = open(from.x, from.z) || !best ? from : best;
    return {from: {x: start.x, z: start.z, y: Math.min(155, H - 30), yaw: Math.abs(start.x) < W * .15 ? 0 : Math.sign(start.x) * 1.1, pitch: -.1}, free: best ? open : inside, high: [30, H - 15], speed: 130};
  }

  /* Values of all boxes as one small 3D picture for the graphics card. range: which values are 0 and 1. */
  function show(p, range, flowers, inside, risk) {
    const n = p.nx * p.ny * p.nz; if (!G) return;
    if (!G.field || G.field.image.width !== p.nx || G.field.image.height !== p.ny || G.field.image.depth !== p.nz) { G.field?.dispose(); G.field = new T.Data3DTexture(new Uint8Array(4 * n), p.nx, p.ny, p.nz); G.field.minFilter = G.field.magFilter = T.LinearFilter; G.field.unpackAlignment = 1; G.uniforms.field.value = G.field; }
    if (!G.slice.material.uniforms.mask.value) {
      const mask = new T.Data3DTexture(Uint8Array.from(p.solid || new Uint8Array(n), value => value ? 255 : 0), p.nx, p.ny, p.nz);
      mask.format = T.RedFormat; mask.unpackAlignment = 1; mask.needsUpdate = true;
      G.mask = G.slice.material.uniforms.mask.value = mask;
    }
    if (G.mold?.length !== n) G.mold = new Float32Array(n);
    const {data} = G.field.image, part = (x, [a, b]) => 255 * clamp((x - a) / (b - a));
    for (let c = 0; c < n; c++) { const t = p.value[3 * c], rh = p.value[3 * c + 1], s = p.value[3 * c + 2]; data[4 * c] = part(t, range.T); data[4 * c + 1] = part(rh, range.rh); data[4 * c + 2] = part(s, [0, G.flat ? .4 : .9]); const bud = inside(rh, s, flowers); G.mold[c] = bud; data[4 * c + 3] = 255 * risk(bud); }
    G.field.needsUpdate = true; G.air = p; lay(p.ways); settle();
  }
  function drift(dt) {
    const p = G.air; if (!p) return; const {W, D, H} = G.box, {nx, ny, nz, flow} = p, head = G.head.array, tail = G.tail.array, speed = G.flat ? 170 : 100;
    G.bits.forEach((bit, i) => {
      const [x, y, z] = bit.p, a = clamp((x / W + .5) * nx - .5, 0, nx - 1.001), b = clamp(y / H * ny - .5, 0, ny - 1.001), c = clamp((z / D + .5) * nz - .5, 0, nz - 1.001), I = a | 0, J = b | 0, K = c | 0, fa = a - I, fb = b - J, fc = c - K; let u = 0, v = 0, w = 0;
      for (let q = 0; q < 8; q++) { const o = 3 * (I + (q & 1) + nx * (J + (q >> 1 & 1) + ny * (K + (q >> 2)))), weight = (q & 1 ? fa : 1 - fa) * (q & 2 ? fb : 1 - fb) * (q & 4 ? fc : 1 - fc); u += flow[o] * weight; v += flow[o + 1] * weight; w += flow[o + 2] * weight; }
      bit.p[0] += u * dt * speed; bit.p[1] += v * dt * speed; bit.p[2] += w * dt * speed; bit.age += dt;
      const lag = Math.min(1, dt * 3.2); for (let k = 0; k < 3; k++) bit.t[k] += (bit.p[k] - bit.t[k]) * lag;
      if (bit.age > bit.life || Math.abs(bit.p[0]) > W / 2 || Math.abs(bit.p[2]) > D / 2 || bit.p[1] < 0 || bit.p[1] > H) fresh(bit);
      head.set(bit.p, 4 * i); head[4 * i + 3] = Math.min(1, bit.age * 2, (bit.life - bit.age) * 2) * .85; tail.set(bit.t, 3 * i);
    });
    G.head.needsUpdate = G.tail.needsUpdate = true;
  }

  const follow = (from, to, dt, speed) => from + (to - from) * Math.min(1, dt * speed);
  function draw(now) {
    if (!G?.root) return; const gone = Math.max(0, now - G.last) / 1000, dt = Math.min(.05, gone) || .016, {W, D, H} = G.box; G.last = now;
    const frozen = calm() || G.paused;
    if (G.air && (!frozen || !G.moved)) {
      if (G.look === 'dust') float(frozen ? .4 : dt);
      if (G.look === 'bands') drift(frozen ? .4 : dt);
      if (!frozen) {
        G.uniforms.time.value += dt;
        for (const blades of G.blades) blades.rotation.z += dt * 22;
      }
      G.moved = true;
    }
    const day = G.day = follow(G.day ?? 1, G.light ? 1 : 0, dt, 2.5); const calmer = G.look === 'dust' ? .45 : 1; G.lamp.intensity = day * 1.9 * calmer; G.sky.intensity = (G.flat ? 1.5 : .75 + .7 * day) * calmer; G.front.intensity = (G.flat ? .8 : .45 + .25 * day) * calmer; for (const glow of G.glow) glow.emissiveIntensity = .02 + 3 * day;
    const horizontal = G.axis === 'horizontal', at = airCutAt(G.box, G.axis, G.cut), still = G.look === 'still';
    G.slice.rotation.x = horizontal ? -Math.PI / 2 : 0;
    G.slice.scale.set(W - 2, (horizontal ? D : H) - 2, 1);
    G.slice.position.set(0, horizontal ? at : H / 2, horizontal ? 0 : at);
    G.slice.visible = !!G.air && (still || !G.hideSlice && !G.view.inside);
    drawArrows(horizontal, at);
    const aspect = G.camera.aspect, tan = Math.tan(G.camera.fov * Math.PI / 360), wide = G.flat ? W * 1.17 : W * 1.09 + D * .15, room = G.canvas.clientHeight, tall = (G.flat ? 330 : H * 1.16) * room / Math.max(200, room - 105), distance = (Math.max(tall / 2, wide / 2 / aspect) / tan + (G.flat ? 60 : D * .5)), y = G.flat ? 60 : H * .49;
    G.view.frame(G.camera, Math.min(.1, gone) || .016, {at: [0, y, 0], far: distance, shift: G.flat ? 20 : 42, box: G.box, walk: G.walk});
    G.renderer.render(G.scene, G.camera);
  }
  function planePoint(clientX, clientY, wall, value) {
    if (!G?.root) return null;
    const rect = G.canvas.getBoundingClientRect();
    const ray = new T.Raycaster();
    ray.setFromCamera(new T.Vector2((clientX - rect.left) / rect.width * 2 - 1, 1 - (clientY - rect.top) / rect.height * 2), G.camera);
    const plane = new T.Plane(new T.Vector3(0, wall ? 0 : 1, wall ? 1 : 0), -value);
    return ray.ray.intersectPlane(plane, new T.Vector3());
  }
  function previewPlacement(key, item) {
    const group = G?.roomObjects?.get(key); if (!group) return;
    group.position.x = item.x;
    if (item.z != null) group.position.z = item.z;
    if (item.y != null) group.position.y = item.y;
    G.renderer.shadowMap.needsUpdate = true;
  }
  const project = at => View3D.project(G.camera, G.canvas, at);
  function resize(box) { if (!G) return; const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return; G.renderer.setPixelRatio(View3D.sharpness()); G.renderer.setSize(w, h, false); G.scale.value = h * G.renderer.getPixelRatio() / 2; G.camera.aspect = w / h; draw(performance.now()); }
  return {
    /* False when the device has no WebGL 2. */
    mount(box, key, pose) { try { if (!G) init(); } catch (error) { console.warn('3D', error); G = null; return false; } box.prepend(G.canvas); if (G.view.mount(box, key)) { clear(); G.root = null; G.view.go(pose, true); } resize(box); return true; },
    build(kind, ...values) { clear(); G.renderer.shadowMap.needsUpdate = true; G.root = new T.Group(); G.scene.add(G.root); G.air = null; G.moved = false; ({tent, room})[kind](...values); G.canvas.setAttribute('aria-label', kind === 'tent' ? `Luft im Zelt ${values[0].name}` : 'Luft im Growraum'); },
    show, draw, resize, project, planePoint, previewPlacement, get view() { return G?.view; },
    set({look, mode, light, cut, axis, slice, paused}) {
      if (!G) return;
      if (look != null && G.look !== look) { G.look = look; G.moved = false; }
      if (mode != null && G.uniforms.mode.value !== mode) { G.uniforms.mode.value = mode; if (G.root) settle(); }
      if (light != null) G.light = light;
      if (cut != null) G.cut = cut;
      if (axis != null) G.axis = axis;
      if (slice != null) G.hideSlice = !slice;
      if (paused != null) G.paused = paused;
      if (G.root) looks();
    },
    get ready() { return !!G?.root; }, get pins() { return G?.pins || []; },
  };
})();
