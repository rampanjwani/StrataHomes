import '@fontsource-variable/manrope'
import '@fontsource-variable/newsreader'
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import furnStatsRaw from '../../tools/furniture-export-stats.json'
import { FurnitureEntry, POLYHAVEN_COLLECTION, categorizeFurniture, formatBytes } from './catalog'
import './library.css'
import { LightingPreset, ModelStage, StageMetrics } from './stage'

const allFurniture = Object.values(furnStatsRaw as unknown as Record<string, FurnitureEntry>).sort((a, b) =>
  a.name.localeCompare(b.name),
)

declare global {
  interface Window {
    __furnitureStage?: {
      select: (id: string) => Promise<StageMetrics>
      count: () => number
      setTurntable: (v: boolean) => void
    }
  }
}

function FurnitureGalleryPage() {
  const [query, setQuery] = useState('')
  const [cat, setCat] = useState('All')
  const [selectedId, setSelectedId] = useState(allFurniture[0]?.id ?? 'ArmChair_01')
  const [metrics, setMetrics] = useState<StageMetrics | null>(null)
  const [loadingPct, setLoadingPct] = useState(0)
  const [lighting, setLighting] = useState<LightingPreset>('studio')
  const [shadows, setShadows] = useState(true)
  const [wireframe, setWireframe] = useState(false)
  const [turntable, setTurntable] = useState(true)
  const [camId, setCamId] = useState('hero')

  const hostRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<ModelStage | null>(null)
  const loadWaiterRef = useRef<((m: StageMetrics) => void) | null>(null)
  const loadedIdRef = useRef<string | null>(null)
  const loadedMetricsRef = useRef<StageMetrics | null>(null)

  const selected = useMemo(
    () => allFurniture.find((f) => f.id === selectedId) ?? allFurniture[0],
    [selectedId],
  )

  const categories = ['All', 'Seating & Beds', 'Tables & Desks', 'Storage & Cabinets', 'Chinese Collection', 'Decor & Misc']

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return allFurniture.filter((f) => {
      if (cat !== 'All' && categorizeFurniture(f.id) !== cat) return false
      if (!q) return true
      return f.name.toLowerCase().includes(q) || f.id.toLowerCase().includes(q) || f.localPath.toLowerCase().includes(q)
    })
  }, [query, cat])

  useEffect(() => {
    const el = hostRef.current
    if (!el) return
    const stage = new ModelStage({
      container: el,
      dracoPath: './draco/',
      mode: 'furniture',
      defaultLighting: 'studio',
      onProgress: (p) => setLoadingPct(p),
      onLoaded: (m) => {
        loadedMetricsRef.current = m
        setMetrics(m)
        setCamId('hero')
        loadWaiterRef.current?.(m)
        loadWaiterRef.current = null
      },
    })
    stage.setTurntable(true)
    stageRef.current = stage
    window.__furnitureStage = {
      count: () => allFurniture.length,
      setTurntable: (v: boolean) => {
        setTurntable(v)
        stage.setTurntable(v)
      },
      select: (id: string) => {
        if (loadedIdRef.current === id && loadedMetricsRef.current) {
          return Promise.resolve(loadedMetricsRef.current)
        }
        return new Promise<StageMetrics>((resolve) => {
          loadWaiterRef.current = resolve
          setSelectedId(id)
        })
      },
    }
    return () => {
      stage.dispose()
      stageRef.current = null
    }
  }, [])

  useEffect(() => {
    if (!selected || !stageRef.current) return
    loadedIdRef.current = null
    loadedMetricsRef.current = null
    setMetrics(null)
    setLoadingPct(0)
    const id = selected.id
    stageRef.current.loadModel(`./library/furniture/${id}.glb`).then(() => {
      loadedIdRef.current = id
    })
  }, [selected?.id])

  return (
    <>
      <header className="lib-topbar">
        <a href="./library.html" className="lib-brand">
          Poly Haven Furniture Studio ({allFurniture.length} / 85)
        </a>
        <nav className="lib-nav">
          <a href="./index.html" className="lib-pill">
            Strata Coastal Tour
          </a>
          <a href="./library.html" className="lib-pill">
            7 Houses Index
          </a>
          <a href="./furniture.html" className="lib-pill active">
            85 Furniture Studio
          </a>
        </nav>
      </header>

      <div className="furn-layout">
        <aside className="furn-catalog">
          <div style={{ display: 'grid', gap: 8 }}>
            <div className="lib-kicker">
              {POLYHAVEN_COLLECTION.license} &bull; Full PBR Maps (Diffuse, NormalGL, Roughness, Metallic)
            </div>
            <div style={{ fontSize: 12, color: '#56665f', overflowWrap: 'anywhere' }}>
              Source:{' '}
              <a href={POLYHAVEN_COLLECTION.sourceUrl} target="_blank" rel="noopener noreferrer">
                {POLYHAVEN_COLLECTION.sourceUrl}
              </a>
              <br />
              Local root: <code>{POLYHAVEN_COLLECTION.localRoot}</code>
            </div>
            <input
              className="furn-search"
              type="search"
              placeholder="Filter 85 furniture models..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {categories.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`lib-pill ${cat === c ? 'active' : ''}`}
                  style={{ padding: '4px 10px', fontSize: 11 }}
                  onClick={() => setCat(c)}
                >
                  {c}
                </button>
              ))}
            </div>
            <div style={{ fontSize: 12, color: '#56665f' }}>Showing {filtered.length} models</div>
          </div>

          <div className="furn-cards">
            {filtered.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`furn-card ${item.id === selectedId ? 'active' : ''}`}
                onClick={() => setSelectedId(item.id)}
              >
                <div className="furn-thumb">
                  <img
                    src={`./library/thumbs/furniture/${item.id}.webp`}
                    alt={item.name}
                    loading="lazy"
                    onError={(e) => {
                      ;(e.currentTarget as HTMLImageElement).style.display = 'none'
                    }}
                  />
                </div>
                <strong style={{ fontSize: 13 }}>{item.name}</strong>
                <span style={{ color: '#56665f', fontSize: 11 }}>
                  {item.triangles.toLocaleString()} tris · {item.resolution.toUpperCase()} · {formatBytes(item.glbBytes)}
                </span>
              </button>
            ))}
          </div>
        </aside>

        <section className="furn-stage-wrap">
          <div ref={hostRef} style={{ position: 'absolute', inset: 0 }} />

          {!metrics && selected && (
            <div className="stage-loading">
              <div className="stage-loading-box">
                Loading {selected.name} ({loadingPct}%)
              </div>
            </div>
          )}

          {selected && (
            <div
              className="stage-glass"
              style={{
                position: 'absolute',
                left: 16,
                bottom: 16,
                padding: '12px 14px',
                maxWidth: 'min(420px, calc(100% - 32px))',
                fontSize: 12,
                display: 'grid',
                gap: 5,
              }}
            >
              <strong style={{ fontFamily: 'Newsreader Variable, Georgia, serif', fontSize: 20, fontWeight: 500 }}>
                {selected.name}
              </strong>
              <div>
                <strong>Source:</strong>{' '}
                <a href={selected.sourceUrl} target="_blank" rel="noopener noreferrer" style={{ color: '#9fe0c8' }}>
                  {selected.sourceUrl}
                </a>
              </div>
              <div>
                <strong>Local file:</strong> <code>{selected.localPath}</code>
              </div>
              <div style={{ color: 'rgba(246,244,237,0.75)' }}>
                {selected.triangles.toLocaleString()} tris · {selected.materials} mats · {selected.images} textures ·{' '}
                {selected.size.join(' × ')} m
              </div>
            </div>
          )}

          <div
            className="stage-glass"
            style={{
              position: 'absolute',
              right: 16,
              bottom: 16,
              padding: '12px 14px',
              maxWidth: 'min(360px, calc(100% - 32px))',
              fontSize: 12,
              display: 'grid',
              gap: 8,
            }}
          >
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
                  {c.label}
                </button>
              ))}
            </div>
            <div className="stage-btn-row">
              {(['studio', 'daylight', 'evening'] as LightingPreset[]).map((l) => (
                <button
                  key={l}
                  type="button"
                  className={`stage-chip ${lighting === l ? 'active' : ''}`}
                  onClick={() => {
                    setLighting(l)
                    stageRef.current?.applyLighting(l)
                  }}
                >
                  {l[0].toUpperCase() + l.slice(1)}
                </button>
              ))}
              <button
                type="button"
                className={`stage-chip ${shadows ? 'active' : ''}`}
                onClick={() => {
                  const n = !shadows
                  setShadows(n)
                  stageRef.current?.setShadows(n)
                }}
              >
                Shadows
              </button>
              <button
                type="button"
                className={`stage-chip ${wireframe ? 'active' : ''}`}
                onClick={() => {
                  const n = !wireframe
                  setWireframe(n)
                  stageRef.current?.setWireframe(n)
                }}
              >
                Wire
              </button>
              <button
                type="button"
                className={`stage-chip ${turntable ? 'active' : ''}`}
                onClick={() => {
                  const n = !turntable
                  setTurntable(n)
                  stageRef.current?.setTurntable(n)
                }}
              >
                Spin
              </button>
            </div>
          </div>
        </section>
      </div>
    </>
  )
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <FurnitureGalleryPage />
  </React.StrictMode>,
)
