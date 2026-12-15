const PER_SHELF = 6
const MIN_SHELVES = 3
const SPLITS = [3, 2, 4]
const SCALES = [0.94, 1, 0.88, 0.97, 0.91, 1]

function Bay({ slots, books, onOpen }) {
  return (
    <div className="bay" style={{ '--slots': slots }}>
      {books.map((book) => (
        <button
          key={book.id}
          className="shelf-book"
          style={{ '--s': SCALES[book.id % SCALES.length] }}
          onClick={() => onOpen(book.id)}
          title={book.author ? `${book.title} - ${book.author}` : book.title}
        >
          {book.coverUrl ? (
            <img src={book.coverUrl} alt={book.title} />
          ) : (
            <span className="spine-title">{book.title}</span>
          )}
        </button>
      ))}
    </div>
  )
}

function BookshelfPage({ books, onOpen }) {
  const rows = []
  for (let i = 0; i < books.length; i += PER_SHELF) rows.push(books.slice(i, i + PER_SHELF))
  while (rows.length < MIN_SHELVES) rows.push([])

  return (
    <>
      <div className="bookcase">
        <div className="bookcase-inner">
          {rows.map((row, i) => {
            const split = SPLITS[i % SPLITS.length]
            return (
              <div key={i} className="shelf">
                <div className="shelf-row">
                  <Bay slots={split} books={row.slice(0, split)} onOpen={onOpen} />
                  <div className="divider" />
                  <Bay slots={PER_SHELF - split} books={row.slice(split)} onOpen={onOpen} />
                </div>
                <div className="plank" />
              </div>
            )
          })}
        </div>
      </div>
      {books.length === 0 && <p className="dim">Books you mark as read will appear on your shelf.</p>}
    </>
  )
}

export default BookshelfPage