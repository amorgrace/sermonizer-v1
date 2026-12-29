"""Turn scrollmapper/bible_databases JSON into the small files the app loads.

usage: python3 tools/build_bible.py KJV.json data/kjv.json
Output: [book][chapter][verse] -> text, in the usual 66 book order.
"""
import json, re, sys

src, out = sys.argv[1:3]
books = json.load(open(src))["books"]
assert len(books) == 66
result = []
for book in books:
    chapters = []
    for c in book["chapters"]:
        verses = [""] * max(v["verse"] for v in c["verses"])
        for v in c["verses"]:
            text = re.sub(r"[\u0590-\u05ff]+\s*", "", v["text"])  # Hebrew letters above Psalm 119
            verses[v["verse"] - 1] = re.sub(r"\s+", " ", text).strip()
        chapters.append(verses)
    result.append(chapters)
json.dump(result, open(out, "w"), ensure_ascii=False, separators=(",", ":"))
print(out, sum(len(c) for b in result for c in b), "verses")
