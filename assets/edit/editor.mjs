// The notes editor at /edit/ (owner, 2026-11-29: a quick editor for notes, on the live site, so the owner never
// writes HTML by hand).
//
// It reads blog/posts.json and a note's two Markdown files (English and Chinese) from the repository through the
// GitHub API, previews them with the build's own renderer (preview.mjs, bundled by the build), and saves every
// changed file, pasted images included, as one commit on main. The deploy then rebuilds the pages, so a save never
// touches the generated HTML. The committed notes/*/index.html catch up the next time someone runs `npm run build`
// (agent, 2026-11-29: the same rule AGENTS.md already gives experiment data pushed from another machine).
//
// Auth is a fine-grained personal access token that the owner makes and pastes in (Contents: read and write, this
// repository only). There is no server to run an OAuth flow, so the token lives in this browser: per tab by default,
// in localStorage when the owner ticks "remember". The page loads nothing from other sites.
//
// For testing, a page served from 127.0.0.1 or localhost may point the API elsewhere: /edit/?api=http://127.0.0.1:4800

import { renderMarkdown, assembleArticle } from "./preview.mjs";

const REPO = "legallchaperone/legallchaperone.github.io";
const BRANCH = "main";
const MANIFEST = "blog/posts.json";
const SOURCES = "blog/posts/";
const TOKEN_KEY = "edit:token";
const LOCAL = ["127.0.0.1", "localhost"].includes(location.hostname);
const API = (LOCAL && new URLSearchParams(location.search).get("api")) || "https://api.github.com";
const META_FIELDS = ["title", "title_zh", "date", "description", "description_zh"];

const $ = (id) => document.getElementById(id);
const ui = {
  note: $("ed-note"),
  fresh: $("ed-new"),
  status: $("ed-status"),
  token: $("ed-token"),
  save: $("ed-save"),
  text: $("ed-text"),
  problems: $("ed-problems"),
  preview: $("ed-preview"),
  file: $("ed-file"),
  meta: $("ed-meta"),
  draft: $("m-draft"),
  flip: $("ed-flip"),
};

const state = {
  token: sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY) || "",
  base: null, // the commit the loaded files came from
  manifest: [], // blog/posts.json as loaded from `base`
  entry: null, // the note being edited, with the owner's changes
  original: null, // its manifest entry as loaded, or null for a new note
  files: {}, // en / zh: { path, text, orig }  (orig is null for a file that does not exist yet)
  images: [], // pasted images waiting for the next save: { path, base64, url }
  lang: "en",
  problems: [],
  busy: false,
};

// ---------- small helpers ----------

const escapeHtml = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const zhPath = (file) => SOURCES + file.replace(/\.md$/, ".zh.md");
const slugOf = (file) => file.replace(/\.md$/, "").replace(/^\d{4}-\d{2}-\d{2}-/, "");
const today = () => new Date().toLocaleDateString("sv-SE"); // YYYY-MM-DD in local time

function setStatus(text, kind = "") {
  ui.status.textContent = text;
  ui.status.dataset.kind = kind;
}

