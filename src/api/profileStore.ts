/*
 * Remembering a shopper's measurements across visits.
 *
 * Opt-in. Nothing is stored, and no Supabase identity is created, until the
 * shopper ticks "Remember my measurements on this device". Ticking it signs this
 * browser in anonymously (a real auth.uid() with no email or password) and saves
 * one row to `user_profiles`, whose RLS policies let that uid reach its own row
 * and no other. Unticking deletes the row and signs out.
 *
 * Only the publishable key reaches the browser. It is public by design: what it
 * can touch is decided by RLS, and `user_profiles` is closed to all but its
 * owner. The service-role key never leaves the agent.
 *
 * supabase-js is loaded on demand, so a visitor who never opts in never
 * downloads it.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { Measurements } from '../engine/types'

const SUPABASE_URL: string = import.meta.env?.VITE_SUPABASE_URL?.trim() || ''
const PUBLISHABLE_KEY: string = import.meta.env?.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() || ''

/** Off until both variables are set, so the site works the same without them. */
export const profileStoreConfigured = Boolean(SUPABASE_URL && PUBLISHABLE_KEY)

/** Where supabase-js keeps the session. Fixed so it can be checked without loading the library. */
export const SESSION_STORAGE_KEY = 'minus-auth'

/**
 * Engine field -> `user_profiles` column. The agent reads the same row through
 * the same mapping (agent/nodes/profile.py); a test holds the two in step.
 */
export const PROFILE_COLUMNS = {
  heightIn: 'height_in',
  underbustIn: 'underbust_in',
  bustIn: 'bust_in',
  waistIn: 'waist_in',
  hipIn: 'hip_in',
  inseamIn: 'inseam_in',
  waistToFloorIn: 'waist_to_floor_in',
  breastShape: 'breast_shape',
  rootWidth: 'root_width',
  breastFootprint: 'breast_footprint',
  bandFit: 'band_fit',
  risePreference: 'rise_preference',
  armscyeIn: 'armscye_in',
  upperArmIn: 'upper_arm_in',
} as const satisfies Record<keyof Measurements, string>

type Field = keyof typeof PROFILE_COLUMNS
const FIELDS = Object.keys(PROFILE_COLUMNS) as Field[]

/**
 * The bounds `user_profiles_plausible_inches` enforces. A row outside them is
 * refused by Postgres, so it is not sent: the last good save stands until the
 * form holds something saveable again.
 */
const BOUNDS: Partial<Record<Field, [number, number]>> = {
  heightIn: [36, 96],
  underbustIn: [18, 60],
  bustIn: [20, 70],
  waistIn: [18, 70],
  hipIn: [20, 80],
  inseamIn: [18, 45],
}

export function canSave(m: Measurements): boolean {
  for (const [field, [lo, hi]] of Object.entries(BOUNDS) as [Field, [number, number]][]) {
    const v = m[field]
    if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi) return false
  }
  return m.bustIn >= m.underbustIn
}

/** Every column, so clearing an optional field in the form clears it in the row. */
export function toRow(m: Measurements): Record<string, string | number | null> {
  const row: Record<string, string | number | null> = {}
  for (const field of FIELDS) {
    const v = m[field]
    row[PROFILE_COLUMNS[field]] = v === undefined || v === null || (v as unknown) === '' ? null : v
  }
  return row
}

export function fromRow(row: Record<string, unknown>): Measurements {
  const m: Record<string, unknown> = {}
  for (const field of FIELDS) {
    const v = row[PROFILE_COLUMNS[field]]
    if (v === null || v === undefined) continue
    // Postgres numeric can arrive as a string; every inch field is numeric.
    m[field] = field.endsWith('In') ? Number(v) : v
  }
  return m as unknown as Measurements
}

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

/** True when this browser has opted in before. Checked without loading supabase-js. */
export function hasStoredSession(): boolean {
  return profileStoreConfigured && Boolean(storage()?.getItem(SESSION_STORAGE_KEY))
}

let clientPromise: Promise<SupabaseClient> | null = null

function client(): Promise<SupabaseClient> {
  if (!profileStoreConfigured) return Promise.reject(new Error('Saving measurements is not configured.'))
  clientPromise ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
      auth: {
        storageKey: SESSION_STORAGE_KEY,
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    }),
  )
  return clientPromise
}

/*
 * Saves and deletes run one at a time, in order. Without this, a save still in
 * flight when the shopper unticks could land after the delete and leave a row
 * behind that nobody is signed in to remove.
 */
let queue: Promise<unknown> = Promise.resolve()
function serial<T>(task: () => Promise<T>): Promise<T> {
  const next = queue.then(task, task)
  queue = next.catch(() => undefined)
  return next
}

/** The saved measurements, or null when this browser has none. */
export async function loadSaved(): Promise<Measurements | null> {
  if (!hasStoredSession()) return null
  const sb = await client()
  const { data: auth } = await sb.auth.getSession()
  if (!auth.session) return null
  const { data, error } = await sb
    .from('user_profiles')
    .select(Object.values(PROFILE_COLUMNS).join(','))
    .eq('user_id', auth.session.user.id)
    .maybeSingle()
  if (error) throw error
  return data ? fromRow(data as unknown as Record<string, unknown>) : null
}

/** Save, signing this browser in anonymously first if it has not been. */
export function save(m: Measurements): Promise<void> {
  return serial(async () => {
    const sb = await client()
    let { data: auth } = await sb.auth.getSession()
    if (!auth.session) {
      const { data, error } = await sb.auth.signInAnonymously()
      if (error) throw error
      auth = { session: data.session }
    }
    const session = auth.session
    if (!session) throw new Error('Could not start a session.')
    const { error } = await sb
      .from('user_profiles')
      .upsert(
        { ...toRow(m), user_id: session.user.id, updated_at: new Date().toISOString() },
        { onConflict: 'user_id' },
      )
    if (error) throw error
  })
}

/** Delete the saved row and sign this browser out. */
export function forget(): Promise<void> {
  return serial(async () => {
    if (!hasStoredSession()) return
    const sb = await client()
    const { data: auth } = await sb.auth.getSession()
    if (auth.session) {
      const { error } = await sb.from('user_profiles').delete().eq('user_id', auth.session.user.id)
      if (error) throw error
    }
    await sb.auth.signOut()
  })
}

/**
 * The opted-in shopper's access token, for Miss Minus to verify, or null.
 * Never throws: without a token the agent simply answers anonymously.
 */
export async function accessToken(): Promise<string | null> {
  if (!hasStoredSession()) return null
  try {
    const sb = await client()
    const { data } = await sb.auth.getSession()
    return data.session?.access_token ?? null
  } catch {
    return null
  }
}
