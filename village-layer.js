/* T03 village point layer for the archive map.
   One marker per village row of T03_villages.csv (see village-data.js).
   Hovering shows an editorial history note, the selected keywords, the
   collocation pairs and a live preview of the village's own co-occurrence
   network; clicking opens the village panel with the full text. */
(() => {
  "use strict";

  const D = window.T03DATA;
  const map = window.archiveMap;
  if (!D || !map || !window.L) {
    console.warn("village layer: missing T03DATA, map or Leaflet");
    return;
  }

  const $ = (id) => document.getElementById(id);
  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // Drop the trailing 村 only when the stem is still three characters
  // (莫家村 / 牛凹村 keep it, otherwise they read like stray words).
  const shortName = (v) => {
    const stem = v.zh.replace(/村$/, "");
    return stem.length >= 3 ? stem : v.zh;
  };

  map.createPane("t03Villages");
  map.getPane("t03Villages").style.zIndex = 640;
  map.createPane("t03VillageLabels");
  map.getPane("t03VillageLabels").style.zIndex = 650;
  map.getPane("t03VillageLabels").style.pointerEvents = "none";

  /* ------------------------------------------------------------------ *
   * Mini co-occurrence preview
   * ------------------------------------------------------------------ */

  const PIN_SVG = `<svg viewBox="0 0 28 28" width="26" height="26" aria-hidden="true">
      <circle cx="14" cy="14" r="11.4" fill="#f8f2e2" stroke="#9b462e" stroke-width="1.5"/>
      <circle cx="14" cy="14" r="7.6" fill="none" stroke="#c99a7d" stroke-width="0.9" stroke-dasharray="1.6 2.2"/>
      <circle cx="14" cy="14" r="3.5" fill="#9b462e"/>
    </svg>`;

  const CAMERA_SVG = `<svg viewBox="0 0 28 28" width="26" height="26" aria-hidden="true">
      <rect x="3" y="7.4" width="22" height="15.6" rx="2.2" fill="#f4ead6" stroke="#9b462e" stroke-width="1.5"/>
      <rect x="9.4" y="4.2" width="7.2" height="4" rx="1" fill="#9b462e"/>
      <circle cx="14" cy="15.2" r="4.7" fill="none" stroke="#9b462e" stroke-width="1.4"/>
      <circle cx="14" cy="15.2" r="1.8" fill="#9b462e"/>
    </svg>`;


  const previews = new Map();

  const photoRecords = (v) => (v.photoVillage && window.T03PhotoLayer)
    ? window.T03PhotoLayer.records(v.photoMatch || [])
    : [];
  const photoCount = (v) => photoRecords(v).length;

  function preview(v, w = 318, h = 138) {
    const key = v.id + "@" + w + "x" + h;
    if (previews.has(key)) return previews.get(key);

    const gd = D.graphs[v.graph];
    if (!gd) {
      const note = `<div class="vt-graph empty">此村尚未建立詞語網絡圖。<br>底本：${esc(v.textRef)}</div>`;
      previews.set(key, note);
      return note;
    }

    const all = gd.edges.slice().sort((a, b) => b[2] - a[2]);
    let use = all.filter((e) => e[2] >= 2).slice(0, 14);
    if (!use.length) use = all.slice(0, 10);

    const deg = new Map();
    for (const e of use) {
      deg.set(e[0], (deg.get(e[0]) || 0) + 1);
      deg.set(e[1], (deg.get(e[1]) || 0) + 1);
    }
    const ids = [...deg.keys()].sort((a, b) => deg.get(b) - deg.get(a)).slice(0, 9);
    const keep = new Set(ids);
    const es = use.filter((e) => keep.has(e[0]) && keep.has(e[1]));

    // tiny force layout (same shape of simulation as the full network)
    const pos = new Map(ids.map((i, k) => {
      const a = k * 2.39996, r = 8 + 44 * Math.sqrt((k + 0.3) / ids.length);
      return [i, { x: r * Math.cos(a) * 1.9, y: r * Math.sin(a), vx: 0, vy: 0 }];
    }));
    const arr = [...pos.values()];
    for (let step = 0; step < 90; step++) {
      for (let i = 0; i < arr.length; i++) {
        for (let j = i + 1; j < arr.length; j++) {
          const p = arr[i], q = arr[j];
          const x = p.x - q.x, y = p.y - q.y;
          const rr = x * x + y * y + 14;
          const f = 460 / (rr * Math.sqrt(rr));
          p.vx += x * f; p.vy += y * f; q.vx -= x * f; q.vy -= y * f;
        }
      }
      for (const e of es) {
        const p = pos.get(e[0]), q = pos.get(e[1]);
        if (!p || !q) continue;
        const x = q.x - p.x, y = q.y - p.y, r = Math.hypot(x, y) || 1;
        const f = 0.035 * (r - 40) / r;
        p.vx += x * f; p.vy += y * f; q.vx -= x * f; q.vy -= y * f;
      }
      for (const p of arr) {
        p.vx = (p.vx - p.x * 0.02) * 0.6;
        p.vy = (p.vy - p.y * 0.02) * 0.6;
        p.x += Math.max(-8, Math.min(8, p.vx));
        p.y += Math.max(-8, Math.min(8, p.vy));
      }
    }
    const xs = arr.map((p) => p.x), ys = arr.map((p) => p.y);
    const xl = Math.min(...xs), xr = Math.max(...xs), yl = Math.min(...ys), yr = Math.max(...ys);
    const pad = 24;
    const sx = (w - pad * 2) / Math.max(1, xr - xl);
    const sy = (h - pad * 2) / Math.max(1, yr - yl);
    const s = Math.min(sx, sy, 2.4);
    for (const p of arr) {
      p.x = w / 2 + (p.x - (xl + xr) / 2) * s;
      p.y = h / 2 + (p.y - (yl + yr) / 2) * s;
    }

    const parts = [];
    for (const e of es) {
      const p = pos.get(e[0]), q = pos.get(e[1]);
      parts.push(`<line x1="${p.x.toFixed(1)}" y1="${p.y.toFixed(1)}" x2="${q.x.toFixed(1)}" y2="${q.y.toFixed(1)}" stroke="#a8d1b7" stroke-width="${(0.6 + Math.log2(1 + e[2]) * 0.55).toFixed(2)}" opacity="${(0.3 + Math.min(0.4, e[2] * 0.05)).toFixed(2)}"/>`);
    }
    const labelled = new Set(ids.slice()
      .sort((a, b) => (deg.get(b) - deg.get(a)) || (gd.words[b][1] - gd.words[a][1]))
      .slice(0, 7));
    for (const i of ids) {
      const p = pos.get(i);
      const f = gd.words[i][1];
      const r = Math.min(7.5, 3.2 + 1.3 * Math.sqrt(f));
      parts.push(`<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${r.toFixed(1)}" fill="#94d0b8" stroke="#e1f0cf" stroke-width="1"/>`);
      if (labelled.has(i)) {
        parts.push(`<text x="${p.x.toFixed(1)}" y="${(p.y + r + 9).toFixed(1)}" text-anchor="middle">${esc(gd.words[i][0])}</text>`);
      }
    }

    const html = `<div class="vt-graph"><svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${parts.join("")}</svg>
      <p class="vt-graph-cap">詞語共現 · 圈＝詞頻 · 線＝共現次數</p></div>`;
    previews.set(key, html);
    return html;
  }

  /* ------------------------------------------------------------------ *
   * Hover card
   * ------------------------------------------------------------------ */

  const tip = $("village-tip");

  function tipHtml(v) {
    const kws = v.keywords.map((k) => `<span>${esc(k)}</span>`).join("");
    const houseCount = window.T03Houses?.at?.(v.noteName)?.length || 0;
    const cols = v.collocates.slice(0, 5).map((c) => {
      const pair = c.b ? `${esc(c.a)} × ${esc(c.b)}` : esc(c.a);
      return `<li><span>${pair}</span><i>${c.n ?? ""}</i></li>`;
    }).join("");
    const recs = photoRecords(v);
    return `
      <div class="vt-head">
        <span class="vt-id">${esc(v.id)}</span>
        <h4>${esc(v.zh)}<em>${esc(v.en)}</em></h4>
      </div>
      <p class="vt-hist">${esc(v.history)}</p>
      ${kws ? `<div class="vt-kw">${kws}</div>` : ""}
      ${cols ? `<ul class="vt-col">${cols}</ul>` : ""}
      ${houseCount ? `<p class="vt-house">手繪平面圖 · ${houseCount} 個屋舍編號（點擊村落點後見列表）</p>` : ""}
      ${v.photoVillage ? `<p class="vt-photo-cap">B05 相片調查 · ${recs.length} 張　點擊村落點顯示相片圖層</p>` : preview(v)}
      <p class="vt-foot"><span>${v.photoVillage ? "點擊顯示相片圖層與記錄" : "點擊查看村落資料與詞語網絡"}</span><span>${esc(v.textRef.split("（")[0])}</span></p>`;
  }

  let tipRaf = 0;
  let tipPoint = null;

  function hideTip() {
    tip.hidden = true;
    tipPoint = null;
  }

  function placeTip() {
    if (!tipPoint || tip.hidden) return;
    const gap = 16;
    const box = tip.getBoundingClientRect();
    let left = tipPoint.x + gap;
    let top = tipPoint.y - box.height * 0.35;
    if (left + box.width > window.innerWidth - 12) left = tipPoint.x - box.width - gap;
    top = Math.max(12, Math.min(top, window.innerHeight - box.height - 12));
    tip.style.left = `${Math.max(12, left)}px`;
    tip.style.top = `${top}px`;
  }

  function showTip(v, ev) {
    tip.innerHTML = tipHtml(v);
    tip.hidden = false;
    tipPoint = { x: ev.clientX, y: ev.clientY };
    placeTip();
  }

  /* ------------------------------------------------------------------ *
   * Village panel
   * ------------------------------------------------------------------ */

  const panel = $("village-panel");
  let active = null;

  function pins() {
    return [...document.querySelectorAll(".village-pin")];
  }

  function markActive(v) {
    for (const el of pins()) el.classList.toggle("active", el.dataset.village === v?.id);
  }

  function closePanel() {
    panel.hidden = true;
    document.body.classList.remove("village-open");
    markActive(null);
    active = null;
  }

  function openPanel(v) {
    active = v;
    window.T03Archive?.closeRecord?.();
    hideTip();
    markActive(v);
    document.body.classList.add("village-open");

    if (v.photoVillage) {
      const recs = photoRecords(v);
      window.T03PhotoLayer?.show?.();
      window.T03PhotoLayer?.focusVillage?.(v.photoMatch);
      panel.innerHTML = `
        <div class="vp-head">
          <div>
            <p class="vp-eyebrow">${esc(v.id)} · 相片村落</p>
            <h2 class="vp-title">${esc(v.zh)}</h2>
            <p class="vp-en">${esc(v.en)}</p>
          </div>
          <button class="vp-close" type="button" aria-label="關閉村落資料">&#10005;</button>
        </div>
        <div class="vp-body">
          <p class="vp-loc">${esc(v.location)}</p>
          <p class="vp-hist">${esc(v.history)}</p>

          <h3>主題詞 <small>相片記錄</small></h3>
          <div class="vp-kw">${v.keywords.map((k) => `<span>${esc(k)}</span>`).join("")}</div>

          <h3>相片記錄 <small>${recs.length} 張 · B05</small></h3>
          <div class="vp-photos">${recs.map((p) => `<button class="vp-photo" type="button" data-file="${esc(p.file_name)}">
            <img src="photos/${encodeURIComponent(p.file_name)}.jpg" alt="${esc(p.place_name || p.file_name)}" loading="lazy" />
            <span>${esc(p.place_name || p.file_name)}</span></button>`).join("")}</div>
          <p class="vp-photo-note">點擊縮圖開啟相片記錄；圖上相片點只在村落點開啟後顯示。</p>
          <div class="vp-actions">
            <button class="ctl" type="button" data-act="focus">移至相片點</button>
            <button class="ctl" type="button" data-act="hide">收起相片圖層</button>
          </div>

          <h3>底本與座標</h3>
          <dl class="vp-meta">
            <div><dt>相片調查</dt><dd>${esc(v.textRef)}</dd></div>
            <div><dt>收錄範圍</dt><dd>${esc(v.scope)}</dd></div>
            <div><dt>座標</dt><dd>${v.lng.toFixed(5)}, ${v.lat.toFixed(5)}</dd></div>
            <div><dt>位置</dt><dd>${esc(v.coordStatus)}</dd></div>
          </dl>
          <p class="vp-note">歷史摘要為編輯整理（依 B05 相片地點註記及公開資料），非原文轉錄；引用前請核對原稿。村落點與相片點均為推估位置，不代表村界。</p>
        </div>`;

      panel.hidden = false;
      panel.querySelector(".vp-close").addEventListener("click", closePanel);
      panel.querySelectorAll(".vp-photo").forEach((button) => {
        button.addEventListener("click", () => {
          const file = button.dataset.file;
          closePanel();
          window.T03PhotoLayer?.openFile?.(file);
        });
      });
      panel.querySelector('[data-act="focus"]')?.addEventListener("click", () => {
        window.T03PhotoLayer?.focusVillage?.(v.photoMatch);
      });
      panel.querySelector('[data-act="hide"]')?.addEventListener("click", () => {
        window.T03PhotoLayer?.hide?.();
      });
      panel.querySelector(".vp-body").scrollTop = 0;
      return;
    }

    const cols = v.collocates.map((c) => {
      const max = Math.max(...v.collocates.map((x) => x.n || 1), 1);
      const width = Math.round(((c.n || 0) / max) * 100);
      return `<li class="vp-col-row">
          <span class="vp-col-pair">${c.b ? `${esc(c.a)} <b>×</b> ${esc(c.b)}` : esc(c.a)}</span>
          <span class="vp-col-bar"><i style="width:${width}%"></i></span>
          <span class="vp-col-n">${c.n ?? ""}</span>
        </li>`;
    }).join("");

    panel.innerHTML = `
      <div class="vp-head">
        <div>
          <p class="vp-eyebrow">${esc(v.id)} · Village point</p>
          <h2 class="vp-title">${esc(v.zh)}</h2>
          <p class="vp-en">${esc(v.en)}</p>
        </div>
        <button class="vp-close" type="button" aria-label="關閉村落資料">&#10005;</button>
      </div>
      <div class="vp-body">
        <p class="vp-loc">${esc(v.location)}</p>
        <p class="vp-hist">${esc(v.history)}</p>

        <h3>Selected keywords</h3>
        <div class="vp-kw">${v.keywords.map((k) => `<span>${esc(k)}</span>`).join("") || "<em>—</em>"}</div>

        <h3>Collocates <small>T03 網絡次數</small></h3>
        <ul class="vp-col">${cols || "<li><em>—</em></li>"}</ul>

        ${window.T03People?.panelBlock?.(v.noteName) || ""}

        <h3>詞語共現預覽</h3>
        ${preview(v, 318, 190)}
        ${v.graph ? `<button class="ctl vp-open-net" type="button">打開全村詞語網絡 →</button>` : ""}
        ${v.noteName ? `<button class="ctl vp-open-notes" type="button">閱讀田野筆記原文 →</button>` : ""}

        ${window.T03Houses?.panelHtml?.(v.noteName) || ""}

        <h3>底本與座標</h3>
        <dl class="vp-meta">
          <div><dt>田野筆記</dt><dd>${esc(v.textRef)}</dd></div>
          <div><dt>收錄範圍</dt><dd>${esc(v.scope)}</dd></div>
          <div><dt>座標</dt><dd>${v.lng.toFixed(5)}, ${v.lat.toFixed(5)}</dd></div>
          <div><dt>位置</dt><dd>${esc(v.coordStatus)}</dd></div>
        </dl>
        <p class="vp-note">歷史摘要為編輯整理（依田野筆記頁碼及公開資料），非原文轉錄；引用前請核對底本。村落點為公開地圖上的聚落代表點，不代表村界。</p>
      </div>`;

    panel.hidden = false;
    panel.querySelector(".vp-close").addEventListener("click", closePanel);
    panel.querySelector(".vp-open-net")?.addEventListener("click", () => {
      window.T03Network?.open(v.graph);
    });
    panel.querySelector(".vp-open-notes")?.addEventListener("click", () => {
      window.T03Notes?.openVillage(v.noteName);
    });
    panel.querySelector(".vp-body").scrollTop = 0;
  }

  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && !panel.hidden) closePanel();
  });

  /* ------------------------------------------------------------------ *
   * Markers
   * ------------------------------------------------------------------ */

  const group = L.layerGroup().addTo(map);
  const labelGroup = L.layerGroup();

  const icon = (v) => L.divIcon({
    className: "village-pin" + (v.photoVillage ? " photo-pin" : ""),
    html: v.photoVillage ? CAMERA_SVG : PIN_SVG,
    iconSize: [26, 26],
    iconAnchor: [13, 13]
  });

  for (const v of D.villages) {
    const marker = L.marker([v.lat, v.lng], {
      pane: "t03Villages",
      icon: icon(v),
      riseOnHover: true,
      title: `${v.zh}（${v.en}）`,
      alt: `${v.zh} village point`,
      keyboard: true
    });
    marker.on("add", () => {
      const el = marker.getElement();
      if (el) el.dataset.village = v.id;
    });
    marker.on("mouseover", (ev) => {
      if (!panel.hidden && active && active.id === v.id) return;
      showTip(v, ev.originalEvent);
    });
    marker.on("mousemove", (ev) => {
      tipPoint = { x: ev.originalEvent.clientX, y: ev.originalEvent.clientY };
      if (!tipRaf) tipRaf = requestAnimationFrame(() => { tipRaf = 0; placeTip(); });
    });
    marker.on("mouseout", hideTip);
    marker.on("click", () => { openPanel(v); });
    marker.addTo(group);

    L.marker([v.lat, v.lng], {
      pane: "t03VillageLabels",
      interactive: false,
      icon: L.divIcon({ className: "village-label", html: esc(shortName(v)), iconSize: null, iconAnchor: [0, -12] })
    }).addTo(labelGroup);
  }

  const syncLabels = () => {
    const want = map.getZoom() >= 13.4;
    if (want && !map.hasLayer(labelGroup)) labelGroup.addTo(map);
    else if (!want && map.hasLayer(labelGroup)) map.removeLayer(labelGroup);
  };
  map.on("zoomend", syncLabels);
  syncLabels();

  map.on("movestart zoomstart", hideTip);

  // A pin click must not also select a photograph underneath (map.js checks
  // this stamp before running its own hit test).
  map.getContainer().addEventListener("click", (ev) => {
    if (ev.target.closest(".village-pin")) window.__t03PinClick = Date.now();
  }, true);

  /* ------------------------------------------------------------------ *
   * Layer toggle in the Map Layers panel
   * ------------------------------------------------------------------ */

  $("zoom-villages")?.addEventListener("click", () => window.T03Villages.fit());

  const toggle = $("layer-villages");
  if (toggle) {
    toggle.addEventListener("change", () => {
      if (toggle.checked) { group.addTo(map); syncLabels(); }
      else {
        map.removeLayer(group);
        map.removeLayer(labelGroup);
        hideTip();
        closePanel();
      }
    });
  }

  window.T03Villages = {
    open: openPanel,
    openById(id) {
      const v = D.villages.find((x) => x.id === id);
      if (v) openPanel(v);
    },
    close: closePanel,
    fit() {
      const b = L.latLngBounds(D.villages.map((v) => [v.lat, v.lng]));
      if (b.isValid()) map.fitBounds(b, { padding: [60, 60], maxZoom: 16 });
    }
  };
})();
