/*
 * The contract between the TypeScript engines and the Python agent.
 *
 * The engines stay the single source of truth for every fit number (see
 * docs/miss-minus-phase-0-plan.md §2). This file only describes the wire shape
 * and validates what arrives; it must never compute or adjust a fit figure.
 *
 * Kept in step by hand with agent/tools/engine.py. The golden tests in
 * src/engine/__tests__/golden.test.ts and agent/tests/test_engine_contract.py
 * run the same cases on both sides, so a drift here fails there.
 */

import type { BandFit, BreastShape, Measurements, RiseClass, RootWidth } from '../src/engine/types.js'

export type Category = 'bra' | 'bottoms' | 'both'

export interface EngineRequest {
  measurements: Measurements
  /** Limit the answer to one brand, by `id`. Omitted means score every brand. */
  brandId?: string
  /**
   * Score only this one of the brand's styles, by its exact `name`. Needs
   * `brandId`. Without it the engine represents a brand by its best-scoring
   * style, so a question about PacSun's Kaia could be answered with the
   * numbers of a different PacSun jean.
   */
  styleName?: string
  /** Brands the wearer has said fit them. Boosts their score, never invents one. */
  trustedIds?: string[]
  category?: Category
}

/** A size row as the engine used it, carried so the agent can cite numbers. */
export interface CitedSizeRow {
  label: string
  waistIn: number
  hipIn: number
  frontRiseIn: number
}

export interface CitedBrand {
  id: string
  name: string
  confidence: string
  sourceNote?: string
  source?: string
  url?: string
}

const BREAST_SHAPES: BreastShape[] = ['shallow', 'average', 'full-on-top', 'full-on-bottom']
const ROOT_WIDTHS: RootWidth[] = ['narrow', 'average', 'wide']
const FOOTPRINTS = ['small', 'medium', 'large'] as const
const BAND_FITS: BandFit[] = ['snug', 'standard', 'relaxed']
const RISE_CLASSES: RiseClass[] = ['low', 'mid', 'high', 'any']
const CATEGORIES: Category[] = ['bra', 'bottoms', 'both']

/** Required numeric fields, with the plausible range each must sit inside. */
const REQUIRED_NUMBERS: Array<[keyof Measurements, number, number]> = [
  ['heightIn', 36, 96],
  ['underbustIn', 18, 60],
  ['bustIn', 20, 70],
  // Bounds here are deliberately wide: checkWaist owns the real rule.
  ['waistIn', 1, 400],
  ['hipIn', 20, 80],
  ['inseamIn', 18, 45],
]

const OPTIONAL_NUMBERS: Array<[keyof Measurements, number, number]> = [
  ['waistToFloorIn', 24, 60],
  ['armscyeIn', 10, 30],
  ['upperArmIn', 6, 25],
]

/**
 * A validation failure the agent may need to ask the wearer about.
 *
 * `code` exists so the agent can tell "this is centimetres" from "this number
 * is wrong in either unit" and ask the right single question, rather than
 * reflecting a raw message back at someone.
 */
export class ValidationError extends Error {
  constructor(
    message: string,
    readonly code: string = 'invalid',
    readonly detail: Record<string, unknown> = {},
  ) {
    super(message)
  }
}

/**
 * The widest waist minus. is built for, in inches.
 *
 * This is a SCOPE limit, not a judgement and not a plausibility claim: a 34"
 * waist is a real waist, it is simply outside the frame this tool has brand data
 * and proportion blocks for. Copy built on this must say so in those terms.
 */
export const WAIST_MAX_IN = 30
export const WAIST_MIN_IN = 18

const CM_PER_IN = 2.54

/**
 * Checks the waist, and distinguishes centimetres from a wrong number.
 *
 * Anything above WAIST_MAX_IN cannot be inches we serve. It may still be a
 * perfectly good centimetre figure: 46-76 cm is 18-30 inches. Between those two
 * readings is a dead zone — 31 to 45 is above the inch ceiling and below the
 * centimetre floor — and the honest answer there is to ask, because the value is
 * wrong in both units.
 */
export function checkWaist(waistIn: number): void {
  if (waistIn >= WAIST_MIN_IN && waistIn <= WAIST_MAX_IN) return

  const asInches = waistIn / CM_PER_IN
  if (asInches >= WAIST_MIN_IN && asInches <= WAIST_MAX_IN) {
    throw new ValidationError(
      `a waist of ${waistIn} looks like centimetres; that is ${asInches.toFixed(1)} inches`,
      'waist_looks_like_cm',
      { given: waistIn, asInches: Number(asInches.toFixed(1)), unit: 'cm' },
    )
  }

  throw new ValidationError(
    `a waist of ${waistIn} does not read as inches or centimetres: ` +
      `${WAIST_MAX_IN}" is the widest waist minus. covers, and ${waistIn} cm would be ` +
      `${asInches.toFixed(1)}"`,
    'waist_unclear',
    {
      given: waistIn,
      maxInches: WAIST_MAX_IN,
      minInches: WAIST_MIN_IN,
      asInchesIfCm: Number(asInches.toFixed(1)),
    },
  )
}

