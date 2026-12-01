#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Rebuild the per-village word co-occurrence graphs from the proof-read OCR.

Method (mirrors the note printed on the original village pages)
-------------------------------------------------------------
* Each page of the proof-read transcripts is split into sentences; every
  sentence becomes one quotable line ("quote") and keeps its page reference.
* A sentence is split into clauses at ，、；：！？ and brackets before
  segmentation, so a clause boundary does not glue two words together.
* Each clause is segmented with jieba (custom dictionary for T03 place names
  and ritual/kinship terms). Stopwords, punctuation, numbers and stray Latin
  are dropped; single-character words survive only from a short whitelist of
  content characters (屋、拜、炮、香 …), matching the older graphs.
* Co-occurrence: every kept word pairs with up to five kept words to its right
  inside the same sentence. Pairs never cross a sentence, a page or a village.
* A word's own frequency counts every occurrence; an edge's weight counts every
  such pair. Both carry per-sentence evidence, so the reader can jump back to
  the transcript.

Output: graphs-generated.json  (the same shape as the JSON embedded in the
ANTH3323-M2 village pages, so network.js needs no change).

Run:  python3 build_word_networks.py
"""
import io
import json
import os
import re
import sys
from collections import Counter, defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build_village_layer as B          # noqa: E402  (path setup first)
import jieba                             # noqa: E402

OUT = os.path.join(HERE, "graphs-generated.json")
WINDOW = 5          # kept words to the right inside the same clause

# --------------------------------------------------------------------------
# Dictionary
# --------------------------------------------------------------------------
TERMS = """
東涌 東涌谷 東涌道 東涌灣 東涌炮台 東涌所城 上嶺皮 下嶺皮 黃家圍 石榴埔 莫家村
石門甲 龍井頭 牛凹 馬灣涌 磡頭 䃟頭 藍輋 稔園 沙螺灣 大嶼山 大澳 梅窩 昂坪
屯門 沙田 大角咀 油麻地 西環 中環 香港島 新界 九龍 玫瑰園 新市鎮 東涌墟
侯王 侯王廟 侯王宮 侯王誕 大王爺 伯公 圍門公 圍門 圍村 太公 太婆 神位 地主
灶君 天后 金花 祖先 祠堂 祖祠 祖屋 祖產 分家 過繼 過房 入贅 原居民 村長
村代表 鄉事委員會 三村聯合公所 神功戲 還神 作福 上香 拜山 打醮 丁屋 生果金
福利金 老人院 士多 聯和號 海員 種田 耕種 水稻 稻田 金塔 執骨 風水 山墳 清明
重陽 過年 年初一 年初二 年初三 年初四 年廿八 年廿九 元宵 中秋 天后誕 太平清醮
地政署 理民府 政府 機場 教堂 教士 傳教 村民 居民 家庭 婚姻 夫婦 妻子 丈夫
兒子 女兒 女婿 媳婦 新抱 孫子 孫女 外家 親戚 兄弟 姊妹 鄰居 豬肉 擺酒 結婚
滿月 喪禮 葬禮 火葬 土葬 移民 美國 英國 荷蘭 菲律賓 印尼 泰國 生意 收入 工資
租金 賠償 收地 搬遷 拆遷 發展 擴闊 道路 水管 電力 電話 電視 雪櫃 風扇 廚房
廁所 睡房 客廳 天台 露台 樓梯 門口 大門 水井 碼頭 漁船 沙灘 石頭 墳墓 墓碑
神壇 香爐 香燭 元寶 蠟燭 炮仗 舞獅 舞龍 鑼鼓 戲棚 盂蘭 靈魂 巫醫 妖精 風水師
算命 問米 求籤 聖杯 供奉 保佑 靈驗 顯靈 拜祭 祭祖 春秋二祭 分豬肉 太公分豬肉
福記號 聯和號 士多 華都 康樂營 羣英堂 群英堂 錦輝 照臨 孔吉祥 何金娣 李老太
"""
TERMS = TERMS.split()
for _t in TERMS:
    jieba.add_word(_t, freq=2000)

# --------------------------------------------------------------------------
# Stopwords: function words, pronouns, deictics, reporting verbs and the
# generic nouns that would otherwise crowd every village's top ten.
# --------------------------------------------------------------------------
STOP = set("""
的 了 是 在 有 和 與 就 都 也 還 但 呢 嘅 咁 呀 啦 喇 囉 嘛 們 個 喺 係 唔 仲 佢 我 你
他 她 它 我們 你們 他們 她們 自己 大家 人家 別人 只 說 即 亦 又 並 而 其 此 該 之
於 以 為 被 把 將 從 向 對 給 讓 使 由 跟 同 及 或 如 若 雖 然 因為 所以 但是 不過
而且 然後 接著 於是 因此 如果 雖然 即使 無論 這 那 這樣 那樣 這個 那個 這些 那些
這裡 那裡 甚麼 什麼 怎樣 如何 為何 哪 哪個 哪裡 多少 幾 幾個 一些 一個 兩個 三個
一樣 一定 一直 一起 一面 一齊 都是 也是 還有 不 沒 沒有 不是 不會 不能 可以 可能
應該 需要 必須 要 會 能 想 得 該 嗎 吧 啊 哇 哦 現在 以前 後來 已經 曾經 將來 近來
當時 那時 這時 之後 之前 以後 以上 以下 中間 左右 附近 周圍 外面 裡面 上面 下面
前面 後面 旁邊 對面 方面 情況 問題 地方 東西 事情 時候 時間 部分 方法 方式 原因
結果 意思 樣子 感覺 關係 分別 全部 所有 其他 另外 有些 多數 少數 好多 很多 少少
表示 認為 覺得 知道 記得 說 講 問 答 稱 叫 指 訪問 被訪 記錄 談 提及 提到 說道
指出 同時 一次 兩次 三次 其中 很少 多歲 先生 太太 女士 小姐 訪者 訪問者 被訪者
記錄者 記錄員 受訪者 筆者 筆記 談到 說到 見到 看到 聽到 不知 不知不覺 差不多
年年 月月 日日 每年 每日 某 某人 有人 無人 每個 每日 各 各人 各處 香港政府
一輩為 字輩為 一輩 字輩 不明 未能 無法 似乎 好像 可能 只有 不過 已經 仍然
""".split())

# One-character words worth keeping (content only).
SINGLE_OK = set("屋 村 神 拜 炮 香 灶 雞 地 孫 錢 酒 杯 嫁 娶 喪 墳 田 禾 米 豬 牛 魚 船 "
                "井 門 牆 磚 瓦 燈 橋 路 街 廟 碑 棺 紙 鐵 木 石 水 海 山 樹 花 草 菜 "
                "鹽 油 糖 茶 飯 粥 麵 肉 骨 魂 鬼 巫 卜 卦 籤 田 契 祖 墳 香")

# OCR variants that should fold into one term.
CHAR_MAP = str.maketrans({
    "儿": "兒", "黄": "黃", "个": "個", "学": "學", "时": "時",
    "礼": "禮", "观": "觀", "门": "門", "条": "條", "会": "會",
    "历": "歷", "灯": "燈",
})

IMAGE = re.compile(r"【[^】]*】|［[^］]*］|\[[^\]]*\]|〔[^〕]*〕")
# Marginal insertions in the transcripts read "…所[行間插入：以]有…"; when the
# brackets did not survive OCR the phrase is left bare, so drop it either way.
INLINE_NOTE = re.compile(r"行間(?:小字)?(?:插入)?[:：]?")
NON_CJK = re.compile(r"^[^\u3400-\u9fff]+$")
SENT_SPLIT = re.compile(r"(?<=[。！？])|\n")
CLAUSE_SPLIT = re.compile(r"[，、；：,;:！？…（）()「」『』\[\]]")
HEADING = re.compile(r"^[^。！？]{1,14}[：:]$")


def tidy(text):
    text = IMAGE.sub(" ", text)
    text = INLINE_NOTE.sub(" ", text)
    text = re.sub(r"[ \t\u3000]+", " ", text)
    return text.strip()


def sentences_of(text):
    out = []
    for raw in SENT_SPLIT.split(tidy(text)):
        s = raw.strip()
        if len(s) < 2:
            continue
        if HEADING.match(s):          # stray section label, not a quotable line
            continue
        if len(s) > 120:              # long OCR run: cut again at commas
            buf = ""
            for part in re.split(r"(?<=[，；、])", s):
                if len(buf) + len(part) > 110 and buf:
                    out.append(buf)
                    buf = part
                else:
                    buf += part
            if buf.strip():
                out.append(buf.strip())
        else:
            out.append(s)
    return out


def tokens_of(sentence):
    out = []
    for clause in CLAUSE_SPLIT.split(sentence):
        clause = clause.strip()
        if not clause:
            continue
        kept = []
        for w in jieba.cut(clause, HMM=True):
            w = w.strip().translate(CHAR_MAP)
            if not w or NON_CJK.match(w):
                continue
            if w in STOP or len(w) > 6:
                continue
            if len(w) == 1 and w not in SINGLE_OK:
                continue
            kept.append(w)
        if kept:
            out.append(kept)
    return out


def village_pages(passages):
    """Group a village's passages back into pages, in reading order."""
    pages = []
    index = {}
    for p in passages:
        key = (p["file"], p["page"])
        if key not in index:
            index[key] = len(pages)
            mark = "（%s）" % p["mark"] if p["mark"] else ""
            pages.append({"file": p["file"], "page": p["page"], "mark": mark, "text": []})
        pages[index[key]]["text"].append(p["text"])
    return pages


