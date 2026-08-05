import { useEffect, useMemo, useState } from 'react'
import BottomsPanel from './components/BottomsPanel'
import BraPanel from './components/BraPanel'
import MeasurementForm, { PRESETS } from './components/MeasurementForm'
import ProfileBar from './components/ProfileBar'
import ProportionPanel from './components/ProportionPanel'
import TrustedBrandsPanel from './components/TrustedBrandsPanel'
import { getActiveName, getProfile, listProfiles, saveProfile, setActiveName } from './profile'
import type { Profile } from './profile'
import { BOTTOM_BRANDS } from './data/bottomBrands'
import { BRA_BRANDS } from './data/braBrands'
import { BOTTOM_BRAND_OPTIONS, BRA_BRAND_OPTIONS } from './data/trustedBrands'
import { recommendBottoms } from './engine/bottoms'
import { recommendBras } from './engine/bra'
import { assessPetite } from './engine/petite'
import { computeProfile } from './engine/proportions'
import type { Measurements } from './engine/types'

type Tab = 'proportions' | 'bras' | 'bottoms' | 'brands'

const TABS: { id: Tab; label: string }[] = [
  { id: 'proportions', label: 'Proportion profile' },
  { id: 'bras', label: 'Bras' },
  { id: 'bottoms', label: 'Bottoms' },
  { id: 'brands', label: 'Your brands' },
]

const initialTab = (): Tab => {
  try {
    const fromHash = window.location.hash.replace('#', '')
    return TABS.some((t) => t.id === fromHash) ? (fromHash as Tab) : 'proportions'
  } catch {
    return 'proportions'
  }
}

/** replaceState throws in a sandboxed frame; a deep link is not worth a crash. */
function writeHash(id: Tab): void {
  try {
    window.history.replaceState(null, '', `#${id}`)
  } catch {
    /* no-op */
  }
}

