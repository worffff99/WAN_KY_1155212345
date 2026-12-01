#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Build the interpersonal relationship graph for the T03 archive.

Source   : notes-data.js (window.T03NOTES, 392 passages from the proofed OCR)
Output   : people-data.js (window.T03PEOPLE)

Method (documented in the UI as well)
-------------------------------------
* Each field-note section (I1, J3, K7, M2, O1, P1, Q1 …) is one interview.
  The person named in its opening line is the informant (受訪者).
* 3 points for every time an informant's interview names another person in
  the village register.  Mentions are counted per occurrence and resolved
  section by section, so that "孔伯" inside J1 means 孔吉祥 while "孔伯"
  inside J3 means the other 孔伯 (81).
* 1 point for every activity / place both people talk about (侯王廟, 祠堂,
  神位, 水井, 過繼, 分家, 新年 …).  A person who was never interviewed is
  credited with the activities / places mentioned in the passages that name
  them.
* Score(A,B) = 3 × (mentions A→B + mentions B→A) + |places(A) ∩ places(B)|.

The register is curated by hand from the interview headers; OCR variants and
the recorders' own names are deliberately excluded.  Everything the script
cannot resolve is left out rather than guessed.
"""
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
NOTES = HERE / "notes-data.js"
OUT = HERE / "people-data.js"

MENTION_POINTS = 3
SHARED_POINTS = 1


# --------------------------------------------------------------------------
# 1. Person register
# --------------------------------------------------------------------------
# aliases: list of (pattern, scope).  scope = None (everywhere) or a set of
# section codes / village names in which the alias is valid.
#   ("孔伯", {"sections": {"J3"}})   only inside J3
#   ("村長", {"villages": {"上嶺皮"}})  only in 上嶺皮 sections
# `sections` marks the interview the person answered; `house` links a point
# from houses-data.js to its owner.

P = lambda **kw: kw

PEOPLE = [
    # ---------------- 上嶺皮 (T03D02) ----------------
    P(id="ho-kam-tai", name="何金娣", village="上嶺皮", role="村民 · 清潔工",
      sections=["I1"], aliases=[("何金娣", None)], age="60",
      note="村內清潔工三十餘年，負責石榴埔、南峰峯、牛坳道路及兩個公廁。"),
    P(id="lee-sin-sang", name="李先生", village="上嶺皮", role="福記號老闆 · 李老太之子",
      sections=["I2"], aliases=[("李先生", None), ("福記號老闆", None)], age="60 餘",
      note="福記號士多經營四十一年，代理李錦記蠔油、阿波羅雪糕。"),
    P(id="kong-tai-sheung", name="鄺太", village="上嶺皮", role="李老太孫女",
      sections=["I3"], aliases=[("鄺太", None)], age="37",
      note="李先生的細女，居沙田富豪花園。"),
    P(id="lee-lo-tai", name="李老太", village="上嶺皮", role="村民 · 本姓鄭",
      sections=["I4"], aliases=[("李老太", None)], age="84",
      note="福記號李家長輩，訪談以婚姻、新年及孫輩為主。", house=["上嶺皮-李"]),
    P(id="ho-fuk-lam", name="何福林", village="上嶺皮", role="村民 · 何伯 No.50",
      sections=["I5"], aliases=[("何福林", None), ("何伯", None)], age="64",
      note="前打石工，五十餘歲退休；屋為三層非祖屋。", house=["上嶺皮-何"]),
    P(id="cheng-mun-hung", name="鄭滿洪", village="上嶺皮", role="村代表 · 1968 年起任村長",
      sections=["I11"], aliases=[("鄭滿洪", None), ("村長", {"villages": {"上嶺皮"}}),
                                 ("村代表", {"villages": {"上嶺皮"}})], age="61",
      note="居羣英堂隔鄰；訪談論過繼、丁屋、分家與侯王廟。", house=["上嶺皮-鄭", "上嶺皮-堂"]),

    # ---------------- 下嶺皮 (T03D03) ----------------
    P(id="hung-kat-cheung", name="孔吉祥", village="下嶺皮", role="村民 · 孔伯（85）",
      sections=["J1"], aliases=[("孔吉祥", None), ("孔伯", {"sections": {"J1"}})], age="85",
      note="獨居祖屋，十八歲起做緝私、水手，後轉餐館。"),
    P(id="yeung-sin-sang", name="楊先生", village="下嶺皮", role="村民 · 38 號",
      sections=["J2"], aliases=[("楊先生", None)], age="40 餘",
      note="做過印刷、五金、海員二十餘年，現做散工。"),
    P(id="hung-bak-81", name="孔伯（81 歲）", village="下嶺皮", role="村民 · 歸美華僑",
      sections=["J3"], aliases=[("孔伯", {"sections": {"J3"}})], age="81",
      note="1945 年赴美，1980 年回港；有一姐嫁上嶺皮。"),
    P(id="fung-kiu", name="馮嬌", village="下嶺皮", role="村民 · 獨居",
      sections=["J4"], aliases=[("馮嬌", None)], age="75",
      note="育一子一女，皆遷出；受訪時在屋前種生菜、養雞。"),
    P(id="chung-lo-tai", name="鍾老太", village="下嶺皮", role="村民 · 本姓羅 · 石門甲人",
      sections=["J5"], aliases=[("鍾老太", None)], age="70",
      note="獨居，育一子一女；十二月初一因天雨未去侯王廟。"),
    P(id="cheung-mei-lai", name="張美拉", village="下嶺皮", role="村民 · 天主教徒",
      sections=["J6"], aliases=[("張美拉", None)], age="75",
      note="夫姓孔，夫與妾侍同住；本身是大澳人。"),
    P(id="hung-tai-61", name="孔太（61 歲）", village="下嶺皮", role="村民 · 香港嫁入",
      sections=["J7"], aliases=[("孔太", {"sections": {"J7"}})], age="61",
      note="原居香港，經媒人介紹嫁入東涌，前在葵芳酒樓賣點心。"),

    # ---------------- 黃家圍 (T03D04) ----------------
    P(id="wong-tai-lee", name="黃太（李氏）", village="黃家圍", role="村民 · 沙螺灣人",
      sections=["K2"], aliases=[("黃太", {"sections": {"K2"}})], age="",
      note="沙螺灣人，姓李；K2 訪談以家庭類型為主。"),
    P(id="wong-wai-man", name="黃偉民", village="黃家圍", role="村民 · 24 歲",
      sections=["K3"], aliases=[("黃偉民", None)], age="24",
      note="與父母、婆婆、兄弟妹同住，受訪時回來度假。"),
    P(id="wong-sin-sang-72", name="黃先生（72 歲）", village="黃家圍", role="村民 · 與黃太同住",
      sections=["K4"], aliases=[("黃先生", {"sections": {"K4", "K5"}})], age="72",
      note="去年才回大嶼山居住，夫婦種菜養雞自用。"),
    P(id="wong-tai-63", name="黃太（63 歲）", village="黃家圍", role="村民 · 黃先生之妻",
      sections=["K4"], aliases=[("黃太", {"sections": {"K4"}}), ("黃太太", None)], age="63",
      note="與黃先生同住；逢做時做節到龍井頭神位①拜祭。"),
    P(id="wong-sin-sang-son", name="黃先生之長子", village="黃家圍", role="村民 · 酒樓工作",
      sections=["K5"], aliases=[("黃先生K4之大兒子", None)], age="30–40",
      note="放假回村探父母；認為圍中所有成員都是「屋企人」。"),
    P(id="wong-shu-sang", name="黃樹生", village="黃家圍", role="村民 · 神位記錄",
      sections=["K6"], aliases=[("黃樹生", None)], age="",
      note="K6 記錄其家中神位。"),
    P(id="wong-shu-yung", name="黃樹榕", village="黃家圍", role="村民 · 76 歲",
      sections=["K7"], aliases=[("黃樹榕", None)], age="76",
      note="住 C₁ 屋，另有 C₂ 丁屋；會到龍井頭拜大王爺。"),
    P(id="wong-shu-yung-son", name="黃樹榕之兒子", village="黃家圍", role="村民 · 居屯門",
      sections=["K8"], aliases=[("黃樹榕之兒子", None)], age="",
      note="過時節及侯王誕回東涌。"),
    P(id="wong-kit-lam", name="黃結林", village="黃家圍", role="村長 · 黃家圍及龍井頭",
      sections=["K9"], aliases=[("黃結林", None),
                                ("村長", {"villages": {"黃家圍", "龍井頭"}})], age="66",
      note="1972 年任村長，1974 年起任鄉事委員會副主席；三村聯合公所與分家習俗的主要報道人。"),
    P(id="wong-kit-lam-daughter", name="黃結林之細女", village="黃家圍", role="村民 · 居屯門",
      sections=["K10"], aliases=[("黃結林之細女", None), ("黃結林村長之女兒", None)], age="20 餘",
      note="前年結婚，現住屯門；談年青一代到香港做工。"),
    P(id="wong-sin-sang-k11", name="黃先生（侯王廟旁）", village="黃家圍", role="村民 · 原居民",
      sections=["K11"], aliases=[("黃先生", {"sections": {"K11"}})], age="",
      note="1963 年石壁水塘建成、水源斷絕後到香港開工廠。"),

    # ---------------- 石榴埔 (T03D06) ----------------
    P(id="law-tsei-kwan", name="羅際群", village="石榴埔", role="村民 · 42 號",
      sections=["M1"], aliases=[("羅際群", None)], age="70 餘",
      note="居 42 號，鄰漢輝渡假屋。", house=["石榴埔-42"]),
    P(id="law-cheung-shi", name="羅張氏（婁婆）", village="石榴埔", role="村民 · 3 號",
      sections=["M2"], aliases=[("羅張氏", None), ("婁婆", None)], age="65",
      note="3 號住戶，受訪兩次。", house=["石榴埔-3"]),
    P(id="lee-po-po", name="李婆婆（羅門李氏）", village="石榴埔", role="村民 · 6 號",
      sections=["M3", "M8"], aliases=[("李婆婆", None)], age="",
      note="6 號住戶，另於 1 月 9 日再受訪。", house=["石榴埔-6"]),
    P(id="law-kam-fai", name="羅錦輝", village="石榴埔", role="村長 · 原名羅金帶",
      sections=["M4"], aliases=[("羅錦輝", None),
                                ("村長", {"villages": {"石榴埔"}})], age="",
      note="石榴埔村長、東涌鄉事委員會總務、新界鄉議局議員；1964 年起在美國波士頓經營餐飲。",
      house=["石榴埔-23"]),
    P(id="law-kam-tai", name="羅金帶", village="石榴埔", role="村民 · 羅錦輝之母",
      sections=["M5"], aliases=[("羅金帶", None)], age="67",
      note="羅錦輝之母，家系圖顯示女兒嫁往莫家村、兒子娶莫家村姑娘。"),
    P(id="yu-kam-fai", name="余錦輝", village="石榴埔", role="村民 · 37 號",
      sections=["M6"], aliases=[("余錦輝", None)], age="67",
      note="東莞來港，曾任啟德機場散工，後轉元朗種田。"),
    P(id="kwok-po-po-slp", name="郭婆婆", village="石榴埔", role="村民 · 8–10 號",
      sections=["M7"], aliases=[("郭婆婆", {"villages": {"石榴埔"}})], age="80 餘",
      note="夫姓羅，居 8、9、10 號。", house=["石榴埔-8", "石榴埔-9", "石榴埔-10"]),

    # ---------------- 莫家村 (T03D08) ----------------
    P(id="mok-shu-ling", name="莫樹玲", village="莫家村", role="村代表 · 村長",
      sections=["O1"], aliases=[("莫樹玲", None), ("樹玲", None),
                                ("村長", {"villages": {"莫家村"}})], age="65",
      note="莫家村村代表，莫裕生後人；訪談涵蓋宗族、分家、命名、祭祖與炮會。",
      house=["莫家村-32", "莫家村-17"]),
    P(id="mok-lo-yuk-mui", name="莫羅玉妹", village="莫家村", role="莫樹玲之妻 · 石榴埔嫁入",
      sections=["O1"], aliases=[("莫羅玉妹", None), ("羅玉妹", None), ("莫太", None),
                                ("莫太太", None)], age="60",
      note="原居石榴埔，嫁入莫家村；口述石榴埔舊日巫醫及自己幫鄧聰工作的經過。",
      house=["莫家村-32"]),
    P(id="mok-shu-sang", name="莫樹生", village="莫家村", role="村民 · 莫樹玲堂兄",
      sections=[], aliases=[("莫樹生", None)], age="",
      note="受訪當日做三七，全村子侄回村。"),
    P(id="mok-hing-choi", name="莫興財", village="莫家村", role="村民",
      sections=[], aliases=[("莫興財", None)], age="",
      note="回村參加三七；鄧聰曾住其屋。"),
    P(id="ng-sim", name="吳嬸", village="莫家村", role="村民",
      sections=["O2"], aliases=[("吳嬸", None)], age="",
      note="O2 受訪者。", house=["莫家村-9"]),
    P(id="kwok-po-po-mk", name="郭婆婆（莫家村）", village="莫家村", role="村民 · 看屋",
      sections=["O3", "O4"], aliases=[("郭婆婆", {"villages": {"莫家村"}})], age="",
      note="莫家村 30 號屋主不在家時代為看屋。"),
    P(id="wong-fo-lan", name="黃火蘭", village="莫家村", role="村民 · 7 號",
      sections=["O5"], aliases=[("黃火蘭", None)], age="75",
      note="7 號住戶。", house=["莫家村-7"]),

    # ---------------- 石門甲 (T03D09) ----------------
    P(id="law-bak", name="羅伯", village="石門甲", role="村民 · 10 號",
      sections=["P1"], aliases=[("羅伯", None)], age="80 餘",
      note="10 號住戶；談華都福利金與村中青年外遷。"),
    P(id="chong-chu-choi", name="莊朱才", village="石門甲", role="村長 · 21 號",
      sections=["P2"], aliases=[("莊朱才", None),
                                ("村長", {"villages": {"石門甲"}})], age="",
      note="石門甲村長，21 號；家有八名子女。"),
    P(id="chong-sai-hung", name="莊世雄", village="石門甲", role="村民 · 村長次子",
      sections=["P2"], aliases=[("莊世雄", None)], age="18",
      note="莊朱才次子，一併受訪。"),

    # ---------------- 龍井頭 (T03D10) ----------------
    P(id="chan-bak", name="陳伯", village="龍井頭", role="村民 · 屋 ⓐ",
      sections=["Q1"], aliases=[("陳伯", None)], age="80",
      note="與太太同住，下層分租電燈公司工人；年青時當海員。", house=["龍井頭-a"]),
    P(id="chan-lo-tai", name="陳老太", village="龍井頭", role="村民 · 屋 ⓑ · 下嶺皮人",
      sections=["Q3"], aliases=[("陳老太", None)], age="80",
      note="獨居，種菜養雞；本是下嶺皮人，十八歲嫁入龍井頭。", house=["龍井頭-b"]),

    # ---------------- 關聯人物（非村民） ----------------
    P(id="tang-chung", name="鄧聰", village="（村外）", role="關聯人物 · 僱主",
      sections=[], aliases=[("鄧聰", None)], age="",
      note="莫太原替他工作；曾住莫興財之屋。"),
]

EXTERNAL = {"tang-chung"}

# Kinship stated in the notes ("李老太的兒子", "羅錦輝（娶莫家村的姑娘）",
# "堂兄莫樹生" …).  Drawn as a dotted line and NOT scored: the score above is
# only about who is named and what is talked about.
KIN = [
    ("lee-lo-tai", "lee-sin-sang", "母子"),
    ("lee-lo-tai", "kong-tai-sheung", "祖孫"),
    ("lee-sin-sang", "kong-tai-sheung", "父女"),
    ("mok-shu-ling", "mok-lo-yuk-mui", "夫妻"),
    ("mok-shu-ling", "mok-shu-sang", "堂兄弟"),
    ("wong-sin-sang-72", "wong-tai-63", "夫妻"),
    ("wong-sin-sang-72", "wong-sin-sang-son", "父子"),
    ("wong-tai-63", "wong-sin-sang-son", "母子"),
    ("wong-kit-lam", "wong-kit-lam-daughter", "父女"),
    ("wong-shu-yung", "wong-shu-yung-son", "父子"),
    ("law-kam-fai", "law-kam-tai", "母子"),
    ("chong-chu-choi", "chong-sai-hung", "父子"),
]

# Sections that exist in the notes but whose informant is not named in the
# header.  They are kept out of the register so that no edge is invented.
#   I10 (上嶺皮, 未記名青年) · Q2 (龍井頭, 屋 ⓐ 青年)

SECTION_RE = re.compile(r"^\s*([A-Z])\s?(\d+)")


# --------------------------------------------------------------------------
# 2. Activities / places
# --------------------------------------------------------------------------
# One entry per category: (label, regex).  Patterns are matched on the raw
# passage text; each category counts at most once per person.
PLACES = [
    ("侯王廟／侯王誕", r"侯王廟|侯王誕|侯王爺|侯王"),
    ("祠堂／公所", r"祠堂|宗祠|公所|裕生堂"),
    ("神位／地主", r"神位|地主|灶君|天神|門口公|開門公|水井公|伯公|大王爺"),
    ("水井", r"水井|井邊|井水"),
    ("天后／天后誕", r"天后"),
    ("東涌道／東涌路", r"東涌道|東涌路"),
    ("墟市／街市", r"墟市|街市|東涌墟|趁墟"),
    ("農耕", r"耕田|耕種|種田|種菜|農地|禾田|田裡|田裏|插秧"),
    ("出海／海員", r"海員|出海|漁船|捕魚|行船|水手"),
    ("機場／啟德", r"機場|啟德"),
    ("新市鎮／收地", r"新市鎮|收地|賠償|搬遷|拆遷|發展大嶼山"),
    ("過繼／過房", r"過繼|過房|承繼|上契"),
    ("分家", r"分家|分身家"),
    ("婚嫁／擺酒", r"結婚|嫁入|嫁往|娶|擺酒|花轎|新娘|媒人"),
    ("喪葬／拜山", r"拜山|清明|重陽|山墳|金塔|葬|三七|執骨"),
    ("新年／節慶", r"新年|過年|團年|年初[一二三]|年廿|年三十|做節|中秋"),
    ("神功戲／打醮", r"神功戲|打醮|炮會|太平清醮"),
    ("丁屋／建屋", r"丁屋|建屋|起屋|搭棚"),
    ("移民／出洋", r"英國|美國|荷蘭|移民|出洋|唐人街"),
    ("讀書／學校", r"學校|讀書|中學|小學|幼稚園"),
    ("工作／生計", r"工作|做工|工廠|酒樓|餐館|清潔|散工|退休|生意"),
    ("宗族／祭祖", r"祭祖|太公|族譜|宗族|拜祖先|分豬肉|子侄"),
]
PLACE_RE = [(label, re.compile(pat)) for label, pat in PLACES]


# --------------------------------------------------------------------------
# 3. Load notes
# --------------------------------------------------------------------------
def load_notes():
    raw = NOTES.read_text(encoding="utf-8")
    i = raw.index("window.T03NOTES=")
    body = raw[i + len("window.T03NOTES="):].strip().rstrip(";")
    return json.loads(body)


def section_of(passage, last):
    m = SECTION_RE.match(passage.get("mark") or "")
    if m:
        return m.group(1) + m.group(2)
    return last


def main():
    notes = load_notes()
    passages = notes["passages"]

    # section code per passage (carry forward when the mark is blank)
    last = {}
    for p in passages:
        key = (p["v"], p["file"])
        code = section_of(p, last.get(key, ""))
        p["_sec"] = code
        last[key] = code

    by_id = {p["id"]: p for p in PEOPLE}
    # alias table: (regex, person, scope)
    aliases = []
    for person in PEOPLE:
        for pattern, scope in person["aliases"]:
            aliases.append({
                "re": re.compile(re.escape(pattern)),
                "text": pattern,
                "person": person["id"],
                "sections": set(scope["sections"]) if scope and "sections" in scope else None,
                "villages": set(scope["villages"]) if scope and "villages" in scope else None,
            })
    # longest alias first so 莫羅玉妹 beats 莫太, 黃結林 beats 村長
    aliases.sort(key=lambda a: -len(a["text"]))

    def eligible(alias, passage):
        if alias["sections"] is not None and passage["_sec"] not in alias["sections"]:
            return False
        if alias["villages"] is not None and passage["v"] not in alias["villages"]:
            return False
        return True

    # ---------------------------------------------------------------- mentions
    # mention[(speaker, other)] = [passage indices]
    mention = defaultdict(list)
    # who is named in each passage (for people who were never interviewed)
    named_in = defaultdict(set)

    for idx, p in enumerate(passages):
        text = p["text"]
        taken = [False] * len(text)
        speakers = SECTION_INFORMANTS.get((p["v"], p["_sec"]), [])
        for alias in aliases:
            if not eligible(alias, p):
                continue
            for m in alias["re"].finditer(text):
                s, e = m.span()
                if any(taken[s:e]):
                    continue
                for k in range(s, e):
                    taken[k] = True
                named_in[alias["person"]].add(idx)
                # informants of this section
                for speaker in speakers:
                    if speaker != alias["person"]:
                        mention[(speaker, alias["person"])].append(idx)

    # A section answered by two people (O1 莫樹玲／莫羅玉妹; K4 黃先生／黃太)
    # cannot attribute individual sentences to one voice, so the pair's own
    # section is not evidence of one mentioning the other.
    for p in passages:
        speakers = SECTION_INFORMANTS.get((p["v"], p["_sec"]), [])
        for a in speakers:
            for b in speakers:
                if a != b:
                    mention.pop((a, b), None)

    # Cap one long section at five counted mentions so a single genealogical
    # page cannot dominate the whole graph.
    for key, idxs in list(mention.items()):
        per = Counter(idx for idx in idxs)
        capped = []
        for i, n in per.items():
            capped.extend([i] * min(n, 5))
        mention[key] = capped

    # ------------------------------------------------------------------ places
    # A's own interview, and — for people who were never interviewed — only the
    # passages that actually name them, so that a one-line mention cannot
    # inherit every topic of the section.
    def categories(indices):
        found = {}
        for i in indices:
            for label, rx in PLACE_RE:
                if rx.search(passages[i]["text"]):
                    found.setdefault(label, i)
        return found

    own_idx = {}
    for person in PEOPLE:
        secs = set(person["sections"])
        own_idx[person["id"]] = [
            i for i, q in enumerate(passages)
            if q["_sec"] in secs and q["v"] == person["village"]
        ]

    place_of = {}
    place_ev = {}
    for person in PEOPLE:
        pid = person["id"]
        idxs = own_idx[pid] if person["sections"] else sorted(named_in.get(pid, set()))
        found = categories(idxs)
        place_of[pid] = set(found)
        for label, i in found.items():
            place_ev[(pid, label)] = i

    # ------------------------------------------------------------------- edges
    # Only pairs with a textual link in the notes become edges: one names the
    # other, they answered the same interview, or they keep the same house.
    # Sharing 侯王廟 with someone never named in the same record is not a
    # relationship, it is just a common topic.
    candidates = set()
    for (a, b) in mention:
        candidates.add(tuple(sorted((a, b))))
    all_ids = [p["id"] for p in PEOPLE]
    for i in range(len(all_ids)):
        for j in range(i + 1, len(all_ids)):
            candidates.add(tuple(sorted((all_ids[i], all_ids[j]))))
    for p in passages:
        speakers = SECTION_INFORMANTS.get((p["v"], p["_sec"]), [])
        for i in range(len(speakers)):
            for j in range(i + 1, len(speakers)):
                candidates.add(tuple(sorted((speakers[i], speakers[j]))))
    house_owner = defaultdict(set)
    for person in PEOPLE:
        for h in person.get("house", []):
            house_owner[h].add(person["id"])
    for owners in house_owner.values():
        for a in owners:
            for b in owners:
                if a < b:
                    candidates.add((a, b))

    sec_set = {}
    for (v, s), speakers in SECTION_INFORMANTS.items():
        for pid in speakers:
            sec_set.setdefault(pid, set()).add((v, s))

    edges = []
    ids = [p["id"] for p in PEOPLE]
    for a, b in sorted(candidates):
        ma = mention.get((a, b), [])
        mb = mention.get((b, a), [])
        shared = sorted(place_of[a] & place_of[b])
        # A direct naming always counts.  Two people who never name each other
        # only get a line when they share at least six topics — below that it
        # is the common vocabulary of the valley, not a relationship.
        if not (ma or mb) and len(shared) < 6:
            continue
        w = MENTION_POINTS * (len(ma) + len(mb)) + SHARED_POINTS * len(shared)
        if w <= 0:
            continue
        ev = []
        for i in (ma + mb)[:6]:
            ev.append({
                "p": i,
                "by": a if i in ma else b,
                "name": by_id[a if i in ma else b]["name"],
            })
        edges.append({
            "a": a, "b": b, "w": w,
            "mab": len(ma), "mba": len(mb),
            "shared": shared,
            "same": by_id[a]["village"] == by_id[b]["village"],
            "kind": "mention" if (ma or mb) else "topic",
            "co": bool(sec_set.get(a, set()) & sec_set.get(b, set())),
            "ev": ev,
            "pev": {s: place_ev.get((a, s), place_ev.get((b, s))) for s in shared},
        })
    edges.sort(key=lambda e: -e["w"])

    # per-person aggregates
    tie = defaultdict(list)
    for e in edges:
        tie[e["a"]].append({"to": e["b"], "w": e["w"], "ma": e["mab"], "mb": e["mba"],
                            "shared": e["shared"], "same": e["same"]})
        tie[e["b"]].append({"to": e["a"], "w": e["w"], "ma": e["mba"], "mb": e["mab"],
                            "shared": e["shared"], "same": e["same"]})
    for pid in tie:
        tie[pid].sort(key=lambda t: -t["w"])

    persons = []
    kin_of = defaultdict(list)
    for a, b, label in KIN:
        kin_of[a].append({"to": b, "label": label})
        kin_of[b].append({"to": a, "label": label})
    for person in PEOPLE:
        pid = person["id"]
        own = [i for i, p in enumerate(passages) if p["_sec"] in set(person["sections"]) and p["v"] == person["village"]]
        named = sorted(named_in.get(pid, set()))
        persons.append({
            "id": pid,
            "name": person["name"],
            "village": person["village"],
            "role": person["role"],
            "age": person["age"],
            "note": person["note"],
            "sections": person["sections"],
            "house": person.get("house", []),
            "external": pid in EXTERNAL,
            "asked": bool(person["sections"]),
            "own": own[:1],
            "named": named[:4],
            "places": sorted(place_of[pid]),
            "ties": tie.get(pid, [])[:8],
            "degree": sum(1 for e in edges if e["a"] == pid or e["b"] == pid),
            "kin": kin_of.get(pid, []),
        })

    # ------------------------------------------------------------------ output
    villages = {}
    for person in persons:
        if person["external"]:
            continue
        v = villages.setdefault(person["village"], {"village": person["village"], "persons": [], "edges": []})
        v["persons"].append(person["id"])
    for e in edges:
        va, vb = by_id[e["a"]]["village"], by_id[e["b"]]["village"]
        if va == vb and va in villages:
            villages[va]["edges"].append({"a": e["a"], "b": e["b"], "w": e["w"]})

    # cross-village pairs: a person named in another village's records
    cross_v = Counter()
    cross_examples = defaultdict(list)
    for pid, idxs in named_in.items():
        home = by_id[pid]["village"]
        for i in idxs:
            other = passages[i]["v"]
            if other != home and other in villages and home in villages:
                key = tuple(sorted((home, other)))
                cross_v[key] += 1
                if len(cross_examples[key]) < 3:
                    cross_examples[key].append({"p": i, "who": by_id[pid]["name"], "v": other})

    data = {
        "generated": "2026-12-01",
        "source": "校對TXT（T03D02–T03D10）× 首頁手繪平面圖",
        "method": {
            "mention": MENTION_POINTS,
            "shared": SHARED_POINTS,
            "note": "分數＝3×雙方互相提及次數＋共同提及的活動／地方數。分節（I1、J3、K7…）判定受訪者；未受訪者以其被提及段落所談的活動／地方為準。",
        },
        "persons": persons,
        "edges": [{k: e[k] for k in ("a", "b", "w", "mab", "mba", "shared", "same", "kind", "co", "ev")} for e in edges],
        "kin": [{"a": a, "b": b, "label": label} for a, b, label in KIN],
        "villages": villages,
        "cross": [
            {"a": k[0], "b": k[1], "n": n, "ev": cross_examples[k]}
            for k, n in cross_v.most_common()
        ],
        "places": [label for label, _ in PLACES],
        "stats": {
            "persons": len(persons),
            "edges": len(edges),
            "crossEdges": sum(1 for e in edges if not e["same"]),
            "max": edges[0]["w"] if edges else 0,
        },
    }

    js = "/* Generated by build_people_graph.py — do not edit by hand. */\n"
    js += "window.T03PEOPLE=" + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n"
    OUT.write_text(js, encoding="utf-8")

    # -------------------------------------------------------------- diagnostics
    print(f"persons {len(persons)}  edges {len(edges)}  cross {data['stats']['crossEdges']}")
    print("top edges:")
    for e in edges[:18]:
        print(f"  {e['w']:3d}  {by_id[e['a']]['name']:12s} × {by_id[e['b']]['name']:12s}"
              f"  m={e['mab']}/{e['mba']} shared={len(e['shared'])} {','.join(e['shared'][:3])}")
    print("unlinked persons:")
    for p in persons:
        if p["degree"] == 0:
            print("  ", p["village"], p["name"], "asked" if p["asked"] else "")
    print("cross-village pairs:")
    for k, n in cross_v.most_common(8):
        print("  ", k, n)
    print("wrote", OUT)


# Informants per (village, section).  Kept next to the register so the mapping
# is auditable: I2's respondent is 李先生 (福記號), K4's is the couple.
SECTION_INFORMANTS = {}
for _p in PEOPLE:
    for _s in _p["sections"]:
        pass
SECTION_INFORMANTS = {
    ("上嶺皮", "I1"): ["ho-kam-tai"],
    ("上嶺皮", "I2"): ["lee-sin-sang"],
    ("上嶺皮", "I3"): ["kong-tai-sheung"],
    ("上嶺皮", "I4"): ["lee-lo-tai"],
    ("上嶺皮", "I5"): ["ho-fuk-lam"],
    ("上嶺皮", "I11"): ["cheng-mun-hung"],
    ("下嶺皮", "J1"): ["hung-kat-cheung"],
    ("下嶺皮", "J2"): ["yeung-sin-sang"],
    ("下嶺皮", "J3"): ["hung-bak-81"],
    ("下嶺皮", "J4"): ["fung-kiu"],
    ("下嶺皮", "J5"): ["chung-lo-tai"],
    ("下嶺皮", "J6"): ["cheung-mei-lai"],
    ("下嶺皮", "J7"): ["hung-tai-61"],
    ("黃家圍", "K2"): ["wong-tai-lee"],
    ("黃家圍", "K3"): ["wong-wai-man"],
    ("黃家圍", "K4"): ["wong-sin-sang-72", "wong-tai-63"],
    ("黃家圍", "K5"): ["wong-sin-sang-son"],
    ("黃家圍", "K6"): ["wong-shu-sang"],
    ("黃家圍", "K7"): ["wong-shu-yung"],
    ("黃家圍", "K8"): ["wong-shu-yung-son"],
    ("黃家圍", "K9"): ["wong-kit-lam"],
    ("黃家圍", "K10"): ["wong-kit-lam-daughter"],
    ("黃家圍", "K11"): ["wong-sin-sang-k11"],
    ("石榴埔", "M1"): ["law-tsei-kwan"],
    ("石榴埔", "M2"): ["law-cheung-shi"],
    ("石榴埔", "M3"): ["lee-po-po"],
    ("石榴埔", "M4"): ["law-kam-fai"],
    ("石榴埔", "M5"): ["law-kam-tai"],
    ("石榴埔", "M6"): ["yu-kam-fai"],
    ("石榴埔", "M7"): ["kwok-po-po-slp"],
    ("石榴埔", "M8"): ["lee-po-po"],
    ("莫家村", "O1"): ["mok-shu-ling", "mok-lo-yuk-mui"],
    ("莫家村", "O2"): ["ng-sim"],
    ("莫家村", "O3"): ["kwok-po-po-mk"],
    ("莫家村", "O4"): ["kwok-po-po-mk"],
    ("莫家村", "O5"): ["wong-fo-lan"],
    ("石門甲", "P1"): ["law-bak"],
    ("石門甲", "P2"): ["chong-chu-choi", "chong-sai-hung"],
    ("龍井頭", "Q1"): ["chan-bak"],
    ("龍井頭", "Q3"): ["chan-lo-tai"],
}

if __name__ == "__main__":
    main()
