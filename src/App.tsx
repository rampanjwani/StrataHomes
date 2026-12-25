import { scrollAt, progressAt, travelLength } from './travel'
import { useEffect, useMemo, useRef, useState } from 'react'
import gsap from 'gsap'
import { ASSET_CREDITS, BRAND, STORY_BEATS } from './content'
import type { HouseAudit } from './house'
import { mountVillaScene, type SceneController } from './scene'

declare global {
  interface Window {
    __villa?: SceneController
  }
}

export default function App() {
  const stageRef = useRef<HTMLDivElement>(null)
  const scrollWrapRef = useRef<HTMLDivElement>(null)
  const controllerRef = useRef<SceneController | null>(null)

  const [progress, setProgress] = useState(0)
  const [webglError, setWebglError] = useState<string | null>(null)
  const [auditOpen, setAuditOpen] = useState(false)
  const [creditsOpen, setCreditsOpen] = useState(false)
  const [wallHidden, setWallHidden] = useState(false)
  const [audit, setAudit] = useState<HouseAudit | null>(null)

  // Demo enquiry form state (local only — never sent or stored)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [projectType, setProjectType] = useState('Custom Residence')
  const [message, setMessage] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [formSubmitted, setFormSubmitted] = useState(false)

  useEffect(() => {
    const el = stageRef.current
    if (!el) return

    let ctrl: SceneController | undefined
    const inFrame = window.parent !== window
    const signalParent = (type: string) => {
      if (inFrame) {
        window.parent.postMessage(
          { type, rect: [0, 0, window.innerWidth, window.innerHeight] },
          window.location.origin,
        )
      }
    }
    signalParent('ash-progress')

    try {
      ctrl = mountVillaScene(
        el,
        (loadedAudit) => {
          setAudit(loadedAudit)
          requestAnimationFrame(() => signalParent('ash-ready'))
        },
        (p) => setProgress(p),
        () => {
          signalParent('ash-failed')
          setWebglError('The house could not be loaded. Please reload to retry.')
        },
      )
    } catch (err) {
      signalParent('ash-failed')
      setWebglError(err instanceof Error ? err.message : 'WebGL is unavailable on this device.')
    }

    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCreditsOpen(false)
        setAuditOpen(false)
      }
      if (e.key === 'Escape' && inFrame && !document.querySelector('[role="dialog"]')) {
        signalParent('ash-return')
      }
    }
    window.addEventListener('keydown', onEsc)

    if (typeof ctrl !== 'undefined') {
      controllerRef.current = ctrl
      window.__villa = ctrl
      setAudit(ctrl.getAudit())
    }

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    // Drive a paused GSAP timeline from the current layout. A viewport resize
    // must not leave a scrub tween tied to the previous scroll range.
    const wrap = scrollWrapRef.current!
    const playhead = { p: 0 }
    const timeline = gsap.to(playhead, {
      p: 1,
      duration: 1,
      paused: true,
      ease: 'none',
      onUpdate() {
        const p = progressAt(playhead.p)
        if (ctrl) ctrl.setProgress(p)
        else setProgress(p)
      },
    })
    let raf = 0,
      lastFrame = 0,
      target = 0
    function advance(now: number) {
      raf = 0
      const dt = Math.max(1, now - lastFrame)
      lastFrame = now
      const v = target + (timeline.progress() - target) * Math.exp(-dt / 80)
      if (Math.abs(v - target) < 0.000035) timeline.progress(target)
      else {
        timeline.progress(v)
        raf = requestAnimationFrame(advance)
      }
    }
    function sync() {
      const range = Math.max(1, wrap.offsetHeight - innerHeight)
      const next = gsap.utils.clamp(0, 1, -wrap.getBoundingClientRect().top / range)
      if (next === target) return
      target = next
      if (reducedMotion) timeline.progress(target)
      else if (!raf) {
        lastFrame = performance.now()
        raf = requestAnimationFrame(advance)
      }
    }
    window.addEventListener('scroll', sync, { passive: true })
    window.addEventListener('resize', sync)
    sync()
    return () => {
      window.removeEventListener('keydown', onEsc)
      window.removeEventListener('scroll', sync)
      window.removeEventListener('resize', sync)
      cancelAnimationFrame(raf)
      timeline.kill()
      delete window.__villa
      ctrl?.dispose()
      controllerRef.current = null
    }
  }, [])

  const activeBeat = useMemo(() => {
    for (const beat of STORY_BEATS) {
      if (progress >= beat.range[0] && progress <= beat.range[1]) return beat
    }
    return STORY_BEATS[STORY_BEATS.length - 1]
  }, [progress])

  const [start, finish] = activeBeat.range
  const peak = activeBeat.jumpProgress
  const textStart = activeBeat.id === 'suite' ? 0.889 : start
  const textEnd = activeBeat.id === 'suite' ? 0.899 : activeBeat.id === 'kitchen' ? 0.865 : finish
  const edge =
    progress < peak ? (progress - textStart) / (peak - textStart) : (textEnd - progress) / (textEnd - peak)
  const fade = Math.max(0, Math.min(1, (edge - 0.1) / 0.55))
  const visibility = activeBeat.id === 'closing' && progress >= peak ? 1 : fade * fade * (3 - 2 * fade)

  const jumpToProgress = (target: number) => {
    const wrap = scrollWrapRef.current
    if (!wrap) return
    const total = wrap.scrollHeight - window.innerHeight
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    window.scrollTo({
      top: Math.max(0, Math.min(total, total * scrollAt(target))),
      behavior: reduced ? 'auto' : 'smooth',
    })
    if (reduced) {
      controllerRef.current?.setProgress(target)
    }
  }

  const toggleTestWall = () => {
    const ctrl = controllerRef.current
    if (!ctrl) return
    const next = !wallHidden
    ctrl.setTestWallHidden(next)
    setWallHidden(next)
  }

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
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <svg
            width="34"
            height="34"
            viewBox="0 0 36 36"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden="true"
          >
            <path d="M2 17 18 4l16 13M6 14v17h24V14M12 31V16l6-5 6 5v15M18 11v20" />
          </svg>
          <div>
            <strong>{BRAND.name}</strong>
          </div>
        </div>
        <nav className="topbar-actions" aria-label="Primary actions">
          <button className="btn-ghost chapter" onClick={() => jumpToProgress(0.167)}>
            Construction
          </button>
          <button className="btn-ghost chapter" onClick={() => jumpToProgress(0.726)}>
            Interiors
          </button>
          <button type="button" className="btn-ghost" onClick={() => setCreditsOpen(true)}>
            Credits
          </button>
          <a className="btn-ghost" href="./library.html">
            Library
          </a>
          <button
            type="button"
            className="btn-solid"
            onClick={() =>
              document.querySelector('#enquire')?.scrollIntoView({
                behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
              })
            }
          >
            Enquire
          </button>
        </nav>
      </header>

      <div ref={scrollWrapRef} className="scroll-sequence" style={{ height: `${(travelLength + 1) * 100}vh` }}>
        <div className="sticky-viewport">
          {webglError ? (
            <div className="webgl-fallback" role="alert">
              <h2>Interactive 3D view unavailable</h2>
              <p>{webglError}</p>
              <p>You can still review the building stages, asset credits, and local enquiry form below.</p>
            </div>
          ) : (
            <div ref={stageRef} className="canvas-host" aria-label="3D architectural construction scene" />
          )}

          {/* Active stage caption */}
          <aside
            style={{
              opacity: visibility,
              transform: 'translateY(' + (1 - visibility) * 16 + 'px)',
            }}
            data-between-rooms={progress < textStart || progress > textEnd}
            className={`caption-card align-${activeBeat.align ?? 'left'}`}
            aria-live="polite"
          >
            <p className="caption-step">{activeBeat.stepLabel}</p>
            <h1>{activeBeat.title}</h1>
            <p className="caption-body">{activeBeat.body}</p>
          </aside>

          <div
            className="film-progress"
            aria-hidden="true"
            style={{ transform: 'scaleX(' + progress + ')' }}
          />
          <div className="counter" aria-hidden="true">
            {activeBeat.stepLabel.slice(0, 2)} <span>/ {STORY_BEATS.length}</span>
          </div>
          <nav className="progress-rail" aria-label="Construction stages">
            <div className="rail-track">
              <div className="rail-fill" style={{ height: `${progress * 100}%` }} />
            </div>
            {STORY_BEATS.map((beat) => {
              const active = beat.id === activeBeat.id
              return (
                <button
                  key={beat.id}
                  type="button"
                  className={`rail-dot ${active ? 'is-active' : ''}`}
                  title={beat.title}
                  aria-label={`Jump to ${beat.stepLabel} · ${beat.title}`}
                  aria-current={active ? 'step' : undefined}
                  onClick={() => jumpToProgress(beat.jumpProgress)}
                />
              )
            })}
          </nav>

          {/* Phase 1 Audit Drawer */}
          {auditOpen && audit && (
            <section className="audit-panel" aria-label="Phase 1 Model Audit">
              <div className="audit-head">
                <h2>Phase 1 Model Audit</h2>
                <button type="button" className="btn-ghost" onClick={() => setAuditOpen(false)}>
                  ×
                </button>
              </div>
              <p className="audit-badge">
                {audit.sourceStatus === 'american-glb'
                  ? 'Active: American House by AleixoAlonso · Modular House 15 furnishings'
                  : 'Temporary placeholder active'}
              </p>
              <dl className="audit-grid">
                <dt>Meshes</dt>
                <dd>{audit.meshes}</dd>
                <dt>Triangles</dt>
                <dd>{audit.triangles.toLocaleString()}</dd>
                <dt>Materials</dt>
                <dd>{audit.materials}</dd>
                <dt>Footprint</dt>
                <dd>
                  {audit.footprint.width}m × {audit.footprint.depth}m
                </dd>
                <dt>Door clearance</dt>
                <dd>
                  {audit.entranceClearance.width}m × {audit.entranceClearance.height}m
                </dd>
                <dt>Progress</dt>
                <dd>{Math.round(progress * 100)}%</dd>
              </dl>
              <div className="audit-actions">
                <button type="button" className="btn-solid" onClick={toggleTestWall}>
                  {wallHidden ? 'Restore Front Test Wall' : 'Hide Front Test Wall'}
                </button>
                <button type="button" className="btn-ghost" onClick={() => jumpToProgress(0.735)}>
                  Entrance Camera
                </button>
              </div>
              <ul className="audit-notes">
                {audit.notes.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            </section>
          )}

          <div className="scroll-hint" style={{ opacity: progress < 0.04 ? 1 : 0 }}>
            Scroll to explore ↓
          </div>
        </div>
      </div>

      {/* Closing local-only demo enquiry section */}
      <section className="closing-section" id="enquire">
        <div className="practice">
          <article>
            <h3>Site planning</h3>We map the slope, track the sun and choose which views each room will frame.
          </article>
          <article>
            <h3>Construction</h3>One team oversees the work from the concrete pour to the final roof tile.
          </article>
          <article>
            <h3>Interiors</h3>We design the joinery, lighting and finishes around how you use each room.
          </article>
        </div>
        <div className="closing-inner">
          <div>
            <p className="caption-step">Strata Homes · Project enquiry</p>
            <h2>Where will you build?</h2>
            <p className="closing-copy">
              Tell us about your land and the home you have in mind.
              <small>
                Strata Homes is fictional. This demo checks your brief in your browser without sending or
                saving it.
              </small>
            </p>
            <button type="button" className="btn-ghost" onClick={() => jumpToProgress(0)}>
              ↑ Replay from bare ground
            </button>
          </div>

          <form className="enquiry-form" onSubmit={handleEnquirySubmit} noValidate>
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
                placeholder="alex@example.com"
                required
              />
            </label>
            <label>
              Project type
              <select value={projectType} onChange={(e) => setProjectType(e.target.value)}>
                <option>Custom Residence</option>
                <option>Full Renovation</option>
                <option>Architectural Feasibility</option>
              </select>
            </label>
            <label>
              Project notes
              <textarea
                rows={3}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Tell us about your site and timeline…"
              />
            </label>
            {formError && (
              <p className="form-error" role="alert">
                {formError}
              </p>
            )}
            {formSubmitted && (
              <p className="form-success" role="status">
                Your brief is ready. This demo keeps it on this page only.
              </p>
            )}
            <button type="submit" className="btn-solid">
              Validate Demo Enquiry
            </button>
          </form>
        </div>
      </section>

      {creditsOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Asset Credits">
          <div className="modal-card">
            <div className="audit-head">
              <h2>Asset & License Register</h2>
              <button type="button" className="btn-ghost" onClick={() => setCreditsOpen(false)}>
                Close
              </button>
            </div>
            <button
              className="btn-ghost"
              onClick={() => {
                setCreditsOpen(false)
                setAuditOpen(true)
                if (window.scrollY > (scrollWrapRef.current?.offsetHeight ?? 0) - innerHeight)
                  jumpToProgress(0.68)
              }}
            >
              Model details
            </button>{' '}
            {window.parent === window && <a href="./audit.html">Inspect model</a>}
            <p>
              Strata Homes is a fictional portfolio project. No endorsement by the asset creators is implied.
            </p>
            <a href="./notices.txt" target="_blank" rel="noreferrer">
              Software, font and asset notices
            </a>
            <div className="credits-list">
              {ASSET_CREDITS.map((c) => (
                <article key={c.item} className="credit-row">
                  <strong>{c.source.startsWith('https') ? <a href={c.source}>{c.item}</a> : c.item}</strong>
                  <span>{c.creator}</span>
                  <span>
                    {c.license.startsWith('Creative Commons') ? (
                      <a href="https://creativecommons.org/licenses/by/4.0/">{c.license}</a>
                    ) : c.license.includes('CC0') ? (
                      <a href="https://polyhaven.com/license">{c.license}</a>
                    ) : (
                      c.license
                    )}
                  </span>
                  <span className="credit-status">{c.status}</span>
                </article>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
