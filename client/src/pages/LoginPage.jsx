import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { publicApi } from '../api/apiClient.js'
import { useAuth } from '../context/AuthContext.jsx'
import '../App.css'

function getErrorMessage(requestError) {
  const apiMessage = requestError.response?.data?.message
  if (Array.isArray(apiMessage)) {
    return apiMessage.join(' ')
  }
  if (typeof apiMessage === 'string') {
    return apiMessage
  }
  return requestError instanceof Error
    ? requestError.message
    : 'An unexpected error occurred.'
}

function LoginPage() {
  const [formData, setFormData] = useState({ email: '', password: '' })
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const { login } = useAuth()

  const handleChange = (event) => {
    const { name, value } = event.target
    setFormData((currentFormData) => ({
      ...currentFormData,
      [name]: value,
    }))
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (isLoading) {
      return
    }

    setIsLoading(true)
    setError('')

    try {
      const { data } = await publicApi.post('/auth/login', formData)

      if (
        typeof data?.accessToken !== 'string' ||
        !data.user ||
        typeof data.user !== 'object'
      ) {
        throw new Error('The login endpoint returned an unexpected response.')
      }

      login(data.accessToken, data.user)
      navigate('/dashboard', { replace: true })
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="login-heading">
        <h1 id="login-heading">Log in</h1>
        {location.state?.message && (
          <p className="form-success" role="status">
            {location.state.message}
          </p>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <form className="auth-form" onSubmit={handleSubmit}>
          <label>
            Email
            <input
              type="email"
              name="email"
              autoComplete="email"
              maxLength={254}
              value={formData.email}
              onChange={handleChange}
              required
            />
          </label>
          <label>
            Password
            <input
              type="password"
              name="password"
              autoComplete="current-password"
              maxLength={72}
              value={formData.password}
              onChange={handleChange}
              required
            />
          </label>
          <button type="submit" disabled={isLoading}>
            {isLoading ? 'Logging in...' : 'Log in'}
          </button>
        </form>
        <p className="auth-alternate">
          Need an account? <Link to="/register">Register</Link>
        </p>
      </section>
    </main>
  )
}

export default LoginPage
