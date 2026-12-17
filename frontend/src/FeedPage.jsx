import { useState, useEffect } from 'react'
import { authFetch } from './api'

function CoverRow({ title, items, emptyText, onPick }) {
  return (
    <section className="feed-section">
      <h2 className="feed-title">{title}</h2>
      {items === null ? (
        <p className="dim">Loading...</p>
      ) : items.length === 0 ? (
        <p className="dim">{emptyText}</p>
      ) : (
        <div className="rec-grid">
          {items.map((item) => (
            <button key={item.work_key} className="rec-card" onClick={() => onPick(item)}>
              <img src={item.cover_url} alt={item.title} />
            </button>
          ))}
        </div>
      )}
    </section>
  )
}

function FeedPage({ onAddReadlist, onAddDiary, ownedKeys }) {
  const [recs, setRecs] = useState(null)
  const [trending, setTrending] = useState(null)
  const [selected, setSelected] = useState(null)
  const [info, setInfo] = useState(undefined)

  useEffect(() => {
    authFetch("/recommendations")
      .then((res) => (res.ok ? res.json() : []))
      .then(setRecs)
      .catch(() => setRecs([]))
    authFetch("/trending")
      .then((res) => (res.ok ? res.json() : []))
      .then(setTrending)
      .catch(() => setTrending([]))
  }, [])

  function openItem(item) {
    setSelected(item)
    setInfo(undefined)
    authFetch(`/book-summary?work_key=${encodeURIComponent(item.work_key)}`)
      .then((res) => (res.ok ? res.json() : { description: null, subjects: [] }))
      .then(setInfo)
      .catch(() => setInfo({ description: null, subjects: [] }))
  }

  async function addToReadlist() {
    await onAddReadlist({
      title: selected.title,
      author: selected.author,
      coverUrl: selected.cover_url,
      subjects: selected.all_subjects || info?.subjects || [],
      workKey: selected.work_key,
    })
    const keep = (list) => (list ? list.filter((b) => b.work_key !== selected.work_key) : list)
    setRecs(keep)
    setTrending(keep)
    setSelected(null)
  }

  function addToDiary() {
    onAddDiary({
      title: selected.title,
      author: selected.author,
      coverUrl: selected.cover_url,
      subjects: selected.all_subjects || info?.subjects || [],
      workKey: selected.work_key,
    })
    setSelected(null)
  }

  const tags = (selected?.subjects || info?.subjects || []).slice(0, 5)

  return (
    <>
      <CoverRow
        title="Recommended for you"
        items={recs && recs.filter((b) => !ownedKeys.has(b.work_key))}
        emptyText="Rate a few books in your diary to get recommendations."
        onPick={openItem}
      />
      <CoverRow
        title="Trending this week"
        items={trending && trending.filter((b) => !ownedKeys.has(b.work_key))}
        emptyText="Couldn't load trending books."
        onPick={openItem}
      />

      {selected && (
        <div className="panel-overlay" onClick={() => setSelected(null)}>
          <div className="panel panel-wide" onClick={(e) => e.stopPropagation()}>
            <button className="panel-close" onClick={() => setSelected(null)}>✕</button>
            <div className="panel-top">
              <img src={selected.cover_url} alt={selected.title} className="cover-large" />
              <div className="panel-top-info">
                <h2>{selected.title}</h2>
                <p className="dim">{selected.author}</p>
                {selected.reason?.length > 0 && (
                  <p className="dim">Matches: {selected.reason.join(", ")}</p>
                )}
              </div>
            </div>
            <div className="panel-fields">
              <p className="rec-summary">
                {info === undefined
                  ? "Loading summary..."
                  : info.description || (tags.length ? `Tags: ${tags.join(", ")}` : "No summary available.")}
              </p>
              <div className="panel-actions">
                <button
                  className="btn-primary"
                  onClick={addToReadlist}
                  disabled={info === undefined && !selected.all_subjects}
                >
                  Add to Readlist
                </button>
                <button
                  className="btn-secondary"
                  onClick={addToDiary}
                  disabled={info === undefined && !selected.all_subjects}
                >
                  Add to Diary
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

export default FeedPage