/* House points — the numbered buildings drawn on the first page of each
   field-note document (T03D02 上嶺皮, T03D06 石榴埔, T03D08 莫家村,
   T03D10 龍井頭).

   Each marker carries the code as it was drawn.  Hovering shows the code,
   the household the transcript names, and the passages that mention it;
   clicking opens the transcript at that passage.  Labels are decluttered:
   they only appear from zoom 18.4 and only where they do not collide. */
(() => {
  "use strict";

  const D = window.T03HOUSES;
  const map = window.archiveMap;
  if (!D || !map || !window.L) {
    console.warn("house layer: missing T03HOUSES, map or Leaflet");
    return;
  }

  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const isNum = (c) => /^[0-9]+$/.test(c);
  const isLetter = (c) => /^[a-z]$/i.test(c);

  const DOT_Z = 17.2;    // markers appear
  const LAB_Z = 18.4;    // codes appear, decluttered
  const MAX_LABELS = 48;

  const labelText = (p) => {
    if (isNum(p.code) || isLetter(p.code)) return p.code;
    return p.label && p.label.length <= 4 ? p.label : p.code;
  };
  const titleText = (p) => {
    if (isNum(p.code)) return `${p.village} · ${p.code} 號`;
    if (isLetter(p.code)) return `${p.village} · 屋 ${p.code.toUpperCase()}`;
    return `${p.village} · ${p.label || p.code}`;
  };

  map.createPane("t03Houses");
  map.getPane("t03Houses").style.zIndex = 645;

  /* ------------------------------------------------------------------ *
   * Tooltip
   * ------------------------------------------------------------------ */

  const tip = $("house-tip");
  let tipPoint = null;
  let tipRaf = 0;

  function hitHtml(h, i) {
    const label = [h.file, h.page ? `第 ${h.page} 頁` : "", h.mark].filter(Boolean).join(" · ");
    return `<li class="ht-hit">
      <span class="ht-page">${esc(label)}${h.mapNote ? '<i class="ht-tag">圖上註記</i>' : ""}</span>
      <p>${esc(h.text)}</p></li>`;
  }

  function tipHtml(p) {
    const hits = p.hits.slice(0, 2);
    const more = p.hits.length - hits.length;
    const name = p.who || (p.label ? p.label : "");
    return `
      <div class="ht-head">
        <span class="ht-code">${esc(p.code)}</span>
        <div>
          <h4>${esc(titleText(p))}</h4>
          <p>${esc(p.doc)} 第 ${esc(D.villages[p.village]?.page || "1")} 頁手繪圖 · ${esc(p.kindLabel)}</p>
        </div>
      </div>
      ${name ? `<p class="ht-who">${esc(name)}</p>` : ""}
      ${hits.length
        ? `<ul class="ht-hits">${hits.map(hitHtml).join("")}</ul>
           <p class="ht-foot">點擊以${personFor(p) ? "屋主為中心看人際關係" : "閱讀田野筆記原文"}${more > 0 ? ` · 另有 ${more} 段` : ""}</p>`
        : `<p class="ht-empty">校對稿未見此編號的住戶記錄；位置依首頁手繪平面圖推估。</p>
           <p class="ht-foot">點擊開啟${esc(p.village)}村落資料</p>`}`;
  }

  function placeTip() {
    if (!tipPoint || tip.hidden) return;
    const gap = 16;
    const box = tip.getBoundingClientRect();
    let left = tipPoint.x + gap;
    let top = tipPoint.y - box.height * 0.4;
    if (left + box.width > window.innerWidth - 12) left = tipPoint.x - box.width - gap;
    top = Math.max(12, Math.min(top, window.innerHeight - box.height - 12));
    tip.style.left = `${Math.max(12, left)}px`;
    tip.style.top = `${top}px`;
  }

  function showTip(p, ev) {
    if (!tip) return;
    tip.innerHTML = tipHtml(p);
    tip.hidden = false;
    tipPoint = { x: ev.clientX, y: ev.clientY };
    placeTip();
  }

  function hideTip() {
    if (tip) tip.hidden = true;
    tipPoint = null;
  }

  /* ------------------------------------------------------------------ *
   * Markers
   * ------------------------------------------------------------------ */

  const group = L.layerGroup();
  let enabled = true;

  const points = D.points.map((p) => ({ p, marker: null, el: null, lab: null }));
  // D.villages[*].points are separate copies of D.points, so resolve the
  // householder when the markup is built rather than stamping the point.
  const personFor = (p) => window.T03People?.personOfHouse?.(p.id) || "";

  for (const item of points) {
    const p = item.p;
    const marker = L.marker([p.lat, p.lng], {
      pane: "t03Houses",
      riseOnHover: true,
      keyboard: false,
      title: titleText(p),
      alt: `${titleText(p)} house point`,
      icon: L.divIcon({
        className: `house-pin k-${p.kind}${p.hits.length ? " has-text" : ""}`,
        html: `<span class="hp-hit"></span><span class="hp-dot"></span><b class="hp-lab">${esc(labelText(p))}</b>`,
        iconSize: [1, 1],
        iconAnchor: [0, 0]
      })
    });

    marker.on("add", () => {
      item.el = marker.getElement();
      if (item.el) item.el.dataset.houseId = p.id;
    });
    marker.on("mouseover", (ev) => {
      showTip(p, ev.originalEvent);
      item.el?.classList.add("hot");
    });
    marker.on("mousemove", (ev) => {
      tipPoint = { x: ev.originalEvent.clientX, y: ev.originalEvent.clientY };
      if (!tipRaf) tipRaf = requestAnimationFrame(() => { tipRaf = 0; placeTip(); });
    });
    marker.on("mouseout", () => {
      hideTip();
      item.el?.classList.remove("hot");
    });
    marker.on("click", () => {
      window.__t03PinClick = Date.now();
      hideTip();
      const v = window.T03DATA?.villages.find((x) => x.noteName === p.village);
      if (personFor(p) && window.T03People) {
        // A house is read through its householder: open the village record and
        // put that owner at the centre of the relationship graph.
        if (v) window.T03Villages?.openById?.(v.id);
        window.T03People.focus(personFor(p), { scroll: true });
        return;
      }
      if (p.hits.length) window.T03Notes?.openIndex?.(p.hits[0].i);
      else if (v) window.T03Villages?.openById?.(v.id);
    });
    marker.addTo(group);
    item.marker = marker;
  }

  /* ------------------------------------------------------------------ *
   * Zoom gating + label decluttering
   * ------------------------------------------------------------------ */

  function textWidth(text) {
    let w = 0;
    for (const ch of text) w += /[\x00-\xff]/.test(ch) ? 5.4 : 9.2;
    return w;
  }

  function priority(item) {
    const p = item.p;
    let score = 0;
    if (p.hits.length) score += 6;
    if (p.who) score += 3;
    if (p.kind === "hall" || p.kind === "facility") score += 2;
    if (p.kind === "person") score += 2;
    return score;
  }

  function runLabels() {
    const z = map.getZoom();
    const on = z >= LAB_Z;
    const size = map.getSize();
    const dots = points.map((item) => map.latLngToContainerPoint([item.p.lat, item.p.lng]));
    const ordered = points.map((item, i) => i).sort((a, b) => priority(points[b]) - priority(points[a]));
    const boxes = [];
    const kept = new Set();

    if (on) {
      outer:
      for (const i of ordered) {
        if (kept.size >= MAX_LABELS) break;
        const dot = dots[i];
        if (!dot || dot.x < -40 || dot.y < -40 || dot.x > size.x + 40 || dot.y > size.y + 40) continue;
        const text = labelText(points[i].p);
        const w = textWidth(text) + 6;
        // Right of the dot first, then above and below: a row of houses drawn
        // 4–6 m apart can only be labelled by alternating rows.
        const spots = [
          { x0: dot.x + 6, y0: dot.y - 8, x1: dot.x + 6 + w, y1: dot.y + 6 },
          { x0: dot.x - w / 2, y0: dot.y - 20, x1: dot.x + w / 2, y1: dot.y - 7 },
          { x0: dot.x - w / 2, y0: dot.y + 7, x1: dot.x + w / 2, y1: dot.y + 20 }
        ];
        for (const box of spots) {
          if (box.x0 < 2 || box.y0 < 2 || box.x1 > size.x - 4 || box.y1 > size.y - 4) continue;
          let clash = false;
          for (const other of boxes) {
            if (box.x0 < other.x1 && box.x1 > other.x0 && box.y0 < other.y1 && box.y1 > other.y0) { clash = true; break; }
          }
          if (clash) continue;
          for (let j = 0; j < dots.length; j++) {
            if (j === i) continue;
            const d = dots[j];
            if (d.x > box.x0 - 2 && d.x < box.x1 + 2 && d.y > box.y0 - 1 && d.y < box.y1 + 1) { clash = true; break; }
          }
          if (clash) continue;
          boxes.push(box);
          kept.add(i);
          boxes[boxes.length - 1].spot = spots.indexOf(box);
          boxes[boxes.length - 1].i = i;
          break;
        }
      }
    }

    points.forEach((item, i) => {
      item.el?.classList.toggle("labelled", kept.has(i));
      const box = boxes.find((b) => b.i === i);
      if (item.el) item.el.dataset.lab = box ? box.spot : "";
    });
  }

  function syncVisibility() {
    const z = map.getZoom();
    const want = enabled && z >= DOT_Z;
    if (want && !map.hasLayer(group)) group.addTo(map);
    if (!want && map.hasLayer(group)) map.removeLayer(group);
    if (want) runLabels();
    else {
      hideTip();
      points.forEach((item) => item.el?.classList.remove("labelled"));
    }
  }

  map.on("zoomend", syncVisibility);
  map.on("moveend", () => { if (map.hasLayer(group)) runLabels(); });
  map.on("movestart zoomstart", hideTip);

  /* ------------------------------------------------------------------ *
   * Village panel block
   * ------------------------------------------------------------------ */

  function panelHtml(village) {
    const v = D.villages[village];
    if (!v) return "";
    const named = v.points.filter((p) => p.hits.length || p.who);
    const withText = v.points.filter((p) => p.hits.length).length;
    const rows = named.map((p) => {
      const name = p.who || p.label || "";
      return `<li class="vp-house-line"><button class="vp-house-row${p.hits.length ? " has-text" : ""}" type="button" data-house="${esc(p.id)}"${personFor(p) ? ` data-person="${esc(personFor(p))}"` : ""}>
        <b>${esc(p.code)}</b><span>${esc(name)}</span>
        <i>${p.hits.length ? `${p.hits.length} 段` : "圖上註記"}</i></button>${p.hits.length ? `<button class="vp-house-src" type="button" data-note-house="${esc(p.id)}" title="讀原文">文</button>` : ""}</li>`;
    }).join("");
    const chips = v.points.map((p) => `<button class="vp-house-chip${p.hits.length ? " has-text" : ""}${personFor(p) ? " has-person" : ""}" type="button"
        data-house="${esc(p.id)}"${personFor(p) ? ` data-person="${esc(personFor(p))}"` : ""} title="${esc(titleText(p))}${p.who ? " · " + esc(p.who) : ""}">${esc(p.code)}</button>`).join("");
    return `
      <h3>屋舍點 <small>${esc(v.doc)} 首頁手繪圖 · ${v.points.length} 個編號</small></h3>
      ${rows ? `<ul class="vp-house-list">${rows}</ul>` : ""}
      <div class="vp-house-grid">${chips}</div>
      <p class="vp-house-note">粗框＝筆記有對應記錄（${withText} 個），其餘只出現在手繪圖上。地圖需縮放至 18 級；按下方按鈕可直接移至本村編號。</p>
      <div class="vp-actions"><button class="ctl" type="button" data-house-act="show">在地圖上顯示屋舍點</button></div>`;
  }

  function findPoint(id) {
    return D.points.find((p) => p.id === id) || null;
  }

  function focusVillage(village, zoom = 19) {
    const v = D.villages[village];
    if (!v || !v.points.length) return;
    show();
    // Centre on the main cluster: 石榴埔 42/43 sit 250 m away in the 漢輝渡假屋
    // corner and would otherwise force the whole village down a zoom level.
    const lats = v.points.map((p) => p.lat).sort((a, b) => a - b);
    const lngs = v.points.map((p) => p.lng).sort((a, b) => a - b);
    const mid = [lats[lats.length >> 1], lngs[lngs.length >> 1]];
    const core = v.points.filter((p) => map.distance([p.lat, p.lng], mid) < 160);
    const b = L.latLngBounds((core.length ? core : v.points).map((p) => [p.lat, p.lng]));
    map.setView(b.getCenter(), zoom);
  }

  function pulse(id) {
    const item = points.find((x) => x.p.id === id);
    if (!item?.el) return;
    item.el.classList.add("hot");
    window.setTimeout(() => item.el?.classList.remove("hot"), 1400);
  }

  document.addEventListener("click", (ev) => {
    const src = ev.target.closest?.("[data-note-house]");
    if (src) {
      const p = findPoint(src.dataset.noteHouse);
      if (p?.hits.length) window.T03Notes?.openIndex?.(p.hits[0].i);
      return;
    }
    const chip = ev.target.closest?.("[data-house]");
    if (chip) {
      const p = findPoint(chip.dataset.house);
      if (!p) return;
      if (chip.dataset.person && window.T03People) {
        window.T03People.focus(chip.dataset.person, { scroll: true });
        return;
      }
      if (p.hits.length) window.T03Notes?.openIndex?.(p.hits[0].i);
      else {
        focusVillage(p.village, 19);
        pulse(p.id);
      }
      return;
    }
    const act = ev.target.closest?.('[data-house-act="show"]');
    if (act) {
      const title = document.querySelector("#village-panel .vp-title")?.textContent || "";
      const name = Object.keys(D.villages).find((k) => title.includes(k));
      if (name) focusVillage(name, 19);
    }
  });

  /* ------------------------------------------------------------------ *
   * Layer toggle
   * ------------------------------------------------------------------ */

  const toggle = $("layer-houses");
  if (toggle) {
    toggle.checked = true;
    toggle.addEventListener("change", () => {
      enabled = toggle.checked;
      syncVisibility();
    });
  }
  $("zoom-houses")?.addEventListener("click", () => {
    // Jump to the closest village that has house points, not to all four at
    // once: at the fitted extent the sketch codes would be invisible.
    const centre = map.getCenter();
    let best = null;
    let bestD = Infinity;
    for (const [name, v] of Object.entries(D.villages)) {
      if (!v.points.length) continue;
      const c = L.latLngBounds(v.points.map((p) => [p.lat, p.lng])).getCenter();
      const d = map.distance(centre, c);
      if (d < bestD) { bestD = d; best = name; }
    }
    if (best) focusVillage(best, 19);
  });

  const count = $("house-count");
  if (count) {
    const order = ["上嶺皮", "石榴埔", "莫家村", "龍井頭"];
    count.textContent = order
      .filter((k) => D.villages[k])
      .map((k) => `${k} ${D.villages[k].points.length}`)
      .join(" · ");
  }

  function show() {
    enabled = true;
    if (toggle) toggle.checked = true;
    syncVisibility();
  }
  function hide() {
    enabled = false;
    if (toggle) toggle.checked = false;
    syncVisibility();
  }

  syncVisibility();

  window.T03Houses = {
    show,
    hide,
    on: () => enabled,
    focusVillage,
    panelHtml,
    open(id) {
      const p = findPoint(id);
      if (!p) return;
      if (p.hits.length) window.T03Notes?.openIndex?.(p.hits[0].i);
      else {
        focusVillage(p.village, 19);
        pulse(id);
      }
    },
    count: D.points.length,
    at(village) {
      return D.points.filter((p) => p.village === village);
    }
  };
})();
