import { useEffect, useRef, useState } from 'react'
import { authenticatedApi, publicApi } from '../api/apiClient.js'
import '../App.css'

const emptyForm = {
  studySpace: '',
  date: '',
  startTime: '',
  endTime: '',
}

function getEastAfricaDateString(date) {
  const eastAfricaDate = new Date(date.getTime() + 3 * 60 * 60 * 1000)
  const year = eastAfricaDate.getUTCFullYear()
  const month = String(eastAfricaDate.getUTCMonth() + 1).padStart(2, '0')
  const day = String(eastAfricaDate.getUTCDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function getBookingErrorMessage(error) {
  switch (error?.response?.status) {
    case 400:
      return 'Invalid booking details. Check the selected space, date, and times.'
    case 401:
      return 'Authentication is required or has expired. Please sign in again.'
    case 403:
      return 'You do not have permission to create this booking.'
    case 404:
      return 'The selected study space could not be found. Refresh the page and choose another.'
    case 409:
      return 'That study space is unavailable at the selected time. Choose another time.'
    default:
      return 'We could not submit your booking. Please try again.'
  }
}

function SpaceBookingPage() {
  const [formData, setFormData] = useState(emptyForm)
  const [feedback, setFeedback] = useState({ error: '', success: '' })
  const [spaces, setSpaces] = useState([])
  const [spacesLoading, setSpacesLoading] = useState(true)
  const [spacesError, setSpacesError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const submissionInProgress = useRef(false)
  const today = getEastAfricaDateString(new Date())

  useEffect(() => {
    const controller = new AbortController()

    publicApi
      .get('/spaces', { signal: controller.signal })
      .then(({ data }) => {
        if (
          !Array.isArray(data) ||
          data.some(
            (space) =>
              !Number.isInteger(space.id) || typeof space.name !== 'string',
          )
        ) {
          throw new Error(
            'The spaces endpoint returned an unexpected response.',
          )
        }
        setSpaces(data)
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setSpacesError(
            'Could not load study spaces. Refresh the page to try again.',
          )
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setSpacesLoading(false)
        }
      })

    return () => controller.abort()
  }, [])

  const handleChange = (event) => {
    const { name, value } = event.target
    setFormData((currentFormData) => ({
      ...currentFormData,
      [name]: value,
    }))
    setFeedback({ error: '', success: '' })
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (submissionInProgress.current) {
      return
    }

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

    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(formData.date) ||
      !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(formData.startTime) ||
      !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(formData.endTime)
    ) {
      setFeedback({
        error: 'Enter a valid date and 24-hour start and end times.',
        success: '',
      })
      return
    }

    const parsedDate = new Date(`${formData.date}T00:00:00Z`)
    if (
      Number.isNaN(parsedDate.getTime()) ||
      parsedDate.toISOString().slice(0, 10) !== formData.date
    ) {
      setFeedback({
        error: 'Choose a valid booking date.',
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

    const startTime = Date.parse(
      `${formData.date}T${formData.startTime}:00+03:00`,
    )
    if (startTime <= Date.now()) {
      setFeedback({
        error:
          'Choose a start time that is still in the future in East Africa Time.',
        success: '',
      })
      return
    }

    submissionInProgress.current = true
    setIsSubmitting(true)
    setFeedback({ error: '', success: '' })

    try {
      const { data } = await authenticatedApi.post('/bookings', {
        spaceId: Number(formData.studySpace),
        date: formData.date,
        startTime: formData.startTime,
        endTime: formData.endTime,
      })

      if (data?.status !== 'CONFIRMED') {
        throw new Error('The booking was not confirmed.')
      }

      setFormData(emptyForm)
      setFeedback({
        error: '',
        success: 'Your study-space booking is confirmed.',
      })
    } catch (error) {
      setFeedback({
        error: getBookingErrorMessage(error),
        success: '',
      })
    } finally {
      submissionInProgress.current = false
      setIsSubmitting(false)
    }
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
        {spacesLoading && (
          <p role="status">Loading available study spaces...</p>
        )}
        {spacesError && (
          <p className="form-error" role="alert">
            {spacesError}
          </p>
        )}
        {!spacesLoading && !spacesError && spaces.length === 0 && (
          <p role="status">There are no study spaces currently available.</p>
        )}
        <form
          className="auth-form booking-form"
          onSubmit={handleSubmit}
          noValidate
        >
          <label>
            Study space
            <select
              name="studySpace"
              value={formData.studySpace}
              onChange={handleChange}
              disabled={
                spacesLoading ||
                Boolean(spacesError) ||
                spaces.length === 0 ||
                isSubmitting
              }
              required
            >
              <option value="">Choose a study space</option>
              {spaces.map((space) => (
                <option key={space.id} value={space.id}>
                  {space.name} — {space.location}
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
          <button
            type="submit"
            disabled={
              isSubmitting ||
              spacesLoading ||
              Boolean(spacesError) ||
              spaces.length === 0
            }
          >
            {isSubmitting ? 'Submitting booking...' : 'Book study space'}
          </button>
        </form>
      </section>
    </main>
  )
}

export default SpaceBookingPage
