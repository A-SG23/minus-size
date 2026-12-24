/*
 * Golden tests: they pin what the engines do TODAY.
 *
 * These are regression locks, not correctness proofs. A failure here means
 * behaviour moved — which is fine when it was meant to, and the fix is to
 * update the expectation in the same commit that changed the rule. What it must
 * never do is move silently, because Miss Minus and the browser now share this
 * code and an eval run cannot tell a model regression from an engine change.
 *
 * The three cases marked VERIFIED are real garments the wearer owns, so they
 * also happen to be correctness checks. The rest exist only to hold behaviour
 * still.
 *
 * Measurements come from PRESETS rather than being re-typed here, so there is
 * one place where a real body's numbers live in this repo.
 */

import { describe, expect, it } from 'vitest'
import { PRESETS } from '../../components/MeasurementForm'
import { BOTTOM_BRANDS } from '../../data/bottomBrands'
import { BRA_BRANDS } from '../../data/braBrands'
import { bandDropFraction, buildChart, recommendBottoms, riseTargets, styleRiseAt } from '../bottoms'
import {
  computeBraSize,
  cupIndexFromLabel,
  cupIndexFromLetter,
  cupIndexFromSpan,
  cupLetter,
  recommendBras,
  sisterFamily,
} from '../bra'
import { assessPetite } from '../petite'
import { computeProfile } from '../proportions'
import type { Measurements } from '../types'

const reference = PRESETS.find((p) => p.id === 'reference-wearer')!.m

function matchFor(m: Measurements, brandId: string) {
  const profile = computeProfile(m)
  const bras = recommendBras(profile, BRA_BRANDS)
  const bottoms = recommendBottoms(profile, BOTTOM_BRANDS)
  return {
    bra: bras.matches.find((x) => x.brand.id === brandId),
    bottom: bottoms.matches.find((x) => x.brand.id === brandId),
    bras,
    bottoms,
  }
}

describe('cup index from span', () => {
  // The rule the wearer specified: 0.5" is AA, and each further inch is one
  // letter. Below 0.5" there is no cup to grade.
  it.each([
    [0.25, -1, ''],
    [0.5, 0, 'AA'],
    [0.9, 0, 'AA'],
    [1.0, 1, 'A'],
    [2.0, 2, 'B'],
    [3.0, 3, 'C'],
    [4.0, 4, 'D'],
    [5.0, 5, 'DD'],
  ])('span %s" -> index %i (%s)', (span, index, letter) => {
    expect(cupIndexFromSpan(span)).toBe(index)
    if (index >= 0) expect(cupLetter(index)).toBe(letter)
  })
})

describe('bra size from the reference wearer', () => {
  it('derives the cup from bust minus underbust, not from the rounded band', () => {
    const size = computeBraSize(reference)
    expect(size.label).toBe('32A')
    expect(size.band).toBe(32)
  })

  it('walks the sister family at constant volume', () => {
    const family = sisterFamily(computeBraSize(reference)).map((s) => s.label)
    // Band +2 pairs with cup -1, so every member holds the same cup volume.
    expect(family).toContain('32A')
    expect(family).toContain('30B')
    expect(family).toContain('34AA')
    for (const label of family) expect(label).toMatch(/^\d{2}[A-Z]+$/)
  })
})

describe('VERIFIED fit records', () => {
  // art class 32A Medium, owned and a good fit.
  it('puts the reference wearer in art class 32A', () => {
    const { bra } = matchFor(reference, 'artclass')
    expect(bra).toBeDefined()
    expect(bra!.size.label).toBe('32A')
    expect(bra!.available).toBe(true)
  })

  // Hanes teen strapless 32A, owned and a good fit.
  it('puts the reference wearer in Hanes 32A', () => {
    const { bra } = matchFor(reference, 'hanes')
    expect(bra).toBeDefined()
    expect(bra!.size.label).toBe('32A')
  })

  // Aeropostale 000 regular, owned and worn exclusively.
  it('puts the reference wearer in Aeropostale 000', () => {
    const { bottom } = matchFor(reference, 'aeropostale')
    expect(bottom).toBeDefined()
    expect(bottom!.size.label).toMatch(/^000/)
  })
})