def build_graph(name, pages):
    quotes = []                 # [sentence, pageIndex]
    word_freq = Counter()
    word_ev = defaultdict(Counter)      # word -> {quote: n}
    pair_total = Counter()
    pair_ev = defaultdict(Counter)      # (a,b) -> {quote: n}

    for pi, page in enumerate(pages):
        for sent in sentences_of("\n".join(page["text"])):
            q = len(quotes)
            quotes.append([sent, pi])
            toks = [w for clause in tokens_of(sent) for w in clause]
            for w in toks:
                word_freq[w] += 1
                word_ev[w][q] += 1
            for i, a in enumerate(toks):
                for b in toks[i + 1:i + 1 + WINDOW]:
                    if a == b:
                        continue
                    pair_total[(a, b)] += 1
                    pair_ev[(a, b)][q] += 1

    order = sorted(word_freq, key=lambda w: (-word_freq[w], w))
    idx = {w: i for i, w in enumerate(order)}
    words = [[w, word_freq[w], [[q, n] for q, n in sorted(word_ev[w].items())]]
             for w in order]

    edges = []
    merged = {}     # (lo,hi) -> [count, Counter of per-quote hits]
    for (a, b), c in pair_total.items():
        i, j = idx[a], idx[b]
        lo, hi = (i, j) if i < j else (j, i)
        slot = merged.setdefault((lo, hi), [0, Counter()])
        slot[0] += c
        slot[1].update(pair_ev[(a, b)])
    for (lo, hi), (c, ev) in merged.items():
        edges.append([lo, hi, c, [[q, n] for q, n in sorted(ev.items())]])
    edges.sort(key=lambda e: (-e[2], e[0], e[1]))

    total = sum(word_freq.values())
    return {
        "name": name,
        "small": total < 120,
        "total": total,
        "words": words,
        "quotes": quotes,
        "pages": [[p["file"], p["page"], p["mark"]] for p in pages],
        "edges": edges,
    }


