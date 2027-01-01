// Figures of the note on Heuristic Learning (agent, 2027-01-01). Run from the repository root:
//   node tools/figures/heuristic-learning.mjs
// It rewrites every region between <!-- fig:name --> and <!-- /fig:name --> in the note's two language files. The
// figures go in as plain HTML, so the page build and the editor at /edit/ need nothing extra. Scores are successes out
// of 100 test seeds, from results/univtac/README.md in the TacGuide research repository.

import { readFile, writeFile } from "node:fs/promises";

import { chartSvg, colorOf, withLanguages } from "../../assets/charts.mjs";

const FILES = { en: "blog/posts/2027-01-01-heuristic-learning.md", zh: "blog/posts/2027-01-01-heuristic-learning.zh.md" };

const TASKS = [
  { en: "Lift Bottle", zh: "Lift Bottle" },
  { en: "Pull-out Key", zh: "Pull-out Key" },
  { en: "Bottle in Shelf", zh: "Bottle in Shelf" },
  { en: "Insert Hole", zh: "Insert Hole" },
  { en: "Insert Tube", zh: "Insert Tube" },
];
// One colour per condition in every chart; grey is the trained baseline.
// The open-book condition is labelled "vision and touch" in the note's heading (owner, 2027-01-01: keep that label); the
// scores are those of the policy that reads joints and the head camera.
const WHITE = { name: { en: "Open book", zh: "开卷" }, color: "s4", scores: [100, 53, 100, 98, 88] };
const TOUCH = { name: { en: "Closed book, vision + touch", zh: "闭卷，视觉 + 触觉" }, color: "s2", scores: [83, 51, 94, 0, 86] };
const VISION = { name: { en: "Closed book, vision only", zh: "闭卷，纯视觉" }, color: "s1", scores: [58, 87, 43, 95, 84] };
const VLA = { name: { en: "SimpleTouch (VLA)", zh: "SimpleTouch（VLA）" }, color: "ref", scores: [100, 62, 46, 83, 95] };

const mean = (v) => (v.reduce((a, b) => a + b, 0) / v.length).toFixed(1);
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const r1 = (n) => Math.round(n * 10) / 10;

// Marks are explained in the legend, and a schematic's caption says only that (owner, 2027-01-01: what a legend can say
// does not go in the caption, and no "not data").
const SCHEMATIC = { en: "A schematic.", zh: "示意图。" };
const key = (mark, name) =>
  `<span class="li"><svg style="width:16px;height:16px;min-width:0;flex:none" viewBox="0 0 16 16" aria-hidden="true">${mark}</svg>${name}</span>`;

/** A figure in the site's chart frame. `data` lets the page redraw it with values on hover. */
function figure({ title, legend = "", svg, caption, data }) {
  const script = data ? `\n<script type="application/json" class="viz-data">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>` : "";
  return `<figure class="viz">\n<h4>${title}</h4>${legend ? `\n<div class="legend">${legend}</div>` : ""}\n<div class="viz-scroll">${svg}</div>\n<figcaption>${caption}</figcaption>${script}\n</figure>`;
}

function scores(conditions, caption) {
  return (t) => {
    const spec = {
      kind: "bar",
      title: t({ en: "Success by task", zh: "各任务成功数" }),
      x: { categories: TASKS.map(t) },
      y: { label: t({ en: "Successes out of 100", zh: "100 局中的成功数" }), min: 0, max: 100 },
      series: conditions.map((c) => ({ name: t(c.name), color: c.color, points: c.scores.map((v, i) => [i, v]) })),
    };
    const avg = t({ en: "average", zh: "平均" });
    const legend = conditions
      .map(
        (c, i) => `<span class="li"><i class="sw" style="--c:${colorOf(c, i)}"></i><span>${t(c.name)}, ${avg} <b>${mean(c.scores)}</b></span></span>`
      )
      .join("")
      .replaceAll(", 平均", "，平均");
    return figure({ title: spec.title, legend, svg: withLanguages(false, () => chartSvg(spec)), caption: t(caption), data: spec });
  };
}

// ---------- how a policy is developed and tested ----------

const ARROW = (id) =>
  `<defs><marker id="${id}" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" orient="auto"><path d="M0 0L8 4L0 8z" fill="var(--ink-3)"/></marker></defs>`;

