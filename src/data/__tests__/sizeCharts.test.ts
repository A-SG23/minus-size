import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildChart } from '../../engine/bottoms'
import { BOTTOM_BRANDS } from '../bottomBrands'
import { BRA_BRANDS } from '../braBrands'

/*
 * data/size_charts holds what each brand published; src/data holds what the
 * engine computes with. They are two files about one fact, so they are checked
 * against each other here. A transcription fixed in one place and not the other
 * fails this file rather than quietly shipping two answers.
 */

const CHARTS = resolve(__dirname, '../../../data/size_charts')

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const chart = (name: string): any => JSON.parse(readFileSync(resolve(CHARTS, `${name}.json`), 'utf8'))

const bottom = (id: string) => BOTTOM_BRANDS.find((b) => b.id === id)!
const bra = (id: string) => BRA_BRANDS.find((b) => b.id === id)!
const style = (brandId: string, name: string) => bottom(brandId).styles!.find((s) => s.name === name)!

/** The tool's waist scope. Rows past it are recorded but not graded exactly. */
const WAIST_SCOPE_IN = 30

describe('every chart belongs to a brand the engine knows', () => {
  const files = readdirSync(CHARTS).filter((f) => f.endsWith('.json'))

  it.each(files)('%s', (file) => {
    const { brand_id: id, category } = chart(file.replace('.json', ''))
    const known = category === 'bra' ? BRA_BRANDS : BOTTOM_BRANDS
    expect(known.map((b) => b.id)).toContain(id)
  })
})

describe('the graded charts reproduce the published ones inside the scope', () => {
  it('Aeropostale, 000 through 8', () => {
    const graded = buildChart(bottom('aeropostale'))
    let checked = 0
    for (const row of chart('aeropostale').body_chart.rows) {
      row.numeric.forEach((size: string, i: number) => {
        if (row.waist_in[i] >= WAIST_SCOPE_IN) return
        const g = graded.find((r) => r.label === `${size}R`)
        if (!g) return
        expect(g.waistIn, `${size} waist`).toBe(row.waist_in[i])
        expect(g.hipIn, `${size} hip`).toBe(row.hip_in[i])
        checked++
      })
    }
    expect(checked).toBe(7)
  })

  it('PacSun, 23 through 29', () => {
    const graded = buildChart(bottom('pacsun'))
    const rows = chart('pacsun').body_chart.rows.filter((r: { waist_in: number }) => r.waist_in <= WAIST_SCOPE_IN)
    expect(rows).toHaveLength(7)
    for (const row of rows) {
      const g = graded.find((r) => r.label === row.size)!
      expect(g.waistIn, `${row.size} waist`).toBe(row.waist_in)
      expect(g.hipIn, `${row.size} hip`).toBe(row.hip_in)
    }
  })

  it('marks every Aeropostale size as published, 000 included', () => {
    expect(bottom('aeropostale').publishedLabels).toContain('000R')
  })
})

describe('Revice is read from the garment, and never as a body', () => {
  const rows = chart('revice').garment_chart.rows
  const graded = buildChart(bottom('revice'))

  it('carries every published hip and rise, at every size', () => {
    // The chart's rows, plus the 22 the wearer reports, which is graded.
    const extra = chart('revice').extra_sizes.map((x: { size: string }) => x.size)
    expect(graded.map((r) => r.label)).toEqual([...extra, ...rows.map((r: { size: string }) => r.size)])
    for (const row of rows) {
      const g = graded.find((r) => r.label === row.size)!
      expect(g.hipIn, `${row.size} hip`).toBe(row.hip_in)
      expect(g.frontRiseIn, `${row.size} rise`).toBe(row.front_rise_in)
    }
  })

  it('sells one 34-inch length', () => {
    expect(bottom('revice').inseamOptions).toEqual([34])
  })

  it('never writes the waistband into the body waist', () => {
    // The 30" top circumference on a 23 is a waistband. In waistIn it would
    // tell a 22" waist it is a 30".
    for (const row of rows) {
      const g = graded.find((r) => r.label === row.size)!
      expect(g.waistIn).not.toBe(row.top_circumference_in)
      expect(g.waistIn).toBeLessThan(row.top_circumference_in - 4)
    }
  })

  it('publishes no body waist, so no size counts as published', () => {
    expect(bottom('revice').publishedLabels).toEqual([])
  })

  it('grades the 22 to the top opening the wearer reports', () => {
    // 29" is her figure for a 22. Graded one size below the 23, the top
    // circumference would be 29" too, which is what makes the graded hip and
    // rise for the 22 believable.
    const [extra] = chart('revice').extra_sizes
    expect(extra.top_circumference_in).toBe(rows[0].top_circumference_in - 1)
    const g = graded.find((r) => r.label === '22')!
    expect(g.hipIn).toBe(33)
    expect(g.frontRiseIn).toBe(7.75)
  })
})

