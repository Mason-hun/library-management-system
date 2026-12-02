import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { useReadingList } from '../context/ReadingListContext.jsx'

function Navbar() {
  const { accessToken, logout } = useAuth()
  const { readingList } = useReadingList()
  const navigate = useNavigate()

  const handleLogout = () => {
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <header className="app-navbar">
      <nav aria-label="Main navigation">
        <Link className="app-navbar__link" to="/">
          Home
        </Link>
        {accessToken ? (
          <>
            <Link className="app-navbar__link" to="/dashboard">
              Dashboard
            </Link>
            <button
              className="app-navbar__logout"
              type="button"
              onClick={handleLogout}
            >
              Log out
            </button>
          </>
        ) : (
          <>
            <Link className="app-navbar__link" to="/login">
              Log in
            </Link>
            <Link className="app-navbar__link" to="/register">
              Register
            </Link>
          </>
        )}
      </nav>
      <span className="app-navbar__count" aria-live="polite">
        Reading list: {readingList.length}
      </span>
    </header>
  )
}

export default Navbar
