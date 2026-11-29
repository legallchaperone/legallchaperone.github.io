// Animated figures for the note "Normalizing Flows" (blog/posts/2026-11-28-normalizing-flows.md), loaded by
// /assets/anim.mjs. Every map drawn here is a real invertible flow: four affine coupling layers with fixed s and t, so
// what moves on screen is the push-forward itself, not a tween between two pictures (agent, 2026-11-28).

// ---------- the flow ----------

/** Four affine coupling layers in 2D. `d` is the coordinate that moves (B); the other one (A) conditions it. */
export const LAYERS = [
  { d: 1, s: () => -0.45, t: (a) => 0.75 * (a * a - 1) },
  { d: 0, s: (a) => 0.25 * Math.sin(1.3 * a), t: (a) => 0.9 * Math.sin(1.1 * a) },
  { d: 1, s: (a) => 0.15 * Math.cos(a), t: (a) => 0.55 * Math.sin(1.4 * a) },
  { d: 0, s: () => -0.12, t: (a) => 0.3 * a },
];

/** The same layers, all moving x₂ given x₁: the partition never changes. */
export const SAME_PARTITION = LAYERS.map((L) => ({ ...L, d: 1 }));

/**
 * Apply layer L at strength lam ∈ [0, 1] to the point (p[i], p[i+1]), in place. At every lam this is itself a coupling
 * layer (with s and t scaled by lam), so each frame of an animation shows an invertible map.
 */
export function forward(L, p, i, lam = 1) {
  const a = p[i + 1 - L.d];
  p[i + L.d] = p[i + L.d] * Math.exp(lam * L.s(a)) + lam * L.t(a);
}
export function inverse(L, p, i, lam = 1) {
  const a = p[i + 1 - L.d];
  p[i + L.d] = (p[i + L.d] - lam * L.t(a)) * Math.exp(-lam * L.s(a));
}
/** log |det J| of layer L at the point: s of the conditioning coordinate. */
export const logDet = (L, p, i) => L.s(p[i + 1 - L.d]);

export const T = (layers, p, i = 0) => layers.forEach((L) => forward(L, p, i));
export const Tinv = (layers, p, i = 0) => [...layers].reverse().forEach((L) => inverse(L, p, i));

// ---------- small drawing helpers ----------

const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

function rgba(hex, a) {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  if (!m) return hex;
  return `rgba(${parseInt(m[1], 16)}, ${parseInt(m[2], 16)}, ${parseInt(m[3], 16)}, ${a})`;
}

/** A square plot: data range [x0, x1] × [y0, y1] drawn into the box at (left, top) of size (w, h). */
function view(left, top, w, h, x0, x1, y0, y1) {
  return {
    left,
    top,
    w,
    h,
    sx: (x) => left + ((x - x0) / (x1 - x0)) * w,
    sy: (y) => top + h - ((y - y0) / (y1 - y0)) * h,
    ix: (px) => x0 + ((px - left) / w) * (x1 - x0),
    iy: (py) => y0 + ((top + h - py) / h) * (y1 - y0),
    inside: (px, py) => px >= left && px <= left + w && py >= top && py <= top + h,
  };
}

function label(ctx, text, x, y, { font, color, align = "left", base = "alphabetic" }) {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = base;
  ctx.fillText(text, x, y);
}

function arrow(ctx, x0, y0, x1, y1, color, width = 1.5, head = 7) {
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
  const a = Math.atan2(y1 - y0, x1 - x0);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x1 - head * Math.cos(a - 0.4), y1 - head * Math.sin(a - 0.4));
  ctx.lineTo(x1 - head * Math.cos(a + 0.4), y1 - head * Math.sin(a + 0.4));
  ctx.closePath();
  ctx.fill();
}

