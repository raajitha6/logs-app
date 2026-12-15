const PER_SHELF = 6
const MIN_SHELVES = 3

function BookshelfPage({ books, onOpen }) {
  const rows = []
  for (let i = 0; i < books.length; i += PER_SHELF) rows.push(books.slice(i, i + PER_SHELF))
  while (rows.length < MIN_SHELVES) rows.push([])

  return (
    <>
      <div className="bookcase">
        {rows.map((row, i) => (
          <div key={i} className="shelf">
            <div className="shelf-books">
              {row.map((book) => (
                <button
                  key={book.id}
                  className="shelf-book"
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
            <div className="plank" />
          </div>
        ))}
      </div>
      {books.length === 0 && <p className="dim">Books you mark as read will appear on your shelf.</p>}
    </>
  )
}

export default BookshelfPage