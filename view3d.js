/* Moving around in 3D, the same in every simulation (pot, light, climate, whole room).
   From outside: one finger turns and tilts, two fingers zoom and shift, a double tap comes closer.
   Inside („Hineingehen“): drag to look around, the stick or a tap on the floor walks, two buttons change the height.
   Mouse: right button shifts, Ctrl + wheel zooms. Keys: arrows, + and -, Escape.
   A scene creates one view, tells it the pose from the front with every frame and asks due() whether to draw. Nothing is saved but the hints already seen. Units: cm. */
const View3D = (() => {
  const SEEN = 'gwj.view3d', TILT = [-.12, 1.545], ZOOM = [.6, 7], TAP = 8, EYE = 155;
  const HINTS = {look: 'Ein Finger dreht, zwei Finger zoomen', walk: 'Wischen zum Umsehen. Gehen mit dem Kreis oder mit einem Tipp auf den Boden'};
  const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), smooth = x => x * x * (3 - 2 * x);
  const views = [];
  /* Sharpness of the picture. Goes down when a device cannot keep up while the view moves. */
  let ratio = 0;
  const sharpness = () => ratio ||= Math.min(2, devicePixelRatio || 1);
  const seen = () => { try { return JSON.parse(localStorage.getItem(SEEN)) || {}; } catch { return {}; } };

  function create(canvas, redraw) {
    const V = {turn: 0, tilt: .1, zoom: 1, pan: [0, 0, 0]}, front = {turn: 0, tilt: .1}, me = {x: 0, y: EYE, z: 0, yaw: 0, pitch: 0}, pace = [0, 0, 0], stick = [0, 0], fingers = new Map(), keys = new Set();
    let goal = null, spin = [0, 0], walking = false, mix = 0, lift = 0, way = null, pose = null, fov = 30, stage = null, key = '', full = false, fullByWalk = false, tools = null, last = 0, tap = null, lastTap = null, held = 0;
    canvas.classList.add('v3-canvas'); canvas.tabIndex = 0;

    /* ---------- Fingers, mouse and keys ---------- */

    const perPixel = () => 2 * Math.tan(fov * Math.PI / 360) / Math.max(1, canvas.clientHeight);
    function rotate(dx, dy) {
      if (walking) { const k = perPixel() * 1.4; me.yaw += dx * k; me.pitch = clamp(me.pitch + dy * k, -1.35, 1.2); }
      else { V.turn -= dx * .0085; V.tilt = clamp(V.tilt + dy * .007, ...TILT); }
    }
    function shift(dx, dy) {
      if (!pose) return; const k = perPixel() * pose.far / V.zoom, s = Math.sin(V.turn), c = Math.cos(V.turn), up = Math.sin(V.tilt);
      const move = [-c * dx - s * up * dy, Math.cos(V.tilt) * dy, s * dx - c * up * dy], {W, D, H} = pose.box, low = [-W / 2, 0, -D / 2], high = [W / 2, H, D / 2];
      V.pan = V.pan.map((value, i) => clamp(value + move[i] * k, Math.min(0, low[i] - pose.at[i]), Math.max(0, high[i] - pose.at[i])));
    }
    /* The place between the fingers stays where it is. */
    function scale(factor, x, y) {
      const next = clamp(V.zoom * factor, ...ZOOM), real = next / V.zoom, dx = x - canvas.clientWidth / 2, dy = y - canvas.clientHeight / 2;
      shift(-dx * (1 - 1 / real), -dy * (1 - 1 / real)); V.zoom = next;
    }
    const place = event => { const box = canvas.getBoundingClientRect(); return [event.clientX - box.left, event.clientY - box.top]; };
    canvas.onpointerdown = event => {
      try { canvas.setPointerCapture(event.pointerId); } catch { /* The finger is gone already. */ }
      fingers.set(event.pointerId, {at: place(event), button: event.button, time: event.timeStamp}); goal = null; spin = [0, 0];
      tap = fingers.size === 1 && event.button === 0 ? {at: place(event), time: event.timeStamp} : null; hint(false);
    };
    canvas.onpointermove = event => {
      const finger = fingers.get(event.pointerId); if (!finger) return;
      const now = place(event), [dx, dy] = [now[0] - finger.at[0], now[1] - finger.at[1]], others = [...fingers.values()].filter(other => other !== finger);
      if (tap && Math.hypot(now[0] - tap.at[0], now[1] - tap.at[1]) > TAP) tap = null;
      if (others.length) {
        const other = others[0].at, before = Math.hypot(finger.at[0] - other[0], finger.at[1] - other[1]), after = Math.hypot(now[0] - other[0], now[1] - other[1]), middle = [(now[0] + other[0]) / 2, (now[1] + other[1]) / 2];
        if (walking) { walk((after - before) * .9, -dx / 2 * .6); } else { shift(dx / 2, dy / 2); if (before > 10) scale(after / before, ...middle); }
      } else if (!walking && (finger.button === 2 || event.shiftKey)) shift(dx, dy);
      else if (!tap) {
        rotate(dx, dy); const dt = Math.max(4, event.timeStamp - finger.time) / 1000;
        spin = [spin[0] * .6 + dx / dt * .4, spin[1] * .6 + dy / dt * .4];
      }
      if (dx || dy) finger.time = event.timeStamp; finger.at = now;
    };
    const lost = event => {
      const finger = fingers.get(event.pointerId); if (!finger) return; fingers.delete(event.pointerId);
      if (event.type !== 'pointerup' || fingers.size || event.timeStamp - finger.time > 60 || calm()) spin = [0, 0];
      if (event.type === 'pointerup' && tap && event.timeStamp - tap.time < 320) tapped(tap); tap = null; free();
    };
    canvas.onpointerup = canvas.onpointercancel = canvas.onlostpointercapture = lost;
    canvas.oncontextmenu = event => event.preventDefault();
    canvas.onwheel = event => {
      if (!event.ctrlKey && !full) return; event.preventDefault(); goal = null;
      const amount = -event.deltaY * (event.ctrlKey ? .01 : .0015); if (walking) walk(amount * 90, 0); else scale(Math.exp(amount), ...place(event)); held = performance.now();
    };
    function tapped({at, time}) {
      if (walking) return aim(at);
      if (lastTap && time - lastTap.time < 380 && Math.hypot(at[0] - lastTap.at[0], at[1] - lastTap.at[1]) < 40) {
        const before = {zoom: V.zoom, pan: V.pan}, near = V.zoom < 1.5; if (near) scale(2, ...at); const next = near ? {zoom: V.zoom, pan: V.pan} : {zoom: 1, pan: [0, 0, 0]};
        Object.assign(V, before); goal = {turn: V.turn, tilt: V.tilt, ...next}; lastTap = null;
      } else lastTap = {at, time};
    }
    /* A tap on the floor walks there. */
    function aim([x, y]) {
      const T = window.THREE, camera = pose?.camera; if (!camera || mix < 1) return;
      const ray = new T.Vector3(x / canvas.clientWidth * 2 - 1, 1 - y / canvas.clientHeight * 2, .5).unproject(camera).sub(camera.position).normalize(); if (ray.y > -.03) return;
      const far = Math.min(900, -camera.position.y / ray.y); way = {x: me.x + ray.x * far, z: me.z + ray.z * far};
    }
    const KEYS = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1], a: [-1, 0], d: [1, 0], w: [0, 1], s: [0, -1]};
    canvas.onkeydown = event => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (KEYS[event.key]) { keys.add(event.key); goal = null; event.preventDefault(); }
      else if ('+-'.includes(event.key) && !walking) { goal = null; scale(event.key === '+' ? 1.2 : 1 / 1.2, canvas.clientWidth / 2, canvas.clientHeight / 2); held = performance.now(); }
    };
    canvas.onkeyup = event => keys.delete(event.key); canvas.onblur = () => keys.clear();

    /* ---------- Buttons in the picture ---------- */

    function button(text, run, label) { const item = document.createElement('button'); item.type = 'button'; item.textContent = text; if (label) item.setAttribute('aria-label', label); item.onclick = run; return item; }
    function build() {
      const box = document.createElement('div'), pad = document.createElement('div'), knob = document.createElement('i'), rise = document.createElement('div'), note = document.createElement('p');
      box.className = 'v3-tools'; pad.className = 'v3-stick'; rise.className = 'v3-lift'; note.className = 'v3-hint'; pad.setAttribute('aria-hidden', 'true'); pad.append(knob);
      const into = button('Hineingehen', () => enter(!walking)), wide = button('', () => { full = !full; fullByWalk = false; dress(); }), home = button('Von vorne', () => go());
      wide.className = 'v3-wide'; into.className = 'v3-into'; box.append(wide, into, home);
      const hold = (text, label, way) => { const item = button(text, null, label); item.onpointerdown = event => { item.setPointerCapture(event.pointerId); lift = way; }; item.onpointerup = item.onpointercancel = item.onlostpointercapture = () => { lift = 0; }; item.onclick = event => { if (!event.detail) { me.y += way * 15; held = performance.now(); } }; item.oncontextmenu = event => event.preventDefault(); return item; };
      rise.append(hold('▲', 'Höher', 1), hold('▼', 'Tiefer', -1));
      const push = event => { const area = pad.getBoundingClientRect(), r = area.width / 2, x = (event.clientX - area.left - r) / (r * .72), y = (event.clientY - area.top - r) / (r * .72), far = Math.hypot(x, y), cut = far > 1 ? 1 / far : 1; stick[0] = x * cut; stick[1] = -y * cut; knob.style.transform = `translate(${stick[0] * r * .55}px,${-stick[1] * r * .55}px)`; };
      let finger = null; const release = event => { if (event.pointerId !== finger) return; finger = null; stick[0] = stick[1] = 0; knob.style.transform = ''; };
      pad.onpointerdown = event => { if (finger != null) return; finger = event.pointerId; pad.setPointerCapture(finger); way = null; hint(false); push(event); }; pad.onpointermove = event => { if (event.pointerId === finger) push(event); }; pad.onpointerup = pad.onpointercancel = pad.onlostpointercapture = release; pad.oncontextmenu = event => event.preventDefault();
      tools = {box, pad, rise, note, into, wide, home};
    }
    function dress() {
      if (!tools || !stage) return; const {pad, rise, into, wide} = tools;
      stage.classList.toggle('v3-full', full); stage.classList.toggle('v3-inside', walking); pad.hidden = rise.hidden = !walking; wide.hidden = walking && fullByWalk;
      into.textContent = walking ? 'Hinausgehen' : 'Hineingehen'; wide.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${full ? 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5' : 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'}"/></svg>`; wide.setAttribute('aria-label', full ? 'Vollbild beenden' : 'Vollbild'); if (!walking) { stick[0] = stick[1] = lift = 0; way = null; keys.clear(); }
      hint(true); free();
    }
    function hint(show) {
      if (!tools) return; const kind = walking ? 'walk' : 'look';
      if (!show && !tools.note.hidden) { try { localStorage.setItem(SEEN, JSON.stringify({...seen(), [kind]: 1})); } catch { /* It is shown again. */ } }
      tools.note.hidden = !show || !!seen()[kind]; tools.note.textContent = HINTS[kind];
    }

    /* ---------- Poses ---------- */

    /* Back to the front. Without a pose the last one. */
    function go(to, jump) { Object.assign(front, to); spin = [0, 0]; if (walking) enter(false); goal = {...front, zoom: 1, pan: [0, 0, 0]}; V.turn = Math.atan2(Math.sin(V.turn - front.turn), Math.cos(V.turn - front.turn)) + front.turn; if (jump || calm()) { Object.assign(V, goal); goal = null; } }
    function tiltTo(tilt) {
      if (walking) return;
      spin = [0, 0];
      goal = {...V, tilt: clamp(tilt, ...TILT)};
      if (calm()) { Object.assign(V, goal); goal = null; }
    }
    function enter(on) {
      if (on === walking || on && !pose?.walk) return; walking = on; spin = [0, 0]; pace.fill(0);
      if (on) { const {x, z, y = EYE, yaw = 0, pitch = -.12} = pose.walk.from; Object.assign(me, {x, y, z, yaw, pitch}); if (!full) full = fullByWalk = true; }
      else { if (fullByWalk) full = fullByWalk = false; goal = {...front, zoom: 1, pan: [0, 0, 0]}; }
      dress();
    }
    /* Steps along the view, as far as the place is free. */
    function walk(ahead, aside) { const s = Math.sin(me.yaw), c = Math.cos(me.yaw); return step(-s * ahead + c * aside, -c * ahead - s * aside); }
    function step(dx, dz) {
      if (!pose?.walk) return 0; const {free: open} = pose.walk, x = me.x, z = me.z, stuck = !open(x, z);
      if (stuck || open(x + dx, z)) me.x += dx; if (stuck || open(me.x, z + dz)) me.z += dz; return Math.hypot(me.x - x, me.z - z);
    }

    const still = () => Math.hypot(...pace) < 1 && !stick[0] && !stick[1] && !lift && !keys.size && !way;
    const busy = () => fingers.size > 0 || !!goal || Math.hypot(...spin) > 8 || mix > 0 && mix < 1 || walking && !still() || keys.size > 0 || performance.now() - held < 300;

    function advance(dt) {
      if (goal) {
        const part = 1 - Math.exp(-dt * 8); let off = 0; for (const name of ['turn', 'tilt', 'zoom']) { off = Math.max(off, Math.abs(goal[name] - V[name])); V[name] += (goal[name] - V[name]) * part; }
        V.pan = V.pan.map((value, i) => { off = Math.max(off, Math.abs(goal.pan[i] - value) / 100); return value + (goal.pan[i] - value) * part; }); if (off < .002) { Object.assign(V, goal, {pan: [...goal.pan]}); goal = null; }
      }
      if (!fingers.size && (spin[0] || spin[1])) { rotate(spin[0] * dt, spin[1] * dt); const fade = Math.exp(-dt * 5); spin = spin.map(value => Math.abs(value * fade) < 4 ? 0 : value * fade); }
      const typed = [...keys].reduce(([x, y], name) => [x + KEYS[name][0], y + KEYS[name][1]], [0, 0]);
      if (!walking) { if (keys.size) rotate(-typed[0] * 260 * dt, typed[1] * 200 * dt); }
      else {
        const {speed = 130, high} = pose.walk, s = Math.sin(me.yaw), c = Math.cos(me.yaw), ahead = stick[1] + typed[1], aside = stick[0] + typed[0];
        let want = [(-s * ahead + c * aside) * speed, (-c * ahead - s * aside) * speed];
        if (ahead || aside) way = null;
        if (way) { const dx = way.x - me.x, dz = way.z - me.z, far = Math.hypot(dx, dz); if (far < 6) way = null; else want = [dx / far, dz / far].map(value => value * Math.min(speed * 1.5, far * 3 + 20)); }
        const part = 1 - Math.exp(-dt * 9); pace[0] += (want[0] - pace[0]) * part; pace[1] += (want[1] - pace[1]) * part; pace[2] += (lift * 80 - pace[2]) * part;
        const planned = Math.hypot(pace[0], pace[1]) * dt, done = planned > .01 ? step(pace[0] * dt, pace[1] * dt) : 0; if (way && planned > .3 && done < planned * .15) way = null;
        me.y = clamp(me.y + pace[2] * dt, ...high);
      }
      mix = clamp(mix + (walking ? 1 : -1) * (calm() ? 1 : dt / .8), 0, 1);
    }

    /* Puts the camera in its place. from the scene: at (middle), far (distance that shows all), shift (pixels for buttons below), box (W, D, H), walk {from, free(x, z), high, speed}. */
    function frame(camera, dt, next) {
      pose = {...next, camera}; advance(dt);
      const T = window.THREE, {at, far, shift: down = 0} = next, w = canvas.clientWidth || 1, h = canvas.clientHeight || 1, target = at.map((value, i) => value + V.pan[i]), distance = far / V.zoom, m = smooth(mix), wide = clamp(Math.atan(Math.tan(.5) * h / w) * 360 / Math.PI, 55, 84);
      camera.position.set(target[0] + Math.sin(V.turn) * Math.cos(V.tilt) * distance, target[1] + Math.sin(V.tilt) * distance, target[2] + Math.cos(V.turn) * Math.cos(V.tilt) * distance); camera.lookAt(...target);
      if (m) { camera.position.lerp(new T.Vector3(me.x, me.y, me.z), m); camera.quaternion.slerp(new T.Quaternion().setFromEuler(new T.Euler(me.pitch, me.yaw, 0, 'YXZ')), m); }
      fov = camera.fov = 30 + (wide - 30) * m; camera.aspect = w / h; camera.near = m ? 3 : clamp(distance * .04, 2, 10); camera.setViewOffset(w, h, 0, down * (1 - m), w, h); camera.updateMatrixWorld();
      if (tools) { const moved = !walking && !goal && (Math.abs(V.turn - front.turn) > .12 || Math.abs(V.tilt - front.tilt) > .12 || Math.abs(V.zoom - 1) > .08 || Math.hypot(...V.pan) > 5); if (tools.home.hidden === moved) tools.home.hidden = !moved; }
    }

    /* ---------- Speed ---------- */

    let slow = 0, count = 0, trial = null;
    /* Every picture while something moves, otherwise half of them. */
    function due(now) {
      const gap = now - last, moving = busy(); if (document.hidden || !moving && gap < 30) return false;
      last = now; if (!moving || gap > 200) { count = 0; return true; }
      slow = count ? slow * .92 + gap * .08 : gap;
      if (++count > 40 && trial !== 'done') {
        count = 0;
        /* No faster although less sharp: the device limits the pictures itself, as when saving energy. */
        if (trial && slow > trial.slow * .85) { ratio = trial.ratio; trial = 'done'; redraw(); }
        else if (slow > 23 && sharpness() > 1) { trial = {slow, ratio: sharpness()}; ratio = Math.max(1, ratio * .75); redraw(); }
        else trial = null;
      }
      return true;
    }

    /* ---------- Page ---------- */

    /* The app may build the page again at any time. With the same key the view stays as it is. True: a new place, start at the front. */
    function mount(box, name) {
      const fresh = name !== key; if (fresh) { walking = full = fullByWalk = false; mix = 0; key = name; }
      fingers.clear(); lift = 0; stick[0] = stick[1] = 0; stage = box; if (!tools) build(); const {box: list, pad, rise, note} = tools; box.append(list, pad, rise, note); dress(); return fresh;
    }
    /* The page was left. */
    function leave() { key = ''; walking = full = fullByWalk = false; mix = 0; fingers.clear(); stage?.classList.remove('v3-full'); stage = null; }
    const view = {
      mount, leave, frame, due, go, tiltTo, enter, get busy() { return busy(); }, get walking() { return walking; }, get turn() { return V.turn; }, get tilt() { return V.tilt; }, get inside() { return mix > .5; },
      /* The page must not be built again now. */
      get taken() { return !!stage?.isConnected && (full || fingers.size > 0); }, escape() { if (walking) enter(false); else if (full) { full = false; dress(); } }, get state() { return {...V, me: {...me}, mix, full, key}; },
    };
    views.push(view); return view;
  }

  const taken = () => views.some(view => view.taken);
  /* Entries from the cloud wait until the view is free again. */
  function free() { if (!taken() && typeof cloudRenderWaiting !== 'undefined' && cloudRenderWaiting) setTimeout(() => { if (cloudRenderWaiting && !taken()) renderCloud(); }, 400); }
  document.addEventListener('keydown', event => { if (event.key === 'Escape') for (const view of views) if (view.taken) view.escape(); });

  /* Where a place of the scene lies in the picture in CSS pixels, and whether it can be seen there. */
  function project(camera, canvas, at) { const v = new window.THREE.Vector3(...at).project(camera); return [(v.x + 1) / 2 * canvas.clientWidth, (1 - v.y) / 2 * canvas.clientHeight, v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.05]; }
  /* Walking in a tent: through the open front, not through the walls. */
  const inTent = ({W, D, H}, eye = 150) => ({from: {x: 0, y: Math.min(H - 30, eye), z: D / 2 + 95, yaw: 0, pitch: -.3}, free: (x, z) => Math.abs(x) < W / 2 - 10 && z > 12 - D / 2 && z < D / 2 + 150, high: [18, H - 12], speed: 85});
  return {create, project, inTent, sharpness, get taken() { return taken(); }, get busy() { return views.some(view => view.busy); }};
})();
