/* Seamless material maps for the 3D views. UV scale is set in centimeters at the mesh.
   These surfaces belong to the scene and do not enter any simulation calculation. */
const SceneMaterials = (() => {
  const size = 256, turn = 2 * Math.PI, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const wave = x => Math.sin(x * turn);
  const fraction = x => x - Math.floor(x);
  const hash = (x, y) => fraction(Math.sin(x * 127.1 + y * 311.7) * 43758.5453);
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = t => t * t * (3 - 2 * t);

  function noise(x, y, period) {
    const i = Math.floor(x), j = Math.floor(y), u = smooth(fraction(x)), v = smooth(fraction(y));
    const at = (a, b) => hash((a + period) % period, (b + period) % period);
    return mix(mix(at(i, j), at(i + 1, j), u), mix(at(i, j + 1), at(i + 1, j + 1), u), v) - .5;
  }

  const weave = (u, v) => {
    const warp = wave(u * 16), weft = wave(v * 16);
    return warp * weft * .62 + (Math.abs(warp) + Math.abs(weft) - 1) * .38;
  };
  const relief = (u, v) => {
    const ripple = .16 * wave(v * 3) + .09 * wave(u * 2 + v * 3) + .054 * wave(u * 11 - v * 7);
    const a = Math.abs(wave((u + v) * 4 + ripple)), b = Math.abs(wave((u - v) * 4 - ripple));
    return Math.pow(a * b, .32);
  };
  const materials = {
    foil: {cm: 44, roughness: .42, metalness: .24, bump: .19, sample(u, v, grain, cloud) {
      // Raised diamonds with broad folds and narrow creases.
      const rise = relief(u, v), edge = rise - relief(u + .007, v - .007);
      const folds = .6 * wave(u * 2 + v * 3 + cloud) + .4 * wave(v * 6 - u + cloud);
      return 190 + 39 * rise + 123 * edge + 23 * folds + 33 * cloud + 24 * grain;
    }},
    oxford: {cm: 26, roughness: .92, bump: .12, sample: (u, v, grain, cloud) => 184 + 34 * weave(u, v) + 32 * cloud + 12 * grain},
    seam: {cm: 14, roughness: .67, bump: .05, sample(u, v, grain, cloud) {
      const stitch = Math.pow(Math.max(0, wave(u * 12 + v * 2)), 2);
      const rail = Math.max(0, 1 - Math.abs(v - .21) * 32, 1 - Math.abs(v - .79) * 32);
      return 167 + 62 * rail * stitch + 23 * cloud + 11 * grain;
    }},
    filter: {cm: 18, roughness: .72, metalness: .18, bump: .15, sample(u, v, grain) {
      const hole = Math.hypot(fraction(u * 13 + Math.floor(v * 15) * .5) - .5, fraction(v * 15) - .5);
      return 198 - 105 * (1 - smooth(clamp((hole - .16) / .16, 0, 1))) + 15 * grain;
    }},
    tray: {cm: 32, roughness: .37, metalness: .06, bump: .075, sample(u, v, grain, cloud) {
      const streaks = noise(u * 36, v * 36, 36) * 13 + wave(u * 12 + cloud * .2) * 6;
      return 220 + streaks + 26 * cloud + 21 * grain;
    }},
    plastic: {cm: 24, roughness: .48, bump: .06, sample: (u, v, grain, cloud) => 218 + 15 * wave(u * 18) + 17 * cloud + 16 * grain},
    coco: {cm: 20, roughness: .96, bump: .22, sample(u, v, grain, cloud) {
      const grit = noise(u * 48, v * 48, 48), fiber = Math.pow(Math.max(0, wave(u * 19 + v * 17 + cloud)), 16) * Math.max(0, grain + .25);
      return 161 + 95 * grit + 57 * cloud + 47 * fiber + 32 * grain;
    }},
    leaf: {cm: 1, roughness: .56, bump: .018, sample(u, v, grain, cloud) {
      const across = Math.abs(u - .5), spine = 1 - smooth(clamp(across / .045, 0, 1));
      const angle = fraction((v - across * .22) * 11), branches = Math.pow(1 - angle, 15);
      return 196 + 42 * spine + 27 * branches + 32 * cloud + 13 * grain;
    }},
    vinyl: {cm: 60, roughness: .74, bump: .08, sample: (u, v, grain, cloud) => 201 + 27 * cloud + 26 * grain + 10 * wave(u * 2 + .12 * wave(v))},
    tile: {cm: 60, roughness: .8, bump: .13, sample(u, v, grain, cloud) {
      const edge = Math.min(u, 1 - u, v, 1 - v), stone = 217 + 40 * cloud + 19 * grain;
      return mix(117 + 16 * grain, stone, smooth(clamp((edge - .009) / .018, 0, 1)));
    }},
    plaster: {cm: 84, roughness: .96, bump: .12, sample: (_, __, grain, cloud) => 225 + 31 * cloud + 23 * grain},
    linen: {cm: 24, roughness: .96, bump: .1, sample: (u, v, grain, cloud) => 222 + 23 * weave(u, v) + 19 * cloud + 10 * grain},
  };
  const pixels = new Map();
  let leafDetail;

  function loadLeafDetail() {
    return leafDetail ??= new Promise(resolve => {
      const image = new Image();
      image.onerror = () => resolve(null);
      image.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = canvas.height = size;
          const ctx = canvas.getContext('2d', {willReadFrequently: true});
          // Follow the central vein of the leaf image already used on „Heute“.
          for (let row = 0; row < size; row++) {
            const t = row / (size - 1);
            const x = mix(.91, .21, t);
            const center = .444 + .142 * t;
            const width = .048 + .17 * Math.pow(Math.sin(Math.PI * t), .8);
            ctx.save();
            ctx.translate(size, row);
            ctx.rotate(Math.PI / 2);
            ctx.drawImage(image, x * image.width, (center - width / 2) * image.height,
              1, width * image.height, 0, 0, 1, size);
            ctx.restore();
          }
          const rgba = ctx.getImageData(0, 0, size, size).data;
          const luminance = new Float32Array(size * size);
          for (let i = 0; i < luminance.length; i++) {
            luminance[i] = rgba[i * 4] * .21 + rgba[i * 4 + 1] * .72 + rgba[i * 4 + 2] * .07;
          }
          const data = new Uint8Array(rgba.length);
          for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
            const i = y * size + x;
            // Keep the fine detail while removing the broad lighting gradient.
            const base = (luminance[y * size + Math.max(0, x - 10)] + luminance[y * size + Math.min(size - 1, x + 10)] +
              luminance[Math.max(0, y - 10) * size + x] + luminance[Math.min(size - 1, y + 10) * size + x]) / 4;
            const spine = Math.pow(Math.max(0, 1 - Math.abs(x / size - .5) * 16), 2);
            const value = clamp(Math.round(206 + (luminance[i] - base) * 1.8 + spine * 20), 125, 255);
            data.set([value, value, value, 255], i * 4);
          }
          resolve(data);
        } catch { resolve(null); }
      };
      image.src = 'assets/today-leaf-detail.webp';
    });
  }

  function applyLeafDetail(map) {
    let disposed = false;
    map.addEventListener('dispose', () => { disposed = true; });
    loadLeafDetail().then(data => {
      if (!data || disposed) return;
      map.image.data = data;
      map.needsUpdate = true;
    });
  }

  function surface(T, name, color, width, height, options = {}) {
    const {cm, roughness, metalness = 0, bump, sample} = materials[name];
    if (!pixels.has(name)) {
      const data = new Uint8Array(size * size * 4);
      for (let y = 0, offset = 0; y < size; y++) for (let x = 0; x < size; x++, offset += 4) {
        const u = x / size, v = y / size, grain = hash(x, y) - .5;
        const cloud = noise(u * 5, v * 5, 5) * .7 + noise(u * 13, v * 13, 13) * .3;
        const value = clamp(Math.round(sample(u, v, grain, cloud)), 24, 255);
        data.set([value, value, value, 255], offset);
      }
      pixels.set(name, data);
    }
    const map = new T.DataTexture(pixels.get(name), size, size);
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.repeat.set(Math.max(.5, width / cm), name === 'seam' ? 1 : Math.max(.5, height / cm));
    map.generateMipmaps = true;
    map.minFilter = T.LinearMipmapLinearFilter; map.magFilter = T.LinearFilter;
    map.anisotropy = 4;
    map.needsUpdate = true;
    if (name === 'leaf') applyLeafDetail(map);
    // A linear grayscale map can supply both tint variation and bump without a second upload.
    return new T.MeshStandardMaterial({color, map, bumpMap: bump ? map : null, bumpScale: bump, roughness, metalness, side: T.DoubleSide, ...options});
  }

  function disposeTree(root, keep = []) {
    const shapes = new Set(), skins = new Set();
    root.traverse(item => {
      if (item.geometry) shapes.add(item.geometry);
      for (const skin of [].concat(item.material || [])) if (!keep.includes(skin)) skins.add(skin);
    });
    for (const shape of shapes) shape.dispose();
    for (const skin of skins) { skin.map?.dispose(); skin.dispose(); }
  }

  return {surface, disposeTree};
})();