describe('the qualitative bra fields are all-or-nothing', () => {
  // Found on 2026-12-19 while wiring the agent. The wearer's verified bras are
  // 32A, and the engine reaches 32A only when `bandFit` AND `breastFootprint`
  // are both supplied. Each one alone moves the answer somewhere else, so a
  // caller that collects one and not the other does worse than one that asks
  // for neither. The agent must gather both or neither; this test is what stops
  // that rule from being quietly broken.
  const six: Measurements = {
    heightIn: 64.5,
    underbustIn: 28,
    bustIn: 30,
    waistIn: 22,
    hipIn: 30,
    inseamIn: 31,
  }

  it.each([
    ['nothing qualitative', {}, '30A'],
    ['bandFit alone', { bandFit: 'relaxed' } as const, '32AA'],
    ['breastFootprint alone', { breastFootprint: 'large' } as const, '30B'],
    ['both', { bandFit: 'relaxed', breastFootprint: 'large' } as const, '32A'],
  ])('%s -> %s', (_name, extra, expected) => {
    expect(computeBraSize({ ...six, ...extra }).label).toBe(expected)
  })

  it('agrees with the verified record only when both are given', () => {
    const verified = '32A'
    expect(computeBraSize({ ...six, bandFit: 'relaxed', breastFootprint: 'large' }).label).toBe(
      verified,
    )
    expect(computeBraSize(six).label).not.toBe(verified)
  })
})

describe('rise is judged against the class the garment belongs to', () => {
  it('reads a low-rise preference as a low rise rather than a failed high rise', () => {
    const { bottoms } = matchFor({ ...reference, risePreference: 'low' }, 'aeropostale')
    const aero = bottoms.matches.find((m) => m.brand.id === 'aeropostale')!
    expect(aero.riseClass).toBe('low')
    // A coherent low rise should not be penalised into the ground for being low.
    expect(aero.score).toBeGreaterThan(50)
  })

  it('orders the three rise targets', () => {
    const { bottoms } = matchFor(reference, 'aeropostale')
    expect(bottoms.lowRiseIn).toBeLessThan(bottoms.midRiseIn)
    expect(bottoms.midRiseIn).toBeLessThan(bottoms.trueHighRiseIn)
  })
})

describe('petite is a frame, not a height', () => {
  it('separates the frame axis from the height axis', () => {
    const bras = recommendBras(computeProfile(reference), BRA_BRANDS)
    const petite = assessPetite(reference, bras.recommended)
    // 5'4.5" is well above the 5'1" petite-height line, and the frame still
    // qualifies. That separation is the product's whole thesis.
    expect(petite.isPetiteHeight).toBe(false)
    expect(petite.isPetiteFrame).toBe(true)
    expect(petite.frame).toHaveLength(4)
  })
})

describe('engine invariants that must hold for any body', () => {
  const bodies: Array<[string, Measurements]> = PRESETS.map((p) => [p.label, p.m])

  it.each(bodies)('%s produces a usable result', (_label, m) => {
    const profile = computeProfile(m)
    const bras = recommendBras(profile, BRA_BRANDS)
    const bottoms = recommendBottoms(profile, BOTTOM_BRANDS)

    expect(bras.matches.length).toBeGreaterThan(0)
    expect(bottoms.matches.length).toBeGreaterThan(0)

    // Scores are ranked descending; the agent is told it may only pick from the
    // top of this list, so the order has to mean something.
    const braScores = bras.matches.map((x) => x.score)
    expect([...braScores].sort((a, b) => b - a)).toEqual(braScores)
    const bottomScores = bottoms.matches.map((x) => x.score)
    expect([...bottomScores].sort((a, b) => b - a)).toEqual(bottomScores)

    for (const b of bottoms.matches) {
      // A hem removes fabric; it can never be negative.
      expect(b.hemIn).toBeGreaterThanOrEqual(0)
      expect(b.brand.sizeLabels).toContain(b.size.label)
      expect(Number.isFinite(b.size.waistIn)).toBe(true)
    }
    for (const b of bras.matches) {
      expect(b.size.label).toMatch(/^\d{2}[A-Z]+$/)
    }
  })
})

