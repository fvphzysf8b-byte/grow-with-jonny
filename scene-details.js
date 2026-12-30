/* Small hardware and construction details shared by the 3D views. Coordinates in cm. */
const SceneDetails = (() => {
  const metal = (T, color) => new T.MeshStandardMaterial({color, metalness: .36, roughness: .39});
  const plastic = (T, color) => new T.MeshStandardMaterial({color, roughness: .58});
  const place = (parent, item, x, y, z) => { item.position.set(x, y, z); parent.add(item); return item; };
  const mesh = (T, parent, shape, skin, x, y, z) => place(parent, new T.Mesh(shape, skin), x, y, z);
  const box = (T, parent, skin, w, h, d, x, y, z) => mesh(T, parent, new T.BoxGeometry(w, h, d), skin, x, y, z);

  function batch(T, parent, shape, skin, list) {
    const group = new T.InstancedMesh(shape, skin, list.length), transform = new T.Object3D();
    list.forEach(([x, y, z, turn = 0], i) => {
      transform.position.set(x, y, z); transform.rotation.z = turn; transform.updateMatrix();
      group.setMatrixAt(i, transform.matrix);
    });
    parent.add(group);
    return group;
  }

  /* Fins, driver and individual LED packages move with the actual lamp fixture. */
  function lamp(T, group, w, d, bars, glow) {
    const shell = metal(T, 0xb9c2c8), fin = metal(T, 0x737e85), cap = plastic(T, 0x363e43);
    const board = plastic(T, 0xb5ab91), cable = plastic(T, 0x292c30);
    const rails = Array.from({length: bars}, (_, i) => (i + .5 - bars / 2) * w / bars);
    const count = Math.max(4, Math.min(24, Math.round(d / 4)));
    batch(T, group, new T.BoxGeometry(5, 2.3, d), shell, rails.map(x => [x, 1.65, 0]));
    batch(T, group, new T.BoxGeometry(3.65, .34, d * .95), board, rails.map(x => [x, .34, 0]));
    batch(T, group, new T.BoxGeometry(5.15, 2.5, 1.3), cap, rails.flatMap(x => [-1, 1].map(side => [x, 1.65, side * (d / 2 - .3)])));
    batch(T, group, new T.BoxGeometry(.48, .72, d * .94), fin, rails.flatMap(x => [-1.6, 0, 1.6].map(offset => [x + offset, 3.04, 0])));
    batch(T, group, new T.BoxGeometry(2.02, .38, 1.6), glow, rails.flatMap(x => Array.from({length: count}, (_, i) => [x, .06, ((i + .5) / count - .5) * d * .91])));
    for (const z of [-d * .32, d * .32]) box(T, group, shell, w, 1.8, 3.6, 0, 4.12, z);
    const driver = Math.min(45, w * .56);
    box(T, group, cap, driver, 3.4, Math.min(9, d * .24), 0, 6.72, d * .32);
    box(T, group, shell, driver * .78, .15, Math.min(5.5, d * .15), 0, 8.48, d * .32);
    const lead = new T.CatmullRomCurve3([[driver / 2, 6.8, d * .32], [w * .42, 5.2, d * .28], [w * .44, 4.6, d * .07]].map(point => new T.Vector3(...point)));
    mesh(T, group, new T.TubeGeometry(lead, 14, .32, 6), cable, 0, 0, 0);
  }

  /* Taped seams stay one-sided like the lining behind them. */
  function liningSeams(T, root, W, D, H) {
    const tape = SceneMaterials.surface(T, 'seam', 0x9ca6aa, 130, 3, {side: T.FrontSide});
    const edge = SceneMaterials.surface(T, 'oxford', 0x87938c, 28, 12);
    const seam = (parent, width, x, y, z, turn = 0) => {
      const strip = mesh(T, parent, new T.PlaneGeometry(width, 2.1), tape, x, y, z);
      strip.rotation.z = turn;
    };
    for (const y of [8, H - 12]) seam(root, W - 3, 0, y, -D / 2 + .21);
    for (const x of [-W / 2 + 5, W / 2 - 5]) seam(root, H - 14, x, H / 2, -D / 2 + .25, Math.PI / 2);
    for (const side of [-1, 1]) {
      const wall = place(root, new T.Group(), side * (W / 2 - .23), 0, 0);
      wall.rotation.y = -side * Math.PI / 2;
      for (const y of [8, H - 12]) seam(wall, D - 3, 0, y, 0);
      seam(wall, H - 14, side * (D / 2 - 5), H / 2, 0, Math.PI / 2);
    }
    const rails = [[0, -D / 2 + 1, W, 2], [0, D / 2 - 1, W, 2], [-W / 2 + 1, 0, 2, D], [W / 2 - 1, 0, 2, D]];
    for (const [x, z, w, d] of rails) box(T, root, edge, w, 1.1, d, x, -1.65, z);
  }

  function zip(T, root, width, height, color) {
    const strap = plastic(T, color), teeth = metal(T, 0xc5c8c0), pullSkin = metal(T, 0x8c9799);
    const columns = [-width / 2, width / 2];
    for (const x of columns) box(T, root, strap, 1.9, height, .65, x, height / 2, 0);
    box(T, root, strap, width + 1.9, 1.9, .65, 0, height, 0);
    const line = (length, position) => {
      const count = Math.ceil(length / 1.5);
      return Array.from({length: count}, (_, i) => position((i + .5) * length / count));
    };
    const pieces = columns.flatMap(x => line(height, y => [x, y, .43]));
    pieces.push(...line(width, x => [x - width / 2, height, .43, Math.PI / 2]));
    batch(T, root, new T.BoxGeometry(.91, .61, .32), teeth, pieces);
    box(T, root, pullSkin, 2.6, 1.9, 1, columns[1], height - 6, .75);
    const pull = mesh(T, root, new T.TorusGeometry(1.05, .23, 8, 14), pullSkin, columns[1] + .5, height - 8, 1.15);
    pull.scale.y = 1.55;
  }

  function zipCurve(T, root, points, width) {
    const curve = new T.CatmullRomCurve3(points.map(point => new T.Vector3(...point)), false, 'catmullrom', .2);
    const skin = metal(T, 0x909a9b), count = Math.ceil(curve.getLength() / 2.4);
    const pieces = Array.from({length: count}, (_, i) => {
      const t = (i + .5) / count, at = curve.getPointAt(t), dir = curve.getTangentAt(t);
      return [at.x, at.y, at.z + width * .75, Math.atan2(-dir.x, dir.y)];
    });
    batch(T, root, new T.BoxGeometry(width * 1.65, 1, .34), skin, pieces);
    const pull = curve.getPointAt(.94);
    const ring = mesh(T, root, new T.TorusGeometry(1.05, .26, 7, 14), skin, pull.x, pull.y, pull.z + width + .15);
    ring.scale.y = 1.45;
  }

  /* Corrugation follows the existing hose path and endpoints. */
  function hose(T, parent, points, radius, skin) {
    const curve = new T.CatmullRomCurve3(points.map(point => new T.Vector3(...point)), false, 'catmullrom', .2);
    const rings = Math.max(20, Math.min(144, Math.round(curve.getLength() / 1.65)));
    const spokes = 12, shape = new T.TubeGeometry(curve, rings, radius, spokes);
    const at = shape.attributes.position, normal = shape.attributes.normal;
    for (let ring = 0, i = 0; ring <= rings; ring++) for (let spoke = 0; spoke <= spokes; spoke++, i++) {
      const ridge = radius * (ring % 2 ? .14 : -.055);
      at.setXYZ(i, at.getX(i) + ridge * normal.getX(i), at.getY(i) + ridge * normal.getY(i), at.getZ(i) + ridge * normal.getZ(i));
    }
    shape.computeVertexNormals();
    return mesh(T, parent, shape, skin, 0, 0, 0);
  }

  function grille(T, fan, skin) {
    for (const radius of [10.1, 7.8, 5.4]) mesh(T, fan, new T.TorusGeometry(radius, .19, 5, 28), skin, 0, 0, 1.4);
    batch(T, fan, new T.BoxGeometry(.23, 22.2, .29), skin, Array.from({length: 6}, (_, i) => [0, 0, 1.45, i * Math.PI / 6]));
    mesh(T, fan, new T.CylinderGeometry(2.2, 2.2, .56, 20).rotateX(Math.PI / 2), skin, 0, 0, 1.85);
  }

  /* A single tray follows the planting area and covers every pot footprint. */
  function drainTray(T, parent, pots, area, W, D, options = {}) {
    const axis = (key, size, limit) => {
      const room = limit / 2, middle = area[key], half = area[size] * .38;
      const edges = pots.map(pot => [pot[key] - (pot[size] ?? 2 * pot.R) / 2, pot[key] + (pot[size] ?? 2 * pot.R) / 2]);
      return [
        Math.max(-room, Math.min(middle - half, ...edges.map(([low]) => low - 4))),
        Math.min(room, Math.max(middle + half, ...edges.map(([, high]) => high + 4))),
      ];
    };
    const [left, right] = axis('x', 'w', W), [back, front] = axis('z', 'd', D);
    const w = right - left, d = front - back, floor = -.26, rim = Math.min(1.1, w * .1, d * .1);
    const group = place(parent, new T.Group(), (left + right) / 2, 0, (back + front) / 2);
    group.name = 'Abtropfwanne';
    const base = SceneMaterials.surface(T, 'tray', 0x3f5154, w, d, options);
    const edge = SceneMaterials.surface(T, 'tray', 0x596a70, w, 4, options);
    const floorMesh = box(T, group, base, w, .4, d, 0, floor - .2, 0);
    floorMesh.receiveShadow = true;
    for (const sign of [-1, 1]) {
      box(T, group, edge, w, 3.2, rim, 0, floor + 1.6, sign * (d - rim) / 2).receiveShadow = true;
      box(T, group, edge, rim, 3.2, d - 2 * rim, sign * (w - rim) / 2, floor + 1.6, 0).receiveShadow = true;
    }
    const ribs = Math.max(1, Math.round((w - 2 * rim) / 12));
    batch(T, group, new T.BoxGeometry(rim * .62, .31, d - 2 * rim), edge,
      Array.from({length: ribs}, (_, i) => [((i + .5) / ribs - .5) * (w - 2 * rim), floor + .155, 0])).receiveShadow = true;
    return {left: left + rim, right: right - rim, back: back + rim, front: front - rim, floor};
  }

  function closedPot(T, parent, p, shell, dirt) {
    const {x, z, R, H, rect, w, d} = p;
    const body = rect ? new T.BoxGeometry(w, H, d) : new T.CylinderGeometry(R, R * .94, H, 28, 1, true);
    const top = rect ? new T.PlaneGeometry(w * .92, d * .92) : new T.CircleGeometry(R * .97, 28);
    const side = mesh(T, parent, body, shell, x, H / 2, z), surface = mesh(T, parent, top.rotateX(-Math.PI / 2), dirt, x, H + .02, z);
    side.castShadow = side.receiveShadow = surface.receiveShadow = true;
    if (rect) for (const [wide, deep, dx, dz] of [[w, 1.2, 0, d / 2 - .6], [w, 1.2, 0, .6 - d / 2], [1.2, d - 2.4, w / 2 - .6, 0], [1.2, d - 2.4, .6 - w / 2, 0]]) {
      const rim = box(T, parent, shell, wide, 1.4, deep, x + dx, H, z + dz);
      rim.receiveShadow = true;
    }
  }

  const leafTilt = (tilt, state) => tilt + (state === 'droop' ? .62 : 0);
  function leafTint(color, state, random) {
    if (state === 'yellow') return color.setHSL(.12 + random() * .065, .57 + random() * .13, .43 + random() * .12);
    if (state === 'pale') return color.setHSL(.16 + random() * .045, .48 + random() * .17, .45 + random() * .14);
    return color.setHSL(.29 + random() * .035, .5 + random() * .12, .26 + random() * .1);
  }

  function propagationDomes(T, parent, domes = []) {
    for (const {x,z,y,w,d,h,plants = []} of domes) {
      const tray = Math.min(4,h*.23);
      box(T,parent,plastic(T,0x56493d),w,tray,d,x,y+tray/2,z);
      if (plants.length) {
        const area = {x,z,w:w*.85,d:d*.8};
        const positions = tentPotPlaces(plants.length,area);
        const spacing = Math.min(area.w,area.d,Math.sqrt(area.w*area.d/plants.length));
        const radius = Math.min(spacing*.27,h*.12), base = y+tray, clear = h-tray;
        const soil = plastic(T,0x684d38), seed = plastic(T,0xb6a079), stem = plastic(T,0x488744);
        const leaf = new T.SphereGeometry(1,8,6), young = plastic(T,0xa0c85e), cutting = plastic(T,0x4d994c);
        const plug = new T.CylinderGeometry(radius,radius*.85,radius,8);
        plants.forEach((state,index) => {
          const at = positions[index], px = at.x, pz = at.z, soilTop = base+radius;
          mesh(T,parent,plug,soil,px,base+radius/2,pz);
          if (state === 'seed') {
            mesh(T,parent,leaf,seed,px,soilTop,pz).scale.set(radius*.28,radius*.19,radius*.24);
            return;
          }
          const clone = state === 'cutting', tall = clear*(clone ? .62 : .35), turn = index*2.4;
          mesh(T,parent,new T.CylinderGeometry(radius*.065,radius*.09,tall,6),stem,px,soilTop+tall/2,pz);
          const tiers = clone ? [.58,.91] : [.88];
          for (const [tier,portion] of tiers.entries()) {
            const branches = clone ? 3 : 2;
            for (let k=0;k<branches;k++) {
              const angle = turn+k*2*Math.PI/branches+tier*.75, spread = radius*(clone?1.12:.72);
              const blade = mesh(T,parent,leaf,clone?cutting:young,px+Math.cos(angle)*spread,soilTop+tall*portion,pz+Math.sin(angle)*spread);
              blade.scale.set(spread*1.1,radius*.11,spread*(clone ? .38 : .57));
              blade.rotation.y=-angle;
            }
          }
        });
      }
      const hood = new T.MeshStandardMaterial({color:0xafebe2,transparent:true,opacity:.32,roughness:.22,depthWrite:false,side:T.DoubleSide});
      const cover = box(T,parent,hood,w*.95,h-tray,d*.95,x,y+(h+tray)/2,z);
      const edges = new T.LineSegments(new T.EdgesGeometry(cover.geometry),new T.LineBasicMaterial({color:0x9fe5d6}));
      cover.add(edges);
      box(T,parent,plastic(T,0x60897c),w*.2,Math.min(1,h*.08),d*.2,x,y+h,z);
    }
  }

  return {propagationDomes, lamp, liningSeams, zip, zipCurve, hose, grille, drainTray, closedPot, leafTilt, leafTint};
})();
