
/* One offscreen renderer services visible miniature cards. The card canvases hold the still frames. */
const TentMiniatures = (() => {
  const desktop = matchMedia('(min-width:1100px) and (hover:hover) and (pointer:fine)');
  const reduced = matchMedia('(prefers-reduced-motion:reduce)');
  let root, release, renderer, unavailable = false;

  function stop() {
    release?.();
    release = null;
  }

  function start() {
    stop();
    if (!root?.isConnected || !desktop.matches || unavailable || !window.IntersectionObserver) return;
    const buttons = [...root.querySelectorAll('[data-tent-miniature]:has(canvas)')];
    if (!buttons.length) return;
    const controls = new AbortController(), {signal} = controls;
    const visible = new Set(), models = new Map(), pending = new Set();
    let hover = null, focus = null, frame = 0, last = 0, loaded = false;
    const active = () => hover && visible.has(hover) ? hover : focus && visible.has(focus) ? focus : null;

    function wake() {
      if (!loaded || frame || signal.aborted || document.hidden) return;
      if (pending.size || (!reduced.matches && active())) frame = requestAnimationFrame(paint);
    }

    function paint(now) {
      frame = 0;
      if (signal.aborted || document.hidden) return;
      const animated = reduced.matches ? null : active();
      const next = pending.values().next().value;
      const animate = !next && animated && now - last >= 80;
      const target = next || (animate ? animated : null);
      if (target) try {
        pending.delete(target);
        if (!models.has(target)) {
          const env = get(target.dataset.tentMiniature);
          models.set(target, env ? tentPreviewModel(env, true) : null);
        }
        const model = models.get(target), canvas = target.querySelector('canvas');
        if (model) {
          renderer ??= createLightScene(true);
          renderer.capture(canvas, model, animate ? now : 0);
          canvas.hidden = false;
          if (animate) last = now;
        }
      } catch {
        unavailable = true;
        stop();
        return;
      }
      wake();
    }

    const observer = new IntersectionObserver(entries => {
      for (const {target, isIntersecting} of entries) {
        if (isIntersecting) {
          visible.add(target);
          if (!models.has(target)) pending.add(target);
        } else {
          visible.delete(target);
          pending.delete(target);
        }
      }
      wake();
    });
    for (const button of buttons) {
      observer.observe(button);
      button.addEventListener('pointerenter', () => { hover = button; wake(); }, {signal});
      button.addEventListener('pointerleave', () => { if (hover === button) hover = null; }, {signal});
      button.addEventListener('focus', () => { focus = button; wake(); }, {signal});
      button.addEventListener('blur', () => { if (focus === button) focus = null; }, {signal});
    }
    focus = buttons.includes(document.activeElement) ? document.activeElement : null;
    document.addEventListener('visibilitychange', wake, {signal});
    reduced.addEventListener('change', wake, {signal});
    release = () => {
      controls.abort();
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
    PotScene.load().then(() => { loaded = true; wake(); }).catch(() => { if (!signal.aborted) stop(); });
  }

  desktop.addEventListener('change', start);
  return {
    mount(app) { root = app; start(); },
    stop() { stop(); root = null; },
  };
})();
const mountTentMiniatures = app => TentMiniatures.mount(app);
const stopTentMiniatures = () => TentMiniatures.stop();
