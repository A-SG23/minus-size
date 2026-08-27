const W = 960
const H = 330
const M = { top: 26, right: 28, bottom: 50, left: 64 }

const plotW = W - M.left - M.right
const plotH = H - M.top - M.bottom

export interface Region {
  id: string
  short: string
  label: string
  x: [number, number]
  y: [number, number]
}

interface Props {
  title: string
  xTitle: string
  yTitle: string
  xDomain: [number, number]
  yDomain: [number, number]
  xTicks: number[]
  yTicks: number[]
  regions: Region[]
  point: { x: number; y: number }
  /** Suffix on the tick labels, e.g. the inch mark. */
  tickSuffix?: string
  ariaLabel: string
}

/**
 * A body plotted against the rectangles the industry drafts to.
 *
 * Generic over its two axes so the same chart can carry height against inseam
 * and waist against bust. The two together are the argument: a body can sit
 * inside a block on the vertical axes and outside every one of them on girth.
 */
export default function BlockScatter({
  title,
  xTitle,
  yTitle,
  xDomain,
  yDomain,
  xTicks,
  yTicks,
  regions,
  point,
  tickSuffix = '"',
  ariaLabel,
}: Props) {
  const sx = (v: number) => M.left + ((v - xDomain[0]) / (xDomain[1] - xDomain[0])) * plotW
  const sy = (v: number) => M.top + plotH - ((v - yDomain[0]) / (yDomain[1] - yDomain[0])) * plotH

  const px = sx(point.x)
  const py = sy(point.y)
  const labelLeft = px > M.left + plotW * 0.6

  return (
    <figure className="chart viz-root">
      <figcaption>
        <span className="figure-title">{title}</span>
      </figcaption>

      <svg viewBox={`0 0 ${W} ${H}`} className="block-svg" role="img" aria-label={ariaLabel}>
        {yTicks.map((t) => (
          <g key={t}>
            <line className="grid" x1={M.left} y1={sy(t)} x2={M.left + plotW} y2={sy(t)} />
            <text className="axis-label" x={M.left - 8} y={sy(t) + 4} textAnchor="end">
              {t}
              {tickSuffix}
            </text>
          </g>
        ))}
        {xTicks.map((t) => (
          <text key={t} className="axis-label" x={sx(t)} y={M.top + plotH + 18} textAnchor="middle">
            {t}
            {tickSuffix}
          </text>
        ))}

        {/* Fills first, then every label, so an overlapping region cannot paint
            over its neighbour's name. The girth blocks genuinely overlap. */}
        {regions.map((r) => (
          <g key={r.id} className="block-region">
            <title>{r.label}</title>
            <rect x={sx(r.x[0])} y={sy(r.y[1])} width={sx(r.x[1]) - sx(r.x[0])} height={sy(r.y[0]) - sy(r.y[1])} rx={4} />
          </g>
        ))}
        {regions.map((r) => (
          <text
            key={r.id}
            className="block-region-label"
            x={(sx(r.x[0]) + sx(r.x[1])) / 2}
            y={sy(r.y[1]) + 17}
            textAnchor="middle"
          >
            {r.short}
          </text>
        ))}

        <g className="you-marker">
          <title>{`You: ${point.x}${tickSuffix} by ${point.y}${tickSuffix}`}</title>
          <line className="you-drop" x1={px} y1={py} x2={px} y2={M.top + plotH} />
          <line className="you-drop" x1={M.left} y1={py} x2={px} y2={py} />
          <circle className="you-ring" cx={px} cy={py} r={7.5} />
          <circle className="you-dot" cx={px} cy={py} r={5.5} />
          <text className="you-label" x={labelLeft ? px - 13 : px + 13} y={py + 17} textAnchor={labelLeft ? 'end' : 'start'}>
            You
          </text>
        </g>

        <line className="axis" x1={M.left} y1={M.top + plotH} x2={M.left + plotW} y2={M.top + plotH} />
        <line className="axis" x1={M.left} y1={M.top} x2={M.left} y2={M.top + plotH} />
        <text className="axis-title" x={M.left + plotW / 2} y={H - 8} textAnchor="middle">
          {xTitle}
        </text>
        <text className="axis-title" transform={`translate(14 ${M.top + plotH / 2}) rotate(-90)`} textAnchor="middle">
          {yTitle}
        </text>
      </svg>
    </figure>
  )
}
