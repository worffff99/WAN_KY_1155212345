/* Site tour.

   A short guided walkthrough that runs once, right after the opening, and can be
   restarted from the sidebar.  Each step drives the archive into the state it is
   talking about (map → village page → people graph → word network → notes →
   houses), spots the element on screen, and explains what that diagram means.

   Nothing here is required by the app: if a target is missing the step degrades
   to a centred card, and the whole tour can be left with Esc at any time. */
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const wait = (ms) => new Promise((r) => window.setTimeout(r, ms));
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

  const seen = () => {
    try { return sessionStorage.getItem("t03-tour") === "seen"; } catch (e) { return false; }
  };
  const markSeen = () => {
    try { sessionStorage.setItem("t03-tour", "seen"); } catch (e) { /* private mode */ }
  };

  /* ------------------------------------------------------------------ *
   * Steps
   * ------------------------------------------------------------------ */

  function closePanels() {
    window.T03Villages?.close?.();
    window.T03Notes?.close?.();
    $("meta")?.setAttribute("hidden", "");
    document.querySelector(".meta-close")?.click?.();
  }

  function toMap() {
    document.querySelector('#view-tabs [data-view="map"]')?.click();
  }

  function rectOf(el) {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return null;
    if (r.bottom < 0 || r.top > window.innerHeight) return null;
    return r;
  }

  /* two boxes as one — used to spot a control together with what it produced */
  function unionRect(a, b) {
    if (!a) return b;
    if (!b) return a;
    const left = Math.min(a.left, b.left);
    const top = Math.min(a.top, b.top);
    return {
      left,
      top,
      right: Math.max(a.right, b.right),
      bottom: Math.max(a.bottom, b.bottom),
      get width() { return this.right - this.left; },
      get height() { return this.bottom - this.top; }
    };
  }

  /* Bring a sidebar control into view.  Instant rather than smooth: the ring is
     measured a few frames later, so a scrolling animation would leave it behind. */
  function reveal(el) {
    if (!el) return;
    try { el.scrollIntoView({ block: "center", inline: "nearest", behavior: "auto" }); }
    catch (e) { el.scrollIntoView(); }
  }

  /* Run a real search through the archive's own form, typing it out so the step
     shows the control working instead of describing it. */
  async function runSearch(term) {
    const form = $("search-form");
    const input = $("search-query");
    if (!form || !input) return;
    input.value = "";
    form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await wait(90);
    if (term) {
      for (const ch of term) {
        input.value += ch;
        await wait(reduce ? 0 : 110);
      }
    }
    form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await wait(340);
  }

  const STEPS = [
    {
      eyebrow: "SITE TOUR",
      title: "先走一遍",
      body:
        "這個檔案把一九九二年前後的東涌谷調查，分成地圖、搜尋、相片、村落頁、兩種關係圖與筆記原文幾層。" +
        "以下幾步把每一層打開一次，說明每個圖在答甚麼問題。" +
        "<br><br>隨時按 <b>Esc</b> 離開；左邊選單的「網站導覽」可以再看一次。",
      target: null,
      enter: async () => { closePanels(); toMap(); }
    },
    {
      eyebrow: "01 · 地圖",
      title: "十二個村落點",
      body:
        "紅點是當年調查走過的村落。滑過看村落摘要，點擊開村落資料頁。" +
        "<br><br>右下「圖層」可開關村落點、屋舍建築與相片；底圖可以一直放大到單一間屋。",
      target: () => $("map"),
      enter: async () => {
        closePanels();
        toMap();
        await wait(120);
        window.T03Villages?.fit?.();
      }
    },
    {
      eyebrow: "02 · 搜尋",
      title: "一個框，查兩種材料",
      body:
        "左欄的搜尋同時查<b>相片記錄</b>與<b>田野筆記校對稿</b>：可以輸入地名、日期、記錄者，或筆記裡的一句話。上面的「全部／相片／田野筆記」決定查哪一種。" +
        "<br><br>「進階篩選」再按拍攝月份、類型、村落、記錄者收窄；結果就在下面 — 相片在前，筆記段落接在後面，點下去各自回到出處。",
      target: () => $("search-form"),
      rect: () => unionRect(rectOf($("search-form")), rectOf(document.querySelector("#search-results li:nth-child(4)"))),
      enter: async () => {
        closePanels();
        toMap();
        reveal($("archive-search"));
        $("search-reset")?.click();
        await wait(180);
        await runSearch("東涌");
        reveal($("search-form"));
        await wait(260);
      }
    },
    {
      eyebrow: "03 · 相片",
      title: "每張相片都是一筆記錄",
      body:
        "點任何一張相片，右邊打開它的記錄頁：原相、拍攝日期、記錄者、地點註記與座標，還有同一地點的其他相片。" +
        "座標是拍攝位置推估，不代表村界。<br><br>記錄頁最下面可以跳去所屬村落；村落頁與筆記裡的相片格，開的都是同一張記錄。" +
        "地圖上的相片點只在藍輋、稔園兩村開啟。",
      target: () => $("meta"),
      enter: async () => {
        closePanels();
        toMap();
        if (!document.querySelector("#search-results .result-button")) await runSearch("東涌");
        const first = document.querySelector("#search-results .result-button");
        if (first) first.click();
        await wait(620);
        $("meta-body")?.scrollTo?.({ top: 0 });
        await wait(120);
      }
    },
    {
      eyebrow: "04 · 村落頁",
      title: "一村一頁",
      body:
        "每一村有自己的一頁：位置與歷史、常用詞、人際關係圖、屋舍點，以及相關的筆記與相片。" +
        "<br><br>以<b>上嶺皮</b>為例 — 左邊列出村落概況，右邊是可以一路追下去的資料。",
      target: () => $("village-panel"),
      enter: async () => {
        toMap();
        await wait(160);
        // The photo step left the map zoomed on a single village; go back to the
        // twelve-village view so the panel and the map agree.
        if (window.archiveMap?.getZoom?.() > 16) {
          window.T03Villages?.fit?.();
          await wait(520);
        }
        window.T03Villages?.openById?.("V01");
        for (let i = 0; i < 30 && !document.querySelector("#village-panel [data-pp-village]"); i++) await wait(60);
        await wait(220);
      }
    },
    {
      eyebrow: "05 · 人際關係",
      title: "以村民為中心的一張圖",
      body:
        "村落頁裡的人際關係圖，圓心是這條村連帶最多的人，外圈每個圓點是一位村民，小方塊是他常提到的活動或地方。" +
        "<br><br>點任何圓點即以那人為中心重畫；線愈粗，關係愈強。",
      target: () => {
        const fig = document.querySelector("#village-panel [data-pp-village]");
        fig?.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
        return fig;
      },
      enter: async () => { await wait(200); }
    },
    {
      eyebrow: "06 · 計分",
      title: "分數怎樣算",
      body:
        "分數 ＝ <b>受訪者提及對方次數 × 3</b> ＋ <b>兩人共同提到的活動／地方 × 1</b>。" +
        "<br><br>所以名單每行右邊都寫着算式，例如「2 次提及 × 3 ＋ 5 項共事 × 1」。實線是互相點名，點線是只有共同活動，虛線是親屬（不計分）。",
      target: () => document.querySelector("#village-panel .pp-ties") || document.querySelector("#village-panel"),
      enter: async () => {
        const ties = document.querySelector("#village-panel .pp-ties");
        ties?.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
        await wait(200);
      }
    },
    {
      eyebrow: "07 · 全谷",
      title: "把同一張圖放大到全谷",
      body:
        "同一個算法放在全谷：四十多人、上百條連帶。弧線是跨村，點線是只有共同活動，虛線是親屬。" +
        "<br><br>點任何圓點即換中心，右欄列出逐條算式與支撐它的原文摘句 — 圖上的每一條線都可以追回筆記。",
      target: () => $("ppl-figure"),
      enter: async () => {
        closePanels();
        window.T03People?.openView?.("lee-lo-tai");
        if ($("ppl-village")) {
          $("ppl-village").value = "上嶺皮";
          $("ppl-village").dispatchEvent(new Event("change", { bubbles: true }));
        }
        await wait(60);
        window.T03People?.select?.("lee-lo-tai");
        await wait(360);
      }
    },
    {
      eyebrow: "08 · 詞語網絡",
      title: "詞語共現",
      body:
        "換一個角度看同一批筆記：圓點是一個詞，顏色是它最常出現的村落，線是兩個詞在同一句出現過。" +
        "<br><br>線愈粗愈常一起講；點圓點或線，右欄回到原文出處。這是語言的鄰里關係，不是因果。",
      target: () => $("net-svg"),
      enter: async () => {
        closePanels();
        document.querySelector('#view-tabs [data-view="network"]')?.click();
        await wait(420);
      }
    },
    {
      eyebrow: "09 · 原文",
      title: "每一張圖都回到筆記",
      body:
        "所有圖都可以回到校對稿原文。<b>[?]</b> 表字義存疑、<b>[□]</b> 表無法辨認，頁碼與段落編號一併保留，方便核對原稿。" +
        "<br><br>由圖跳去原文時，關鍵詞會標亮，位置就停在那一段。",
      target: () => $("notes-panel"),
      enter: async () => {
        document.querySelector('#view-tabs [data-view="map"]')?.click();
        window.T03Notes?.openVillage?.("上嶺皮", "過繼");
        await wait(320);
      }
    },
    {
      eyebrow: "10 · 屋舍",
      title: "屋舍建築",
      body:
        "八十多個屋舍點來自筆記首頁的手繪平面圖，逐間對回訪談內容。點一座屋，即以該房主為中心畫人際關係。" +
        "<br><br>圖層面板在右下角，可以逐層開關。",
      target: () => {
        const panel = $("panel-layers");
        if (panel?.hidden) $("btn-layers")?.click();
        return panel && !panel.hidden ? panel.querySelector(".house-block") : null;
      },
      enter: async () => {
        closePanels();
        toMap();
        window.T03Houses?.show?.();
        await wait(240);
      }
    },
    {
      eyebrow: "11 · 歷史影像",
      title: "同一片地，五個年份",
      body:
        "同一個「圖層」面板再往下是<b>時間軸</b>：五組歷史航照疊在地圖上 — 1968、1978、1998–99、2008、2026。" +
        "每一格是一組圖幅（1968 有 6 幅、1978 有 5 幅、1998–99 與 2008 各 6 幅，2026 有 4 幅），下面的<b>透明度</b>可以讓底圖透出來。" +
        "<br><br>拉年份看海岸線、機場填海與村屋怎樣變；「對照」則可自選兩三張圖層同時疊着比較。圖幅已轉成網頁影像，首次載入稍等片刻，之後拉桿便是即時的。",
      target: () => $("tl-block"),
      enter: async () => {
        closePanels();
        toMap();
        // The sheets are 1:1200 enlargements of the valley; at the harbour-wide
        // opening view they would fall outside the screen.
        window.T03Villages?.fit?.();
        await wait(520);
        const panel = $("panel-layers");
        if (panel?.hidden) {
          $("btn-layers")?.click();
          await wait(180);
        }
        const mode = $("mode-timeline");
        if (mode && !mode.checked) {
          mode.checked = true;
          mode.dispatchEvent(new Event("change", { bubbles: true }));
          await wait(220);
        }
        const p = $("period");
        if (p) {
          p.value = "0";
          p.dispatchEvent(new Event("input", { bubbles: true }));
        }
        // The sheets are large and decode slowly; show the controls now and let
        // the imagery arrive in its own time rather than stalling the tour.
        for (let k = 0; k < 5 && $("map-status") && !$("map-status").hidden; k++) await wait(180);
        await wait(200);
      }
    },
    {
      eyebrow: "SITE TOUR",
      title: "就是這樣",
      body:
        "地圖看位置，搜尋把你帶進相片與筆記，村落頁看一村，人際關係看人與人之間的連帶，詞語網絡看語言，原文看證據，時間軸看同一片地在不同年份的樣子。" +
        "<br><br>導覽到此為止 — 檔案交回給你。",
      target: null,
      enter: async () => { closePanels(); toMap(); }
    }
  ];

  /* ------------------------------------------------------------------ *
   * Overlay
   * ------------------------------------------------------------------ */

  let root = null;
  let ring = null;
  let dim = null;
  let card = null;
  let titleEl = null;
  let bodyEl = null;
  let eyebrowEl = null;
  let dotsEl = null;
  let backBtn = null;
  let nextBtn = null;
  let i = 0;
  let open = false;

  function build() {
    if (root) return;
    root = document.createElement("div");
    root.id = "tour";
    root.hidden = true;
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-modal", "false");
    root.setAttribute("aria-label", "網站導覽");
    root.innerHTML =
      '<div id="tour-dim"><i class="sh sh-t"></i><i class="sh sh-r"></i>' +
      '<i class="sh sh-b"></i><i class="sh sh-l"></i></div>' +
      '<div id="tour-ring"></div>' +
      '<div id="tour-card" role="document">' +
      '<p class="tour-eyebrow"><span id="tour-eyebrow">SITE TOUR</span><b id="tour-count"></b></p>' +
      '<h3 id="tour-title"></h3>' +
      '<div id="tour-body" class="tour-body"></div>' +
      '<div class="tour-actions">' +
      '<button id="tour-back" type="button">← 上一步</button>' +
      '<button id="tour-next" type="button">下一步 →</button>' +
      '<button id="tour-exit" type="button" aria-label="結束導覽">結束</button>' +
      "</div>" +
      '<div id="tour-dots" aria-label="導覽步驟"></div>' +
      "</div>";
    document.body.append(root);

    ring = $("tour-ring");
    dim = $("tour-dim");
    card = $("tour-card");
    titleEl = $("tour-title");
    bodyEl = $("tour-body");
    eyebrowEl = $("tour-eyebrow");
    dotsEl = $("tour-dots");
    backBtn = $("tour-back");
    nextBtn = $("tour-next");

    backBtn.addEventListener("click", () => go(i - 1));
    nextBtn.addEventListener("click", () => (i >= STEPS.length - 1 ? stop() : go(i + 1)));
    $("tour-exit").addEventListener("click", stop);

    for (let n = 0; n < STEPS.length; n++) {
      const d = document.createElement("button");
      d.type = "button";
      d.setAttribute("aria-label", `第 ${n + 1} 步`);
      d.addEventListener("click", () => go(n));
      dotsEl.append(d);
    }

    document.addEventListener("keydown", (ev) => {
      if (!open) return;
      if (ev.key === "Escape") { ev.preventDefault(); stop(); }
      else if (ev.key === "ArrowRight") { ev.preventDefault(); i >= STEPS.length - 1 ? stop() : go(i + 1); }
      else if (ev.key === "ArrowLeft" && i > 0) { ev.preventDefault(); go(i - 1); }
    }, true);

    window.addEventListener("resize", () => { if (open) place(); });
  }

  function shade(x, y, w, h) {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const set = (el, l, t, ww, hh) => {
      el.style.left = Math.round(l) + "px";
      el.style.top = Math.round(t) + "px";
      el.style.width = Math.max(0, Math.round(ww)) + "px";
      el.style.height = Math.max(0, Math.round(hh)) + "px";
    };
    set(dim.querySelector(".sh-t"), 0, 0, vw, y);
    set(dim.querySelector(".sh-b"), 0, y + h, vw, vh - y - h);
    set(dim.querySelector(".sh-l"), 0, y, x, h);
    set(dim.querySelector(".sh-r"), x + w, y, vw - x - w, h);
  }

  function place() {
    const step = STEPS[i];
    let r = null;
    try {
      r = step.rect
        ? step.rect()
        : rectOf(typeof step.target === "function" ? step.target() : null);
    } catch (e) { r = null; }

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const pad = 8;

    if (r) {
      const big = r.width * r.height > vw * vh * 0.5;
      if (big) {
        ring.hidden = true;
        shade(vw / 2, vh / 2, 0, 0);
        r = null;
      } else {
        const x = Math.max(0, r.left - pad);
        const y = Math.max(0, r.top - pad);
        const w = Math.min(vw - x, r.width + pad * 2);
        const h = Math.min(vh - y, r.height + pad * 2);
        ring.hidden = false;
        ring.style.left = x + "px";
        ring.style.top = y + "px";
        ring.style.width = w + "px";
        ring.style.height = h + "px";
        shade(x, y, w, h);
      }
    } else {
      ring.hidden = true;
      shade(vw / 2, vh / 2, 0, 0);
    }

    const cw = card.offsetWidth;
    const ch = card.offsetHeight;
    const gap = 24;
    const fitsLeft = !!r && r.left - gap - cw >= 14;
    const fitsRight = !!r && r.right + gap + cw <= vw - 14;
    let left;
    let top;

    if (vw < 880) {
      // Phone: the card takes the bottom of the screen by default, but if the
      // thing being pointed at sits low, sit the card at the top instead.
      left = 12;
      top = r && r.top > vh * 0.45 ? 12 : vh - ch - 12;
    } else if (!r) {
      left = clamp((vw - cw) / 2, 14, vw - cw - 14);
      top = vh - ch - 40;
    } else if (fitsLeft && (!fitsRight || r.left > vw * 0.5)) {
      left = r.left - cw - gap;
      top = clamp(r.top + 6, 14, vh - ch - 14);
    } else if (fitsRight) {
      left = r.right + gap;
      top = clamp(r.top + 6, 14, vh - ch - 14);
    } else {
      left = 24;
      top = vh - ch - 24;
    }
    card.style.left = Math.round(left) + "px";
    card.style.top = Math.round(top) + "px";
    card.style.bottom = "auto";
  }

  async function go(n) {
    if (!open) return;
    if (n < 0 || n >= STEPS.length) return;
    i = n;
    const step = STEPS[i];
    eyebrowEl.textContent = step.eyebrow;
    $("tour-count").textContent = `${String(i + 1).padStart(2, "0")} / ${String(STEPS.length).padStart(2, "0")}`;
    titleEl.textContent = step.title;
    bodyEl.innerHTML = step.body;
    backBtn.disabled = i === 0;
    backBtn.style.visibility = i === 0 ? "hidden" : "";
    nextBtn.textContent = i === STEPS.length - 1 ? "完成" : "下一步 →";
    [...dotsEl.children].forEach((d, k) => d.setAttribute("aria-current", String(k === i)));
    card.setAttribute("tabindex", "-1");
    try { card.focus({ preventScroll: true }); } catch (e) { /* older browsers */ }

    try { await step.enter?.(); } catch (e) { /* a missing view must not stop the tour */ }
    if (!open) return;
    await wait(reduce ? 0 : 40);
    place();
    // A panel can finish expanding (or an image arrive) a beat after enter(),
    // which would leave the spotlight on the old geometry. Measure again.
    const mine = step;
    window.setTimeout(() => { if (open && STEPS[i] === mine) place(); }, 340);
  }

  function start(from) {
    build();
    markSeen();
    if (open) { go(typeof from === "number" ? from : i); return; }
    open = true;
    root.hidden = false;
    root.classList.remove("off");
    document.body.classList.add("tour-on");
    go(typeof from === "number" ? from : 0);
  }

  function stop() {
    if (!open) return;
    open = false;
    markSeen();
    root.hidden = true;
    root.classList.add("off");
    document.body.classList.remove("tour-on");
    closePanels();
    if ($("panel-layers") && !$("panel-layers").hidden) $("btn-layers")?.click();
    // The tour types its own search and switches the timeline on; hand the
    // archive back in the state the visitor found it in.
    if (($("search-query")?.value || "").trim()) $("search-reset")?.click();
    if ($("mode-timeline")?.checked) $("mode-timeline").click();
    document.querySelector('#view-tabs [data-view="map"]')?.click();
  }

  /* ------------------------------------------------------------------ *
   * Entry points
   * ------------------------------------------------------------------ */

  $("tour-start")?.addEventListener("click", () => start(0));

  window.addEventListener("t03:intro-done", () => {
    if (seen()) return;
    window.setTimeout(() => { if (!seen()) start(0); }, reduce ? 400 : 1100);
  });

  window.T03Tour = { start, stop, go, get open() { return open; } };
})();
