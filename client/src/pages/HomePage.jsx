import { useEffect, useState } from 'react'
import axios from 'axios'
import { publicApi } from '../api/apiClient.js'
import BookGrid from '../components/BookGrid.jsx'
import SearchBar from '../components/SearchBar.jsx'
import '../App.css'

function HomePage() {
  const [search, setSearch] = useState('')
  const [genreId, setGenreId] = useState()
  const [genreResult, setGenreResult] = useState(null)

  useEffect(() => {
    const controller = new AbortController()

    publicApi
      .get('/genres', {
        signal: controller.signal,
      })
      .then(({ data }) => {
        if (!Array.isArray(data)) {
          throw new Error('The genres endpoint returned an unexpected response.')
        }
        setGenreResult({ genres: data, error: '' })
      })
      .catch((requestError) => {
        if (axios.isCancel(requestError)) {
          return
        }
        setGenreResult({
          genres: [],
          error:
            requestError instanceof Error
              ? requestError.message
              : 'An unexpected error occurred.',
        })
      })

    return () => controller.abort()
  }, [])

  const handleGenreChange = (event) => {
    const value = event.target.value
    setGenreId(value === '' ? undefined : Number(value))
  }

  return (
    <main className="home-page">
      <h1>Library Books</h1>
      <div className="book-filters">
        <SearchBar onSearch={setSearch} />
        <div className="filter-control genre-filter">
          <label htmlFor="genre-select">Genre</label>
          <select
            id="genre-select"
            value={genreId ?? ''}
            onChange={handleGenreChange}
            disabled={!genreResult || Boolean(genreResult.error)}
          >
            <option value="">All genres</option>
            {genreResult?.genres.map((genre) => (
              <option key={genre.id} value={genre.id}>
                {genre.name}
              </option>
            ))}
          </select>
          {!genreResult && (
            <p className="filter-message" role="status">
              Loading genres...
            </p>
          )}
          {genreResult?.error && (
            <p className="filter-message" role="alert">
              Could not load genres: {genreResult.error}
            </p>
          )}
        </div>
      </div>
      <BookGrid genreId={genreId} search={search} />
    </main>
  )
}

export default HomePage
