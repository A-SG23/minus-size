export type FitLevel = 'good' | 'warning' | 'serious' | 'critical'

/** Status colour never carries meaning alone — every level ships an icon and a word. */
const LEVELS: Record<FitLevel, { icon: string; label: string }> = {
  good: { icon: '●', label: 'Strong match' },
  warning: { icon: '◐', label: 'Fair match' },
  serious: { icon: '◑', label: 'Weak match' },
  critical: { icon: '○', label: 'Poor match' },
}

export function levelFor(score: number): FitLevel {
  if (score >= 80) return 'good'
  if (score >= 62) return 'warning'
  if (score >= 40) return 'serious'
  return 'critical'
}

/** The jeans list shows three levels, and hides the last (see BottomsPanel). */
export const JEANS_LABELS: Record<FitLevel, string> = {
  good: 'Strong match',
  warning: 'Fair match',
  serious: 'Weak match',
  critical: 'Weak match',
}

export default function FitScore({
  score,
  labels,
}: {
  score: number
  labels?: Record<FitLevel, string>
}) {
  const level = levelFor(score)
  const { icon } = LEVELS[level]
  const label = labels?.[level] ?? LEVELS[level].label
  return (
    <span className={`fit-score fit-${level}`}>
      <span aria-hidden="true" className="fit-icon">
        {icon}
      </span>
      <span className="fit-label">{label}</span>
      <span className="fit-num">{score}</span>
    </span>
  )
}
