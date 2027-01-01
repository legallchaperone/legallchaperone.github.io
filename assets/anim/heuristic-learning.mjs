// The 3D sketch in the note on Heuristic Learning (blog/posts/2027-01-01-heuristic-learning.md), loaded by
// /assets/anim.mjs. A schematic: the floor is task space, the height is the chance of success. The same
// situations are dropped on both sides (owner, 2027-01-01: compare how the two methods cover task space, in 3D).

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// Each hand-written branch handles the cases close to the one it was written for.
const RADIUS = 0.075;
const BRANCHES = [
  [0.2, 0.26],
  [0.36, 0.62],
  [0.5, 0.34],
  [0.64, 0.7],
  [0.76, 0.42],
  [0.26, 0.84],
  [0.84, 0.16],
];
// A learned policy is high wherever its data reaches, and falls off outside.
const DATA = [
  [0.3, 0.3, 0.17],
  [0.48, 0.5, 0.17],
  [0.3, 0.68, 0.14],
  [0.68, 0.62, 0.14],
];
const learned = (x, y) => {
  const near = DATA.reduce((sum, [a, b, s]) => sum + Math.exp(-((x - a) ** 2 + (y - b) ** 2) / (2 * s * s)), 0);
  return 1 - Math.exp(-2 * near ** 1.4);
};
const coded = (x, y) => (BRANCHES.some(([a, b]) => Math.hypot(x - a, y - b) < RADIUS) ? 1 : 0);

function rgba(hex, a) {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  return m ? `rgba(${parseInt(m[1], 16)}, ${parseInt(m[2], 16)}, ${parseInt(m[3], 16)}, ${a})` : hex;
}

