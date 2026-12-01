/* Field-note OCR search.
   Adds the village notebooks (T03田野筆記_分村斷詞) to the archive search and
   opens them in a reading panel that mirrors the village panel's chrome. */
(() => {
  "use strict";

  const N = window.T03NOTES;
  if (!N || !Array.isArray(N.passages)) return;

  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const norm = (v) => String(v ?? "").replace(/\s+/g, "").toLowerCase();

  const panel = $("notes-panel");
  const results = $("search-results");
  const countEl = $("result-count");
  const queryEl = $("search-query");
  let photoCountText = "";
  let state = null;

  const source = () => document.querySelector('input[name="src"]:checked')?.value || "";

  function photoTotal() {
    try {
      return JSON.parse(document.getElementById("archive-points").textContent).features.length;
    } catch (e) { return 0; }
  }
  const TOTAL_PHOTOS = photoTotal();

  function photoCountTextNow() {
    const diag = window.archiveSearchDiagnostics?.();
    if (!diag) return photoCountText;
    return `${diag.visible} / ${TOTAL_PHOTOS} 張相片`;
  }

  function pattern(q) {
    if (!q) return null;
    const body = [...q].map((ch) => ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("[\\s]*");
    return new RegExp(body, "gi");
  }

  function highlight(text, q) {
    const safe = esc(text);
    const re = pattern(q);
    if (!re) return safe;
    return safe.replace(re, (hit) => `<mark>${hit}</mark>`);
  }

  function snippet(text, q) {
    if (!q) return text.slice(0, 96);
    const flat = text.replace(/\s+/g, "");
    const at = norm(text).indexOf(q);
    if (at < 0) return text.slice(0, 96);
    // norm() drops whitespace, so map the normalised offset back roughly.
    let seen = 0, cut = 0;
    for (let i = 0; i < text.length; i++) {
      if (/\s/.test(text[i])) continue;
      if (seen >= Math.max(0, at - 34)) { cut = i; break; }
      seen++;
    }
    return (cut > 0 ? "…" : "") + text.slice(cut, cut + 110) + "…";
  }

  function selectedVillage() {
    const v = $("filter-village")?.value || "";
    if (!v) return null;
    return Object.keys(N.villages).find((name) => v.includes(name) || name.includes(v)) || null;
  }

  function matches(q) {
    const only = selectedVillage();
    const pool = only ? N.passages.filter((p) => p.v === only) : N.passages;
    if (!q) return [];
    return pool.filter((p) => norm(p.text).includes(q));
  }

  /* ------------------------------------------------------------------ *
   * Result list
   * ------------------------------------------------------------------ */

  function clearNotes() {
    results.querySelectorAll(".note-group-head, li.note-li").forEach((el) => el.remove());
    results.querySelectorAll("li").forEach((li) => { li.hidden = false; });
  }

  function render() {
    clearNotes();
    photoCountText = photoCountTextNow();
    const src = source();
    const q = norm(queryEl.value);
    const photoItems = [...results.querySelectorAll("li")].filter((li) => !li.classList.contains("note-li"));
    let notes = [];
    let heading = "";

    if (src !== "photo") {
      if (!q && src === "notes") {
        heading = `<span><b>田野筆記</b> · 分村索引</span><span>${Object.keys(N.villages).length} 村 · ${N.passages.length} 段</span>`;
        notes = Object.keys(N.villages).map((name) => {
          const v = N.villages[name];
          return `<button class="note-hit" type="button" data-village="${esc(name)}">
            <div class="nh-meta"><span>${esc(name)}</span><span>${v.passages} 段</span></div>
            <div class="nh-text">${esc(v.header.split("\n")[0] || "")}</div></button>`;
        });
      } else if (q) {
        const total = matches(q);
        const hits = total.slice(0, 40);
        if (hits.length) {
          heading = `<span><b>田野筆記</b> · 校對稿原文</span><span>${total.length} 段${total.length > hits.length ? ` · 顯示前 ${hits.length}` : ""}</span>`;
          notes = hits.map((p) => `<button class="note-hit" type="button" data-i="${p.i}">
            <div class="nh-meta"><span>${esc(p.v)} · ${esc(p.file)}</span><span>${p.page ? `第 ${esc(p.page)} 頁` : esc(p.mark)}</span></div>
            <div class="nh-text">${highlight(snippet(p.text, q), q)}</div></button>`);
        } else if (src === "notes") {
          heading = `<span><b>田野筆記</b></span><span>0 段</span>`;
        }
      }
    }

    if (src === "notes") photoItems.forEach((li) => { li.hidden = true; });

    if (heading) {
      const head = document.createElement("li");
      head.className = "note-group-head";
      head.innerHTML = heading;
      results.append(head);
      for (const html of notes) {
        const li = document.createElement("li");
        li.className = "note-li";
        li.innerHTML = html;
        results.append(li);
      }
    }

    // Count line: photographs from map.js, notebooks appended here.
    if (source() === "notes") {
      countEl.textContent = q
        ? `田野筆記 ${matches(q).length} 段符合「${queryEl.value.trim()}」`
        : `田野筆記 ${N.passages.length} 段，${Object.keys(N.villages).length} 個村落`;
    } else if (source() === "photo") {
      countEl.textContent = photoCountText;
    } else {
      const n = q ? matches(q).length : 0;
      countEl.textContent = photoCountText + (n ? ` · 田野筆記 ${n} 段` : "");
    }

    results.querySelectorAll(".note-hit").forEach((button) => {
      button.addEventListener("click", () => {
        if (button.dataset.village) {
          openVillage(button.dataset.village, queryEl.value);
          return;
        }
        const p = N.passages[Number(button.dataset.i)];
        if (p) openAt(p, norm(queryEl.value));
      });
    });
  }

  /* ------------------------------------------------------------------ *
   * Reading panel
   * ------------------------------------------------------------------ */

  function close() {
    if (!panel) return;
    panel.hidden = true;
    document.body.classList.remove("notes-open");
    state = null;
  }

  function passageHtml(p, q, i) {
    const label = [p.file, p.page ? `第 ${p.page} 頁` : "", p.mark].filter(Boolean).join(" · ");
    return `<p class="np-passage" data-i="${i}"><span class="np-page">${esc(label)}</span>${highlight(p.text, q)}</p>`;
  }

  function paint() {
    if (!state) return;
    const { list, idx, q, village } = state;
    const v = N.villages[village];
    const title = $("np-title");
    const sub = $("np-sub");
    const tools = $("np-tools");
    const body = $("np-body");

    title.textContent = `${village} · 田野筆記`;
    const total = N.passages.filter((x) => x.v === village).length;
    sub.textContent = `${v.file} · ${q
      ? `符合「${queryEl.value.trim()}」${list.length} 段`
      : total > list.length ? `共 ${total} 段 · 顯示前 ${list.length} 段` : `共 ${total} 段`}`;
    tools.innerHTML = `
      <button type="button" data-nav="prev" ${idx <= 0 ? "disabled" : ""}>← 上一段</button>
      <span>${idx + 1} / ${list.length}</span>
      <button type="button" data-nav="next" ${idx >= list.length - 1 ? "disabled" : ""}>下一段 →</button>
      <button type="button" data-nav="village">村落點 →</button>`;
    body.innerHTML = list.map((p, i) => passageHtml(p, q, i)).join("") +
      `<p class="np-foot">底本：${esc(v.file)}${v.recorders?.length ? `　記錄者：${esc(v.recorders.join("、"))}` : ""}（田野筆記校對稿）。簡繁、標點與校對符號依底本保留：「[?]」表字義存疑，「[□]」表無法辨認；引用前請核對原稿頁碼。</p>`;

    tools.querySelectorAll("[data-nav]").forEach((b) => {
      b.addEventListener("click", () => {
        const nav = b.dataset.nav;
        if (nav === "village") {
          const link = window.T03DATA?.villages.find((x) => x.noteName === village);
          if (link) window.T03Villages?.openById?.(link.id);
          return;
        }
        const next = idx + (nav === "next" ? 1 : -1);
        if (next < 0 || next >= list.length) return;
        state.idx = next;
        paint();
      });
    });

    const current = body.querySelector(`[data-i="${idx}"]`);
    if (current) {
      body.querySelectorAll(".np-passage.current").forEach((el) => el.classList.remove("current"));
      current.classList.add("current");
      current.scrollIntoView({ block: "center" });
    }
  }

  function openAt(p, q) {
    if (!panel) return;
    const all = N.passages.filter((x) => x.v === p.v);
    let list = q ? all.filter((x) => norm(x.text).includes(q)) : all;
    if (!list.length) list = [p];
    let idx = list.findIndex((x) => x.i === p.i);
    // A passage reached from a house point may sit outside the cap below.
    if (idx < 0) { list = [p, ...list]; idx = 0; }
    state = { list: list.slice(0, 40), idx, q, village: p.v };
    window.T03Villages?.close?.();
    window.T03Archive?.closeRecord?.();
    panel.innerHTML = `
      <div class="np-head">
        <div><p class="np-eyebrow">FIELD NOTE · OCR</p><h2 class="np-title" id="np-title"></h2><p class="np-sub" id="np-sub"></p></div>
        <button class="np-close" type="button" aria-label="關閉田野筆記">&#10005;</button>
      </div>
      <div class="np-tools" id="np-tools"></div>
      <div class="np-body" id="np-body"></div>`;
    panel.querySelector(".np-close").addEventListener("click", close);
    panel.hidden = false;
    document.body.classList.add("notes-open");
    paint();
  }

  function openVillage(village, q) {
    const all = N.passages.filter((x) => x.v === village);
    if (!all.length) return;
    const qq = norm(q);
    const hit = qq ? all.find((x) => norm(x.text).includes(qq)) : null;
    openAt(hit || all[0], qq);
  }

  /* ------------------------------------------------------------------ *
   * Wiring
   * ------------------------------------------------------------------ */

  document.addEventListener("t03:photos-searched", () => {
    photoCountText = photoCountTextNow();
    render();
  });

  document.querySelectorAll('input[name="src"]').forEach((radio) => {
    radio.addEventListener("change", () => {
      render();
    });
  });

  $("filter-village")?.addEventListener("change", () => window.setTimeout(render, 0));

  $("search-reset")?.addEventListener("click", () => {
    const all = document.querySelector('input[name="src"][value=""]');
    if (all) all.checked = true;
    window.setTimeout(render, 0);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && panel && !panel.hidden) close();
  });

  // The village filter is shared with the photo search; add the ten notebook
  // villages so the same control scopes both corpora.
  const villageSelect = $("filter-village");
  if (villageSelect) {
    const present = new Set([...villageSelect.options].map((o) => o.value));
    for (const name of Object.keys(N.villages)) {
      if (present.has(name)) continue;
      const option = document.createElement("option");
      option.value = name;
      option.textContent = name;
      villageSelect.append(option);
    }
  }

  window.T03Notes = {
    openVillage,
    close,
    openAt,
    openIndex(i) {
      const p = N.passages[Number(i)];
      if (p) openAt(p, "");
    },
    count: N.passages.length
  };

  // map.js renders its first result list during its own init; wait a beat so
  // the note section lands after it.
  window.setTimeout(render, 60);
})();
