import type {
  BraBrand,
  BraMatch,
  BraResult,
  BraSize,
  BraSizeTableRow,
  Measurements,
  ProportionProfile,
  VolumeTier,
} from './types.js'

/** US cup letters by index. Index 0 = AA, and see cupIndexFromSpan for the steps. */
export const CUP_LETTERS = ['AA', 'A', 'B', 'C', 'D', 'DD', 'DDD', 'G', 'H', 'I', 'J', 'K']

export function cupLetter(index: number): string {
  if (index <= -2) return 'below AAA'
  if (index === -1) return 'AAA'
  return CUP_LETTERS[Math.min(index, CUP_LETTERS.length - 1)]
}

function makeSize(band: number, cupIndex: number): BraSize {
  const clamped = Math.max(-1, cupIndex)
  return { band, cupIndex: clamped, cup: cupLetter(clamped), label: `${band}${cupLetter(clamped)}` }
}

const roundToEven = (n: number) => Math.round(n / 2) * 2

/** Below this, the bust and rib cage are close enough that no cup is graded. */
const AA_FLOOR_IN = 0.5

/**
 * Cup from the bust−underbust span.
 *
 *   under 0.5"   below AA
 *   0.5" to 1"   AA
 *   1" to 2"     A
 *   2" to 3"     B, and one inch per letter from there
 *
 * Measured against the rib cage, not against the rounded band. Taking it from
 * the band made the cup depend on which way the band rounded: at a 32" rib cage
 * the band rounds to 32 and the bust had to reach the rib cage measurement
 * before any cup registered, while at 29" the band rounds up to 30 and the same
 * span produced a different letter. Cup size is a property of the body, so it
 * is computed from the body.
 */
/**
 * The inverse of `cupLetter`: the numeric cup behind a printed letter.
 *
 * The index IS the span in whole inches, which is why the mapping reads so
 * plainly: a 1" difference between bust and rib cage is an A, 2" a B, 3" a C,
 * 4" a D. AA is 0, the half-inch case below A, and AAA is -1.
 *
 * Returns null for a label this scale does not name, so a caller gets an
 * explicit "unknown" rather than a number that would read as AA.
 */
export function cupIndexFromLetter(letter: string): number | null {
  const normalized = letter.trim().toUpperCase()
  if (normalized === 'AAA') return -1
  const index = CUP_LETTERS.indexOf(normalized)
  return index === -1 ? null : index
}

/** The cup letter inside a printed size label, e.g. "32DD" -> "DD". */
export function cupIndexFromLabel(label: string): number | null {
  const match = /^\d+\s*([A-Za-z]+)$/.exec(label.trim())
  return match ? cupIndexFromLetter(match[1]) : null
}

export function cupIndexFromSpan(spanIn: number): number {
  if (spanIn < AA_FLOOR_IN) return -1
  if (spanIn < 1) return 0
  return Math.floor(spanIn)
}

/** Inches of band ease at each tension preference. */
const BAND_EASE: Record<NonNullable<Measurements['bandFit']>, number> = {
  snug: 0,
  standard: 2,
  relaxed: 4,
}

export function computeBraSize(m: Measurements): BraSize {
  let cupIndex = cupIndexFromSpan(m.bustIn - m.underbustIn)

  // A large footprint needs a cup letter more than the span alone implies. The
  // span measures projection: the tape crosses the fullest point and says
  // nothing about how much chest wall the breast covers. Two people with the
  // same span but different footprints need different volumes, and the one with
  // the wider footprint is the one who reports that a cup of the "right" size
  // does not cover her.
  if (m.breastFootprint === 'large') cupIndex += 1

  // Volume is anchored at the rib cage measurement, then walked along the
  // sister family to whichever band the wearer actually buys. Every band ± 2
  // costs a cup letter, so the volume is unchanged and only the label moves.
  const anchorBand = roundToEven(m.underbustIn)
  const band = roundToEven(m.underbustIn + BAND_EASE[m.bandFit ?? 'standard'])
  const steps = (band - anchorBand) / 2

  return makeSize(band, Math.max(0, cupIndex - steps))
}

/** Lowest and highest band any of the brands carried here grade to. */
const BAND_MIN = 28
const BAND_MAX = 44

/**
 * Every band and cup pairing that holds the same cup volume.
 *
 * Band size is not the rib cage measurement. Bands stretch and hook down, so a
 * 30 band covers roughly a 28" to 32" rib cage depending on how tight the
 * wearer likes it — which means the "right" size is a family of equivalent
 * pairings, not one answer. Walking the family is band ± 2 against cup ∓ 1,
 * which is the diagonal of any published sister-size chart.
 */
