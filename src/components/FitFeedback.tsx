import { useState } from 'react'
import { AgentError, recordFeedback } from '../api/missMinus'
import type { FitOutcome } from '../api/missMinus'

/*
 * R9. The only control in this app that records something observed.
 *
 * Everything else predicts. A wrong prediction recorded honestly here is worth
 * more than a right one nobody confirmed, which is why a failed write surfaces a
 * retry instead of a quiet tick: the service answers 502 rather than
 * 200-with-false precisely so this button can offer one.
 */

const OUTCOMES: { value: FitOutcome; label: string }[] = [
  { value: 'too_small', label: 'Too small' },
  { value: 'fit', label: 'It fit' },
  { value: 'too_big', label: 'Too big' },
]

type Phase = 'idle' | 'saving' | 'saved' | 'failed'

interface Props {
  /** `null` when the recommendation itself could not be saved. */
  recommendationId: string | null
  size: string
}

export default function FitFeedback({ recommendationId, size }: Props) {
  const [outcome, setOutcome] = useState<FitOutcome | null>(null)
  const [note, setNote] = useState('')
  const [phase, setPhase] = useState<Phase>('idle')
  const [error, setError] = useState('')

  if (!recommendationId) {
    // The answer survived but the row did not. Saying so is better than a
    // button that silently records nothing — and the size above is still good.
    return (
      <section className="fit-feedback">
        <p className="note">
          This answer could not be filed, so there is nowhere to record how it fit. The size above
          still stands.
        </p>
      </section>
    )
  }

  if (phase === 'saved') {
    return (
      <section className="fit-feedback">
        <p className="feedback-thanks">
          Recorded. That one line does more for the next answer than another size chart would.
        </p>
      </section>
    )
  }

  const send = async (chosen: FitOutcome) => {
    setOutcome(chosen)
    setPhase('saving')
    setError('')
    try {
      await recordFeedback(recommendationId, chosen, note)
      setPhase('saved')
    } catch (caught) {
      setPhase('failed')
      setError(
        caught instanceof AgentError
          ? caught.message
          : 'Something went wrong recording that. Please try again.',
      )
    }
  }

  return (
    <section className="fit-feedback">
      <h4>Did {size} fit?</h4>
      <p className="hint">
        Only if you have actually tried it on. A guess here becomes ground truth for everyone else.
      </p>

      <label className="feedback-note">
        <span>Anything worth noting (optional)</span>
        <input
          type="text"
          value={note}
          maxLength={1000}
          placeholder="Band fine, cup gaped at the top"
          onChange={(event) => setNote(event.target.value)}
          disabled={phase === 'saving'}
        />
      </label>

      <div className="feedback-buttons">
        {OUTCOMES.map((option) => (
          <button
            key={option.value}
            type="button"
            className={`feedback-button${outcome === option.value ? ' chosen' : ''}`}
            disabled={phase === 'saving'}
            onClick={() => void send(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>

      {phase === 'saving' && <p className="hint">Recording…</p>}
      {phase === 'failed' && (
        <p className="answer-error" role="alert">
          {error} Your answer is still on screen — press again to retry.
        </p>
      )}
    </section>
  )
}
