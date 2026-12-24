import { LOW_RISE_FRACTION, MID_RISE_FRACTION, RISE_CONTOUR_ALLOWANCE_IN } from './reference.js'
import type {
  BottomBrand,
  BottomMatch,
  BottomsResult,
  GarmentStyle,
  ProportionProfile,
  RiseClass,
  SizeRow,
} from './types.js'

type ConcreteRise = Exclude<RiseClass, 'any'>

/**
 * Expand a brand into a full size chart from its anchor size plus a grade rule.
 *
 * Real charts are built exactly this way — one drafted sample size, graded up
 * and down. Doing the same here keeps the seed data small and honest: a graded
 * chart is visibly an approximation, where a table of hand-typed numbers would
 * look authoritative without being any more accurate.
 */
export function buildChart(brand: BottomBrand): SizeRow[] {
  const anchorIndex = brand.sizeLabels.indexOf(brand.anchor.label)
  if (anchorIndex < 0) throw new Error(`${brand.id}: anchor size ${brand.anchor.label} is not in sizeLabels`)

  return brand.sizeLabels.map((label, i) => {
    const steps = i - anchorIndex
    return {
      label,
      waistIn: brand.anchor.waistIn + steps * brand.grade.waistIn,
      hipIn: brand.anchor.hipIn + steps * brand.grade.hipIn,
      frontRiseIn: brand.anchor.frontRiseIn + steps * brand.grade.frontRiseIn,
    }
  })
}

/**
 * The garment front rise that reaches your natural waist.
 *
 * Front rise is measured flat down the centre front of the garment, following
 * the body's contour; crotch-to-waist is a straight vertical difference between
 * two heights. The garment number is the longer one, so the allowance is added,
 * not subtracted. See RISE_CONTOUR_ALLOWANCE_IN for the calibration.
 */
export function trueHighRise(profile: ProportionProfile): number {
  return profile.crotchToWaistIn + RISE_CONTOUR_ALLOWANCE_IN
}

export function midRise(profile: ProportionProfile): number {
  return trueHighRise(profile) * MID_RISE_FRACTION
}

export function lowRise(profile: ProportionProfile): number {
  return trueHighRise(profile) * LOW_RISE_FRACTION
}

export function riseTargets(profile: ProportionProfile): Record<ConcreteRise, number> {
  const high = trueHighRise(profile)
  return { high, mid: high * MID_RISE_FRACTION, low: high * LOW_RISE_FRACTION }
}

const RISE_SITS: Record<ConcreteRise, string> = {
  high: 'at your natural waist',
  mid: 'between your waist and hip',
  low: 'just above your hip',
}

/**
 * Judge a rise against the class it is closest to, not against "high" always.
 *
 * A verified fit record broke the earlier model: a 6" front rise scored as 4.5"
 * "too short" while being the only jean the wearer owns and a perfect fit. A
 * low rise is not a failed high rise — it is a different garment, and the
 * question is whether it sits where a low rise is meant to sit on *this* body.
 */
function judgeRise(
  frontRiseIn: number,
  profile: ProportionProfile,
): { riseClass: ConcreteRise; excess: number; sits: string } {
  const targets = riseTargets(profile)
  const preference = profile.measurements.risePreference ?? 'any'
  const classes: ConcreteRise[] = preference === 'any' ? ['low', 'mid', 'high'] : [preference]
  const best = classes.reduce((a, b) =>
    Math.abs(frontRiseIn - targets[a]) <= Math.abs(frontRiseIn - targets[b]) ? a : b,
  )
  return { riseClass: best, excess: frontRiseIn - targets[best], sits: RISE_SITS[best] }
}

/**
 * A style's front rise at a given size.
 *
 * Ungraded unless the style says where its rise was measured and how it
 * grades; then each size step above that one adds `perSizeIn`.
 */
export function styleRiseAt(brand: BottomBrand, style: GarmentStyle, label: string): number {
  if (!style.riseGrade) return style.frontRiseIn
  const from = brand.sizeLabels.indexOf(style.riseGrade.fromLabel)
  if (from < 0) {
    throw new Error(`${brand.id} / ${style.name}: riseGrade.fromLabel ${style.riseGrade.fromLabel} is not in sizeLabels`)
  }
  const at = brand.sizeLabels.indexOf(label)
  if (at < 0) throw new Error(`${brand.id}: size ${label} is not in sizeLabels`)
  return style.frontRiseIn + (at - from) * style.riseGrade.perSizeIn
}

