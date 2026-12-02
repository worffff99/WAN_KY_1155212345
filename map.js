/* Leaflet migration of the supplied archive. No OnlyMap runtime is used. */
(() => {
  "use strict";
  const status = document.getElementById("map-status");
  const errors = document.getElementById("map-errors");
  const report = (message, error) => {
    console.error(message, error || "");
    errors.hidden = false;
    const line = document.createElement("div");
    line.textContent = message + (error ? ": " + error.message : "");
    errors.append(line);
  };
  if (!window.L) { report("Leaflet could not load. Check the CDN request and your internet connection."); return; }
  let featureData;
  try {
    featureData = JSON.parse(document.getElementById("archive-points").textContent);
    if (!Array.isArray(featureData.features)) throw new Error("Expected a GeoJSON FeatureCollection");
    if (featureData.features.some(f => f.geometry?.type !== "Point" || !Array.isArray(f.geometry.coordinates) || f.geometry.coordinates.length < 2 || !f.geometry.coordinates.slice(0,2).every(Number.isFinite))) throw new Error("Invalid point coordinates");
  } catch(error) { report("Archive data could not be loaded",error); return; }
  let visibleFeatures = featureData.features;

  const mapNode = document.getElementById("map");
  const map = L.map(mapNode, { zoomControl: false }).setView([22.2545,113.9405],11.18);
  L.control.zoom({ position: "bottomleft" }).addTo(map);
  L.control.scale({ position: "bottomleft", imperial: false }).addTo(map);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    // One extra level: the house points drawn on the field-note sketches sit a
    // few metres apart and need z20 to separate.  z19 tiles are overzoomed.
    maxZoom: 20,
    maxNativeZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
  }).addTo(map);
  map.createPane("archivePoints");
  map.getPane("archivePoints").style.zIndex = 620;
  map.createPane("archiveLabels");
  map.getPane("archiveLabels").style.zIndex = 630;
  map.getPane("archiveLabels").style.pointerEvents = "none";
  const colours = { architecture:"#a6cee3", cemetery:"#d1d86d", "home altar":"#b2df8a", landscape:"#e3a6e1", shrine:"#e3caa6", village:"#7793ce" };
  const safe = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const pointGroup = L.geoJSON(featureData, {
    pane: "archivePoints",
    pointToLayer: (feature, latlng) => L.circleMarker(latlng, {
      pane:"archivePoints", radius:4.5, weight:1, color:"#232323", fillOpacity:1,
      fillColor:colours[feature.properties.photo_subject] || "#d45aab"
    })
  }).addTo(map);
  // The B05 photo layer is revealed by a village point (藍輋 / 稔園), not at
  // load: the archive opens on the villages, photographs come second.
  map.removeLayer(pointGroup);

  function photosOn() { return map.hasLayer(pointGroup); }
  function showPhotos() {
    if (!map.hasLayer(pointGroup)) pointGroup.addTo(map);
    document.body.classList.add("photos-on");
    updateLabels();
    const box = $("layer-photos");
    if (box) { box.disabled = false; box.checked = true; }
  }
  function hidePhotos() {
    if (map.hasLayer(pointGroup)) map.removeLayer(pointGroup);
    document.body.classList.remove("photos-on");
    if (map.hasLayer(labels)) map.removeLayer(labels);
    const box = $("layer-photos");
    if (box && box.checked) box.checked = false;
    hidePhotoTip();
  }

  const labels = L.layerGroup();
  const addLabel = (feature) => {
    const [lng,lat] = feature.geometry.coordinates;
    L.marker([lat,lng], { pane:"archiveLabels", interactive:false,
      icon:L.divIcon({ className:"archive-label", html:safe(feature.properties.place_name || ""), iconSize:null, iconAnchor:[0,16] })
    }).addTo(labels);
  };
  const labelKeys = new Set();
  for (const feature of featureData.features) {
    const key = `${feature.properties.place_name}|${feature.geometry.coordinates.join(",")}`;
    if (labelKeys.has(key)) continue;
    labelKeys.add(key);
    addLabel(feature);
  }
  const updateLabels = () => {
    if (map.getZoom() >= 18.5) { if (!map.hasLayer(labels)) labels.addTo(map); }
    else if (map.hasLayer(labels)) map.removeLayer(labels);
  };
  map.on("zoomend", updateLabels);
  const projectedFeatures = () => visibleFeatures.map(feature => {
    const [lng,lat] = feature.geometry.coordinates;
    return { feature, pixel:map.latLngToContainerPoint([lat,lng]) };
  });
  // Adapter retains the supplied hover, metadata and selected-marker interface.
  const mapEl = {
    getBoundingClientRect: () => mapNode.getBoundingClientRect(),
    addEventListener: (...args) => mapNode.addEventListener(...args),
    project: ([lng,lat]) => {
      const p = map.latLngToContainerPoint([lat,lng]);
      const r = mapNode.getBoundingClientRect();
      return [p.x+r.left,p.y+r.top];
    },
    pickAt: ([x,y], { radius=10 }={}) => {
      let nearest = null, distance = radius * radius;
      for (const item of projectedFeatures()) {
        const d = (item.pixel.x-x)**2 + (item.pixel.y-y)**2;
        if (d <= distance) { distance=d; nearest=item.feature; }
      }
      return nearest ? { layerId:"B05_sheet_3c4d874a_b942_4d3a_a0b6_94ff73568ed8", object:nearest } : null;
    }
  };
  window.archiveMap = map;
      // Layer ids exactly as exported from QGIS2WebMap.
      const POINTS = "B05_sheet_3c4d874a_b942_4d3a_a0b6_94ff73568ed8";

      // All spatial/topographic imagery managed by the Map Layers panel.
      // Order is the fixed stacking order (bottom to top, as exported);
      // labels are display names only — source files and ids are unchanged.
      const IMAGERY = [
        { id: "T1200_190SE_D_196801_modified_22cd3a28_97da_4b43_9a88_708e829d66c5", label: "190se_d_1968/01" },
        { id: "T1200_207NE_B_196802_modified_03bddc70_106b_45e1_8e3e_c5ef396adb34", label: "207ne_b_1968/02" },
        { id: "T1200_190SE_A_196801", label: "190se_a_1968" },
        { id: "T1200_190SE_B_196801", label: "190se_b_1968" },
        { id: "T1200_191SW_A_196802", label: "191sw_a_1968" },
        { id: "T1200_191SW_C_196802", label: "191sw_c_1968" },
        { id: "T1200_190SE_D_197812_modified_4ceb8c13_093f_4108_86c5_91a707ad402d", label: "190se_d_1978/12" },
        { id: "T1200_207NE_B_197807_modified_32265cf2_66bb_40a3_b678_0b08c510cfad", label: "207ne_b_1978/07" },
        { id: "T1200_190SE_B_197812", label: "190se_b_1978" },
        { id: "T1200_191SW_A_197809", label: "191sw_a_1978" },
        { id: "T1200_191SW_C_197811", label: "191sw_c_1978" },
        { id: "HP1C_09SE13A_198704_modified_6b95ddb4_348f_49ba_8944_0f3be54c6dd5", label: "09se13a_1987/04" },
        { id: "HP1C_09SE13A_199805_modified_c9110147_e67c_439f_8902_0d509720c0b7", label: "09se13a_1998/05" },
        { id: "HP1C_09SE13A_200803_modified_e43825a2_0ba4_43d2_9692_35abd8dc42e8", label: "09se13a_2008/03" },
        { id: "HP1C_09SE13C_198709_modified_8e0f284f_90e1_44c1_bbc5_c9f937528cc8", label: "09se13c_1987/09" },
        { id: "HP1C_09SE13C_199910_modified_8bce7e8d_9809_4fbd_9e06_7fa580a74597", label: "09se13c_1999/10" },
        { id: "HP1C_09SE13C_200801_modified_367a29c2_5cde_49c2_9229_2146827a1922", label: "09se13c_2008/01" },
        { id: "HP1C_09SE07B_199905", label: "09se07b_1998" },
        { id: "HP1C_09SE13B_199805", label: "09se13b_1998" },
        { id: "HP1C_09SE08D_199806", label: "09se08d_1998" },
        { id: "HP1C_09SE08B_199806", label: "09se08b_1998" },
        { id: "HP1C_09SE07B_200802", label: "09se07b_2008" },
        { id: "HP1C_09SE13B_200809", label: "09se13b_2008" },
        { id: "HP1C_09SE08D_200809", label: "09se08d_2008" },
        { id: "HP1C_09SE08B_200809", label: "09se08b_2008" },
        { id: "9SE_A_2026", label: "9-SE-A_2026" },
        { id: "9SE_B_2026", label: "9-SE-B_2026" },
        { id: "9SE_C_2026", label: "9-SE-C_2026" },
        { id: "9SE_D_2026", label: "9-SE-D_2026" }
      ];

      // Timeline: five discrete positions. Each position is a group of sheets
      // shown together (the 2026 position uses the two 9-SE sheets that
      // replaced the broken layer0 topographic file).
      const PERIODS = [
        {
          label: "1968",
          layers: [
            "T1200_190SE_D_196801_modified_22cd3a28_97da_4b43_9a88_708e829d66c5",
            "T1200_207NE_B_196802_modified_03bddc70_106b_45e1_8e3e_c5ef396adb34",
            "T1200_190SE_A_196801",
            "T1200_190SE_B_196801",
            "T1200_191SW_A_196802",
            "T1200_191SW_C_196802"
          ],
          sheets: "190SE_A / 190SE_B / 190SE_D / 191SW_A / 191SW_C / 207NE_B"
        },
        {
          label: "1978",
          layers: [
            "T1200_190SE_D_197812_modified_4ceb8c13_093f_4108_86c5_91a707ad402d",
            "T1200_207NE_B_197807_modified_32265cf2_66bb_40a3_b678_0b08c510cfad",
            "T1200_190SE_B_197812",
            "T1200_191SW_A_197809",
            "T1200_191SW_C_197811"
          ],
          sheets: "190SE_B / 190SE_D / 191SW_A / 191SW_C / 207NE_B"
        },
        {
          label: "1998\u20131999",
          layers: [
            "HP1C_09SE13A_199805_modified_c9110147_e67c_439f_8902_0d509720c0b7",
            "HP1C_09SE13C_199910_modified_8bce7e8d_9809_4fbd_9e06_7fa580a74597",
            "HP1C_09SE07B_199905",
            "HP1C_09SE13B_199805",
            "HP1C_09SE08D_199806",
            "HP1C_09SE08B_199806"
          ],
          sheets: "09SE07B / 09SE08B / 09SE08D / 09SE13A / 09SE13B / 09SE13C"
        },
        {
          label: "2008",
          layers: [
            "HP1C_09SE13A_200803_modified_e43825a2_0ba4_43d2_9692_35abd8dc42e8",
            "HP1C_09SE13C_200801_modified_367a29c2_5cde_49c2_9229_2146827a1922",
            "HP1C_09SE07B_200802",
            "HP1C_09SE13B_200809",
            "HP1C_09SE08D_200809",
            "HP1C_09SE08B_200809"
          ],
          sheets: "09SE07B / 09SE08B / 09SE08D / 09SE13A / 09SE13B / 09SE13C"
        },
        {
          label: "2026",
          layers: [
            "9SE_A_2026",
            "9SE_B_2026",
            "9SE_C_2026",
            "9SE_D_2026"
          ],
          sheets: "iB5000 9-SE-A / B / C / D (2026 Digital Topographic Map)"
        }
      ];

      // Fields rendered in the hover card and the record panel. Working
      // columns (photo no., box, file name, source, film keycode, handler,
      // sorting date, photograph path, …) are deliberately not displayed.
      const FIELDS = [
        ["photo_subject", "類型"],
        ["place_name", "地點"],
        ["photographer", "記錄者"],
        ["photographer_latitude", "緯度"],
        ["photographer_longitude", "經度"],
        ["location_precision", "位置精確度"],
        ["location_note", "地點註記"]
      ];
      const SUBJECT_ZH = {
        architecture: "建築", cemetery: "墓葬", "home altar": "家宅神位",
        landscape: "地景", shrine: "神位", village: "村落"
      };
      const subjectZh = (value) => SUBJECT_ZH[value] || value || "未分類";

      // Capture dates are combined into a single "Date" row: one value when
      // start and end are the same day, otherwise "start - end".
      const DATE_KEYS = ["capture_date_start", "capture_date_end"];

      const dateText = (props) => {
        const start = hasValue(props.capture_date_start) ? String(props.capture_date_start).trim() : "";
        const end = hasValue(props.capture_date_end) ? String(props.capture_date_end).trim() : "";
        if (start && end && start === end) return start;
        if (start && end) return `${start} - ${end}`;
        return start || end;
      };

      // Ordered display rows for a record: the combined date first, then the
      // remaining whitelisted fields that actually have a value.
      const displayRows = (props) => {
        const rows = [];
        const date = dateText(props);
        if (date) rows.push(["capture_date", "拍攝日期", date]);
        const PRECISION = { "Approximate": "約略", "Village-level": "村落範圍", "Exact": "準確" };
        for (const [key, label] of FIELDS) {
          if (!hasValue(props[key])) continue;
          let value = props[key];
          if (key === "photo_subject") value = subjectZh(value);
          if (key === "location_precision") value = PRECISION[String(value).trim()] || value;
          rows.push([key, label, value]);
        }
        return rows;
      };

      // Hard rule for every popup surface (hover card + record panel): a data
      // column is shown only via displayRows() above. Any other column — in
      // particular raw working columns whose name contains an underscore,
      // such as "cleaning_note" — is stripped before rendering, so it can
      // never appear even if new columns are added to the data. A few
      // internal keys stay available because the interface itself needs them
      // (the photo image, the record title, the combined date).
      const INTERNAL_KEYS = ["file_name", "capture_date_start", "capture_date_end"];
      const APPROVED_KEYS = new Set(FIELDS.map(([key]) => key).concat(INTERNAL_KEYS));
      const isInternalColumn = (key) =>
        typeof key === "string" && key.includes("_") && !APPROVED_KEYS.has(key);
      const publicProps = (props) => {
        const clean = {};
        for (const [key, value] of Object.entries(props || {})) {
          if (!isInternalColumn(key)) clean[key] = value;
        }
        return clean;
      };

      const SUBJECT_COLOURS = {
        architecture: "#a6cee3",
        cemetery: "#d1d86d",
        "home altar": "#b2df8a",
        landscape: "#e3a6e1",
        shrine: "#e3caa6",
        village: "#7793ce"
      };

      const $ = (id) => document.getElementById(id);


      const state = {
        // "timeline" | "compare" | null (mutually exclusive)
        mode: null,
        period: 0,
        tlOpacity: 1,
        // per-layer Compare state, independent of Timeline opacity:
        // id -> { on: boolean, opacity: 0..1 }
        compare: new Map(IMAGERY.map(({ id }) => [id, { on: false, opacity: 1 }])),
        panelOpen: false,
        selected: null
      };

      /* ---------------- layer control ---------------- */


      // Browser display uses lossless PNG copies of the GeoTIFFs.  A <img> can
      // be opened from file://, whereas fetch() of a local .tif is blocked by
      // the browser; imageOverlay also avoids decoding 13k-pixel TIFFs in JS.
      // The original .tif files are kept in the repository for QGIS.
      const SOURCES = {
  "T1200_190SE_D_196801_modified_22cd3a28_97da_4b43_9a88_708e829d66c5": {
    file:"imagery/layer-1.png", bounds:[[22.2751686,113.9214780],[22.2833262,113.9330103]] },
  "T1200_207NE_B_196802_modified_03bddc70_106b_45e1_8e3e_c5ef396adb34": {
    file:"imagery/layer-2.png", bounds:[[22.2679233,113.9219366],[22.2760550,113.9327829]] },
  "T1200_190SE_A_196801": {
    file:"imagery/layer-13-190SE_A.png", bounds:[[22.2822507,113.9106568],[22.2903987,113.9224730]] },
  "T1200_190SE_B_196801": {
    file:"imagery/layer-14-190SE_B.png", bounds:[[22.2823635,113.9211998],[22.2905117,113.9330649]] },
  "T1200_191SW_A_196802": {
    file:"imagery/layer-16-191SW_A.png", bounds:[[22.2823954,113.9318426],[22.2905407,113.9437122]] },
  "T1200_191SW_C_196802": {
    file:"imagery/layer-17-191SW_C.png", bounds:[[22.2751566,113.9318603],[22.2833019,113.9437232]] },
  "T1200_190SE_D_197812_modified_4ceb8c13_093f_4108_86c5_91a707ad402d": {
    file:"imagery/layer-3.png", bounds:[[22.2751519,113.9214017],[22.2833684,113.9330982]] },
  "T1200_207NE_B_197807_modified_32265cf2_66bb_40a3_b678_0b08c510cfad": {
    file:"imagery/layer-4.png", bounds:[[22.2678474,113.9215346],[22.2762515,113.9329118]] },
  "T1200_190SE_B_197812": {
    file:"imagery/layer-18-190SE_B-1978.png", bounds:[[22.2823109,113.9213676],[22.2905652,113.9329430]] },
  "T1200_191SW_A_197809": {
    file:"imagery/layer-19-191SW_A-1978.png", bounds:[[22.2823860,113.9319101],[22.2905327,113.9436249]] },
  "T1200_191SW_C_197811": {
    file:"imagery/layer-20-191SW_C-1978.png", bounds:[[22.2751046,113.9320941],[22.2833500,113.9436938]] },
  "HP1C_09SE13A_198704_modified_6b95ddb4_348f_49ba_8944_0f3be54c6dd5": {
    file:"imagery/layer-5.png", bounds:[[22.2727123,113.9264193],[22.2794307,113.9345394]] },
  "HP1C_09SE13A_199805_modified_c9110147_e67c_439f_8902_0d509720c0b7": {
    file:"imagery/layer-6.png", bounds:[[22.2728181,113.9264256],[22.2795484,113.9345659]] },
  "HP1C_09SE13A_200803_modified_e43825a2_0ba4_43d2_9692_35abd8dc42e8": {
    file:"imagery/layer-7.png", bounds:[[22.2727877,113.9264727],[22.2794987,113.9345021]] },
  "HP1C_09SE13C_198709_modified_8e0f284f_90e1_44c1_bbc5_c9f937528cc8": {
    file:"imagery/layer-8.png", bounds:[[22.2672377,113.9264284],[22.2740678,113.9345221]] },
  "HP1C_09SE13C_199910_modified_8bce7e8d_9809_4fbd_9e06_7fa580a74597": {
    file:"imagery/layer-9.png", bounds:[[22.2673013,113.9264362],[22.2740964,113.9345620]] },
  "HP1C_09SE13C_200801_modified_367a29c2_5cde_49c2_9229_2146827a1922": {
    file:"imagery/layer-10.png", bounds:[[22.2673372,113.9265036],[22.2741174,113.9344966]] },
  "HP1C_09SE07B_199905": {
    file:"imagery/layer-21-09SE07B-1998.png", bounds:[[22.2835795,113.9191706],[22.2903646,113.9272123]] },
  "HP1C_09SE13B_199805": {
    file:"imagery/layer-22-09SE13B-1998.png", bounds:[[22.2728016,113.9336947],[22.2795865,113.9418339]] },
  "HP1C_09SE08D_199806": {
    file:"imagery/layer-23-09SE08D-1998.png", bounds:[[22.2782196,113.9336857],[22.2850047,113.9418254]] },
  "HP1C_09SE08B_199806": {
    file:"imagery/layer-24-09SE08B-1998.png", bounds:[[22.2836376,113.9336762],[22.2904223,113.9418154]] },
  "HP1C_09SE07B_200802": {
    file:"imagery/layer-25-09SE07B-2008.png", bounds:[[22.2835795,113.9191706],[22.2903610,113.9272086]] },
  "HP1C_09SE13B_200809": {
    file:"imagery/layer-26-09SE13B-2008.png", bounds:[[22.2727652,113.9337442],[22.2795462,113.9417826]] },
  "HP1C_09SE08D_200809": {
    file:"imagery/layer-27-09SE08D-2008.png", bounds:[[22.2781837,113.9337350],[22.2849643,113.9417734]] },
  "HP1C_09SE08B_200809": {
    file:"imagery/layer-28-09SE08B-2008.png", bounds:[[22.2836020,113.9337256],[22.2903827,113.9417644]] },
  "9SE_A_2026": {
    file:"imagery/layer-29-9SE-A-2026.png", bounds:[[22.2736099,113.8977448],[22.3007600,113.9340832]] },
  "9SE_B_2026": {
    file:"imagery/layer-30-9SE-B-2026.png", bounds:[[22.2736683,113.9341300],[22.3008103,113.9704755]] },
  "9SE_C_2026": {
    file:"imagery/layer-31-9SE-C-2026.png", bounds:[[22.2465182,113.8977985],[22.2736683,113.9341300]] },
  "9SE_D_2026": {
    file:"imagery/layer-32-9SE-D-2026.png", bounds:[[22.2465766,113.9341767],[22.2737186,113.9705152]] }
};
      const desired = new Map();
      const overlays = new Map();
      const loadingNames = new Set();
      function showLoading() {
        status.hidden = !loadingNames.size;
        status.textContent = loadingNames.size ? "Loading imagery: " + [...loadingNames].join(", ") : "";
      }
      function ensureOverlay(id) {
        if (overlays.has(id)) return overlays.get(id);
        const entry = IMAGERY.find(item => item.id === id);
        const source = SOURCES[id];
        const index = IMAGERY.findIndex(item => item.id === id);
        const paneName = "imagery-" + index;
        if (!map.getPane(paneName)) map.createPane(paneName);
        map.getPane(paneName).style.zIndex = String(300 + index);
        map.getPane(paneName).style.pointerEvents = "none";
        const layer = L.imageOverlay(new URL(source.file, document.baseURI).href, source.bounds, {
          pane:paneName, opacity:desired.get(id)?.opacity ?? 1,
          interactive:false, alt:entry.label
        });
        let settled = false;
        const done = () => {
          if (settled) return;
          settled = true;
          loadingNames.delete(entry.label);
          showLoading();
        };
        layer.once("load", done);
        layer.once("error", () => {
          done();
          report("Could not display " + entry.label, new Error("image could not be loaded"));
          if (map.hasLayer(layer)) map.removeLayer(layer);
          overlays.delete(id);
        });
        loadingNames.add(entry.label);
        showLoading();
        overlays.set(id, layer);
        const current = desired.get(id);
        if (current?.on) { layer.setOpacity(current.opacity); layer.addTo(map); }
        return layer;
      }
      const setVisible = (id, on) => {
        const current = desired.get(id) || { on:false, opacity:1 };
        current.on=on; desired.set(id,current);
        const layer=overlays.get(id);
        if (!on) { if (layer && map.hasLayer(layer)) map.removeLayer(layer); }
        else if (layer) { layer.setOpacity(current.opacity); if (!map.hasLayer(layer)) layer.addTo(map); }
        else ensureOverlay(id);
      };
      const setOpacity = (id, value) => {
        const current=desired.get(id) || { on:false, opacity:1 };
        current.opacity=value; desired.set(id,current);
        overlays.get(id)?.setOpacity(value);
      };
      const applyLayers = () => {
        const active=new Set(state.mode === "timeline" ? PERIODS[state.period].layers : []);
        for (const {id} of IMAGERY) {
          const saved=state.compare.get(id);
          const on=state.mode === "timeline" ? active.has(id) : state.mode === "compare" && !!saved.on;
          setOpacity(id,state.mode === "timeline" ? state.tlOpacity : saved.opacity);
          setVisible(id,!!on);
        }
      };
      /* ---------------- credits ---------------- */

      const creditSlot = () => document.querySelector(".leaflet-control-attribution");

      const measureCredit = () => {
        const slot = creditSlot();
        const h = slot ? Math.ceil(slot.getBoundingClientRect().height) : 0;
        document.documentElement.style.setProperty("--credit-h", `${h + 22}px`);
      };

      /* ---------------- Map Layers panel ---------------- */

      const panel = $("panel-layers");
      const btnLayers = $("btn-layers");

      // Opening/closing the panel never changes layers, mode state, opacity,
      // or the camera — it only shows or hides the controls themselves.
      const setPanelOpen = (open) => {
        state.panelOpen = open;
        panel.hidden = !open;
        btnLayers.setAttribute("aria-expanded", open ? "true" : "false");
      };

      btnLayers.addEventListener("click", () => setPanelOpen(!state.panelOpen));

      /* ---------------- mode switching ---------------- */

      const modeTimeline = $("mode-timeline");
      const modeCompare = $("mode-compare");
      const tlBlock = $("tl-block");
      const cmpBlock = $("cmp-block");

      // Timeline and Compare are mutually exclusive; clicking the active mode
      // unchecks it and hides all panel-managed imagery (open-map basemap and
      // points stay on). Each mode keeps its own saved settings, so switching
      // back restores exactly what that mode had before.
      const setMode = (mode) => {
        state.mode = state.mode === mode ? null : mode;
        modeTimeline.checked = state.mode === "timeline";
        modeCompare.checked = state.mode === "compare";
        tlBlock.hidden = state.mode !== "timeline";
        cmpBlock.hidden = state.mode !== "compare";
        applyLayers();
      };

      modeTimeline.addEventListener("change", () => setMode("timeline"));
      modeCompare.addEventListener("change", () => setMode("compare"));

      /* ---------------- timeline controls ---------------- */

      const periodInput = $("period");
      const periodValue = $("period-value");
      const periodSheets = $("period-sheets");
      const opacityInput = $("opacity");
      const opacityValue = $("opacity-value");

      const showPeriodLabel = () => {
        const period = PERIODS[state.period];
        periodValue.textContent = period.label;
        if (periodSheets) periodSheets.textContent = `${period.layers.length} sheets \u00b7 ${period.sheets}`;
      };

      showPeriodLabel();

      periodInput.addEventListener("input", () => {
        state.period = Number(periodInput.value);
        showPeriodLabel();
        // The saved timeline opacity carries across positions.
        applyLayers();
      });

      let opacityRaf = 0;
      opacityInput.addEventListener("input", () => {
        state.tlOpacity = Number(opacityInput.value) / 100;
        opacityValue.textContent = `${opacityInput.value}%`;
        if (state.mode !== "timeline") return;
        // Each attribute write makes the runtime rebuild the layer, so batch
        // the two sheets into one animation frame while the slider is dragged.
        if (opacityRaf) return;
        opacityRaf = requestAnimationFrame(() => {
          opacityRaf = 0;
          if (state.mode === "timeline") for (const id of PERIODS[state.period].layers) setOpacity(id, state.tlOpacity);
        });
      });

      /* ---------------- compare list ---------------- */

      const cmpList = $("cmp-list");

      for (const { id, label } of IMAGERY) {
        const saved = state.compare.get(id);

        const item = document.createElement("div");
        item.className = "cmp-item";

        const row = document.createElement("label");
        row.className = "cmp-row";
        const box = document.createElement("input");
        box.type = "checkbox";
        box.dataset.id = id;
        box.addEventListener("change", () => {
          saved.on = box.checked;
          range.disabled = !box.checked;
          applyLayers();
        });
        const name = document.createElement("span");
        name.className = "cmp-name";
        name.textContent = label;
        row.append(box, name);

        const op = document.createElement("div");
        op.className = "cmp-op";
        const range = document.createElement("input");
        range.type = "range";
        range.min = "0";
        range.max = "100";
        range.step = "1";
        range.value = "100";
        range.disabled = true;
        range.setAttribute("aria-label", `Opacity \u2014 ${label}`);
        const pct = document.createElement("span");
        pct.className = "cmp-pct";
        pct.textContent = "100%";
        let compareRaf = 0;
        range.addEventListener("input", () => {
          saved.opacity = Number(range.value) / 100;
          pct.textContent = `${range.value}%`;
          if (!saved.on) return;
          if (compareRaf) return;
          compareRaf = requestAnimationFrame(() => {
            compareRaf = 0;
            if (state.mode === "compare" && saved.on) setOpacity(id, saved.opacity);
          });
        });
        op.append(range, pct);

        item.append(row, op);
        cmpList.appendChild(item);
      }

      /* ---------------- picking ---------------- */

      const propsOf = (picked) => {
        if (!picked || picked.layerId !== POINTS) return null;
        const object = picked.object ?? {};
        // Strip internal columns (e.g. "cleaning_note") at the single point
        // where picked data enters the interface, so the hover card and the
        // record panel can only ever see whitelisted, displayable fields.
        const props = publicProps(object.properties ?? object);
        if (!props || !props.file_name) return null;
        return props;
      };

      const pickAt = (clientX, clientY, radius) => {
        const rect = mapEl.getBoundingClientRect();
        if (typeof mapEl.pickAt !== "function") return null;
        let hit = null;
        try {
          hit = mapEl.pickAt([clientX - rect.left, clientY - rect.top], { radius });
        } catch (error) {
          return null;
        }
        return propsOf(hit);
      };

      const overWidget = (event) =>
        event.composedPath().some((node) => node instanceof Element && !!node.closest(".leaflet-control"));

      const escapeHtml = (value) =>
        String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

      const hasValue = (value) => value !== null && value !== undefined && String(value).trim() !== "";

      /* ---------------- photo hover preview ---------------- */
      const photoTip = $("photo-tip");
      let photoTipPoint = null;
      const hidePhotoTip = () => { if (photoTip) { photoTip.hidden = true; photoTipPoint = null; } };
      const showPhotoTip = (props, x, y) => {
        if (!photoTip) return;
        const title = props.place_name || props.file_name || "相片";
        const date = dateText(props);
        photoTip.innerHTML = `<img src="photos/${encodeURIComponent(props.file_name || "")}.jpg" alt="${escapeHtml(title)}" />
          <p class="pt-title">${escapeHtml(title)}</p>
          <p class="pt-meta">${escapeHtml([date, subjectZh(props.photo_subject)].filter(Boolean).join(" · "))}</p>`;
        photoTip.hidden = false;
        photoTipPoint = { x, y };
        const box = photoTip.getBoundingClientRect();
        const gap = 16;
        let left = x + gap;
        let top = y - box.height / 2;
        if (left + box.width > window.innerWidth - 12) left = x - box.width - gap;
        top = Math.max(12, Math.min(top, window.innerHeight - box.height - 12));
        photoTip.style.left = `${Math.max(12, left)}px`;
        photoTip.style.top = `${top}px`;
      };

      /* ---------------- hover card ---------------- */

      const hovercard = $("hovercard");
      let hoverRaf = 0;
      let hoverPoint = null;

      const hideHover = () => {
        hovercard.hidden = true;
        hoverPoint = null;
      };

      const showHover = (props, x, y) => {
        const rows = displayRows(props)
          .map(
            ([, label, value]) =>
              `<div class="hc-row"><span class="hc-label">${escapeHtml(label)}</span><span class="hc-value">${escapeHtml(value)}</span></div>`
          )
          .join("");
        hovercard.innerHTML = `<h3>${escapeHtml(props.place_name || "Record")}</h3>${rows}<p class="hc-foot">Click for the full record</p>`;
        hovercard.hidden = false;

        const gap = 16;
        const box = hovercard.getBoundingClientRect();
        let left = x + gap;
        let top = y - box.height / 2;
        if (left + box.width > window.innerWidth - 12) left = x - box.width - gap;
        top = Math.max(12, Math.min(top, window.innerHeight - box.height - 12));
        hovercard.style.left = `${Math.max(12, left)}px`;
        hovercard.style.top = `${top}px`;
      };

      mapEl.addEventListener("pointermove", (event) => {
        if (overWidget(event) || !photosOn()) {
          hideHover();
          hidePhotoTip();
          return;
        }
        if (hoverRaf) return;
        hoverRaf = requestAnimationFrame(() => {
          hoverRaf = 0;
          const props = pickAt(event.clientX, event.clientY, 8);
          if (props) showPhotoTip(props, event.clientX, event.clientY);
          else hidePhotoTip();
        });
      });

      mapEl.addEventListener("pointerleave", () => { hideHover(); hidePhotoTip(); });

      /* ---------------- metadata panel ---------------- */

      const meta = $("meta");
      const metaBody = $("meta-body");
      const metaTitle = $("meta-title");
      const metaEyebrow = $("meta-eyebrow");
      const marker = $("marker");
      let markerRaf = 0;
      let markerLngLat = null;

      const syncMarker = () => {
        if (!markerLngLat || meta.hidden || typeof mapEl.project !== "function") {
          markerRaf = 0;
          return;
        }
        const point = mapEl.project(markerLngLat);
        if (point && Number.isFinite(point[0])) {
          marker.style.left = `${point[0]}px`;
          marker.style.top = `${point[1]}px`;
          marker.hidden = false;
        }
        markerRaf = requestAnimationFrame(syncMarker);
      };

      const startMarker = (lngLat) => {
        markerLngLat = lngLat;
        marker.hidden = false;
        if (!markerRaf) markerRaf = requestAnimationFrame(syncMarker);
      };

      const closeMeta = () => {
        meta.hidden = true;
        marker.hidden = true;
        hidePhotoTip();
        markerLngLat = null;
        state.selected = null;
        document.body.classList.remove("meta-open");
        selectedFeature = null;
        document.querySelectorAll(".result-button").forEach(b=>b.setAttribute("aria-pressed","false"));
      };

      const openMeta = (rawProps, lngLat) => {
        const props = publicProps(rawProps);
        const colour = SUBJECT_COLOURS[props.photo_subject] || "#888888";
        const date = dateText(props);
        const rows = displayRows(props)
          .filter(([key]) => key !== "place_name")
          .map(([, label, value]) => {
            const cls = label === "緯度" || label === "經度" ? "num" : "";
            return `<div class="row"><dt>${escapeHtml(label)}</dt><dd class="${cls}">${escapeHtml(value)}</dd></div>`;
          })
          .join("");

        const photo = hasValue(props.file_name)
          ? `<figure><img src="photos/${encodeURIComponent(props.file_name)}.jpg" alt="${escapeHtml(props.place_name || props.file_name)}" loading="lazy" /><figcaption>${escapeHtml(props.place_name || "田野相片")}</figcaption></figure>`
          : "";

        // Every record on the same coordinate, shown as a thumbnail strip —
        // the same gesture as the village panel's photo grid.
        const here = lngLat
          ? featureData.features.filter((f) => f.geometry.coordinates[0] === lngLat[0] && f.geometry.coordinates[1] === lngLat[1])
          : [];
        const strip = here.length > 1
          ? `<h3>同一地點 <small>${here.length} 張</small></h3><div class="ph-grid">${here.map((f) => {
              const p = f.properties;
              return `<button class="ph-cell" type="button" data-file="${escapeHtml(p.file_name)}" aria-pressed="${p.file_name === props.file_name}">
                <img src="photos/${encodeURIComponent(p.file_name)}.jpg" alt="${escapeHtml(p.place_name || p.file_name)}" loading="lazy" />
                <span>${escapeHtml(p.place_name || p.file_name)}</span></button>`;
            }).join("")}</div>`
          : "";

        const village = /^稔園/.test(props.place_name || "") ? "B05B" : "B05A";
        const villageName = village === "B05B" ? "稔園村" : "藍輋村";

        metaEyebrow.hidden = false;
        metaEyebrow.textContent = `${props.box_no || "B05"} · 相片記錄`;
        metaTitle.textContent = props.place_name || "相片記錄";
        metaBody.innerHTML = `${photo}
          <p class="subject"><span class="swatch" style="background:${colour}"></span>${escapeHtml(subjectZh(props.photo_subject))}</p>
          <div class="ph-ident"><span>${escapeHtml(props.file_name || "")}</span>${date ? `<span class="k">${escapeHtml(date)}</span>` : ""}${props.photographer ? `<span class="k">${escapeHtml(props.photographer)}</span>` : ""}</div>
          <h3>記錄</h3>
          <dl>${rows}</dl>
          ${strip}
          <button class="ctl ph-village-link" type="button">所屬村落：${escapeHtml(villageName)} →</button>
          <p class="vp-note">相片點為拍攝位置推估（${escapeHtml(props.location_precision || "未標明")}），不代表村界。地點註記為調查者整理，引用前請核對原稿。</p>`;

        const img = metaBody.querySelector("figure img");
        if (img) {
          img.addEventListener("error", () => {
            const note = document.createElement("p");
            note.textContent = "相片檔案未能載入（photos/ 內檔名或大小寫不符）。";
            img.replaceWith(note);
          });
        }

        metaBody.querySelectorAll(".ph-cell").forEach((button) => {
          button.addEventListener("click", () => {
            const f = featureData.features.find((x) => x.properties.file_name === button.dataset.file);
            if (f) selectFeature(f, false);
          });
        });
        metaBody.querySelector(".ph-village-link")?.addEventListener("click", () => {
          window.T03Villages?.openById?.(village);
        });

        meta.hidden = false;
        document.body.classList.add("meta-open");
        window.T03Villages?.close?.();
        window.T03Notes?.close?.();
        state.selected = props.file_name;
        metaBody.scrollTop = 0;

        if (lngLat) startMarker(lngLat);
        else marker.hidden = true;
      };

      $("meta-close").addEventListener("click", closeMeta);

      let movedAt = 0;
      map.on("dragend", () => { movedAt=Date.now(); hideHover(); });
      mapEl.addEventListener("click", (event) => {
        if (Date.now()-movedAt < 200) return;
        // A village pin click is handled by village-layer.js; do not also
        // select a photograph that happens to sit under the pin.
        if (Date.now() - (window.__t03PinClick || 0) < 500) return;
        if (overWidget(event)) return;
        if (!photosOn()) return;
        const rect=mapNode.getBoundingClientRect();
        const hit=mapEl.pickAt([event.clientX-rect.left,event.clientY-rect.top],{radius:10});
        if (hit) selectFeature(hit.object, false);
      });

      document.addEventListener("keydown", (event) => {
        if (event.key !== "Escape") return;
        if (state.panelOpen) setPanelOpen(false);
        else closeMeta();
      });


      /* Search uses original feature objects as stable record identities. */
      let selectedFeature = null;
      const UNKNOWN = "Unknown / Unclassified";
      const text = v => v == null ? "" : String(v).trim();
      const villages = p => {
        const explicit=p.village_name ?? p.village;
        if (explicit) return (Array.isArray(explicit)?explicit:[explicit]).map(text).filter(Boolean);
        const place=text(p.place_name);
        const names=["南(藍)輋","稔園"].filter(name=>place.startsWith(name));
        return names.length?names:[UNKNOWN];
      };
      const photographers = p => {
        const raw=Array.isArray(p.photographer)?p.photographer:[p.photographer];
        return raw.flatMap(v=>text(v).split(/[;；、]/)).map(text).map(v=>!v || /^(n\/?a|null|unknown)$/i.test(v)?UNKNOWN:v);
      };
      const monthNames=["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"];
      const parsePeriod = value => {
        const v=text(value); let m;
        if (/^\d{4}$/.test(v)) return [+v*12,+v*12+11];
        if ((m=v.match(/^([A-Za-z]{3})-(\d{2}|\d{4})$/))) {
          const month=monthNames.indexOf(m[1].toLowerCase());
          // Dataset-specific: the inspected two-digit capture years are 91 and 92.
          const y=m[2].length===4?+m[2]:({"91":1991,"92":1992})[m[2]];
          if(month>=0 && y) return [y*12+month,y*12+month];
        }
        return null;
      };
      const capturePeriod = p => {
        const a=parsePeriod(p.capture_date_start), b=parsePeriod(p.capture_date_end);
        if ((!a && text(p.capture_date_start)) || (!b && text(p.capture_date_end))) return null;
        if(a && b) return a[0]<=b[1]?[a[0],b[1]]:null;
        return a || b;
      };
      const entries=featureData.features.map((feature,index)=>({feature,index,
        villages:villages(feature.properties),photographers:photographers(feature.properties),period:capturePeriod(feature.properties)}));
      const validPeriods=entries.map(e=>e.period).filter(Boolean);
      const minMonth=validPeriods.length?Math.min(...validPeriods.map(p=>p[0])):0;
      const maxMonth=validPeriods.length?Math.max(...validPeriods.map(p=>p[1])):0;
      const lo=$("date-start"),hi=$("date-end"),enabled=$("date-enabled");
      for(const input of [lo,hi]) { input.min=minMonth; input.max=maxMonth; input.step=1; input.disabled=!validPeriods.length; }
      lo.value=minMonth; hi.value=maxMonth; enabled.disabled=!validPeriods.length;
      const formatMonth=n=>`${Math.floor(n/12)}-${String(n%12+1).padStart(2,"0")}`;
      const updateDateLabel=()=> {
        $("date-label").textContent=validPeriods.length?`${formatMonth(+lo.value)} — ${formatMonth(+hi.value)}`:"No valid dates";
        lo.setAttribute("aria-valuetext",formatMonth(+lo.value)); hi.setAttribute("aria-valuetext",formatMonth(+hi.value));
      };
      const populate=(id,values)=> {
        const select=$(id); const all=document.createElement("option"); all.value=""; all.textContent="All"; select.append(all);
        for(const value of [...new Set(values.map(text).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"zh-Hant"))) {
          const option=document.createElement("option"); option.value=value; option.textContent=value; select.append(option);
        }
      };
      populate("filter-type",entries.map(e=>text(e.feature.properties.photo_subject)||UNKNOWN));
      populate("filter-village",entries.flatMap(e=>e.villages));
      populate("filter-photographer",entries.flatMap(e=>e.photographers));
      const matchesEntry = (e,query,type,village,photographer) => {
        const p=e.feature.properties;
        const searchable=Object.entries(p).filter(([k])=>k!=="photo_path").map(([,v])=>v==null?"":typeof v==="object"?JSON.stringify(v):String(v));
        searchable.push(...e.villages,...e.photographers);
        return (!query || searchable.join(" ").toLocaleLowerCase().includes(query)) &&
          (!type || (text(p.photo_subject)||UNKNOWN)===type) &&
          (!village || e.villages.includes(village)) &&
          (!photographer || e.photographers.includes(photographer)) &&
          (!enabled.checked || (e.period && e.period[0]<=+hi.value && e.period[1]>=+lo.value));
      };
      const resultButtons=new Map();
      function selectFeature(feature,centre=true) {
        selectedFeature=feature;
        if (window.T03PhotoLayer) window.T03PhotoLayer.show();
        const coords=feature.geometry.coordinates;
        openMeta(feature.properties,coords);
        for(const [f,b] of resultButtons) b.setAttribute("aria-pressed",String(f===feature));
        if(centre) map.setView([coords[1],coords[0]],Math.max(18,map.getZoom()),{animate:!matchMedia("(prefers-reduced-motion: reduce)").matches});
        hideHover();
      }
      function applySearch() {
        const query=text($("search-query").value).toLocaleLowerCase();
        const matched=entries.filter(e=>matchesEntry(e,query,$("filter-type").value,$("filter-village").value,$("filter-photographer").value));
        visibleFeatures=matched.map(e=>e.feature);
        if(selectedFeature && !visibleFeatures.includes(selectedFeature)) closeMeta();
        pointGroup.clearLayers(); pointGroup.addData({type:"FeatureCollection",features:visibleFeatures});
        labels.clearLayers();
        const seenLabels = new Set();
        for(const f of visibleFeatures) {
          const key = `${f.properties.place_name}|${f.geometry.coordinates.join(",")}`;
          if (seenLabels.has(key)) continue;
          seenLabels.add(key);
          addLabel(f);
        }
        updateLabels(); hideHover(); resultButtons.clear();
        $("search-results").replaceChildren();
        $("result-count").textContent=matched.length?`${matched.length} / ${entries.length} 張相片`:"沒有符合的相片";
        for(const e of matched) {
          const li=document.createElement("li"),b=document.createElement("button"),p=e.feature.properties;
          b.type="button";b.className="result-button";b.setAttribute("aria-pressed",String(e.feature===selectedFeature));
          b.textContent=`${p.file_name || `記錄 ${e.index+1}`} · ${text(p.place_name)||"未命名"}\n${dateText(p)||"未載日期"} · ${subjectZh(p.photo_subject)} · ${e.photographers.join(" / ")}`;
          b.addEventListener("click",()=>selectFeature(e.feature)); li.append(b);$("search-results").append(li); resultButtons.set(e.feature,b);
        }
        if(selectedFeature) selectFeature(selectedFeature,false);
        document.dispatchEvent(new CustomEvent("t03:photos-searched"));
      }
      $("search-form").addEventListener("submit",event=>{event.preventDefault();applySearch();});
      for(const id of ["filter-type","filter-village","filter-photographer","date-enabled"]) $(id).addEventListener("change",applySearch);
      for(const input of [lo,hi]) input.addEventListener("input",()=> {
        if(+lo.value>+hi.value) { if(input===lo) hi.value=lo.value; else lo.value=hi.value; }
        enabled.checked=true; updateDateLabel();applySearch();
      });
      $("search-reset").addEventListener("click",()=> {
        $("search-query").value=""; for(const id of ["filter-type","filter-village","filter-photographer"]) $(id).value="";
        lo.value=minMonth;hi.value=maxMonth;enabled.checked=false;closeMeta();updateDateLabel();applySearch();
      });
      updateDateLabel(); applySearch();
      new ResizeObserver(()=>map.invalidateSize({pan:false})).observe(mapNode);
      window.archiveSearchDiagnostics=()=>({visible:visibleFeatures.length,selected:selectedFeature?.properties.file_name??null,
        villages:[...new Set(entries.flatMap(e=>e.villages))],dateRange:[formatMonth(minMonth),formatMonth(maxMonth)]});

      /* ---------------- initial state ---------------- */

      // Open-map basemap and points are on from the markup; every
      // panel-managed imagery layer starts hidden and neither mode is active.
      applyLayers();
      measureCredit();

      const slot = creditSlot();
      if (slot) new ResizeObserver(measureCredit).observe(slot);
      window.addEventListener("resize", measureCredit);
      mapEl.addEventListener("om-map-ready", measureCredit);
    
      for (const el of [document.getElementById("controls"), document.getElementById("meta")]) {
        L.DomEvent.disableClickPropagation(el);
        L.DomEvent.disableScrollPropagation(el);
      }
      const pointButton=L.control({position:"bottomleft"});
      pointButton.onAdd=() => {
        const button=L.DomUtil.create("button","archive-locate");
        button.type="button"; button.textContent="移至相片點";
        button.title="移至符合的相片位置";
        L.DomEvent.disableClickPropagation(button);
        button.addEventListener("click",() => { if(pointGroup.getBounds().isValid()) map.fitBounds(pointGroup.getBounds(),{padding:[45,45],maxZoom:18}); });
        return button;
      };
      pointButton.addTo(map);
      updateLabels();
      $("layer-photos")?.addEventListener("change", (event) => {
        if (event.target.checked) showPhotos();
        else hidePhotos();
      });

      window.T03Archive = {
        closeRecord: closeMeta,
        openFile(fileName) {
          const f = featureData.features.find((x) => x.properties.file_name === fileName);
          if (f) selectFeature(f, false);
        }
      };

      window.T03PhotoLayer = {
        show: showPhotos,
        hide: hidePhotos,
        on: photosOn,
        count(match) {
          const names = Array.isArray(match) ? match : [match];
          return featureData.features.filter((f) => names.some((n) => String(f.properties.place_name || "").startsWith(n))).length;
        },
        records(match) {
          const names = Array.isArray(match) ? match : [match];
          return featureData.features
            .filter((f) => names.some((n) => String(f.properties.place_name || "").startsWith(n)))
            .map((f) => f.properties);
        },
        focusVillage(match) {
          const names = Array.isArray(match) ? match : [match];
          const fs = featureData.features.filter((f) => names.some((n) => String(f.properties.place_name || "").startsWith(n)));
          if (!fs.length) return;
          showPhotos();
          map.fitBounds(L.latLngBounds(fs.map((f) => [f.geometry.coordinates[1], f.geometry.coordinates[0]])), { padding: [70, 70], maxZoom: 18 });
        },
        openFile(fileName) {
          const f = featureData.features.find((x) => x.properties.file_name === fileName);
          if (!f) return;
          showPhotos();
          selectFeature(f, false);
        }
      };

      window.archiveDiagnostics = () => ({ engine:"Leaflet", points:featureData.features.length,
        imagery:IMAGERY.map(item => ({name:item.label,source:SOURCES[item.id].file,...desired.get(item.id),loaded:overlays.has(item.id)})) });
})();
