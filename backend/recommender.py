import json
import time
import urllib.parse
import urllib.request
from collections import Counter

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

NOISE = {
    "large type books", "accessible book", "protected daisy", "in library",
    "open library staff picks", "reading level grade 6", "new york times reviewed",
}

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

def popularity_boost(raw):
    text = " | ".join(raw or []).lower()
    boost = 0
    if "new york times bestseller" in text or "nyt:" in text:
        boost += 1
    if "award:" in text or "award winner" in text:
        boost += 1
    return boost

def ol_search(q, limit=20):
    hit = _cache.get(q)
    if hit and time.time() - hit[0] < 3600:
        return hit[1]
    params = {"q": q, "limit": limit, "fields": "key,title,author_name,subject,cover_i"}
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

    top_subjects = [t[2:] for t, _ in weights.most_common() if t.startswith("s:")][:5]
    top_authors = [t[2:] for t, _ in weights.most_common() if t.startswith("a:")][:2]
    queries = [f'subject:"{s}" language:eng' for s in top_subjects]
    queries += [f'author:"{a}"' for a in top_authors]

    cands = {}
    for q in queries:
        for d in ol_search(q):
            key = d.get("key")
            title = (d.get("title") or "").strip()
            if not key or key in cands or key in owned_keys or not d.get("cover_i"):
                continue
            if title.lower() in owned_titles:
                continue
            authors = d.get("author_name") or []
            cands[key] = {
                "work_key": key,
                "title": title,
                "author": authors[0] if authors else None,
                "cover_url": f"https://covers.openlibrary.org/b/id/{d['cover_i']}-M.jpg",
                "subjects": (d.get("subject") or [])[:30],
            }
    if not cands:
        return []

    cand_list = list(cands.values())
    for c in cand_list:
        c["tokens"] = tokens_for(c["subjects"], c["author"])
        c["boost"] = popularity_boost(c["subjects"])

    vec = TfidfVectorizer(analyzer=lambda x: x)
    X = vec.fit_transform([c["tokens"] for c in cand_list] + docs)
    n = len(cand_list)
    C, U = X[:n], X[n:]
    profile = np.asarray(U.multiply(np.array(w)[:, None]).sum(axis=0))
    boosts = np.array([1 + 0.1 * c["boost"] for c in cand_list])
    scores = cosine_similarity(profile, C)[0] * boosts

    ranked = sorted(zip(scores, cand_list), key=lambda x: -x[0])[:limit]
    return [
        {
            "work_key": c["work_key"],
            "title": c["title"],
            "author": c["author"],
            "cover_url": c["cover_url"],
            "subjects": clean_subjects(c["subjects"])[:5],
            "reason": [t[2:] for t in c["tokens"] if t in weights][:3],
            "score": round(float(s), 3),
        }
        for s, c in ranked
        if s > 0
    ]