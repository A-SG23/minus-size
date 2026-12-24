import { useMemo, useState } from 'react'
import type { Point, Silhouette } from '../engine/silhouette'
import { silhouetteFor, standardBlockSilhouette } from '../engine/silhouette'
import type { ProportionProfile } from '../engine/types'

const PAD_TOP = 3

const f = (n: number) => n.toFixed(2)

function mirror(pts: Point[]): Point[] {
  return pts.map((pt) => ({ x: -pt.x, y: pt.y }))
}

const reversed = (pts: Point[]) => [...pts].reverse()

/** Catmull-Rom through the points, emitted as cubic beziers. */
function curve(points: Point[], toSvg: (p: Point) => Point): string {
  const q = points.map(toSvg)
  let d = ''
  for (let i = 0; i < q.length - 1; i++) {
    const p0 = q[i - 1] ?? q[i]
    const p1 = q[i]
    const p2 = q[i + 1]
    const p3 = q[i + 2] ?? p2
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 }
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 }
    d += ` C ${f(c1.x)} ${f(c1.y)}, ${f(c2.x)} ${f(c2.y)}, ${f(p2.x)} ${f(p2.y)}`
  }
  return d
}

/**
 * A curve through points ordered top to bottom (or bottom to top), treating x
 * as a function of y, that never bulges past its own points.
 *
 * Monotone cubic Hermite interpolation (Fritsch–Carlson): where the outline
 * turns, at the waist and at the hip, the tangent is vertical, so the widest
 * point drawn is the hip measured and not a swing beyond it. Emitted as exact
 * cubic beziers, which survive the affine flip into SVG coordinates.
 */
function monotoneCurve(points: Point[], toSvg: (p: Point) => Point): string {
  const n = points.length
  if (n < 2) return ''
  const h: number[] = []
  const delta: number[] = []
  for (let i = 0; i < n - 1; i++) {
    h.push(points[i + 1].y - points[i].y)
    delta.push((points[i + 1].x - points[i].x) / h[i])
  }
  const m: number[] = new Array(n)
  m[0] = delta[0]
  m[n - 1] = delta[n - 2]
  for (let i = 1; i < n - 1; i++) {
    const a = delta[i - 1]
    const b = delta[i]
    if (a * b <= 0) {
      m[i] = 0
    } else {
      // Fritsch–Butland weighted harmonic mean: stays between the two secants.
      const w1 = 2 * h[i] + h[i - 1]
      const w2 = h[i] + 2 * h[i - 1]
      m[i] = (w1 + w2) / (w1 / a + w2 / b)
    }
  }
  let d = ''
  for (let i = 0; i < n - 1; i++) {
    const step = h[i] / 3
    const c1 = toSvg({ x: points[i].x + m[i] * step, y: points[i].y + step })
    const c2 = toSvg({ x: points[i + 1].x - m[i + 1] * step, y: points[i + 1].y - step })
    const end = toSvg(points[i + 1])
    d += ` C ${f(c1.x)} ${f(c1.y)}, ${f(c2.x)} ${f(c2.y)}, ${f(end.x)} ${f(end.y)}`
  }
  return d
}

function outlinePath(s: Silhouette, toSvg: (p: Point) => Point): string {
  const { upper, side, inner } = s.outline
  const start = toSvg(mirror(upper)[0])
  let d = `M ${f(start.x)} ${f(start.y)}`
  d += curve(mirror(upper), toSvg)
  d += monotoneCurve(mirror(side), toSvg)
  const leftFoot = toSvg(mirror(inner)[inner.length - 1])
  d += ` L ${f(leftFoot.x)} ${f(leftFoot.y)}`
  d += curve(mirror(reversed(inner)), toSvg)
  const crotch = toSvg(inner[0])
  d += ` L ${f(crotch.x)} ${f(crotch.y)}`
  d += curve(inner, toSvg)
  const rightFoot = toSvg(side[side.length - 1])
  d += ` L ${f(rightFoot.x)} ${f(rightFoot.y)}`
  d += monotoneCurve(reversed(side), toSvg)
  d += curve(reversed(upper), toSvg)
  return `${d} Z`
}

interface GuideProps {
  y: number
  label: string
  x0: number
  x1: number
  toSvg: (p: Point) => Point
}

function Guide({ y, label, x0, x1, toSvg }: GuideProps) {
  const a = toSvg({ x: x0, y })
  const b = toSvg({ x: x1, y })
  return (
    <g className="guide">
      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
      <text x={b.x + 0.8} y={b.y + 0.55}>
        {label}
      </text>
    </g>
  )
}

interface Props {
  profile: ProportionProfile
}

