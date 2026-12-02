import { useEffect, useState } from 'react'
import axios from 'axios'
import { Link, useParams } from 'react-router-dom'
import { publicApi } from '../api/apiClient.js'

function BookDetail() {
  const { id } = useParams()
  const [result, setResult] = useState(null)

  useEffect(() => {
    const controller = new AbortController()

    publicApi
      .get(`/books/${id}`, {
        signal: controller.signal,
      })
      .then(({ data }) => {
        setResult({ id, book: data, error: '', notFound: false })
      })
      .catch((requestError) => {
        if (axios.isCancel(requestError)) {
          return
        }

        const notFound =
          axios.isAxiosError(requestError) &&
          requestError.response?.status === 404

        setResult({
          id,
          book: null,
          error:
            requestError instanceof Error
              ? requestError.message
              : 'An unexpected error occurred.',
          notFound,
        })
      })

    return () => controller.abort()
  }, [id])

  const currentResult = result?.id === id ? result : null

  return (
    <main className="book-detail-page">
      <Link className="back-link" to="/">
        Back to library
      </Link>
      {!currentResult ? (
        <p className="book-detail-message" role="status">
          Loading book...
        </p>
      ) : currentResult.notFound ? (
        <p className="book-detail-message" role="alert">
          Book not found.
        </p>
      ) : currentResult.error ? (
        <p className="book-detail-message" role="alert">
          Could not load book: {currentResult.error}
        </p>
      ) : (
        <article className="book-detail-card">
          <h1>{currentResult.book.title}</h1>
          <dl className="book-card__details">
            <div>
              <dt>Author</dt>
              <dd>{currentResult.book.author}</dd>
            </div>
            <div>
              <dt>ISBN</dt>
              <dd>{currentResult.book.isbn}</dd>
            </div>
            <div>
              <dt>Publication year</dt>
              <dd>{currentResult.book.publishedYear ?? 'Not specified'}</dd>
            </div>
            <div>
              <dt>Genre</dt>
              <dd>{currentResult.book.genre.name}</dd>
            </div>
            <div>
              <dt>Total copies</dt>
              <dd>{currentResult.book.totalCopies}</dd>
            </div>
          </dl>
        </article>
      )}
    </main>
  )
}

export default BookDetail
