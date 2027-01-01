# Writing for the site

The site is plain static files. Notes and experiments are written in Markdown and turned into pages by one command; the home page is edited by hand.

The writing section is called **Notes** and is served at `/notes/` (owner, 2026-11-25: these are notes, not blog posts yet). Its sources stay in `blog/`, because the writeup engine and the old viewer read them there: Markdown in `blog/posts/`, the manifest in `blog/posts.json`.

**Blog** posts are a separate section, served at `/blog/` (owner, 2027-01-01: a post like the Heuristic Learning one belongs in a blog section, not in the notes). They share the folder, the manifest and every step below with the notes; the entry carries `"section": "blog"`, which puts the page at `/blog/<slug>/` and lists it on `/blog/` and under Blog on the home page. The RSS feed covers both.

Run every command below from the repository root.

## 0. First time only

```bash
npm install --prefix writeup
```

The build borrows the writeup engine's Markdown, KaTeX and code-highlighting packages, so they have to be installed once.

## 1. Preview while you write

```bash
npm run dev
```

Open `http://127.0.0.1:4700/`. Pages are rebuilt on every reload, so save the Markdown file and refresh. The preview also shows drafts; nothing is written to disk. A mistake in a manifest or in a formula shows up as a red error page that names the file. The preview restarts itself when a file in `tools/` changes.

### Or edit in the browser

`https://cwx.world/edit/` edits notes without a checkout: pick a note or press **New note**, write Markdown in English and 中文 (two tabs) beside the page's own preview, paste or drop images, and press **Save** (⌘S). A save is one commit on `main` with the changed Markdown files, `blog/posts.json` and any images (in `assets/img/posts/<slug>/`); the deploy rebuilds the site in about a minute, and the status line says when it is live. A new note starts as a draft. Save is refused while a formula does not parse or the two languages' headings do not line up, which are the checks the build makes. Unsaved text stays in the browser if the tab closes (owner, 2026-11-29: a quick editor for notes, on the live site).

The editor needs a fine-grained personal access token that only you hold: this repository only, **Contents: Read and write**, and **Actions: Read-only** to see the deploy finish. It is kept for the tab, or on the device if you tick "remember". A remembered token sits in storage that every page on cwx.world can read, and the old viewer `blog/post.html` still loads scripts from cdn.jsdelivr.net, so leave "remember" off until that page is gone or pinned (agent, 2026-11-29). A save made in the browser leaves the committed `notes/*/index.html` behind until someone runs `npm run build`, so pull before working locally (agent, 2026-11-29). To try the editor against a stand-in API on your own machine, open `http://127.0.0.1:4700/edit/?api=http://127.0.0.1:<port>`.

## 2. Add a note

**Create the Markdown file** in `blog/posts/`, for example `blog/posts/2026-12-01-flow-matching.md`. There is no front matter; start with the text. Each `##` heading becomes an entry in the contents list (a post with fewer than three gets no list).

**Register it** in `blog/posts.json`:

```json
{
  "title": "Flow Matching in One Page",
  "date": "2026-12-01",
  "description": "One sentence, shown in the Blog list and on the home page.",
  "file": "2026-12-01-flow-matching.md"
}
```

| Field                        | Meaning                                                                                                   |
| ---------------------------- | --------------------------------------------------------------------------------------------------------- |
| `title`                      | Required.                                                                                                 |
| `date`                       | Required, `YYYY-MM-DD`. Posts are listed newest first.                                                    |
| `file`                       | The Markdown file in `blog/posts/`.                                                                       |
| `description`                | Optional but recommended: the one-line summary in the lists.                                              |
| `slug`                       | Optional. The address is `/notes/<slug>/`; by default the file name without the date and `.md`.           |
| `section`                    | Optional. `"blog"` makes it a blog post at `/blog/<slug>/`; without it, it is a note at `/notes/<slug>/`. |
| `links`                      | Optional extra links beside "Read" in the Blog list: `[{ "label": "Code", "url": "https://…" }]`.         |
| `draft`                      | Optional. `true` keeps the post out of the build; it still shows in `npm run dev`.                        |
| `title_zh`, `description_zh` | The Chinese title and summary of a bilingual post (see below).                                            |
| `cite`                       | Optional. `true` adds a Citation section with a BibTeX entry at the end.                                  |
| `cover`                      | Optional. The picture shown when the link is shared on X and elsewhere (see below).                       |
| `url`                        | Instead of `file`: link to a page built elsewhere. The writeup engine adds its articles this way.         |

