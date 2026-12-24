import type { Confidence, Stat } from './types.js'

export interface SourcedStat extends Stat {
  confidence: Confidence
  source: string
  note: string
}

/**
 * Population reference for US adult women.
 *
 * Two datasets, used for different things:
 *
 *  - **ANSUR II** (2012 US Army personnel, n = 1,986–3,922 women, ages 17–58)
 *    is the only large public survey that measures **crotch height**, so every
 *    vertical *proportion* comes from it. Caveat: a serving-military sample is
 *    leaner and fitter than the general population, so its girths run small.
 *  - **NHANES** (CDC, 2021–2023, women 20+) is population-representative, so
 *    every *girth* comes from it.
 *
 * Mixing them is deliberate and is the honest option: neither source alone has
 * both. It does mean the ratios and the girths come from different populations,
 * which is noted on any figure that depends on both.
 */
export const POPULATION = {
  source: 'ANSUR II (proportions) + NHANES 2021–2023 (girths)',

  /** Stature. */
  heightIn: {
    mean: 63.5,
    sd: 2.8,
    confidence: 'verified',
    source: 'CDC NHANES 2021–2023, women 20+',
    note: 'ANSUR II gives 64.1" for its military sample; NHANES is the population-representative figure.',
  } satisfies SourcedStat,

  /**
   * Crotch height ÷ stature — the leg's share of total height, and the single
   * most useful vertical-proportion number.
   *
   * ANSUR II female: crotch height 78.23 cm (30.80"), stature 162.9 cm (64.13").
   * 78.23 / 162.9 = 0.480.
   *
   * The SD is estimated, not published: the SD of a ratio cannot be derived
   * from the two marginal SDs without their correlation, which is not in the
   * public summary. 0.019 is a working value.
   */
  legRatio: {
    mean: 0.48,
    sd: 0.019,
    confidence: 'sourced',
    source: 'ANSUR II female summary statistics',
    note: 'Mean is computed from published ANSUR II means. SD is estimated — ratio SDs need the correlation, which is not published.',
  } satisfies SourcedStat,

  /**
   * Natural-waist height ÷ stature.
   *
   * ESTIMATED. Neither ANSUR II's public summary nor NHANES publishes waist
   * height at the natural indentation. This is the weakest number in the engine
   * and it drives every rise calculation, which is why measuring waist-to-floor
   * matters more than any other optional input.
   */
  waistToFloorRatio: {
    mean: 0.62,
    sd: 0.015,
    confidence: 'estimated',
    source: 'Patternmaking convention',
    note: 'No public survey figure found. Measure waist-to-floor and this stops being used at all.',
  } satisfies SourcedStat,

  /** Waist circumference at the natural indentation. */
  waistIn: {
    mean: 38.5,
    sd: 6.0,
    confidence: 'verified',
    source: 'CDC NHANES 2021–2023, women 20+',
    note: 'ANSUR II gives 37.05" (94.1 cm) for its military sample. SD estimated from ANSUR II\'s 11.2 cm.',
  } satisfies SourcedStat,

  /** Waist ÷ hip. */
  waistHipRatio: {
    mean: 0.8,
    sd: 0.07,
    confidence: 'estimated',
    source: 'Derived',
    note: 'Derived from NHANES waist against a hip figure that is not published in the same cycle. Treat as approximate.',
  } satisfies SourcedStat,

  /** Hip − waist, inches. Drives waistband gap. */
  hipDrop: {
    mean: 9.5,
    sd: 2.5,
    confidence: 'estimated',
    source: 'Brand size charts',
    note: 'Back-computed from graded charts: Aeropostale grades a 23.5–24.5" waist to a 33.5–34.5" hip (~10" drop) and holds roughly that drop up the range.',
  } satisfies SourcedStat,

  /** Bust − underbust, inches. One inch per cup letter. */
  bustSpan: {
    mean: 5.0,
    sd: 1.6,
    confidence: 'estimated',
    source: 'Retail size distribution',
    note: 'No anthropometric source. Approximated from the commonly cited average US bra size (34DD-ish), which is itself sales data, not measurement data.',
  } satisfies SourcedStat,
}

export interface SizingBlock {
  id: string
  label: string
  short: string
  heightIn: [number, number]
  inseamIn: [number, number]
  highRiseIn: [number, number]
  hipDropIn: [number, number]
  confidence: Confidence
  note: string
  source: string
}

/**
 * The blocks US womenswear is drafted from.
 *
 * Height and inseam ranges are now anchored to brands' own published statements
 * rather than to convention: Madewell defines petite as heights 5'3" and under
 * with inseams 29" and under; Ann Taylor as 5'4" and under with a ~28.5" petite
 * inseam against 31" regular; Abercrombie grades five lengths two inches apart.
 * Rise ranges come from real published garment specs where one was found.
 */
