/* Light in the tent, part 2: the picture. Gets plain values and draws them, it calculates nothing.
   Same plants and tent as in pot3d-scene.js. Units: cm. */
function createLightScene(miniature = false) {
  const TONES = {teal: 0x2aa198, indigo: 0x5b66c9, olive: 0x8a9a3c, steel: 0x4d86b5, brown: 0x9a7048};
  const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches, clamp = LightModel.clamp;
  const MX = 40, MZ = 22, SY = 40;
  /* Where each view starts. */
  const POSE = {tent: {turn: .25, tilt: .16}, top: {turn: 0, tilt: 1.545}, cut: {turn: 0, tilt: .02}};
  let T, G = null;

  /* Percent to color. The same steps as --ramp in the page. */
  const RAMP = `vec3 ramp(float p){vec3 a=vec3(.10,.03,.24),b=vec3(.42,.08,.50),c=vec3(.86,.18,.40),d=vec3(1.,.55,.18),e=vec3(1.,.85,.25),f=vec3(1.,.98,.86);
return p<45.?mix(a,b,p/45.):p<70.?mix(b,c,(p-45.)/25.):p<100.?mix(c,d,(p-70.)/30.):p<130.?mix(d,e,(p-100.)/30.):mix(e,f,clamp((p-130.)/50.,0.,1.));}
float line(float p,float at){float w=max(.05,fwidth(p)*1.1);return 1.-smoothstep(0.,w,abs(p-at));}`;
  const PLANE = {
    vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform sampler2D field;uniform float alpha,flip;varying vec2 u;${RAMP}
void main(){float p=texture2D(field,vec2(u.x,flip>.5?1.-u.y:u.y)).r;vec3 c=ramp(p);float l=max(line(p,45.),max(line(p,70.),line(p,130.)));gl_FragColor=vec4(mix(c,vec3(1.),l*.75),max(alpha,l*.9*step(.01,alpha)));}`,
  };
  const random = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const solid = (color, more = {}) => new T.MeshStandardMaterial({color, roughness: .85, side: T.DoubleSide, ...more});
  function mesh(parent, geometry, material, [x, y, z] = [0, 0, 0], shadow = true) {
    const item = new T.Mesh(geometry, material); item.position.set(x, y, z); item.castShadow = item.receiveShadow = shadow; parent.add(item); return item;
  }
  const texture = (nx, ny) => { const item = new T.DataTexture(new Uint16Array(nx * ny), nx, ny, T.RedFormat, T.HalfFloatType); item.minFilter = item.magFilter = T.LinearFilter; return item; };
  const fill = (item, values) => { const data = item.image.data; for (let i = 0; i < data.length; i++) data[i] = T.DataUtils.toHalfFloat(values[i]); item.needsUpdate = true; };

  function init() {
    T = window.THREE;
    const canvas = document.createElement('canvas'); canvas.className = 'pot-canvas'; canvas.setAttribute('role', 'img');
    const renderer = new T.WebGLRenderer({canvas, antialias: true, alpha: true, powerPreference: 'high-performance'});
    renderer.shadowMap.enabled = !miniature; renderer.shadowMap.type = T.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false; renderer.toneMapping = T.ACESFilmicToneMapping; renderer.localClippingEnabled = true;
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(30, 1, 5, 2600), sky = new T.HemisphereLight(0xffffff, 0x6a5a68, .8), sun = new T.DirectionalLight(0xfff0d8, 2.6), front = new T.DirectionalLight(0xffffff, .35);
    sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -.002; sun.shadow.normalBias = .6;
    scene.add(sky, sun, sun.target, front);
    const map = texture(MX, MZ), cut = texture(MX, SY), plane = field => new T.ShaderMaterial({...PLANE, uniforms: {field: {value: field}, alpha: {value: 0}, flip: {value: 0}}, transparent: true, depthWrite: false, side: T.DoubleSide, toneMapped: false});
    const eye = miniature ? null : View3D.create(canvas, () => { if (canvas.parentElement) resize(canvas.parentElement); });
    G = {canvas, renderer, view: eye, scene, camera, sky, sun, front, map, cut, mapSkin: plane(map), cutSkin: plane(cut), clip: new T.Plane(new T.Vector3(0, 0, -1), 9999), time: {value: 0}, size: {value: new T.Vector2(1, 1)}, lampAt: {value: 150}, lampPower: {value: 1}, top: {value: 1}, tall: {value: 1}, mapUniform: {value: map}, look: 'tent', mix: {tent: 1, top: 0, cut: 0}, last: 0};
    canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); G = null; });
  }

  /* Leaves move with the air and are as bright as the calculated light at their place. */
  function alive(material, leaf) {
    material.clippingPlanes = [G.clip];
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, {time: G.time, field: G.mapUniform, tent: G.size, top: G.top, tall: G.tall});
      shader.vertexShader = 'uniform float time;varying vec3 place;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        ${leaf ? 'float tip=length(position.xz);transformed.y+=sin(time*1.7+instanceMatrix[3].x*.21+instanceMatrix[3].z*.17+tip*2.)*.035*tip;' : ''}`)
        .replace('#include <project_vertex>', `vec4 mvPosition=instanceMatrix*vec4(transformed,1.);
        float high=max(0.,mvPosition.y-30.);mvPosition.x+=sin(time*1.1+mvPosition.x*.02)*high*.01;place=mvPosition.xyz;
        mvPosition=modelViewMatrix*mvPosition;gl_Position=projectionMatrix*mvPosition;`);
      shader.fragmentShader = 'uniform sampler2D field;uniform vec2 tent;uniform float top,tall;varying vec3 place;\n' + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        float got=${miniature ? '105.' : 'texture2D(field,clamp(place.xz/tent+.5,.02,.98)).r*exp(-1.5*clamp((top-place.y)/tall,0.,1.))'};
        diffuseColor.rgb*=.16+1.35*smoothstep(0.,130.,got);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.95,.62),.55*smoothstep(150.,230.,got));`);
    };
    return material;
  }

  /* Tent, pots, plants and lamps. Rebuilt only when one of them changes. */
  function build(tent) {
    if (G.root) { G.scene.remove(G.root); SceneMaterials.disposeTree(G.root, [G.mapSkin, G.cutSkin]); }
    G.renderer.shadowMap.needsUpdate = true;
    const root = G.root = new T.Group(); G.scene.add(root);
    const {W, D, H} = tent, dummy = new T.Object3D(), up = new T.Vector3(0, 1, 0), v = new T.Vector3(), next = random(11);
    G.tent = tent; G.size.value.set(W, D); G.top.value = tent.canopy.top; G.tall.value = tent.canopy.top - tent.canopy.bottom;

    const wall = width => SceneMaterials.surface(T, 'foil', 0xd7d8e1, width, H, {side: T.FrontSide});
    const lining = wall(W), sideWall = wall(D);
    const pole = solid(0x272330, {roughness: .32, metalness: .46});
    const tone = SceneMaterials.surface(T, 'oxford', TONES[tent.tone] || TONES.steel, W, 26);
    /* The lining is brightest a little below the lamp. */
    lining.onBeforeCompile = shader => {
      shader.uniforms.lampY = G.lampAt; shader.uniforms.power = G.lampPower;
      shader.vertexShader = 'varying vec3 place;\n' + shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nplace=(modelMatrix*vec4(transformed,1.)).xyz;');
      shader.fragmentShader = 'uniform float lampY,power;varying vec3 place;\n' + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        float down=lampY-place.y,lit=smoothstep(-4.,22.,down)*exp(-max(0.,down-22.)/65.);diffuseColor.rgb*=.34+vec3(1.5,1.36,1.05)*lit*power;`);
    };
    sideWall.onBeforeCompile = lining.onBeforeCompile;
    mesh(root, new T.PlaneGeometry(W, H), lining, [0, H / 2, -D / 2]);
    for (const side of [-1, 1]) mesh(root, new T.PlaneGeometry(D, H), sideWall, [side * W / 2, H / 2, 0]).rotation.y = -side * Math.PI / 2;
    mesh(root, new T.BoxGeometry(W + 6, 5, D + 6), tone, [0, -3.5, 0]);
    mesh(root, new T.PlaneGeometry(W, D), SceneMaterials.surface(T, 'vinyl', 0x494553, W, D), [0, -.6, 0]).rotation.x = -Math.PI / 2;
    if (tent.door) mesh(root, new T.BoxGeometry(tent.door.w, 6, 3), solid(0xe5383b, {roughness: .5}), [tent.door.x, -2.5, D / 2 + 3.5], false);
    for (const x of [-1, 1]) for (const z of [-1, 1]) mesh(root, new T.CylinderGeometry(1.4, 1.4, H, 10), pole, [x * W / 2, H / 2, z * D / 2]);
    G.roof = new T.Group(); root.add(G.roof);
    for (const z of [-1, 1]) mesh(G.roof, new T.CylinderGeometry(1.4, 1.4, W, 10), pole, [0, H, z * D / 2]).rotation.z = Math.PI / 2;
    for (const x of [-1, 1]) mesh(G.roof, new T.CylinderGeometry(1.4, 1.4, D, 10), pole, [x * W / 2, H, 0]).rotation.x = Math.PI / 2;

    const clippingPlanes = [G.clip];
    SceneDetails.liningSeams(T, root, W, D, H);
    const shell = SceneMaterials.surface(T, 'plastic', 0x393640, 64, 24, {clippingPlanes});
    const dirt = SceneMaterials.surface(T, 'coco', 0x6a462d, 25, 25, {clippingPlanes});
    SceneDetails.drainTray(T, root, tent.pots, tent.area, W, D, {clippingPlanes});
    for (const pot of tent.pots) SceneDetails.closedPot(T, root, pot, shell, dirt);

    const {leafShape, budShape, growPlant} = PotScene.shapes();
    if (tent.drying) {
      const railY = H * .78, count = Math.min(tent.drying, 16);
      mesh(root, new T.BoxGeometry(W * .88, 1, 1), pole, [0, railY, 0]);
      const foliage = solid(0x697947), shape = budShape();
      for (let i = 0; i < count; i++) {
        const x = ((i + .5) / count - .5) * W * .82;
        mesh(root, new T.CylinderGeometry(.3, .3, H * .16, 5), pole, [x, railY - H * .08, 0], false);
        for (let j = 0; j < 3; j++) {
          const branch = mesh(root, shape, foliage, [x + (j - 1) * 2, railY - H * (.12 + j * .027), j - 1], false);
          branch.scale.set(3.2, H * .026, 3.2);
          branch.rotation.z = (j - 1) * .27;
        }
      }
    }
    const all = tent.pots.map((at, i) => ({at, kind: growPlant(3 + 14 * (i % 3), at.size, at.flower, at.plantR * 1.25), turn: i * 1.9}));
    const total = name => all.reduce((sum, plant) => sum + plant.kind[name].length, 0), counts = {leaves: 0, stems: 0, buds: 0}, color = new T.Color();
    const leaf = new T.InstancedMesh(leafShape(), alive(SceneMaterials.surface(T, 'leaf', 0xffffff, 1, 1, {vertexColors: true}), true), total('leaves')), stem = new T.InstancedMesh(new T.CylinderGeometry(.6, 1, 1, 7), alive(solid(0x6f9a4a), false), total('stems'));
    const bud = total('buds') ? new T.InstancedMesh(budShape(), alive(solid(0xffffff, {roughness: .75, vertexColors: true}), false), total('buds')) : null;
    for (const plant of all) {
      const grown = plant.at.plantH / plant.kind.height, group = new T.Matrix4().makeRotationY(plant.turn).scale(new T.Vector3(1, grown, 1)).setPosition(plant.at.x, plant.at.H, plant.at.z), put = (list, item, tint) => { dummy.updateMatrix(); list.setMatrixAt(item, dummy.matrix.premultiply(group)); if (tint) list.setColorAt(item, tint); };
      for (const [place, turn, tilt, scale] of plant.kind.leaves) { dummy.position.set(...place); dummy.rotation.set(SceneDetails.leafTilt(tilt, plant.at.state), turn, 0, 'YXZ'); dummy.scale.setScalar(scale); put(leaf, counts.leaves++, SceneDetails.leafTint(color, plant.at.state, next)); }
      for (const [a, b, thick] of plant.kind.stems) { v.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const l = v.length(); dummy.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); dummy.quaternion.setFromUnitVectors(up, v.normalize()); dummy.scale.set(thick, l, thick); put(stem, counts.stems++); }
      for (const [place, turn, scale] of plant.kind.buds) { dummy.position.set(...place); dummy.rotation.set(0, turn, 0); dummy.scale.setScalar(scale); put(bud, counts.buds++, color.setHSL(.25 - .05 * clamp(plant.at.flower / 60), .4, .52 + next() * .1)); }
    }
    for (const item of [leaf, stem, bud]) if (item) { item.castShadow = item.receiveShadow = true; item.frustumCulled = false; root.add(item); }

    /* Lamps: frames with light bars, hanging from the roof. */
    G.lamps = tent.lamps.map(lamp => {
      const group = new T.Group(), bars = Math.max(2, Math.round(lamp.w / 17)), glow = new T.MeshStandardMaterial({color: 0xfff6e2, emissive: 0xffe3a6, emissiveIntensity: 3}), rope = solid(0x8d8996);
      group.position.set(lamp.x, 0, lamp.z); root.add(group);
      SceneDetails.lamp(T, group, lamp.w, lamp.d, bars, glow);
      const ropes = [-1, 1].map(x => mesh(root, new T.CylinderGeometry(.35, .35, 1, 5), rope, [lamp.x + x * lamp.w * .4, 0, lamp.z], false));
      return {group, glow, ropes, lamp};
    });

    /* The map lies on the plant tops, the cut stands in one row. */
    const map = mesh(root, new T.PlaneGeometry(W, D).rotateX(-Math.PI / 2), G.mapSkin, [0, tent.canopy.top + 1, 0], false); G.mapSkin.uniforms.flip.value = 1; map.renderOrder = 3; G.mapPlane = map;
    G.row = tent.pots.map(pot => pot.z).filter(z => z <= 1).sort((a, b) => b - a)[0] ?? 0;
    G.cutPlane = mesh(root, new T.PlaneGeometry(W, 1), G.cutSkin, [0, 0, G.row], false); G.cutPlane.renderOrder = 2;
    G.sun.position.set(W * .08, H + 40, D * .3); G.sun.target.position.set(0, 0, 0);
    Object.assign(G.sun.shadow.camera, {left: -W * .6, right: W * .6, top: D, bottom: -D, near: 5, far: H + 120}); G.sun.shadow.camera.updateProjectionMatrix();
    G.front.position.set(W * .3, H * .7, D * 3);
  }

  /* New light: map over the canopy, cut, lamp height and power. */
  function show(tent, view) {
    if (G.look !== view) { G.look = view; G.view.go(POSE[view]); }
    const y = tent.lamps[0]?.y ?? tent.H - 16;
    if (!tent.preview) fill(G.map, LightModel.map(tent, tent.canopy.top, MX, MZ));
    if (view === 'cut') fill(G.cut, LightModel.slice(tent, G.row, y, MX, SY));
    G.cutPlane.scale.y = y; G.cutPlane.position.y = y / 2;
    G.lamps.forEach((item, i) => {
      const lamp = tent.lamps[i], long = tent.H - y - 4; item.group.position.y = y; item.power = lamp.on ? lamp.watt / (lamp.max || lamp.watt) : 0;
      for (const rope of item.ropes) { rope.scale.y = long; rope.position.y = y + 4 + long / 2; }
    });
    G.power = Math.max(0, ...G.lamps.map(item => item.power)); G.lampAt.value = y; G.lampPower.value = G.power;
  }

  const follow = (from, to, dt, speed) => from + (to - from) * Math.min(1, dt * speed);
  function draw(now, jump) {
    if (!G?.root) return;
    const dt = jump ? 9 : Math.min(.1, Math.max(0, now - G.last) / 1000) || .016, {W, D, H, canopy} = G.tent; G.last = now; G.time.value = calm() ? 0 : now / 1000;
    for (const key in G.mix) G.mix[key] = follow(G.mix[key], G.look === key ? 1 : 0, dt, 5);
    const {top, cut} = G.mix, tentView = G.mix.tent;
    G.mapSkin.uniforms.alpha.value = .5 * tentView + .84 * top; G.mapPlane.visible = !G.tent.preview && tentView + top > .02;
    G.cutSkin.uniforms.alpha.value = .96 * cut; G.cutPlane.visible = cut > .02; G.clip.constant = G.look === 'cut' ? G.row + 24 : 9999;
    G.roof.visible = top < .5;
    G.sun.intensity = .4 + 2.6 * G.power; G.sky.intensity = (miniature && G.tent.light === 'off' ? .35 : G.tent.preview ? 1.25 : .5) + 1.15 * G.power;
    for (const item of G.lamps) {
      item.group.visible = top < .4; for (const rope of item.ropes) rope.visible = top < .4; item.glow.emissiveIntensity = .2 + 3.4 * item.power;
    }
    const aspect = G.camera.aspect, tan = Math.tan(G.camera.fov * Math.PI / 360), fit = (wide, tall) => Math.max(tall / 2, wide / 2 / aspect) / tan;
    const far = {tent: fit(W * 1.1, H * 1.3) + D * .5, top: fit(W * 1.08, D * 1.5) + 10, cut: fit(W * 1.06, H * 1.14) + D * .5}, target = {tent: H * .47, top: canopy.top, cut: H * .5}, blend = list => list.tent * tentView + list.top * top + list.cut * cut;
    const sum = tentView + top + cut || 1;
    if (miniature) {
      const distance = far.tent;
      G.camera.position.set(distance * .25, H * .64, distance * .97);
      G.camera.lookAt(0, H * .47, 0);
    } else G.view.frame(G.camera, dt, {at: [0, blend(target) / sum, 0], far: blend(far) / sum, /* Room for the buttons at the bottom. */ shift: 30, box: {W, D, H}, walk: View3D.inTent({W, D, H})});
    G.renderer.render(G.scene, G.camera);
  }
  /* Where a place in the tent lies in the picture, in CSS pixels. */
  const spot = (x, y, z) => View3D.project(G.camera, G.canvas, [x, y, z]);
  function resize(box) {
    if (!G) return; const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return;
    G.renderer.setPixelRatio(View3D.sharpness()); G.renderer.setSize(w, h, false); G.camera.aspect = w / h; draw(performance.now());
  }
  return {
    /* Puts the canvas into the box. False when the device has no WebGL. */
    mount(box, key) { try { if (!G) init(); box.prepend(G.canvas); if (G.view.mount(box, key)) G.view.go(POSE[G.look], true); resize(box); return true; } catch (error) { console.warn('3D', error); G = null; return false; } },
    capture(target, tent, now) {
      if (!G) init();
      if (G.tent !== tent) { build(tent); show(tent, 'tent'); }
      const {width, height} = target;
      if (G.canvas.width !== width || G.canvas.height !== height) {
        G.renderer.setSize(width, height, false);
        G.camera.aspect = width / height;
        G.camera.updateProjectionMatrix();
      }
      draw(now, true);
      const ctx = target.getContext('2d');
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(G.canvas, 0, 0);
    },
    say(text) { G?.canvas.setAttribute('aria-label', text); },
    build, show, draw, spot, resize, front() { G?.view.go(); }, get view() { return G?.view; }, get ready() { return !!G?.root; }, get row() { return G.row; },
  };
}
const LightScene = createLightScene();