function box(ctx, x, y, w, h, { fill, stroke, dash = null, width = 1 }) {
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(x, y, w, h, 4) : ctx.rect(x, y, w, h);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.setLineDash(dash || []);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

/** Pointer position in canvas units. */
const pointer = (f, e) => {
  const r = f.canvas.getBoundingClientRect();
  return [((e.clientX - r.left) / r.width) * f.W, ((e.clientY - r.top) / r.height) * f.H];
};

const gaussianCloud = (kit, n, seed) => {
  const R = kit.rng(seed);
  const Z = new Float64Array(2 * n);
  for (let i = 0; i < 2 * n; i++) Z[i] = R.gauss();
  return Z;
};

// ---------- 0. push-forward: P(x ∈ B) = μ(T⁻¹(B)) ----------

export function pushforward(fig, kit) {
  const { t, colors: c } = kit;
  const f = kit.frame({
    title: t("x lands in B exactly when z lands in the preimage T⁻¹(B)", "x 落在 B 上 ⇔ z 落在 B 的原像 T⁻¹(B) 上"),
    caption: t(
      "Left: z ~ N(0, I). Right: the same samples after an invertible T. Drag B. One number counts samples in B; the other integrates the Gaussian over the preimage.",
      "左：z ~ N(0, I)。右：同一批样本经过可逆的 T。B 可以拖。一个数数 B 里的样本，一个对原像上的高斯密度积分。"
    ),
    width: 720,
    height: 350,
  });
  const n = 1400;
  const Z = gaussianCloud(kit, n, 11);
  const X = Float64Array.from(Z);
  for (let i = 0; i < 2 * n; i += 2) T(LAYERS, X, i);
  const L = view(30, 40, 280, 280, -3.6, 3.6, -3.6, 3.6);
  // centre the right panel on the pushed-forward cloud
  let mx = 0;
  let my = 0;
  for (let i = 0; i < n; i++) ((mx += X[2 * i] / n), (my += X[2 * i + 1] / n));
  const Rv = view(410, 40, 280, 280, mx - 4, mx + 4, my - 4, my + 4);

  // μ on a grid of z, and where T sends each grid point: the integral of μ over T⁻¹(B) is a sum over this grid
  const G = 150;
  const span = 9;
  const cell = span / G;
  const gw = new Float64Array(G * G);
  const gx = new Float64Array(2 * G * G);
  for (let a = 0; a < G; a++)
    for (let b = 0; b < G; b++) {
      const k = a * G + b;
      const z1 = -span / 2 + (a + 0.5) * cell;
      const z2 = -span / 2 + (b + 0.5) * cell;
      gw[k] = (Math.exp(-(z1 * z1 + z2 * z2) / 2) / (2 * Math.PI)) * cell * cell;
      gx[2 * k] = z1;
      gx[2 * k + 1] = z2;
      T(LAYERS, gx, 2 * k);
    }

  const B = { w: 1.5, h: 1.1, cx: 0, cy: 0 };
  let drag = null;
  let manualUntil = -1;
  let now = 0;
  f.canvas.addEventListener("pointerdown", (e) => {
    const [px, py] = pointer(f, e);
    if (!Rv.inside(px, py)) return;
    const x = Rv.ix(px);
    const y = Rv.iy(py);
    drag = Math.abs(x - B.cx) < B.w / 2 && Math.abs(y - B.cy) < B.h / 2 ? [x - B.cx, y - B.cy] : [0, 0];
    B.cx = x - drag[0];
    B.cy = y - drag[1];
    manualUntil = Infinity;
    f.canvas.setPointerCapture(e.pointerId);
    clock.redraw();
  });
  f.canvas.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const [px, py] = pointer(f, e);
    B.cx = clamp(Rv.ix(px) - drag[0], mx - 3.3, mx + 3.3);
    B.cy = clamp(Rv.iy(py) - drag[1], my - 3.4, my + 3.4);
    clock.redraw();
  });
  const release = () => {
    if (!drag) return;
    drag = null;
    manualUntil = now + 4;
  };
  f.canvas.addEventListener("pointerup", release);
  f.canvas.addEventListener("pointercancel", release);

  const inB = (x, y) => Math.abs(x - B.cx) <= B.w / 2 && Math.abs(y - B.cy) <= B.h / 2;
  let phase = 0;

  const draw = (time) => {
    const { ctx } = f;
    const dt = time - now;
    now = time;
    if (!drag && now > manualUntil) {
      phase += dt;
      B.cx = mx + 1.9 * Math.sin(0.23 * phase + 0.6);
      B.cy = my + 1.6 * Math.sin(0.37 * phase + 2.1);
    }
    ctx.clearRect(0, 0, f.W, f.H);
    for (const [v, head] of [
      [L, t("z ~ μ = N(0, I)", "z ~ μ = N(0, I)")],
      [Rv, t("x = T(z) ~ T#μ", "x = T(z) ~ T#μ")],
    ]) {
      box(ctx, v.left, v.top, v.w, v.h, { stroke: c.rule });
      label(ctx, head, v.left, v.top - 12, { font: f.font(14, 600), color: c.ink });
    }
    arrow(ctx, 330, 180, 390, 180, c.ink, 1.5);
    label(ctx, "T", 360, 170, { font: f.font(15, 600), color: c.ink, align: "center" });
    arrow(ctx, 390, 200, 330, 200, c.ink3, 1.2);
    label(ctx, "T⁻¹", 360, 220, { font: f.font(13), color: c.ink3, align: "center" });

    // samples
    let count = 0;
    const hit = new Uint8Array(n);
    for (let i = 0; i < n; i++) if (inB(X[2 * i], X[2 * i + 1])) ((hit[i] = 1), count++);
    for (const [v, P] of [
      [L, Z],
      [Rv, X],
    ]) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(v.left, v.top, v.w, v.h);
      ctx.clip();
      ctx.fillStyle = rgba(c.ref, 0.45);
      for (let i = 0; i < n; i++) if (!hit[i]) ctx.fillRect(v.sx(P[2 * i]) - 1.2, v.sy(P[2 * i + 1]) - 1.2, 2.4, 2.4);
      ctx.fillStyle = c.s2;
      for (let i = 0; i < n; i++) if (hit[i]) ctx.fillRect(v.sx(P[2 * i]) - 1.6, v.sy(P[2 * i + 1]) - 1.6, 3.2, 3.2);
      ctx.restore();
    }

    // B, and its preimage traced by pulling its boundary back through T⁻¹
    const bx = Rv.sx(B.cx - B.w / 2);
    const by = Rv.sy(B.cy + B.h / 2);
    box(ctx, bx, by, Rv.sx(B.cx + B.w / 2) - bx, Rv.sy(B.cy - B.h / 2) - by, { fill: rgba(c.s2, 0.1), stroke: c.s2, width: 2 });
    label(ctx, "B", Rv.sx(B.cx + B.w / 2) + 5, by + 12, { font: f.font(14, 700), color: c.s2 });
    const edge = [];
    const m = 80;
    const corners = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ];
    for (let k = 0; k < 4; k++) {
      const [ax, ay] = corners[k];
      const [cx2, cy2] = corners[(k + 1) % 4];
      for (let j = 0; j < m; j++) {
        const u = j / m;
        const p = [B.cx + ((ax + (cx2 - ax) * u) * B.w) / 2, B.cy + ((ay + (cy2 - ay) * u) * B.h) / 2];
        Tinv(LAYERS, p);
        edge.push(p);
      }
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(L.left, L.top, L.w, L.h);
    ctx.clip();
    ctx.beginPath();
    edge.forEach(([x, y], k) => (k ? ctx.lineTo(L.sx(x), L.sy(y)) : ctx.moveTo(L.sx(x), L.sy(y))));
    ctx.closePath();
    ctx.fillStyle = rgba(c.s2, 0.1);
    ctx.fill();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = c.s2;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
    const top = edge.reduce((a, p) => (p[1] > a[1] ? p : a), edge[0]);
    label(ctx, "T⁻¹(B)", clamp(L.sx(top[0]), L.left + 30, L.left + L.w - 30), clamp(L.sy(top[1]) - 8, L.top + 14, L.top + L.h), {
      font: f.font(14, 700),
      color: c.s2,
      align: "center",
    });

    // μ(T⁻¹(B)) by integrating the density over the grid cells T sends into B
    let mass = 0;
    for (let k = 0; k < G * G; k++) if (inB(gx[2 * k], gx[2 * k + 1])) mass += gw[k];
    const pct = (x) => `${(100 * x).toFixed(1)}%`;
    f.readout.textContent = t(
      `x in B: ${pct(count / n)} of ${n} samples  ·  μ(T⁻¹(B)), integrating μ over the preimage: ${pct(mass)}`,
      `x 落在 B：${n} 个样本中 ${pct(count / n)}  ·  μ(T⁻¹(B))，在原像上对 μ 积分：${pct(mass)}`
    );
  };
  const clock = kit.run(f, draw);
}

// ---------- coupling layers: alternate the partition, or A stays Gaussian ----------

