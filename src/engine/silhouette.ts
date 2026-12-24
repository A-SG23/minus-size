import { POPULATION } from './reference.js'
import type { ProportionProfile } from './types.js'

/**
 * Turns measurements into a to-scale front-view silhouette.
 *
 * Two things make this honest rather than decorative:
 *
 *  - Vertical landmarks are anchored to measured values (inseam, waist-to-floor)
 *    rather than to fixed fractions of height, so a short torso renders short.
 *  - Widths come from treating each cross-section as an ellipse and solving for
 *    the semi-axis that produces the measured circumference. A 26" waist and a
 *    26" waist on a deeper rib cage are not the same width, and this accounts
 *    for it.
 *
 * Remaining fractional constants (hip height between crotch and waist, bust
 * height above the waist, shoulder height) are anthropometric conventions, not
 * measured. They are the parts of the drawing to distrust.
 */

export interface Point {
  x: number
  y: number
}

export interface Silhouette {
  heightIn: number
  crotchY: number
  hipY: number
  waistY: number
  underbustY: number
  bustY: number
  shoulderY: number
  neckBaseY: number
  chinY: number
  headCenterY: number
  headRx: number
  headRy: number
  half: {
    neck: number
    shoulder: number
    bust: number
    underbust: number
    waist: number
    hip: number
  }
  maxHalf: number
  /**
   * The right half of the outline, in body coordinates (y up from the floor),
   * as three chains the diagram mirrors and joins:
   *
   *   upper  neck to underbust
   *   side   underbust down the outside of the body to the foot
   *   inner  crotch down the inside of the leg to the foot
   *
   * `side` is one chain on purpose. Drawn as separate torso and leg curves it
   * kinked at the join, and a curve that is free to overshoot swung past the
   * hip and pinched back in at the crotch, so the hips stuck out of the legs.
   * It is drawn with a curve that never passes outside its own points.
   */
  outline: { upper: Point[]; side: Point[]; inner: Point[] }
}

/** Depth ÷ width for each cross-section. Bodies are wider than they are deep. */
const DEPTH_RATIO = {
  bust: 0.8,
  underbust: 0.78,
  waist: 0.72,
  hip: 0.72,
}

/**
 * Semi-width of an ellipse with the given circumference and depth:width ratio.
 * Ramanujan's approximation, solved by scaling the unit case — perimeter is
 * linear in the semi-axis once the ratio is fixed.
 */
export function ellipseSemiWidth(circumference: number, depthRatio: number): number {
  const a = 1
  const b = depthRatio
  const h = ((a - b) / (a + b)) ** 2
  const unitPerimeter = Math.PI * (a + b) * (1 + (3 * h) / (10 + Math.sqrt(4 - 3 * h)))
  return circumference / unitPerimeter
}

const p = (x: number, y: number): Point => ({ x, y })

interface SilhouetteInput {
  heightIn: number
  bustIn: number
  underbustIn: number
  waistIn: number
  hipIn: number
  inseamIn: number
  waistToFloorIn: number
}

