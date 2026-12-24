import { useMemo, useState } from 'react'
import BottomsPanel from './components/BottomsPanel'
import BraPanel from './components/BraPanel'
import Landing from './components/Landing'
import Lookbook from './components/Lookbook'
import MeasurementForm, { PRESETS } from './components/MeasurementForm'
import MissMinusPanel from './components/MissMinusPanel'
import ProportionPanel from './components/ProportionPanel'
import SiteHeader, { NAV } from './components/SiteHeader'
import type { Route } from './components/SiteHeader'
import { BOTTOM_BRANDS } from './data/bottomBrands'
import { BRA_BRANDS } from './data/braBrands'
import { recommendBottoms } from './engine/bottoms'
import { recommendBras } from './engine/bra'
import { assessPetite } from './engine/petite'
import { computeProfile } from './engine/proportions'
import type { Measurements } from './engine/types'

/*
 * Accounts are deliberately absent for now. `src/profile.ts`,
 * `ProfileBar` and `TrustedBrandsPanel` are still in the repo and still work;
 * they are simply not wired up, pending a proper decision about storing
 * someone's body measurements.
 */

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
                <MeasurementForm value={measurements} unit={unit} onUnitChange={setUnit} onChange={setMeasurements} />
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
