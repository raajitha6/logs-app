import { useState, useEffect } from 'react'
import { authFetch } from './api'

function FeedPage({ onAddReadlist }) {
  const [recs, setRecs] = useState(null)
  const [error, setError] = useState(false)
  const [selected, setSelected] = useState(null)
  const [summary, setSummary] = useState(undefined)

  useEffect(() => {
    authFetch("/recommendations")
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then(setRecs)
      .catch(() => setError(true))
  }, [])

  function openRec(rec) {
    setSelected(rec)
    setSummary(undefined)
    authFetch(`/book-summary?work_key=${encodeURIComponent(rec.work_key)}`)
      .then((res) => (res.ok ? res.json() : { description: null }))
      .then((d) => setSummary(d.description))
      .catch(() => setSummary(null))
  }

  async function addToReadlist() {
    await onAddReadlist({
      title: selected.title,
      author: selected.author,
      coverUrl: selected.cover_url,
      subjects: selected.all_subjects,
      workKey: selected.work_key,
    })
    setRecs(recs.filter((r) => r.work_key !== selected.work_key))
    setSelected(null)
  }

  if (error) return <p className="search-error">Couldn't load recommendations.</p>
  if (!recs) return <p className="dim">Finding books for you...</p>

  return (
    <section>
      <h2 className="feed-title">Recommended for you</h2>
      {recs.length === 0 ? (
        <p className="dim">Rate a few books in your diary to get recommendations.</p>
      ) : (
        <div className="rec-grid">
          {recs.map((rec) => (
            <button key={rec.work_key} className="rec-card" onClick={() => openRec(rec)}>
              <img src={rec.cover_url} alt={rec.title} />
            </button>
          ))}
        </div>
      )}

      {selected && (
        <div className="panel-overlay" onClick={() => setSelected(null)}>
          <div className="panel panel-wide" onClick={(e) => e.stopPropagation()}>
            <button className="panel-close" onClick={() => setSelected(null)}>✕</button>
            <div className="panel-top">
              <img src={selected.cover_url} alt={selected.title} className="cover-large" />
              <div className="panel-top-info">
                <h2>{selected.title}</h2>
                <p className="dim">{selected.author}</p>
                {selected.reason.length > 0 && (
                  <p className="dim">Matches: {selected.reason.join(", ")}</p>
                )}
              </div>
            </div>
            <div className="panel-fields">
              <p className="rec-summary">
                {summary === undefined
                  ? "Loading summary..."
                  : summary || `Tags: ${selected.subjects.join(", ")}`}
              </p>
              <div className="panel-actions">
                <button className="btn-primary" onClick={addToReadlist}>Add to Readlist</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}

export default FeedPage