export function coupling(fig, kit) {
  const { t, colors: c } = kit;
  const f = kit.frame({
    title: t("Four coupling layers, applied one at a time", "四层 coupling layer，一层一层地走"),
    caption: t(
      "Each layer moves B by an affine map whose s, t read only A. Colours: starting quadrant. Strips: marginals of x₁ and x₂ against N(0, 1), dashed.",
      "每层只动 B，仿射变换的 s、t 只看 A。颜色是起点所在象限；两条直方图是 x₁、x₂ 的边缘分布，虚线是 N(0, 1)。"
    ),
    width: 720,
    height: 420,
  });
  let mode = "alt";
  let dir = "gen";
  f.group(
    [
      ["alt", t("Alternate A and B", "A、B 交替")],
      ["same", t("Same A every layer", "每层同一个 A")],
    ],
    mode,
    (m) => {
      mode = m;
      build();
      clock.restart();
    }
  );
  f.group(
    [
      ["gen", t("Generation z₀ → z₄", "Generation z₀ → z₄")],
      ["norm", t("Normalization z₄ → z₀", "Normalization z₄ → z₀")],
    ],
    dir,
    (d) => {
      dir = d;
      clock.restart();
    }
  );

  const n = 1600;
  const Z0 = gaussianCloud(kit, n, 5);
  const quad = new Uint8Array(n);
  for (let i = 0; i < n; i++) quad[i] = (Z0[2 * i] < 0 ? 1 : 0) + (Z0[2 * i + 1] < 0 ? 2 : 0);
  // grid lines of the z₀ plane, carried through the layers like the samples
  const lines = [];
  for (let g = -3; g <= 3; g++) {
    const v = [];
    const h = [];
    for (let k = 0; k <= 60; k++) {
      const u = -3.4 + (6.8 * k) / 60;
      v.push(g, u);
      h.push(u, g);
    }
    lines.push(Float64Array.from(v), Float64Array.from(h));
  }
  let layers;
  let stages; // stages[k] = { pts, lines } after k layers
  const build = () => {
    layers = mode === "alt" ? LAYERS : SAME_PARTITION;
    stages = [{ pts: Z0, lines }];
    for (const Lr of layers) {
      const prev = stages[stages.length - 1];
      const pts = Float64Array.from(prev.pts);
      for (let i = 0; i < pts.length; i += 2) forward(Lr, pts, i);
      const ls = prev.lines.map((l) => {
        const q = Float64Array.from(l);
        for (let i = 0; i < q.length; i += 2) forward(Lr, q, i);
        return q;
      });
      stages.push({ pts, lines: ls });
    }
  };
  build();

  const V = view(80, 20, 430, 300, -4.3, 4.3, -2.7, 3.3);
  const Hx = { top: 330, h: 60 }; // x₁ marginal under the plot
  const Hy = { left: 10, w: 60 }; // x₂ marginal left of the plot
  const MOVE = 1.6;
  const HOLD = 0.6;
  const SEG = MOVE + HOLD;
  const K = LAYERS.length;
  const CYCLE = K * SEG + 1.4;
  const colorsQ = [c.s1, c.s3, c.s4, c.s2];
  const sub = "₀₁₂₃₄";
  const buf = new Float64Array(2 * n);

  const draw = (time) => {
    const { ctx } = f;
    const tc = time % CYCLE;
    const step = Math.min(Math.floor(tc / SEG), K - 1);
    const lam = ease(clamp((tc - step * SEG) / MOVE, 0, 1));
    // generation applies layer `step` at strength lam to stage `step`; normalization undoes layer K-1-step
    const k = dir === "gen" ? step : K - 1 - step;
    const strength = dir === "gen" ? lam : 1 - lam;
    const Lr = layers[k];
    const src = stages[k];
    buf.set(src.pts);
    for (let i = 0; i < buf.length; i += 2) forward(Lr, buf, i, strength);

    ctx.clearRect(0, 0, f.W, f.H);
    ctx.save();
    ctx.beginPath();
    ctx.rect(V.left, V.top, V.w, V.h);
    ctx.clip();
    ctx.strokeStyle = rgba(c.ref, 0.35);
    ctx.lineWidth = 1;
    for (const l of src.lines) {
      const q = Float64Array.from(l);
      ctx.beginPath();
      for (let i = 0; i < q.length; i += 2) {
        forward(Lr, q, i, strength);
        i ? ctx.lineTo(V.sx(q[i]), V.sy(q[i + 1])) : ctx.moveTo(V.sx(q[i]), V.sy(q[i + 1]));
      }
      ctx.stroke();
    }
    for (let qd = 0; qd < 4; qd++) {
      ctx.fillStyle = rgba(colorsQ[qd], 0.6);
      for (let i = 0; i < n; i++) if (quad[i] === qd) ctx.fillRect(V.sx(buf[2 * i]) - 1.2, V.sy(buf[2 * i + 1]) - 1.2, 2.4, 2.4);
    }
    ctx.restore();
    box(ctx, V.left, V.top, V.w, V.h, { stroke: c.rule });
    // which coordinate moves in this layer
    if (Lr.d === 0) arrow(ctx, V.left + V.w - 70, V.top + 18, V.left + V.w - 20, V.top + 18, c.ink, 1.5);
    else arrow(ctx, V.left + V.w - 20, V.top + 60, V.left + V.w - 20, V.top + 12, c.ink, 1.5);

    // marginals: histograms against the N(0, 1) density
    const bins = 40;
    const hist = (dim, lo, hi) => {
      const hgt = new Float64Array(bins);
      for (let i = 0; i < n; i++) {
        const b = Math.floor(((buf[2 * i + dim] - lo) / (hi - lo)) * bins);
        if (b >= 0 && b < bins) hgt[b]++;
      }
      const scale = bins / (n * (hi - lo));
      return hgt.map((v) => v * scale);
    };
    const phi = (x) => Math.exp((-x * x) / 2) / Math.sqrt(2 * Math.PI);
    const PEAK = 0.75;
    const hx = hist(0, -4.3, 4.3);
    ctx.fillStyle = rgba(c.ink3, 0.35);
    hx.forEach((v, b) => {
      const x0 = V.left + (b / bins) * V.w;
      const hh = (Math.min(v, PEAK) / PEAK) * Hx.h;
      ctx.fillRect(x0 + 0.5, Hx.top + Hx.h - hh, V.w / bins - 1, hh);
    });
    const hy = hist(1, -2.7, 3.3);
    hy.forEach((v, b) => {
      const y0 = V.top + V.h - ((b + 1) / bins) * V.h;
      const ww = (Math.min(v, PEAK) / PEAK) * Hy.w;
      ctx.fillRect(Hy.left + Hy.w - ww, y0 + 0.5, ww, V.h / bins - 1);
    });
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = c.ink;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let k2 = 0; k2 <= 100; k2++) {
      const x = -4.3 + (8.6 * k2) / 100;
      const px = V.sx(x);
      const py = Hx.top + Hx.h - (phi(x) / PEAK) * Hx.h;
      k2 ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.stroke();
    ctx.beginPath();
    for (let k2 = 0; k2 <= 100; k2++) {
      const y = -2.7 + (6 * k2) / 100;
      const px = Hy.left + Hy.w - (phi(y) / PEAK) * Hy.w;
      const py = V.sy(y);
      k2 ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    label(ctx, "x₁", V.left + V.w + 6, Hx.top + Hx.h, { font: f.font(13), color: c.ink3 });
    label(ctx, "x₂", Hy.left + Hy.w - 4, V.top - 6 + 14, { font: f.font(13), color: c.ink3, align: "right" });

    // the side panel: where we are and what this layer computes
    const X0 = 540;
    let y = 40;
    const from = dir === "gen" ? k : k + 1;
    const to = dir === "gen" ? k + 1 : k;
    label(ctx, t(dir === "gen" ? "Generation" : "Normalization", dir === "gen" ? "Generation" : "Normalization"), X0, y, {
      font: f.font(14, 700),
      color: c.ink,
    });
    y += 26;
    label(ctx, `z${sub[from]} → z${sub[to]}`, X0, y, { font: f.font(22, 600), color: c.ink });
    y += 22;
    label(ctx, t(`layer ${k + 1} of ${K}`, `第 ${k + 1} / ${K} 层`), X0, y, { font: f.font(13), color: c.ink3 });
    y += 34;
    const A = Lr.d === 0 ? "x₂" : "x₁";
    const Bc = Lr.d === 0 ? "x₁" : "x₂";
    label(ctx, `A = ${A}  ${t("(fixed)", "（不变）")}`, X0, y, { font: f.font(14), color: c.ink });
    y += 22;
    label(ctx, `B = ${Bc}  ${t("(moves)", "（动）")}`, X0, y, { font: f.font(14), color: c.ink });
    y += 30;
    const formula = dir === "gen" ? `${Bc} ← ${Bc}·exp(s(${A})) + t(${A})` : `${Bc} ← (${Bc} − t(${A}))·exp(−s(${A}))`;
    label(ctx, formula, X0, y, { font: f.font(13.5), color: c.ink });
    y += 22;
    label(ctx, `log|det J| = ${dir === "gen" ? "" : "−"}s(${A})`, X0, y, { font: f.font(13.5), color: c.ink });
    if (mode === "same") {
      y += 40;
      label(ctx, t("A is always x₁:", "A 一直是 x₁："), X0, y, { font: f.font(13.5, 600), color: c.s2 });
      y += 20;
      label(ctx, t("x₁ stays N(0, 1)", "x₁ 从头到尾都是 N(0, 1)"), X0, y, { font: f.font(13.5, 600), color: c.s2 });
      y += 20;
      label(ctx, t("from start to end", "（看底部直方图）"), X0, y, { font: f.font(13.5, 600), color: c.s2 });
    }
    f.readout.textContent = t(
      `${dir === "gen" ? "Generation" : "Normalization"}, layer ${k + 1}: only ${Bc} changes, through s and t of ${A}.`,
      `${dir === "gen" ? "Generation" : "Normalization"}，第 ${k + 1} 层：只有 ${Bc} 在变，s、t 只看 ${A}。`
    );
  };
  const clock = kit.run(f, draw);
}

// ---------- IAF vs. MAF: which direction is parallel ----------

export function iafmaf(fig, kit) {
  const { t, colors: c } = kit;
  const f = kit.frame({
    title: t("IAF and MAF: one pass or one pass per dimension", "IAF 和 MAF：一次前向，还是每个维度一次"),
    caption: t(
      "Grey cells are known. A cell needs the cells linked to it: if all are known, one pass computes every cell; if they are earlier outputs, cells come one at a time.",
      "灰格已知。一格要用连到它的格：都已知就一次前向全部算完；若是前面刚算出的输出，就只能一格一格来。"
    ),
    width: 720,
    height: 360,
  });
  let dir = "gen";
  let pinned = false;
  const setDir = f.group(
    [
      ["gen", t("Generation", "Generation")],
      ["norm", t("Normalization", "Normalization")],
    ],
    dir,
    (d) => {
      dir = d;
      pinned = true;
      start = null;
    }
  );
  const n = 6;
  const STEP = 0.75;
  const HOLD = 1.6;
  const CYCLE = n * STEP + HOLD;
  let start = null;
  const cx = (i) => 250 + i * 70;
  const S = 42;

  const draw = (time) => {
    const { ctx } = f;
    if (start == null) start = time;
    let tc = time - start;
    if (tc >= CYCLE) {
      start = time;
      tc = 0;
      if (!pinned) {
        dir = dir === "gen" ? "norm" : "gen";
        setDir(dir);
      }
    }
    const pass = Math.min(Math.floor(tc / STEP), n - 1); // 0-based pass index
    const within = clamp((tc - pass * STEP) / (STEP * 0.8), 0, 1);
    ctx.clearRect(0, 0, f.W, f.H);
    const known = dir === "gen" ? "z_{k−1}" : "z_k";
    const comp = dir === "gen" ? "z_k" : "z_{k−1}";
    const pretty = (s) => s.replace("_{k−1}", "ₖ₋₁").replace("_k", "ₖ");
    const rows = [
      { name: "IAF", y: 40, parallel: dir === "gen" },
      { name: "MAF", y: 200, parallel: dir === "norm" },
    ];
    for (const r of rows) {
      const yk = r.y;
      const yc = r.y + 82;
      label(ctx, r.name, 20, yk + 22, { font: f.font(20, 700), color: c.ink });
      label(ctx, r.parallel ? t("parallel", "并行") : t("serial", "串行"), 20, yk + 48, {
        font: f.font(15, 600),
        color: r.parallel ? c.s3 : c.s2,
      });
      const passes = r.parallel ? 1 : n;
      label(ctx, t(`${passes} ${passes === 1 ? "pass" : "passes"}`, `${passes} 次前向`), 20, yk + 70, { font: f.font(13), color: c.ink3 });
      label(ctx, pretty(known), 200, yk + S / 2 + 5, { font: f.font(15), color: c.ink3, align: "right" });
      label(ctx, pretty(comp), 200, yc + S / 2 + 5, { font: f.font(15), color: c.ink3, align: "right" });
      // which cell is being computed, and which are done
      const busy = r.parallel ? (pass === 0 ? "all" : -1) : pass;
      const done = (i) => (r.parallel ? pass > 0 || within >= 1 : i < pass || (i === pass && within >= 1));
      // links into the busy cells
      const linkInto = (i, alpha) => {
        // its own known coordinate, straight down
        arrow(ctx, cx(i) + S / 2, yk + S, cx(i) + S / 2, yc - 2, rgba(c.ink, alpha), 1.2, 6);
        for (let j = 0; j < i; j++) {
          if (r.parallel) {
            arrow(ctx, cx(j) + S / 2, yk + S, cx(i) + S / 2 - 6, yc - 2, rgba(c.s3, alpha), 1.2, 6);
          } else {
            // an earlier output: an arc under the computed row
            const x0 = cx(j) + S / 2;
            const x1 = cx(i) + S / 2;
            const yb = yc + S;
            ctx.strokeStyle = rgba(c.s2, alpha);
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(x0, yb);
            ctx.quadraticCurveTo((x0 + x1) / 2, yb + 18 + 6 * (i - j), x1 - 3, yb + 2);
            ctx.stroke();
            arrow(ctx, x1 - 6, yb + 7, x1 - 2, yb + 1, rgba(c.s2, alpha), 1.4, 6);
          }
        }
      };
      if (busy === "all") for (let i = 0; i < n; i++) linkInto(i, 0.25 + 0.55 * Math.sin(Math.PI * within));
      else if (busy >= 0 && !done(busy)) linkInto(busy, 0.9);
      for (let i = 0; i < n; i++) {
        box(ctx, cx(i), yk, S, S, { fill: c.tint, stroke: c.rule });
        label(ctx, String(i + 1), cx(i) + S / 2, yk + S / 2 + 5, { font: f.font(14), color: c.ink, align: "center" });
        const isBusy = (busy === "all" || busy === i) && !done(i);
        const fill = done(i) ? rgba(r.parallel ? c.s3 : c.s2, 0.25) : isBusy ? rgba(r.parallel ? c.s3 : c.s2, 0.1 + 0.15 * within) : null;
        box(ctx, cx(i), yc, S, S, { fill, stroke: done(i) || isBusy ? (r.parallel ? c.s3 : c.s2) : c.rule, dash: done(i) ? null : [4, 3] });
        if (done(i)) label(ctx, String(i + 1), cx(i) + S / 2, yc + S / 2 + 5, { font: f.font(14), color: c.ink, align: "center" });
      }
    }
    const word = dir === "gen" ? "Generation" : "Normalization";
    const iafPasses = dir === "gen" ? 1 : Math.min(pass + 1, n);
    const mafPasses = dir === "norm" ? 1 : Math.min(pass + 1, n);
    f.readout.textContent = t(
      `${word}: IAF ${iafPasses} of ${dir === "gen" ? 1 : n} passes, MAF ${mafPasses} of ${dir === "norm" ? 1 : n}.`,
      `${word}：IAF 第 ${iafPasses} / ${dir === "gen" ? 1 : n} 次前向，MAF 第 ${mafPasses} / ${dir === "norm" ? 1 : n} 次。`
    );
  };
  kit.run(f, draw);
}

// ---------- TarFlow: patchify, the shapes ----------

export function patchify(fig, kit) {
  const { t, colors: c } = kit;
  const f = kit.frame({
    title: t("Patchify: a C × H × W image becomes N tokens of D numbers", "Patchify：C × H × W 的图变成 N 个 D 维 token"),
    caption: t(
      "Each S × S patch, across all C channels, becomes one row: a token of D = CS² numbers. Bigger patches give fewer, longer tokens; N · D = CHW never changes. The note's setting, a 3 × 64 × 64 image with S = 2, gives N = 1024 tokens of D = 12.",
      "每个 S × S 的 patch 连同全部 C 个通道，摊平成一行，即一个 D = CS² 维的 token。patch 越大，token 越少越长；N · D = CHW 始终不变。笔记里 3 × 64 × 64 的图取 S = 2，得到 N = 1024 个 D = 12 维的 token。"
    ),
    width: 720,
    height: 360,
  });
  const C = 3;
  const H = 8;
  const W = 8;
  let S = 2;
  // a smooth made-up image, one value in [0, 1] per channel and pixel
  const val = (ch, y, x) =>
    [0.5 + 0.45 * Math.sin(0.8 * x + 0.3 * y), 0.5 + 0.45 * Math.cos(0.5 * y - 0.4 * x + 1), 0.5 + 0.45 * Math.sin(0.6 * (x + y) + 2)][ch];
  const tint = [c.s2, c.s3, c.s1]; // R, G, B
  const chName = ["R", "G", "B"];
  const cs = 24; // pixel size on screen
  const imgX = 64;
  const imgY = 100;
  const off = (ch) => ({ x: 12 * ch, y: -12 * ch }); // channel planes stacked toward the back
  const mx = 400;
  const my = 82;

  const A = 1.2; // image alone
  const B = 2.4; // patch grid in
  const FLY = 4.2; // tokens fly out
  const DUR = 1.0; // one token's trip
  const CYCLE = B + FLY + DUR + 3.6;
  let t0 = kit.reduced ? -5 : 0; // reduced motion opens on the finished matrix
  let pending = false;

  f.group(
    [
      [1, "S = 1"],
      [2, "S = 2"],
      [4, "S = 4"],
    ],
    S,
    (v) => {
      S = v;
      pending = true;
      clock.redraw();
    }
  );

  const draw = (time) => {
    const { ctx } = f;
    if (pending) {
      t0 = time - A;
      pending = false;
    }
    const tc = (((time - t0) % CYCLE) + CYCLE) % CYCLE;
    const P = H / S;
    const Q = W / S;
    const N = P * Q;
    const D = C * S * S;
    const cw = Math.min(300 / D, 24);
    const chh = Math.min(228 / N, 24);
    const startOf = (i) => B + (FLY * i) / N;
    const prog = (i) => ease((tc - startOf(i)) / DUR);
    const hold = tc >= B + FLY + DUR;
    const hi = Math.min(5, N - 1);
    ctx.clearRect(0, 0, f.W, f.H);

    const cell = (x, y, w, h, ch, v, alpha = 1) => {
      ctx.fillStyle = c.paper;
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = rgba(tint[ch], (0.12 + 0.78 * v) * alpha);
      ctx.fillRect(x, y, w, h);
    };
    const src = (ch, y, x) => ({ x: imgX + x * cs + off(ch).x, y: imgY + y * cs + off(ch).y, w: cs, h: cs });
    const tokenOf = (y, x) => Math.floor(y / S) * Q + Math.floor(x / S);
    const colOf = (ch, y, x) => ((y % S) * S + (x % S)) * C + ch;

    // the image: three channel planes, back to front
    for (let ch = C - 1; ch >= 0; ch--) {
      const o = off(ch);
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
          const r = src(ch, y, x);
          const gone = prog(tokenOf(y, x)) > 0;
          cell(r.x, r.y, r.w, r.h, ch, val(ch, y, x), gone ? 0.18 : 1);
        }
      ctx.strokeStyle = c.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let k = 0; k <= W; k++) {
        ctx.moveTo(imgX + o.x + k * cs, imgY + o.y);
        ctx.lineTo(imgX + o.x + k * cs, imgY + o.y + H * cs);
        ctx.moveTo(imgX + o.x, imgY + o.y + k * cs);
        ctx.lineTo(imgX + o.x + W * cs, imgY + o.y + k * cs);
      }
      ctx.stroke();
      // patch grid, fading in
      const g = clamp((tc - A) / (B - A), 0, 1);
      if (g > 0) {
        ctx.strokeStyle = rgba(c.ink, 0.85 * g);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let k = 0; k <= W; k += S) {
          ctx.moveTo(imgX + o.x + k * cs, imgY + o.y);
          ctx.lineTo(imgX + o.x + k * cs, imgY + o.y + H * cs);
          ctx.moveTo(imgX + o.x, imgY + o.y + k * cs);
          ctx.lineTo(imgX + o.x + W * cs, imgY + o.y + k * cs);
        }
        ctx.stroke();
      } else {
        box(ctx, imgX + o.x, imgY + o.y, W * cs, H * cs, { stroke: c.rule });
      }
      label(ctx, chName[ch], imgX + o.x + W * cs + 5, imgY + o.y + 12, { font: f.font(12, 700), color: tint[ch] });
    }
    label(ctx, "C × H × W", imgX + (W * cs) / 2 + 12, 46, { font: f.font(16, 700), color: c.ink, align: "center" });
    label(ctx, `= ${C} × ${H} × ${W}`, imgX + (W * cs) / 2 + 12, 66, { font: f.font(14), color: c.ink3, align: "center" });
    label(ctx, t(`S × S patches, S = ${S}`, `S × S 的 patch，S = ${S}`), imgX + (W * cs) / 2, imgY + H * cs + 26, {
      font: f.font(14),
      color: tc >= A ? c.ink : c.ink3,
      align: "center",
    });

    // the arrow between
    arrow(ctx, 306, 196, 384, 196, c.ink3, 1.5, 8);
    label(ctx, "patchify", 345, 186, { font: f.font(13, 600), color: c.ink3, align: "center" });

    // the token matrix: empty slots
    for (let i = 0; i < N; i++)
      for (let j = 0; j < D; j++) {
        ctx.strokeStyle = c.grid;
        ctx.lineWidth = 0.6;
        ctx.strokeRect(mx + j * cw, my + i * chh, cw, chh);
      }
    box(ctx, mx, my, D * cw, N * chh, { stroke: c.rule });
    label(ctx, `D = CS² = ${D}`, mx + (D * cw) / 2, my - 12, { font: f.font(14, 600), color: c.ink, align: "center" });
    label(ctx, `N = HW / S² = ${N}`, mx + (D * cw) / 2, my + N * chh + 22, { font: f.font(14, 600), color: c.ink, align: "center" });
    // pixel groups of C columns
    ctx.strokeStyle = rgba(c.ink, 0.35);
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let j = C; j < D; j += C) {
      ctx.moveTo(mx + j * cw, my);
      ctx.lineTo(mx + j * cw, my + N * chh);
    }
    ctx.stroke();

    // cells in flight or landed
    let current = -1;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = tokenOf(y, x);
        const p = prog(i);
        if (p <= 0) continue;
        if (p < 1) current = Math.max(current, i);
        for (let ch = 0; ch < C; ch++) {
          const a = src(ch, y, x);
          const j = colOf(ch, y, x);
          const bx = mx + j * cw;
          const by = my + i * chh;
          cell(a.x + (bx - a.x) * p, a.y + (by - a.y) * p, a.w + (cw - a.w) * p, a.h + (chh - a.h) * p, ch, val(ch, y, x));
        }
      }
    // the patch leaving now, or the one picked out at the end
    const mark = hold ? hi : current;
    if (mark >= 0) {
      const py = Math.floor(mark / Q) * S;
      const px = (mark % Q) * S;
      box(ctx, imgX + px * cs - 1, imgY + py * cs - 1, S * cs + 2, S * cs + 2, { stroke: c.ink, width: 2.2 });
      if (hold) {
        box(ctx, mx - 1, my + mark * chh - 1, D * cw + 2, chh + 2, { stroke: c.ink, width: 2.2 });
        ctx.setLineDash([4, 3]);
        ctx.strokeStyle = c.ink3;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(imgX + (px + S) * cs + 2, imgY + (py + S / 2) * cs);
        ctx.lineTo(mx - 4, my + (mark + 0.5) * chh);
        ctx.stroke();
        ctx.setLineDash([]);
        label(ctx, "zₖ,ᵢ ∈ ℝᴰ", mx - 10, my + (mark + 0.5) * chh - 8, { font: f.font(14, 600), color: c.ink, align: "right" });
      }
    }
    f.readout.textContent = t(
      `S = ${S}: N = ${H}·${W} / ${S}² = ${N} tokens, each D = ${C}·${S}² = ${D}; N·D = ${N * D} = C·H·W.`,
      `S = ${S}：N = ${H}·${W} / ${S}² = ${N} 个 token，每个 D = ${C}·${S}² = ${D} 维；N·D = ${N * D} = C·H·W。`
    );
  };
  const clock = kit.run(f, draw);
}

