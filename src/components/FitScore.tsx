export type FitLevel = 'good' | 'warning' | 'serious' | 'critical'

/** Status colour never carries meaning alone — every level ships an icon and a word. */
const LEVELS: Record<FitLevel, { icon: string; label: string }> = {
  good: { icon: '●', label: 'Strong match' },
  warning: { icon: '◐', label: 'Workable' },
  serious: { icon: '◑', label: 'Compromised' },
  critical: { icon: '○', label: 'Poor match' },
}

export function levelFor(score: number): FitLevel {
  if (score >= 80) return 'good'
  if (score >= 62) return 'warning'
  if (score >= 40) return 'serious'
  return 'critical'
}

export default function FitScore({ score }: { score: number }) {
  const level = levelFor(score)
  const { icon, label } = LEVELS[level]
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
