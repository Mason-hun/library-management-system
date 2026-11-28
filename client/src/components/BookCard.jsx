import { Link } from 'react-router-dom'

function BookCard({ book }) {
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
    </article>
  )
}

export default BookCard
