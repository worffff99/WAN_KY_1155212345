/* First-load prologue.

   Phase 1  the title and lede type themselves out.
   Phase 2  the valley rewinds: 2026 → 1992, drawn as a minimal survey sheet
            (contours, coast, new-town blocks, the old road) in the archive's
            own palette.  Everything is vector, so it costs nothing to draw.
   Phase 3  "進入檔案" appears once the base map has finished preloading.

   The preload runs from the first frame, so by the time the rewind reaches
   1992 the map, its village pins and the house layer are ready to use. */
(() => {
  "use strict";

  const intro = document.getElementById("intro");
  if (!intro) return;

  const inner = document.getElementById("intro-inner");
  const titleEl = document.getElementById("intro-title-text");
  const ledeEl = document.getElementById("intro-lede-text");
  const skip = document.getElementById("intro-skip");
  const rewind = document.getElementById("rewind");
  const rwSkip = document.getElementById("rw-skip");
  const yearEl = document.getElementById("rw-year");
  const captionEl = document.getElementById("rw-caption");
  const fillEl = document.getElementById("rw-fill");
  const loadEl = document.getElementById("rw-load");

  const TITLE = "一九九二 · 東涌谷檔案";
  const LEDE =
    "玫瑰園計劃動工之際，東涌新市鎮亦排上日程。政府委託香港中文大學人類學系，" +
    "於一九九二年前後在東涌谷展開民族誌調查。本檔案整理當年的田野筆記、村落訪談與相片，" +
    "按村落、詞語與地景重新編排。";

  intro.setAttribute("aria-label", TITLE + "。" + LEDE);

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let finished = false;
  let timer = 0;
  let raf = 0;
  let ready = false;

  function clearTimer() {
    if (timer) { clearTimeout(timer); timer = 0; }
  }

  function finish() {
    if (finished) return;
    finished = true;
    clearTimer();
    if (raf) cancelAnimationFrame(raf);
    document.body.classList.remove("intro-on");
    intro.classList.add("done");
    try { sessionStorage.setItem("t03-intro", "seen"); } catch (e) { /* private mode */ }
    window.setTimeout(() => { intro.hidden = true; }, 820);
    window.dispatchEvent(new CustomEvent("t03:intro-done"));
  }

  function type(text, el, speed, onDone) {
    let i = 0;
    const step = () => {
      if (finished) return;
      i += 1;
      el.textContent = text.slice(0, i);
      if (i >= text.length) { onDone(); return; }
      const ch = text[i - 1];
      const pause = /[。！？；]/.test(ch) ? speed * 6 : /[，、]/.test(ch) ? speed * 3 : speed;
      timer = window.setTimeout(step, pause);
    };
    timer = window.setTimeout(step, speed);
  }

  /* ------------------------------------------------------------------ *
   * Map preload
   * ------------------------------------------------------------------ */

  const TILE_VIEWS = [
    { lat: 22.2735, lng: 113.9320, z: 11 },
    { lat: 22.2735, lng: 113.9320, z: 14 },
    { lat: 22.2770, lng: 113.9350, z: 18 }
  ];

  function tileList() {
    const map = window.archiveMap;
    if (!map || !window.L) return [];
    const out = [];
    for (const v of TILE_VIEWS) {
      const p = map.project(L.latLng(v.lat, v.lng), v.z);
      const cx = Math.floor(p.x / 256);
      const cy = Math.floor(p.y / 256);
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          out.push(`https://tile.openstreetmap.org/${v.z}/${cx + dx}/${cy + dy}.png`);
        }
      }
    }
    return out;
  }

  function preload() {
    return new Promise((resolve) => {
      const urls = tileList();
      const total = urls.length;
      let done = 0;
      let settled = false;
      const note = (txt, cls) => {
        if (!loadEl) return;
        loadEl.textContent = txt;
        loadEl.classList.toggle("ready", cls === "ready");
      };
      const tick = () => {
        done += 1;
        note(`地圖預載 · ${done}/${total}`);
        if (done >= total && !settled) {
          settled = true;
          note("地圖已就緒 · 12 村落點 · 84 屋舍點", "ready");
          resolve();
        }
      };
      const bail = () => {
        if (settled) return;
        settled = true;
        note("地圖已就緒", "ready");
        resolve();
      };
      window.setTimeout(bail, 22000);
      if (!total) { window.setTimeout(bail, 900); return; }

      const map = window.archiveMap;
      try { map?.invalidateSize({ pan: false }); } catch (e) { /* not ready */ }

      for (const url of urls) {
        const img = new Image();
        const t = window.setTimeout(() => { img.src = ""; tick(); }, 9000);
        img.onload = () => { clearTimeout(t); tick(); };
        img.onerror = () => { clearTimeout(t); tick(); };
        img.src = url;
      }
    });
  }

  /* ------------------------------------------------------------------ *
   * Rewind scene
   * ------------------------------------------------------------------ */

  const W = 1440, H = 900;
  const B = { lng0: 113.890, lngSpan: 0.070, lat0: 22.320, latSpan: 0.070 };
  const px = (lng) => ((lng - B.lng0) / B.lngSpan) * W;
  const py = (lat) => ((B.lat0 - lat) / B.latSpan) * H;

  /* label anchors: the seven recorded villages sit within 200m of each other, so
     their names are pushed outward and joined to the dot by a hairline leader */
  const LAB = {
    "上嶺皮": [17, -5, "start"],
    "下嶺皮": [16, 14, "start"],
    "黃家圍": [-16, -9, "end"],
    "龍井頭": [-17, 21, "end"],
    "石榴埔": [-13, -4, "end"],
    "莫家村": [-13, 13, "end"],
    "石門甲": [15, 12, "start"],
    "牛凹": [-12, -3, "end"],
    "藍輋": [-12, -3, "end"],
    "稔園": [-12, 12, "end"],
    "馬灣涌": [15, -3, "start"],
    "䃟頭": [15, -3, "start"]
  };

  const VILLAGES = [
    { name: "上嶺皮", en: "Sheung Ling Pei", lat: 22.278256, lng: 113.937143, note: true },
    { name: "下嶺皮", en: "Ha Ling Pei", lat: 22.2778, lng: 113.9351, note: true },
    { name: "黃家圍", en: "Wong Ka Wai", lat: 22.2769, lng: 113.9342, note: true },
    { name: "龍井頭", en: "Lung Tseng Tau", lat: 22.2761, lng: 113.9342, note: true },
    { name: "石榴埔", en: "Shek Lau Po", lat: 22.2736, lng: 113.9307, note: true },
    { name: "莫家村", en: "Mok Ka", lat: 22.2706, lng: 113.9291, note: true },
    { name: "石門甲", en: "Shek Mun Kap", lat: 22.2690, lng: 113.9317, note: true },
    { name: "牛凹", en: "Ngau Au", lat: 22.2764, lng: 113.9276, note: false },
    { name: "馬灣涌", en: "Ma Wan Chung", lat: 22.2851, lng: 113.9358, note: false },
    { name: "䃟頭", en: "San Tau", lat: 22.2882, lng: 113.9214, note: false },
    { name: "藍輋", en: "Lam Che", lat: 22.2739, lng: 113.9270, note: false },
    { name: "稔園", en: "Nim Yuen", lat: 22.2725, lng: 113.9274, note: false }
  ];

  const NS = "http://www.w3.org/2000/svg";
  const mk = (tag, attrs, parent) => {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, v);
    if (parent) parent.append(el);
    return el;
  };

  // deterministic jitter so the hills and blocks look drawn, not generated
  let seed = 7;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };

  function hill(cx, cy, base, rings, parent) {
    for (let r = 0; r < rings; r++) {
      const rad = base * (1 - r * 0.19);
      const pts = [];
      const step = 26;
      for (let i = 0; i <= step; i++) {
        const a = (i / step) * Math.PI * 2;
        const w = 1 + 0.13 * Math.sin(a * 3 + r * 1.7) + 0.07 * Math.cos(a * 5 - r);
        pts.push([cx + Math.cos(a) * rad * w * 1.12, cy + Math.sin(a) * rad * w * 0.8]);
      }
      const d = pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" ") + " Z";
      mk("path", { d, class: r === 0 ? "major" : "" }, parent);
    }
  }

  function buildScene() {
    /* a portrait screen would slice the middle out of a 1440×900 sheet and cut
       the village names off at the right edge, so narrow screens get a crop
       framed on the valley instead */
    const svg = document.getElementById("rw-svg");
    if (svg) {
      const narrow = window.innerWidth / window.innerHeight < 1;
      svg.setAttribute("viewBox", narrow ? "600 60 620 780" : "0 0 1440 900");
    }

    const gCont = document.getElementById("rw-contours");
    const gBlocks = document.getElementById("rw-blocks");
    const gFields = document.getElementById("rw-fields");
    const gVil = document.getElementById("rw-villages");
    const gRoad = document.getElementById("rw-roads");
    const gAir = document.getElementById("rw-airport");
    if (!gCont || !gBlocks) return;

    /* hills: 大東山 to the south-east, the 石門甲 ridge, 鳳凰山 to the south-west.
       Whatever falls inside the bay is painted over by the water, which reads as
       contours running into the sea. */
    hill(1180, 690, 300, 5, gCont);
    hill(930, 764, 212, 4, gCont);
    hill(470, 786, 244, 4, gCont);
    hill(-70, 330, 300, 4, gCont);

    /* water: the bay, cropped by the sheet's left and bottom edges */
    const SHORE = "M -40 430 C 140 450 240 490 330 530 C 430 575 520 620 590 690 C 630 735 650 800 660 940";
    document.getElementById("rw-bay").setAttribute("d", SHORE + " L -40 940 Z");
    document.getElementById("rw-coast").setAttribute("d", SHORE);

    /* airport platform (1998), reclaimed out of the sound */
    mk("path", { d: "M 26 134 L 314 134 L 358 230 L 314 320 L 36 320 Z", fill: "#dfe7e2" }, gAir);
    mk("path", { d: "M 40 150 L 300 150 L 340 230 L 300 300 L 60 300 Z" }, gAir);
    mk("path", { d: "M 70 205 L 315 205", "stroke-width": "14", stroke: "#f4efe2", "stroke-opacity": ".9" }, gAir);
    mk("path", { d: "M 70 205 L 315 205", "stroke-width": "1", stroke: "#141a2c", "stroke-opacity": ".35" }, gAir);

    /* roads */
    mk("path", { d: "M -20 400 C 220 396 430 380 640 372 C 860 364 1120 350 1460 330", class: "north" }, gRoad);
    mk("path", { d: "M -20 430 C 240 424 460 408 700 398 C 920 390 1160 372 1460 352", class: "north thin" }, gRoad);
    mk("path", { d: "M 742 860 C 760 760 782 690 812 612 C 842 534 862 470 872 402 C 878 356 884 314 892 268", class: "old" }, gRoad);
    mk("path", { d: "M 812 612 C 860 600 910 586 968 570", class: "old thin" }, gRoad);
    mk("path", { d: "M 842 534 C 800 520 762 500 730 476", class: "old thin" }, gRoad);

    /* 東涌河 — the stream that watered the valley floor */
    mk("path", { d: "M 872 646 C 812 620 748 598 686 598 C 622 598 566 608 508 594 C 470 584 446 572 424 554", class: "river" }, gRoad);
    mk("path", { d: "M 700 602 C 690 578 676 564 658 554", class: "river thin" }, gRoad);

    /* new-town blocks: built year drives the rewind */
    const blocks = [];
    for (let i = 0; i < 64; i++) {
      const cx = 880 + rnd() * 320;
      const cy = 380 + rnd() * 300;
      const w = 6 + rnd() * 26;
      const h = 5 + rnd() * 16;
      const y = 1996 + Math.floor(rnd() * 30);
      const r = mk("rect", {
        x: (cx + (rnd() - 0.5) * 40).toFixed(1),
        y: (cy + (rnd() - 0.5) * 50).toFixed(1),
        width: w.toFixed(1), height: h.toFixed(1)
      }, gBlocks);
      r.dataset.y = String(y);
      blocks.push(r);
    }
    // a few village houses that were already there in 1992
    for (let i = 0; i < 26; i++) {
      const v = VILLAGES[Math.floor(rnd() * 7)];
      const r = mk("rect", {
        x: (px(v.lng) + (rnd() - 0.5) * 54).toFixed(1),
        y: (py(v.lat) + (rnd() - 0.5) * 44).toFixed(1),
        width: (4 + rnd() * 5).toFixed(1), height: (3 + rnd() * 4).toFixed(1)
      }, gBlocks);
      r.dataset.y = "1992";
      blocks.push(r);
    }
    gBlocks._blocks = blocks;

    /* paddy blocks around the seven recorded villages — how the valley floor
       read in 1992, and gone from the sheet by 1996 */
    const v7 = VILLAGES.filter((v) => v.note);
    for (const v of v7) {
      const clusters = 2 + Math.floor(rnd() * 2);
      for (let c = 0; c < clusters; c++) {
        const a = rnd() * Math.PI * 2;
        const dist = 26 + rnd() * 82;
        const bx = px(v.lng) + Math.cos(a) * dist * 1.2;
        const by = py(v.lat) + Math.sin(a) * dist * 0.8;
        const rot = -20 + rnd() * 34;
        const cols = 2 + Math.floor(rnd() * 3);
        const rows = 2 + Math.floor(rnd() * 2);
        const pw = 15 + rnd() * 9;
        const ph = 9 + rnd() * 5;
        for (let r = 0; r < rows; r++) {
          for (let k = 0; k < cols; k++) {
            if (rnd() < 0.12) continue;
            mk("rect", {
              x: (bx + k * (pw + 2.4)).toFixed(1),
              y: (by + r * (ph + 2.4)).toFixed(1),
              width: (pw - rnd() * 2).toFixed(1),
              height: (ph - rnd() * 2).toFixed(1),
              transform: `rotate(${rot.toFixed(1)} ${bx.toFixed(1)} ${by.toFixed(1)})`
            }, gFields);
          }
        }
      }
    }
    gFields.style.opacity = "0";

    /* village seals */
    for (const v of VILLAGES) {
      const g = mk("g", {}, gVil);
      const x = px(v.lng), y = py(v.lat);
      mk("circle", { cx: x, cy: y, r: v.note ? 4.2 : 2.6, class: v.note ? "" : "small" }, g);
      mk("circle", { cx: x, cy: y, r: 9, class: "halo" }, g);
      const [dx, dy, anchor] = LAB[v.name] || [13, 4, "start"];
      if (Math.abs(dx) > 16) {
        const sx = x + (dx > 0 ? 5 : -5);
        const ex = x + dx - (dx > 0 ? 4 : -4);
        mk("path", { d: `M ${sx.toFixed(1)} ${y.toFixed(1)} L ${ex.toFixed(1)} ${(y + dy - 4).toFixed(1)}`, class: "lead" }, g);
      }
      const t = mk("text", { x: x + dx, y: y + dy, "text-anchor": anchor }, g);
      t.textContent = v.name;
      if (!v.note) t.style.fill = "#7c6a52";
      const e = mk("text", { x: x + dx, y: y + dy + 11, class: "en", "text-anchor": anchor }, g);
      e.textContent = v.en;
      g.dataset.note = v.note ? "1" : "0";
    }
  }

  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  function rewindTo1992() {
    return new Promise((resolve) => {
      const blocks = document.getElementById("rw-blocks")?._blocks || [];
      const fields = document.getElementById("rw-fields");
      const bayOld = document.getElementById("rw-bay-old");
      const bayNow = document.getElementById("rw-bay");
      const coastOld = document.getElementById("rw-coast-old");
      const coastNow = document.getElementById("rw-coast");
      const airport = document.getElementById("rw-airport");
      const north = document.querySelectorAll("#rw-roads .north");
      const gVil = document.getElementById("rw-villages");
      const seals = [...(gVil?.children || [])];
      const DUR = reduced ? 1200 : 9000;
      const t0 = performance.now();
      let lastYear = 0;

      if (reduced) {
        // single still frame: 1992
        yearEl.textContent = "1992";
        if (fillEl) fillEl.style.width = "100%";
        captionEl.textContent = "一九九二 · 七村田野";
        for (const b of blocks) b.style.opacity = b.dataset.y === "1992" ? "1" : "0";
        if (fields) fields.style.opacity = "1";
        if (bayOld) bayOld.style.opacity = "1";
        if (bayNow) bayNow.style.opacity = "";
        if (coastOld) coastOld.style.opacity = "1";
        if (coastNow) coastNow.style.opacity = "";
        if (airport) airport.style.opacity = "0";
        for (const n of north) n.style.opacity = "0";
        for (const s of seals) s.style.opacity = s.dataset.note === "1" ? "1" : "0";
        window.setTimeout(resolve, 500);
        return;
      }

      const frame = (now) => {
        if (finished) { resolve(); return; }
        const p = Math.min(1, (now - t0) / DUR);
        const year = 2026 - 34 * ease(p);
        const y = Math.round(year);
        if (y !== lastYear) {
          lastYear = y;
          yearEl.textContent = String(y);
          captionEl.textContent = y >= 2016 ? "新市鎮、機場與公路"
            : y >= 2006 ? "逸東邨、東涌站、北大嶼山公路"
            : y >= 1999 ? "赤鱲角機場填海"
            : y >= 1994 ? "新市鎮工程動工"
            : "一九九二 · 七村田野";
        }
        if (fillEl) fillEl.style.width = (p * 100).toFixed(1) + "%";

        for (const b of blocks) {
          const on = year >= Number(b.dataset.y);
          if (b.style.opacity !== (on ? "1" : "0")) b.style.opacity = on ? "1" : "0";
        }
        if (fields) fields.style.opacity = year < 1996 ? String(Math.min(1, (1996 - year) / 3)) : "0";
        if (bayOld && bayNow) {
          const k = Math.max(0, Math.min(1, (2004 - year) / 10));
          bayOld.style.opacity = k.toFixed(2);
          bayNow.style.opacity = (1 - k * 0.9).toFixed(2);
          if (coastOld) coastOld.style.opacity = k.toFixed(2);
          if (coastNow) coastNow.style.opacity = (1 - k * 0.9).toFixed(2);
        }
        if (airport) airport.style.opacity = year < 1996 ? "0" : String(Math.min(1, (year - 1996) / 3));
        for (const n of north) n.style.opacity = year < 1995 ? "0" : String(Math.min(1, (year - 1995) / 3));
        for (const s of seals) {
          const want = s.dataset.note === "1" ? 1 : 0.42;
          s.style.opacity = year < 1996 ? String(want) : "0";
        }
        if (p < 1) { raf = requestAnimationFrame(frame); return; }
        raf = 0;
        resolve();
      };
      raf = requestAnimationFrame(frame);
    });
  }

  /* ------------------------------------------------------------------ *
   * Phase control
   * ------------------------------------------------------------------ */

  let animDone = false;
  let loadDone = false;

  function maybeEnter() {
    if (!animDone || !loadDone || finished) return;
    ready = true;
    rwSkip.textContent = "進入檔案 →";
    rwSkip.classList.add("enter");
    window.setTimeout(() => { if (!finished && ready) finish(); }, 1500);
  }

  function startScene() {
    if (finished) { finish(); return; }
    inner.classList.add("out");
    intro.classList.add("scene");
    window.setTimeout(() => {
      inner.hidden = true;
      rewind.hidden = false;
      buildScene();
      requestAnimationFrame(() => rewind.classList.add("on"));
      rewindTo1992().then(() => { animDone = true; maybeEnter(); });
    }, reduced ? 60 : 780);
  }

  const loading = preload().then(() => { loadDone = true; maybeEnter(); });

  function run() {
    if (reduced) {
      titleEl.textContent = TITLE;
      ledeEl.textContent = LEDE;
      inner.classList.add("typed");
      timer = window.setTimeout(startScene, 1800);
      return;
    }
    type(TITLE, titleEl, 70, () => {
      const caret = titleEl.parentElement.querySelector(".caret");
      if (caret) caret.remove();
      inner.classList.add("typed");
      timer = window.setTimeout(() => {
        type(LEDE, ledeEl, 11, () => {
          timer = window.setTimeout(startScene, 900);
        });
      }, 320);
    });
  }

  skip?.addEventListener("click", (event) => { event.stopPropagation(); finish(); });
  rwSkip?.addEventListener("click", (event) => {
    event.stopPropagation();
    if (ready) { finish(); return; }
    // first press skips the animation, second press enters
    if (!animDone) {
      animDone = true;
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      yearEl.textContent = "1992";
      if (fillEl) fillEl.style.width = "100%";
      captionEl.textContent = "一九九二 · 七村田野";
      for (const b of document.querySelectorAll("#rw-blocks rect")) {
        b.style.opacity = b.dataset.y === "1992" ? "1" : "0";
      }
      const f = document.getElementById("rw-fields"); if (f) f.style.opacity = "1";
      const bo = document.getElementById("rw-bay-old"); if (bo) bo.style.opacity = "1";
      const bn = document.getElementById("rw-bay"); if (bn) bn.style.opacity = "";
      const cO = document.getElementById("rw-coast-old"); if (cO) cO.style.opacity = "1";
      const cN = document.getElementById("rw-coast"); if (cN) cN.style.opacity = "";
      const ap = document.getElementById("rw-airport"); if (ap) ap.style.opacity = "0";
      for (const n of document.querySelectorAll("#rw-roads .north")) n.style.opacity = "0";
      for (const s of document.querySelectorAll("#rw-villages g")) s.style.opacity = s.dataset.note === "1" ? "1" : "0.42";
      maybeEnter();
      return;
    }
    finish();
  });
  intro.addEventListener("click", (event) => {
    if (event.target.closest("#rw-skip") || event.target.closest("#intro-skip")) return;
    finish();
  });
  document.addEventListener("keydown", (event) => {
    if (finished) return;
    if (["Escape", "Enter", " ", "Spacebar"].includes(event.key)) {
      event.preventDefault();
      finish();
    }
  }, true);

  run();
  window.__t03Intro = { finish, loading };
})();
