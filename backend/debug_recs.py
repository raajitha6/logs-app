import sys
from collections import Counter

from database import SessionLocal
import models
from recommender import tokens_for, ol_search, clean_subjects

username = sys.argv[1]
db = SessionLocal()
user = db.query(models.User).filter(models.User.username == username).first()
entries = db.query(models.Entry).filter(models.Entry.user_id == user.id).all()

print("--- entries ---")
weights = Counter()
for e in entries:
    toks = tokens_for(e.subjects, e.author)
    print(e.id, e.title, "|", e.author, "|", e.status, e.rating, "|", len(toks), "tokens")
    if e.status == "read" and e.rating and e.rating >= 3:
        for t in toks:
            weights[t] += e.rating - 2

print("--- top profile tokens ---")
for t, w in weights.most_common(15):
    print(w, t)

subs = [t[2:] for t, _ in weights.most_common() if t.startswith("s:")][:5]
auths = [t[2:] for t, _ in weights.most_common() if t.startswith("a:")][:2]
queries = [f'subject:"{s}" language:eng' for s in subs] + [f'author:"{a}" language:eng' for a in auths]

print("--- queries ---")
for q in queries:
    docs = ol_search(q)
    with_cover = sum(1 for d in docs if d.get("cover_i"))
    with_subj = sum(1 for d in docs if clean_subjects(d.get("subject")))
    print(f"{len(docs):3d} results, {with_cover:3d} with cover, {with_subj:3d} with subjects | {q}")
db.close()