import { useState, useEffect } from 'react'
import './App.css'
import BookCard from './BookCard'
import BookDetailPanel from './BookDetailPanel'
import AddBookPanel from './AddBookPanel'
import AuthScreen from './AuthScreen'
import FeedPage from './FeedPage'
import BookshelfPage from './BookshelfPage'
import { authFetch } from './api'

const monthNames = ["JANUARY","FEBRUARY","MARCH","APRIL","MAY","JUNE","JULY","AUGUST","SEPTEMBER","OCTOBER","NOVEMBER","DECEMBER"]

function groupDiaryByMonth(books) {
  const groups = {}
  books.forEach((book) => {
    if (!book.dateRead) return
    const [year, month, day] = book.dateRead.split("-")
    const key = `${year}-${month}`
    if (!groups[key]) groups[key] = {}
    if (!groups[key][day]) groups[key][day] = []
    groups[key][day].push(book)
  })

  return Object.keys(groups)
    .sort((a, b) => b.localeCompare(a))
    .map((key) => {
      const [year, month] = key.split("-")
      const days = Object.keys(groups[key])
        .sort((a, b) => b.localeCompare(a))
        .map((day) => ({ day, entries: groups[key][day] }))
      return { label: `${monthNames[Number(month) - 1]} ${year}`, days }
    })
}