function loop(t, lang) {
  const id = `hl-arrow-${lang}`;
  const box = (x, y, head, sub, strong) =>
    `<rect x="${x}" y="${y}" width="170" height="60" rx="4" fill="${strong ? "var(--ink)" : "var(--paper-2)"}" stroke="${strong ? "var(--ink)" : "var(--rule)"}"/>` +
    `<text x="${x + 85}" y="${y + 26}" text-anchor="middle" class="ax"${strong ? ' style="fill:var(--paper)"' : ""}>${esc(head)}</text>` +
    `<text x="${x + 85}" y="${y + 45}" text-anchor="middle" class="tk"${strong ? ' style="fill:var(--paper)"' : ""}>${esc(sub)}</text>`;
  const line = (d) => `<path d="${d}" fill="none" stroke="var(--ink-3)" stroke-width="1.5" marker-end="url(#${id})"/>`;
  const text = (x, y, s, anchor = "middle") => `<text x="${x}" y="${y}" text-anchor="${anchor}" class="tk">${esc(s)}</text>`;
  const svg =
    `<svg viewBox="0 0 760 316" role="img" aria-label="${t({ en: "The development loop and the final test", zh: "开发循环与最终评测" })}">${ARROW(id)}` +
    text(10, 16, t({ en: "Task instruction, interface, episode budget", zh: "任务说明、接口定义、交互预算" }), "start") +
    line("M95 24V56") +
    box(10, 60, t({ en: "Development agent", zh: "开发 agent" }), t({ en: "a coding LLM", zh: "写代码的 LLM" }), true) +
    box(295, 60, "HL policy", t({ en: "a Python program", zh: "一段 Python 程序" })) +
    box(580, 60, "UniVTAC", t({ en: "development seeds", zh: "开发集种子" })) +
    line("M180 90H291") +
    text(236, 80, t({ en: "writes, edits", zh: "编写、修改" })) +
    line("M465 80H576") +
    text(521, 70, t({ en: "joint targets", zh: "关节动作" })) +
    line("M580 102H469") +
    text(523, 120, t({ en: "joints, RGB,", zh: "关节、RGB、" })) +
    text(523, 135, t({ en: "optional touch", zh: "可选触觉" })) +
    line("M665 120V180H130V124") +
    text(380, 172, t({ en: "pass or fail, and the policy's own observations", zh: "每局成败，以及策略自己的观测轨迹" })) +
    line("M60 120V270H291") +
    text(176, 260, t({ en: "budget spent: freeze", zh: "预算用完，冻结" })) +
    box(295, 240, t({ en: "Frozen HL policy", zh: "冻结的 HL policy" }), t({ en: "no more edits", zh: "不再修改" })) +
    line("M465 270H576") +
    box(580, 240, t({ en: "Test", zh: "正式评测" }), t({ en: "500 episodes, new seeds", zh: "500 局，全新种子" })) +
    `</svg>`;
  return figure({
    title: t({ en: "How a policy is developed and tested", zh: "策略的开发与评测流程" }),
    svg,
    caption: t({
      en: "The agent edits the program between episodes. Once its budget is spent, the program is frozen and tested on seeds it has never met.",
      zh: "agent 在两局之间修改程序；预算用完后程序冻结，再放到从未见过的种子上评测。",
    }),
  });
}

// ---------- what each frozen closed-book policy looks at ----------

// Read by hand from the two frozen programs. `loop`: it keeps looking during the episode; `fork`: it picks one of two motions.
const LOOKS = {
  touch: [{ src: "start" }, { src: "touch", loop: true, fork: true }, { src: "start" }, { src: "rgb", loop: true }, { src: "start" }],
  vision: [{}, { src: "start", fork: true }, { src: "rgb" }, {}, {}],
};
const SRC = {
  rgb: { color: "var(--ch-s1)", name: { en: "camera", zh: "相机" } },
  touch: { color: "var(--ch-s2)", name: { en: "touch", zh: "触觉" } },
  start: { color: "var(--ch-s3)", name: { en: "starting joints", zh: "开局关节" } },
};

