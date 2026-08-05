import { FIT_RECORDS } from '../data/fitRecords'
import type { FitRecord, FitVerdict } from '../data/fitRecords'
import type { BottomsResult, BraResult } from '../engine/types'

const VERDICT: Record<FitVerdict, { icon: string; label: string; cls: string }> = {
  perfect: { icon: '●', label: 'Perfect', cls: 'good' },
  good: { icon: '●', label: 'Fits', cls: 'good' },
  'too-big': { icon: '○', label: 'Too big', cls: 'critical' },
  'too-small': { icon: '○', label: 'Too small', cls: 'critical' },
}

interface Props {
  bottoms: BottomsResult
  bras: BraResult
}

/** What the engine predicted for a brand we have a real record for. */
function prediction(record: FitRecord, bottoms: BottomsResult, bras: BraResult): string | null {
  if (record.category === 'bottoms' && record.brandId) {
    const m = bottoms.matches.find((x) => x.brand.id === record.brandId)
    if (!m) return null
    return `size ${m.size.label}${m.style ? ` in ${m.style.name}` : ''}, score ${m.score}`
  }
  if (record.category === 'bra' && record.brandId) {
    const m = bras.matches.find((x) => x.brand.id === record.brandId)
    if (!m) return null
    return m.available ? `${m.size.label}, score ${m.score}` : 'excluded — size out of range'
  }
  return null
}

export default function FitRecordsPanel({ bottoms, bras }: Props) {
  const byCategory = {
    bottoms: FIT_RECORDS.filter((r) => r.category === 'bottoms'),
    bra: FIT_RECORDS.filter((r) => r.category === 'bra'),
    top: FIT_RECORDS.filter((r) => r.category === 'top'),
  }

  return (
    <div className="panel">
      <p className="headline">Garments that actually fit, and what the engine predicted for them.</p>

      <p className="explainer">
        These are the only observations in the project — everything else is prediction. When a record and a prediction
        disagree, the record wins and the model is wrong. Two model changes already came out of this set: rise is now
        judged against the class a garment belongs to rather than against &ldquo;high&rdquo; always, and sizes below a
        brand&apos;s published chart are flagged as extrapolated.
      </p>

      <p className="note">
        <strong>One wearer.</strong> This is a sample of one and generalises to nobody. What it is good for right now is
        catching places where the engine is confidently wrong.
      </p>

      {(['bottoms', 'bra', 'top'] as const).map((category) => (
        <section key={category}>
          <h3>{category === 'bra' ? 'Bras' : category === 'top' ? 'Tops' : 'Bottoms'}</h3>
          <div className="record-list">
            {byCategory[category].map((r) => {
              const v = VERDICT[r.verdict]
              const predicted = prediction(r, bottoms, bras)
              return (
                <article key={r.id} className="record-card">
                  <header>
                    <div>
                      <h4>
                        {r.brand} <span className="record-product">{r.product}</span>
                      </h4>
                      <p className="record-note">{r.note}</p>
                    </div>
                    <div className="record-size">
                      <span className="size-value">{r.size}</span>
                      <span className={`fit-score fit-${v.cls}`}>
                        <span aria-hidden="true" className="fit-icon">
                          {v.icon}
                        </span>
                        <span className="fit-label">{v.label}</span>
                      </span>
                    </div>
                  </header>

                  {r.garment && (
                    <dl className="metrics">
                      {r.garment.frontRiseIn !== undefined && (
                        <div>
                          <dt>Measured front rise</dt>
                          <dd>{r.garment.frontRiseIn}&quot;</dd>
                        </div>
                      )}
                      {r.garment.inseamIn !== undefined && (
                        <div>
                          <dt>Measured inseam</dt>
                          <dd>{r.garment.inseamIn}&quot;</dd>
                        </div>
                      )}
                      {r.garment.waistbandIn !== undefined && (
                        <div>
                          <dt>Waistband as worn</dt>
                          <dd>
                            {r.garment.waistbandIn}&quot;
                            {r.garment.waistbandSits ? ` — ${r.garment.waistbandSits}` : ''}
                          </dd>
                        </div>
                      )}
                    </dl>
                  )}

                  {predicted && (
                    <p className="prediction">
                      <span className="prediction-label">Engine predicts</span> {predicted}
                    </p>
                  )}
                </article>
              )
            })}
          </div>
        </section>
      ))}

      <section>
        <h3>What tops sizing still cannot do</h3>
        <p className="explainer">
          Five of these records are tops, and the engine has no tops model to check them against. Alpha sizing
          (XS/XXS) carries no measurements, so there is nothing to compute a prediction from — the same reason it fails
          people in the first place. A tops model needs brands&apos; own garment measurements per size, which is a
          separate collection job from body charts — and armscye and upper-arm readings from the wearer, which the form
          no longer asks for.
        </p>
      </section>
    </div>
  )
}