function App() {
  const [theme, setTheme] = useState(() => localStorage.getItem("theme") || "light")
  const [books, setBooks] = useState([])
  const [shelf, setShelf] = useState("feed")
  const [view, setView] = useState("list")
  const [query, setQuery] = useState("")
  const [results, setResults] = useState([])
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState("")
  const [panelBook, setPanelBook] = useState(null)
  const [editingBookId, setEditingBookId] = useState(null)
  const [authed, setAuthed] = useState(null)
  const [searchOpen, setSearchOpen] = useState(false)
  const [isDemo, setIsDemo] = useState(false)
  const [demoNotice, setDemoNotice] = useState(false)

  useEffect(() => {
    if (!authed) return
    authFetch("/me").then((r) => r.json()).then((u) => setIsDemo(u.username === "demo"))
  }, [authed])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem("theme", theme)
  }, [theme])

  useEffect(() => {
    localStorage.setItem("books", JSON.stringify(books))
  }, [books])

  useEffect(() => {
    if (!authed) return
    authFetch("/entries")
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => setBooks(data.map((b) => ({ ...b, coverUrl: b.cover_url, dateRead: b.date_read }))))
  }, [authed])

  useEffect(() => {
    window.addEventListener("auth:logout", clearSession)
    return () => window.removeEventListener("auth:logout", clearSession)
  }, [])

  useEffect(() => {
    authFetch("/me").then((res) => setAuthed(res.ok)).catch(() => setAuthed(false))
  }, [])

  async function updateBook(id, changes) {
    const body = {}
    if ("title" in changes) body.title = changes.title
    if ("author" in changes) body.author = changes.author
    if ("coverUrl" in changes) body.cover_url = changes.coverUrl
    if ("status" in changes) body.status = changes.status
    if ("rating" in changes) body.rating = changes.rating
    if ("review" in changes) body.review = changes.review
    if ("dateRead" in changes) body.date_read = changes.dateRead
    const response = await authFetch(`/entries/${id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    })
    if (!response.ok) return
    const updated = await response.json()
    setBooks(books.map((b) => (b.id === id ? { ...updated, coverUrl: updated.cover_url, dateRead: updated.date_read } : b)))
  }

  async function handleDelete(id) {
    const response = await authFetch(`/entries/${id}`, { method: "DELETE" })
    if (!response.ok) return
    setBooks(books.filter((b) => b.id !== id))
    if (id === editingBookId) setEditingBookId(null)
  }

  function clearSession() {
    setAuthed(false)
    setBooks([])
    setEditingBookId(null)
    setPanelBook(null)
    setResults([])
  }

  async function handleLogout() {
    try {
      await authFetch("/logout", { method: "POST" })
    } finally {
      clearSession()
    }
  }

  function handleMarkRead(id){
    updateBook(id, {status:"read", dateRead:new Date().toISOString().slice(0,10) })
  }

  function handleMoveToReadlist(id){
    updateBook(id, { status: "want" })
  }

  async function handleAddToDiary(fields){
    const response = await authFetch(`/entries`, {
      method: 'POST',
      body: JSON.stringify({
        title: fields.title,
        author: fields.author,
        cover_url: fields.coverUrl,
        status: 'read',
        rating: fields.rating,
        review: fields.review,
        date_read: fields.dateRead,
        subjects: fields.subjects,
        work_key: fields.workKey,
      }),
    })
    if (response.status === 409) { setPanelBook(null); return }
    if (response.status === 403) { setDemoNotice(true); setPanelBook(null); return }   
    if (!response.ok) return
    const newEntry = await response.json()
    setBooks([...books, { ...newEntry, coverUrl: newEntry.cover_url, dateRead: newEntry.date_read }])
    setPanelBook(null)
  }

  async function handleAddToReadlist(fields){
    const response = await authFetch(`/entries`, {
      method: 'POST',
      body: JSON.stringify({
        title: fields.title,
        author: fields.author,
        cover_url: fields.coverUrl,
        status: 'want',
        rating: null,
        review: '',
        date_read: '',
        subjects: fields.subjects,
        work_key: fields.workKey,
      }),
    })
    if (response.status === 409) { setPanelBook(null); return }
    if (response.status === 403) { setDemoNotice(true); setPanelBook(null); return }
    if (!response.ok) return
    const newEntry= await response.json()
    setBooks([...books, { ...newEntry, coverUrl: newEntry.cover_url, dateRead: newEntry.date_read }])
    setPanelBook(null)
  }

  async function handleSearch(e) {
    e.preventDefault()
    if (!query.trim()) return

    setSearching(true)
    setSearchError("")

    try {
      const response = await fetch(`https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&fields=key,title,author_name,subject,cover_i&limit=10`)
      if (!response.ok) throw new Error("Search failed")
      const data = await response.json()
      setResults(data.docs.slice(0, 10))
    } catch (err) {
      setSearchError("Couldn't fetch results. Try again.")
      setResults([])
    } finally {
      setSearching(false)
    }
  }

  function handleSelectResult(book) {
    setSearchOpen(false)
    const existing = books.find((b) => b.work_key === book.key)
    if (existing) {
      setEditingBookId(existing.id)
      setResults([])
      setQuery("")
      return
    }
    setPanelBook({
      title: book.title,
      author: book.author_name ? book.author_name[0] : "",
      coverUrl: book.cover_i ? `https://covers.openlibrary.org/b/id/${book.cover_i}-M.jpg` : "",
      subjects: book.subject ? book.subject.slice(0, 30) : [],
      workKey: book.key,
  })
    setResults([])
    setQuery("")
  }

  const shelfBooks = books
    .filter((b) => b.status === shelf)
    .sort((a, b) => (b.dateRead||"").localeCompare(a.dateRead||""))

  const editingBook = books.find((b) => b.id === editingBookId) || null

  const diaryGroups = shelf === "read" ? groupDiaryByMonth(shelfBooks) : null

  useEffect(() => {
    function onKey(e) {
      const tag = e.target.tagName
      if (e.key === "/" && tag !== "INPUT" && tag !== "TEXTAREA" && tag !== "SELECT") {
        e.preventDefault()
        setSearchOpen(true)
      } else if (e.key === "Escape") {
        setSearchOpen(false)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  if (authed === null) return null
  if (!authed) return <AuthScreen onAuth={() => setAuthed(true)} />

  return (
    <>
      <div className='topbar'>
        <h1 className='app-title'>Chronicle</h1>
        <div className='topbar-actions'>
          <button className='icon-btn' onClick={() => setSearchOpen(true)} aria-label="Search books" title="Search (press /)">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="M21 21l-4.3-4.3" />
            </svg>
          </button>
          <button className='btn-primary add-btn' onClick={() => setPanelBook({ title: "", author: "", coverUrl: "" })}>+ Add</button>
          <button
            className='icon-btn'
            onClick={() => setTheme(theme === "light" ? "dark" : "light")}
            aria-label="Toggle theme"
            title={theme === "light" ? "Dark mode" : "Light mode"}
          >
            {theme === "light" ? "☾" : "☀"}
          </button>
          <button className='logout-btn' onClick={handleLogout}>Log out</button>
        </div>
      </div>
      {isDemo && (
        <div className="demo-banner">
          You're viewing a read-only demo.{" "}
          <button className="link-btn" onClick={handleLogout}>Sign up to keep your own shelf</button>
        </div>
      )}


			<div className="tabs-main">
        <button className={shelf === "feed" ? "active" : ""} onClick={() => setShelf("feed")}>
          Feed
        </button>
        <button className={shelf === "bookshelf" ? "active" : ""} onClick={() => setShelf("bookshelf")}>
          Bookshelf
        </button>
        <button className={shelf === "read" ? "active" : ""} onClick={() => setShelf("read")}>
					Diary
				</button>
				<button className={shelf === "want" ? "active" : ""} onClick={() => setShelf("want")}>
					Readlist
				</button>
			</div>

      {shelf === "want" && (
			<div className="tabs tabs-secondary">
				<button className={view === "list" ? "active" : ""} onClick={() => setView("list")}>
					List
				</button>
				<button className={view === "grid" ? "active" : ""} onClick={() => setView("grid")}>
					Grid
				</button>
			</div>
      )}

      {shelf === "feed" ? (
        <FeedPage 
          onAddReadlist={handleAddToReadlist}
          onAddDiary={(fields) => setPanelBook(fields)}
          ownedKeys={new Set(books.map((b) => b.work_key))} 
        />
        ) : shelf === "bookshelf" ? (
          <BookshelfPage
            books={books
              .filter((b) => b.status === "read")
              .sort((a, b) => (b.dateRead || "").localeCompare(a.dateRead || ""))}
            onOpen={setEditingBookId}
          />
        ) :shelf === "read" ? (
        <div className="diary">
          {diaryGroups.map((group) => (
            <div key={group.label} className="month-group">
              <div className="month-header">{group.label}</div>
              {group.days.map(({ day, entries }) =>
                entries.map((book) => (
                  <div key={book.id} className="diary-row">
                    <div className="diary-date">{day}</div>
                    <BookCard book={book} onClick={() => setEditingBookId(book.id)} compact />
                  </div>
                ))
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className={`books ${view}`}>
          {shelfBooks.map((book) => (
            <BookCard key={book.id} book={book} onClick={() => setEditingBookId(book.id)} />
          ))}
        </div>
      )}

      {editingBook && (
        <BookDetailPanel
          book={editingBook}
          onChange={(changes) => updateBook(editingBook.id, changes)}
          onDelete={() => handleDelete(editingBook.id)}
          onClose={() => setEditingBookId(null)}
          onMarkRead={() => handleMarkRead(editingBook.id)}
          onMoveToReadlist={() => { handleMoveToReadlist(editingBook.id); setEditingBookId(null) }}
          readOnly={isDemo} onReadOnly={() => setDemoNotice(true)}
        />
      )}

      {searchOpen && (
        <div className="search-overlay" onClick={() => setSearchOpen(false)}>
          <div className="search-modal" onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleSearch} className="search-form">
              <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search a book" />
              <button className="btn-primary" type="submit">{searching ? "Searching.." : "Search"}</button>
            </form>
            {searchError && <p className="search-error">{searchError}</p>}
            {results.length > 0 && (
              <div className="search-results">
                {results.map((book) => (
                  <div key={book.key} className="search-result" onClick={() => handleSelectResult(book)}>
                    {book.cover_i ? (
                      <img src={`https://covers.openlibrary.org/b/id/${book.cover_i}-S.jpg`} alt={book.title} />
                    ) : (
                      <div className="cover-placeholder" />
                    )}
                    <div>
                      <strong>{book.title}</strong>
                      <p className="dim">{book.author_name ? book.author_name[0] : "Unknown author"}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
      

      {panelBook && (
        <AddBookPanel book={panelBook}
          onAddDiary={handleAddToDiary}
          onAddReadlist={handleAddToReadlist}
          onClose={() => setPanelBook(null) }
        />
      )}

      {demoNotice && (
        <div className="panel-overlay" style={{ zIndex: 200 }} onClick={() => setDemoNotice(false)}>
          <div className="panel" onClick={(e) => e.stopPropagation()}>
            <button className="panel-close" onClick={() => setDemoNotice(false)}>✕</button>
            <p>You're viewing a read-only demo. Sign up to keep your own shelf.</p>
            <div className="panel-actions">
              <button className="btn-primary" onClick={handleLogout}>Sign up</button>
              <button className="btn-secondary" onClick={() => setDemoNotice(false)}>Close</button>
            </div>
          </div>
        </div>
      )}
      
    </>
  )
}

export default App