// ---------- TarFlow: one block ----------

export function tarflow(fig, kit) {
  const { t, colors: c } = kit;
  const f = kit.frame({
    title: t("One TarFlow block, N = 6 tokens", "一个 TarFlow block，N = 6 个 token"),
    caption: t(
      "Position i − 1 of the causal Transformer gives (μᵢ, αᵢ) for token i; token 0 is copied. Normalizing takes one pass; generating waits for each new token, so N passes per block.",
      "Causal Transformer 在位置 i − 1 的输出给出第 i 个 token 的 (μᵢ, αᵢ)，第 0 个直接复制。Normalization 一次前向；Generation 每步等新 token，每个 block 串行 N 步。"
    ),
    width: 720,
    height: 440,
  });
  let mode = "norm";
  f.group(
    [
      ["norm", t("Normalization: 1 pass", "Normalization：1 次")],
      ["gen", t("Generation: N passes", "Generation：N 次")],
    ],
    mode,
    (m) => {
      mode = m;
      start = null;
    }
  );
  let start = null;
  const N = 6;
  const x = (i) => 150 + i * 78;
  const CW = 46;
  const ROW = { top: 40, emb: 100, tf: 150, h: 238, mu: 300, out: 380 };

  const draw = (time) => {
    const { ctx } = f;
    if (start == null) start = time;
    const tc = time - start;
    ctx.clearRect(0, 0, f.W, f.H);
    const lit = (on) => (on ? c.ink : c.rule);
    // what is lit this frame
    let front = -1; // normalization: y of the wave front
    let step = -1; // generation: which token is being made
    let sp = 0; // generation: progress within the step
    if (mode === "norm") {
      const CY = 3.2;
      front = 20 + clamp((tc % CY) / 2.2, 0, 1) * (ROW.out + 40 - 20);
    } else {
      const STEP = 1.3;
      const CY = N * STEP + 1.2;
      const u = tc % CY;
      step = Math.min(Math.floor(u / STEP), N);
      sp = clamp((u - step * STEP) / STEP, 0, 1);
      if (u >= N * STEP) ((step = N), (sp = 1));
    }
    const genKnownTop = (i) => mode === "gen" && (i < step || (i === step && sp > 0.85));
    const activeCol = (i) => (mode === "norm" ? true : i === step);
    const onAt = (y, i = null) => (mode === "norm" ? front >= y : i == null ? step >= 1 && step < N : activeCol(i));

    // skip lines: each token travels down beside its column to the output row
    for (let i = 0; i < N; i++) {
      const xx = x(i) + CW + 6;
      ctx.setLineDash([3, 4]);
      ctx.strokeStyle = rgba(c.ref, 0.6);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x(i) + CW, ROW.top + 14);
      ctx.lineTo(xx, ROW.top + 14);
      ctx.lineTo(xx, ROW.out + 14);
      ctx.lineTo(x(i) + CW, ROW.out + 14);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // rows of tokens
    label(ctx, "z̃ₖ", 120, ROW.top + 19, { font: f.font(16, 600), color: c.ink, align: "right" });
    label(ctx, "N × D", 120, ROW.top + 36, { font: f.font(11.5), color: c.ink3, align: "right" });
    for (let i = 0; i < N; i++) {
      const known = mode === "norm" || genKnownTop(i);
      const isNew = mode === "gen" && i === step && sp > 0.85;
      box(ctx, x(i), ROW.top, CW, 28, {
        fill: known ? (isNew ? rgba(c.s2, 0.3) : c.tint) : null,
        stroke: known ? c.ink3 : c.rule,
        dash: known ? null : [4, 3],
      });
      if (known) label(ctx, `z̃${"₀₁₂₃₄₅"[i]}`, x(i) + CW / 2, ROW.top + 19, { font: f.font(13), color: c.ink, align: "center" });
    }
    // embedding and Transformer
    const embOn = onAt(ROW.emb);
    box(ctx, 130, ROW.emb, 470, 30, { fill: embOn ? rgba(c.s1, 0.08) : null, stroke: lit(embOn) });
    label(ctx, t("Linear D → 768  +  positional emb  +  class emb", "Linear D → 768  +  positional emb  +  class emb"), 365, ROW.emb + 20, {
      font: f.font(13),
      color: c.ink,
      align: "center",
    });
    const tfOn = onAt(ROW.tf);
    box(ctx, 130, ROW.tf, 470, 56, { fill: tfOn ? rgba(c.s1, 0.1) : null, stroke: lit(tfOn), width: 1.5 });
    label(ctx, "Causal Transformer", 365, ROW.tf + 34, { font: f.font(16, 600), color: c.ink, align: "center" });
    // the causal mask: position i attends to positions ≤ i
    const MX = 625;
    const MY = ROW.tf - 8;
    const mc = 11;
    for (let a = 0; a < N; a++)
      for (let b = 0; b < N; b++) {
        const allowed = b <= a;
        const hot = mode === "gen" && step >= 1 && step < N && a === step - 1 && allowed;
        ctx.fillStyle = allowed ? (hot ? c.s2 : rgba(c.ink, 0.55)) : c.tint;
        ctx.fillRect(MX + b * mc, MY + a * mc, mc - 1.5, mc - 1.5);
      }
    label(ctx, t("causal mask", "causal mask"), MX + (N * mc) / 2, MY + N * mc + 15, { font: f.font(11.5), color: c.ink3, align: "center" });
    // hidden states
    label(ctx, "h", 120, ROW.h + 17, { font: f.font(16, 600), color: c.ink, align: "right" });
    label(ctx, "N × 768", 120, ROW.h + 33, { font: f.font(11.5), color: c.ink3, align: "right" });
    for (let i = 0; i < N; i++) {
      const on = mode === "norm" ? front >= ROW.h : step >= 1 && step < N && i === step - 1;
      box(ctx, x(i) + 4, ROW.h, CW - 8, 24, { fill: on ? rgba(c.s1, 0.2) : null, stroke: on ? c.s1 : c.rule });
      label(ctx, `h${"₀₁₂₃₄₅"[i]}`, x(i) + CW / 2, ROW.h + 17, { font: f.font(12.5), color: c.ink, align: "center" });
    }
    // head(h_{i−1}) → (μᵢ, αᵢ): shifted by one
    label(ctx, "μ, α", 120, ROW.mu + 19, { font: f.font(16, 600), color: c.ink, align: "right" });
    label(ctx, "N × D", 120, ROW.mu + 35, { font: f.font(11.5), color: c.ink3, align: "right" });
    for (let i = 1; i < N; i++) {
      const on = mode === "norm" ? front >= ROW.mu : i === step && step < N;
      arrow(ctx, x(i - 1) + CW / 2, ROW.h + 26, x(i) + CW / 2 - 4, ROW.mu - 3, on ? c.s1 : rgba(c.ref, 0.5), on ? 1.6 : 1, 6);
      box(ctx, x(i), ROW.mu, CW, 28, { fill: on ? rgba(c.s1, 0.2) : null, stroke: on ? c.s1 : c.rule });
      label(ctx, `μ${"₀₁₂₃₄₅"[i]},α${"₀₁₂₃₄₅"[i]}`, x(i) + CW / 2, ROW.mu + 18, { font: f.font(11.5), color: c.ink, align: "center" });
    }
    label(ctx, "head(hᵢ₋₁)", x(0) + 2, ROW.mu + 20, { font: f.font(12), color: c.s1 });
    // outputs
    label(ctx, "zₖ₋₁", 120, ROW.out + 19, { font: f.font(16, 600), color: c.ink, align: "right" });
    for (let i = 0; i < N; i++) {
      const known = mode === "gen" || front >= ROW.out;
      const on = mode === "norm" ? front >= ROW.out : i === step && step < N;
      box(ctx, x(i), ROW.out, CW, 28, {
        fill: known ? (on && mode === "norm" ? rgba(c.s2, 0.3) : c.tint) : null,
        stroke: on ? c.s2 : known ? c.ink3 : c.rule,
        dash: known ? null : [4, 3],
      });
      if (known) label(ctx, `z${"₀₁₂₃₄₅"[i]}`, x(i) + CW / 2, ROW.out + 19, { font: f.font(13), color: c.ink, align: "center" });
      if (i >= 1 && on) arrow(ctx, x(i) + CW / 2, ROW.mu + 30, x(i) + CW / 2, ROW.out - 3, c.s1, 1.6, 6);
    }
    // generation writes the new token back into the input: the loop that makes it serial
    if (mode === "gen" && step < N && sp > 0.45) {
      const xx = x(step) + CW + 6;
      const a = clamp((sp - 0.45) / 0.4, 0, 1);
      ctx.strokeStyle = c.s2;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(xx, ROW.out + 14);
      ctx.lineTo(xx, ROW.out + 14 - a * (ROW.out - ROW.top));
      ctx.stroke();
      if (a >= 1) arrow(ctx, xx, ROW.top + 24, xx - 4, ROW.top + 16, c.s2, 2, 7);
    }
    label(ctx, t("next block: reverse the token order", "下一个 block：token 顺序反过来"), 690, 430, {
      font: f.font(12),
      color: c.ink3,
      align: "right",
    });

    if (mode === "norm") {
      f.readout.textContent = t(
        "Normalization: z̃ₖ is fully known, so all N tokens go through in one pass. zₖ₋₁,₀ = z̃ₖ,₀ and zₖ₋₁,ᵢ = (z̃ₖ,ᵢ − μᵢ)·e^(−αᵢ).",
        "Normalization：z̃ₖ 全部已知，N 个 token 一次前向算完。zₖ₋₁,₀ = z̃ₖ,₀，zₖ₋₁,ᵢ = (z̃ₖ,ᵢ − μᵢ)·e^(−αᵢ)。"
      );
    } else if (step < N) {
      const i = step;
      f.readout.textContent =
        i === 0
          ? t("Generation, step 1 of 6: z̃ₖ,₀ = zₖ₋₁,₀ (copied).", "Generation，第 1 / 6 步：z̃ₖ,₀ = zₖ₋₁,₀（复制）。")
          : t(
              `Generation, step ${i + 1} of 6: run on z̃ₖ,<${i}, read h${"₀₁₂₃₄₅"[i - 1]} → (μ${"₀₁₂₃₄₅"[i]}, α${"₀₁₂₃₄₅"[i]}), then z̃ₖ,${i} = zₖ₋₁,${i}·e^(α) + μ.`,
              `Generation，第 ${i + 1} / 6 步：输入 z̃ₖ,<${i}，取 h${"₀₁₂₃₄₅"[i - 1]} → (μ${"₀₁₂₃₄₅"[i]}, α${"₀₁₂₃₄₅"[i]})，再 z̃ₖ,${i} = zₖ₋₁,${i}·e^(α) + μ。`
            );
    } else f.readout.textContent = t("Generation: 6 passes for one block.", "Generation：一个 block 串行 6 步。");
  };
  kit.run(f, draw);
}

