import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { useReadingList } from '../context/ReadingListContext.jsx'
import '../App.css'

function DashboardPage() {
  const { user } = useAuth()
  const { readingList } = useReadingList()

  return (
    <main className="dashboard-page">
      <section className="dashboard-card">
        <h1>Dashboard</h1>
        {typeof user?.name === 'string' && <p>Welcome, {user.name}.</p>}
        <nav className="dashboard-links" aria-label="Dashboard navigation">
          <Link className="dashboard-link" to="/">
            <strong>Book catalogue</strong>
            <span>Browse the library catalogue.</span>
          </Link>
          <div className="dashboard-link dashboard-link--unavailable">
            <strong>Reading list</strong>
            <span>
              {readingList.length} {readingList.length === 1 ? 'book' : 'books'}{' '}
              saved · Coming soon
            </span>
          </div>
          <Link className="dashboard-link" to="/booking">
            <strong>Space booking</strong>
            <span>Review study-space booking details.</span>
          </Link>
        </nav>
      </section>
    </main>
  )
}

export default DashboardPage