describe('the numeric cup is the span in whole inches', () => {
  it('maps letters to the index the wearer specified', () => {
    // A = 1", B = 2", C = 3", D = 4". AA is the half-inch case below A.
    expect(cupIndexFromLetter('A')).toBe(1)
    expect(cupIndexFromLetter('B')).toBe(2)
    expect(cupIndexFromLetter('C')).toBe(3)
    expect(cupIndexFromLetter('D')).toBe(4)
    expect(cupIndexFromLetter('AA')).toBe(0)
    expect(cupIndexFromLetter('AAA')).toBe(-1)
  })

  it('round-trips against cupLetter', () => {
    for (let i = 0; i <= 4; i += 1) expect(cupIndexFromLetter(cupLetter(i))).toBe(i)
  })

  it('reports an unnamed letter as unknown rather than as AA', () => {
    expect(cupIndexFromLetter('Z')).toBeNull()
    expect(cupIndexFromLabel('32Z')).toBeNull()
    expect(cupIndexFromLabel('not a size')).toBeNull()
  })

  it('reads the cup out of a printed label', () => {
    expect(cupIndexFromLabel('32A')).toBe(1)
    expect(cupIndexFromLabel('30DD')).toBe(5)
  })

  it('gives a brand-table match a cup that agrees with its label', () => {
    // Halobliss is the brand with its own published measurement table, which is
    // the path that used to hardcode cupIndex: 0.
    const { bra } = matchFor(reference, 'halobliss')
    if (bra) {
      const fromLabel = cupIndexFromLabel(bra.size.label)
      if (fromLabel !== null) expect(bra.size.cupIndex).toBe(fromLabel)
      expect(bra.size.cup).toBe(bra.size.cupIndex >= 0 ? cupLetter(bra.size.cupIndex) : '')
    }
  })
})

describe('measured garment specs beat graded estimates', () => {
  // Added 2026-12-21 from laid-flat measurements of owned pairs. The project's
  // rule is that when a prediction and a record disagree, the record wins.
  it('puts the two PacSun low-rise styles an inch and a half apart', () => {
    const pacsun = BOTTOM_BRANDS.find((b) => b.id === 'pacsun')!
    const kaia = pacsun.styles!.find((s) => s.name === 'Kaia Ultimate Low Rise')!
    const low = pacsun.styles!.find((s) => s.name === 'Low Rise')!
    expect(kaia.frontRiseIn).toBe(7)
    expect(low.frontRiseIn).toBe(8.5)
    // Both are sold as low rise. Measured, they are the difference between the
    // hip bone and the navel, which is why rise is a style property.
    expect(low.frontRiseIn - kaia.frontRiseIn).toBe(1.5)
  })

  it('keeps Aeropostale super low-rise at the measured 6 inches', () => {
    const aero = BOTTOM_BRANDS.find((b) => b.id === 'aeropostale')!
    const style = aero.styles!.find((s) => s.name === 'Super Low-Rise')!
    expect(style.frontRiseIn).toBe(6)
  })

  it('sells the Aeropostale super low-rise in the lengths the wearer measured', () => {
    // Confirmed by the wearer 2026-12-23: the regular washes down from the
    // listed 32.5" to 31", and the long is 33". The listing's lengths are not
    // what arrives at the ankle, and the worn figure is the one that matters.
    const aero = BOTTOM_BRANDS.find((b) => b.id === 'aeropostale')!
    const style = aero.styles!.find((s) => s.name === 'Super Low-Rise')!
    expect(style.lengths).toEqual({ S: 29, R: 31, L: 33 })
    expect(style.inseamOptions).toEqual([29, 31, 33])
  })

  it('matches the reference wearer to the regular, with nothing to hem', () => {
    const { bottom } = matchFor(reference, 'aeropostale')
    expect(bottom!.bestInseam).toBe(31)
    expect(bottom!.hemIn).toBe(0)
  })

  it('shares the super low-rise block across the jorts, changing only length', () => {
    const aero = BOTTOM_BRANDS.find((b) => b.id === 'aeropostale')!
    const jean = aero.styles!.find((s) => s.name === 'Super Low-Rise')!
    const jorts = aero.styles!.find((s) => s.name === 'Super Low-Rise Skater Jorts')!
    expect(jorts.frontRiseIn).toBe(jean.frontRiseIn)
    expect(jorts.inseamOptions).toEqual([15.5])
  })

  it('reports the style rise rather than the graded one, where they differ', () => {
    // The graded row would put a 000R near 10.25"; the garment is 6". A shopper
    // shown 10.25" is being shown a rise no purchasable garment has.
    const aero = BOTTOM_BRANDS.find((b) => b.id === 'aeropostale')!
    const chart = buildChart(aero)
    const graded = chart.find((r) => r.label === '000R')!
    const style = aero.styles!.find((s) => s.name === 'Super Low-Rise')!
    expect(graded.frontRiseIn - style.frontRiseIn).toBeGreaterThan(4)
  })
})

