import { SIZING_BLOCKS } from '../engine/reference'
import type { ProportionProfile } from '../engine/types'

// Sized for a full-width card: wide and comparatively short, so spanning the
// row does not turn it into a 600px-tall block.
const W = 960
const H = 330
const M = { top: 26, right: 28, bottom: 50, left: 64 }

const X_DOMAIN: [number, number] = [23, 38]
const Y_DOMAIN: [number, number] = [56, 75]

const plotW = W - M.left - M.right
const plotH = H - M.top - M.bottom

const sx = (inseam: number) => M.left + ((inseam - X_DOMAIN[0]) / (X_DOMAIN[1] - X_DOMAIN[0])) * plotW
const sy = (height: number) => M.top + plotH - ((height - Y_DOMAIN[0]) / (Y_DOMAIN[1] - Y_DOMAIN[0])) * plotH

const xTicks = [24, 26, 28, 30, 32, 34, 36, 38]
const yTicks = [56, 60, 64, 68, 72]

interface Props {
  profile: ProportionProfile
}

/**
 * The thesis, as a chart: height on one axis, inseam on the other, the three
 * industry blocks drawn as the rectangles they actually are. A body can be
 * inside one on height and outside it on inseam, which is the whole problem.
 */
export default function BlockChart({ profile }: Props) {
  const m = profile.measurements
  const x = sx(m.inseamIn)
  const y = sy(m.heightIn)
  const labelLeft = x > M.left + plotW * 0.6

  // Containment on *this chart's two axes only*. The profile-level `stranded`
  // flag also weighs rise and hip drop, so using it here would caption a dot
  // sitting plainly inside a rectangle as being outside every rectangle.
  const containing = SIZING_BLOCKS.find(
    (b) =>
      m.heightIn >= b.heightIn[0] &&
      m.heightIn <= b.heightIn[1] &&
      m.inseamIn >= b.inseamIn[0] &&
      m.inseamIn <= b.inseamIn[1],
  )

  return (
    <figure className="chart viz-root">
      <figcaption>
        <span className="figure-title">Which block do you fall into?</span>
        <span className="figure-sub">Height against inseam, with the three blocks US womenswear is cut from</span>
      </figcaption>

      <svg viewBox={`0 0 ${W} ${H}`} className="block-svg" role="img" aria-label="Height versus inseam against standard sizing blocks">
        {yTicks.map((t) => (
          <g key={t}>
            <line className="grid" x1={M.left} y1={sy(t)} x2={M.left + plotW} y2={sy(t)} />
            <text className="axis-label" x={M.left - 8} y={sy(t) + 4} textAnchor="end">
              {t}&quot;
            </text>
          </g>
        ))}
        {xTicks.map((t) => (
          <text key={t} className="axis-label" x={sx(t)} y={M.top + plotH + 18} textAnchor="middle">
            {t}&quot;
          </text>
        ))}

        {SIZING_BLOCKS.map((block) => {
          const bx = sx(block.inseamIn[0])
          const by = sy(block.heightIn[1])
          const bw = sx(block.inseamIn[1]) - bx
          const bh = sy(block.heightIn[0]) - by
          return (
            <g key={block.id} className="block-region">
              <title>{`${block.label}: drafted for ${block.heightIn[0]}–${block.heightIn[1]}" height and a ${block.inseamIn[0]}–${block.inseamIn[1]}" inseam.`}</title>
              <rect x={bx} y={by} width={bw} height={bh} rx={4} />
              {/* Label near the top edge, not centred — the "You" marker often
                  lands inside a region and the two would collide. */}
              <text x={bx + bw / 2} y={by + 17} textAnchor="middle">
                {block.short}
              </text>
            </g>
          )
        })}

        <g className="you-marker">
          <title>{`You: ${m.heightIn}" tall, ${m.inseamIn}" inseam.`}</title>
          <line className="you-drop" x1={x} y1={y} x2={x} y2={M.top + plotH} />
          <line className="you-drop" x1={M.left} y1={y} x2={x} y2={y} />
          <circle className="you-ring" cx={x} cy={y} r={7.5} />
          <circle className="you-dot" cx={x} cy={y} r={5.5} />
          {/* Below the dot: block labels now sit at the top of their rects, so
              a label above the marker would crowd whichever region contains it. */}
          <text className="you-label" x={labelLeft ? x - 13 : x + 13} y={y + 17} textAnchor={labelLeft ? 'end' : 'start'}>
            You
          </text>
        </g>

        <line className="axis" x1={M.left} y1={M.top + plotH} x2={M.left + plotW} y2={M.top + plotH} />
        <line className="axis" x1={M.left} y1={M.top} x2={M.left} y2={M.top + plotH} />
        <text className="axis-title" x={M.left + plotW / 2} y={H - 8} textAnchor="middle">
          Inseam
        </text>
        <text className="axis-title" transform={`translate(14 ${M.top + plotH / 2}) rotate(-90)`} textAnchor="middle">
          Height
        </text>
      </svg>

      <p className="figure-note">
        {containing ? (
          <>
            On height and inseam you sit inside the {containing.label.toLowerCase()}.{' '}
            {profile.stranded
              ? 'That block still is not drafted for you — these two axes are only part of it, and your rise or hip drop falls outside what it assumes.'
              : 'That block matches you on rise and hip drop too.'}
          </>
        ) : (
          'You sit outside every rectangle. No block is drafted for this height-and-inseam combination, which is why sizing up and down never lands.'
        )}
      </p>
    </figure>
  )
}