/**
 * How much of your waist-to-hip drop still lies between this waistband and
 * your hip, 0 to 1.
 *
 * The gap rule compares the chart's waist-to-hip drop with yours, and that is
 * the right comparison only for a band at the natural waist. A lower band sits
 * where the body is already wider than the waist, so less of the drop lies
 * below it, and a chart drafted for a curvier drop has less room to gap.
 *
 * Verified fit records broke the unscaled rule. Aeropostale's 000 is charted
 * with 2" more drop than its wearer has, yet its 6" super low rise shows no gap
 * at all. PacSun's 22 is charted with 2.5" more, and the 7" Kaia fits her well,
 * because a low-rise band rests at the high hip.
 *
 * Linear between your two rise targets: 1 at a true high rise and above, 0 at
 * the low-rise line and below, where the band sits at the hip.
 */
export function bandDropFraction(frontRiseIn: number, profile: ProportionProfile): number {
  const { high, low } = riseTargets(profile)
  if (high <= low) return 1
  return Math.min(1, Math.max(0, (frontRiseIn - low) / (high - low)))
}

function pickSize(profile: ProportionProfile, brand: BottomBrand, chart: SizeRow[]): SizeRow {
  const { waistIn, hipIn } = profile.measurements
  // Weight the hip harder than the waist: a waistband can be taken in, a hip
  // that does not close cannot be fixed.
  //
  // Stretch is charged for rather than treated as free headroom. Otherwise the
  // cheapest size is always the smallest one whose stretch closes the gap, and
  // a stretch-heavy brand gets recommended a size that fits only while the
  // fabric is new.
  const cost = (row: SizeRow) => {
    const waistShort = Math.max(0, waistIn - (row.waistIn + brand.stretchIn))
    const hipShort = Math.max(0, hipIn - (row.hipIn + brand.stretchIn))
    const waistStretch = Math.max(0, Math.min(brand.stretchIn, waistIn - row.waistIn))
    const hipStretch = Math.max(0, Math.min(brand.stretchIn, hipIn - row.hipIn))
    const waistLoose = Math.max(0, row.waistIn - waistIn)
    const hipLoose = Math.max(0, row.hipIn - hipIn)
    return (
      waistShort * 3 +
      hipShort * 5 +
      waistStretch * 1.5 +
      hipStretch * 2 +
      waistLoose * 1.2 +
      hipLoose * 1.6
    )
  }
  return chart.reduce((best, row) => (cost(row) < cost(best) ? row : best), chart[0])
}

/**
 * One short line for the card, in priority order: the thing most likely to make
 * the garment not work, or the best thing about it if nothing will.
 *
 * Deliberately plain and dashless. The long reason and caution lists are still
 * on the match object for anyone who wants them, but a shopper scanning ten
 * brands reads one line per brand or none at all.
 */
function shortNote(x: {
  riseExcessIn: number
  riseClass: string
  waistGapIn: number
  hemIn: number
  bestInseam: number
  chartEstimated: boolean
  size: SizeRow
}): string {
  if (x.hemIn > 2) return `Needs a ${x.hemIn.toFixed(1)}" hem`
  if (x.riseExcessIn > 0.5) return `Rise runs ${x.riseExcessIn.toFixed(1)}" high for you`
  if (x.riseExcessIn < -0.5) return `Rise runs ${Math.abs(x.riseExcessIn).toFixed(1)}" low for you`
  if (x.chartEstimated) return `Waist and hip for ${x.size.label} are graded estimates`
  if (x.waistGapIn > 0.75) return `Waistband may gap ${x.waistGapIn.toFixed(1)}" at the back`
  if (x.waistGapIn < -0.75) return 'Hip is likely to bind before the waist closes'
  if (x.hemIn > 0.5) return `Short hem of ${x.hemIn.toFixed(1)}" needed`
  return `True ${x.riseClass} rise with a ${x.bestInseam}" inseam`
}

