#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Build the T03 village layer assets for the archive site.

Inputs
  1. T03_QGIS_Village_Point_Layer.csv        (QGIS point layer, one row per village)
  2. graphs-generated.json                   (word networks rebuilt from the proof-read
                                              text by build_word_networks.py)
  3. ANTH3323-M2/*.html                      (older co-occurrence pages; only used for
                                              villages without a proof-read transcript)
  4. 校對TXT/T03Dxx.txt                      (proof-read OCR transcripts, one file
                                              per source PDF, split by ===== 第N頁 =====)
  5. T03田野筆記_分村斷詞/*｜已斷詞.txt       (older per-village extracts; used only as
                                              the page -> village index, not as text)

Outputs
  1. T03_villages.csv   the point layer without the per-village web page URL,
                        plus derived columns (history_note, graph_dataset).
  2. village-data.js    window.T03DATA = { villages:[…], graphs:{…}, photos:[…] }
  3. notes-data.js      window.T03NOTES = { villages:{…}, passages:[…] }

Run:  python3 build_word_networks.py && python3 build_village_layer.py
"""
import csv
import io
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
CSV_IN = os.environ.get(
    "T03_CSV", "/Users/ruthp/Downloads/T03_QGIS_Village_Point_Layer.csv")
HTML_DIR = os.environ.get(
    "T03_HTML_DIR", "/Users/ruthp/Documents/ANTH3323-M2")
NOTES_DIR = os.environ.get(
    "T03_NOTES_DIR", "/Users/ruthp/Downloads/T03田野筆記_分村斷詞")
# Proof-read, page-by-page transcripts (one file per source PDF).
NOTES_SRC = os.environ.get("T03_NOTES_SRC", "/Users/ruthp/Downloads/校對TXT")
# Word networks rebuilt from the proof-read text (see build_word_networks.py).
GENERATED_GRAPHS = os.path.join(HERE, "graphs-generated.json")

# Which village a source PDF is mainly about. Used as the primary attribution
# for every page of that document; pages that the older village extracts also
# cited for a neighbouring village are duplicated there (see build_page_index).
DOC_VILLAGE = {
    "T03D02": "上嶺皮",
    "T03D03": "下嶺皮",
    "T03D04": "黃家圍",
    "T03D06": "石榴埔",
    "T03D08": "莫家村",
    "T03D09": "石門甲",
    "T03D10": "龍井頭",
}

DROP_COLUMNS = ["vosviewer_url"]
ADD_COLUMNS = ["history_note", "graph_dataset"]

# --------------------------------------------------------------------------
# Editorial history notes. Written for the map, grounded in the corpus page
# references carried by the CSV and in the interview excerpts themselves.
# These are summaries, not transcriptions — the UI labels them as such.
# --------------------------------------------------------------------------
HISTORY = {
    "V01": (
        "上嶺皮與下嶺皮同處東涌河口一帶，緊貼清代東涌所城（今東涌炮台），是東涌谷最早一批見於地圖的聚落。"
        "村後即炮台城牆，村前昔日為東涌灣灘涂與農地，村民多以漁農及往來東涌墟為生。"
        "一九九〇年代東涌新市鎮動工，海岸填平、道路改線，村落被新樓與公路包圍。"
        "田野筆記（T03D02，第 2–29 頁）以家庭個案為主，反覆出現過繼、祖先祭祀與神位安置，"
        "可見承嗣與拜祭是理解村內家族關係的關鍵。"
    ),
    "V02": (
        "下嶺皮位於東涌炮台一帶，與上嶺皮相連，是東涌谷原居民村落之一。"
        "村內主祀大王爺與侯王，設有侯王廟；侯王信仰在東涌一帶極為普遍，"
        "東涌侯王宮為區內大廟，侯王誕與酬神把鄰近村落連成一個祭祀圈。"
        "田野筆記（T03D03，第 2–19 頁）記錄多位長者口述，內容集中於拜神、神位與原居民身分，"
        "以及子孫遷往大角咀、市區居住之後，鄉間神位由誰打理的安排。"
    ),
    "V03": (
        "黃家圍以黃姓命名，是一座設有圍門的圍村，位於東涌道旁、近龍井頭。"
        "圍門與圍門公標示村落邊界，村內設祠堂；祭祖、神位與過繼在田野筆記"
        "（T03D04，第 2–25 頁）中佔去大半篇幅。這類圍村在東涌谷不多，"
        "其空間格局（圍門—巷道—祠堂）反映廣東沿海宗族聚落的典型形態。"
    ),
    "V04": (
        "石榴埔分上、下村，位於東涌谷中段，是谷內人口較多的村落之一。"
        "村中設祠堂、伯公壇，並參與侯王誕與年節酬神。田野筆記"
        "（T03D06 第 2–10 頁；T03D08 第 7 頁部分）記錄多個家庭的口述，"
        "包括祖先來源、遷徙與移民美國的經歷，也保留了村民講述妖精、巫醫一類"
        "地方醫療與靈異敘事的片段，是谷內民俗材料最豐富的村落之一。"
    ),
    "V05": (
        "莫家村位於東涌谷近石門甲一帶，以莫姓為主。筆記所錄族中資料記一九七三年"
        "族人議決重修祖祠，因籌款未足而中輟，至一九八〇年祖產土地出售後方才動工，"
        "數月落成，可見戰後原居民宗族如何以祖產維持祠堂。田野筆記"
        "（T03D08，第 2–22 頁）另詳記分家規矩：兒子均分家產與房產，女兒無份；"
        "並有村長、外姓人與祭祖的種種細節。"
    ),
    "V06": (
        "石門甲位於東涌谷南段，是往鳳凰山、昂坪山路的起點。村內有玄壇古廟與侯王爺神位，"
        "並設鄉公所與祠堂；村民昔日多務農，也有人當海員。田野筆記"
        "（T03D09，第 2–5 頁）記錄村中長者的家庭與拜祭情況，同段訪談另附磡頭個案。"
        "玄壇古廟至今仍在，是東涌谷少數保留原貌的村廟。"
    ),
    "V07": (
        "龍井頭在東涌道旁、黃家圍以南，村民多姓陳。村內主祀大王爺，村民又稱之為伯公；"
        "神位不單供本村居民拜祭，其他村落的人也會前來上香，是谷內跨村共祀的例子。"
        "田野筆記（T03D10 第 2–8 頁；T03D04 第 6、9、15、23 頁部分）記錄神位與天神的擺設，"
        "以及「屋企人」的觀念——已出嫁的女兒不算「屋企人」，未出嫁的女兒仍算家中成員。"
    ),
    "V08": (
        "牛凹位於東涌谷西側山坡，村落規模小，田野計劃沒有在本村進行完整訪談，"
        "只留下他村訪談中的一則個案（T03D04，第 19 頁）：楊姓女子招張姓男子入贅，"
        "所生子女一人從母姓、一人從父姓。材料雖短，卻是谷內少見直接談及入贅與子女姓氏"
        "安排的口述，故仍獨立成村列出，使用時須注意其片段性質。"
    ),
    "V09": (
        "䃟頭位於東涌灣北岸、東澳古道沿線，昔日是往來東涌與大澳的中途村落。"
        "本村亦未作完整訪談，只有他村訪談中的零星引述（T03D09，第 2 頁），"
        "提及同村通婚、遷往市區居住等情況。歷史村名與現今地圖代表點的對應關係尚未核實，"
        "座標僅作示意。"
    ),
    "V10": (
        "馬灣涌在東涌灣東南岸，是東涌僅存的漁村之一，以棚屋、漁船與海鮮聞名。"
        "村內有小士多「聯和號」，是村民與外來人買賣、聚集之處。田野筆記"
        "（T03D03，第 2 頁）只有他村訪談中的一句引述，資料有限；"
        "但馬灣涌至今仍保留碼頭與棚屋景觀，是理解東涌由漁村變成新市鎮的重要參照。"
    ),
}

# CSV village_id -> dataset name inside the per-village HTML pages.
GRAPH_OF = {
    "V01": "上嶺皮",
    "V02": "下嶺皮",
    "V03": "黃家圍",
    "V04": "石榴埔",
    "V05": "莫家村",
    "V06": "石門甲",
    "V07": "龍井頭",
    "V08": "牛凹",
    "V09": "䃟頭",
    "V10": "馬灣涌",
}

# Words that carry no referential content: OCR join artefacts and particles.
# They are removed from the graph together with every edge that used them,
# and the remaining word indices are remapped so the client stays consistent.
STOPWORDS = {
    "只說", "只", "說", "即", "亦", "又", "並", "而", "其", "此", "該",
    "的", "了", "是", "在", "有", "和", "與", "就", "都", "也", "還",
    "但", "呢", "嘅", "咁", "呀", "啦", "喇", "囉", "嘛", "們", "個",
    "喺", "係", "唔", "仲", "佢", "我", "你",
}

# Two villages are documented only by the B05 photographic survey, not by a
# T03 interview. They get their own point, and revealing their photographs is
# what the village point is for.
PHOTO_VILLAGES = [
    {
        "id": "B05A",
        "zh": "藍輋村",
        "en": "Lan Che (Nam Tse)",
        "lng": 113.92700,
        "lat": 22.27386,
        "crs": "EPSG:4326",
        "location": "東涌古城附近，鄰近稔園及石榴埔",
        "coordStatus": "依 B05 相片記錄點位推估（非實測或村界）",
        "sourceUrl": "",
        "scope": "B05 相片調查（25 張）",
        "textRef": "B05P01–P20（1991 年 12 月–1992 年 2 月）",
        "keywords": ["村門", "伯公", "水井公", "開門公", "神位"],
        "collocates": [],
        "method": "主題詞取自 B05 相片說明與地點註記，並非語料詞頻；故不列共現次數。",
        "history": (
            "藍輋又寫南輋，位於東涌古城東南、石榴埔與稔園之間。村民姓李，族譜記十四世祖"
            "由內地遷新安縣烏蛟騰開基，後人再遷藍輋定居。一九九一年冬至九二年二月，"
            "調查隊在此拍下村門、伯公、水井公、開門公、灶君與當天神位等二十張照片；"
            "村門橫批「鴻禧」、貼「大吉」揮春，是村口最明顯的標記。相片另記附近荒地，"
            "但荒地不等同已確認的廢棄農田。"
        ),
        "graph": None,
        "photoVillage": True,
        "photoMatch": ["南(藍)輋"],
        "photoLabel": "南（藍）輋",
    },
    {
        "id": "B05B",
        "zh": "稔園村",
        "en": "Nim Yuen",
        "lng": 113.92738,
        "lat": 22.27248,
        "crs": "EPSG:4326",
        "location": "東涌谷內，藍輋村以南",
        "coordStatus": "依 B05 相片記錄點位推估（非實測或村界）",
        "sourceUrl": "",
        "scope": "B05 相片調查（5 張）",
        "textRef": "B05P21–P25（1992 年 1–2 月）",
        "keywords": ["稔園", "金塔", "東房", "西房", "廢村"],
        "collocates": [],
        "method": "主題詞取自 B05 相片說明與地點註記，並非語料詞頻；故不列共現次數。",
        "history": (
            "稔園在東涌谷內、藍輋以南，早於一九八〇年代已廢村；一九八七年地政總處"
            "一比一千地圖上只餘東、西兩房。九二年調查隊拍下遠景、東房左右兩幢村屋，"
            "以及屋側的金塔。金塔俗稱「瓦拔」，盛載執骨後的先人骨骼，是華南與香港"
            "傳統喪葬習俗的一部分；相片所見，是廢村之後仍在原地的墓葬痕跡。"
        ),
        "graph": None,
        "photoVillage": True,
        "photoMatch": ["稔園"],
        "photoLabel": "稔園",
    },
]

COLLOC_RE = re.compile(r"^\s*(.+?)\s*[×xX]\s*(.+?)\s*[（(]\s*(\d+)\s*[）)]\s*$")


def split_terms(value):
    return [t.strip() for t in re.split(r"[；;]", value or "") if t.strip()]


def parse_collocates(value):
    out = []
    for chunk in split_terms(value):
        m = COLLOC_RE.match(chunk)
        if m:
            out.append({"a": m.group(1), "b": m.group(2), "n": int(m.group(3))})
        elif chunk:
            out.append({"a": chunk, "b": "", "n": None})
    return out


def read_csv(path):
    with io.open(path, encoding="utf-8-sig", newline="") as fh:
        reader = csv.DictReader(fh)
        rows = list(reader)
        return rows, list(reader.fieldnames)


def filter_graph(g):
    """Drop stopwords and remap every edge/event index."""
    keep = [i for i, w in enumerate(g["words"]) if w[0] not in STOPWORDS]
    remap = {old: new for new, old in enumerate(keep)}
    words = [g["words"][i] for i in keep]
    edges = []
    for e in g["edges"]:
        a, b = e[0], e[1]
        if a in remap and b in remap:
            edges.append([remap[a], remap[b]] + list(e[2:]))
    g["words"] = words
    g["edges"] = edges
    g["total"] = sum(w[1] for w in words)
    return g


def read_graphs(html_dir):
    """Co-occurrence graphs: freshly built ones first, older HTML pages as fill.

    build_word_networks.py segments the proof-read transcripts and writes
    graphs-generated.json; villages without a transcript of their own (䃟頭)
    keep the graph that shipped with the older corpus.
    """
    graphs = {}
    if os.path.exists(GENERATED_GRAPHS):
        with io.open(GENERATED_GRAPHS, encoding="utf-8") as fh:
            for name, g in json.load(fh).items():
                graphs[name] = g
        print("· graphs from", os.path.basename(GENERATED_GRAPHS), len(graphs))
    if not os.path.isdir(html_dir):
        print("! graph directory missing:", html_dir, file=sys.stderr)
        return graphs
    for name in sorted(os.listdir(html_dir)):
        if not name.endswith(".html"):
            continue
        text = io.open(os.path.join(html_dir, name), encoding="utf-8").read()
        m = re.search(r'<script type="application/json" id="data">(.*?)</script>',
                      text, re.S)
        if not m:
            continue
        for entry in json.loads(m.group(1)):
            if entry["name"] in graphs:
                continue
            g = {
                "name": entry["name"],
                "small": bool(entry.get("small")),
                "total": entry.get("total", 0),
                "words": entry["words"],
                "quotes": entry["quotes"],
                "pages": entry["pages"],
                "edges": entry["edges"],
            }
            graphs[g["name"]] = filter_graph(g)
    return graphs


# --------------------------------------------------------------------------
# Field-note OCR text
# --------------------------------------------------------------------------

CJK = r"\u3400-\u9fff\u3000-\u303f\uff00-\uffef"
SPACE_BETWEEN_CJK = re.compile(r"(?<=[" + CJK + r"])\s+(?=[" + CJK + r"])")
SPACE_AFTER_DIGIT = re.compile(r"(?<=[0-9])\s+(?=[" + CJK + r"])")
SPACE_BEFORE_DIGIT = re.compile(r"(?<=[" + CJK + r"])\s+(?=[0-9])")
SPACE_BEFORE_PUNCT = re.compile(r"\s+(?=[，。、；：？！）」』】,.;:?!)\]])")
SPACE_AFTER_OPEN = re.compile(r"(?<=[（「『【(\[])\s+")
MULTISPACE = re.compile(r"[ \t\u00a0]{2,}")
# Runs of full-width blanks in the transcripts are layout gaps ("黃家圍　　江佩儷").
# Park them on a sentinel while the token spaces are cleaned up, then restore
# them as a single ideographic space so the column layout still reads.
GAP = "\x00"


def clean_note_text(raw):
    """Undo the space-separated tokenisation for display and search."""
    out = []
    for line in raw.split("\n"):
        line = line.replace("\u3000", " ")
        line = MULTISPACE.sub(GAP, line).strip()
        if not line:
            out.append("")
            continue
        line = SPACE_BETWEEN_CJK.sub("", line)
        line = SPACE_AFTER_DIGIT.sub("", line)
        line = SPACE_BEFORE_DIGIT.sub("", line)
        line = SPACE_BEFORE_PUNCT.sub("", line)
        line = SPACE_AFTER_OPEN.sub("", line)
        line = MULTISPACE.sub(" ", line)
        out.append(line.replace(GAP, "\u3000").strip())
    text = "\n".join(out)
    return re.sub(r"\n{3,}", "\n\n", text).strip()


PAGE_RE = re.compile(r"^=====\s*(.+?)\s*=====\s*$")


def read_notes(notes_dir):
    villages = {}
    passages = []
    if not os.path.isdir(notes_dir):
        print("! notes directory missing:", notes_dir, file=sys.stderr)
        return villages, passages
    for name in sorted(os.listdir(notes_dir)):
        if not name.endswith(".txt"):
            continue
        village = name.split("｜")[0].strip()
        raw = io.open(os.path.join(notes_dir, name), encoding="utf-8").read()
        lines = raw.split("\n")
        header = []
        sections = []
        current = None
        for line in lines:
            m = PAGE_RE.match(line.strip())
            if m:
                if current:
                    sections.append(current)
                current = {"head": m.group(1).strip(), "body": []}
                continue
            if current is None:
                header.append(line)
            else:
                current["body"].append(line)
        if current:
            sections.append(current)

        # Split a section head into file and page/mark.
        parsed = []
        for sec in sections:
            head = sec["head"]
            parts = [p.strip() for p in re.split(r"[｜|]", head) if p.strip()]
            file = parts[0] if parts else ""
            page = ""
            mark = ""
            rest = " ".join(parts[1:])
            pm = re.search(r"第\s*(\d+)\s*頁", rest)
            if pm:
                page = pm.group(1)
            mm = re.search(r"[（(]([^（）()]*)[）)]", rest)
            if mm:
                mark = mm.group(1).strip()
            body = clean_note_text("\n".join(sec["body"]))
            paras = [p.strip() for p in re.split(r"\n\s*\n", body) if p.strip()]
            flat = []
            for p in paras:
                if len(p) > 520:
                    # Very long OCR blocks: keep sentence-ish chunks so a result
                    # can point at a paragraph rather than a whole page.
                    for chunk in re.split(r"(?<=[。！？；])", p):
                        if chunk.strip():
                            flat.append(chunk.strip())
                else:
                    flat.append(p)
            for p in flat:
                parsed.append({"file": file, "page": page, "mark": mark, "text": p})

        for k, p in enumerate(parsed):
            rec = dict(p, v=village, i=len(passages))
            passages.append(rec)
        villages[village] = {
            "village": village,
            "file": name,
            "header": clean_note_text("\n".join(header)),
            "sections": len(sections),
            "passages": len(parsed),
        }
    return villages, passages


def build_page_index(index_dir):
    """(doc, page) -> ordered list of villages that cite that page.

    The older per-village extracts were cut from the same PDFs, so their page
    headers tell us which village each page belongs to — including the handful
    of pages a neighbouring village also quotes. Ordering keeps the document's
    main village first (that is how the extracts were assembled).
    """
    index = {}
    if not os.path.isdir(index_dir):
        return index
    for name in sorted(os.listdir(index_dir)):
        if not name.endswith(".txt"):
            continue
        village = name.split("｜")[0].strip()
        raw = io.open(os.path.join(index_dir, name), encoding="utf-8").read()
        for head in re.findall(r"=====\s*(.+?)\s*=====", raw):
            parts = [p.strip() for p in re.split(r"[｜|]", head)]
            doc = parts[0].replace(".pdf", "")
            if not re.match(r"^T03", doc):
                continue
            pm = re.search(r"第\s*(\d+)\s*頁", head)
            if not pm:
                continue
            key = (doc, pm.group(1))
            bucket = index.setdefault(key, [])
            if village not in bucket:
                bucket.append(village)
    return index


IMAGE_ONLY = re.compile(r"【[^】]*】")

# OCR variants of the village names, used to decide whether a page written for
# one village actually carries something about its neighbour.
ALIASES = {
    "牛凹": ["牛坳"],
    "馬灣涌": ["馬灣湧"],
    "䃟頭": ["散頭", "石散頭"],
    "藍輋村": ["南輋", "南(藍)輋"],
    "黃家圍": ["黄家圍"],
    "莫家村": ["莫家"],
}

# Display order of the notebook villages (follows the point layer, then extras).
NOTE_ORDER = ["上嶺皮", "下嶺皮", "黃家圍", "石榴埔", "莫家村", "石門甲",
              "龍井頭", "牛凹", "䃟頭", "馬灣涌", "磡頭"]


def mentions(text, village):
    """True when a paragraph actually talks about this village."""
    stems = [village.rstrip("村")] + [v.rstrip("村") for v in ALIASES.get(village, [])]
    return any(s and s in text for s in stems)


def is_image_only(text):
    """A page that only carries a map/figure caption has nothing to search."""
    first = text.split("\n", 1)[0].strip()
    if len(text) > 320:
        return False
    return first.startswith("【地圖】") or first.startswith("【圖像】")


def split_passages(body):
    """Paragraphs, with over-long OCR blocks cut at sentence ends."""
    paras = [p.strip() for p in re.split(r"\n\s*\n", body) if p.strip()]
    flat = []
    for p in paras:
        if len(p) > 520:
            for chunk in re.split(r"(?<=[。！？；])", p):
                if chunk.strip():
                    flat.append(chunk.strip())
        else:
            flat.append(p)

    # A bare heading ("宗教方面：") belongs with the text that follows it.
    merged = []
    for p in flat:
        if merged and re.match(r"^[^。！？]{1,14}[：:]$", merged[-1]):
            merged[-1] = merged[-1] + p
        else:
            merged.append(p)
    return merged


RECORDER_RE = re.compile(r"記錄[者員][:：]\s*([^；;）)]+)")
NAME_RE = re.compile(r"[\u3400-\u9fff]{2,4}")


def tidy_mark(mark):
    """'頁碼標記：K1①；日期：92.1.6' -> 'K1①；日期：92.1.6', capped for the panel."""
    m = re.sub(r"^(頁碼標記|頁碼)[:：]\s*", "", mark or "").strip()
    m = re.sub(r"\s+", " ", m)
    return m if len(m) <= 34 else m[:33] + "…"


def recorder_name(chunk):
    """'92.3.27 黃世忻' -> '黃世忻'; drops dates and OCR doubt marks."""
    for token in reversed(NAME_RE.findall(chunk.replace("[?]", ""))):
        if not re.search(r"[年月日訪記錄]", token):
            return token
    return ""


def read_proof_notes(src_dir, page_index):
    """Read the proof-read transcripts into the T03NOTES payload."""
    villages = {}
    passages = []
    if not os.path.isdir(src_dir):
        print("! proof-read notes directory missing:", src_dir, file=sys.stderr)
        return villages, passages

    for name in sorted(os.listdir(src_dir)):
        if not name.endswith(".txt"):
            continue
        doc = name[:-4]
        raw = io.open(os.path.join(src_dir, name), encoding="utf-8").read()
        chunks = re.split(r"(?m)^=====\s*(.+?)\s*=====\s*$", raw)
        primary = DOC_VILLAGE.get(doc, "")
        doc_recorders = []
        for m in RECORDER_RE.finditer(raw):
            who = recorder_name(m.group(1))
            if who and who not in doc_recorders:
                doc_recorders.append(who)

        for i in range(1, len(chunks), 2):
            head, body = chunks[i], chunks[i + 1]
            if not re.match(r"^T03", head):        # decorative rule in the preamble
                continue
            pm = re.search(r"第\s*(\d+)\s*頁", head)
            page = pm.group(1) if pm else ""
            mm = re.search(r"[（(]([^（）()]*)[）)]", head)
            mark = mm.group(1).strip() if mm else ""
            text = clean_note_text(body)
            if not text:
                continue
            if is_image_only(text):
                continue
            order = ([primary] if primary else []) + [
                v for v in page_index.get((doc, page), []) if v != primary]
            if not order:
                print("! page without village:", doc, page, file=sys.stderr)
                continue
            paras = split_passages(text)
            for village in order:
                if village == primary:
                    keep = paras
                else:
                    # Neighbouring village: only the paragraphs that actually
                    # name it, so a shared page does not bloat its notebook.
                    keep = [p for p in paras if mentions(p, village)]
                if not keep:
                    continue
                v = villages.setdefault(village, {
                    "village": village, "file": "", "docs": {}, "header": "",
                    "sections": 0, "passages": 0, "recorders": [],
                })
                v["docs"].setdefault(doc, set()).add(page)
                v["sections"] += 1
                for who in doc_recorders:
                    if who not in v["recorders"]:
                        v["recorders"].append(who)
                for p in keep:
                    passages.append({
                        "file": doc + ".pdf", "page": page, "mark": tidy_mark(mark),
                        "text": p, "v": village, "i": len(passages),
                    })
                    v["passages"] += 1

    for village, v in villages.items():
        bits = []
        for doc in sorted(v["docs"]):
            nums = sorted(v["docs"][doc], key=lambda s: int(s) if s.isdigit() else 0)
            span = nums[0] if len(nums) == 1 else "%s–%s" % (nums[0], nums[-1])
            bits.append("%s.pdf 第 %s 頁" % (doc, span))
        v["file"] = "、".join(sorted(d + ".pdf" for d in v["docs"]))
        # Kept short: the sidebar index row has room for about two lines.
        v["header"] = "；".join(bits)
        v.pop("docs", None)

    ordered = {k: villages[k] for k in sorted(
        villages, key=lambda n: (NOTE_ORDER.index(n) if n in NOTE_ORDER else 99, n))}
    return ordered, passages


def main():
    rows, fields = read_csv(CSV_IN)
    graphs = read_graphs(HTML_DIR)
    page_index = build_page_index(NOTES_DIR)
    note_villages, note_passages = read_proof_notes(NOTES_SRC, page_index)
    if not note_passages:
        print("! falling back to the older per-village extracts", file=sys.stderr)
        note_villages, note_passages = read_notes(NOTES_DIR)

    # ---- 1. cleaned CSV -------------------------------------------------
    out_fields = [f for f in fields if f not in DROP_COLUMNS] + ADD_COLUMNS
    villages = []
    for row in rows:
        vid = row["village_id"].strip()
        graph = GRAPH_OF.get(vid)
        for key in DROP_COLUMNS:
            row.pop(key, None)
        row["history_note"] = HISTORY.get(vid, "")
        row["graph_dataset"] = graph or ""
        villages.append({
            "id": vid,
            "zh": row["village_name_zh"].strip(),
            "en": row["village_name_en"].strip(),
            "lng": float(row["longitude"]),
            "lat": float(row["latitude"]),
            "crs": row["crs"],
            "location": row["location_note"],
            "coordStatus": row["coord_status"],
            "sourceUrl": row["coord_source_url"],
            "scope": row["corpus_scope"],
            "textRef": row["text_reference"],
            "keywords": split_terms(row.get("selected_t03_keywords", "")),
            "collocates": parse_collocates(row.get("selected_t03_collocates", "")),
            "method": row.get("text_method", ""),
            "history": row["history_note"],
            "graph": graph,
            "noteName": next((n for n in note_villages
                              if n.rstrip("村") == row["village_name_zh"].strip().rstrip("村")), ""),
        })

    with io.open(os.path.join(HERE, "T03_villages.csv"), "w",
                 encoding="utf-8-sig", newline="") as fh:
        writer = csv.DictWriter(fh, fieldnames=out_fields, extrasaction="ignore")
        writer.writeheader()
        for row in rows:
            writer.writerow(row)

    for v in PHOTO_VILLAGES:
        villages.append(dict(v, noteName=""))

    missing = [v["id"] for v in villages if v["graph"] and v["graph"] not in graphs]
    if missing:
        print("! village rows without graph data:", missing, file=sys.stderr)

    payload = {
        "generated": "2026-11-30",
        "source": "T03_QGIS_Village_Point_Layer.csv + 校對稿斷詞共現（build_word_networks.py）",
        "villages": villages,
        "graphs": {k: graphs[k] for k in sorted(graphs)},
        "orphanGraphs": [k for k in sorted(graphs) if k not in
                         {v["graph"] for v in villages if v["graph"]}],
    }
    body = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    with io.open(os.path.join(HERE, "village-data.js"), "w",
                 encoding="utf-8") as fh:
        fh.write("/* Generated by build_village_layer.py — do not edit by hand. */\n")
        fh.write("window.T03DATA=")
        fh.write(body)
        fh.write(";\n")

    notes = {
        "generated": "2026-11-30",
        "source": "校對TXT（T03D02–T03D10 田野筆記校對稿）",
        "villages": note_villages,
        "passages": note_passages,
    }
    nbody = json.dumps(notes, ensure_ascii=False, separators=(",", ":"))
    with io.open(os.path.join(HERE, "notes-data.js"), "w", encoding="utf-8") as fh:
        fh.write("/* Generated by build_village_layer.py — do not edit by hand. */\n")
        fh.write("window.T03NOTES=")
        fh.write(nbody)
        fh.write(";\n")

    print("villages:", len(villages), "graphs:", len(graphs),
          "notes:", len(note_passages), "passages from", len(note_villages), "villages")
    print("bytes: village-data.js", os.path.getsize(os.path.join(HERE, "village-data.js")),
          "/ notes-data.js", os.path.getsize(os.path.join(HERE, "notes-data.js")))


if __name__ == "__main__":
    main()
