// RGR project page.
// Each clip is one file with the input on its left half and the RGR output on its right half, so both sides
// always show the same frame. This script draws the two halves into a canvas on either side of a draggable
// divider. Without JavaScript the page stacks the side-by-side files with native controls.
(() => {
  "use strict";

  const FPS = 12;
  const SWEEP_MS = 4000; // one pass of the divider across the object and back
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const $ = (id) => document.getElementById(id);

  const ICON = {
    play: '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M4 2.5v11l9-5.5z" fill="currentColor"/></svg>',
    pause:
      '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M3.5 2.5h3v11h-3zM9.5 2.5h3v11h-3z" fill="currentColor"/></svg>',
    grip: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6.5 3.5 12 9 17.5M15 6.5l5.5 5.5-5.5 5.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  };

  function el(tag, cls, html) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (html) node.innerHTML = html;
    return node;
  }

  // Turns one .cmp into a divider player.
  function enhance(fig) {
    const stage = fig.querySelector(".cmp-stage");
    const video = stage && stage.querySelector("video");
    if (!video) return;

    const canvas = el("canvas");
    canvas.width = 832;
    canvas.height = 480;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const posterUrl = video.getAttribute("poster");
    const poster = new Image();
    // Where the divider rests: right of the object to be removed, so the object shows on the input side.
    const home = clamp(Number(fig.dataset.split) || 0.5, 0.05, 0.95);
    let split = home;
    let frames = 21;
    let userPaused = reduceMotion;
    let visible = false;
    let dragging = false;
    let armed = false;
    let startX = 0;
    let startY = 0;
    // The divider sweeps by itself until the reader moves it (owner, 2026-12-03).
    let auto = !reduceMotion;
    let sweepRaf = 0;
    let sweepLast = 0;
    let sweepPhase = 0;
    let lastDrawn = -1;
    let primed = false;
    let raf = 0;

    video.controls = false;
    video.removeAttribute("poster");
    video.setAttribute("aria-hidden", "true");
    video.tabIndex = -1;

    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", "Video comparison: input on the left of the divider, RGR output on the right");

    const labIn = el("span", "cmp-lab in");
    labIn.textContent = "Input";
    const labOut = el("span", "cmp-lab out");
    labOut.textContent = "RGR";
    const line = el("div", "cmp-split");
    const handle = el("button", "cmp-handle", ICON.grip);
    handle.type = "button";
    handle.setAttribute("role", "slider");
    handle.setAttribute("aria-label", "Divider between input and RGR output");
    handle.setAttribute("aria-valuemin", "0");
    handle.setAttribute("aria-valuemax", "100");
    line.append(handle);
    stage.append(canvas, labIn, labOut, line);

    const bar = el("div", "cmp-bar");
    const playBtn = el("button", "cmp-play");
    playBtn.type = "button";
    const scrub = el("input", "cmp-scrub");
    scrub.type = "range";
    scrub.min = "0";
    scrub.max = String(frames - 1);
    scrub.step = "1";
    scrub.value = "0";
    scrub.setAttribute("aria-label", "Frame");
    // not an <output>: a live region that changed twelve times a second would flood a screen reader
    const readout = el("span", "cmp-frame");
    readout.setAttribute("aria-hidden", "true");
    readout.textContent = "t = 0";
    bar.append(playBtn, scrub, readout);
    stage.after(bar);
    fig.classList.add("is-live");

    const hasFrame = () => video.readyState >= 2 && video.videoWidth > 0;

    function draw() {
      const live = hasFrame();
      const src = live ? video : poster.complete && poster.naturalWidth ? poster : null;
      if (!src) return;
      const half = Math.round((live ? video.videoWidth : poster.naturalWidth) / 2);
      const h = live ? video.videoHeight : poster.naturalHeight;
      if (canvas.width !== half || canvas.height !== h) {
        canvas.width = half;
        canvas.height = h;
      }
      const x = Math.round(split * half);
      ctx.clearRect(0, 0, half, h);
      if (x > 0) ctx.drawImage(src, 0, 0, x, h, 0, 0, x, h);
      if (x < half) ctx.drawImage(src, half + x, 0, half - x, h, x, 0, half - x, h);
    }

    function showFrame() {
      const f = clamp(Math.floor(video.currentTime * FPS + 1e-3), 0, frames - 1);
      scrub.value = String(f);
      readout.textContent = "t = " + f;
      return f;
    }

    function tick() {
      raf = 0;
      if (hasFrame()) {
        const f = showFrame();
        if (f !== lastDrawn) {
          lastDrawn = f;
          draw();
        }
      }
      if (!video.paused) raf = requestAnimationFrame(tick);
    }

    function setSplit(v) {
      split = clamp(v, 0, 1);
      stage.style.setProperty("--split", (split * 100).toFixed(2) + "%");
      handle.setAttribute("aria-valuenow", String(Math.round(split * 100)));
      handle.setAttribute("aria-valuetext", Math.round(split * 100) + "% input");
      labIn.style.opacity = split < 0.16 ? "0" : "1";
      labOut.style.opacity = split > 0.84 ? "0" : "1";
      draw();
    }

    function syncButton() {
      const paused = video.paused;
      playBtn.innerHTML = paused ? ICON.play : ICON.pause;
      playBtn.setAttribute("aria-label", paused ? "Play" : "Pause");
    }

    function update() {
      if (visible && !userPaused) {
        prime();
        const p = video.play();
        if (p && p.catch) p.catch(() => {});
        startSweep();
      } else {
        video.pause();
      }
    }

    // Starts loading the poster and the clip. It runs once, and always before the first play(): a load()
    // issued after play() would abort that play.
    function prime() {
      if (primed) return;
      primed = true;
      poster.onload = draw;
      if (posterUrl) poster.src = posterUrl;
      video.preload = "auto";
      if (video.readyState === 0) video.load();
    }

    video.addEventListener("loadedmetadata", () => {
      if (isFinite(video.duration) && video.duration > 0) {
        frames = Math.max(1, Math.round(video.duration * FPS));
        scrub.max = String(frames - 1);
      }
    });
    for (const type of ["loadeddata", "seeked"]) {
      video.addEventListener(type, () => {
        lastDrawn = showFrame();
        draw();
        startSweep();
      });
    }

    // The divider sweeps from its resting place leftwards across the object and back, for as long as the
    // clip is on screen and playing. It stops for good once the reader moves the divider, and it waits
    // while the clip is paused.
    function sweep(now) {
      sweepRaf = 0;
      if (!auto || !visible || userPaused || !hasFrame()) return;
      if (sweepLast) sweepPhase += now - sweepLast;
      sweepLast = now;
      const reach = Math.min(0.4, home - 0.1);
      setSplit(home - (reach * (1 - Math.cos((2 * Math.PI * sweepPhase) / SWEEP_MS))) / 2);
      sweepRaf = requestAnimationFrame(sweep);
    }
    function startSweep() {
      if (sweepRaf || !auto) return;
      sweepLast = 0;
      sweepRaf = requestAnimationFrame(sweep);
    }
    video.addEventListener("play", () => {
      syncButton();
      if (!raf) raf = requestAnimationFrame(tick);
    });
    video.addEventListener("pause", syncButton);

    playBtn.addEventListener("click", () => {
      prime();
      userPaused = !video.paused;
      update();
    });

    scrub.addEventListener("input", () => {
      prime();
      userPaused = true;
      video.pause();
      const f = Number(scrub.value);
      readout.textContent = "t = " + f;
      video.currentTime = (f + 0.5) / FPS;
    });

    const fromPointer = (e) => {
      const r = stage.getBoundingClientRect();
      auto = false;
      setSplit((e.clientX - r.left) / r.width);
    };
    stage.addEventListener("pointerdown", (e) => {
      if (e.button) return;
      // A finger that lands on the picture may be starting a scroll, so it moves the divider only once it
      // has clearly gone sideways. A finger on the knob, or a mouse, moves it at once.
      if (e.pointerType === "touch" && !handle.contains(e.target)) {
        armed = true;
        startX = e.clientX;
        startY = e.clientY;
        return;
      }
      dragging = true;
      stage.setPointerCapture(e.pointerId);
      fromPointer(e);
    });
    stage.addEventListener("pointermove", (e) => {
      if (armed) {
        const dx = Math.abs(e.clientX - startX);
        const dy = Math.abs(e.clientY - startY);
        if (dx > 8 && dx > dy) {
          armed = false;
          dragging = true;
          stage.setPointerCapture(e.pointerId);
        } else if (dy > 8) {
          armed = false;
        }
      }
      if (dragging) fromPointer(e);
    });
    stage.addEventListener("pointerup", (e) => {
      if (armed) fromPointer(e); // a tap
      armed = false;
      dragging = false;
    });
    stage.addEventListener("pointercancel", () => {
      armed = false;
      dragging = false;
    });
    // A touch is captured by the element it lands on. Taking the capture for the stage makes that element
    // lose it, and that event bubbles up here, so only the stage's own loss ends the drag.
    stage.addEventListener("lostpointercapture", (e) => {
      if (e.target === stage) dragging = false;
    });
    handle.addEventListener("keydown", (e) => {
      const step = e.shiftKey ? 0.1 : 0.02;
      if (e.key === "ArrowLeft" || e.key === "ArrowDown") setSplit(split - step);
      else if (e.key === "ArrowRight" || e.key === "ArrowUp") setSplit(split + step);
      else if (e.key === "Home") setSplit(0);
      else if (e.key === "End") setSplit(1);
      else return;
      auto = false;
      e.preventDefault();
    });

    new IntersectionObserver(
      (entries, io) => {
        if (entries.some((en) => en.isIntersecting)) {
          prime();
          io.disconnect();
        }
      },
      { rootMargin: "600px 0px" },
    ).observe(fig);

    new IntersectionObserver(
      (entries) => {
        visible = entries[entries.length - 1].isIntersecting;
        update();
      },
      { threshold: 0.3 },
    ).observe(stage);

    setSplit(home);
    syncButton();
  }

  // The tables: one pill per .tbl-panel, labelled by its data-tab.
  function initTables() {
    const list = $("tblTabs");
    const panels = Array.from(document.querySelectorAll(".tbl-panel[data-tab]"));
    if (!list || panels.length < 2) return;
    list.setAttribute("role", "tablist");
    const tabs = panels.map((panel, i) => {
      const b = el("button");
      b.type = "button";
      b.id = "tbl-tab-" + i;
      b.textContent = panel.dataset.tab;
      b.setAttribute("role", "tab");
      panel.id = panel.id || "tbl-panel-" + i;
      b.setAttribute("aria-controls", panel.id);
      panel.setAttribute("role", "tabpanel");
      panel.setAttribute("aria-labelledby", b.id);
      list.append(b);
      return b;
    });
    const select = (i, focus) => {
      tabs.forEach((t, k) => {
        const on = k === i;
        t.classList.toggle("on", on);
        t.setAttribute("aria-selected", String(on));
        t.tabIndex = on ? 0 : -1;
        panels[k].hidden = !on;
      });
      if (focus) tabs[i].focus();
    };
    tabs.forEach((t, i) => t.addEventListener("click", () => select(i, false)));
    list.addEventListener("keydown", (e) => {
      const i = tabs.indexOf(document.activeElement);
      if (i < 0) return;
      let j = i;
      if (e.key === "ArrowRight") j = (i + 1) % tabs.length;
      else if (e.key === "ArrowLeft") j = (i - 1 + tabs.length) % tabs.length;
      else if (e.key === "Home") j = 0;
      else if (e.key === "End") j = tabs.length - 1;
      else return;
      e.preventDefault();
      select(j, true);
    });
    select(0, false);
  }

  function initCopy() {
    for (const btn of document.querySelectorAll("[data-copy]")) {
      btn.addEventListener("click", async () => {
        const target = document.querySelector(btn.dataset.copy);
        if (!target) return;
        try {
          await navigator.clipboard.writeText(target.textContent.trim());
          btn.textContent = "Copied";
        } catch {
          const range = document.createRange();
          range.selectNodeContents(target);
          const sel = getSelection();
          sel.removeAllRanges();
          sel.addRange(range);
          btn.textContent = "Selected";
        }
        setTimeout(() => (btn.textContent = "Copy"), 1600);
      });
    }
  }

  function init() {
    document.querySelectorAll(".cmp").forEach(enhance);
    initTables();
    initCopy();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