function scoreBrand(
  profile: ProportionProfile,
  brand: BottomBrand,
  trusted: boolean,
  style?: GarmentStyle,
): BottomMatch {
  const chart = buildChart(brand)
  const size = pickSize(profile, brand, chart)
  const reasons: string[] = []
  const cautions: string[] = []

  // A style's own measured rise beats the brand-level average, which describes
  // no actual garment.
  const frontRiseIn = style ? styleRiseAt(brand, style, size.label) : size.frontRiseIn
  const { riseClass, excess: riseExcessIn, sits: riseSits } = judgeRise(frontRiseIn, profile)

  const userDrop = profile.hipDropIn
  const brandDrop = size.hipIn - size.waistIn
  const dropMismatchIn = brandDrop - userDrop
  const bandDrop = bandDropFraction(frontRiseIn, profile)
  const waistGapIn = dropMismatchIn * bandDrop

  const targetInseam = profile.measurements.inseamIn
  const inseamOptions = style ? style.inseamOptions : brand.inseamOptions
  const bestInseam = inseamOptions.reduce(
    (best, o) => (Math.abs(o - targetInseam) < Math.abs(best - targetInseam) ? o : best),
    inseamOptions[0],
  )
  const hemIn = Math.max(0, bestInseam - targetInseam)

  // Penalties are continuous rather than banded, so two brands that are both
  // "close enough" on every dimension still separate in the ranking instead of
  // piling up at 100.
  //
  // Rise carries the heaviest weight on purpose. It is the dimension a
  // petite-proportioned body gets wrong most often and the only one that sizing
  // up or down cannot fix, because every size in a range shares nearly the same
  // rise.
  // The brand stocks this size; its chart just does not publish a waist and hip
  // for it. That is a gap in our data, not a gap in their range, so it must not
  // cost the brand anything on fit.
  const chartEstimated = Boolean(brand.publishedLabels && !brand.publishedLabels.includes(size.label))

  let score = 100
  score -= Math.min(34, Math.abs(riseExcessIn) * (riseExcessIn > 0 ? 11 : 8))
  score -= Math.min(22, Math.max(0, hemIn - 0.5) * 4.5)

  // The gap prediction is computed from the chart's hip. Where that hip is a
  // graded estimate it is exactly the number we have least confidence in, and a
  // verified fit record shows it running several inches out at the small end.
  // Damped rather than dropped, and it carries no flat penalty of its own.
  const gapPenalty = Math.min(20, Math.max(0, Math.abs(waistGapIn) - 0.25) * 7)
  score -= chartEstimated ? gapPenalty * 0.35 : gapPenalty

  if (chartEstimated) {
    cautions.push(
      `They stock ${size.label} but publish no waist or hip for it, so the gap figure above is a graded estimate rather than a prediction`,
    )
  }

  // Nothing smaller or larger exists to fall back on if the fit runs off.
  const sizeIndex = brand.sizeLabels.indexOf(size.label)
  const atRangeEdge = sizeIndex === 0 || sizeIndex === brand.sizeLabels.length - 1
  if (atRangeEdge) {
    score -= 4
    cautions.push(
      `${size.label} is the ${sizeIndex === 0 ? 'smallest' : 'largest'} they make, so there is nothing to fall back on if it runs off`,
    )
  }

  if (Math.abs(riseExcessIn) <= 0.5) {
    reasons.push(
      `${frontRiseIn.toFixed(1)}" front rise reads as a true ${riseClass} rise on you — it will sit ${riseSits}`,
    )
  } else if (riseExcessIn > 0.5) {
    cautions.push(
      `${frontRiseIn.toFixed(1)}" front rise is ${riseExcessIn.toFixed(1)}" above where a ${riseClass} rise lands on you — it will sit higher than the style intends`,
    )
  } else {
    cautions.push(
      `${frontRiseIn.toFixed(1)}" front rise is ${Math.abs(riseExcessIn).toFixed(1)}" below where a ${riseClass} rise lands on you — it will sit lower than the style intends`,
    )
  }

  // Said in terms of where the band sits, because the chart's drop and the
  // gap it predicts are different numbers once the band is below the waist.
  const drop = `${Math.abs(dropMismatchIn).toFixed(1)}" ${dropMismatchIn > 0 ? 'more' : 'less'} hip drop than you have`
  const bandAt = bandDrop === 0 ? 'at your hip' : 'below your waist'
  if (Math.abs(waistGapIn) <= 0.75) {
    if (Math.abs(dropMismatchIn) > 0.75) {
      reasons.push(
        `Drafted for ${drop}, but at a ${frontRiseIn.toFixed(1)}" rise the waistband sits ${bandAt}, past where that difference shows, so it should close where the hip fits`,
      )
    } else {
      reasons.push('Their waist-to-hip grade matches your hip drop, so the waistband should close where the hip fits')
    }
  } else if (bandDrop < 1) {
    cautions.push(
      waistGapIn > 0
        ? `Drafted for ${drop}. At a ${frontRiseIn.toFixed(1)}" rise the waistband sits below your waist, so expect about ${waistGapIn.toFixed(1)}" of back gap rather than the full ${Math.abs(dropMismatchIn).toFixed(1)}"`
        : `Drafted for ${drop}. At a ${frontRiseIn.toFixed(1)}" rise the waistband sits below your waist, but the hip may still bind about ${Math.abs(waistGapIn).toFixed(1)}" before it closes`,
    )
  } else if (waistGapIn > 0.75) {
    cautions.push(`Drafted for ${drop} — expect a back waistband gap at this size`)
  } else {
    cautions.push(`Drafted for ${drop} — the hip will bind before the waist closes`)
  }

  if (hemIn <= 0.5) {
    reasons.push(`Sells a ${bestInseam}" inseam, within half an inch of yours`)
  } else if (hemIn <= 2) {
    cautions.push(`Shortest inseam is ${bestInseam}" — a ${hemIn.toFixed(1)}" hem, which most shapes survive`)
  } else {
    cautions.push(
      `Shortest inseam is ${bestInseam}", a ${hemIn.toFixed(1)}" hem. On a tapered or flared leg that moves the knee break and changes the shape of the garment`,
    )
  }

  const waistShort = profile.measurements.waistIn - (size.waistIn + brand.stretchIn)
  const hipShort = profile.measurements.hipIn - (size.hipIn + brand.stretchIn)
  if (hipShort > 0.5) {
    score -= Math.min(20, hipShort * 8)
    cautions.push(`Even their closest size is ${hipShort.toFixed(1)}" short in the hip`)
  }
  if (waistShort > 0.5) {
    score -= Math.min(12, waistShort * 6)
    cautions.push(`Waist runs ${waistShort.toFixed(1)}" tight at this size`)
  }
  if (size.waistIn - profile.measurements.waistIn > 1.5) {
    score -= 8
    cautions.push(`Their smallest usable waist is still ${(size.waistIn - profile.measurements.waistIn).toFixed(1)}" larger than yours`)
  }

  if (brand.petiteLine) {
    score += 4
    reasons.push('Runs a dedicated petite/short line rather than just hemming the standard block')
  }

  // Brands the wearer has said fit them are lifted, but not to the top
  // regardless: a bonus keeps them ahead of equivalent options without letting
  // a genuinely poor match outrank a good one.
  if (trusted) {
    score += 15
    reasons.push('You marked this brand as one that fits you')
  }

  return {
    brand,
    size,
    style,
    trusted,
    note: shortNote({ riseExcessIn, riseClass, waistGapIn, hemIn, bestInseam, chartEstimated, size }),
    chartEstimated,
    score: Math.max(0, Math.min(100, Math.round(score))),
    frontRiseIn,
    dropMismatchIn,
    waistGapIn,
    riseClass,
    riseExcessIn,
    riseSits,
    bestInseam,
    hemIn,
    reasons,
    cautions,
  }
}

export function recommendBottoms(
  profile: ProportionProfile,
  brands: BottomBrand[],
  trustedIds: string[] = [],
): BottomsResult {
  const trusted = new Set(trustedIds)
  const notes: string[] = []
  if (profile.waistToFloorEstimated) {
    notes.push(
      'Waist-to-floor was estimated from your height, so the rise figures below are estimates too.',
    )
  }

  // A brand with real per-style specs is scored style by style and represented
  // by its best one; a brand without them falls back to its averaged rise.
  const matches = brands.map((brand) => {
    const isTrusted = trusted.has(brand.id)
    if (!brand.styles?.length) return scoreBrand(profile, brand, isTrusted)
    return brand.styles
      .map((style) => scoreBrand(profile, brand, isTrusted, style))
      .reduce((best, m) => (m.score > best.score ? m : best))
  })

  return {
    trueHighRiseIn: trueHighRise(profile),
    midRiseIn: midRise(profile),
    lowRiseIn: lowRise(profile),
    targetInseamIn: profile.measurements.inseamIn,
    matches: matches.sort((a, b) => b.score - a.score),
    notes,
  }
}