export default function App() {
  const [measurements, setMeasurements] = useState<Measurements>(PRESETS[0].m)
  const [unit, setUnit] = useState<'in' | 'cm'>('in')
  const [tab, setTab] = useState<Tab>(initialTab)
  const [trustedBottoms, setTrustedBottoms] = useState<string[]>([])
  const [trustedBras, setTrustedBras] = useState<string[]>([])
  const [active, setActive] = useState<Profile | null>(null)
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [dirty, setDirty] = useState(false)

  // Restore the last-used profile on load.
  useEffect(() => {
    setProfiles(listProfiles())
    const name = getActiveName()
    if (!name) return
    const p = getProfile(name)
    if (!p) return
    setActive(p)
    setMeasurements(p.measurements)
    setUnit(p.unit)
    setTrustedBottoms(p.trustedBottoms)
    setTrustedBras(p.trustedBras)
  }, [])

  const signIn = (name: string) => {
    const existing = getProfile(name)
    if (existing) {
      setActive(existing)
      setMeasurements(existing.measurements)
      setUnit(existing.unit)
      setTrustedBottoms(existing.trustedBottoms)
      setTrustedBras(existing.trustedBras)
      setDirty(false)
    } else {
      // New profile: keep whatever is on screen and save it under the new name.
      const created = saveProfile({
        name,
        measurements,
        unit,
        trustedBottoms,
        trustedBras,
      })
      setActive(created)
      setDirty(false)
    }
    setActiveName(name)
    setProfiles(listProfiles())
  }

  const signOut = () => {
    setActive(null)
    setActiveName(null)
    // Selections belong to the profile, not the browser session. They stay
    // saved under the profile and come back on the next sign-in.
    setTrustedBottoms([])
    setTrustedBras([])
    setDirty(false)
    setProfiles(listProfiles())
  }

  const save = () => {
    if (!active) return
    const saved = saveProfile({ name: active.name, measurements, unit, trustedBottoms, trustedBras })
    setActive(saved)
    setProfiles(listProfiles())
    setDirty(false)
  }

  const editMeasurements = (m: Measurements) => {
    setMeasurements(m)
    setDirty(true)
  }

  const editUnit = (u: 'in' | 'cm') => {
    setUnit(u)
    setDirty(true)
  }

  const editTrusted = (next: { bottoms: string[]; bras: string[] }) => {
    setTrustedBottoms(next.bottoms)
    setTrustedBras(next.bras)
    setDirty(true)
  }

  const selectTab = (id: Tab) => {
    setTab(id)
    writeHash(id)
  }

  // Survey option ids are not engine brand ids, so map across before scoring.
  const trustedBraEngineIds = useMemo(
    () => BRA_BRAND_OPTIONS.filter((o) => trustedBras.includes(o.id) && o.engineId).map((o) => o.engineId!),
    [trustedBras],
  )
  const trustedBottomEngineIds = useMemo(
    () => BOTTOM_BRAND_OPTIONS.filter((o) => trustedBottoms.includes(o.id) && o.engineId).map((o) => o.engineId!),
    [trustedBottoms],
  )

  const profile = useMemo(() => computeProfile(measurements), [measurements])
  const bras = useMemo(() => recommendBras(profile, BRA_BRANDS, trustedBraEngineIds), [profile, trustedBraEngineIds])
  const bottoms = useMemo(
    () => recommendBottoms(profile, BOTTOM_BRANDS, trustedBottomEngineIds),
    [profile, trustedBottomEngineIds],
  )
  const petite = useMemo(() => assessPetite(measurements, bras.recommended), [measurements, bras.recommended])

  return (
    <div className="app">
      <header className="site-header">
        <div className="brand">
          <h1>minus.</h1>
          <p className="tagline">Petite is a frame, not a height.</p>
        </div>
        <p className="thesis">
          The industry treats petite as a block for heights 5&apos;3&quot; and under, but focusing purely on height is
          the wrong axis. Petite is a <strong>frame</strong>: a 24&quot; waist, a 32&quot; rib cage, and B cup or
          smaller. This frame can arrive at any height, and petite height is a separate, optional axis. This tool
          considers both body girth and height, keeps them apart, and matches brands against your proportions using
          meticulously scraped data as well as surveys from women who have shared the sizes they wear.
        </p>
      </header>

      <ProfileBar
        active={active}
        profiles={profiles}
        dirty={dirty}
        onSignIn={signIn}
        onSignOut={signOut}
        onSave={save}
      />

      <div className="disclaimer" role="note">
        <strong>Prototype.</strong> Real women&apos;s sizing data continues to be collected. Made for real people,
        powered by real people.
      </div>

      <div className="layout">
        <aside className="sidebar">
          <MeasurementForm value={measurements} unit={unit} onUnitChange={editUnit} onChange={editMeasurements} />
        </aside>

        <main className="content">
          <nav className="tabs" role="tablist">
            {TABS.map((t) => (
              <button
                key={t.id}
                role="tab"
                aria-selected={tab === t.id}
                className={tab === t.id ? 'active' : ''}
                onClick={() => selectTab(t.id)}
              >
                {t.label}
              </button>
            ))}
          </nav>

          {tab === 'proportions' && <ProportionPanel profile={profile} assessment={petite} />}
          {tab === 'bras' && <BraPanel result={bras} />}
          {tab === 'bottoms' && <BottomsPanel result={bottoms} />}
          {tab === 'brands' && (
            <TrustedBrandsPanel
              bottoms={trustedBottoms}
              bras={trustedBras}
              signedIn={Boolean(active)}
              saved={Boolean(active) && !dirty}
              onChange={editTrusted}
              onSave={save}
            />
          )}
        </main>
      </div>

      <footer className="site-footer">
        <p>
          Brand coverage: {BRA_BRANDS.length} bra brands, {BOTTOM_BRANDS.length} bottoms brands, each carrying its own
          confidence level. See <code>docs/QUANTITIES.md</code> for every quantity, formula and source, and{' '}
          <code>docs/PRODUCT.md</code> for the roadmap.
        </p>
      </footer>
    </div>
  )
}