export function buildSilhouette(input: SilhouetteInput): Silhouette {
  const H = input.heightIn
  const crotchY = input.inseamIn
  const waistY = input.waistToFloorIn

  // Fullest hip sits a little under half way from crotch to natural waist.
  const hipY = crotchY + 0.42 * (waistY - crotchY)

  const aboveWaist = H - waistY
  // Bust apex lands near 0.71 × height and the underbust just below it. Both
  // sit lower than a first pass put them, which is what made the guide lines
  // read as floating above the shape they label.
  const underbustY = waistY + 0.14 * aboveWaist
  const bustY = waistY + 0.24 * aboveWaist
  const shoulderY = waistY + 0.52 * aboveWaist
  const neckBaseY = waistY + 0.58 * aboveWaist
  const chinY = waistY + 0.66 * aboveWaist

  const headRy = (H - chinY) / 2
  const headRx = headRy * 0.72
  const headCenterY = H - headRy

  const bustRaw = ellipseSemiWidth(input.bustIn, DEPTH_RATIO.bust)
  const underbust = ellipseSemiWidth(input.underbustIn, DEPTH_RATIO.underbust)
  // Keep a visible widening from the rib cage up to the bust. In a front view a
  // small bust adds very little width, so without a floor the outline tapers
  // evenly from shoulder to waist and the bust guide has nothing to point at.
  const bust = Math.max(bustRaw, underbust * 1.12)
  const waist = ellipseSemiWidth(input.waistIn, DEPTH_RATIO.waist)
  const hip = ellipseSemiWidth(input.hipIn, DEPTH_RATIO.hip)
  // Biacromial breadth runs close to 0.223 × height, but that is a population
  // relationship and it overshoots badly on a slender frame — a 64.5" height
  // implies 14.4" shoulders on a 29" rib cage, which drew as wings. Capped
  // against the rib cage so shoulder width tracks frame size as well as height.
  const shoulder = Math.max(bust * 1.08, Math.min(0.1115 * H, underbust * 1.24))
  const neck = 0.033 * H

  const half = { neck, shoulder, bust, underbust, waist, hip }

  // Legs stand slightly apart, so the inner edge moves outward on the way down
  // while the outer edge comes in. Widths are scaled off the hip so a wider
  // body gets proportionally wider legs.
  //
  // The outer edge leaves the hip at nearly full width and narrows steadily:
  // in a front view the top of the thigh is the hip, so nothing should step
  // inward between the hip line and the crotch.
  const kneeY = crotchY * 0.52
  const ankleY = 0.035 * H
  const thighOuter = hip * 0.97
  const kneeOuter = hip * 0.8
  const kneeInner = hip * 0.2
  const ankleOuter = hip * 0.64
  const ankleInner = hip * 0.3
  const crotchGap = 0.5

  const upper: Point[] = [
    p(neck, neckBaseY),
    p(shoulder, shoulderY),
    p(bust, bustY),
    p(underbust, underbustY),
  ]

  const side: Point[] = [
    p(underbust, underbustY),
    p(waist, waistY),
    p(hip, hipY),
    p(thighOuter, crotchY),
    p(kneeOuter, kneeY),
    p(ankleOuter, ankleY),
    p(ankleOuter * 0.95, 0),
  ]

  const inner: Point[] = [p(crotchGap, crotchY), p(kneeInner, kneeY), p(ankleInner, ankleY), p(ankleInner, 0)]

  return {
    heightIn: H,
    crotchY,
    hipY,
    waistY,
    underbustY,
    bustY,
    shoulderY,
    neckBaseY,
    chinY,
    headCenterY,
    headRx,
    headRy,
    half,
    maxHalf: Math.max(shoulder, hip, bust) + 1.5,
    outline: { upper, side, inner },
  }
}

/**
 * The same body height rendered on the standard misses block's vertical
 * proportions. Drawn behind the real silhouette so the difference between "how
 * tall you are" and "how you are proportioned" is visible rather than argued.
 */
export function standardBlockSilhouette(profile: ProportionProfile): Silhouette {
  const m = profile.measurements
  return buildSilhouette({
    heightIn: m.heightIn,
    bustIn: m.bustIn,
    underbustIn: m.underbustIn,
    waistIn: m.waistIn,
    hipIn: m.hipIn,
    inseamIn: m.heightIn * POPULATION.legRatio.mean,
    waistToFloorIn: m.heightIn * POPULATION.waistToFloorRatio.mean,
  })
}

export function silhouetteFor(profile: ProportionProfile): Silhouette {
  const m = profile.measurements
  return buildSilhouette({
    heightIn: m.heightIn,
    bustIn: m.bustIn,
    underbustIn: m.underbustIn,
    waistIn: m.waistIn,
    hipIn: m.hipIn,
    inseamIn: m.inseamIn,
    waistToFloorIn: profile.waistToFloorIn,
  })
}
