// Core domain types.
//
// Everything in the engine works in inches. The UI converts at the edges.

export type BreastShape = 'shallow' | 'average' | 'full-on-top' | 'full-on-bottom'
export type RootWidth = 'narrow' | 'average' | 'wide'

/**
 * How much a stored number can be trusted.
 *
 *  - `verified`  transcribed from the brand's or agency's own published table
 *  - `sourced`   from a secondary source (fit blog, review aggregator, press)
 *  - `estimated` a working approximation, not from any source
 */
export type Confidence = 'verified' | 'sourced' | 'estimated'

export interface Measurements {
  heightIn: number
  /** Snug rib cage measurement, directly under the bust. Drives band size. */
  underbustIn: number
  /** Fullest point of the bust, standing, unpadded bra. */
  bustIn: number
  /** Natural waist — the narrowest point, roughly at the navel or just above. */
  waistIn: number
  /** Fullest point of the hip/seat. */
  hipIn: number
  /** Inside leg, crotch to floor, barefoot. */
  inseamIn: number
  /** Optional: natural waist to floor, barefoot. Makes rise matching exact. */
  waistToFloorIn?: number
  /** Optional shape hints — standard bra-fitting vocabulary. */
  breastShape?: BreastShape
  rootWidth?: RootWidth
  /**
   * Footprint: how much chest-wall area the breast covers, independent of how
   * far it projects. art class grades this explicitly as S/M/L alongside the
   * band and cup, which is the only mainstream range that does. A shallow
   * projection on a large footprint is the case that band-and-cup alone cannot
   * express — the volume says AA, the area says the cup is too small.
   */
  breastFootprint?: 'small' | 'medium' | 'large'
  /**
   * How tight you wear the band. Bands stretch and hook down, so a 30 covers
   * roughly a 28" to 32" rib cage — which band you buy inside that range is a
   * preference, not a correctness question. Shifts the starting size along the
   * sister family without changing the volume.
   */
  bandFit?: BandFit
  /** Armpit/shoulder ring circumference. Drives armhole fit on tops. */
  armscyeIn?: number
  /** Upper arm circumference at the widest point. Drives sleeve fit. */
  upperArmIn?: number
  /**
   * Which rise class you actually want to wear. `any` scores each garment
   * against the class it is closest to, so a coherent low-rise jean is judged
   * as a low rise rather than as a failed high rise.
   */
  risePreference?: RiseClass
}

export type RiseClass = 'low' | 'mid' | 'high' | 'any'
export type BandFit = 'snug' | 'standard' | 'relaxed'

export interface Stat {
  mean: number
  sd: number
}

/** One computed proportion, with its position relative to the population. */
export interface Ratio {
  key: string
  label: string
  value: number
  /** Formatted for display, e.g. `0.44` or `9.5"`. */
  display: string
  unit: string
  population: Stat
  /** Standard deviations from the population mean. */
  z: number
  /** Plain-language reading of the z-score. */
  reading: string
}

export type BlockVerdict = 'fits' | 'partial' | 'misses'

export interface BlockAssessment {
  blockId: string
  label: string
  verdict: BlockVerdict
  /** Dimensions where this block matches the body. */
  matches: string[]
  /** Dimensions where it does not, with the size of the miss. */
  mismatches: string[]
}

export type VerticalArchetype = 'long-leg-short-torso' | 'balanced' | 'short-leg-long-torso'
export type CurveArchetype = 'straight' | 'moderate' | 'curvy'

export interface ProportionProfile {
  measurements: Measurements
  ratios: Ratio[]
  /** Crotch to natural waist. This is the rise a garment needs to reach your waist. */
  crotchToWaistIn: number
  /** What crotch-to-waist would be at your height on population-average proportions. */
  crotchToWaistExpectedIn: number
  /** Yours minus expected. Negative = shorter torso than your height predicts. */
  crotchToWaistDeviationIn: number
  waistToFloorIn: number
  /** True when waist-to-floor was estimated rather than measured. */
  waistToFloorEstimated: boolean
  hipDropIn: number
  bustSpanIn: number
  vertical: VerticalArchetype
  curve: CurveArchetype
  blocks: BlockAssessment[]
  /** True when no single industry block covers this body. The thesis, computed. */
  stranded: boolean
  headline: string
}

// ---------------------------------------------------------------------------
// Bras

