import { Link } from 'react-router-dom'
import { useState } from 'react'
import { useReadingList } from '../context/ReadingListContext.jsx'

function BookCard({ book }) {
  const { readingList, addBook } = useReadingList()
  const [feedback, setFeedback] = useState('')

  const handleAddBook = () => {
    if (readingList.some((savedBook) => savedBook.id === book.id)) {
      setFeedback('This book is already in your reading list.')
      return
    }

    addBook(book)
    setFeedback('Book added to your reading list.')
  }

  return (
    <article className="book-card">
      <h2 className="book-card__title">
        <Link to={`/books/${book.id}`}>{book.title}</Link>
      </h2>
      <dl className="book-card__details">
        <div>
          <dt>Author</dt>
          <dd>{book.author}</dd>
        </div>
        <div>
          <dt>Genre</dt>
          <dd>{book.genre.name}</dd>
        </div>
        <div>
          <dt>ISBN</dt>
          <dd>{book.isbn}</dd>
        </div>
        <div>
          <dt>Publication year</dt>
          <dd>{book.publishedYear ?? 'Not specified'}</dd>
        </div>
        <div>
          <dt>Total copies</dt>
          <dd>{book.totalCopies}</dd>
        </div>
      </dl>
      <button className="reading-list-button" type="button" onClick={handleAddBook}>
        Add to Reading List
      </button>
      {feedback && (
        <p className="reading-list-feedback" role="status">
          {feedback}
        </p>
      )}
    </article>
  )
}

export default BookCard