function assertEnum<T extends string>(value: unknown, allowed: readonly T[], field: string): T {
  if (typeof value !== 'string' || !(allowed as readonly string[]).includes(value)) {
    throw new ValidationError(`${field} must be one of: ${allowed.join(', ')}`)
  }
  return value as T
}

/**
 * Validates an incoming request into `Measurements`.
 *
 * Range checks exist to catch a unit mix-up — centimetres sent as inches — not
 * to judge a body. A real measurement outside these bounds is a bug in the
 * caller, and failing loudly beats returning a confident wrong size.
 *
 * They only catch a mix-up where the two ranges do not overlap. `heightIn` is
 * the reliable sentinel: 36–96 inches is 91–244 cm, so any plausible cm height
 * is rejected. A waist cannot be checked this way, since 64 cm is also a
 * plausible 64" waist. Treat these as a guard against a wholesale unit error,
 * not as proof that a single field is in inches.
 */
export function parseRequest(body: unknown): Required<Pick<EngineRequest, 'measurements' | 'category' | 'trustedIds'>> &
  Pick<EngineRequest, 'brandId' | 'styleName'> {
  if (typeof body !== 'object' || body === null) throw new ValidationError('body must be a JSON object')
  const raw = body as Record<string, unknown>

  if (typeof raw.measurements !== 'object' || raw.measurements === null) {
    throw new ValidationError('measurements is required')
  }
  const m = raw.measurements as Record<string, unknown>
  const out: Record<string, unknown> = {}

  for (const [field, min, max] of REQUIRED_NUMBERS) {
    const v = m[field]
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      throw new ValidationError(`measurements.${field} is required and must be a number`)
    }
    if (v < min || v > max) {
      throw new ValidationError(`measurements.${field} = ${v} is outside ${min}–${max} inches; is it centimetres?`)
    }
    out[field] = v
  }

  for (const [field, min, max] of OPTIONAL_NUMBERS) {
    const v = m[field]
    if (v === undefined || v === null) continue
    if (typeof v !== 'number' || !Number.isFinite(v)) throw new ValidationError(`measurements.${field} must be a number`)
    if (v < min || v > max) throw new ValidationError(`measurements.${field} = ${v} is outside ${min}–${max} inches`)
    out[field] = v
  }

  if (m.breastShape != null) out.breastShape = assertEnum(m.breastShape, BREAST_SHAPES, 'measurements.breastShape')
  if (m.rootWidth != null) out.rootWidth = assertEnum(m.rootWidth, ROOT_WIDTHS, 'measurements.rootWidth')
  if (m.breastFootprint != null) {
    out.breastFootprint = assertEnum(m.breastFootprint, FOOTPRINTS, 'measurements.breastFootprint')
  }
  if (m.bandFit != null) out.bandFit = assertEnum(m.bandFit, BAND_FITS, 'measurements.bandFit')
  if (m.risePreference != null) {
    out.risePreference = assertEnum(m.risePreference, RISE_CLASSES, 'measurements.risePreference')
  }

  checkWaist((out as { waistIn: number }).waistIn)

  // The bust cannot sit below the rib cage it is measured over. Catching this
  // here keeps a transposed pair out of the cup maths.
  const { bustIn, underbustIn } = out as { bustIn: number; underbustIn: number }
  if (bustIn < underbustIn) {
    throw new ValidationError(
      `bustIn (${bustIn}) is below underbustIn (${underbustIn}); these are probably swapped`,
    )
  }

  let trustedIds: string[] = []
  if (raw.trustedIds != null) {
    if (!Array.isArray(raw.trustedIds) || raw.trustedIds.some((x) => typeof x !== 'string')) {
      throw new ValidationError('trustedIds must be an array of strings')
    }
    trustedIds = raw.trustedIds as string[]
  }

  let brandId: string | undefined
  if (raw.brandId != null) {
    if (typeof raw.brandId !== 'string') throw new ValidationError('brandId must be a string')
    brandId = raw.brandId
  }

  let styleName: string | undefined
  if (raw.styleName != null) {
    if (typeof raw.styleName !== 'string' || !raw.styleName.trim()) {
      throw new ValidationError('styleName must be a non-empty string')
    }
    if (!brandId) throw new ValidationError('styleName needs a brandId')
    styleName = raw.styleName
  }

  const category = raw.category == null ? 'both' : assertEnum(raw.category, CATEGORIES, 'category')

  return { measurements: out as unknown as Measurements, trustedIds, brandId, styleName, category }
}