export type CupLetter = string

export interface BraSize {
  band: number
  cupIndex: number
  cup: CupLetter
  label: string
}

/**
 * A third sizing axis some ranges carry alongside band and cup: how much chest
 * wall the cup covers, at the same printed band and cup.
 *
 * art class is the reference case. It prints only up to an A, but its
 * Small / Medium / Large tiers move the effective coverage a letter either way,
 * so a 32A Small wears like a 32AA and a 32A Large carries noticeably more area
 * than a standard 32A. That makes the printed cup a poor description of what
 * the garment actually does.
 */
export interface VolumeTier {
  id: string
  label: string
  /** Effective coverage shift against the printed cup, in letters. */
  cupOffset: number
  footprint: 'small' | 'medium' | 'large'
  note: string
}

/**
 * One row of a brand's published measurement-to-size table.
 *
 * The most accurate form of brand data there is: rather than inferring a size
 * from a formula, the brand states which body measurements each size is for.
 * Where one exists it overrides every derived rule, and it can also show that a
 * brand does not go small or large enough for a given body — which a formula
 * can never do, because a formula always returns an answer.
 */
export interface BraSizeTableRow {
  label: string
  band: number
  underbustIn: number
  /** The brand's own over-bust figure for this size. */
  overbustIn: number
}

export interface BraBrand {
  id: string
  name: string
  url: string
  bandRange: [number, number]
  /** Inclusive cup-index range. 0 = AA, 1 = A, 2 = B, 3 = C, 4 = D, 5 = DD… */
  cupRange: [number, number]
  /** Positive = band runs loose, so you may size down. Inches. */
  bandRunsIn: number
  /** Positive = cups run large in volume. Cup steps. */
  cupRunsSteps: number
  wireWidth: RootWidth
  goreHeight: 'low' | 'medium' | 'high'
  suitsShapes: BreastShape[]
  /** Does the brand grade footprint separately from volume? Almost none do. */
  gradesFootprint?: boolean
  /** The coverage tiers offered at each printed band and cup, if any. */
  volumeTiers?: VolumeTier[]
  /**
   * The brand's published measurement-to-size table, where it has one. Matched
   * against directly instead of running any derived sizing rule.
   */
  sizeTable?: BraSizeTableRow[]
  /**
   * The brand advises wide-set wearers to take the sister size up in band and
   * down in cup, closing the centre gap rather than pushing the breasts
   * together. Surfaced as advice, never used to override the table.
   */
  wideSetSisterUp?: boolean
  /**
   * True when only part of the range carries tiers, so plain band-and-cup
   * pairings are sold alongside them. Hanes grades coverage on its teen t-shirt
   * bra but not on its womenswear, so both kinds of pairing are real there.
   */
  tiersOptional?: boolean
  /** Free-text notes shown with the recommendation. */
  notes: string[]
  petiteRelevance: string
  confidence: Confidence
  /** What was actually confirmed, and what is still a guess. */
  sourceNote: string
  source: string
}

export interface BraMatch {
  brand: BraBrand
  /** The size to try at this brand, after brand-specific correction. */
  size: BraSize
  /** The coverage tier to ask for, when the brand sells them. */
  tier?: VolumeTier
  /** The wearer marked this brand as one that fits them. */
  trusted: boolean
  score: number
  /** One short line for the card. No dashes, no clauses. */
  note: string
  reasons: string[]
  cautions: string[]
  available: boolean
}

export interface BraResult {
  /** Modern method: band from the rib cage, cup from bust − band. */
  recommended: BraSize
  /** The legacy "+4" method most department stores still use. */
  legacy: BraSize
  sisterSizes: BraSize[]
  matches: BraMatch[]
  notes: string[]
}

// ---------------------------------------------------------------------------
// Bottoms

export type SizeSystem = 'denim-numeric' | 'alpha-numeric'

/** Short, regular, long: the same size cut to three inseams. */
export type LengthLetter = 'S' | 'R' | 'L'

