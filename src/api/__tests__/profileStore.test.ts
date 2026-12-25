import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  PROFILE_COLUMNS,
  accessToken,
  canSave,
  fromRow,
  hasStoredSession,
  profileStoreConfigured,
  toRow,
} from '../profileStore'
import { ask } from '../missMinus'
import type { Measurements } from '../../engine/types'

/*
 * Remembering measurements. The network half needs a live Supabase project and
 * is checked by hand (docs/DEPLOY.md); what is tested here is what can break
 * silently: the row shape, which rows Postgres would refuse, and that the
 * browser and the agent agree on the column names.
 */

const REPO = resolve(__dirname, '../../..')

const BODY: Measurements = {
  heightIn: 64.5,
  underbustIn: 28,
  bustIn: 30,
  waistIn: 22,
  hipIn: 30,
  inseamIn: 31,
  bandFit: 'relaxed',
  breastFootprint: 'large',
  breastShape: 'shallow',
  rootWidth: 'wide',
  risePreference: 'low',
}

describe('the row', () => {
  it('round-trips through toRow and fromRow', () => {
    expect(fromRow(toRow(BODY))).toEqual(BODY)
  })

  it('writes every column, so clearing a field in the form clears it in the row', () => {
    const row = toRow(BODY)
    expect(Object.keys(row).sort()).toEqual(Object.values(PROFILE_COLUMNS).sort())
    expect(row.waist_to_floor_in).toBeNull()
  })

  it('reads numeric columns that arrive as strings', () => {
    const m = fromRow({ ...toRow(BODY), height_in: '64.50' })
    expect(m.heightIn).toBe(64.5)
  })

  it('never carries a user id of its own; the caller adds the session’s', () => {
    expect(toRow(BODY)).not.toHaveProperty('user_id')
  })
})

describe('canSave mirrors the table constraints', () => {
  it('accepts a real body', () => {
    expect(canSave(BODY)).toBe(true)
  })

  it('refuses a value outside the plausible-inches bounds', () => {
    expect(canSave({ ...BODY, heightIn: 170 })).toBe(false) // centimetres typed as inches
    expect(canSave({ ...BODY, inseamIn: Number.NaN })).toBe(false)
  })

  it('refuses a bust smaller than the rib cage', () => {
    expect(canSave({ ...BODY, bustIn: 27 })).toBe(false)
  })
})

describe('the browser and the agent agree on the columns', () => {
  it('matches agent/nodes/profile.py', () => {
    const py = readFileSync(resolve(REPO, 'agent/nodes/profile.py'), 'utf8')
    const block = py.split('PROFILE_COLUMNS: dict[str, str] = {')[1].split('}')[0]
    const pairs = [...block.matchAll(/"([a-z_]+)":\s*"([A-Za-z]+)"/g)].map(([, column, field]) => [field, column])
    expect(Object.fromEntries(pairs)).toEqual(PROFILE_COLUMNS)
  })

  it('names only columns that exist in user_profiles', () => {
    const sql = readFileSync(resolve(REPO, 'supabase/migrations/0003_users.sql'), 'utf8')
    for (const column of Object.values(PROFILE_COLUMNS)) {
      expect(sql).toMatch(new RegExp(`^\\s{2}${column}\\s`, 'm'))
    }
  })
})

// Skipped when a local .env sets the VITE_SUPABASE_* pair, which turns it on.
describe.skipIf(profileStoreConfigured)('without Supabase configured', () => {
  it('is off, and sends Miss Minus no token', async () => {
    expect(hasStoredSession()).toBe(false)
    expect(await accessToken()).toBeNull()

    let sent: RequestInit | undefined
    const fetchImpl = (async (_url: string, init?: RequestInit) => {
      sent = init
      return new Response(JSON.stringify({ thread_id: 't', questions_asked: 0, questions_remaining: 2, latency_ms: 1 }))
    }) as typeof fetch
    await ask({ threadId: 't', message: 'hi', measurements: BODY }, fetchImpl)
    expect(sent?.headers).toEqual({ 'content-type': 'application/json' })
  })
})
