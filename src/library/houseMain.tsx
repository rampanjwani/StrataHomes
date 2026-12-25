import '@fontsource-variable/manrope'
import '@fontsource-variable/newsreader'
import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import houseStatsRaw from '../../tools/house-export-stats.json'
import { ExportHouseStats, HOUSES, formatBytes } from './catalog'
import './library.css'
import { LightingPreset, ModelStage, StageMetrics } from './stage'

const houseStats = houseStatsRaw as unknown as Record<string, ExportHouseStats>

declare global {
  interface Window {
    __houseStage?: {
      getMetrics: () => StageMetrics | null
      setLighting: (l: LightingPreset) => void
      selectCamera: (id: string) => void
      setShadows: (v: boolean) => void
    }
  }
}

function HouseViewer({ slug }: { slug: string }) {
  const entry = HOUSES.find((h) => h.slug === slug) ?? HOUSES[0]
  const exportMeta = houseStats[entry.slug]

  const hostRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<ModelStage | null>(null)
  const [metrics, setMetrics] = useState<StageMetrics | null>(null)
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [lighting, setLighting] = useState<LightingPreset>(entry.defaultLighting)
  const [camId, setCamId] = useState('hero')
  const [shadows, setShadows] = useState(true)
  const [wireframe, setWireframe] = useState(false)
  const [turntable, setTurntable] = useState(false)
  const [exposure, setExposure] = useState(1.05)

  useEffect(() => {
    const el = hostRef.current
    if (!el) return
    const stage = new ModelStage({
      container: el,
      dracoPath: '../draco/',
      mode: 'house',
      cameraMode: entry.cameraMode,
      defaultLighting: entry.defaultLighting,
      worldBg: exportMeta?.worldBg ?? [0.84, 0.88, 0.92],
      onProgress: (p) => setProgress(p),
      onLoaded: (m) => {
        setMetrics(m)
        const firstOrig = m.cameras.find((c) => c.isOriginal)
        setCamId(entry.cameraMode === 'original' && firstOrig ? firstOrig.id : entry.cameraMode === 'interior' ? 'interior' : 'hero')
      },
      onError: (e) => setError(e instanceof Error ? e.message : String(e)),
    })
    stageRef.current = stage
    window.__houseStage = {
      getMetrics: () => metrics,
      setLighting: (l) => {
        setLighting(l)
        stage.applyLighting(l)
      },
      selectCamera: (id) => {
        setCamId(id)
        stage.selectCamera(id)
      },
      setShadows: (v) => {
        setShadows(v)
        stage.setShadows(v)
      },
    }
    stage.loadModel(`../library/houses/${entry.slug}.glb`, exportMeta?.worldBg).then((m) => {
      if (window.__houseStage) window.__houseStage.getMetrics = () => m
    })
    return () => {
      stage.dispose()
      stageRef.current = null
    }
  }, [entry.slug])

  return (
    <div className="stage-shell">
      <div className="stage-canvas-host" ref={hostRef} />

      <header className="stage-topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <a href="../library.html" className="stage-chip">
            &larr; All Models
          </a>
          <a href="../index.html" className="stage-chip">
            Strata Coastal Tour
          </a>
          <a href="../furniture.html" className="stage-chip">
            85 Furniture
          </a>
        </div>
        <nav className="stage-btn-row" aria-label="Switch house page">
          {HOUSES.map((h) => (
            <a
              key={h.slug}
              href={`./${h.slug}.html`}
              className={`stage-chip ${h.slug === entry.slug ? 'active' : ''}`}
              title={h.name}
            >
              {h.number}. {h.name.split(' ').slice(0, 2).join(' ')}
            </a>
          ))}
        </nav>
      </header>

      {!metrics && !error && (
        <div className="stage-loading">
          <div className="stage-loading-box">
            <div className="lib-kicker" style={{ color: '#c79a4b', marginBottom: 6 }}>
              Loading full-fidelity PBR geometry &amp; textures
            </div>
            <div style={{ fontSize: 18, fontFamily: 'Newsreader Variable, Georgia, serif' }}>
              {entry.name} ({progress}%)
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="stage-loading">
          <div className="stage-loading-box">Failed to load model: {error}</div>
        </div>
      )}

      <aside className="stage-glass stage-hud-left">
        <div className="lib-kicker" style={{ color: '#c79a4b' }}>
          House {String(entry.number).padStart(2, '0')} / 07 &bull; {entry.platform} &bull; {entry.license}
        </div>
        <h1>{entry.name}</h1>
        <div style={{ color: 'rgba(246,244,237,0.82)', lineHeight: 1.4 }}>{entry.notes}</div>
        <div style={{ display: 'grid', gap: 4, paddingTop: 4, borderTop: '1px solid rgba(255,255,255,0.12)' }}>
          <div>
            <strong>Source:</strong>{' '}
            <a href={entry.sourceUrl} target="_blank" rel="noopener noreferrer">
              {entry.sourceUrl}
            </a>
          </div>
          <div>
            <strong>Local file:</strong> <code>{entry.localFiles}</code>
          </div>
          <div style={{ color: 'rgba(246,244,237,0.75)' }}>
            {metrics
              ? `${metrics.triangles.toLocaleString()} tris · ${metrics.meshes} meshes · ${metrics.materials} mats · ${metrics.textures} tex · ${metrics.embeddedLights} lights · ${formatBytes(exportMeta?.glbBytes ?? 0)}`
              : exportMeta
                ? `${exportMeta.triangles.toLocaleString()} tris · ${exportMeta.meshes} meshes · ${exportMeta.materials} mats · ${formatBytes(exportMeta.glbBytes)}`
                : 'Loading scene audit...'}
          </div>
        </div>
      </aside>

      <aside className="stage-glass stage-hud-right">
        <div>
          <div className="stage-section-label">Camera Views (WASD Walk / Drag Orbit / R Reset)</div>
          <div className="stage-btn-row">
            {(metrics?.cameras ?? []).map((c) => (
              <button
                key={c.id}
                type="button"
                className={`stage-chip ${camId === c.id ? 'active' : ''}`}
                onClick={() => {
                  setCamId(c.id)
                  stageRef.current?.selectCamera(c.id)
                }}
              >
                {c.isOriginal ? `★ ${c.label}` : c.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="stage-section-label">Shaders &amp; Lighting</div>
          <div className="stage-btn-row">
            {(['original', 'daylight', 'evening', 'studio'] as LightingPreset[]).map((p) => (
              <button
                key={p}
                type="button"
                className={`stage-chip ${lighting === p ? 'active' : ''}`}
                onClick={() => {
                  setLighting(p)
                  stageRef.current?.applyLighting(p)
                }}
              >
                {p[0].toUpperCase() + p.slice(1)}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="stage-section-label">Viewport &amp; Shadows</div>
          <div className="stage-btn-row">
            <button
              type="button"
              className={`stage-chip ${shadows ? 'active' : ''}`}
              onClick={() => {
                const next = !shadows
                setShadows(next)
                stageRef.current?.setShadows(next)
              }}
            >
              Shadows: {shadows ? 'On' : 'Off'}
            </button>
            <button
              type="button"
              className={`stage-chip ${wireframe ? 'active' : ''}`}
              onClick={() => {
                const next = !wireframe
                setWireframe(next)
                stageRef.current?.setWireframe(next)
              }}
            >
              Wireframe
            </button>
            <button
              type="button"
              className={`stage-chip ${turntable ? 'active' : ''}`}
              onClick={() => {
                const next = !turntable
                setTurntable(next)
                stageRef.current?.setTurntable(next)
              }}
            >
              Auto-Orbit
            </button>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}>
            <span>Exposure {exposure.toFixed(2)}</span>
            <input
              type="range"
              min="0.5"
              max="2.0"
              step="0.05"
              value={exposure}
              onChange={(e) => {
                const v = Number(e.target.value)
                setExposure(v)
                stageRef.current?.setExposure(v)
              }}
              style={{ flex: 1 }}
            />
          </label>
        </div>
      </aside>
    </div>
  )
}

const slug = document.querySelector('meta[name="house-slug"]')?.getAttribute('content') || HOUSES[0].slug
createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <HouseViewer slug={slug} />
  </React.StrictMode>,
)