export default function BodyDiagram({ profile }: Props) {
  const [showGhost, setShowGhost] = useState(true)
  const m = profile.measurements

  const { you, ghost, viewBox, toSvg } = useMemo(() => {
    const you = silhouetteFor(profile)
    const ghost = standardBlockSilhouette(profile)
    const H = you.heightIn
    const toSvg = (p: Point): Point => ({ x: p.x, y: H + PAD_TOP - p.y })
    const maxHalf = Math.max(you.maxHalf, ghost.maxHalf)
    const minX = -(maxHalf + 14)
    const width = 2 * maxHalf + 14 + 26
    return { you, ghost, toSvg, viewBox: `${minX} 0 ${width} ${H + 6}` }
  }, [profile])

  const H = you.heightIn
  const labelX = you.maxHalf + 1
  const rulerX = -(you.maxHalf + 11)

  const ticks: number[] = []
  for (let t = 0; t <= H; t += 6) ticks.push(t)

  const feet = Math.floor(H / 12)
  const inches = Math.round(H % 12)

  return (
    <figure className="diagram">
      <figcaption>
        <span className="figure-title">To-scale silhouette</span>
        <label className="ghost-toggle">
          <input type="checkbox" checked={showGhost} onChange={(e) => setShowGhost(e.target.checked)} />
          Overlay the standard block at your height
        </label>
      </figcaption>

      <svg viewBox={viewBox} className="body-svg" role="img" aria-label={`Front-view silhouette at ${feet} foot ${inches}, ${m.inseamIn} inch inseam`}>
        {showGhost && (
          <g className="ghost">
            <path d={outlinePath(ghost, toSvg)} />
            <ellipse cx={0} cy={toSvg({ x: 0, y: ghost.headCenterY }).y} rx={ghost.headRx} ry={ghost.headRy} />
            <line
              x1={-ghost.maxHalf}
              y1={toSvg({ x: 0, y: ghost.crotchY }).y}
              x2={ghost.maxHalf}
              y2={toSvg({ x: 0, y: ghost.crotchY }).y}
            />
          </g>
        )}

        <g className="figure">
          <path className="body" d={outlinePath(you, toSvg)} />
          <ellipse className="body" cx={0} cy={toSvg({ x: 0, y: you.headCenterY }).y} rx={you.headRx} ry={you.headRy} />
        </g>

        <Guide y={you.bustY} x0={-you.half.bust - 0.5} x1={labelX} label={`Bust ${m.bustIn}"`} toSvg={toSvg} />
        <Guide y={you.underbustY} x0={-you.half.underbust - 0.5} x1={labelX} label={`Underbust ${m.underbustIn}"`} toSvg={toSvg} />
        <Guide y={you.waistY} x0={-you.half.waist - 0.5} x1={labelX} label={`Waist ${m.waistIn}"`} toSvg={toSvg} />
        <Guide y={you.hipY} x0={-you.half.hip - 0.5} x1={labelX} label={`Hip ${m.hipIn}"`} toSvg={toSvg} />

        {/* Rise bracket: crotch to natural waist. The number brands never publish. */}
        <g className="bracket">
          <line
            x1={labelX + 13.5}
            y1={toSvg({ x: 0, y: you.crotchY }).y}
            x2={labelX + 13.5}
            y2={toSvg({ x: 0, y: you.waistY }).y}
          />
          <text x={labelX + 14.2} y={toSvg({ x: 0, y: (you.crotchY + you.waistY) / 2 }).y}>
            Rise {profile.crotchToWaistIn.toFixed(1)}&quot;
          </text>
        </g>

        {/* Height ruler with the inseam segment called out. */}
        <g className="ruler">
          <line x1={rulerX} y1={toSvg({ x: 0, y: 0 }).y} x2={rulerX} y2={toSvg({ x: 0, y: H }).y} />
          {ticks.map((t) => (
            <g key={t}>
              <line x1={rulerX} y1={toSvg({ x: 0, y: t }).y} x2={rulerX + 1} y2={toSvg({ x: 0, y: t }).y} />
              <text x={rulerX - 0.8} y={toSvg({ x: 0, y: t }).y + 0.5} textAnchor="end">
                {t}
              </text>
            </g>
          ))}
          <line
            className="ruler-highlight"
            x1={rulerX + 2.4}
            y1={toSvg({ x: 0, y: 0 }).y}
            x2={rulerX + 2.4}
            y2={toSvg({ x: 0, y: you.crotchY }).y}
          />
          <text className="ruler-note" x={rulerX + 3.2} y={toSvg({ x: 0, y: you.crotchY / 2 }).y}>
            Inseam {m.inseamIn}&quot;
          </text>
        </g>

        <line className="floor" x1={rulerX - 1} y1={toSvg({ x: 0, y: 0 }).y} x2={labelX + 12} y2={toSvg({ x: 0, y: 0 }).y} />
      </svg>

    </figure>
  )
}