describe('style specs agree with the chart they came from', () => {
  it('Aeropostale Super Low-Rise takes the worn lengths, not the listed ones', () => {
    const c = chart('aeropostale').styles[0]
    expect(c.engine_uses).toBe('worn')
    expect(style('aeropostale', c.engine_style).lengths).toEqual(c.worn.inseam_in)
  })

  it('Kaia takes the measured rise and regular, and the listed short and long', () => {
    const c = chart('pacsun').styles.find((s: { name: string }) => s.name === 'Kaia Ultimate Low Rise')
    const s = style('pacsun', c.engine_style)
    expect(s.frontRiseIn).toBe(c.measured.front_rise_in)
    expect(s.lengths).toEqual({ S: c.published.inseam_in.S, R: c.measured.inseam_regular_in, L: c.published.inseam_in.L })
  })

  it('Casey takes the listing whole', () => {
    const c = chart('pacsun').styles.find((s: { name: string }) => s.name === 'Casey Low Rise')
    const s = style('pacsun', c.engine_style)
    expect(s.frontRiseIn).toBe(c.published.front_rise_in)
    expect(s.lengths).toEqual(c.published.inseam_in)
  })

  it('names a length only for an inseam the style actually sells', () => {
    // The engine picks among inseamOptions; lengths only names them. If the
    // two disagree, the agent would name a length the engine never chose.
    for (const brand of BOTTOM_BRANDS) {
      for (const s of brand.styles ?? []) {
        if (!s.lengths) continue
        const named = Object.values(s.lengths).sort((a, b) => a - b)
        expect([...s.inseamOptions].sort((a, b) => a - b), `${brand.id} ${s.name}`).toEqual(named)
      }
    }
  })
})

describe('bra tables and ranges agree with the charts', () => {
  it("Auden's table is its chart, row for row", () => {
    const expected = chart('auden').size_tables[0].bands.flatMap(
      (b: { band: number; underbust_in: [number, number]; rows: { size: string; bust_in: number }[] }) =>
        b.rows.map((r) => ({
          label: r.size,
          band: b.band,
          underbustIn: (b.underbust_in[0] + b.underbust_in[1]) / 2,
          overbustIn: r.bust_in,
        })),
    )
    expect(bra('auden').sizeTable).toEqual(expected)
  })

  it('Natori starts at the smallest band its chart lists', () => {
    const bands = chart('natori').size_tables[0].rows.map((r: { band: number }) => r.band)
    expect(bra('natori').bandRange).toEqual([Math.min(...bands), Math.max(...bands)])
  })

  it("Natori's cups are the wearer's rule applied to its bust ranges, AA to DD", () => {
    const LETTERS = ['AA', 'A', 'B', 'C', 'D', 'DD', 'DDD', 'G']
    const rows = chart('natori').size_tables[0].rows
    const indices: number[] = []
    for (const row of rows) {
      for (const cup of row.cups_derived) {
        // Half an inch a cup over the band number: +0.5 is AA.
        const index = Math.round((cup.bust_in - row.band) * 2) - 1
        expect(cup.size).toBe(`${row.band}${LETTERS[index]}`)
        indices.push(index)
      }
    }
    expect(bra('natori').cupRange).toEqual([Math.min(...indices), Math.max(...indices)])
  })

  it("Hanes starts at the girls' charts' 30 band", () => {
    const bands = chart('hanes').size_tables[0].rows.map((r: { band: number }) => r.band)
    expect(bra('hanes').bandRange[0]).toBe(Math.min(...bands))
  })
})