**The share card.** A shared link shows a picture beside the title and description (the `og:image` and `twitter:card` tags). It is the entry's `cover`, a site path such as `/assets/img/posts/flow-matching/cover.png`; without one, the first PNG, JPEG, WebP or GIF under `/assets/` in the note; without that, `/assets/img/og-default.png`, a card for the whole site. Make a cover 1200 × 630 (1.91 : 1) and under 5 MB: X crops other shapes to that ratio, and it does not show SVGs. X keeps a card for about a week, so a link shared before the cover changed keeps its old card; add `?v=2` to the link to fetch it again (owner, 2026-12-03: a cover field with fallbacks).

**Build and publish:**

```bash
npm run build
```

```bash
git add blog notes assets index.html feed.xml sitemap.xml
```

```bash
git commit -m "feat: Add the flow matching post"
```

```bash
git push
```

`npm run build` writes `notes/<slug>/index.html` or `blog/<slug>/index.html`, refreshes the lists in `notes/index.html`, `blog/index.html` and `index.html`, and rewrites `feed.xml` and `sitemap.xml`. The generated pages are committed; GitHub Actions only copies files. To check that nothing is stale before a commit, run `npm run build -- --check`.

### Two languages

New posts are written in English and Chinese (owner, 2026-11-25). Put the Chinese text in a twin file next to the English one:

```
blog/posts/2026-12-01-flow-matching.md      English
blog/posts/2026-12-01-flow-matching.zh.md   Chinese
```

and add `title_zh` and `description_zh` to the manifest entry. The page then gets an EN / 中文 switch, and the reader's choice is remembered across the site.

The two files are matched heading by heading: each `##` heading becomes one heading that carries both languages, and the text under it is shown in the chosen language. So both files need the same `##` headings in the same order; the build stops with a message that names the first place they differ. A post without a `.zh.md` twin stays English only, as the older posts do.

### House rules for a post

- A post about an experiment comes after its experiment page. Link the experiment page and the code near the top with link cards.
- Load the `writing-style` skill (`.claude/skills/writing-style/`) before writing or editing prose.
- Add `"cite": true` when the post reports results someone might cite.
- A note typed up from handwritten notes keeps their order, their reasoning and the owner's own asides, but reads as a note: whole sentences, a line on why each section follows from the last, and numbered section headings (owner, 2026-11-28: keep my thinking and my language; owner, 2026-11-29, on the same note: polish it, the raw transcription read as forced and not like a note; agent, 2026-11-28: applied to every note typed up from handwriting). Fix plain slips, and tell the owner which.

## 3. What a post can contain

