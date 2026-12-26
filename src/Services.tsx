import { memo, useState } from 'react'

// Keep local input state independent of camera-frame updates.
export const Services = memo(function Services() {
  // Demo enquiry form state (local only — never sent or stored)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [projectType, setProjectType] = useState('All three services')
  const [message, setMessage] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [formSubmitted, setFormSubmitted] = useState(false)

  const handleEnquirySubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !email.trim() || !email.includes('@')) {
      setFormError('Please enter your name and a valid email address.')
      setFormSubmitted(false)
      return
    }
    setFormError(null)
    setFormSubmitted(true)
  }

  return (
    <div className="closing-inner">
      <div className="closing-info">
        <p className="caption-step">Our services</p>
        <h2>How can we help?</h2>
        <div className="practice">
          <article>
            <div>
              <h3>Site planning</h3>
              <p>We map access, sunlight and views to find the best position for your home.</p>
            </div>
          </article>
          <article>
            <div>
              <h3>Construction</h3>
              <p>We coordinate trades and guide you through key decisions from foundations to handover.</p>
            </div>
          </article>
          <article>
            <div>
              <h3>Interiors</h3>
              <p>We plan furniture layouts, lighting, cabinetry and finishes for each room.</p>
            </div>
          </article>
        </div>
      </div>
      <form className="enquiry-form" onSubmit={handleEnquirySubmit} noValidate>
        <h3>Project enquiry</h3>
        <label>
          Full name
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Alex Morgan"
            required
          />
        </label>
        <label>
          Email address
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Your email"
            required
          />
        </label>
        <label>
          Service needed
          <select value={projectType} onChange={(e) => setProjectType(e.target.value)}>
            <option>All three services</option>
            <option>Site planning</option>
            <option>Construction</option>
            <option>Interiors</option>
          </select>
        </label>
        <label>
          Project notes
          <textarea
            rows={3}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Location and project goals"
          />
        </label>
        <small>Preview only. Your details stay on this page and aren’t sent.</small>
        {formError && (
          <p className="form-error" role="alert">
            {formError}
          </p>
        )}
        {formSubmitted && (
          <p className="form-success" role="status">
            Your contact details are complete. No enquiry has been sent.
          </p>
        )}
        <button type="submit" className="btn-solid">
          Check enquiry
        </button>
      </form>
    </div>
  )
})