function trees(t) {
  const BAND = 52;
  const TOP = 44;
  const H = TOP + BAND * TASKS.length;
  const curve = (x1, y1, x2, y2) =>
    `<path d="M${x1} ${y1}C${(x1 + x2) / 2} ${y1} ${(x1 + x2) / 2} ${y2} ${x2} ${y2}" fill="none" stroke="var(--rule)" stroke-width="1.8"/>`;
  const tree = (x0, cond, looks) => {
    const X = { root: x0 + 8, task: x0 + 58, ask: x0 + 168, leaf: x0 + 232, bar: x0 + 252 };
    const mid = TOP + (BAND * TASKS.length) / 2;
    let edges = "";
    let marks = `<text x="${x0}" y="14" class="ax">${esc(t(cond.name))}</text><line x1="${x0}" x2="${x0 + 352}" y1="26" y2="26" stroke="var(--ink)"/>`;
    TASKS.forEach((task, i) => {
      const y = TOP + BAND * (i + 0.5);
      const look = looks[i];
      const leaves = look.fork ? [y - 10, y + 10] : [y];
      edges += curve(X.root, mid, X.task, y) + curve(X.task, y, look.src ? X.ask : X.leaf, y);
      if (look.src) edges += leaves.map((l) => curve(X.ask, y, X.leaf, l)).join("");
      marks += `<circle cx="${X.task}" cy="${y}" r="4" fill="var(--ink)"/><text x="${X.task - 4}" y="${y - 12}" class="tk" style="fill:var(--ink)">${esc(t(task))}</text>`;
      if (look.src) {
        const s = SRC[look.src];
        if (look.loop) marks += `<circle cx="${X.ask}" cy="${y}" r="12.5" fill="none" stroke="${s.color}" stroke-width="2"/>`;
        marks += `<circle cx="${X.ask}" cy="${y}" r="8" fill="${s.color}" stroke="var(--paper)" stroke-width="1.5"/>`;
      }
      marks += leaves.map((l) => `<circle cx="${X.leaf}" cy="${l}" r="4" fill="var(--paper)" stroke="var(--ink-3)" stroke-width="1.6"/>`).join("");
      const v = cond.scores[i];
      marks += `<rect x="${X.bar}" y="${y - 4}" width="70" height="8" rx="4" fill="var(--paper-3)"/>`;
      if (v) marks += `<rect x="${X.bar}" y="${y - 4}" width="${r1(Math.max(8, v * 0.7))}" height="8" rx="4" fill="var(--ink-3)"/>`;
      marks += `<text x="${x0 + 352}" y="${y + 4.5}" text-anchor="end" class="vl">${v}</text>`;
    });
    return `${edges}<circle cx="${X.root}" cy="${mid}" r="5" fill="var(--ink)"/>${marks}`;
  };
  const sw = (s) => `<span class="li"><i class="sw" style="--c:${s.color};border-radius:50%"></i>${t({ en: "reads ", zh: "读" })}${t(s.name)}</span>`;
  const ring = `<span class="li"><i class="sw" style="--c:transparent;border:2px solid var(--ink-3);border-radius:50%"></i>${t({ en: "ring: keeps looking during the episode", zh: "外圈：一局中途还会看" })}</span>`;
  const plain = `<span class="li">${t({ en: "no dot: one fixed motion", zh: "没有圆点：一条固定轨迹" })}</span>`;
  return figure({
    title: t({ en: "What each frozen policy looks at", zh: "冻结后的策略在看什么" }),
    legend: [SRC.rgb, SRC.touch, SRC.start].map(sw).join("") + ring + plain,
    svg: `<svg viewBox="0 0 760 ${H}" role="img" aria-label="${t({ en: "Inputs each closed-book policy reads, by task", zh: "两份闭卷策略在各任务上读取的输入" })}">${tree(0, TOUCH, LOOKS.touch)}${tree(404, VISION, LOOKS.vision)}</svg>`,
    caption: t({
      en: "From task, to what the code checks, to the motion it runs, with successes out of 100 at the end. Only one branch reads touch: Pull-out Key.",
      zh: "从任务，到代码判断的依据，再到执行的动作；末端是 100 局中的成功数。读触觉的分支只有一个：Pull-out Key。",
    }),
  });
}