// ---------- Tweedie: one step of denoising with the score ----------

export function tweedie(fig, kit) {
  const { t, colors: c } = kit;
  const f = kit.frame({
    title: t("Tweedie: E[x | y] = y + σ² ∇ log p(y)", "Tweedie：E[x | y] = y + σ² ∇ log p(y)"),
    caption: t(
      "Clean x: five tight Gaussians. Noise gives y; one step of σ² × score moves y to E[x | y], near a mode when y is clearly closer to it, between modes when not.",
      "干净的 x 是五个很窄的高斯。加噪得 y；沿 σ² × score 走一步到 E[x | y]：y 明显靠近某个 mode 就落在它附近，否则落在 mode 之间。"
    ),
    width: 720,
    height: 380,
  });
  const K = 5;
  const s0 = 0.22;
  const means = Array.from({ length: K }, (_, k) => [2.2 * Math.cos((2 * Math.PI * k) / K + 0.3), 2.2 * Math.sin((2 * Math.PI * k) / K + 0.3)]);
  let sigma = 0.8;
  f.group(
    [
      ["0.4", "σ = 0.4"],
      ["0.8", "σ = 0.8"],
      ["1.3", "σ = 1.3"],
    ],
    "0.8",
    (s) => {
      sigma = Number(s);
      prepare();
      start = null;
    }
  );
  const n = 450;
  const R = kit.rng(3);
  const X = new Float64Array(2 * n);
  const E = new Float64Array(2 * n);
  for (let i = 0; i < n; i++) {
    const m = means[Math.floor(R() * K)];
    X[2 * i] = m[0] + s0 * R.gauss();
    X[2 * i + 1] = m[1] + s0 * R.gauss();
    E[2 * i] = R.gauss();
    E[2 * i + 1] = R.gauss();
  }
  const Y = new Float64Array(2 * n);
  const D = new Float64Array(2 * n); // E[x | y]
  const V = view(200, 20, 340, 340, -4, 4, -4, 4);
  const shade = document.createElement("canvas");
  const score = (y1, y2, v) => {
    // p_σ = Σ_k (1/K) N(m_k, v I), v = s0² + σ²; ∇ log p_σ(y) = Σ_k r_k (m_k − y) / v
    let wsum = 0;
    let g1 = 0;
    let g2 = 0;
    for (const [m1, m2] of means) {
      const w = Math.exp(-((y1 - m1) ** 2 + (y2 - m2) ** 2) / (2 * v));
      wsum += w;
      g1 += w * (m1 - y1);
      g2 += w * (m2 - y2);
    }
    return [g1 / (wsum * v), g2 / (wsum * v), wsum];
  };
  const prepare = () => {
    const v = s0 * s0 + sigma * sigma;
    for (let i = 0; i < 2 * n; i++) Y[i] = X[i] + sigma * E[i];
    for (let i = 0; i < n; i++) {
      const [g1, g2] = score(Y[2 * i], Y[2 * i + 1], v);
      D[2 * i] = Y[2 * i] + sigma * sigma * g1;
      D[2 * i + 1] = Y[2 * i + 1] + sigma * sigma * g2;
    }
    const G = 120;
    shade.width = G;
    shade.height = G;
    const sc = shade.getContext("2d");
    const img = sc.createImageData(G, G);
    const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c.s1) || [0, "21", "67", "d8"];
    const rgb = [1, 2, 3].map((k) => parseInt(m[k], 16));
    const vals = new Float64Array(G * G);
    let max = 0;
    for (let a = 0; a < G; a++)
      for (let b = 0; b < G; b++) {
        const y1 = -4 + (8 * (b + 0.5)) / G;
        const y2 = 4 - (8 * (a + 0.5)) / G;
        const [, , w] = score(y1, y2, v);
        vals[a * G + b] = w;
        max = Math.max(max, w);
      }
    for (let k = 0; k < G * G; k++) {
      img.data[4 * k] = rgb[0];
      img.data[4 * k + 1] = rgb[1];
      img.data[4 * k + 2] = rgb[2];
      img.data[4 * k + 3] = Math.round(255 * 0.32 * (vals[k] / max));
    }
    sc.putImageData(img, 0, 0);
  };
  prepare();
  let start = null;
  const CY = 7;

  const draw = (time) => {
    const { ctx } = f;
    if (start == null) start = time;
    const u = (time - start) % CY;
    const toNoisy = ease((u - 1.0) / 0.9);
    const arrows = clamp((u - 2.1) / 0.7, 0, 1);
    const toMean = ease((u - 3.0) / 1.1);
    const fadeBack = ease((u - 6.3) / 0.7);
    ctx.clearRect(0, 0, f.W, f.H);
    ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha = toNoisy * (1 - fadeBack);
    ctx.drawImage(shade, V.left, V.top, V.w, V.h);
    ctx.globalAlpha = 1;
    box(ctx, V.left, V.top, V.w, V.h, { stroke: c.rule });
    ctx.save();
    ctx.beginPath();
    ctx.rect(V.left, V.top, V.w, V.h);
    ctx.clip();
    // score arrows from y to E[x | y]
    if (arrows > 0 && fadeBack < 1) {
      ctx.strokeStyle = rgba(c.ink, 0.35 * (1 - fadeBack) * (toMean < 1 ? 1 : 0.5));
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const y1 = Y[2 * i];
        const y2 = Y[2 * i + 1];
        ctx.moveTo(V.sx(y1), V.sy(y2));
        ctx.lineTo(V.sx(y1 + arrows * (D[2 * i] - y1)), V.sy(y2 + arrows * (D[2 * i + 1] - y2)));
      }
      ctx.stroke();
    }
    // points: x → y → E[x | y] → back to x
    const col = toMean > 0.5 ? c.s1 : toNoisy > 0.5 ? c.s2 : c.ink3;
    ctx.fillStyle = col;
    for (let i = 0; i < n; i++) {
      let p1 = X[2 * i] + toNoisy * (Y[2 * i] - X[2 * i]);
      let p2 = X[2 * i + 1] + toNoisy * (Y[2 * i + 1] - X[2 * i + 1]);
      p1 += toMean * (D[2 * i] - Y[2 * i]);
      p2 += toMean * (D[2 * i + 1] - Y[2 * i + 1]);
      p1 += fadeBack * (X[2 * i] - p1);
      p2 += fadeBack * (X[2 * i + 1] - p2);
      ctx.fillRect(V.sx(p1) - 1.4, V.sy(p2) - 1.4, 2.8, 2.8);
    }
    ctx.restore();
    for (const [m1, m2] of means) {
      ctx.strokeStyle = c.ink;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(V.sx(m1) - 5, V.sy(m2));
      ctx.lineTo(V.sx(m1) + 5, V.sy(m2));
      ctx.moveTo(V.sx(m1), V.sy(m2) - 5);
      ctx.lineTo(V.sx(m1), V.sy(m2) + 5);
      ctx.stroke();
    }
    // the three stages, the current one in bold
    const stage = u < 1.0 || fadeBack > 0.5 ? 0 : u < 2.1 ? 1 : u < 3.0 ? 2 : 3;
    const lines = [
      [t("1. clean data", "1. 干净数据"), "x ~ p_data", c.ink3],
      [t("2. add noise", "2. 加噪"), "y = x + σε", c.s2],
      [t("3. score", "3. score"), "σ² ∇_y log p_σ(y)", c.ink],
      [t("4. denoise", "4. 去噪"), "E[x | y] = y + σ² ∇ log p_σ(y)", c.s1],
    ];
    lines.forEach(([head, formula, color], k) => {
      const yy = 60 + k * 70;
      label(ctx, head, 20, yy, { font: f.font(13.5, k === stage ? 700 : 400), color: k === stage ? color : c.ink3 });
      label(ctx, formula, 20, yy + 20, { font: f.font(12.5, k === stage ? 600 : 400), color: k === stage ? color : c.ink3 });
    });
    const notes = t(
      [
        "+  clean-data means",
        "shade  p_σ(y),",
        "the noisy density",
        "",
        "A flow gives log p",
        "exactly, so the score",
        "is one backward pass:",
        "no extra network.",
      ],
      ["+  干净数据的均值", "底色  p_σ(y)，", "加噪后的密度", "", "flow 直接给出 log p，", "score 就是一次", "反向传播，", "无须额外网络。"]
    );
    notes.forEach((line, k) => label(ctx, line, 548, 60 + k * 20, { font: f.font(12.5, k >= 4 ? 600 : 400), color: k >= 4 ? c.ink : c.ink3 }));
    f.readout.textContent = t(
      `σ = ${sigma}: the noise std; larger σ pulls more points between the modes.`,
      `σ = ${sigma}：噪声标准差；σ 越大，越多点落在 mode 之间。`
    );
  };
  kit.run(f, draw);
}

