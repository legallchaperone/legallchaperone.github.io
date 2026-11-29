// Animated figures in notes and experiment pages (agent, 2026-11-28).
//
// In the Markdown, on its own line:   <figure class="viz anim" data-anim="module:name"></figure>
// This loads /assets/anim/<module>.mjs and calls its export <name>(figure, kit). The build adds this script to any
// page with a data-anim figure. A bilingual page holds each figure twice, once per language, and the copy in the
// hidden language has no width: every copy is drawn on its own, and only while it is on screen.
//
// The kit hands a figure its language, the chart colours of the stylesheet, a canvas laid out in fixed units, buttons,
// and a clock that runs only while the figure is visible (and starts paused when the reader asks for reduced motion).

const version = new URL(import.meta.url).search;
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Seeded random numbers, so a figure looks the same on every visit. */
function rng(seed = 1) {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.gauss = () => {
    const u = Math.max(next(), 1e-12);
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * next());
  };
  return next;
}

function makeKit(fig) {
  const lang = fig.closest("[lang]")?.getAttribute("lang") === "zh" ? "zh" : "en";
  const t = (en, zh) => (lang === "zh" && zh != null ? zh : en);
  const css = getComputedStyle(fig);
  const v = (name, fallback) => css.getPropertyValue(name).trim() || fallback;
  const colors = {
    s1: v("--ch-s1", "#2167d8"),
    s2: v("--ch-s2", "#de4a12"),
    s3: v("--ch-s3", "#108a6a"),
    s4: v("--ch-s4", "#b4419b"),
    ref: v("--ch-ref", "#7c7a75"),
    grid: v("--rule-2", "#dfddd8"),
    rule: v("--rule", "#b9b7b0"),
    ink: v("--ink", "#0d0d0d"),
    ink3: v("--ink-3", "#4d4b46"),
    paper: v("--paper", "#ffffff"),
    tint: v("--tint", "#f1f0ec"),
  };
  const font = v("--font-sans", "system-ui, sans-serif");

  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };

  /**
   * Lay out the figure: title, a row of buttons, a canvas `width` × `height` units wide, a readout line and a caption.
   * Returns { ctx, W, H, canvas, controls, readout, button, group }.
   */
  function frame({ title, caption, width = 720, height = 360 }) {
    fig.replaceChildren();
    if (title) fig.append(el("h4", null, title));
    const controls = el("div", "anim-ctl");
    const stageEl = el("div", "anim-stage");
    const canvas = el("canvas");
    canvas.style.aspectRatio = `${width} / ${height}`;
    canvas.setAttribute("role", "img");
    if (title) canvas.setAttribute("aria-label", title);
    stageEl.append(canvas);
    const readout = el("div", "anim-read");
    fig.append(controls, stageEl, readout);
    if (caption) fig.append(el("figcaption", null, caption));
    const ctx = canvas.getContext("2d");

    let redraw = () => {};
    const fit = () => {
      const w = canvas.clientWidth;
      if (!w) return false;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const pw = Math.round(w * dpr);
      const ph = Math.round((w * height * dpr) / width);
      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
      }
      ctx.setTransform(pw / width, 0, 0, pw / width, 0, 0);
      return true;
    };
    new ResizeObserver(() => fit() && redraw()).observe(canvas);

    /** A button; `pressed` makes it a toggle that shows its state. */
    const button = (label, onClick, pressed) => {
      const b = el("button", null, label);
      b.type = "button";
      if (pressed != null) b.setAttribute("aria-pressed", String(pressed));
      b.addEventListener("click", () => onClick(b));
      controls.append(b);
      return b;
    };
    /** Buttons of which exactly one is pressed. Returns a setter. */
    const group = (options, value, onChange) => {
      const wrap = el("span", "anim-group");
      const buttons = options.map(([key, label]) => {
        const b = el("button", null, label);
        b.type = "button";
        b.addEventListener("click", () => {
          set(key);
          onChange(key);
        });
        wrap.append(b);
        return [key, b];
      });
      const set = (key) => buttons.forEach(([k, b]) => b.setAttribute("aria-pressed", String(k === key)));
      set(value);
      controls.append(wrap);
      return set;
    };
    return {
      ctx,
      W: width,
      H: height,
      canvas,
      controls,
      readout,
      button,
      group,
      font: (size, weight = 400) => `${weight} ${size}px ${font}`,
      onRedraw: (fn) => (redraw = fn),
      fit,
    };
  }

  /**
   * Run draw(seconds) every frame while the figure is on screen and playing; draw once on resize while paused.
   * Adds a play/pause button. Returns { redraw, playing() }.
   */
  function run(f, draw) {
    // `fig` is the figure this kit belongs to
    let playing = !reduced;
    let visible = false;
    let time = reduced ? 3 : 0;
    let last = null;
    let raf = 0;
    const tick = (now) => {
      raf = 0;
      if (last != null) time += Math.min((now - last) / 1000, 0.1);
      last = now;
      if (f.fit()) draw(time);
      if (playing && visible) raf = requestAnimationFrame(tick);
    };
    const start = () => {
      if (!raf && playing && visible) {
        last = null;
        raf = requestAnimationFrame(tick);
      }
    };
    const redraw = () => f.fit() && draw(time);
    f.onRedraw(redraw);
    const btn = f.button(t(playing ? "Pause" : "Play", playing ? "暂停" : "播放"), () => {
      playing = !playing;
      btn.textContent = t(playing ? "Pause" : "Play", playing ? "暂停" : "播放");
      if (playing) start();
    });
    btn.classList.add("anim-play");
    f.controls.prepend(btn);
    new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible) start();
    }).observe(f.canvas);
    // for checking a frame by hand from the console: figure.animSeek(seconds)
    fig.animSeek = (seconds) => ((time = seconds), redraw());
    return { redraw, playing: () => playing, restart: () => ((time = 0), redraw()) };
  }

  return { lang, t, colors, frame, run, rng, reduced };
}

const modules = new Map();
for (const fig of document.querySelectorAll("figure[data-anim]")) {
  const [mod, name] = fig.dataset.anim.split(":");
  if (!/^[\w-]+$/.test(mod || "") || !/^\w+$/.test(name || "")) continue;
  if (!modules.has(mod)) modules.set(mod, import(`/assets/anim/${mod}.mjs${version}`));
  modules
    .get(mod)
    .then((m) => {
      if (typeof m[name] !== "function") throw new Error(`no export "${name}"`);
      m[name](fig, makeKit(fig));
    })
    .catch((e) => console.error(`anim ${fig.dataset.anim}:`, e));
}
