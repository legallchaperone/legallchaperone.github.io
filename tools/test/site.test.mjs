// Checks of what the built site shows of drafts and of the template. Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";

import { buildSite, OFF_SITE, ROOT } from "../site.mjs";

const manifest = JSON.parse(await readFile(path.join(ROOT, "experiments/experiments.json"), "utf8"));
const slug = (e) => e.slug || e.file.replace(/\.md$/, "");
const { outputs } = await buildSite();
const page = (e) => outputs.get(`experiments/${slug(e)}/index.html`);
const elsewhere = ["index.html", "blog/index.html", "notes/index.html", "sitemap.xml", "feed.xml"];

test("the template is in no built page or list", () => {
  for (const e of manifest.filter((e) => e.template)) {
    assert.equal(page(e), undefined, `${slug(e)} has a page`);
    for (const [rel, html] of outputs) assert.ok(!html.includes(`/experiments/${slug(e)}/`), `${rel} links the template`);
  }
});

test('"draft": true builds no page', () => {
  for (const e of manifest.filter((e) => e.draft === true && !e.template)) assert.equal(page(e), undefined, `${slug(e)} has a page`);
});

test('"draft": "unlisted" is linked from /experiments/ and from nowhere else', () => {
  const unlisted = manifest.filter((e) => e.draft === "unlisted" && !e.template);
  const published = manifest.filter((e) => !e.draft && !e.template);
  for (const e of unlisted) {
    const href = `/experiments/${slug(e)}/`;
    assert.ok(page(e), `${slug(e)} has no page`);
    assert.match(page(e), /<meta name="robots" content="noindex" \/>/);
    assert.match(page(e), /<span class="tag">Draft<\/span>/);
    assert.ok(outputs.get("experiments/index.html").includes(`href="${href}"`), `${slug(e)} is not on /experiments/`);
    for (const rel of elsewhere) assert.ok(!outputs.get(rel).includes(href), `${rel} links ${slug(e)}`);
  }
  if (unlisted.length && !published.length) {
    assert.match(outputs.get("experiments/index.html"), /<meta name="robots" content="noindex" \/>/);
    for (const rel of elsewhere) assert.ok(!outputs.get(rel).includes('"/experiments/"'), `${rel} links /experiments/`);
    assert.ok(!outputs.get("sitemap.xml").includes("/experiments/"), "the sitemap lists /experiments/");
  }
});

test("a section that is off the site is neither deployed nor linked from a published page", async () => {
  const deploy = await readFile(path.join(ROOT, ".github/workflows/deploy.yml"), "utf8");
  for (const section of OFF_SITE) {
    assert.doesNotMatch(deploy, new RegExp(`^\\s*cp\\b.*\\b${section}\\b`, "m"), `the deploy copies ${section}/`);
    for (const [rel, html] of outputs) {
      if ([...OFF_SITE].some((s) => rel.startsWith(`${s}/`)) || rel.startsWith("assets/")) continue;
      assert.ok(!html.includes(`/${section}/`), `${rel} links /${section}/`);
    }
  }
});

test("a note lists the published notes that link to it, and never a draft", async () => {
  const posts = JSON.parse(await readFile(path.join(ROOT, "blog/posts.json"), "utf8")).filter((p) => p.file);
  const href = (p) => `/${p.section || "notes"}/${p.slug || p.file.replace(/\.md$/, "").replace(/^\d{4}-\d{2}-\d{2}-/, "")}/`;
  const linkedFrom = (html) => (/<h2 id="linked-from">[\s\S]*?<\/ul>\s*<\/li>\s*<\/ul>/.exec(html) || [""])[0];
  for (const target of posts.filter((p) => !p.draft)) {
    const html = outputs.get(`${href(target).slice(1)}index.html`);
    const section = linkedFrom(html);
    for (const source of posts) {
      if (source === target) continue;
      const md = await readFile(path.join(ROOT, "blog/posts", source.file), "utf8");
      const links = md.includes(href(target)) || md.includes(`post.html?f=${target.file}`);
      const listed = section.includes(`href="${href(source)}"`);
      if (source.draft) assert.ok(!listed, `${href(target)} lists the draft ${href(source)}`);
      else assert.equal(listed, links, `${href(target)} ${links ? "does not list" : "lists"} ${href(source)}`);
    }
  }
});

test("a blog post is listed on /blog/ and a note on /notes/, each in its own home page section", async () => {
  const posts = JSON.parse(await readFile(path.join(ROOT, "blog/posts.json"), "utf8")).filter((p) => p.file && !p.draft);
  const region = (html, name) => html.split(`<!-- gen:${name} -->`)[1].split(`<!-- /gen:${name} -->`)[0];
  const home = outputs.get("index.html");
  for (const p of posts) {
    const slug = p.slug || p.file.replace(/\.md$/, "").replace(/^\d{4}-\d{2}-\d{2}-/, "");
    const [dir, other] = p.section === "blog" ? ["blog", "notes"] : ["notes", "blog"];
    const href = `href="/${dir}/${slug}/"`;
    assert.ok(outputs.has(`${dir}/${slug}/index.html`), `/${dir}/${slug}/ has no page`);
    assert.ok(!outputs.has(`${other}/${slug}/index.html`), `${slug} also has a page in /${other}/`);
    assert.ok(outputs.get(`${dir}/index.html`).includes(href), `/${dir}/ does not list ${slug}`);
    assert.ok(!outputs.get(`${other}/index.html`).includes(href), `/${other}/ lists ${slug}`);
    assert.ok(!region(home, dir === "blog" ? "home-posts" : "home-blog").includes(href), `the home page lists ${slug} under ${other}`);
  }
});

test("a draft note shows up as a backlink in the preview, never in the build", async () => {
  const { outputs: preview } = await buildSite({ drafts: true });
  const drafts = JSON.parse(await readFile(path.join(ROOT, "blog/posts.json"), "utf8")).filter((p) => p.file && p.draft === true);
  for (const d of drafts) {
    const slug = d.slug || d.file.replace(/\.md$/, "").replace(/^\d{4}-\d{2}-\d{2}-/, "");
    const shown = [...preview.values()].some((html) => html.includes(`<a href="/notes/${slug}/"><strong>`));
    const built = [...outputs.values()].some((html) => html.includes(`/notes/${slug}/`));
    assert.ok(!built, `the build links the draft /notes/${slug}/`);
    // in the preview, a draft that links elsewhere shows up in those pages' "Linked from"
    const md = await readFile(path.join(ROOT, "blog/posts", d.file), "utf8");
    if (/\]\(\/notes\/[\w-]+\//.test(md)) assert.ok(shown, `the preview does not list the draft /notes/${slug}/ as a backlink`);
  }
});
