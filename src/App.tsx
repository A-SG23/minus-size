import { useEffect, useMemo, useRef, useState } from 'react'
import BottomsPanel from './components/BottomsPanel'
import BraPanel from './components/BraPanel'
import Landing from './components/Landing'
import Lookbook from './components/Lookbook'
import MeasurementForm, { PRESETS } from './components/MeasurementForm'
import MissMinusPanel from './components/MissMinusPanel'
import ProportionPanel from './components/ProportionPanel'
import RememberMe from './components/RememberMe'
import type { RememberStatus } from './components/RememberMe'
import SiteHeader, { NAV } from './components/SiteHeader'
import type { Route } from './components/SiteHeader'
import { BOTTOM_BRANDS } from './data/bottomBrands'
import { BRA_BRANDS } from './data/braBrands'
import { recommendBottoms } from './engine/bottoms'
import { recommendBras } from './engine/bra'
import { assessPetite } from './engine/petite'
import { computeProfile } from './engine/proportions'
import type { Measurements } from './engine/types'
import { canSave, forget, hasStoredSession, loadSaved, profileStoreConfigured, save } from './api/profileStore'

/*
 * Accounts are deliberately absent. The one thing remembered is opt-in: a
 * shopper who ticks "Remember my measurements on this device" is signed in
 * anonymously and their measurements saved under RLS (api/profileStore.ts).
 * `src/profile.ts`, `ProfileBar` and `TrustedBrandsPanel` are older,
 * browser-only profile code, still in the repo and not wired up.
 */

/** Wait this long after the last keystroke before saving. */
const SAVE_DEBOUNCE_MS = 800

const ROUTES: Route[] = ['home', ...NAV.map((n) => n.id)]

const initialRoute = (): Route => {
  try {
    const hash = window.location.hash.replace('#', '')
    return (ROUTES as string[]).includes(hash) ? (hash as Route) : 'home'
  } catch {
    return 'home'
  }
}

/** replaceState throws in a sandboxed frame; a deep link is not worth a crash. */
function writeHash(route: Route): void {
  try {
    window.history.replaceState(null, '', route === 'home' ? '#' : `#${route}`)
  } catch {
    /* no-op */
  }
}

const PAGE_TITLE: Record<Exclude<Route, 'home'>, string> = {
  ask: 'Ask Miss Minus',
  proportions: 'Proportion Profile',
  bras: 'Bras',
  bottoms: 'Bottoms',
  lookbook: 'Lookbook',
}

/** Pages driven by the wearer's measurements, and so shown with the form.
 *
 * `ask` belongs here for the same reason as the rest: the agent is sent these
 * exact numbers, so the form beside it is the one place to check what it was
 * asked about before trusting what it answered. */
const MEASURED: Route[] = ['ask', 'proportions', 'bras', 'bottoms']

export default function App() {
  const [measurements, setMeasurements] = useState<Measurements>(PRESETS[0].m)
  const [unit, setUnit] = useState<'in' | 'cm'>('in')
  const [route, setRoute] = useState<Route>(initialRoute)
  const [remember, setRemember] = useState(false)
  const [rememberStatus, setRememberStatus] = useState<RememberStatus>('idle')
  /** The measurements last saved, so loading them does not save them straight back. */
  const lastSaved = useRef<string | null>(null)

  // A returning shopper who opted in gets their measurements back.
  useEffect(() => {
    let cancelled = false
    loadSaved()
      .then((saved) => {
        if (cancelled || !saved) return
        lastSaved.current = JSON.stringify(saved)
        setMeasurements(saved)
        setRemember(true)
      })
      .catch(() => {
        /* Not fatal: the form keeps its defaults and saving can be retried. */
      })
    return () => {
      cancelled = true
    }
  }, [])

  // While opted in, save each change once the shopper pauses.
  useEffect(() => {
    if (!remember || !canSave(measurements)) return
    const key = JSON.stringify(measurements)
    if (key === lastSaved.current) return
    const timer = window.setTimeout(() => {
      setRememberStatus('saving')
      save(measurements)
        .then(() => {
          lastSaved.current = key
          setRememberStatus('saved')
        })
        .catch(() => {
          setRememberStatus('error')
          // The first save signs in. If that failed there is nothing saved,
          // so the box should not claim otherwise.
          if (!hasStoredSession()) setRemember(false)
        })
    }, SAVE_DEBOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [remember, measurements])

  const changeRemember = (on: boolean) => {
    setRemember(on)
    setRememberStatus('idle')
    if (on) return
    lastSaved.current = null
    forget().catch(() => {
      setRememberStatus('error')
      setRemember(true)
    })
  }

  const profile = useMemo(() => computeProfile(measurements), [measurements])
  const bras = useMemo(() => recommendBras(profile, BRA_BRANDS), [profile])
  const bottoms = useMemo(() => recommendBottoms(profile, BOTTOM_BRANDS), [profile])
  const petite = useMemo(() => assessPetite(measurements, bras.recommended), [measurements, bras.recommended])

  const navigate = (next: Route) => {
    setRoute(next)
    writeHash(next)
    try {
      window.scrollTo({ top: 0 })
    } catch {
      /* no-op */
    }
  }

  return (
    <div className={`app${route === 'home' ? ' app-home' : ''}`}>
      <SiteHeader route={route} onNavigate={navigate} />

      {route === 'home' ? (
        <Landing />
      ) : (
        <main className="page">
          <h2 className="page-title">{PAGE_TITLE[route]}</h2>

          {MEASURED.includes(route) ? (
            <div className="page-body">
              <aside className="sidebar">
                <MeasurementForm
                  value={measurements}
                  unit={unit}
                  onUnitChange={setUnit}
                  onChange={setMeasurements}
                  footer={
                    profileStoreConfigured && (
                      <RememberMe checked={remember} status={rememberStatus} onChange={changeRemember} />
                    )
                  }
                />
              </aside>

              <div className="content">
                {route === 'ask' && <MissMinusPanel measurements={measurements} />}
                {route === 'proportions' && <ProportionPanel profile={profile} assessment={petite} />}
                {route === 'bras' && <BraPanel result={bras} />}
                {route === 'bottoms' && <BottomsPanel result={bottoms} />}
              </div>
            </div>
          ) : (
            <Lookbook />
          )}

          <footer className="site-footer">
            <p>
              Real women&apos;s sizing data continues to be collected. Made for real people :){' '}
              <span className="nowrap">Figures are for adults 18 and over.</span>
            </p>
          </footer>
        </main>
      )}
    </div>
  )
}
