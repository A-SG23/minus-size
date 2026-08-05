import { CONFIDENCE_COPY } from '../engine/reference'
import type { Confidence } from '../engine/types'

const ICON: Record<Confidence, string> = {
  verified: '✓',
  sourced: '~',
  estimated: '?',
}

/** Confidence is never colour-alone: icon, word and title all carry it. */
export default function ConfidenceChip({ level }: { level: Confidence }) {
  return (
    <span className={`confidence conf-${level}`} title={CONFIDENCE_COPY[level]}>
      <span aria-hidden="true">{ICON[level]}</span>
      {level}
    </span>
  )
}