describe('brands are named the way their shoppers find them', () => {
  // Confirmed by the wearer 2026-12-21. Getting this wrong means naming a size
  // that does not exist on the brand's site, which is worse than no answer.
  it('labels Aeropostale by size and length letter, never by inches', () => {
    const aero = BOTTOM_BRANDS.find((b) => b.id === 'aeropostale')!
    expect(aero.sizeLabels).toContain('000R')
    // A shopper will not find a "22" at Aeropostale.
    for (const label of aero.sizeLabels) expect(label).toMatch(/^\d+R$/)
  })

  it('labels PacSun purely by waist inches', () => {
    const pacsun = BOTTOM_BRANDS.find((b) => b.id === 'pacsun')!
    expect(pacsun.sizeLabels).toContain('22')
    for (const label of pacsun.sizeLabels) expect(label).toMatch(/^\d+$/)
  })
})

describe('the charts received 2026-12-23', () => {
  it('puts the reference wearer in Auden 32AA, the size she says would have fit', () => {
    // She owns the 32A and said 32AA would have fit better. Auden's own chart
    // agrees: 32AA is drafted for a 32" bust, 32A for 33", and hers is 30".
    const { bra } = matchFor(reference, 'auden')
    expect(bra!.size.label).toBe('32AA')
    expect(bra!.available).toBe(true)
  })

  it('says plainly that Auden does not go small enough, rather than pretending it does', () => {
    // A table can report that a brand stops short of a body; a formula cannot.
    const { bra } = matchFor(reference, 'auden')
    expect(bra!.cautions.join(' ')).toMatch(/32" bust, 2\.0" fuller than yours/)
  })

  it('reads Revice from its own rise column', () => {
    const revice = BOTTOM_BRANDS.find((b) => b.id === 'revice')!
    const chart = buildChart(revice)
    expect(chart.find((r) => r.label === '23')!.frontRiseIn).toBe(8)
    expect(chart.find((r) => r.label === '36')!.frontRiseIn).toBe(11.25)
  })

  it('never treats a Revice waist as published, because Revice publishes none', () => {
    const { bottom } = matchFor(reference, 'revice')
    expect(bottom!.chartEstimated).toBe(true)
    // The 22 she says would fit perfectly, and a 34" leg on a 31" inseam.
    expect(bottom!.size.label).toBe('22')
    expect(bottom!.hemIn).toBe(3)
  })

  it('counts Aeropostale 000 as published now that the chart shows it', () => {
    const { bottom } = matchFor(reference, 'aeropostale')
    expect(bottom!.size.label).toBe('000R')
    expect(bottom!.chartEstimated).toBe(false)
  })
})

/*
 * The gap rule, fixed 2026-12-23 at the wearer's request. It compared the
 * chart's waist-to-hip drop with hers as if every waistband sat at the natural
 * waist, and so warned of a 2" back gap on the one jean she wears with none.
 */
