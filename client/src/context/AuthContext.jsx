import { createContext, useCallback, useContext, useMemo, useState } from 'react'

const AuthContext = createContext(undefined)
const TOKEN_KEY = 'accessToken'
const USER_KEY = 'user'

function getStoredAuth() {
  try {
    const accessToken = window.localStorage.getItem(TOKEN_KEY)
    let user = null

    try {
      user = JSON.parse(window.localStorage.getItem(USER_KEY) ?? 'null')
    } catch {
      user = null
    }

    return { accessToken, user }
  } catch {
    return { accessToken: null, user: null }
  }
}

export function AuthProvider({ children }) {
  const [auth, setAuth] = useState(getStoredAuth)

  const login = useCallback((accessToken, user) => {
    try {
      window.localStorage.setItem(USER_KEY, JSON.stringify(user))
      window.localStorage.setItem(TOKEN_KEY, accessToken)
    } catch {
      try {
        window.localStorage.removeItem(TOKEN_KEY)
        window.localStorage.removeItem(USER_KEY)
      } catch {
        // Keep the storage failure as the reported error.
      }
      throw new Error(
        'Login succeeded, but browser storage is unavailable. Enable storage and try again.',
      )
    }

    setAuth({ accessToken, user })
  }, [])

  const logout = useCallback(() => {
    try {
      window.localStorage.removeItem(TOKEN_KEY)
      window.localStorage.removeItem(USER_KEY)
    } finally {
      setAuth({ accessToken: null, user: null })
    }
  }, [])

  const value = useMemo(
    () => ({ ...auth, login, logout }),
    [auth, login, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