function base64ToUtf8(b64) {
  const bin = atob(b64.replace(/\s/g, ""));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

// ---------- GitHub API ----------

async function gh(method, url, body) {
  const res = await fetch(API + url, {
    method,
    cache: "no-store",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${state.token}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    let detail = "";
    try {
      detail = (await res.json()).message || "";
    } catch {}
    const err = new Error(`GitHub said ${res.status}${detail ? `: ${detail}` : ""}`);
    err.status = res.status;
    throw err;
  }
  return res.status === 204 ? null : res.json();
}

const headSha = async () => (await gh("GET", `/repos/${REPO}/git/ref/heads/${BRANCH}`)).object.sha;

/** A text file at a commit, or null if it does not exist there. */
async function readText(path, ref) {
  try {
    const f = await gh("GET", `/repos/${REPO}/contents/${path.split("/").map(encodeURIComponent).join("/")}?ref=${ref}`);
    return base64ToUtf8(f.content);
  } catch (e) {
    if (e.status === 404) return null;
    throw e;
  }
}

/** Commit files ({ path, text } or { path, base64 }) on top of `parent`. Returns the new commit's sha. */
async function commitFiles(parent, files, message) {
  const blobs = [];
  for (const f of files) {
    const blob = await gh(
      "POST",
      `/repos/${REPO}/git/blobs`,
      f.base64 != null ? { content: f.base64, encoding: "base64" } : { content: f.text, encoding: "utf-8" }
    );
    blobs.push({ path: f.path, mode: "100644", type: "blob", sha: blob.sha });
  }
  const parentCommit = await gh("GET", `/repos/${REPO}/git/commits/${parent}`);
  const tree = await gh("POST", `/repos/${REPO}/git/trees`, { base_tree: parentCommit.tree.sha, tree: blobs });
  const commit = await gh("POST", `/repos/${REPO}/git/commits`, { message, tree: tree.sha, parents: [parent] });
  // not forced: if main moved since `parent`, GitHub refuses and nothing changes
  await gh("PATCH", `/repos/${REPO}/git/refs/heads/${BRANCH}`, { sha: commit.sha, force: false });
  return commit.sha;
}

// ---------- the manifest ----------

/** blog/posts.json with this note's entry applied: replaced in place, or added on top for a new note. */
function manifestWith(text) {
  const list = JSON.parse(text);
  const i = list.findIndex((e) => e.file === state.entry.file);
  if (i >= 0) list[i] = state.entry;
  else list.unshift(state.entry);
  return JSON.stringify(list, null, 2) + "\n";
}

const entryChanged = () => !state.original || JSON.stringify(state.original) !== JSON.stringify(state.entry);

// ---------- loading ----------

async function connect() {
  if (!state.token) return askToken();
  setStatus("Loading…");
  try {
    state.base = await headSha();
    const text = await readText(MANIFEST, state.base);
    state.manifest = JSON.parse(text);
  } catch (e) {
    setStatus(e.status === 401 ? "The token was refused. Make a new one." : e.message, "error");
    if (e.status === 401) askToken();
    return;
  }
  fillNoteList();
  ui.note.disabled = ui.fresh.disabled = false;
  const want = new URLSearchParams(location.search).get("file") || localStorage.getItem("edit:last");
  const entry = state.manifest.find((e) => e.file === want) || state.manifest.find((e) => e.file);
  if (entry) await openNote(entry);
  else setStatus("No notes yet. Press New note.");
}

/** New notes that were never saved but have unsaved text in this browser, plus the one open now. */
function unsavedNew() {
  const out = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (!k?.startsWith("edit:unsaved:")) continue;
    try {
      const saved = JSON.parse(localStorage.getItem(k));
      if (saved.isNew && !state.manifest.some((e) => e.file === saved.entry.file)) out.push(saved.entry);
    } catch {}
  }
  if (state.entry && !state.original && !out.some((e) => e.file === state.entry.file)) out.unshift(state.entry);
  return out;
}

function fillNoteList() {
  const fresh = unsavedNew();
  ui.note.replaceChildren(
    ...fresh.map((e) => new Option(`＋ ${e.title} · not saved yet`, e.file)),
    ...state.manifest.filter((e) => e.file).map((e) => new Option(`${e.draft ? "◌ " : ""}${e.title} · ${e.date}`, e.file))
  );
  if (state.entry) ui.note.value = state.entry.file;
}

async function openNote(entry, { isNew = false, en = "", zh = "" } = {}) {
  if (!confirmLeave()) {
    ui.note.value = state.entry?.file ?? "";
    return;
  }
  state.busy = true;
  try {
    state.original = isNew ? null : structuredClone(entry);
    state.entry = structuredClone(entry);
    state.images = [];
    state.lostImages = [];
    const enPath = SOURCES + entry.file;
    if (isNew) {
      state.files = { en: { path: enPath, text: en, orig: null }, zh: { path: zhPath(entry.file), text: zh, orig: null } };
    } else {
      setStatus("Loading…");
      const [enText, zhText] = await Promise.all([readText(enPath, state.base), readText(zhPath(entry.file), state.base)]);
      state.files = {
        en: { path: enPath, text: enText ?? "", orig: enText },
        zh: { path: zhPath(entry.file), text: zhText ?? "", orig: zhText },
      };
      if (zhText == null) state.files.zh = null; // an English-only note stays English-only
      localStorage.setItem("edit:last", entry.file);
    }
    const restored = restoreAutosave();
    if (isNew) autosave();
    fillNoteList();
    fillMeta();
    switchLang(state.files.zh ? state.lang : "en");
    ui.text.disabled = ui.save.disabled = false;
    ui.note.value = entry.file;
    setStatus(
      restored ? "Restored your unsaved changes from this browser." : isNew ? "New note: nothing is saved until you press Save." : "",
      restored ? "note" : ""
    );
    refresh();
  } catch (e) {
    setStatus(e.message, "error");
  } finally {
    state.busy = false;
  }
}

// ---------- unsaved work survives a closed tab ----------

const autosaveKey = () => `edit:unsaved:${state.entry.file}`;

function autosave() {
  if (!state.entry) return;
  if (!dirty()) return localStorage.removeItem(autosaveKey());
  const files = Object.fromEntries(
    Object.entries(state.files)
      .filter(([, f]) => f)
      .map(([k, f]) => [k, { text: f.text, orig: f.orig }])
  );
  const images = state.images.map((im) => im.path); // the image data itself is too big to keep
  localStorage.setItem(autosaveKey(), JSON.stringify({ entry: state.entry, files, images, isNew: !state.original }));
}

function restoreAutosave() {
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(autosaveKey()) || "null");
  } catch {}
  if (!saved) return false;
  const same =
    Object.entries(saved.files).every(([k, f]) => !state.files[k] || f.text === state.files[k].text) &&
    JSON.stringify(saved.entry) === JSON.stringify(state.entry);
  if (same) return void localStorage.removeItem(autosaveKey());
  const stale = Object.entries(saved.files).some(([k, f]) => state.files[k] && f.orig !== state.files[k].orig);
  if (stale && !confirm("You have unsaved changes to this note from before it was changed elsewhere. Restore them anyway?")) {
    localStorage.removeItem(autosaveKey());
    return false;
  }
  for (const [k, f] of Object.entries(saved.files)) if (state.files[k]) state.files[k].text = f.text;
  state.entry = saved.entry;
  state.lostImages = saved.images ?? [];
  return true;
}

