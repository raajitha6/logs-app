import json
import time
import urllib.parse
import urllib.request
from collections import Counter
import math
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
from concurrent.futures import ThreadPoolExecutor

NOISE = {
    "large type books", "accessible book", "protected daisy", "in library",
    "open library staff picks", "reading level grade 6", "new york times reviewed",
}
GENERIC = {"fiction", "english literature", "travel"}
MIN_SCORE = 0.08

_cache = {}


def clean_subjects(raw):
    out = []
    for s in raw or []:
        for part in s.split(","):
            p = part.strip().lower().replace("-", " ").replace('"', "")
            if not p or ":" in p or "=" in p or p in NOISE or len(p) > 40:
                continue
            if "bestseller" in p or "award winner" in p:
                continue
            if p not in out:
                out.append(p)
    return out


def tokens_for(subjects, author):
    toks = [f"s:{s}" for s in clean_subjects(subjects)]
    if author:
        toks.append(f"a:{author.lower().strip()}")
    return toks

def popularity_boost(c):
    n = (c.get("wanted") or 0) + (c.get("ratings") or 0)
    return min(0.25, 0.05 * math.log10(1 + n))

def ol_search(q, limit=20):
    hit = _cache.get(q)
    if hit and time.time() - hit[0] < 3600:
        return hit[1]
    params = {"q": q, "limit": limit, "fields": "key,title,author_name,subject,cover_i,,ratings_count,want_to_read_count"}
    url = "https://openlibrary.org/search.json?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={"User-Agent": "bookshelf-app (personal project)"})
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            docs = json.load(r)["docs"]
    except Exception as err:
        print(f"search failed for {q!r}: {err}")
        return []
    _cache[q] = (time.time(), docs)
    return docs


def recommend(entries, limit=12):
    seen, unique = set(), []
    for e in entries:
        k = e.work_key or e.title.lower().strip()
        if k in seen:
            continue
        seen.add(k)
        unique.append(e)
    entries = unique
    owned_keys = {e.work_key for e in entries if e.work_key}
    owned_titles = {e.title.lower().strip() for e in entries}

    weights = Counter()
    docs, w = [], []
    for e in entries:
        if e.status != "read" or not e.rating or e.rating < 3:
            continue
        toks = tokens_for(e.subjects, e.author)
        if not toks:
            continue
        weight = e.rating - 2  # 3 -> 1, 4 -> 2, 5 -> 3
        docs.append(toks)
        w.append(weight)
        for t in toks:
            weights[t] += weight
    if not docs:
        return []

    top_subjects = [t[2:] for t, _ in weights.most_common() if t.startswith("s:") and t[2:] not in GENERIC][:5]
    top_authors = [t[2:] for t, _ in weights.most_common() if t.startswith("a:")][:2]
    queries = [f'subject:"{s}" language:eng' for s in top_subjects]
    queries += [f'author:"{a}" language:eng' for a in top_authors]

    cands = {}
    with ThreadPoolExecutor(max_workers=max(1, len(queries))) as pool:
        results = list(pool.map(ol_search, queries))
    for result in results:
        for d in result:
            key = d.get("key")
            title = (d.get("title") or "").strip()
            if not key or key in cands or key in owned_keys or not d.get("cover_i"):
                continue
            if title.lower() in owned_titles:
                continue
            if not clean_subjects(d.get("subject")):
                continue
            authors = d.get("author_name") or []
            cands[key] = {
                "work_key": key,
                "title": title,
                "author": authors[0] if authors else None,
                "cover_url": f"https://covers.openlibrary.org/b/id/{d['cover_i']}-M.jpg",
                "subjects": (d.get("subject") or [])[:30],
                "ratings": d.get("ratings_count") or 0,
                "wanted": d.get("want_to_read_count") or 0,
            }
    if not cands:
        return []

    cand_list = list(cands.values())
    for c in cand_list:
        c["tokens"] = tokens_for(c["subjects"], c["author"])
        c["boost"] = popularity_boost(c)

    vec = TfidfVectorizer(analyzer=lambda x: x)
    X = vec.fit_transform([c["tokens"] for c in cand_list] + docs)
    n = len(cand_list)
    C, U = X[:n], X[n:]
    profile = np.asarray(U.multiply(np.array(w)[:, None]).sum(axis=0))
    boosts = np.array([1 + c["boost"] for c in cand_list])
    scores = cosine_similarity(profile, C)[0] * boosts

    ranked = sorted(zip(scores, cand_list), key=lambda x: -x[0])
    out, per_author, titles = [], Counter(), set()
    for s, c in ranked:
        if s < MIN_SCORE:
            continue
        t = c["title"].lower()
        if t in titles or per_author[c["author"]] >= 2:
            continue
        titles.add(t)
        per_author[c["author"]] += 1
        out.append({
            "work_key": c["work_key"],
            "title": c["title"],
            "author": c["author"],
            "cover_url": c["cover_url"],
            "subjects": sorted(clean_subjects(c["subjects"]), key=lambda x: f"s:{x}" not in weights)[:5],
            "reason": [t2[2:] for t2 in c["tokens"] if t2 in weights and t2[2:] not in GENERIC][:3],
            "score": round(float(s), 3),
            "all_subjects": c["subjects"],
        })
        if len(out) == limit:
            break
    return out

_desc_cache = {}


def get_work_info(work_key):
    if work_key in _desc_cache:
        return _desc_cache[work_key]
    url = f"https://openlibrary.org{work_key}.json"
    req = urllib.request.Request(url, headers={"User-Agent": "bookshelf-app (personal project)"})
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            data = json.load(r)
    except Exception as err:
        print(f"work fetch failed for {work_key}: {err}")
        return {"description": None, "subjects": []}
    d = data.get("description")
    if isinstance(d, dict):
        d = d.get("value")
    if d:
        d = d.split("----------")[0].replace("\r\n", "\n").strip()
        if len(d) > 600:
            d = d[:600].rsplit(" ", 1)[0] + "…"
    info = {"description": d or None, "subjects": (data.get("subjects") or [])[:30]}
    _desc_cache[work_key] = info
    return info

_trend_cache = {}


def get_trending(limit=40):
    hit = _trend_cache.get("weekly")
    if hit and time.time() - hit[0] < 3600:
        return hit[1]
    url = f"https://openlibrary.org/trending/weekly.json?limit={limit}"
    req = urllib.request.Request(url, headers={"User-Agent": "bookshelf-app (personal project)"})
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            works = json.load(r)["works"]
    except Exception as err:
        print(f"trending fetch failed: {err}")
        return []
    out = []
    for w in works:
        if not w.get("key") or not w.get("cover_i"):
            continue
        authors = w.get("author_name") or []
        out.append({
            "work_key": w["key"],
            "title": (w.get("title") or "").strip(),
            "author": authors[0] if authors else None,
            "cover_url": f"https://covers.openlibrary.org/b/id/{w['cover_i']}-M.jpg",
        })
    _trend_cache["weekly"] = (time.time(), out)
    return out