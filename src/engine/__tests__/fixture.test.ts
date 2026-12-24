/*
 * Writes the contract fixture the Python client is validated against.
 *
 * The engine is TypeScript and the agent is Python, so the two sides describe
 * the same payload twice. This test records what the TypeScript side actually
 * produces; agent/tests/test_engine_contract.py validates that recording with
 * its Pydantic models. A field renamed on one side therefore fails a test
 * rather than surfacing as a confident wrong answer in production.
 *
 * Regenerate with `npm test`. Commit the result: it is synthetic.
 */

import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { handler } from '../../../api/engine'

/* Synthetic body, not anyone's measurements — the fixture is committed. */
const SYNTHETIC = {
  heightIn: 63,
  underbustIn: 30,
  bustIn: 33,
  waistIn: 25,
  hipIn: 34,
  inseamIn: 30,
  breastShape: 'average',
  rootWidth: 'average',
  breastFootprint: 'medium',
  bandFit: 'standard',
  risePreference: 'mid',
}

async function post(body: unknown): Promise<Response> {
  return handler(
    new Request('http://localhost/api/engine', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  )
}

describe('engine endpoint', () => {
  it('answers a well-formed request and records the fixture', async () => {
    const res = await post({ measurements: SYNTHETIC, category: 'both' })
    expect(res.status).toBe(200)

    const payload = await res.json()
    expect(payload.bras.matches.length).toBeGreaterThan(0)
    expect(payload.bottoms.matches.length).toBeGreaterThan(0)
    // The alteration must be present: the agent reports it rather than deriving it.
    expect(payload.bottoms.matches[0]).toHaveProperty('hemIn')
    // Citation fields the agent depends on.
    expect(payload.bottoms.matches[0].brand).toHaveProperty('sourceNote')
    expect(payload.bottoms.matches[0].size).toHaveProperty('waistIn')

    const out = resolve(__dirname, '../../../agent/tests/fixtures/engine_response.json')
    mkdirSync(dirname(out), { recursive: true })
    writeFileSync(out, JSON.stringify(payload, null, 2) + '\n')
  })

  /*
   * Height is the only reliable sentinel for a unit mix-up: 36-96 inches is
   * 91-244 cm, so any plausible cm height is out of range. The waist cannot be
   * checked this way, because a 64 cm waist is also a plausible 64" waist.
   */
  it('rejects a height sent in centimetres', async () => {
    const res = await post({ measurements: { ...SYNTHETIC, heightIn: 160 } })
    expect(res.status).toBe(422)
    expect((await res.json()).error).toMatch(/centimetres/)
  })

  it('rejects a transposed bust and underbust', async () => {
    const res = await post({ measurements: { ...SYNTHETIC, bustIn: 29, underbustIn: 33 } })
    expect(res.status).toBe(422)
    expect((await res.json()).error).toMatch(/swapped/)
  })

  it('reports an unknown brand rather than answering on no data', async () => {
    // Daze has no chart. Revice was the example here until its chart arrived.
    const res = await post({ measurements: SYNTHETIC, brandId: 'daze' })
    expect(res.status).toBe(404)
    const body = await res.json()
    expect(body.error).toBe('unknown brandId')
    expect(body.knownBottomBrands).toContain('pacsun')
  })
})

describe('a named style', () => {
  // Found live 2026-12-23: "the PacSun Kaia in the long" was answered with the
  // numbers of PacSun's 8.5" Low Rise, the brand's best-scoring style.
  it('scores only that style', async () => {
    const res = await post({
      measurements: SYNTHETIC,
      brandId: 'pacsun',
      styleName: 'Kaia Ultimate Low Rise',
      category: 'bottoms',
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.bottoms.matches).toHaveLength(1)
    expect(body.bottoms.matches[0].style.name).toBe('Kaia Ultimate Low Rise')
    expect(body.bottoms.matches[0].style.lengths).toEqual({ S: 31, R: 33.25, L: 35 })
  })

  it('leaves the engine to pick when no style is named', async () => {
    const res = await post({ measurements: SYNTHETIC, brandId: 'pacsun', category: 'bottoms' })
    const body = await res.json()
    expect(body.bottoms.matches).toHaveLength(1)
  })

  it('reports a style the brand does not have rather than answering for another', async () => {
    const res = await post({
      measurements: SYNTHETIC,
      brandId: 'pacsun',
      styleName: 'Kaia',
      category: 'bottoms',
    })
    expect(res.status).toBe(404)
    const body = await res.json()
    expect(body.error).toBe('unknown styleName')
    expect(body.knownStyles).toContain('Kaia Ultimate Low Rise')
  })

  it('needs a brand', async () => {
    const res = await post({ measurements: SYNTHETIC, styleName: 'Low Rise' })
    expect(res.status).toBe(422)
  })

  it('lists every style name in the catalogue the agent parses against, and records it', async () => {
    const res = await handler(new Request('http://localhost/api/engine'))
    const body = await res.json()
    const pacsun = body.brands.bottoms.find((b: { id: string }) => b.id === 'pacsun')
    expect(pacsun.styles).toContain('Kaia Ultimate Low Rise')
    const revice = body.brands.bottoms.find((b: { id: string }) => b.id === 'revice')
    expect(revice.styles).toEqual([])

    // The agent's style resolver is tested against these real names, not a copy.
    const out = resolve(__dirname, '../../../agent/tests/fixtures/engine_catalogue.json')
    writeFileSync(out, JSON.stringify(body.brands, null, 2) + '\n')
  })
})

describe('the waist rule', () => {
  const waist = (waistIn: number) => post({ measurements: { ...SYNTHETIC, waistIn } })

  it.each([18, 22, 25, 30])('accepts %i" as a waist in scope', async (w) => {
    expect((await waist(w)).status).toBe(200)
  })

  it.each([
    [64, 25.2],
    [46, 18.1],
    [76, 29.9],
  ])('reads %i as centimetres and suggests %s inches', async (given, asInches) => {
    const res = await waist(given)
    expect(res.status).toBe(422)
    const body = await res.json()
    expect(body.code).toBe('waist_looks_like_cm')
    expect(body.detail.asInches).toBeCloseTo(asInches, 1)
  })

  it.each([31, 34, 45])('asks about %i, which is wrong in either unit', async (given) => {
    // Above the 30" scope as inches, and below the 46 cm floor as centimetres.
    const res = await waist(given)
    expect(res.status).toBe(422)
    expect((await res.json()).code).toBe('waist_unclear')
  })

  it.each([10, 90, 200])('asks about %i, out of range either way', async (given) => {
    expect((await waist(given)).status).toBe(422)
    expect((await (await waist(given)).json()).code).toBe('waist_unclear')
  })
})