// ---------- editing ----------

const current = () => state.files[state.lang];

const dirty = () =>
  Boolean(state.entry) && (Object.values(state.files).some((f) => f && f.text !== (f.orig ?? null)) || entryChanged() || state.images.length > 0);

function confirmLeave() {
  return !dirty() || confirm("Leave this note? Its unsaved changes stay in this browser and come back when you open it again.");
}

function switchLang(lang) {
  if (lang === "zh" && !state.files.zh) return;
  state.lang = lang;
  for (const b of document.querySelectorAll(".ed-tabs [data-lang]")) {
    b.setAttribute("aria-selected", String(b.dataset.lang === lang));
    b.disabled = b.dataset.lang === "zh" && !state.files.zh;
  }
  ui.text.value = current()?.text ?? ""; // no lang attribute: site.css hides lang="zh" outside a Chinese page
  refresh();
}

function fillMeta() {
  for (const k of META_FIELDS) $(`m-${k}`).value = state.entry[k] ?? "";
  ui.draft.checked = state.entry.draft === true;
}

function readMeta() {
  for (const k of META_FIELDS) {
    const v = $(`m-${k}`).value;
    if (v || k in state.entry) state.entry[k] = v;
  }
  if (ui.draft.checked) state.entry.draft = true;
  else delete state.entry.draft;
}

/** Wrap the selection, or insert a snippet with `sel` standing for it. */
function insert(kind) {
  const ta = ui.text;
  const [a, b] = [ta.selectionStart, ta.selectionEnd];
  const sel = ta.value.slice(a, b);
  const lineStart = a === 0 || ta.value[a - 1] === "\n";
  const snippets = {
    bold: [`**`, sel || "bold", `**`],
    italic: [`*`, sel || "italic", `*`],
    link: [`[`, sel || "text", `](https://)`],
    math: [`\\(`, sel || "x", `\\)`],
    display: [`${lineStart ? "" : "\n"}$$\n`, sel || "x", `\n$$\n`],
    h2: [`${lineStart ? "" : "\n"}\n## `, sel || "Section", ` {#section}\n\n`],
  };
  const [pre, body, post] = snippets[kind];
  ta.setRangeText(pre + body + post, a, b, "end");
  ta.setSelectionRange(a + pre.length, a + pre.length + body.length);
  ta.focus();
  onEdit();
}

function onEdit() {
  const f = current();
  if (f) f.text = ui.text.value;
  autosave();
  schedule();
}

// ---------- images ----------