export function sisterFamily(size: BraSize): BraSize[] {
  const out: BraSize[] = []
  for (let step = -4; step <= 4; step++) {
    const band = size.band + step * 2
    const cupIndex = size.cupIndex - step
    if (band < BAND_MIN || band > BAND_MAX || cupIndex < 0) continue
    out.push(makeSize(band, cupIndex))
  }
  return out
}

/**
 * The "+4" method most department stores and brand fit quizzes still use. It
 * comes from an era of non-stretch band fabric and reliably reads a small rib
 * cage as a size or two too large, which is precisely why small-band wearers get
 * sent home in a loose 34B.
 */
export function computeLegacyBraSize(m: Measurements): BraSize {
  const band = roundToEven(m.underbustIn + 4)
  return makeSize(band, Math.round(m.bustIn - band))
}

/** Same cup volume at a different band. Band ±2 trades one cup letter. */
export function sisterSizes(size: BraSize): BraSize[] {
  return [
    makeSize(size.band - 2, size.cupIndex + 1),
    makeSize(size.band + 2, size.cupIndex - 1),
  ].filter((s) => s.band >= 26 && s.cupIndex >= 0)
}

function correctForBrand(size: BraSize, brand: BraBrand): BraSize {
  // A band that runs loose means going down a band and up a cup to hold volume.
  const bandSteps = Math.round(brand.bandRunsIn / 2)
  const band = size.band - bandSteps * 2
  const cupIndex = size.cupIndex + bandSteps - Math.round(brand.cupRunsSteps)
  return makeSize(band, cupIndex)
}

interface Candidate {
  size: BraSize
  tier?: VolumeTier
}

export interface TableMatch {
  row: BraSizeTableRow
  /** Yours minus theirs. Negative means their size is bigger than you. */
  underbustDeltaIn: number
  overbustDeltaIn: number
}

/**
 * Nearest row in a brand's own measurement table.
 *
 * The over-bust is weighted above the rib cage because a band stretches and a
 * cup does not: being an inch off at the rib cage is a tension preference,
 * being an inch off at the bust is the wrong cup.
 *
 * Returning the deltas alongside the row is the point. A formula always
 * produces a size, so it can never say a brand does not go small enough; a
 * table can, and for a body at the edge of a brand's range that is the useful
 * answer.
 */
export function matchSizeTable(m: Measurements, table: BraSizeTableRow[]): TableMatch | null {
  if (!table.length) return null
  const cost = (r: BraSizeTableRow) =>
    Math.abs(m.underbustIn - r.underbustIn) * 0.8 + Math.abs(m.bustIn - r.overbustIn) * 1.5
  const row = table.reduce((a, b) => (cost(b) < cost(a) ? b : a))
  return {
    row,
    underbustDeltaIn: m.underbustIn - row.underbustIn,
    overbustDeltaIn: m.bustIn - row.overbustIn,
  }
}

/**
 * Every pairing this brand actually sells that holds the wearer's volume.
 *
 * Searching the whole sister family rather than one computed size is what makes
 * band stretch usable: a brand whose range starts at a 32 band still fits a 28"
 * rib cage, it just sells that volume under a different letter. Checking one
 * size would wrongly rule the brand out.
 *
 * Where a brand grades coverage tiers, each tier is its own candidate, because
 * the tier shifts which printed cup carries a given volume.
 */
function candidatesFor(brand: BraBrand, family: BraSize[]): Candidate[] {
  const [cupLo, cupHi] = brand.cupRange
  const out: Candidate[] = []

  for (const s of family) {
    if (s.band < brand.bandRange[0] || s.band > brand.bandRange[1]) continue

    const plainOk = s.cupIndex >= cupLo && s.cupIndex <= cupHi

    if (brand.volumeTiers?.length) {
      for (const tier of brand.volumeTiers) {
        const printed = s.cupIndex - tier.cupOffset
        if (printed >= cupLo && printed <= cupHi) out.push({ size: makeSize(s.band, printed), tier })
      }
      // Where tiers cover only part of the range, the untiered pairing is a
      // real product too and belongs in the candidate set.
      if (brand.tiersOptional && plainOk) out.push({ size: s })
    } else if (plainOk) {
      out.push({ size: s })
    }
  }
  return out
}

