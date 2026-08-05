import type { Measurements } from './engine/types'

/**
 * Local profiles.
 *
 * NOT AUTHENTICATION. There is no server, no account and no password, because
 * there is nothing to authenticate against — everything here is written to this
 * browser's localStorage and is readable by anyone using this browser. A
 * password field would imply a security guarantee that does not exist, so there
 * isn't one. The sign-in UI is a profile picker.
 *
 * Turning this into real accounts means adding a backend (Supabase and Firebase
 * both give email auth plus a row-per-user store out of the box) and moving
 * these read/write calls behind it. The shape below is deliberately close to
 * what a `profiles` table row would be so that swap is mechanical.
 */

export interface Profile {
  name: string
  measurements: Measurements
  unit: 'in' | 'cm'
  trustedBottoms: string[]
  trustedBras: string[]
  updatedAt: string
}

const STORE_KEY = 'minus.profiles'
const ACTIVE_KEY = 'minus.activeProfile'

function readStore(): Record<string, Profile> {
  try {
    const raw = localStorage.getItem(STORE_KEY)
    return raw ? (JSON.parse(raw) as Record<string, Profile>) : {}
  } catch {
    // Private browsing, disabled storage, or corrupt JSON. Behave as if empty
    // rather than taking the app down over a saved preference.
    return {}
  }
}

function writeStore(store: Record<string, Profile>): void {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(store))
  } catch {
    /* storage unavailable or full; the session still works, it just won't persist */
  }
}

export function listProfiles(): Profile[] {
  return Object.values(readStore()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export function getProfile(name: string): Profile | null {
  return readStore()[name] ?? null
}

export function saveProfile(profile: Omit<Profile, 'updatedAt'>): Profile {
  const saved: Profile = { ...profile, updatedAt: new Date().toISOString() }
  const store = readStore()
  store[saved.name] = saved
  writeStore(store)
  return saved
}

export function deleteProfile(name: string): void {
  const store = readStore()
  delete store[name]
  writeStore(store)
  if (getActiveName() === name) setActiveName(null)
}

export function getActiveName(): string | null {
  try {
    return localStorage.getItem(ACTIVE_KEY)
  } catch {
    return null
  }
}

export function setActiveName(name: string | null): void {
  try {
    if (name === null) localStorage.removeItem(ACTIVE_KEY)
    else localStorage.setItem(ACTIVE_KEY, name)
  } catch {
    /* no-op */
  }
}