async function addImage(file) {
  if (!file || !file.type.startsWith("image/")) return;
  if (file.size > 5e6) return setStatus("That image is over 5 MB. Make it smaller first.", "error");
  const ext = (file.type.split("/")[1] || "png").replace("jpeg", "jpg").replace("svg+xml", "svg");
  const base = (file.name && file.name !== "image.png" ? file.name.replace(/\.[^.]+$/, "") : `image-${Date.now().toString(36)}`)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const path = `assets/img/posts/${slugOf(state.entry.file)}/${base || "image"}.${ext}`;
  const buf = new Uint8Array(await file.arrayBuffer());
  let bin = "";
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  state.images = state.images.filter((im) => im.path !== path);
  state.images.push({ path, base64: btoa(bin), url: URL.createObjectURL(file) });
  const ta = ui.text;
  const lineStart = ta.selectionStart === 0 || ta.value[ta.selectionStart - 1] === "\n";
  ta.setRangeText(`${lineStart ? "" : "\n"}\n<img src="/${path}" alt="" loading="lazy">\n\n`, ta.selectionStart, ta.selectionEnd, "end");
  onEdit();
  setStatus(`Added ${path.split("/").pop()}; it is uploaded with the next save. Fill in its alt text.`, "note");
}

// ---------- preview and checks ----------

let timer = 0;
function schedule() {
  clearTimeout(timer);
  timer = setTimeout(refresh, 250);
}

function refresh() {
  if (!state.entry) return;
  const problems = [];
  const en = renderMarkdown(state.files.en.text);
  const zh = state.files.zh ? renderMarkdown(state.files.zh.text) : null;
  for (const e of en.errors) problems.push(`English: ${e.message}`);
  for (const e of zh?.errors ?? []) problems.push(`中文: ${e.message}`);
  let body;
  try {
    body = assembleArticle({ en: en.html, zh: zh ? zh.html : null, names: { en: state.files.en.path, zh: state.files.zh?.path } }).html;
  } catch (e) {
    problems.push(e.message);
    body = zh ? `<div lang="en">${en.html}</div><div lang="zh">${zh.html}</div>` : en.html;
  }
  const text = Object.values(state.files)
    .map((f) => f?.text ?? "")
    .join("\n");
  for (const p of state.lostImages ?? [])
    if (text.includes(`/${p}`) && !state.images.some((im) => im.path === p))
      problems.push(`Paste ${p.split("/").pop()} again: it was never uploaded before the tab closed.`);
  if (!state.entry.title?.trim()) problems.push("The note needs a title (Details).");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(state.entry.date || "")) problems.push("The date should look like 2026-11-29 (Details).");
  state.problems = problems;
  ui.problems.replaceChildren(...problems.map((p) => Object.assign(document.createElement("li"), { textContent: p })));
  ui.save.disabled = !dirty() || problems.length > 0 || state.busy;
  ui.save.textContent = dirty() ? "Save" : "Saved";
  for (const im of state.images) body = body.split(`src="/${im.path}"`).join(`src="${im.url}"`);
  paint(body);
}

function paint(body) {
  const win = ui.preview.contentWindow;
  const y = win?.scrollY ?? 0;
  const title = state.lang === "zh" && state.entry.title_zh ? state.entry.title_zh : state.entry.title;
  ui.preview.onload = () => ui.preview.contentWindow.scrollTo(0, y);
  ui.preview.srcdoc = `<!doctype html><html data-lang="${state.lang}"><head><meta charset="utf-8"><base href="${location.origin}/" target="_blank">
<link rel="stylesheet" href="/assets/katex/katex.min.css"><link rel="stylesheet" href="/assets/site.css"></head>
<body data-active="notes" class="ed-preview"><main><div class="ar-page"><div class="ar-head"><h1>${escapeHtml(title || "")}</h1></div>
<div class="ar-main">${body}</div></div></main>${body.includes("data-anim=") ? '<script type="module" src="/assets/anim.mjs"></script>' : ""}</body></html>`;
}

// ---------- saving ----------

function changedFiles(manifestText) {
  const files = [];
  for (const f of Object.values(state.files)) if (f && f.text !== (f.orig ?? null)) files.push({ path: f.path, text: f.text });
  if (manifestText != null) files.push({ path: MANIFEST, text: manifestText });
  for (const im of state.images) files.push({ path: im.path, base64: im.base64 });
  return files;
}

