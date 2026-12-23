import { useMemo, useState } from 'react'
import type { PendingQuestion } from '../api/missMinus'

/*
 * R5, from the shopper's side.
 *
 * The service sends `fields` (what an answer fills in) and `options` (prose for
 * a human). Those two do not line up one-to-one: the bra question asks about
 * band fit and cup footprint in one sentence and offers four options covering
 * both. Parsing that prose back into two enum values would be guesswork, so the
 * choices live here instead, keyed by field, in the engine's own vocabulary.
 *
 * A field nobody has written choices for still works — it falls back to a text
 * box, and the graph drops a value it cannot route (see `_route_answer`).
 */

interface Choice {
  value: string
  label: string
}

/** Field → the values the engine accepts, worded the way a wearer would say it. */
const CHOICES: Record<string, Choice[]> = {
  bandFit: [
    { value: 'snug', label: 'Snug — tightest hook' },
    { value: 'standard', label: 'Somewhere in the middle' },
    { value: 'relaxed', label: 'Relaxed — loosest hook, or a bigger band' },
  ],
  breastFootprint: [
    { value: 'small', label: 'Sits toward the centre' },
    { value: 'medium', label: 'About average' },
    { value: 'large', label: 'Fills the cup across its width' },
  ],
  fabric_stretch: [
    { value: 'none', label: 'Rigid — no give at all' },
    { value: 'some', label: 'A little stretchy' },
    { value: 'high', label: 'A proper knit' },
  ],
  fit_intent: [
    { value: 'fitted', label: 'Fitted' },
    { value: 'true_to_size', label: 'True to size' },
    { value: 'relaxed', label: 'Relaxed' },
    { value: 'oversized', label: 'Oversized' },
  ],
}

/** A short heading per group, so a two-part question reads as two parts. */
const FIELD_LABEL: Record<string, string> = {
  bandFit: 'The band',
  breastFootprint: 'The cup, across its width',
  fabric_stretch: 'The fabric',
  fit_intent: 'How you want it to sit',
}

const humanize = (field: string): string =>
  FIELD_LABEL[field] ?? field.replace(/([A-Z])/g, ' $1').replace(/[_-]/g, ' ').toLowerCase()

interface Props {
  question: PendingQuestion
  asked: number
  remaining: number
  busy: boolean
  onAnswer: (answers: Record<string, string>) => void
}

export default function ClarifyingQuestion({ question, asked, remaining, busy, onAnswer }: Props) {
  const [values, setValues] = useState<Record<string, string>>({})

  // Submitting a half-filled bra question is the one case measured to be worse
  // than not asking: band fit alone returns 32AA, footprint alone returns 30B,
  // and only both together return the 32A the wearer owns.
  const complete = useMemo(
    () => question.fields.every((f) => (values[f] ?? '').trim().length > 0),
    [question.fields, values],
  )

  const set = (field: string, value: string) => setValues((prev) => ({ ...prev, [field]: value }))

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    if (!complete || busy) return
    onAnswer(values)
  }

  return (
    <form className="ask-question" onSubmit={submit}>
      <p className="ask-count">
        Question {asked}
        {remaining > 0 ? ` — ${remaining} more at most` : ' — the last one'}
      </p>

      <h3>{question.question}</h3>
      <p className="ask-why">{question.why}</p>

      {question.fields.map((field) => {
        const choices = CHOICES[field]
        return (
          <fieldset key={field} className="ask-field">
            <legend>{humanize(field)}</legend>

            {choices ? (
              <div className="ask-choices">
                {choices.map((choice) => (
                  <label
                    key={choice.value}
                    className={`ask-choice${values[field] === choice.value ? ' chosen' : ''}`}
                  >
                    <input
                      type="radio"
                      name={field}
                      value={choice.value}
                      checked={values[field] === choice.value}
                      onChange={() => set(field, choice.value)}
                    />
                    {choice.label}
                  </label>
                ))}
              </div>
            ) : (
              <input
                type="text"
                value={values[field] ?? ''}
                placeholder={question.options.join(', ') || 'In your own words'}
                onChange={(event) => set(field, event.target.value)}
              />
            )}
          </fieldset>
        )
      })}

      <div className="ask-actions">
        <button type="submit" disabled={!complete || busy}>
          {busy ? 'Working…' : 'Answer'}
        </button>
        {!complete && question.fields.length > 1 && (
          <span className="hint">
            Both parts, please — one without the other moves the answer further from the truth than
            neither.
          </span>
        )}
      </div>
    </form>
  )
}
