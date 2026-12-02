import { useEffect, useState } from 'react'
import axios from 'axios'
import { publicApi } from '../api/apiClient.js'
import BookCard from './BookCard.jsx'

function BookGrid({ genreId, search }) {
  const [result, setResult] = useState(null)
  const queryKey = JSON.stringify([genreId ?? null, search ?? null])

  useEffect(() => {
    const controller = new AbortController()
    const params = {}

    if (genreId !== undefined && genreId !== null) {
      params.genreId = genreId
    }
    if (search !== undefined && search !== null) {
      params.search = search
    }

    publicApi
      .get('/books', {
        params,
        signal: controller.signal,
      })
      .then(({ data }) => {
        if (!Array.isArray(data)) {
          throw new Error('The books endpoint returned an unexpected response.')
        }
        setResult({ queryKey, books: data, error: '' })
      })
      .catch((requestError) => {
        if (axios.isCancel(requestError)) {
          return
        }
        setResult({
          queryKey,
          books: [],
          error:
            requestError instanceof Error
              ? requestError.message
              : 'An unexpected error occurred.',
        })
      })

    return () => controller.abort()
  }, [genreId, search, queryKey])

  const currentResult = result?.queryKey === queryKey ? result : null

  if (!currentResult) {
    return (
      <p className="book-grid__message" role="status">
        Loading books...
      </p>
    )
  }

  if (currentResult.error) {
    return (
      <p className="book-grid__message" role="alert">
        Could not load books: {currentResult.error}
      </p>
    )
  }

  if (currentResult.books.length === 0) {
    return (
      <p className="book-grid__message" role="status">
        No books found.
      </p>
    )
  }

  return (
    <section className="book-grid" aria-label="Books">
      {currentResult.books.map((book) => (
        <BookCard key={book.id} book={book} />
      ))}
    </section>
  )
}

export default BookGrid