function askSave() {
  if (ui.save.disabled || state.busy) return;
  readMeta();
  refresh();
  if (state.problems.length) return;
  const names = changedFiles(entryChanged() ? "" : null).map((f) => f.path.split("/").pop());
  $("ed-save-what").textContent = `Commits ${names.join(", ")} to main. The site rebuilds in about a minute.`;
  $("ed-msg").value = state.original ? `docs: Update the note "${state.entry.title}"` : `docs: Add the note "${state.entry.title}"`;
  $("ed-save-dlg").showModal();
}

async function save(message) {
  if (state.busy || !dirty() || state.problems.length) return; // one save at a time, and never an empty commit
  state.busy = true;
  ui.save.disabled = true;
  setStatus("Saving…");
  try {
    let sha;
    for (let attempt = 0; ; attempt++) {
      const head = await headSha();
      // someone else committed since we loaded: fine, unless they changed one of our files
      for (const f of Object.values(state.files)) {
        if (!f || head === state.base) continue;
        const now = await readText(f.path, head);
        if (now !== f.orig)
          throw new Error(
            `${f.path} was changed on GitHub since you opened it, so nothing was saved. Reload to get the new version; your text stays in this browser and you can restore it.`
          );
      }
      const manifestText = entryChanged() ? manifestWith(await readText(MANIFEST, head)) : null;
      const files = changedFiles(manifestText);
      if (!files.length) return setStatus("Nothing to save.");
      try {
        sha = await commitFiles(head, files, message);
        break;
      } catch (e) {
        if (e.status !== 422 || attempt >= 2) throw e; // 422: main moved between reading and committing
      }
    }
    state.base = sha;
    for (const f of Object.values(state.files)) if (f) f.orig = f.text;
    state.original = structuredClone(state.entry);
    const i = state.manifest.findIndex((e) => e.file === state.entry.file);
    if (i >= 0) state.manifest[i] = structuredClone(state.entry);
    else state.manifest.unshift(structuredClone(state.entry));
    fillNoteList();
    ui.note.value = state.entry.file;
    state.images = [];
    localStorage.removeItem(autosaveKey());
    localStorage.setItem("edit:last", state.entry.file);
    watchDeploy(sha);
  } catch (e) {
    setStatus(e.message, "error");
  } finally {
    state.busy = false;
    refresh();
  }
}

async function watchDeploy(sha) {
  const link = `https://github.com/${REPO}/commit/${sha}`;
  const where = state.entry.draft ? "Saved as a draft; it stays off the site." : "Saved. Deploying…";
  setStatus(where, "ok");
  ui.status.innerHTML = `${escapeHtml(where)} <a href="${link}" target="_blank" rel="noopener">commit</a>`;
  if (state.entry.draft) return;
  const page = `/${state.entry.section || "notes"}/${state.entry.slug || slugOf(state.entry.file)}/`;
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 10000));
    let run;
    try {
      run = (await gh("GET", `/repos/${REPO}/actions/runs?head_sha=${sha}&per_page=1`)).workflow_runs?.[0];
    } catch {
      return; // no Actions permission: the commit link is enough
    }
    if (state.base !== sha) return; // a newer save took over
    if (run?.status === "completed") {
      const ok = run.conclusion === "success";
      ui.status.dataset.kind = ok ? "ok" : "error";
      ui.status.innerHTML = ok
        ? `Live: <a href="${page}" target="_blank" rel="noopener">${escapeHtml(page)}</a>`
        : `The deploy failed: <a href="${run.html_url}" target="_blank" rel="noopener">see why</a>`;
      return;
    }
  }
}

// ---------- token and new note ----------

/** Run `fn` with the value of the button that closed a dialog's form (submit fires at the click, close may lag). */
const onDialog = (id, fn) =>
  $(id)
    .querySelector("form")
    .addEventListener("submit", (e) => fn(e.submitter?.value));

function askToken() {
  $("ed-token-in").value = "";
  $("ed-remember").checked = Boolean(localStorage.getItem(TOKEN_KEY));
  $("ed-forget").hidden = !state.token;
  $("ed-token-dlg").showModal();
}

