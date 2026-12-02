import { useState } from 'react'
import '../App.css'

const studySpaces = [
  { id: 'quiet-room', name: 'Quiet Study Room' },
  { id: 'group-room', name: 'Group Study Room' },
  { id: 'reading-area', name: 'Reading Area' },
]

function getLocalDateString(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function SpaceBookingPage() {
  const [formData, setFormData] = useState({
    studySpace: '',
    date: '',
    startTime: '',
    endTime: '',
  })
  const [feedback, setFeedback] = useState({ error: '', success: '' })
  const today = getLocalDateString(new Date())

  const handleChange = (event) => {
    const { name, value } = event.target
    setFormData((currentFormData) => ({
      ...currentFormData,
      [name]: value,
    }))
    setFeedback({ error: '', success: '' })
  }

  const handleSubmit = (event) => {
    event.preventDefault()

    if (
      !formData.studySpace ||
      !formData.date ||
      !formData.startTime ||
      !formData.endTime
    ) {
      setFeedback({
        error: 'Please complete every field before continuing.',
        success: '',
      })
      return
    }

    if (formData.date < today) {
      setFeedback({
        error: 'Choose today or a future date for your study session.',
        success: '',
      })
      return
    }

    if (formData.endTime <= formData.startTime) {
      setFeedback({
        error: 'The end time must be later than the start time.',
        success: '',
      })
      return
    }

    setFeedback({
      error: '',
      success:
        'Your booking details are valid. Booking submission is not available yet.',
    })
  }

  return (
    <main className="booking-page">
      <section className="booking-card" aria-labelledby="booking-heading">
        <h1 id="booking-heading">Study-space booking</h1>
        <p className="booking-description">
          Select a space and time to review your booking details.
        </p>
        {feedback.error && (
          <p className="form-error" role="alert">
            {feedback.error}
          </p>
        )}
        {feedback.success && (
          <p className="form-success" role="status">
            {feedback.success}
          </p>
        )}
        <form className="auth-form booking-form" onSubmit={handleSubmit} noValidate>
          <label>
            Study space
            <select
              name="studySpace"
              value={formData.studySpace}
              onChange={handleChange}
              required
            >
              <option value="">Choose a study space</option>
              {studySpaces.map((space) => (
                <option key={space.id} value={space.id}>
                  {space.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Booking date
            <input
              type="date"
              name="date"
              min={today}
              value={formData.date}
              onChange={handleChange}
              required
            />
          </label>
          <label>
            Start time
            <input
              type="time"
              name="startTime"
              value={formData.startTime}
              onChange={handleChange}
              required
            />
          </label>
          <label>
            End time
            <input
              type="time"
              name="endTime"
              value={formData.endTime}
              onChange={handleChange}
              required
            />
          </label>
          <button type="submit">Review booking</button>
        </form>
      </section>
    </main>
  )
}

export default SpaceBookingPage