export const SIZING_BLOCKS: SizingBlock[] = [
  {
    id: 'petite',
    label: 'Petite block',
    // The chart label. This is the industry's petite, a height band; the frame
    // minus defines is on the girth chart, as "minus's petite frame".
    short: 'Industry petite',
    heightIn: [58, 64],
    inseamIn: [24, 29],
    highRiseIn: [9.75, 10.75],
    hipDropIn: [9, 10.5],
    confidence: 'sourced',
    note: 'Madewell: petite = heights 5\'3" and under, inseams 29" and under, standard fit with a 2" shorter inseam. Ann Taylor: 5\'4" and under, ~28.5" petite inseam vs 31" regular. Real published rises: Madewell Petite Perfect Vintage 10", Petite Wide-Leg 9.75", J.Crew petite slim wide 10.75".',
    source: 'madewell.com, anntaylor.com, jcrew.com product specs',
  },
  {
    id: 'misses',
    label: 'Standard / misses block',
    short: 'Standard',
    heightIn: [64, 68],
    inseamIn: [30, 33],
    highRiseIn: [10.5, 12],
    hipDropIn: [9, 10.5],
    confidence: 'sourced',
    note: 'Ann Taylor regular pants inseam 31". Abercrombie describes regular as 30–32" inseam, suited to 5\'7" and taller.',
    source: 'anntaylor.com, abercrombie.com length guidance',
  },
  {
    id: 'tall',
    label: 'Tall block',
    short: 'Tall',
    heightIn: [68, 74],
    inseamIn: [34, 37],
    highRiseIn: [11.5, 13],
    hipDropIn: [9, 10.5],
    confidence: 'estimated',
    note: 'Lengthened everywhere, usually without re-proportioning the torso. Least-sourced of the three.',
    source: 'Convention',
  },
]

/**
 * Inches to add to vertical crotch-to-waist to get the garment front rise that
 * lands at the natural waist.
 *
 * Front rise is measured flat down the centre front of the garment, which
 * follows the body's contour, while crotch-to-waist is a straight vertical
 * difference between two heights. The garment measurement is therefore the
 * longer of the two — an earlier version of this engine subtracted an inch of
 * "ease" and had the sign backwards, which pushed every brand's rise into
 * "too tall".
 *
 * Calibrated against the two real published petite specs found:
 *   Madewell Petite Perfect Vintage  10.00" rise, drafted for ≤ 63" height
 *                                    → 0.140 × 63 = 8.82" ⇒ allowance 1.18"
 *   J.Crew Petite slim wide          10.75" rise, drafted for ≤ 64" height
 *                                    → 0.140 × 64 = 8.96" ⇒ allowance 1.79"
 *
 * 1.5" splits them. This is the number to re-fit first as more real garment
 * specs are collected — it moves every rise verdict.
 */
export const RISE_CONTOUR_ALLOWANCE_IN = 1.5

/** Mid-rise as a fraction of a true high rise, from typical 9–10" vs 11–12" specs. */
export const MID_RISE_FRACTION = 0.85

/**
 * Low rise as a fraction of a true high rise.
 *
 * Calibrated against a verified fit record: an Aeropostale 000 super low-rise
 * jean with a measured 6" front rise, worn by someone whose estimated true high
 * rise is 10.5". 6 / 10.5 = 0.57. Typical published specs put low rise at 7–8"
 * against an 11–12" high rise, i.e. 0.62–0.67.
 *
 * 0.60 splits the two. The single fit record is the better evidence of the two
 * but rests on an *estimated* crotch-to-waist, so it is not decisive on its own.
 */
export const LOW_RISE_FRACTION = 0.6

export interface GirthBlock {
  id: string
  label: string
  short: string
  waistIn: [number, number]
  bustIn: [number, number]
  confidence: Confidence
  note: string
}

/**
 * The same three-block idea on the axes that actually decide petite fit.
 *
 * Height and inseam say nothing about girth, which is the whole argument this
 * product makes — so a body can sit comfortably inside a vertical block and
 * outside every girth one. These ranges are assembled from the charts already
 * in the dataset rather than from any published spec:
 *
 *   minus's petite frame
 *                 the product's own criteria: waist ≤ 26", rib ≤ 32" with a
 *                 B cup or under, which puts the bust at roughly 34" and below.
 *                 Named for minus. on purpose: the industry's "petite" is a
 *                 height band, and this one is not.
 *   Junior / teen Aeropostale sizes 00–8 (23.5"–28.5" waist) and the teen bra
 *                 bands art class and Hanes grade, roughly a 30"–37" bust.
 *   Misses        Aeropostale sizes 4–18 (26.5"–36" waist) against the 34–40
 *                 bands mainstream bra ranges are built around.
 *
 * Estimated, and the softest data in the project. The lower bounds especially
 * are drawn for the plot rather than measured.
 */
export const GIRTH_BLOCKS: GirthBlock[] = [
  {
    id: 'petite-frame',
    label: "minus's petite frame",
    short: "minus's petite frame",
    waistIn: [19, 26],
    bustIn: [27, 34],
    confidence: 'estimated',
    note: 'From this product\'s own frame criteria, not from any brand.',
  },
  {
    id: 'junior',
    label: 'Junior and teen ranges',
    short: 'Junior / teen',
    waistIn: [23.5, 28.5],
    bustIn: [30, 37],
    confidence: 'estimated',
    note: 'Aeropostale sizes 00–8 and the teen bra bands art class and Hanes grade.',
  },
  {
    id: 'misses',
    label: 'Standard / misses block',
    short: 'Standard',
    waistIn: [26.5, 36],
    bustIn: [34, 44],
    confidence: 'estimated',
    note: 'Aeropostale sizes 4–18 against the 34–40 bands mainstream bra ranges centre on.',
  },
]

export const DATA_DISCLAIMER =
  'Brand size ranges, inseams and rises are transcribed from published charts and product specs where a source was found, and estimated where none was. Every figure carries its confidence level. Population proportions come from ANSUR II (a military sample) and girths from NHANES — two different populations, combined because neither has both.'

export const CONFIDENCE_COPY: Record<Confidence, string> = {
  verified: 'From the published chart',
  sourced: 'From a secondary source',
  estimated: 'Estimated — no source',
}