onDialog("ed-token-dlg", (value) => {
  if (value === "forget") {
    state.token = "";
    sessionStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(TOKEN_KEY);
    setStatus("Token forgotten.");
    return;
  }
  if (value !== "ok") return;
  const token = $("ed-token-in").value.trim();
  $("ed-token-in").value = "";
  if (!token) return;
  state.token = token;
  sessionStorage.setItem(TOKEN_KEY, token);
  if ($("ed-remember").checked) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
  connect();
});

function askNew() {
  for (const id of ["n-title", "n-title_zh", "n-slug"]) $(id).value = "";
  $("n-date").value = today();
  $("n-slug").dataset.touched = "";
  $("ed-new-dlg").showModal();
}

$("n-title").addEventListener("input", () => {
  if (!$("n-slug").dataset.touched)
    $("n-slug").value = $("n-title")
      .value.toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
});
$("n-slug").addEventListener("input", () => ($("n-slug").dataset.touched = "1"));

onDialog("ed-new-dlg", async (value) => {
  if (value !== "ok") return;
  const title = $("n-title").value.trim();
  const slug = $("n-slug").value.trim();
  const date = $("n-date").value;
  if (!title || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || !date) return setStatus("A new note needs a title, an address and a date.", "error");
  if (state.manifest.some((e) => e.file && (e.slug || slugOf(e.file)) === slug)) return setStatus(`/notes/${slug}/ is taken.`, "error");
  const entry = {
    title,
    title_zh: $("n-title_zh").value.trim() || title,
    date,
    description: "",
    description_zh: "",
    file: `${date}-${slug}.md`,
    draft: true,
  };
  await openNote(entry, { isNew: true, en: "## 1. First section {#first}\n\nStart here.\n", zh: "## 1. 第一节 {#first}\n\n从这里开始。\n" });
  ui.meta.open = true;
});

// ---------- wiring ----------

ui.text.addEventListener("input", onEdit);
ui.text.addEventListener("keydown", (e) => {
  const mod = e.metaKey || e.ctrlKey;
  if (mod && e.key.toLowerCase() === "b") (e.preventDefault(), insert("bold"));
  else if (mod && e.key.toLowerCase() === "i") (e.preventDefault(), insert("italic"));
  else if (mod && e.key.toLowerCase() === "k") (e.preventDefault(), insert("link"));
  else if (e.key === "Tab" && !mod && !e.shiftKey)
    (e.preventDefault(), ui.text.setRangeText("  ", ui.text.selectionStart, ui.text.selectionEnd, "end"), onEdit());
});
ui.text.addEventListener("paste", (e) => {
  const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith("image/"));
  if (file) (e.preventDefault(), addImage(file));
});
ui.text.addEventListener("dragover", (e) => e.preventDefault());
ui.text.addEventListener("drop", (e) => {
  const file = [...(e.dataTransfer?.files ?? [])].find((f) => f.type.startsWith("image/"));
  if (file) (e.preventDefault(), addImage(file));
});
for (const b of document.querySelectorAll("[data-insert]"))
  b.addEventListener("click", () => (b.dataset.insert === "image" ? ui.file.click() : insert(b.dataset.insert)));
ui.file.addEventListener("change", () => (addImage(ui.file.files[0]), (ui.file.value = "")));
for (const b of document.querySelectorAll(".ed-tabs [data-lang]")) b.addEventListener("click", () => switchLang(b.dataset.lang));
for (const k of [...META_FIELDS, "draft"])
  $(`m-${k}`).addEventListener("input", () => {
    if (!state.entry) return;
    readMeta();
    autosave();
    schedule();
  });

ui.note.addEventListener("change", () => {
  const saved = state.manifest.find((e) => e.file === ui.note.value);
  if (saved) return openNote(saved);
  const fresh = unsavedNew().find((e) => e.file === ui.note.value);
  if (fresh) openNote(fresh, { isNew: true });
});
ui.fresh.addEventListener("click", askNew);
ui.token.addEventListener("click", askToken);
ui.save.addEventListener("click", askSave);
onDialog("ed-save-dlg", (value) => {
  if (value === "ok") save($("ed-msg").value.trim() || "docs: Update a note");
});
ui.flip.addEventListener("click", () => {
  document.body.classList.toggle("ed-show-preview");
  ui.flip.textContent = document.body.classList.contains("ed-show-preview") ? "Edit" : "Preview";
});
document.addEventListener("keydown", (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") (e.preventDefault(), askSave());
});
addEventListener("beforeunload", (e) => {
  if (dirty()) e.preventDefault();
});

connect();
