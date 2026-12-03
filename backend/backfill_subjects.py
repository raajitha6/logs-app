import json
import time
import urllib.parse
import urllib.request

from database import SessionLocal
import models


def search(title, author):
    params = {"title": title, "limit": 1, "fields": "key,title,author_name,subject"}
    if author:
        params["author"] = author
    url = "https://openlibrary.org/search.json?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={"User-Agent": "bookshelf-app (personal project)"})
    with urllib.request.urlopen(req, timeout=15) as r:
        docs = json.load(r)["docs"]
    return docs[0] if docs else None


def main():
    db = SessionLocal()
    entries = db.query(models.Entry).filter(models.Entry.work_key.is_(None)).all()
    print(f"{len(entries)} entries to backfill")
    for e in entries:
        try:
            doc = search(e.title, e.author)
        except Exception as err:
            print(f"ERROR     {e.id} {e.title}: {err}")
            continue
        if not doc:
            print(f"NOT FOUND {e.id} {e.title}")
            continue
        a, b = e.title.lower().strip(), doc["title"].lower().strip()
        if a not in b and b not in a:
            print(f"SKIPPED   {e.id} {e.title}  (best match was: {doc['title']})")
            continue
        e.work_key = doc["key"]
        e.subjects = doc.get("subject", [])[:30]
        db.commit()
        print(f"OK        {e.id} {e.title} -> {doc['key']} ({len(e.subjects)} subjects)")
        time.sleep(0.5)
    db.close()


if __name__ == "__main__":
    main()