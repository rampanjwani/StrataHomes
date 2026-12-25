import '@fontsource-variable/manrope'
import '@fontsource-variable/newsreader'
import React from 'react'
import { createRoot } from 'react-dom/client'
import houseStatsRaw from '../../tools/house-export-stats.json'
import { ExportHouseStats, HOUSES, POLYHAVEN_COLLECTION, formatBytes } from './catalog'
import './library.css'

const houseStats = houseStatsRaw as unknown as Record<string, ExportHouseStats>

function LibraryHub() {
  return (
    <>
      <header className="lib-topbar">
        <a href="./index.html" className="lib-brand">
          Strata Homes &bull; Model Archive
        </a>
        <nav className="lib-nav">
          <a href="./index.html" className="lib-pill">
            Strata Coastal Tour
          </a>
          <a href="./library.html" className="lib-pill active">
            7 Houses Index
          </a>
          <a href="./furniture.html" className="lib-pill">
            85 Furniture Studio
          </a>
          <a href="./audit.html" className="lib-pill">
            American House Audit
          </a>
        </nav>
      </header>

      <main className="lib-main">
        <section className="lib-hero">
          <div>
            <div className="lib-kicker">Full-Fidelity PBR Library &bull; Shaders, Lighting, Shadows &amp; Textures</div>
            <h1>Architectural Models &amp; Furniture</h1>
            <p className="lib-sub">
              Every architectural residence renders on its own dedicated real-time WebGL page with ACES tone mapping,
              HDR sky/studio reflections, soft shadows, original scene lights, cameras, and full textures.
            </p>
          </div>
          <a href="./furniture.html" className="btn-primary">
            Open All 85 Poly Haven Furniture &rarr;
          </a>
        </section>

        <h2 style={{ fontFamily: 'Newsreader Variable, Georgia, serif', fontWeight: 400, fontSize: 28 }}>
          1. Houses and Architectural Models (7 Dedicated Pages)
        </h2>

        <div className="house-grid">
          {HOUSES.map((h) => {
            const st = houseStats[h.slug]
            return (
              <article key={h.slug} className="model-card">
                <a href={`./houses/${h.slug}.html`} className="model-thumb">
                  <img
                    src={`./library/thumbs/houses/${h.slug}.webp`}
                    alt={h.name}
                    onError={(e) => {
                      ;(e.currentTarget as HTMLImageElement).style.display = 'none'
                    }}
                  />
                  <span className="model-badge">
                    #{h.number} &bull; {h.platform}
                  </span>
                </a>
                <div className="model-body">
                  <h3 className="model-title">{h.name}</h3>
                  <div className="model-meta-row">
                    <span>{h.author}</span>
                    <span>{h.license}</span>
                    {st && <span>{st.triangles.toLocaleString()} tris</span>}
                    {st && <span>{st.materials} mats</span>}
                    {st && <span>{formatBytes(st.glbBytes)}</span>}
                  </div>
                  <p style={{ margin: 0, fontSize: 13, color: '#45544d', lineHeight: 1.45 }}>{h.notes}</p>
                  <div className="model-paths">
                    <div>
                      <strong>Source:</strong>{' '}
                      <a href={h.sourceUrl} target="_blank" rel="noopener noreferrer">
                        {h.sourceUrl}
                      </a>
                    </div>
                    <div>
                      <strong>Local file:</strong> <code>{h.localFiles}</code>
                    </div>
                  </div>
                  <div className="model-actions">
                    <span style={{ fontSize: 12, color: '#56665f' }}>
                      {st
                        ? `${st.lights.length} lights · ${st.cameras.length} orig. cams`
                        : 'Ready'}
                    </span>
                    <a href={`./houses/${h.slug}.html`} className="btn-primary">
                      Open House Page &rarr;
                    </a>
                  </div>
                </div>
              </article>
            )
          })}
        </div>

        <h2 style={{ fontFamily: 'Newsreader Variable, Georgia, serif', fontWeight: 400, fontSize: 28 }}>
          2. Furniture and Additional Models
        </h2>
        <article className="model-card" style={{ maxWidth: 820 }}>
          <div className="model-body">
            <h3 className="model-title">
              {POLYHAVEN_COLLECTION.name} — {POLYHAVEN_COLLECTION.count} Downloaded
            </h3>
            <p style={{ margin: 0, fontSize: 14, color: '#45544d', lineHeight: 1.5 }}>
              All 85 verified CC0 Poly Haven furniture assets live together on one interactive 3D studio page with full
              normal, roughness, metallic, and diffuse PBR maps, soft studio lighting, and ground shadows.
            </p>
            <div className="model-paths">
              <div>
                <strong>Source:</strong>{' '}
                <a href={POLYHAVEN_COLLECTION.sourceUrl} target="_blank" rel="noopener noreferrer">
                  {POLYHAVEN_COLLECTION.sourceUrl}
                </a>
              </div>
              <div>
                <strong>Local root:</strong> <code>{POLYHAVEN_COLLECTION.localRoot}</code> (manifest:{' '}
                <code>{POLYHAVEN_COLLECTION.inventoryCsv}</code>)
              </div>
            </div>
            <div className="model-actions">
              <span style={{ fontSize: 13, color: '#56665f' }}>License: {POLYHAVEN_COLLECTION.license}</span>
              <a href="./furniture.html" className="btn-primary">
                Explore All 85 Furniture Models &rarr;
              </a>
            </div>
          </div>
        </article>
      </main>
    </>
  )
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <LibraryHub />
  </React.StrictMode>,
)
