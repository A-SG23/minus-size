import { ADULT_ONLY_NOTE } from '../engine/petite'
import type { PetiteAssessment } from '../engine/petite'

/** Display labels where the page wants more than the engine's name. */
const DISPLAY_LABEL: Record<string, string> = { hip: 'Hip (seat)' }

export default function PetitePanel({ assessment }: { assessment: PetiteAssessment }) {
  return (
    <section className="petite">
      <header className="petite-head">
        <h3>minus. classification</h3>
      </header>

      <article
        className={`axis ${
          assessment.isPetiteFrame ? 'axis-yes' : assessment.isPartialPetiteFrame ? 'axis-part' : 'axis-no'
        }`}
      >
        <header>
          <h4>Frame</h4>
          <span className="axis-verdict">
            {assessment.frameMetCount} of {assessment.frame.length} criteria
          </span>
        </header>
        <table className="criteria">
          <thead>
            <tr>
              <th scope="col">Measure</th>
              <th scope="col">Threshold</th>
              <th scope="col">You</th>
              <th scope="col">
                <span className="sr-text">Meets criterion</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {assessment.frame.map((c) => (
              <tr key={c.key} className={c.meets ? 'met' : 'unmet'}>
                <th scope="row">
                  {DISPLAY_LABEL[c.key] ?? c.label}
                  {c.note && <span className="crit-note">{c.note}</span>}
                </th>
                <td>{c.threshold}</td>
                <td>{c.value}</td>
                <td>
                  <span aria-hidden="true">{c.meets ? '✓' : '✕'}</span>
                  <span className="sr-text">{c.meets ? 'meets' : 'does not meet'}</span>
                  {!c.meets && c.key !== 'cup' && <span className="over">+{c.marginIn.toFixed(1)}&quot;</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </article>

      <p className="scope-note">
        <strong>Adults only.</strong> {ADULT_ONLY_NOTE}
      </p>
    </section>
  )
}
