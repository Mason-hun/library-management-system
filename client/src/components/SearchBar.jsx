import { useEffect, useState } from 'react'

function SearchBar({ onSearch }) {
  const [value, setValue] = useState('')

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      onSearch(value.trim())
    }, 400)

    return () => clearTimeout(timeoutId)
  }, [value, onSearch])

  return (
    <label className="filter-control book-search">
      <span>Search books</span>
      <input
        type="search"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder="Search by title or author"
      />
    </label>
  )
}

export default SearchBar