describe('the waistband gap depends on where the band sits', () => {
  const profile = computeProfile(reference)
  const only = (brandId: string, styleName: string) => {
    const brand = BOTTOM_BRANDS.find((b) => b.id === brandId)!
    const style = brand.styles!.find((s) => s.name === styleName)!
    return recommendBottoms(profile, [{ ...brand, styles: [style] }]).matches[0]
  }

  it('scales from all of the drop at a true high rise to none at the low-rise line', () => {
    const { high, low } = riseTargets(profile)
    expect(bandDropFraction(high, profile)).toBe(1)
    expect(bandDropFraction(high + 2, profile)).toBe(1)
    expect(bandDropFraction(low, profile)).toBe(0)
    expect(bandDropFraction(low - 1, profile)).toBe(0)
    expect(bandDropFraction((high + low) / 2, profile)).toBeCloseTo(0.5)
  })

  it('predicts no gap on her 000R super low rise, which has none', () => {
    const m = only('aeropostale', 'Super Low-Rise')
    expect(m.size.label).toBe('000R')
    // The chart's drop still differs from hers by 2"; the band just sits below it.
    expect(m.dropMismatchIn).toBe(2)
    expect(m.waistGapIn).toBe(0)
    expect(m.note).not.toMatch(/gap/)
    expect(m.cautions.join(' ')).not.toMatch(/back waistband gap|back gap/)
    expect(m.reasons.join(' ')).toMatch(/waistband sits at your hip/)
  })

  it('predicts under the caution line on the 7" Kaia, which fits her well', () => {
    const m = only('pacsun', 'Kaia Ultimate Low Rise')
    expect(m.dropMismatchIn).toBe(2.5)
    expect(m.waistGapIn).toBeGreaterThan(0)
    expect(m.waistGapIn).toBeLessThan(0.75)
    expect(m.cautions.join(' ')).not.toMatch(/back gap|waistband gap/)
  })

  it('keeps the full rule for a high rise, where the band is at the waist', () => {
    const m = only('pacsun', 'Light High Waisted Straight Leg')
    expect(m.waistGapIn).toBe(m.dropMismatchIn)
    expect(m.cautions.join(' ')).toMatch(/expect a back waistband gap/)
  })

  it('says how much of the drop is left between the two', () => {
    const m = only('pacsun', 'Casey Low Rise Baggy')
    expect(m.waistGapIn).toBeGreaterThan(0.75)
    expect(m.waistGapIn).toBeLessThan(m.dropMismatchIn)
    expect(m.cautions.join(' ')).toMatch(
      new RegExp(`expect about ${m.waistGapIn.toFixed(1)}" of back gap rather than the full 2\\.5"`),
    )
  })

  it('scores the super low rise higher than when every band was read at the waist', () => {
    // 85 before the fix, with a 14-point gap penalty it did not earn.
    expect(only('aeropostale', 'Super Low-Rise').score).toBeGreaterThan(95)
  })
})

describe('a style rise grades with the size where the source says it does', () => {
  const aero = BOTTOM_BRANDS.find((b) => b.id === 'aeropostale')!
  const jean = aero.styles!.find((s) => s.name === 'Super Low-Rise')!
  const baggy = aero.styles!.find((s) => s.name === 'Super Low-Rise Baggy Wide Leg')!

  it('is the measured 6" at 000 and the listed 7.75" at size 6', () => {
    expect(styleRiseAt(aero, jean, '000R')).toBe(6)
    expect(styleRiseAt(aero, jean, '6R')).toBeCloseTo(7.75)
  })

  it('grades the baggy down from the size 6 it was published at', () => {
    expect(styleRiseAt(aero, baggy, '6R')).toBe(9.75)
    expect(styleRiseAt(aero, baggy, '000R')).toBeCloseTo(8)
  })

  it('leaves an ungraded style at its one figure', () => {
    const pacsun = BOTTOM_BRANDS.find((b) => b.id === 'pacsun')!
    const kaia = pacsun.styles!.find((s) => s.name === 'Kaia Ultimate Low Rise')!
    expect(styleRiseAt(pacsun, kaia, '29')).toBe(7)
  })

  it('refuses a grade measured at a size the brand does not list', () => {
    const broken = { ...jean, riseGrade: { fromLabel: '000S', perSizeIn: 0.35 } }
    expect(() => styleRiseAt(aero, broken, '000R')).toThrow(/000S/)
  })

  it('every graded style names a size its brand lists', () => {
    for (const brand of BOTTOM_BRANDS) {
      for (const style of brand.styles ?? []) {
        if (style.riseGrade) expect(brand.sizeLabels, `${brand.id} / ${style.name}`).toContain(style.riseGrade.fromLabel)
      }
    }
  })
})

describe('Natori', () => {
  it("puts a 28\" rib cage on the 32 band, as Natori's own chart does", () => {
    const { bra } = matchFor(reference, 'natori')
    expect(bra!.size.band).toBe(32)
  })
})

