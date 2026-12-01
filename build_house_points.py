#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Build the house-point layer from the hand-drawn first-page maps.

The four field-note documents that open with a sketched village plan
(T03D02 上嶺皮, T03D06 石榴埔, T03D08 莫家村, T03D10 龍井頭) number every
building on that plan.  This script pairs each of those codes with the
passages of the proof-read transcript that mention it, and writes
`houses-data.js`:

    window.T03HOUSES = {
      villages: { "石榴埔": { file, page, points:[…] }, … },
      points:   [ … ]            # flat list, same objects
    }

Each point carries: id, village, code (as drawn), label (margin note such as
「村長之祖屋」), kind, who (household, when the transcript names one), lat,
lng, and `hits` — [{ i, file, page, mark, text, at }] where `at` is the match
offset used to cut the hover snippet.

Run:  python3 build_house_points.py   (after build_village_layer.py)
"""

import io
import json
import os
import re
import sys

BASE = os.path.dirname(os.path.abspath(__file__))
NOTES = os.path.join(BASE, "notes-data.js")
OUT = os.path.join(BASE, "houses-data.js")

# --------------------------------------------------------------------------
# Source points, transcribed from the map legends supplied with the project.
#   (code, label, kind, lat, lng)
# kind: house | shrine | hall | facility | person
# --------------------------------------------------------------------------

LUNG_TSENG_TAU = [
    ("1", "龍井頭村入口", "shrine", 22.275896863713687, 113.93362714322667),
    ("2", "龍井頭村入口神位", "shrine", 22.275980023254366, 113.93370432913127),
    ("a", "", "house", 22.276225000446765, 113.93399859490184),
    ("b", "", "house", 22.27616182587364, 113.93396479212399),
    ("c", "", "house", 22.276103557694626, 113.93396489272492),
    ("d", "", "house", 22.276059852658843, 113.93396235958134),
    ("e", "", "house", 22.276125759205044, 113.93419962857632),
]

SHEUNG_LING_PEI = [
    ("廁", "公廁", "facility", 22.27845633743524, 113.93647575333877),
    ("堂", "羣英堂", "hall", 22.27821967980067, 113.93673574981392),
    ("82", "", "house", 22.277854, 113.936606),
    ("83", "", "house", 22.277863, 113.936666),
    ("84", "", "house", 22.277874, 113.936703),
    ("85", "", "house", 22.27788, 113.936738),
    ("86", "", "house", 22.277891, 113.936786),
    ("87", "", "house", 22.277902, 113.936841),
    ("88", "", "house", 22.277914, 113.93689),
    ("89", "", "house", 22.277915, 113.936937),
    ("90", "戴", "house", 22.277935, 113.937021),
    ("91", "", "house", 22.277964, 113.937168),
    ("92", "", "house", 22.277947, 113.9372126),
    ("93", "", "house", 22.2779838, 113.9372606),
    ("94", "", "house", 22.2779963, 113.9373029),
    ("李", "李老太", "person", 22.277971, 113.936658),
    ("何", "何", "person", 22.2778083, 113.936632),
    ("鄭", "鄭滿洪", "person", 22.27823, 113.93680),
]

SHEK_LAU_PO = [
    ("1", "", "house", 22.2734610038176, 113.92965250259235),
    ("2", "", "house", 22.273482716202963, 113.92968376842727),
    ("3", "", "house", 22.27350, 113.92976),
    ("4", "", "house", 22.27345231886346, 113.92991652519834),
    ("5", "", "house", 22.27346795178092, 113.92994605404243),
    ("6", "", "house", 22.27368, 113.93034),
    ("7", "", "house", 22.27373, 113.93018),
    ("8", "", "house", 22.273845, 113.930317),
    ("9", "", "house", 22.27385016826233, 113.93034938799362),
    ("10", "", "house", 22.27389, 113.93043),
    ("11", "", "house", 22.27390, 113.93048),
    ("12", "", "house", 22.27391, 113.93052),
    ("13", "", "house", 22.27385, 113.93054),
    ("14", "", "house", 22.27392, 113.93063),
    ("15", "", "house", 22.27393, 113.93068),
    ("16", "", "house", 22.27404, 113.93080),
    ("廁", "公廁", "facility", 22.27353, 113.93054),
    ("21", "", "house", 22.27338, 113.93100),
    ("22", "", "house", 22.27325, 113.93085),
    ("23", "", "house", 22.27325, 113.93082),
    ("24", "", "house", 22.27325, 113.93078),
    ("25", "", "house", 22.27325, 113.93073),
    ("26", "", "house", 22.27325, 113.93069),
    ("27", "", "house", 22.27324, 113.93064),
    ("28", "", "house", 22.27322753540658, 113.93060289873752),
    ("29", "", "house", 22.27323, 113.93060),
    ("30", "", "house", 22.27324, 113.93049),
    ("31", "", "house", 22.27294, 113.93022),
    ("32", "", "house", 22.27289, 113.93003),
    ("33", "", "house", 22.27285, 113.93000),
    ("34", "", "house", 22.27252, 113.92999),
    ("40", "", "house", 22.27337, 113.93071),
    ("42", "", "house", 22.27485, 113.93237),
    ("43", "", "house", 22.27496, 113.93202),
]

MOK_KA = [
    ("1", "", "house", 22.27073, 113.92933),
    ("2", "", "house", 22.27074, 113.92930),
    ("3", "", "house", 22.27075, 113.92921),
    ("祠", "祠堂", "hall", 22.27076, 113.92916),
    ("5", "", "house", 22.27077, 113.92912),
    ("6", "", "house", 22.27078, 113.92901),
    ("7", "", "house", 22.27079, 113.92892),
    ("8", "", "house", 22.27051, 113.92942),
    ("9", "吳嬸", "person", 22.27068, 113.92893),
    ("10", "", "house", 22.27067, 113.92898),
    ("11", "", "house", 22.27066, 113.92904),
    ("12", "", "house", 22.27065, 113.92910),
    ("16", "", "house", 22.27062, 113.92923),
    ("17", "村長之祖屋", "house", 22.27062, 113.92927),
    ("18", "嬸", "person", 22.27061, 113.92931),
    ("23", "", "house", 22.27056, 113.92896),
    ("24", "", "house", 22.27051, 113.92908),
    ("25", "村長之姪", "person", 22.27044, 113.92899),
    ("26", "", "house", 22.27042, 113.92905),
    ("27", "", "house", 22.27041, 113.92912),
    ("28", "", "house", 22.27040, 113.92919),
    ("29", "", "house", 22.27040, 113.92933),
    ("30", "村長之弟", "person", 22.27027, 113.92930),
    ("31", "", "house", 22.27029, 113.92915),
    ("32", "村長", "person", 22.27035, 113.92900),
]

VILLAGES = [
    ("龍井頭", "T03D10.pdf", "1", LUNG_TSENG_TAU),
    ("上嶺皮", "T03D02.pdf", "1", SHEUNG_LING_PEI),
    ("石榴埔", "T03D06.pdf", "1", SHEK_LAU_PO),
    ("莫家村", "T03D08.pdf", "1", MOK_KA),
]

# Households the transcripts name outright.  Kept here rather than derived so
# the wording stays consistent with the village panel.
WHO = {
    ("龍井頭", "1"): "村口大王爺（木箱神位）",
    ("龍井頭", "2"): "大王爺／伯公（石砌神壇）",
    ("龍井頭", "a"): "陳伯（80 歲，退休海員）",
    ("龍井頭", "b"): "陳老太（80 歲，獨居）",
    ("上嶺皮", "堂"): "羣英堂（村中「堂」，非祠堂）",
    ("上嶺皮", "李"): "李老太（鄭氏，84 歲；福記號李家）",
    ("上嶺皮", "何"): "何伯 何福林（No.50）",
    ("上嶺皮", "鄭"): "鄭滿洪（村代表，居羣英堂隔鄰）",
    ("上嶺皮", "90"): "戴氏",
    ("石榴埔", "3"): "羅張氏／娄婆（65 歲）",
    ("石榴埔", "6"): "李婆婆（羅門李氏）",
    ("石榴埔", "8"): "郭婆婆（80 餘歲）",
    ("石榴埔", "9"): "郭婆婆（80 餘歲）",
    ("石榴埔", "10"): "郭婆婆（80 餘歲）",
    ("石榴埔", "23"): "村長羅錦輝（羅金帶）",
    ("石榴埔", "24"): "鄰居（已移居英國）",
    ("石榴埔", "42"): "羅際群（70 餘歲）",
    ("莫家村", "祠"): "莫裕生堂（祠堂）",
    ("莫家村", "9"): "吳嬸",
    ("莫家村", "17"): "村長之祖屋",
    ("莫家村", "18"): "嬸",
    ("莫家村", "25"): "村長之姪",
    ("莫家村", "30"): "村長之弟",
    ("莫家村", "32"): "村長莫樹玲之家（32 號二樓）",
}

# Extra strings that identify a point in the transcript (besides its number).
TERMS = {
    ("龍井頭", "1"): ["村入口①", "神位①", "龍井頭①"],
    ("龍井頭", "2"): ["神位②", "龍井頭神位②"],
    ("上嶺皮", "堂"): ["羣英堂", "群英堂"],
    ("上嶺皮", "李"): ["李老太"],
    ("上嶺皮", "何"): ["何伯"],
    ("上嶺皮", "鄭"): ["鄭滿洪"],
    ("石榴埔", "3"): ["石榴埔3號", "石榴埔村3號"],
    ("石榴埔", "23"): ["石榴埔村23號"],
    ("石榴埔", "42"): ["石榴埔村42號"],
    ("莫家村", "祠"): ["祠堂", "裕生堂"],
    ("莫家村", "9"): ["吳嬸"],
}

DIGITS = "〇一二三四五六七八九"
CN_NUM = "〇一二三四五六七八九十"


def cn2int(text):
    text = text.strip()
    if text.isdigit():
        return int(text)
    if not text or any(ch not in CN_NUM for ch in text):
        return None
    if text == "十":
        return 10
    if text.startswith("十"):
        return 10 + (DIGITS.index(text[1]) if len(text) > 1 else 0)
    if "十" in text:
        head, tail = text.split("十", 1)
        return DIGITS.index(head) * 10 + (DIGITS.index(tail) if tail else 0)
    return DIGITS.index(text)


LISTED = re.compile(r"((?:[0-9]{1,2}[、,，]){1,8}[0-9]{1,2})\s*號")
ARABIC = re.compile(r"(?<![0-9])(\d{1,2})\s*號")
NO_FORM = re.compile(r"No\.?\s*(\d{1,2})(?![0-9])")
CHINESE = re.compile(r"(?<![%s])([%s]{1,3})\s*號" % (CN_NUM, CN_NUM))
IMAGE_NOTE = re.compile(r"^【(?:圖像|地圖|圖)[^】]*】")

KIND_LABEL = {
    "house": "屋舍",
    "shrine": "神位",
    "hall": "堂／祠",
    "facility": "設施",
    "person": "人家",
}


def load_passages():
    raw = io.open(NOTES, encoding="utf-8").read()
    payload = json.loads(raw.split("window.T03NOTES=", 1)[1].strip().rstrip(";"))
    by_village = {}
    for p in payload["passages"]:
        by_village.setdefault(p["v"], []).append(p)
    return payload, by_village


def snippet(text, at, width=190):
    """Cut a readable window around the match, on sentence-ish boundaries."""
    if len(text) <= width:
        return text
    start = max(0, at - 70)
    # move the start forward to the nearest full stop or line break
    window = text[start:start + width]
    lead = None
    for sep in ("。", "\n", "；", "，"):
        cut = window.find(sep)
        if 12 <= cut <= 70:
            lead = cut + 1
            break
    if lead:
        start += lead
    out = text[start:start + width].strip()
    if start > 0:
        out = "…" + out
    if start + width < len(text):
        out = out + "…"
    return out


def find_hits(village, code, label, passages):
    """Return passages that mention this point, best first."""
    hits = []
    seen = set()
    want = None
    if code.isdigit():
        want = int(code)
    # Codes and curated strings only: a bare margin note such as 「村長」 or
    # 「公廁」 would otherwise pull in every unrelated mention.
    terms = TERMS.get((village, code), [])

    for p in passages:
        text = p["text"]
        at = -1
        score = 0

        # 1. explicit strings ("石榴埔村42號", "鄭滿洪", "羣英堂" …)
        for term in terms:
            pos = text.find(term)
            if pos >= 0:
                at, score = pos, 3
                break

        # 2. the drawn number, in arabic or Chinese numerals
        if at < 0 and want is not None:
            for m in ARABIC.finditer(text):
                if int(m.group(1)) == want:
                    at, score = m.start(), 2
                    break
            if at < 0:
                for m in LISTED.finditer(text):
                    parts = re.split(r"[、,，]", m.group(1))
                    if str(want) in parts:
                        at, score = m.start(), 2
                        break
            if at < 0:
                for m in NO_FORM.finditer(text):
                    if int(m.group(1)) == want:
                        at, score = m.start(), 2
                        break
            if at < 0:
                for m in CHINESE.finditer(text):
                    if cn2int(m.group(1)) == want:
                        at, score = m.start(), 2
                        break

        # 3. circled letters (ⓐ … ⓔ)
        if at < 0 and len(code) == 1 and code.isalpha():
            circled = chr(0x24D0 + ord(code.lower()) - ord("a"))
            pos = text.find(circled)
            if pos >= 0:
                at, score = pos, 3

        if at < 0:
            continue
        if IMAGE_NOTE.match(text):        # legend of the sketch itself
            score -= 2
        key = (p["page"], p["i"])
        if key in seen:
            continue
        seen.add(key)
        hits.append((score, p, at))

    hits.sort(key=lambda h: (-h[0], 0 if h[1]["page"].isdigit() else 1,
                             int(h[1]["page"]) if str(h[1]["page"]).isdigit() else 99))
    kept = []
    per_page = {}
    for score, p, at in hits:
        page = str(p["page"])
        if per_page.get(page, 0) >= 2:
            continue
        per_page[page] = per_page.get(page, 0) + 1
        kept.append((score, p, at))
        if len(kept) >= 5:
            break
    return [
        {
            "i": p["i"],
            "file": p["file"],
            "page": p["page"],
            "mark": p["mark"],
            "at": at,
            "text": snippet(p["text"], at),
            "mapNote": bool(IMAGE_NOTE.match(p["text"])),
        }
        for _, p, at in kept
    ]


def main():
    payload, by_village = load_passages()
    villages = {}
    flat = []

    for village, doc, page, rows in VILLAGES:
        passages = by_village.get(village, [])
        points = []
        for code, label, kind, lat, lng in rows:
            hits = find_hits(village, code, label, passages)
            point = {
                "id": "%s-%s" % (village, code),
                "village": village,
                "doc": doc,
                "code": code,
                "label": label,
                "kind": kind,
                "kindLabel": KIND_LABEL[kind],
                "who": WHO.get((village, code), ""),
                "lat": lat,
                "lng": lng,
                "hits": hits,
            }
            points.append(point)
            flat.append(point)
        villages[village] = {
            "village": village,
            "doc": doc,
            "page": page,
            "points": points,
            "matched": sum(1 for p in points if p["hits"]),
        }

    out = {
        "generated": "2026-12-01",
        "source": "校對稿首頁手繪平面圖編號 + 田野筆記原文",
        "villages": villages,
        "points": flat,
    }

    body = json.dumps(out, ensure_ascii=False, separators=(",", ":"))
    io.open(OUT, "w", encoding="utf-8").write("window.T03HOUSES=%s;\n" % body)

    for name, v in villages.items():
        print("%-4s %2d points, %2d with text — %s" % (
            name, len(v["points"]), v["matched"], os.path.basename(OUT)))
    print("total", len(flat), "points;", os.path.getsize(OUT) // 1024, "KB")


if __name__ == "__main__":
    main()