function scoreBrand(profile: ProportionProfile, size: BraSize, brand: BraBrand, trusted: boolean): BraMatch {
  const reasons: string[] = []
  const cautions: string[] = []

  // The brand's own band bias decides which member of the family to aim at.
  const target = correctForBrand(size, brand)
  const table = brand.sizeTable ? matchSizeTable(profile.measurements, brand.sizeTable) : null
  const candidates = table
    ? [
        {
          size: (() => {
            // The table's own label is authoritative. Deriving the numeric cup
            // from it keeps band/cup/label consistent: a hardcoded 0 here does
            // not read as "unknown", it reads as AA, and anything stepping cups
            // numerically would rank it wrongly.
            const derived = cupIndexFromLabel(table.row.label)
            return {
              band: table.row.band,
              cupIndex: derived ?? 0,
              cup: derived === null ? '' : cupLetter(derived),
              label: table.row.label,
            }
          })(),
        },
      ]
    : candidatesFor(brand, sisterFamily(size))

  // Every candidate holds the same volume, so ranking is about which one is
  // easiest to actually buy: nearest to the band you wear, then a plain
  // band-and-cup pairing over a tiered one, then the tier nearest regular
  // coverage. Without the last two, ties at the same band resolve arbitrarily
  // and can surface an odd label like "32B Small" over a plain 32A.
  const rank = (c: Candidate): [number, number, number] => [
    Math.abs(c.size.band - target.band),
    c.tier ? 1 : 0,
    c.tier ? Math.abs(c.tier.cupOffset) : 0,
  ]
  const best = candidates.reduce<Candidate | null>((a, b) => {
    if (a === null) return b
    const [ra, rb] = [rank(a), rank(b)]
    for (let i = 0; i < ra.length; i++) {
      if (rb[i] !== ra[i]) return rb[i] < ra[i] ? b : a
    }
    return a
  }, null)

  const corrected = best?.size ?? target
  const tier = best?.tier
  const available = best !== null

  if (!available) {
    cautions.push(
      `Nothing in their ${brand.bandRange[0]}–${brand.bandRange[1]} band, ${cupLetter(brand.cupRange[0])}–${cupLetter(brand.cupRange[1])} cup range holds your volume`,
    )
    return {
      brand,
      size: corrected,
      tier,
      trusted,
      score: 0,
      note: `Does not carry ${corrected.label}`,
      reasons,
      cautions,
      available: false,
    }
  }

  let score = 55
  let tableNote: string | null = null

  // A published table beats every derived rule, and unlike a formula it can
  // report that the brand simply does not reach this body.
  if (table) {
    const over = table.overbustDeltaIn
    const under = table.underbustDeltaIn
    if (Math.abs(over) <= 0.6) {
      score += 22
      tableNote = `Their own chart puts you in ${table.row.label}`
      reasons.push(`Their own chart puts you in ${table.row.label} on both measurements`)
    } else if (over < 0) {
      tableNote = `Their smallest cup here runs ${Math.abs(over).toFixed(1)}" fuller than your bust`
    } else {
      tableNote = `Their closest size runs ${over.toFixed(1)}" smaller than your bust`
    }
    if (Math.abs(over) > 0.6) {
      score -= Math.min(30, Math.abs(over) * (over < 0 ? 12 : 10))
      cautions.push(
        over < 0
          ? `Their closest size is drafted for a ${table.row.overbustIn}" bust, ${Math.abs(over).toFixed(1)}" fuller than yours`
          : `Their closest size is drafted for a ${table.row.overbustIn}" bust, ${over.toFixed(1)}" smaller than yours`,
      )
    }
    if (Math.abs(under) > 1.2) {
      score -= 6
      cautions.push(
        `Their ${table.row.band} band is drafted for a ${table.row.underbustIn}" rib cage against your ${profile.measurements.underbustIn}"`,
      )
    }
    if (brand.wideSetSisterUp && profile.measurements.rootWidth === 'wide') {
      score += 8
      reasons.push('They advise wide-set wearers to size up a band and down a cup, which closes the centre gap')
    }
  }

  // Sitting mid-range in a brand's grade is where its pattern is truest.
  const bandSpan = brand.bandRange[1] - brand.bandRange[0]
  const bandPosition = bandSpan === 0 ? 0.5 : (corrected.band - brand.bandRange[0]) / bandSpan
  if (bandPosition <= 0.25) {
    score += 12
    reasons.push(`Your band sits at the small end of their range, where the pattern is actually graded rather than scaled down`)
  } else if (bandPosition >= 0.9) {
    score -= 8
    cautions.push('Your band is at the very top of their range — the fit is usually least refined there')
  }

  const shape = profile.measurements.breastShape
  if (shape && brand.suitsShapes.includes(shape)) {
    score += 16
    reasons.push(`Cut suits ${shape.replace(/-/g, ' ')} shape`)
  } else if (shape) {
    score -= 6
    cautions.push(`Cut is aimed at ${brand.suitsShapes.map((s) => s.replace(/-/g, ' ')).join(' / ')} shape`)
  }

  const root = profile.measurements.rootWidth
  if (root) {
    if (brand.wireWidth === root) {
      score += 14
      reasons.push(`${root[0].toUpperCase()}${root.slice(1)} wires match your root width`)
    } else if (
      (root === 'narrow' && brand.wireWidth === 'wide') ||
      (root === 'wide' && brand.wireWidth === 'narrow')
    ) {
      score -= 14
      cautions.push(`${brand.wireWidth} wires against a ${root} root — expect the wire to sit on tissue or gape at the side`)
    }
  }

  // A small band on a short torso wants a low gore; a tall gore hits the sternum.
  if (profile.vertical === 'long-leg-short-torso' && brand.goreHeight === 'high') {
    score -= 10
    cautions.push('High centre gore on a short torso tends to press into the sternum')
  } else if (profile.vertical === 'long-leg-short-torso' && brand.goreHeight === 'low') {
    score += 8
    reasons.push('Low centre gore clears a short torso')
  }

  if (profile.bustSpanIn <= 2.5 && brand.cupRange[0] <= 1) {
    score += 10
    reasons.push('Grades genuinely small cups rather than stopping at A')
  }


  // Footprint is the axis band-and-cup cannot express. A shallow projection on
  // a large footprint computes to an AA or A by volume, then fails in the
  // fitting room because the cup does not cover the breast's area. Almost no
  // brand grades it, so the ones that do are worth a large weight.
  const footprint = profile.measurements.breastFootprint
  const shallowAndWide = profile.bustSpanIn <= 2.5 && footprint === 'large'
  if (brand.gradesFootprint) {
    score += shallowAndWide ? 24 : 8
    reasons.push(
      shallowAndWide
        ? 'Grades footprint separately from cup volume — the one axis that fixes a shallow projection on a wide footprint'
        : 'Grades footprint separately from cup volume',
    )
  } else if (shallowAndWide) {
    score -= 8
    cautions.push(
      'Sizes on band and cup only. Your volume computes small but your footprint does not, so the cup can be the right volume and still not cover you — look for a balconette or demi cut here rather than full coverage',
    )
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
    size: corrected,
    tier,
    trusted,
    score: Math.max(0, Math.min(100, Math.round(score))),
    note: tableNote ?? (tier ? tier.note : shortBraNote(profile, brand, shallowAndWide)),
    reasons,
    cautions,
    available: true,
  }
}