export function coverage(fig, kit) {
  const { t, colors } = kit;
  const f = kit.frame({
    title: t("How the two methods cover task space", "两种方法在任务空间里的覆盖"),
    caption: t("A schematic.", "示意图。"),
    width: 720,
    height: 340,
  });
  const { ctx } = f;
  // marks are explained in a legend and on the axes, the caption stays short (owner, 2027-01-01)
  const legend = document.createElement("div");
  legend.className = "legend";
  const dot = (fill, name) =>
    `<span class="li"><svg style="width:12px;height:12px;min-width:0;flex:none" viewBox="0 0 12 12" aria-hidden="true"><circle cx="6" cy="6" r="4.4" fill="${fill}" stroke="var(--ink)" stroke-width="1.6"/></svg>${name}</span>`;
  legend.innerHTML =
    dot("var(--ink)", t("A random situation, handled", "随机情况：成功")) + dot("var(--paper)", t("A random situation, failed", "随机情况：失败"));
  fig.querySelector("h4").after(legend);
  const rand = kit.rng(11);
  const situations = Array.from({ length: 34 }, () => [0.06 + 0.88 * rand(), 0.06 + 0.88 * rand()]);

  const S = 205; // floor size
  const Z = 92; // height of a certain success
  const TILT = 0.5;

  function panel(cx, az, name, note, color, height, drawBody) {
    const cy = 218;
    const cos = Math.cos(az);
    const sin = Math.sin(az);
    const depth = (x, y) => (x - 0.5) * sin + (y - 0.5) * cos;
    const at = (x, y, z) => [cx + S * ((x - 0.5) * cos - (y - 0.5) * sin), cy + S * TILT * depth(x, y) - z * Z];
    const poly = (pts) => {
      ctx.beginPath();
      pts.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p)));
      ctx.closePath();
    };

    poly([at(0, 0, 0), at(1, 0, 0), at(1, 1, 0), at(0, 1, 0)]);
    ctx.fillStyle = colors.paper;
    ctx.fill();
    ctx.strokeStyle = colors.rule;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.strokeStyle = colors.grid;
    ctx.beginPath();
    for (let i = 1; i < 8; i++) {
      ctx.moveTo(...at(i / 8, 0, 0));
      ctx.lineTo(...at(i / 8, 1, 0));
      ctx.moveTo(...at(0, i / 8, 0));
      ctx.lineTo(...at(1, i / 8, 0));
    }
    ctx.stroke();

    // far to near, so that what is in front covers what is behind
    const parts = drawBody({ at, depth, poly, color });
    for (const [x, y] of situations) {
      const h = height(x, y);
      const ok = h > 0.5;
      parts.push([
        depth(x, y) + (h > 0 ? 0.08 : 0.01),
        () => {
          const [px, py] = at(x, y, h);
          ctx.beginPath();
          ctx.arc(px, py, 3.6, 0, 2 * Math.PI);
          ctx.fillStyle = ok ? colors.ink : colors.paper;
          ctx.fill();
          ctx.strokeStyle = ok ? colors.paper : colors.ink;
          ctx.lineWidth = ok ? 1 : 1.4;
          ctx.stroke();
        },
      ]);
    }
    parts.sort((a, b) => a[0] - b[0]).forEach(([, draw]) => draw());

    ctx.textAlign = "center";
    ctx.fillStyle = colors.ink;
    ctx.font = f.font(14, 600);
    ctx.fillText(name, cx, 18);
    ctx.fillStyle = colors.ink3;
    ctx.font = f.font(12.5);
    ctx.fillText(note, cx, 37);

    // what the height and the floor stand for
    const ax = cx - 158;
    ctx.fillText(t("Task space", "任务空间"), cx, 326);
    ctx.strokeStyle = colors.ink3;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(ax, cy);
    ctx.lineTo(ax, cy - Z);
    ctx.moveTo(ax - 4, cy - Z + 6);
    ctx.lineTo(ax, cy - Z);
    ctx.lineTo(ax + 4, cy - Z + 6);
    ctx.stroke();
    ctx.textAlign = "left";
    ctx.fillText(t("Chance of success", "成功的可能性"), ax - 10, cy - Z - 10);
  }

  const columns = ({ at, depth, color }) =>
    BRANCHES.map(([x, y]) => [
      depth(x, y),
      () => {
        const [bx, by] = at(x, y, 0);
        const [, ty] = at(x, y, 1);
        const rx = RADIUS * S;
        const ry = rx * TILT;
        ctx.beginPath();
        ctx.ellipse(bx, by, rx, ry, 0, 0, Math.PI);
        ctx.lineTo(bx - rx, ty);
        ctx.ellipse(bx, ty, rx, ry, 0, Math.PI, 0, true);
        ctx.closePath();
        ctx.fillStyle = colors.paper;
        ctx.fill();
        ctx.fillStyle = rgba(color, 0.42);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(bx, ty, rx, ry, 0, 0, 2 * Math.PI);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.strokeStyle = colors.paper;
        ctx.lineWidth = 1;
        ctx.stroke();
      },
    ]);

  const N = 34;
  const grid = Array.from({ length: N + 1 }, (_, i) => Array.from({ length: N + 1 }, (_, j) => learned(i / N, j / N)));
  const surface = ({ at, depth, poly, color }) => {
    const parts = [];
    for (let i = 0; i < N; i++)
      for (let j = 0; j < N; j++) {
        const h = (grid[i][j] + grid[i + 1][j] + grid[i + 1][j + 1] + grid[i][j + 1]) / 4;
        if (h < 0.004) continue;
        // light from the back left, so the slopes that face the reader are darker
        const slope =
          (grid[i][j] + grid[i][j + 1] - grid[i + 1][j] - grid[i + 1][j + 1]) * 0.5 +
          (grid[i][j] + grid[i + 1][j] - grid[i][j + 1] - grid[i + 1][j + 1]) * 0.25;
        parts.push([
          depth((i + 0.5) / N, (j + 0.5) / N),
          () => {
            poly([
              at(i / N, j / N, grid[i][j]),
              at((i + 1) / N, j / N, grid[i + 1][j]),
              at((i + 1) / N, (j + 1) / N, grid[i + 1][j + 1]),
              at(i / N, (j + 1) / N, grid[i][j + 1]),
            ]);
            ctx.globalAlpha = clamp(h * 10, 0, 1); // the skirt fades into the floor
            ctx.fillStyle = colors.paper;
            ctx.fill();
            ctx.fillStyle = rgba(color, clamp(0.3 + 0.16 * h + 2.1 * slope, 0.1, 0.9));
            ctx.fill();
            ctx.strokeStyle = rgba(color, 0.45);
            ctx.lineWidth = 0.6;
            ctx.stroke();
            ctx.globalAlpha = 1;
          },
        ]);
      }
    return parts;
  };

  const clock = kit.run(f, (time) => {
    ctx.clearRect(0, 0, f.W, f.H);
    const az = 0.62 + 0.3 * Math.sin(time * 0.35);
    panel(180, az, "HL", t("works only where a branch was written", "只在写过分支的地方成立"), colors.s1, coded, columns);
    panel(540, az, "Learning", t("connects into one region around its data", "在数据覆盖的区域连成一片"), colors.ref, learned, surface);
  });
  clock.redraw(); // the first frame at once, before the figure is scrolled to
}
