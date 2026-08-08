import ConfidenceChip from './ConfidenceChip'
import FitScore from './FitScore'
import type { BottomsResult } from '../engine/types'

const inches = (n: number) => `${Math.abs(n).toFixed(1)}"`

/** Thresholds here mirror the engine's, so a metric never contradicts its own reason text. */
function riseText(excess: number, riseClass: string): string {
  if (Math.abs(excess) <= 0.5) return `true ${riseClass} rise on you`
  return `${inches(excess)} ${excess > 0 ? 'above' : 'below'} a ${riseClass} rise`
}

function gapText(gap: number): string {
  if (Math.abs(gap) <= 0.75) return `negligible (${inches(gap)})`
  return gap > 0 ? `${inches(gap)} at the back` : `none — hip binds first`
}

export default function BottomsPanel({ result }: { result: BottomsResult }) {
  return (
    <div className="panel">
      <div className="stat-row">
        <div className="stat">
          <span className="stat-value">{result.trueHighRiseIn.toFixed(1)}&quot;</span>
          <span className="stat-label">Your true high rise</span>
          <span className="stat-note">Front rise that lands at your natural waist</span>
        </div>
        <div className="stat">
          <span className="stat-value">{result.midRiseIn.toFixed(1)}&quot;</span>
          <span className="stat-label">Your mid rise</span>
          <span className="stat-note">Sits between waist and hip</span>
        </div>
        <div className="stat">
          <span className="stat-value">{result.lowRiseIn.toFixed(1)}&quot;</span>
          <span className="stat-label">Your low rise</span>
          <span className="stat-note">Sits just above the hip</span>
        </div>
        <div className="stat">
          <span className="stat-value">{result.targetInseamIn.toFixed(1)}&quot;</span>
          <span className="stat-label">Target inseam</span>
          <span className="stat-note">Full length, barefoot</span>
        </div>
      </div>

      <section>
        <h3>Brands, ranked for your proportions</h3>
        <div className="match-list">
          {result.matches.map((m) => (
            <article key={m.brand.id} className="match-card">
              <header>
                <div>
                  <h4>
                    <a href={m.brand.url} target="_blank" rel="noreferrer">
                      {m.brand.name}
                    </a>
                  </h4>
                  <p className="relevance">{m.note}</p>
                </div>
                <div className="match-size">
                  <span className="size-value">
                    {m.size.label}
                    {m.chartEstimated && (
                      <span className="extrapolated" title="Stocked, but their chart publishes no waist or hip for it">
                        *
                      </span>
                    )}
                    <span className="size-sub"> / {m.bestInseam}&quot;</span>
                  </span>
                  {m.style && (
                    <span className="style-name">
                      {m.style.name}
                      {/* Signals that the brand has other rises without spending a sentence on it.
                          Changing the rise preference in the sidebar switches which one wins. */}
                      {m.brand.styles && m.brand.styles.length > 1 && ` · ${m.brand.styles.length} rises`}
                    </span>
                  )}
                  <FitScore score={m.score} />
                  {m.trusted && <span className="trusted-tag">Your pick</span>}
                </div>
              </header>

              <dl className="metrics">
                <div>
                  <dt>Rise vs. your torso</dt>
                  <dd>{riseText(m.riseExcessIn, m.riseClass)}</dd>
                </div>
                <div>
                  <dt>Predicted waistband gap</dt>
                  <dd>{gapText(m.waistGapIn)}</dd>
                </div>
                <div>
                  <dt>Hem needed</dt>
                  <dd>{m.hemIn > 0.05 ? inches(m.hemIn) : 'none'}</dd>
                </div>
              </dl>

              <footer>
                <ConfidenceChip level={m.brand.confidence} />
                <a href={m.brand.source} target="_blank" rel="noreferrer">
                  source
                </a>
              </footer>
            </article>
          ))}
        </div>
      </section>
    </div>
  )
}