Plain Markdown: headings, bold, lists, quotes, links, tables, fenced code (name the language, e.g. ` ```python `, to get colours).

- **Maths**: inline `\(E = mc^2\)`, display `$$ ... $$`. It is rendered at build time; a KaTeX error stops the build and says where.
- **Images**: `<img src="/assets/img/posts/topic/figure.png" alt="What it shows" loading="lazy">` on its own line. Readers can click an image to enlarge it. For a caption, wrap it: `<figure><img …><figcaption>Caption.</figcaption></figure>`.
- **Callout**: `<div class="tip"><span class="tip-label">Note</span><p>Text.</p></div>`
- **Link card**: `<a class="more-card" href="/experiments/slug/"><span class="tile-meta">Experiment page</span><span class="tile-title">Title</span></a>`
- **Folded details**: `<details><summary>Details</summary>` … `</details>`, with a blank line after the summary so the Markdown inside is rendered.
- **Charts**: inline `<svg>` using the chart colours `var(--ch-s1)` … `var(--ch-s4)`, `var(--ch-ref)`, `var(--ch-grid)`, `var(--ch-axis)` from `assets/site.css`, so figures match the site.
- **Links to other notes**: write the address, `[Generative Models 1 §4](/notes/gans/#4-mle-min-kl)`. To make a section's address stable, give its heading an id: `## 1. From push-forward to density {#density}`. The target page then lists the link under **Linked from** at its end, with the section it sits in and the section it points at. These backlinks are gathered by `npm run build`, so an older note gains them without being edited, and a draft never appears in them outside `npm run dev` (agent, 2026-11-28: the owner asked for backlinks between notes). Cite another note the way a paper cites: a link in brackets after the claim it supports, such as `MLE ≈ min KL ([Generative Models 1 §4](/notes/gans/#4-mle-min-kl))`. Do not write sentences that compare with or reach back to another note (owner, 2026-11-29: no forced links; at most a bracketed link to the matching place, like a citation).
- **Animated figures**: `<figure class="viz anim" data-anim="module:name"></figure>` on its own line, in both language files. The page loads `assets/anim.mjs`, which imports `assets/anim/<module>.mjs` and calls its export `name(figure, kit)`; `kit` gives the figure's language, the chart colours, a canvas, buttons, and a clock that runs only while the figure is on screen and starts paused for readers who ask for reduced motion. See `assets/anim/normalizing-flows.mjs` for six examples. Draw real computations, not tweens between pictures.

Raw HTML passes through untouched, so anything the stylesheet supports can be written inline.

## 4. Add an experiment

An experiment page is a lab notebook kept in public: one setup, the questions asked of it, and an answer per question with its figures and the runs behind them. It is updated while the work is going on; the blog post comes afterwards.

**Experiment pages are not on the site at present** (owner, 2026-12-18): they are built and previewed, but not deployed or linked. Do not link one from a note until the owner publishes the section.

**Read `experiments/SPEC.md` first.** It is the contract every experiment page follows, with the file formats.

In short, for an experiment with the slug `my-experiment`:

1. Copy `experiments/src/template.md` and `template.zh.md` to `my-experiment.md` and `my-experiment.zh.md`. Questions are `###` headings ending in `{#id answered}` or `{#id testing}`; a line `{{figure: id}}` places a figure. `npm run dev` shows the template at `/experiments/template/`.
2. Have the experiment's own script write `experiments/data/my-experiment.figs.json` (one spec per figure) and `experiments/data/my-experiment.record.json` (one row per run, plus compute totals). These are generated from W&B and the scheduler and never typed.
3. Add an entry to `experiments/experiments.json`:

```json
{
  "title": "How Vocabulary Size Shapes Overfitting",
  "title_zh": "词表大小如何影响过拟合",
  "date": "2026-12-01",
  "end": "now",
  "tag": "Pretraining",
  "thumb": "/assets/img/experiments/vocab.png",
  "file": "my-experiment.md",
  "draft": true
}
```

`end` is `"now"` while the experiment runs, then the date it finished; at that point add `description` and `description_zh` with the one-sentence result, which becomes the standfirst. `tag` is the grey pill beside the dates. `thumb` is the 16:10 card picture (optional).

4. `npm run build`, then commit `experiments/` along with the rest.

The build draws the charts and writes the Questions map, the runs behind each question, the Experiment record and the Citation from those files. In the browser the charts are redrawn from the same data, with values on hover. The deploy runs the build as well, so a push of fresh data files from the experiment's machine updates the page without a local build. The Experiments link in the top bar and the Experiments section on the home page appear by themselves once one experiment is published (not a draft).

To show a draft to a few people, set `"draft": "unlisted"`: the page is built and listed on `/experiments/` with a Draft tag, and nothing else links to it. See "Drafts" in [experiments/SPEC.md](../experiments/SPEC.md).

## 5. Edit the home page

`index.html` is written by hand: change the bio, the papers and the CV lists directly. Only the parts between `<!-- gen:name -->` and `<!-- /gen:name -->` (top bar, footer, Blog and Experiments lists) are rewritten by `npm run build`; edit those in `tools/site.mjs`.

To add a paper, copy an `<article class="pub-row">` block. Add `is-highlight` to its class to put it on the tinted background.

## 6. Where things live

| Path                                               | What it is                                                                   |
| -------------------------------------------------- | ---------------------------------------------------------------------------- |
| `assets/site.css`                                  | The whole design: colours, type, every component. Tokens are at the top.     |
| `assets/site.js`                                   | Mobile menu, contents highlight, copy buttons, image zoom.                   |
| `tools/site.mjs`                                   | The generator: page shell, top bar, footer, lists, article template.         |
| `assets/charts.mjs`                                | The chart drawing, shared by the build and the page.                         |
| `assets/anim.mjs`, `assets/anim/`                  | Animated figures: the loader and kit, and one module per note.               |
| `edit/`, `assets/edit/`, `tools/edit-entry.mjs`    | The notes editor; `assets/edit/preview.mjs` is built, never edited.          |
| `tools/article.mjs`, `tools/charts.mjs`            | Bilingual assembly, experiment questions and record, charts.                 |
| `tools/figures/`                                   | One script per note that redraws its static figures between `fig:` comments. |
| `experiments/SPEC.md`                              | The rules every experiment page follows, and the data file formats.          |
| `.claude/skills/writing-style/`                    | The prose rules agents load before writing.                                  |
| `tools/build.mjs`, `tools/dev.mjs`                 | `npm run build` and `npm run dev`.                                           |
| `blog/posts.json`, `blog/posts/`                   | Blog manifest and Markdown sources.                                          |
| `experiments/experiments.json`, `experiments/src/` | Experiments manifest and Markdown sources.                                   |
| `writeup/`                                         | The separate engine for diagram-linked articles; see `writeup/README.md`.    |
