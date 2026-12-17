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
import handler from '../../../api/engine'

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
    const res = await post({ measurements: SYNTHETIC, brandId: 'revice' })
    expect(res.status).toBe(404)
    const body = await res.json()
    expect(body.error).toBe('unknown brandId')
    expect(body.knownBottomBrands).toContain('pacsun')
  })
})
