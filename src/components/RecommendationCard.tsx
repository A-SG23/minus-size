import FitFeedback from './FitFeedback'
import type { AnswerConfidence, LengthName, Recommendation } from '../api/missMinus'

/*
 * R4 and user story 4: the answer, and the working behind it.
 *
 * Everything shown here comes from the service. The card computes nothing about
 * fit — no rounding, no re-wording of a number, no inferred size. If a figure
 * looks wrong, it is wrong in `src/engine/*`, not here.
 */

/**
 * The agent's confidence scale is not the engine's.
 *
 * `src/engine/types.ts` grades a stored *number* — verified / sourced /
 * estimated. This grades a whole *answer*, and the two are independent: a
 * verified chart can still produce a low-confidence answer when the row that
 * fits a petite frame is a size the brand stocks but does not publish, which is
 * exactly what PacSun 22 and Aeropostale 000R both are.
 */
const ICON: Record<AnswerConfidence, string> = { low: '?', medium: '~', high: '✓' }

const CONFIDENCE_COPY: Record<AnswerConfidence, string> = {
  low: 'Graded from the sizes either side rather than measured. A starting point — tell us how it fit.',
  medium: 'Backed by a measured garment or a published row, with something still left to assume.',
  high: 'Measured, and it agrees with what the engine ranked.',
}

/** The size row's keys, in the order a person would read them. */
const ROW_LABEL: Record<string, string> = {
  label: 'Size',
  band: 'Band',
  cup: 'Cup',
  cupIndex: 'Cup span',
  waistIn: 'Waist',
  hipIn: 'Hip',
  frontRiseIn: 'Front rise',
}

const ROW_ORDER = ['label', 'band', 'cup', 'cupIndex', 'waistIn', 'hipIn', 'frontRiseIn']

const LENGTH_COPY: Record<LengthName, string> = {
  short: 'Short length',
  regular: 'Regular length',
  long: 'Long length',
}

/**
 * "Regular length · 31″ inseam". The inseam alone when the brand does not name
 * its lengths, and nothing at all for a bra.
 */
function lengthLine(inseam: number | null | undefined, name: LengthName | null | undefined) {
  if (inseam === null || inseam === undefined) return null
  const figure = `${inseam}″ inseam`
  return name ? `${LENGTH_COPY[name]} · ${figure}` : figure
}

function formatCell(key: string, value: unknown): string {
  if (value === null || value === undefined) return '—'
  if (key === 'cupIndex') return `${value}" over the rib cage`
  if (typeof value === 'number') return key.endsWith('In') ? `${value}"` : String(value)
  return String(value)
}

function ChartRow({ row }: { row: Record<string, unknown> }) {
  const keys = ROW_ORDER.filter((k) => k in row)
  if (keys.length === 0) return null

  return (
    <section className="answer-chart">
      <h4>The row this came from</h4>
      <table className="chart-table">
        <tbody>
          {keys.map((key) => (
            <tr key={key}>
              <th scope="row">{ROW_LABEL[key] ?? key}</th>
              <td>{formatCell(key, row[key])}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {row.riseIsGraded === true && (
        <p className="note">
          The rise here is graded from the brand&apos;s chart, not measured off this garment. On the
          two sizes that fit a petite frame that gap has run as wide as four inches.
        </p>
      )}
    </section>
  )
}

interface Props {
  recommendation: Recommendation
  recommendationId: string | null
  latencyMs: number
  stale: boolean
}

export default function RecommendationCard({
  recommendation,
  recommendationId,
  latencyMs,
  stale,
}: Props) {
  const {
    size,
    confidence,
    alteration,
    reasons,
    sources,
    chart_row: chartRow,
    size_note: sizeNote,
    inseam_in: inseamIn,
    length_name: lengthName,
    style_name: styleName,
  } = recommendation
  const length = lengthLine(inseamIn, lengthName)

  return (
    <article className="answer">
      {stale && (
        <p className="answer-stale">
          Your measurements have changed since this answer. Ask again to see it against the new
          numbers.
        </p>
      )}

      <div className="hero">
        <div className="hero-figure">
          <span className="hero-value">{size}</span>
          {styleName && <span className="hero-style">{styleName}</span>}
          {length && <span className="hero-length">{length}</span>}
          <span className="hero-label">Miss Minus says</span>
        </div>
        <div className="hero-body">
          <span className={`confidence conf-${confidence}`} title={CONFIDENCE_COPY[confidence]}>
            <span aria-hidden="true">{ICON[confidence]}</span>
            {confidence} confidence
          </span>
          <p className="hero-sub">{CONFIDENCE_COPY[confidence]}</p>
          {alteration && (
            <p className="answer-alteration">
              <strong>Then alter it:</strong> {alteration}.{' '}
              <span className="hint">The engine&apos;s number, not the model&apos;s.</span>
            </p>
          )}
        </div>
      </div>

      {/*
        * Above the reasons, not among them. She asked about a particular size;
        * if the answer is about a different one, that is the headline, not a
        * footnote to it.
        */}
      {sizeNote && <p className="answer-size-note">{sizeNote}</p>}

      <section>
        <h4>Why</h4>
        <ul className="reasons">
          {reasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      </section>

      {chartRow && <ChartRow row={chartRow} />}

      <section className="answer-sources">
        <h4>What it read</h4>
        {sources.length > 0 ? (
          <ul>
            {sources.map((source) => (
              <li key={source.label}>
                <span className={`source-kind kind-${source.kind}`}>
                  {source.kind.replace('_', ' ')}
                </span>
                {source.url ? (
                  <a href={source.url} target="_blank" rel="noreferrer">
                    {source.label}
                  </a>
                ) : (
                  source.label
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="note">
            Nothing beyond the brand&apos;s own chart and the engine&apos;s maths. No fit note in the
            library covered this one.
          </p>
        )}
      </section>

      <FitFeedback recommendationId={recommendationId} size={size} />

      <p className="answer-meta">Answered in {(latencyMs / 1000).toFixed(1)}s</p>
    </article>
  )
}