/**
 * One short line for the card. Same idea as the bottoms note: lead with the
 * thing that decides whether this brand is worth trying.
 */
function shortBraNote(profile: ProportionProfile, brand: BraBrand, shallowAndWide: boolean): string {
  if (brand.gradesFootprint) return 'Sizes cup footprint separately from volume'
  if (shallowAndWide) return 'Sizes on band and cup only, so try a balconette cut'
  const root = profile.measurements.rootWidth
  if (root && brand.wireWidth !== root && (root === 'narrow' || root === 'wide')) {
    return `${cap(brand.wireWidth)} wires against a ${root} root`
  }
  if (brand.cupRange[0] <= 1 && profile.bustSpanIn <= 2.5) {
    return `Grades cups down to ${cupLetter(brand.cupRange[0])}`
  }
  if (brand.goreHeight === 'low') return 'Low centre gore suits a short torso'
  return `Carries bands ${brand.bandRange[0]} to ${brand.bandRange[1]}`
}

const cap = (s: string) => `${s[0].toUpperCase()}${s.slice(1)}`

export function recommendBras(
  profile: ProportionProfile,
  brands: BraBrand[],
  trustedIds: string[] = [],
): BraResult {
  const recommended = computeBraSize(profile.measurements)
  const legacy = computeLegacyBraSize(profile.measurements)

  const notes: string[] = []
  if (legacy.label !== recommended.label) {
    notes.push(
      `A department-store fitting using the old "+4" method would put you in a ${legacy.label}. That is ${Math.abs(legacy.band - recommended.band)}" looser in the band, which is where most of the ride-up comes from.`,
    )
  }
  if (profile.bustSpanIn < 1) {
    notes.push(
      'Your bust and rib cage are within an inch of each other, which is below where most brands start grading cups. Look at small-bust specialists rather than the A cup of a mainstream range.',
    )
  }

  const footprint = profile.measurements.breastFootprint
  if (profile.bustSpanIn <= 2.5 && (footprint === 'medium' || footprint === 'large')) {
    const sister = sisterSizes(recommended).find((s) => s.band > recommended.band)
    notes.push(
      `Your bust−band difference is ${profile.bustSpanIn.toFixed(1)}", which computes to ${recommended.label} by volume — but you have reported a ${footprint} footprint, and band-and-cup sizing has no way to express area. That mismatch is why cups of the "right" size do not cover you.` +
        (sister
          ? ` Sizing up a band to ${sister.label} holds the same volume on a wider wire and a wider cup, which is the usual workaround and may be why a 32 band works for you where a 30 does not.`
          : ''),
    )
  }

  const trusted = new Set(trustedIds)
  const matches = brands
    .map((b) => scoreBrand(profile, recommended, b, trusted.has(b.id)))
    .sort((a, b) => Number(b.available) - Number(a.available) || b.score - a.score)

  return { recommended, legacy, sisterSizes: sisterFamily(recommended), matches, notes }
}