// ---------- schematic: twigs over a plane of situations ----------

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let x = Math.imul(s ^ (s >>> 15), s | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function plane(t, lang) {
  const SIDE = 232;
  // where each twig starts and the way it heads, in degrees
  const ROOTS = [
    [40, 204, -52, "var(--ch-s1)"],
    [204, 184, -138, "var(--ch-s2)"],
    [116, 18, 96, "var(--ch-ref)"],
    [16, 74, 12, "var(--ch-ref)"],
    [218, 46, 158, "var(--ch-ref)"],
    [130, 224, -96, "var(--ch-ref)"],
    [74, 118, -20, "var(--ch-ref)"],
  ];
  const rand = rng(7);
  const twigs = ROOTS.map(([x0, y0, heading, color]) => {
    const lines = [];
    const tips = [];
    const grow = (x, y, angle, length, depth) => {
      const ex = x + length * Math.cos((angle * Math.PI) / 180);
      const ey = y + length * Math.sin((angle * Math.PI) / 180);
      lines.push([x, y, ex, ey]);
      if (!depth) return void tips.push([ex, ey]);
      const n = rand() < 0.34 ? 2 : 3;
      for (let i = 0; i < n; i++) grow(ex, ey, angle + (rand() * 2 - 1) * 62, length * (0.74 + rand() * 0.18), depth - 1);
    };
    grow(x0, y0, heading, 38, 3);
    return { color, lines, tips: tips.filter(([a, b]) => a > 5 && a < SIDE - 5 && b > 5 && b < SIDE - 5) };
  });
  const panel = (k, count) => {
    const shown = twigs.slice(0, count);
    const clip = `hl-plane-${lang}-${k}`;
    return (
      `<g transform="translate(${k * 264} 0)"><clipPath id="${clip}"><rect width="${SIDE}" height="${SIDE}" rx="4"/></clipPath>` +
      `<rect x=".5" y=".5" width="${SIDE - 1}" height="${SIDE - 1}" rx="4" fill="var(--paper)" stroke="var(--rule)"/><g clip-path="url(#${clip})">` +
      shown.map((w) => w.tips.map(([a, b]) => `<circle cx="${r1(a)}" cy="${r1(b)}" r="10" fill="${w.color}" opacity=".18"/>`).join("")).join("") +
      shown
        .map(
          (w) =>
            `<path d="${w.lines.map((l) => `M${r1(l[0])} ${r1(l[1])}L${r1(l[2])} ${r1(l[3])}`).join("")}" stroke="${w.color}" opacity=".3" fill="none"/>`
        )
        .join("") +
      shown.map((w) => w.tips.map(([a, b]) => `<circle cx="${r1(a)}" cy="${r1(b)}" r="2.6" fill="${w.color}"/>`).join("")).join("") +
      `</g><text x="${SIDE / 2}" y="${SIDE + 22}" text-anchor="middle" class="ax">${esc(t({ en: `${count} ${count === 1 ? "policy" : "policies"}`, zh: `${count} 个 policy` }))}</text></g>`
    );
  };
  return figure({
    title: t({ en: "Covering a plane of situations, one policy at a time", zh: "用一个个 policy 去盖住所有情况" }),
    legend:
      key(
        `<rect x="1" y="1" width="14" height="14" rx="2" fill="var(--paper)" stroke="var(--ink-3)"/>`,
        t({ en: "Every situation that can come up", zh: "所有可能遇到的情况" })
      ) +
      key(`<circle cx="8" cy="8" r="3.2" fill="var(--ch-s1)"/>`, t({ en: "A situation the policy handles", zh: "policy 能处理的一种情况" })) +
      key(`<circle cx="8" cy="8" r="8" fill="var(--ch-s1)" opacity=".25"/>`, t({ en: "What it covers", zh: "覆盖范围" })),
    svg: `<svg viewBox="0 0 760 262" role="img" aria-label="${t({ en: "Schematic of policies covering a plane", zh: "policy 覆盖平面的示意图" })}">${panel(0, 1)}${panel(1, 2)}${panel(2, 7)}</svg>`,
    caption: t(SCHEMATIC),
  });
}

// ---------- schematic: what each side costs as situations pile up ----------

// Runs come whole, so each cost is a staircase: ceil(situations / covered per run) x cost per run. The numbers are made
// up to show the shape: a development run covers 1.25 and costs 1, a training run covers 16 and costs 6.
function tradeoff(t) {
  const M = { left: 40, right: 740, top: 20, bottom: 266 };
  const X = (n) => r1(M.left + (n / 20) * (M.right - M.left));
  const Y = (c) => r1(M.bottom - (c / 17) * (M.bottom - M.top));
  const stairs = (covers, cost) => {
    let d = `M${X(0)} ${Y(cost)}`;
    for (let k = 1; k * covers < 20; k++) d += `H${X(k * covers)}V${Y((k + 1) * cost)}`;
    return `${d}H${X(20)}`;
  };
  const cross = X(7.5); // the seventh development run is the first to cost more than one training run
  const path = (d, color) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round"/>`;
  const svg =
    `<svg viewBox="0 0 760 300" role="img" aria-label="${t({ en: "Schematic cost of HL and of learning against the number of situations", zh: "HL 与 learning 的总成本随情况数变化的示意图" })}">` +
    `<line x1="${M.left}" x2="${M.right}" y1="${M.bottom}" y2="${M.bottom}" stroke="var(--ch-axis)"/><line x1="${M.left}" x2="${M.left}" y1="${M.top}" y2="${M.bottom}" stroke="var(--ch-axis)"/>` +
    `<line x1="${cross}" x2="${cross}" y1="${M.top + 24}" y2="${M.bottom}" stroke="var(--ink-3)" stroke-dasharray="4 4"/>` +
    path(stairs(16, 6), "var(--ch-ref)") +
    path(stairs(1.25, 1), "var(--ch-s1)") +
    `<text x="${cross}" y="${M.top + 14}" text-anchor="middle" class="ax">${t({ en: "threshold", zh: "阈值" })}</text>` +
    `<text x="${(M.left + cross) / 2}" y="${M.bottom - 12}" text-anchor="middle" class="tk">${t({ en: "HL is cheaper", zh: "HL 更划算" })}</text>` +
    `<text x="${(cross + M.right) / 2}" y="${M.bottom - 12}" text-anchor="middle" class="tk">${t({ en: "learning is cheaper", zh: "learning 更划算" })}</text>` +
    `<text x="${(M.left + M.right) / 2}" y="292" text-anchor="middle" class="ax">${t({ en: "Situations that can come up", zh: "可能遇到的情况数" })}</text>` +
    `<text x="22" y="${(M.top + M.bottom) / 2}" text-anchor="middle" class="ax" transform="rotate(-90 22 ${(M.top + M.bottom) / 2})">${t({ en: "Total cost", zh: "总成本" })}</text></svg>`;
  const li = (color, name) => `<span class="li"><i class="sw" style="--c:${color}"></i>${name}</span>`;
  return figure({
    title: t({ en: "When does writing policies stop paying off?", zh: "写策略，写到什么时候不再划算？" }),
    legend:
      li("var(--ch-s1)", t({ en: "HL: cheap runs, each covering little", zh: "HL：单次便宜，覆盖少" })) +
      li("var(--ch-ref)", t({ en: "Learning: costly runs, each covering a lot", zh: "Learning：单次昂贵，覆盖多" })) +
      key(`<path d="M1 14H8V3H15" fill="none" stroke="var(--ink-3)" stroke-width="2"/>`, t({ en: "One more run", zh: "多开发或训练一次" })),
    svg,
    caption: t(SCHEMATIC),
  });
}

const FIGURES = {
  loop,
  exp1: scores([WHITE, VLA], {
    en: "Policies written with full access to the simulator, against the trained model, on the same 100 test seeds per task.",
    zh: "能看到仿真器全部信息时写出的策略，与训练出来的模型对比；每个任务用同样的 100 个测试种子。",
  }),
  exp2: scores([WHITE, TOUCH, VLA], {
    en: "With the source code hidden, four tasks lose between 2 and 17 points. Insert Hole goes from 98 to 0.",
    zh: "藏起源码后，四个任务下降 2 到 17 分，Insert Hole 则从 98 掉到 0。",
  }),
  exp3: scores([WHITE, TOUCH, VISION, VLA], {
    en: "The two closed-book agents had the same 30 episodes per task, yet they are far apart on four of the five tasks.",
    zh: "两个闭卷 agent 的预算同为每任务 30 局，五个任务里却有四个相差悬殊。",
  }),
  trees,
  plane,
  tradeoff,
};

for (const [lang, file] of Object.entries(FILES)) {
  const t = (v) => (v && typeof v === "object" ? v[lang] : v);
  let text = await readFile(file, "utf8");
  for (const [name, draw] of Object.entries(FIGURES)) {
    const region = new RegExp(`(<!-- fig:${name} -->\\n)[\\s\\S]*?(<!-- /fig:${name} -->)`);
    if (!region.test(text)) throw new Error(`${file}: no region for the figure "${name}"`);
    text = text.replace(region, (_, open, close) => `${open}\n${draw(t, lang)}\n\n${close}`);
  }
  await writeFile(file, text);
  console.log(file);
}
