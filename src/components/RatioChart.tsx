import type { Ratio } from '../engine/types'

// Rows are spaced generously so the chart's intrinsic aspect ratio is close to
// the silhouette's, letting the two cards sit at matching heights without
// distorting the marks. Font sizes are in user units and the scale is set by
// width, so extra row height adds air rather than shrinking text.
const ROW_H = 100
const TOP = 66
const LABEL_W = 168
const PLOT_X = LABEL_W
const PLOT_W = 270
const CENTER = PLOT_X + PLOT_W / 2
const PER_SD = PLOT_W / 6 // ±3 SD across the plot
const BAR_H = 13
const VALUE_X = PLOT_X + PLOT_W + 16
const WIDTH = VALUE_X + 92

/** Bar with a 4px rounded data-end and a square end on the baseline. */
function barPath(from: number, to: number, y: number, h: number, r = 4): string {
  const dir = to >= from ? 1 : -1
  const len = Math.abs(to - from)
  const rad = Math.min(r, len)
  const tip = from + dir * (len - rad)
  const y0 = y - h / 2
  const y1 = y + h / 2
  return [
    `M ${from} ${y0}`,
    `L ${tip} ${y0}`,
    `A ${rad} ${rad} 0 0 ${dir === 1 ? 1 : 0} ${tip + dir * rad} ${y0 + rad}`,
    `L ${tip + dir * rad} ${y1 - rad}`,
    `A ${rad} ${rad} 0 0 ${dir === 1 ? 1 : 0} ${tip} ${y1}`,
    `L ${from} ${y1}`,
    'Z',
  ].join(' ')
}

const clampZ = (z: number) => Math.max(-2.9, Math.min(2.9, z))

interface Props {
  ratios: Ratio[]
}

export default function RatioChart({ ratios }: Props) {
  const height = TOP + ratios.length * ROW_H + 26

  return (
    <figure className="chart viz-root chart-fill">
      <figcaption>
        <span className="figure-title">Where your proportions sit against the population</span>
        <span className="figure-sub">Distance from the average, in standard deviations</span>
      </figcaption>

      <svg
        viewBox={`0 0 ${WIDTH} ${height}`}
        preserveAspectRatio="xMidYMid meet"
        className="ratio-svg"
        role="img"
        aria-label="Proportion deviations from population average"
      >
        {/* ±1 SD band — the range that standard sizing is drafted to serve */}
        <rect
          className="sd-band"
          x={CENTER - PER_SD}
          y={TOP - 12}
          width={PER_SD * 2}
          height={ratios.length * ROW_H + 4}
        />
        <text className="axis-note" x={CENTER} y={TOP - 18} textAnchor="middle">
          average
        </text>
        <text className="axis-note" x={PLOT_X + 2} y={TOP - 18}>
          ← below
        </text>
        <text className="axis-note" x={PLOT_X + PLOT_W - 2} y={TOP - 18} textAnchor="end">
          above →
        </text>

        {ratios.map((r, i) => {
          const y = TOP + i * ROW_H + ROW_H / 2 - 6
          const z = clampZ(r.z)
          const end = CENTER + z * PER_SD
          const wide = Math.abs(z) > 0.06
          return (
            <g key={r.key} className="ratio-row">
              <title>
                {`${r.label}: ${r.display} (${r.unit}). Population average ${r.population.mean.toFixed(2)}. ${r.reading}.`}
              </title>
              <text className="row-label" x={LABEL_W - 12} y={y + 4} textAnchor="end">
                {r.label}
              </text>
              {wide ? (
                <path className={z < 0 ? 'bar bar-below' : 'bar bar-above'} d={barPath(CENTER, end, y, BAR_H)} />
              ) : (
                <rect className="bar bar-flat" x={CENTER - 1.5} y={y - BAR_H / 2} width={3} height={BAR_H} />
              )}
              <text className="row-value" x={VALUE_X} y={y + 4}>
                {r.display}
              </text>
              <text className="row-z" x={WIDTH - 4} y={y + 4} textAnchor="end">
                {r.z >= 0 ? '+' : '−'}
                {Math.abs(r.z).toFixed(1)}σ
              </text>
            </g>
          )
        })}

        <line className="center-axis" x1={CENTER} y1={TOP - 12} x2={CENTER} y2={TOP + ratios.length * ROW_H - 8} />
      </svg>
    </figure>
  )
}
