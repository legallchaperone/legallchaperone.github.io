// Entry point for assets/edit/preview.mjs, the bundle the notes editor at /edit/ runs in the browser.
// It is the build's own Markdown renderer and bilingual assembler, so the editor's preview and its checks match the
// page the deploy will build (agent, 2026-11-29). tools/build.mjs writes the bundle; never edit it by hand.

export { renderMarkdown } from "../writeup/engine/render.js";
export { assembleArticle } from "./article.mjs";