export interface GarmentStyle {
  name: string
  frontRiseIn: number
  inseamOptions: number[]
  /**
   * Which inseam is which named length, where the source says.
   *
   * The engine never reads this — it picks among `inseamOptions` as before. It
   * exists so the agent can say "the long is a 33-inch inseam" when a shopper
   * asks about 000L, and so a 29-inch pick on a short leg is printed 000S rather
   * than as the 000R the label list holds. Left out wherever a length is not
   * stated, rather than inferred from the order of the inseams.
   */
  lengths?: Partial<Record<LengthLetter, number>>
  /**
   * Where `frontRiseIn` was measured, and how much the rise climbs per size
   * step above it. Without this the style's rise applies to every size, which
   * is fine for one measured garment and wrong across a range: Aeropostale's
   * Super Low-Rise is 6" at 000 and listed at 7.75" at size 6.
   */
  riseGrade?: { fromLabel: string; perSizeIn: number }
  confidence: Confidence
  note?: string
}

export interface BottomBrand {
  id: string
  name: string
  url: string
  sizeSystem: SizeSystem
  sizeLabels: string[]
  /** One measured size; the rest of the chart is graded off it. */
  anchor: {
    label: string
    waistIn: number
    hipIn: number
    /** Front rise: waistband seam to crotch seam, measured flat up the front. */
    frontRiseIn: number
  }
  /** Per-size-step grade. */
  grade: { waistIn: number; hipIn: number; frontRiseIn: number }
  /** Inseam lengths the brand actually sells. */
  inseamOptions: number[]
  /**
   * Real per-style garment specs, where any were found.
   *
   * Rise is a *style* property, not a brand property — a brand-level rise is an
   * average that describes no actual garment. When styles are present they are
   * scored individually and the brand's score comes from its best one.
   */
  styles?: GarmentStyle[]
  /** Does the brand run a dedicated petite line/short inseam? */
  petiteLine: boolean
  /** Inches of give in the waistband from stretch fabric. */
  stretchIn: number
  /**
   * The sizes the brand publishes **body measurements** for on its size chart.
   *
   * This is not the list of sizes it sells. Brands routinely stock sizes their
   * chart never lists — Aeropostale sells a 000 on essentially every jean and
   * PacSun sells a 22, while neither appears on the published chart. Treating a
   * missing chart row as a missing size wrongly rules out sizes that are on the
   * shelf.
   *
   * All of `sizeLabels` is stocked. Anything outside `publishedLabels` just has
   * a graded estimate for its waist and hip rather than a published figure.
   */
  publishedLabels?: string[]
  fitNotes: string[]
  confidence: Confidence
  sourceNote: string
  source: string
}

export interface SizeRow {
  label: string
  waistIn: number
  hipIn: number
  frontRiseIn: number
}

export interface BottomMatch {
  brand: BottomBrand
  size: SizeRow
  /** Which named style produced this score, when the brand has real style specs. */
  style?: GarmentStyle
  /**
   * The brand stocks this size, but its chart publishes no waist and hip for
   * it, so those two numbers are graded estimates. Says nothing about whether
   * the size exists.
   */
  chartEstimated: boolean
  /** The wearer marked this brand as one that fits them. */
  trusted: boolean
  score: number
  /**
   * The front rise the engine scored on: the style's, graded to this size where
   * the style grades, else the brand chart's.
   */
  frontRiseIn: number
  /**
   * The chart's waist-to-hip drop minus yours. Positive = drafted for a curvier
   * drop than you have. A fact about the chart, not yet a prediction.
   */
  dropMismatchIn: number
  /**
   * Positive = waistband gaps at the back when the hip fits. Inches. The drop
   * mismatch, scaled by how far above the hip this waistband sits: all of it at
   * a true high rise, none at the low-rise line and below.
   */
  waistGapIn: number
  /** Which rise class this garment reads as on this body. */
  riseClass: Exclude<RiseClass, 'any'>
  /** Positive = taller than the target for that rise class. Inches. */
  riseExcessIn: number
  /** Where the waistband lands on the body, in plain language. */
  riseSits: string
  bestInseam: number
  /** Inches that would need to come off the hem. */
  hemIn: number
  /** One short line for the card. No dashes, no clauses. */
  note: string
  reasons: string[]
  cautions: string[]
}

export interface BottomsResult {
  /** Front rise that reaches your natural waist. */
  trueHighRiseIn: number
  /** Front rise that sits mid-torso on you. */
  midRiseIn: number
  /** Front rise that sits just above the hip on you. */
  lowRiseIn: number
  targetInseamIn: number
  matches: BottomMatch[]
  notes: string[]
}
