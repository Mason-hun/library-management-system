import { createContext, useContext, useEffect, useReducer } from 'react'

const STORAGE_KEY = 'readingList'

// eslint-disable-next-line react-refresh/only-export-components
export const ReadingListContext = createContext(undefined)

// eslint-disable-next-line react-refresh/only-export-components
export function readingListReducer(readingList, action) {
  switch (action.type) {
    case 'ADD_BOOK':
      return readingList.some((book) => book.id === action.book.id)
        ? readingList
        : [...readingList, action.book]
    case 'REMOVE_BOOK':
      return readingList.filter((book) => book.id !== action.id)
    case 'CLEAR_LIST':
      return []
    default:
      return readingList
  }
}

function getInitialReadingList() {
  try {
    const storedReadingList = window.localStorage.getItem(STORAGE_KEY)
    if (!storedReadingList) {
      return []
    }

    const parsedReadingList = JSON.parse(storedReadingList)
    return Array.isArray(parsedReadingList)
      ? parsedReadingList.filter(
          (book) =>
            book !== null &&
            typeof book === 'object' &&
            Object.hasOwn(book, 'id'),
        )
      : []
  } catch {
    return []
  }
}

export function ReadingListProvider({ children }) {
  const [readingList, dispatch] = useReducer(
    readingListReducer,
    undefined,
    getInitialReadingList,
  )

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(readingList))
    } catch {
      // Storage can be unavailable or full; in-memory state remains usable.
    }
  }, [readingList])

  const addBook = (book) => dispatch({ type: 'ADD_BOOK', book })
  const removeBook = (id) => dispatch({ type: 'REMOVE_BOOK', id })
  const clearList = () => dispatch({ type: 'CLEAR_LIST' })

  return (
    <ReadingListContext.Provider
      value={{ readingList, addBook, removeBook, clearList }}
    >
      {children}
    </ReadingListContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useReadingList() {
  const context = useContext(ReadingListContext)
  if (context === undefined) {
    throw new Error('useReadingList must be used within a ReadingListProvider')
  }
  return context
}
