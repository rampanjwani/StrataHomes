import { Services } from './Services'
import { chapterNavigation } from './chapters'
import { useEffect, useRef, useState } from 'react'
import { ASSET_CREDITS, BRAND, STORY_BEATS as beats } from './content'
import type { HouseAudit } from './house'
import type { SceneController } from './scene'
import { openWalkthrough } from './openWalkthrough'

declare global {
  interface Window {
    __villa?: SceneController
  }
}

const sections = [
  ['arrival', 'Site planning'],
  ['footings', 'Construction'],
  ['entry', 'Interiors'],
  ['closing', 'Finished home'],
].map(([id, label]) => ({ label, beat: beats.find((beat) => beat.id === id)! }))

export default function App() {
  const stageRef = useRef<HTMLDivElement>(null)
  const navigation = useRef<ReturnType<typeof chapterNavigation> | null>(null)
  const [closing, setClosing] = useState(false)
  const controllerRef = useRef<SceneController | null>(null)

  const [activeBeat, setBeat] = useState(beats[0])
  const [atStart, setAtStart] = useState(true)
  const caption = useRef<HTMLElement>(null)
  const line = useRef<HTMLDivElement>(null)
  const currentProgress = useRef(0)
  const [webglError, setWebglError] = useState<string | null>(null)
  const [auditOpen, setAuditOpen] = useState(false)
  const [creditsOpen, setCreditsOpen] = useState(false)
  const [wallHidden, setWallHidden] = useState(false)
  const [audit, setAudit] = useState<HouseAudit | null>(null)

  useEffect(() => {
    if (!stageRef.current) return
    const el = stageRef.current

    // Only chapter changes need a React update. Keep the continuous fade
    // and progress transform on the compositor, outside the component tree.
    let displayed = beats[0]
    function setProgress(progress: number) {
      const activeBeat = beats.find((b) => progress < b.range[1]) ?? beats[beats.length - 1]
      if (displayed !== activeBeat) {
        displayed = activeBeat
        setBeat(activeBeat)
      }
      if ((currentProgress.current === 0) !== (progress === 0)) setAtStart(progress === 0)
      currentProgress.current = progress
      const [start, finish] = activeBeat.range
      const peak = activeBeat.jumpProgress
      // Let captions clear before entering a connecting passage.
      const textStart = peak >= 0.742 ? Math.max(start, peak - 0.004) : start
      const textEnd = peak >= 0.742 && peak < 0.926 ? Math.min(finish, peak + 0.004) : finish
      const edge =
        progress < peak ? (progress - textStart) / (peak - textStart) : (textEnd - progress) / (textEnd - peak)
      const fade = Math.max(0, Math.min(1, (edge - 0.1) / 0.55))
      const visibility = activeBeat.id === 'closing' && progress >= peak ? 1 : fade * fade * (3 - 2 * fade)

      if (caption.current) {
        // Keep the caption on the same composited layer through the first fade.
        caption.current.style.opacity = String(Math.min(0.999, visibility))
        caption.current.dataset.betweenRooms = String(progress < textStart || progress > textEnd)
      }
      if (line.current) line.current.style.transform = 'scaleX(' + progress + ')'
    }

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
    // Only the surviving StrictMode mount should claim the prepared worker.
    let cancelled = false
    queueMicrotask(startScene)
    async function startScene() {
      if (cancelled) return
      signalParent('ash-progress')

      try {
        ctrl = await openWalkthrough(
          el,
          (loadedAudit) => {
            controls.resume()
            setAudit(loadedAudit)
            requestAnimationFrame(() => signalParent('ash-ready'))
          },
          (p) => setProgress(p),
          () => {
            controls.resume()
            signalParent('ash-failed')
            setWebglError('The house could not be loaded. Please reload to retry.')
          },
        )
      } catch (err) {
        controls.resume()
        signalParent('ash-failed')
        setWebglError(err instanceof Error ? err.message : 'WebGL is unavailable on this device.')
      }

      if (cancelled) {
        ctrl?.dispose()
        return
      }
      if (typeof ctrl !== 'undefined') {
        controllerRef.current = ctrl
        window.__villa = ctrl
        setAudit(ctrl.getAudit())
      }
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

    const controls = chapterNavigation(
      (p, moving, now) => (ctrl ? ctrl.setProgress(p, moving, now) : setProgress(p)),
      setClosing,
      true,
    )
    navigation.current = controls
    return () => {
      cancelled = true
      window.removeEventListener('keydown', onEsc)
      controls.dispose()
      navigation.current = null
      delete window.__villa
      ctrl?.dispose()
      controllerRef.current = null
    }
  }, [])

  function jumpToProgress(p: number) {
    const index = beats.findIndex((b) => p >= b.range[0] && p < b.range[1])
    navigation.current?.go(Math.max(0, index), true)
  }

  const toggleTestWall = () => {
    const ctrl = controllerRef.current
    if (!ctrl) return
    const next = !wallHidden
    ctrl.setTestWallHidden(next)
    setWallHidden(next)
  }

  return (
    <div className="app" data-ending={closing}>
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
          <button className="btn-ghost chapter" onClick={() => jumpToProgress(sections[1].beat.jumpProgress)}>
            Construction
          </button>
          <button className="btn-ghost tour-mode" onClick={() => jumpToProgress(sections[2].beat.jumpProgress)}>
            Interiors
          </button>
          <button type="button" className="btn-solid" onClick={() => navigation.current?.go(beats.length, true)}>
            Enquire
          </button>
        </nav>
      </header>

      <div className="scroll-sequence" inert={closing}>
        <div className="sticky-viewport">
          {webglError ? (
            <div className="webgl-fallback" role="alert">
              <h2>Interactive 3D view unavailable</h2>
              <p>{webglError}</p>
              <p>Select Enquire to explore our services and prepare your project details.</p>
            </div>
          ) : (
            <div ref={stageRef} className="canvas-host" aria-label="3D architectural construction scene" />
          )}

          {/* Active stage caption */}
          <aside style={{ opacity: 0.999 }} ref={caption} className={`caption-card align-${activeBeat.align ?? 'left'}`} aria-live="polite">
            <p className="caption-step">{activeBeat.stepLabel}</p>
            <h1>{activeBeat.title}</h1>
            <p className="caption-body">{activeBeat.body}</p>
          </aside>

          <div ref={line} className="film-progress" aria-hidden="true" style={{ transform: 'scaleX(0)' }} />
          <nav className="progress-rail" aria-label="Tour sections">
            {sections.map(({ beat, label }, i) => {
              const active =
                activeBeat.range[0] >= beat.range[0] &&
                activeBeat.range[0] < (sections[i + 1]?.beat.range[0] ?? Infinity)
              return (
                <button
                  key={beat.id}
                  type="button"
                  className={`rail-dot ${active ? 'is-active' : ''}`}
                  title={label}
                  aria-label={`Jump to ${label}`}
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
                  ? 'Active: American House by AleixoAlonso · Modular House 15 furnishings and landscaping'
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
                <dd>{Math.round(currentProgress.current * 100)}%</dd>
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

          <div className="step-controls">
            {!atStart && (
              <button aria-label="Previous chapter" onClick={() => navigation.current?.step(-1)}>
                ↑
              </button>
            )}
            <button onClick={() => navigation.current?.step(1)}>
              {atStart ? 'Begin the tour' : activeBeat.id === 'closing' ? 'Services & enquiry' : 'Next'} ↓
            </button>
          </div>
        </div>
      </div>

      {/* Closing local-only demo enquiry section */}
      <section inert={!closing} className="closing-section" id="enquire" aria-label="Services and enquiry">
        <Services />
        <footer>
          <span>© Strata Homes</span>
          <button type="button" aria-haspopup="dialog" onClick={() => setCreditsOpen(true)}>
            Credits
          </button>
          <button onClick={() => navigation.current?.step(-1)}>
            ↑ Back<span className="back-detail"> to the house</span>
          </button>
          <button onClick={() => jumpToProgress(0)}>Replay tour ↺</button>
        </footer>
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
                if (closing) jumpToProgress(0.68)
              }}
            >
              Model details
            </button>{' '}
            {window.parent === window && <a href="./audit.html">Inspect model</a>}
            <p>Strata Homes is a fictional portfolio project. No endorsement by the asset creators is implied.</p>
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
