/* Interpersonal relationship graph for the T03 archive.

   score = 3 × (the two people name each other) + 1 × (activities / places
   they both talk about).  Data comes from people-data.js, built by
   build_people_graph.py from the proofed transcripts.

   Two surfaces share one renderer:
     · the village panel  — a compact graph centred on one villager
     · the people view    — the same graph, larger, with a reader, a roster
                            and the topic ring.
   Clicking any node re-centres the graph on that person, which is also how a
   house is read: its owner becomes the centre. */
(() => {
  "use strict";

  const D = window.T03PEOPLE;
  const N = window.T03NOTES;
  if (!D || !Array.isArray(D.persons)) {
    console.warn("T03PEOPLE missing: relationship graph not initialised");
    return;
  }

  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");

  const VILLAGES = ["上嶺皮", "下嶺皮", "黃家圍", "石榴埔", "莫家村", "石門甲", "龍井頭", "（村外）"];
  const COLOURS = {
    "上嶺皮": "#e8c56a",
    "下嶺皮": "#8fdc9e",
    "黃家圍": "#74cbe8",
    "石榴埔": "#f0a2a2",
    "莫家村": "#d9a2e8",
    "石門甲": "#f2d489",
    "龍井頭": "#6fdcc0",
    "（村外）": "#b9b2a4"
  };

  const P = new Map(D.persons.map((p) => [p.id, p]));
  const NAME = (id) => (P.get(id) || { name: id }).name;
  const VIL = (id) => (P.get(id) || {}).village || "";
  const COLOUR = (id) => COLOURS[VIL(id)] || "#9bb";

  /* person ↔ house point */
  const HOUSE = new Map();
  for (const p of D.persons) for (const h of p.house || []) HOUSE.set(h, p.id);

  /* ties, indexed both ways */
  const TIES = new Map();
  function addTie(a, b, tie) {
    if (!TIES.has(a)) TIES.set(a, []);
    TIES.get(a).push(tie);
  }
  for (const e of D.edges) {
    addTie(e.a, e.b, { to: e.b, w: e.w, ma: e.mab, mb: e.mba, shared: e.shared, same: e.same, kind: e.kind, ev: e.ev });
    addTie(e.b, e.a, { to: e.a, w: e.w, ma: e.mba, mb: e.mab, shared: e.shared, same: e.same, kind: e.kind, ev: e.ev });
  }
  for (const list of TIES.values()) list.sort((x, y) => y.w - x.w || x.to.localeCompare(y.to));

  const KIN = new Map();
  for (const k of D.kin || []) {
    if (!KIN.has(k.a)) KIN.set(k.a, []);
    if (!KIN.has(k.b)) KIN.set(k.b, []);
    KIN.get(k.a).push({ to: k.b, label: k.label });
    KIN.get(k.b).push({ to: k.a, label: k.label });
  }

  const tiesOf = (id) => TIES.get(id) || [];
  const kinOf = (id) => KIN.get(id) || [];
  const placesOf = (id) => (P.get(id) || {}).places || [];

  /* ------------------------------------------------------------------ *
   * Geography of a village panel: which village a notes name belongs to
   * ------------------------------------------------------------------ */

  const NOTE_VILLAGE = {};
  for (const [name, v] of Object.entries(N?.villages || {})) NOTE_VILLAGE[name] = name;

  function personsOfVillage(name) {
    return D.persons.filter((p) => p.village === name);
  }

  /* ------------------------------------------------------------------ *
   * Renderer
   * ------------------------------------------------------------------ */

  const NS = "http://www.w3.org/2000/svg";

  function shortRole(p) {
    return (p.role || "").split("·")[0].trim();
  }

  function labelAnchor(x) {
    if (x > 6) return "start";
    if (x < -6) return "end";
    return "middle";
  }

  /* One ego network.  opts.places adds the topic ring (full view only). */
  function ego(id, w, h, opts) {
    const p = P.get(id);
    if (!p) return "";
    let withPlaces = !!(opts && opts.places);
    const maxTies = (opts && opts.maxTies) || 7;
    const ties = tiesOf(id).slice(0, maxTies);
    const kin = kinOf(id).filter((k) => !ties.some((t) => t.to === k.to));
    const nodes = ties.map((t) => ({ id: t.to, tie: t }));
    for (const k of kin.slice(0, 3)) nodes.push({ id: k.to, kin: k.label });
    // nobody named and nobody related: show the topics instead of a blank ring
    if (!nodes.length) withPlaces = true;

    const cx = w / 2;
    const cy = h / 2 + 4;
    const R1 = Math.max(56, Math.min(w, h) * (withPlaces ? 0.27 : 0.36));
    const R2 = Math.min(w, h) * 0.46;

    const parts = [];
    const labelNodes = [];
    const kinNames = kinOf(id).map((k) => k.label);
    const plate = (opts && opts.bg) || "#faf5e7";

    parts.push(`<circle cx="${cx}" cy="${cy}" r="${R1 + 26}" fill="none" stroke="#9b462e" stroke-opacity=".13" stroke-dasharray="2 5"/>`);

    /* topic ring */
    if (withPlaces) {
      const places = placesOf(id).slice(0, 7);
      places.forEach((name, i) => {
        const a = -Math.PI / 2 + (i / Math.max(1, places.length)) * Math.PI * 2 + Math.PI / places.length;
        const x = cx + Math.cos(a) * R2;
        const y = cy + Math.sin(a) * R2;
        parts.push(`<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#cbbfa4" stroke-width=".8" stroke-dasharray="2 3" opacity=".55"/>`);
        parts.push(`<rect x="${(x - 3).toFixed(1)}" y="${(y - 3).toFixed(1)}" width="6" height="6" transform="rotate(45 ${x.toFixed(1)} ${y.toFixed(1)})" fill="#efe7d3" stroke="#a58a63" stroke-width=".9"/>`);
        const anchor = Math.cos(a) > 0.25 ? "start" : Math.cos(a) < -0.25 ? "end" : "middle";
        const dx = anchor === "start" ? 8 : anchor === "end" ? -8 : 0;
        const dy = Math.sin(a) > 0.4 ? 12 : Math.sin(a) < -0.4 ? -7 : 3;
        parts.push(`<text x="${(x + dx).toFixed(1)}" y="${(y + dy).toFixed(1)}" text-anchor="${anchor}" class="pp-topic">${esc(name)}</text>`);
      });
    }

    /* ties — edges first, then the centre plate, then the node dots, so the
       plate never covers a node. */
    const placed = nodes.map((n, i) => {
      const a = -Math.PI / 2 + (i / Math.max(1, nodes.length)) * Math.PI * 2;
      const r = n.kin ? R1 * 0.82 : R1;
      return { n, a, x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r };
    });

    for (const { n, a, x, y } of placed) {
      const t = n.tie;
      if (t) {
        const sw = 0.7 + Math.log2(1 + t.w) * 0.85;
        const dash = t.kind === "topic" ? ' stroke-dasharray="3 4"' : "";
        const op = t.kind === "topic" ? 0.42 : Math.min(0.9, 0.36 + t.w * 0.035);
        if (!t.same) {
          const mx = cx + Math.cos(a) * (R1 + 26);
          const my = cy + Math.sin(a) * (R1 + 26);
          parts.push(`<path d="M${cx} ${cy} Q${mx.toFixed(1)} ${my.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}" fill="none" stroke="#9b462e" stroke-width="${sw.toFixed(2)}" stroke-opacity="${op.toFixed(2)}"${dash || ' stroke-dasharray="6 3"'}/>`);
        } else {
          parts.push(`<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#9b462e" stroke-width="${sw.toFixed(2)}" stroke-opacity="${op.toFixed(2)}"${dash}/>`);
        }
      } else if (n.kin) {
        parts.push(`<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#b08a3e" stroke-width="1.1" stroke-dasharray="1.5 3" stroke-opacity=".85"/>`);
      }
    }

    parts.push(`<rect x="${cx - 48}" y="${cy + 25}" width="96" height="${kinNames.length ? 48 : 34}" rx="2" fill="${plate}" opacity=".92"/>`);

    for (const { n, a, x, y } of placed) {
      const q = P.get(n.id);
      if (!q) continue;
      const t = n.tie;
      const rad = t ? Math.min(9.5, 5 + Math.log2(1 + t.w) * 1.15) : 5.2;
      parts.push(`<g class="pp-node" data-pid="${esc(n.id)}" tabindex="0" role="button" aria-label="${esc(q.name)}">`);
      parts.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${rad.toFixed(1)}" fill="${COLOUR(n.id)}" stroke="#fff8e6" stroke-width="1.4"/>`);
      if (q.external) parts.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(rad + 3).toFixed(1)}" fill="none" stroke="#8d8478" stroke-width=".8" stroke-dasharray="2 2"/>`);
      parts.push(`<title>${esc(q.name)}｜${esc(q.village)} ${esc(shortRole(q))}${t ? `｜${t.w} 分（提及 ${t.ma + t.mb} 次・共事 ${t.shared.length} 項）` : n.kin ? `｜${n.kin}` : ""}</title>`);
      parts.push(`</g>`);
      const anchor = labelAnchor(Math.cos(a) * 100);
      const dx = anchor === "start" ? rad + 5 : anchor === "end" ? -(rad + 5) : 0;
      const dy = Math.sin(a) > 0.55 ? rad + 12 : Math.sin(a) < -0.55 ? -(rad + 6) : 4;
      labelNodes.push({ x: x + dx, y: y + dy, name: q.name, anchor, kin: !!n.kin, ext: q.external });
    }

    /* centre */
    parts.push(`<circle cx="${cx}" cy="${cy}" r="19" fill="#9b462e"/>`);
    parts.push(`<circle cx="${cx}" cy="${cy}" r="24" fill="none" stroke="#9b462e" stroke-opacity=".35"/>`);
    parts.push(`<text x="${cx}" y="${cy + 5}" text-anchor="middle" class="pp-centre-in">${esc(p.name.slice(0, 2))}</text>`);
    parts.push(`<text x="${cx}" y="${cy + 38}" text-anchor="middle" class="pp-centre-name">${esc(p.name)}</text>`);
    parts.push(`<text x="${cx}" y="${cy + 53}" text-anchor="middle" class="pp-centre-role">${esc(shortRole(p))}${p.age ? " · " + esc(p.age) + " 歲" : ""}</text>`);
    if (kinNames.length) {
      parts.push(`<text x="${cx}" y="${cy + 67}" text-anchor="middle" class="pp-centre-kin">${esc([...new Set(kinNames)].join("／"))}</text>`);
    }

    for (const l of labelNodes) {
      parts.push(`<text x="${l.x.toFixed(1)}" y="${l.y.toFixed(1)}" text-anchor="${l.anchor}" class="pp-node-name${l.ext ? " ext" : ""}${l.kin ? " kin" : ""}" pointer-events="none">${esc(l.name)}</text>`);
    }

    return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid meet" class="pp-svg">${parts.join("")}</svg>`;
  }

  /* ------------------------------------------------------------------ *
   * Village panel block
   * ------------------------------------------------------------------ */

  const active = new Map();   // village -> person id

  function panelPerson(village) {
    const list = personsOfVillage(village);
    const id = active.get(village);
    if (id) return list.find((p) => p.id === id) || list[0] || null;
    // open on the best-connected person, not on whoever happens to be first
    return list.slice().sort((a, b) => tiesOf(b.id).length - tiesOf(a.id).length || (b.asked ? 1 : 0) - (a.asked ? 1 : 0))[0] || null;
  }

  function breakdown(t) {
    const parts = [];
    if (t.ma + t.mb) parts.push(`${t.ma + t.mb} 次提及 × 3`);
    if (t.shared.length) parts.push(`${t.shared.length} 項共事 × 1`);
    return parts.join(" ＋ ");
  }

  function panelBlock(village) {
    const list = personsOfVillage(village);
    if (!list.length) return "";
    const p = panelPerson(village);
    const ties = tiesOf(p.id);
    const shownN = Math.min(6, ties.length);
    const houses = list.filter((x) => (x.house || []).length);
    const chips = list.map((x) => `<button class="vp-person-chip${x.id === p.id ? " on" : ""}${(x.house || []).length ? " has-house" : ""}" type="button"
        data-person="${esc(x.id)}" title="${esc(x.village)} · ${esc(x.role)}${(x.house || []).length ? " · 屋主" : ""}">${esc(x.name)}</button>`).join("");
    const rows = ties.slice(0, 5).map((t) => `<li><button type="button" data-person="${esc(t.to)}">
        <b>${esc(NAME(t.to))}</b><span>${t.w} 分</span>
        <i>${esc(breakdown(t))}${t.same ? "" : " · 跨村"}</i></button></li>`).join("");
    return `
      <h3>人際關係圖 <small>以村民為中心 · ${list.length} 人</small></h3>
      <p class="pp-intro">分數＝<b>3 × 互相提及次數</b> ＋ <b>1 × 共同提及的活動／地方</b>。點圓點換中心；虛線為同題連帶，點線為親屬（不計分）。</p>
      <div class="pp-figure" data-pp-village="${esc(village)}">${ego(p.id, 300, 236, { maxTies: 6 })}</div>
      <div class="pp-load"><span>以 ${esc(p.name)} 為中心</span><span>${ties.length ? `圖上 ${shownN} / 共 ${ties.length} 條` : "無點名連帶"}</span></div>
      ${rows ? `<ul class="pp-ties">${rows}</ul>` : `<p class="pp-empty">${esc(p.name)} 的訪問沒有點名其他村民，也沒有與他人共用六項以上主題；可看下方親屬與屋舍。</p>`}
      <div class="pp-chips">${chips}</div>
      <div class="pp-actions">
        <button class="ctl pp-open" type="button" data-pp-open="${esc(p.id)}">打開人際關係圖 →</button>
        ${p.own && p.own.length ? `<button class="ctl pp-read" type="button" data-pp-read="${esc(p.id)}">讀 ${esc(p.name)} 的筆記</button>` : ""}
      </div>
      ${houses.length ? `<p class="pp-house-note">${houses.length} 位有手繪圖編號的屋主（虛線圓點）：${houses.map((h) => esc(h.name)).join("、")}</p>` : ""}`;
  }

  /* ------------------------------------------------------------------ *
   * People view
   * ------------------------------------------------------------------ */

  const V = {
    sel: null,
    village: "",
    cross: true,
    topic: true,
    q: ""
  };

  function visibleTies(id) {
    return tiesOf(id).filter((t) => {
      if (!V.cross && !t.same) return false;
      if (!V.topic && t.kind === "topic") return false;
      return true;
    });
  }

  function paintBoard() {
    const p = P.get(V.sel);
    const svgHost = $("ppl-figure");
    if (!p || !svgHost) return;
    const ties = visibleTies(p.id);
    svgHost.innerHTML = ego(p.id, 760, 560, { places: true, maxTies: 8, bg: "#0b2a23" });
    $("ppl-stats").textContent = `${p.village} ｜ ${p.name} ｜ 圖上 ${Math.min(8, ties.length)} / 共 ${ties.length} 條連帶`;
    $("ppl-caption").textContent = `以 ${p.name} 為中心；外圈方形為其提及的活動／地方。`;
  }

  function paintReader() {
    const p = P.get(V.sel);
    const box = $("ppl-reader");
    if (!p || !box) return;
    const ties = tiesOf(p.id);
    const kin = kinOf(p.id);
    const rows = ties.map((t) => `<li><button type="button" data-person="${esc(t.to)}">
        <b>${esc(NAME(t.to))}</b><em>${esc(VIL(t.to))}${t.same ? "" : " · 跨村"}</em>
        <span>${t.w}</span><i>${esc(breakdown(t))}</i></button></li>`).join("");
    const own = (p.own || []).map((i) => N?.passages?.[i]).filter(Boolean);
    const named = (p.named || []).map((i) => N?.passages?.[i]).filter(Boolean);
    const quote = (q, label) => `<article class="pp-quote"><b>${esc(label)}</b>
        <blockquote>${esc((q.text || "").slice(0, 240))}${(q.text || "").length > 240 ? "…" : ""}</blockquote>
        <small>${esc(q.file)} 第 ${esc(q.page)} 頁 · ${esc(q.mark || "")}</small>
        <button type="button" class="pp-jump" data-note="${q.i}">在筆記中打開</button></article>`;
    box.innerHTML = `
      <div class="pp-card">
        <p class="pp-eyebrow">${esc(p.village)} · ${p.asked ? "受訪者" : p.external ? "關聯人物" : "被提及者"}</p>
        <h2>${esc(p.name)}</h2>
        <p class="pp-role">${esc(p.role)}${p.age ? ` · ${esc(p.age)} 歲` : ""}</p>
        <p class="pp-note">${esc(p.note)}</p>
        <p class="pp-formula">分數＝3 × 提及次數 ＋ 1 × 共同活動／地方</p>
      </div>
      <h3>連帶 <small>${ties.length} 條${kin.length ? ` · 親屬 ${kin.length} 位` : ""}</small></h3>
      ${rows ? `<ul class="pp-list">${rows}</ul>` : `<p class="pp-empty">此人在筆記中沒有被他人點名，也沒有共同六項以上的主題。</p>`}
      ${kin.length ? `<p class="pp-kin">親屬：${kin.map((k) => `${esc(NAME(k.to))}（${esc(k.label)}）`).join("、")}</p>` : ""}
      <h3>提及的活動／地方 <small>${placesOf(p.id).length} 項</small></h3>
      <div class="pp-places">${placesOf(p.id).map((x) => `<span>${esc(x)}</span>`).join("") || "<em>—</em>"}</div>
      ${own.length || named.length ? `<h3>原文 <small>${own.length ? "訪問段落" : "被提及段落"}</small></h3>` : ""}
      ${own.map((q) => quote(q, "其訪問")).join("")}
      ${named.slice(0, 2).map((q) => quote(q, "被提及")).join("")}
    `;
  }

  function paintRoster() {
    const box = $("ppl-roster");
    if (!box) return;
    const q = V.q.trim();
    const groups = VILLAGES.map((v) => ({
      v,
      list: D.persons.filter((p) => p.village === v && (!q || p.name.includes(q) || (p.role || "").includes(q)))
    })).filter((g) => g.list.length);
    box.innerHTML = groups.map((g) => `
      <p class="pp-group"><i style="background:${COLOURS[g.v]}"></i>${esc(g.v)}<span>${g.list.length}</span></p>
      ${g.list.map((p) => `<button type="button" class="pp-roster-row${p.id === V.sel ? " on" : ""}" data-person="${esc(p.id)}">
        <b>${esc(p.name)}</b><span>${tiesOf(p.id).length}</span><i>${esc(shortRole(p))}</i></button>`).join("")}
    `).join("");
  }

  function paint() {
    paintBoard();
    paintReader();
    paintRoster();
    const sel = $("ppl-village");
    if (sel) sel.value = V.village || "";
  }

  function select(id, opts) {
    if (!P.has(id)) return;
    V.sel = id;
    V.village = P.get(id).village;
    if ($("ppl-figure")) paint();
    if (opts && opts.scroll) {
      $("ppl-reader")?.scrollTo({ top: 0 });
      $("ppl-figure")?.scrollIntoView({ block: "nearest", behavior: reduced.matches ? "auto" : "smooth" });
    }
  }

  /* ------------------------------------------------------------------ *
   * Wiring — village panel
   * ------------------------------------------------------------------ */

  function focusInPanel(village, id, opts) {
    if (!P.has(id)) return;
    active.set(village, id);
    const host = document.querySelector(`.pp-figure[data-pp-village="${CSS.escape(village)}"]`);
    if (!host) return;
    host.innerHTML = ego(id, 300, 236, { maxTies: 6 });
    const p = P.get(id);
    const block = host.closest("#village-panel") || document;
    const load = block.querySelector(".pp-load");
    if (load) {
      load.firstElementChild.textContent = `以 ${p.name} 為中心`;
      const n = tiesOf(id).length;
      load.lastElementChild.textContent = n ? `圖上 ${Math.min(6, n)} / 共 ${n} 條` : "無點名連帶";
    }
    for (const b of block.querySelectorAll(".vp-person-chip")) {
      b.classList.toggle("on", b.dataset.person === id);
    }
    if (opts && opts.scroll) host.scrollIntoView({ block: "center", behavior: reduced.matches ? "auto" : "smooth" });
  }

  document.addEventListener("click", (ev) => {
    const node = ev.target.closest?.(".pp-figure .pp-node");
    if (node) {
      const village = node.closest("[data-pp-village]").dataset.ppVillage;
      focusInPanel(village, node.dataset.pid);
      return;
    }
    const chip = ev.target.closest?.(".vp-person-chip");
    if (chip) {
      const village = chip.closest("#village-panel")?.querySelector(".pp-figure")?.dataset.ppVillage;
      if (village) focusInPanel(village, chip.dataset.person);
      return;
    }
    const open = ev.target.closest?.("[data-pp-open]");
    if (open) { openView(open.dataset.ppOpen); return; }
    const read = ev.target.closest?.("[data-pp-read]");
    if (read) {
      const p = P.get(read.dataset.ppRead);
      if (p && p.own?.length) window.T03Notes?.openIndex?.(p.own[0]);
      return;
    }
  });

  /* ------------------------------------------------------------------ *
   * Wiring — people view
   * ------------------------------------------------------------------ */

  function openView(id) {
    setView(true);
    select(id || V.sel || D.persons[0].id);
  }

  function setView(on) {
    document.body.classList.toggle("view-people", on);
    for (const b of document.querySelectorAll("#view-tabs button")) {
      b.setAttribute("aria-pressed", String(on ? b.dataset.view === "people" : b.dataset.view === "map"));
    }
    $("archive-search").hidden = on;
    $("net-controls").hidden = true;
    $("ppl-controls").hidden = !on;
    $("village-panel").hidden = true;
    document.body.classList.remove("village-open");
    if (on) {
      if (!V.sel) V.sel = D.persons[0].id;
      paint();
      requestAnimationFrame(() => window.archiveMap?.invalidateSize({ pan: false }));
    }
  }

  // switching to the map or the word network clears this view
  for (const b of document.querySelectorAll("#view-tabs button")) {
    if (b.dataset.view === "people") {
      b.addEventListener("click", () => openView());
      continue;
    }
    b.addEventListener("click", () => {
      if (!document.body.classList.contains("view-people")) return;
      document.body.classList.remove("view-people");
      $("ppl-controls").hidden = true;
    });
  }

  document.addEventListener("click", (ev) => {
    if (!document.body.classList.contains("view-people")) return;
    const node = ev.target.closest?.("#ppl-figure .pp-node");
    if (node) { select(node.dataset.pid); return; }
    const row = ev.target.closest?.("#ppl-roster [data-person], #ppl-reader [data-person]");
    if (row) { select(row.dataset.person, { scroll: !!row.closest("#ppl-reader") }); return; }
    const jump = ev.target.closest?.("[data-note]");
    if (jump) window.T03Notes?.openIndex?.(Number(jump.dataset.note));
  });

  $("ppl-village")?.addEventListener("change", () => {
    const v = $("ppl-village").value;
    V.village = v;
    V.q = "";
    if ($("ppl-search")) $("ppl-search").value = "";
    const first = D.persons.find((p) => p.village === v);
    if (first) select(first.id);
  });
  $("ppl-topic")?.addEventListener("change", () => { V.topic = $("ppl-topic").checked; paint(); });
  $("ppl-cross")?.addEventListener("change", () => { V.cross = $("ppl-cross").checked; paint(); });
  $("ppl-search")?.addEventListener("input", () => { V.q = $("ppl-search").value; paintRoster(); });

  /* initial roster, so the sidebar is populated before the view opens */
  if ($("ppl-village")) {
    $("ppl-village").innerHTML = `<option value="">全部村落（${D.persons.length} 人）</option>` +
      VILLAGES.filter((v) => personsOfVillage(v).length).map((v) =>
        `<option value="${esc(v)}">${esc(v)} · ${personsOfVillage(v).length} 人</option>`).join("");
  }
  if ($("ppl-roster")) {
    V.sel = V.sel || D.persons[0].id;
    paintRoster();
  }

  window.T03People = {
    panelBlock,
    openView,
    select,
    focus(id, opts) {
      const p = P.get(id);
      if (!p) return;
      if ($("ppl-figure") && document.body.classList.contains("view-people")) select(id, opts);
      focusInPanel(p.village, id, opts);
    },
    personOfHouse(houseId) { return HOUSE.get(houseId) || null; },
    villageOf(name) { return personsOfVillage(name); },
    count: D.persons.length,
    edges: D.edges.length,
    view(on) { setView(on); }
  };
})();