// ---------- Normalizing Flow Maps: where each method spends its steps ----------

export function nfm(fig, kit) {
  const { t, colors: c } = kit;
  const f = kit.frame({
    title: t("From noise to data: normalizing-flow jumps and ordinary steps", "从噪声到数据：normalizing flow 的一跳和普通的一步"),
    caption: t(
      "Noise on the left, data on the right. Solid jumps are normalizing flows with an exact log det; dashed ones are ordinary steps.",
      "左边噪声，右边数据。实线是 normalizing flow 的一跳，log det 精确；虚线是普通的一步。"
    ),
    width: 720,
    height: 340,
  });
  const NF = "nf";
  const ORD = "ord";
  const rows = [
    [
      "TarFlow",
      [
        [1, 0.08, NF],
        [0.08, 0, ORD],
      ],
    ],
    [
      "iTARFlow",
      [
        [1, 0.4, NF],
        [0.4, 0.27, ORD],
        [0.27, 0.13, ORD],
        [0.13, 0, ORD],
      ],
    ],
    [
      "Flow map",
      [
        [1, 0.5, ORD],
        [0.5, 0, ORD],
      ],
    ],
    [
      "NFM",
      [
        [1, 0.5, NF],
        [0.5, 0, NF],
      ],
    ],
  ];
  const X0 = 170;
  const X1 = 620;
  const sx = (tt) => X0 + (1 - tt) * (X1 - X0);
  const HOP = 0.85;
  const CY = 4 * HOP + 1.8;
  const bez = (x0, x1, y, hgt, p) => {
    const cx = (x0 + x1) / 2;
    const cy = y - 2 * hgt;
    const q = 1 - p;
    return [q * q * x0 + 2 * q * p * cx + p * p * x1, q * q * y + 2 * q * p * cy + p * p * y];
  };

  const draw = (time) => {
    const { ctx } = f;
    const u = time % CY;
    ctx.clearRect(0, 0, f.W, f.H);
    label(ctx, t("noise  t = 1", "噪声  t = 1"), X0, 24, { font: f.font(13, 600), color: c.ink, align: "center" });
    label(ctx, t("data  t = 0", "数据  t = 0"), X1, 24, { font: f.font(13, 600), color: c.ink, align: "center" });
    rows.forEach(([name, segs], r) => {
      const y = 92 + r * 58;
      label(ctx, name, 20, y + 5, { font: f.font(15, 600), color: c.ink });
      ctx.strokeStyle = c.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(X0, y);
      ctx.lineTo(X1, y);
      ctx.stroke();
      const nf = segs.filter((s) => s[2] === NF).length;
      const ord = segs.length - nf;
      label(ctx, t(`${segs.length} steps`, `${segs.length} 步`), 650, y - 2, { font: f.font(13, 600), color: c.ink, align: "left" });
      label(ctx, `${nf} NF · ${ord} ${t("ord.", "普通")}`, 650, y + 14, { font: f.font(11.5), color: c.ink3, align: "left" });
      let dot = null;
      segs.forEach(([a, b, kind], k) => {
        const p = clamp((u - k * HOP) / (HOP * 0.9), 0, 1);
        const x0 = sx(a);
        const x1 = sx(b);
        const hgt = 8 + 30 * (a - b);
        const color = kind === NF ? c.s1 : c.s2;
        ctx.fillStyle = c.ink3;
        ctx.beginPath();
        ctx.arc(x0, y, 3, 0, 2 * Math.PI);
        ctx.fill();
        if (p > 0) {
          ctx.setLineDash(kind === NF ? [] : [5, 4]);
          ctx.strokeStyle = color;
          ctx.lineWidth = kind === NF ? 2.4 : 2;
          ctx.beginPath();
          for (let s = 0; s <= 40; s++) {
            const [px, py] = bez(x0, x1, y, hgt, (s / 40) * p);
            s ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
          }
          ctx.stroke();
          ctx.setLineDash([]);
          if (p >= 1) {
            const [ax, ay] = bez(x0, x1, y, hgt, 0.93);
            arrow(ctx, ax, ay, x1, y - 1, color, 0.01, 7);
          } else dot = bez(x0, x1, y, hgt, p);
        }
        if (k === segs.length - 1) {
          ctx.fillStyle = c.ink3;
          ctx.beginPath();
          ctx.arc(x1, y, 3, 0, 2 * Math.PI);
          ctx.fill();
        }
      });
      if (dot) {
        ctx.fillStyle = c.ink;
        ctx.beginPath();
        ctx.arc(dot[0], dot[1], 4.5, 0, 2 * Math.PI);
        ctx.fill();
      }
    });
    // legend
    const ly = 318;
    ctx.strokeStyle = c.s1;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(20, ly - 4);
    ctx.lineTo(52, ly - 4);
    ctx.stroke();
    label(ctx, t("normalizing flow: invertible, exact and cheap log det", "normalizing flow：可逆，log det 精确便宜"), 60, ly, {
      font: f.font(12.5),
      color: c.ink,
    });
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = c.s2;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(400, ly - 4);
    ctx.lineTo(432, ly - 4);
    ctx.stroke();
    ctx.setLineDash([]);
    label(ctx, t("ordinary step: no cheap log det", "普通一步：没有便宜的 log det"), 440, ly, { font: f.font(12.5), color: c.ink });
    f.readout.textContent = "";
  };
  kit.run(f, draw);
}
