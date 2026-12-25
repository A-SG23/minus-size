import ConfidenceChip from './ConfidenceChip'
import FitScore from './FitScore'
import type { BraResult } from '../engine/types'

/** How many bras to show: the few that suit this body, not every brand. */
const TOP_N = 3

export default function BraPanel({ result }: { result: BraResult }) {
  // The engine sorts best first, so the first three are the top three.
  const available = result.matches.filter((m) => m.available).slice(0, TOP_N)
  const unavailable = result.matches.filter((m) => !m.available)

  return (
    <div className="panel">
      <div className="hero">
        <div className="hero-figure">
          <span className="hero-value">{result.recommended.label}</span>
        </div>
        <div className="hero-body">
          <p>
            <strong>Sister sizes:</strong> {result.sisterSizes.map((s) => s.label).join(', ')}
          </p>
        </div>
      </div>

      <section>
        <h3>Brands, ranked for your shape</h3>
        <div className="match-list">
          {available.map((m) => (
            <article key={m.brand.id} className="match-card">
              <header>
                <div>
                  <h4>
                    <a href={m.brand.url} target="_blank" rel="noreferrer">
                      {m.brand.name}
                    </a>
                  </h4>
                </div>
                <div className="match-size">
                  <span className="size-value">
                    {m.size.label}
                    {m.tier && <span className="size-sub"> {m.tier.label}</span>}
                  </span>
                  <FitScore score={m.score} />
                  {m.trusted && <span className="trusted-tag">Your pick</span>}
                </div>
              </header>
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

      {unavailable.length > 0 && (
        <section>
          <h3>Does not carry your size</h3>
          <ul className="excluded">
            {unavailable.map((m) => (
              <li key={m.brand.id}>
                <strong>{m.brand.name}</strong> — {m.cautions.join('; ')}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
