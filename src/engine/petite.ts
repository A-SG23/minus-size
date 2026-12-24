import { cupLetter } from './bra.js'
import type { BraSize, Measurements } from './types.js'

/**
 * Petite, defined horizontally.
 *
 * The industry treats "petite" as a height band — a shortened block for roughly
 * 5'3"–5'4" and under. That definition is what this product argues against. A
 * body can need petite garment engineering because of its *girths* while being
 * of ordinary height, and can be short without any of its girths being small.
 *
 * So the two are modelled as independent axes:
 *
 *   PETITE FRAME  — waist, rib cage, hip and cup at or below the thresholds
 *   PETITE HEIGHT — stature at or below 5'1", an optional second axis
 *
 * A body can be either, both, or neither, and the garment consequences differ.
 *
 * SCOPE: adults, 18+. Adolescents are still growing and pass through stages of
 * incomplete development that produce small measurements for reasons that have
 * nothing to do with adult frame size. Applying these thresholds to a minor
 * would misclassify normal development as a permanent body type.
 */

export const ADULT_ONLY_NOTE =
  'These thresholds describe adult (18+) frames. Adolescents are still growing, and small measurements during development do not indicate a petite adult frame.'

/** Frame thresholds. A body is petite-framed on a criterion at or below its value. */
export const PETITE_FRAME_CRITERIA = {
  /**
   * Raised from 24" on 2026-12-24. 26" is still a small girth, especially on a
   * taller frame, and 24" excluded bodies the frame argument is about.
   */
  waistIn: 26,
  /** Rib cage circumference directly under the bust — the bra band measurement. */
  underbustIn: 32,
  /** Raised from 30" on 2026-12-24: almost no adult hip measures 30". */
  hipIn: 34,
  /** Cup index: 0 = AA, 1 = A, 2 = B. B or below. */
  cupIndexMax: 2,
} as const

/** The separate, optional vertical axis. */
export const PETITE_HEIGHT_MAX_IN = 61 // 5'1"

/**
 * The industry's own height definition, kept only for contrast — this is the
 * line brands actually draft to, and it is 3"–4" taller than the frame-based
 * petite-height threshold above.
 */
export const INDUSTRY_PETITE_HEIGHT_MAX_IN = 64 // 5'4"

export interface Criterion {
  key: string
  label: string
  threshold: string
  value: string
  meets: boolean
  /** Distance past the threshold, inches. Negative means inside it. */
  marginIn: number
  /** A short gloss shown under the label, where one is needed. */
  note?: string
}

export interface PetiteAssessment {
  frame: Criterion[]
  frameMetCount: number
  /** All four frame criteria met. */
  isPetiteFrame: boolean
  /** Some but not all. */
  isPartialPetiteFrame: boolean
  isPetiteHeight: boolean
  heightMarginIn: number
  summary: string
}

const inchStr = (n: number) => `${n}"`

export function assessPetite(m: Measurements, braSize: BraSize): PetiteAssessment {
  const c = PETITE_FRAME_CRITERIA

  const frame: Criterion[] = [
    {
      key: 'waist',
      label: 'Waist',
      threshold: `≤ ${inchStr(c.waistIn)}`,
      value: inchStr(m.waistIn),
      meets: m.waistIn <= c.waistIn,
      marginIn: m.waistIn - c.waistIn,
    },
    {
      key: 'underbust',
      label: 'Rib cage (underbust)',
      threshold: `≤ ${inchStr(c.underbustIn)}`,
      value: inchStr(m.underbustIn),
      meets: m.underbustIn <= c.underbustIn,
      marginIn: m.underbustIn - c.underbustIn,
    },
    {
      key: 'hip',
      label: 'Hip',
      threshold: `≤ ${inchStr(c.hipIn)}`,
      value: inchStr(m.hipIn),
      meets: m.hipIn <= c.hipIn,
      marginIn: m.hipIn - c.hipIn,
    },
    {
      key: 'cup',
      label: 'Cup',
      threshold: `≤ ${cupLetter(c.cupIndexMax)}`,
      value: braSize.cup,
      meets: braSize.cupIndex <= c.cupIndexMax,
      marginIn: braSize.cupIndex - c.cupIndexMax,
      note: 'One inch of bust−band per letter',
    },
  ]

  const frameMetCount = frame.filter((f) => f.meets).length
  const isPetiteFrame = frameMetCount === frame.length
  const isPetiteHeight = m.heightIn <= PETITE_HEIGHT_MAX_IN
  const unmet = frame.filter((f) => !f.meets).map((f) => f.label.toLowerCase())

  // Deliberately says nothing about which garments a body "should" be sold.
  // Petite lines fit plenty of bodies that fall outside these thresholds, and
  // the classification is a description of the frame, not a shopping verdict.
  let summary: string
  if (isPetiteFrame) {
    summary = `Petite frame at ${describeHeight(m.heightIn)} — petite by girth, not by height.`
  } else if (frameMetCount >= 2) {
    summary = `Partially petite-framed at ${describeHeight(m.heightIn)} — ${frameMetCount} of ${frame.length} criteria met, falling outside on ${unmet.join(' and ')}.`
  } else {
    summary = `Outside the petite frame criteria at ${describeHeight(m.heightIn)} — ${frameMetCount} of ${frame.length} met.`
  }

  return {
    frame,
    frameMetCount,
    isPetiteFrame,
    isPartialPetiteFrame: frameMetCount > 0 && !isPetiteFrame,
    isPetiteHeight,
    heightMarginIn: m.heightIn - PETITE_HEIGHT_MAX_IN,
    summary,
  }
}

export function describeHeight(heightIn: number): string {
  const feet = Math.floor(heightIn / 12)
  const inches = heightIn % 12
  const shown = Number.isInteger(inches) ? String(inches) : inches.toFixed(1)
  return `${feet}'${shown}"`
}
