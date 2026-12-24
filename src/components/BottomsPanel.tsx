import ConfidenceChip from './ConfidenceChip'
import FitScore, { JEANS_LABELS, levelFor } from './FitScore'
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

/** How many jeans to show. A shopper wants the few that will work, not a ranking of all of them. */
const TOP_N = 3

export default function BottomsPanel({ result }: { result: BottomsResult }) {
  // Strong and fair matches only, best first (the engine sorts by score). A
  // weak match is not a recommendation, so it is left off rather than labelled.
  const shown = result.matches
    .filter((m) => levelFor(m.score) === 'good' || levelFor(m.score) === 'warning')
    .slice(0, TOP_N)

  return (
    <div className="panel">
      <div className="stat-row">
        <div className="stat">
          <span className="stat-value">{result.trueHighRiseIn.toFixed(1)}&quot;</span>
          <span className="stat-label">Your high rise</span>
        </div>
        <div className="stat">
          <span className="stat-value">{result.midRiseIn.toFixed(1)}&quot;</span>
          <span className="stat-label">Your mid rise</span>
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
        {shown.length === 0 && (
          <p className="note">No strong or fair match among the jeans we have charts for yet.</p>
        )}
        <div className="match-list">
          {shown.map((m) => (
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
                  <FitScore score={m.score} labels={JEANS_LABELS} />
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