def main():
    page_index = B.build_page_index(B.NOTES_DIR)
    villages, passages = B.read_proof_notes(B.NOTES_SRC, page_index)
    by_village = defaultdict(list)
    for p in passages:
        by_village[p["v"]].append(p)

    graphs = {}
    for name in villages:                 # keeps the notebook's village order
        rows = by_village.get(name, [])
        if not rows:
            continue
        graphs[name] = build_graph(name, village_pages(rows))

    # 䃟頭 has no interview of its own in the proof-read set: keep the graph
    # built from the older corpus so the village point still has a network.
    if os.path.exists(os.path.join(HERE, "village-data.js")):
        old = io.open(os.path.join(HERE, "village-data.js"), encoding="utf-8").read()
        try:
            payload = json.loads(old.split("window.T03DATA=", 1)[1].strip().rstrip(";"))
            for name, g in payload.get("graphs", {}).items():
                if name not in graphs and name in ("䃟頭", "藍輋", "稔園"):
                    graphs[name] = g
                    print("· kept existing graph for", name)
        except ValueError:
            pass

    with io.open(OUT, "w", encoding="utf-8") as fh:
        json.dump(graphs, fh, ensure_ascii=False, separators=(",", ":"))

    for name, g in graphs.items():
        print("%-4s words=%4d total=%4d edges=%5d quotes=%3d pages=%2d %s"
              % (name, len(g["words"]), g["total"], len(g["edges"]),
                 len(g["quotes"]), len(g["pages"]), "small" if g["small"] else ""))
    print("wrote", OUT, os.path.getsize(OUT), "bytes")


if __name__ == "__main__":
    main()
