import type { BreastShape, Measurements, RootWidth } from '../engine/types'

export const PRESETS: { id: string; label: string; blurb: string; m: Measurements }[] = [
  {
    id: 'reference-wearer',
    label: '5\'4.5" reference wearer',
    blurb:
      'Real measurements from the wearer behind the fit records: 22" waist, 28" hip, 29" underbust, 31" bust, 31" inseam. Meets all four frame criteria at ordinary height — petite horizontally, not vertically. Wears Aeropostale 000 exclusively.',
    m: {
      heightIn: 64.5,
      underbustIn: 28,
      bustIn: 30,
      waistIn: 22,
      hipIn: 28,
      inseamIn: 31,
      armscyeIn: 11.5,
      upperArmIn: 10,
      breastShape: 'shallow',
      rootWidth: 'wide',
      // Large on this scale, which is not the same scale as art class's tier
      // names. Their Medium is that range's standard A coverage; the reading
      // here is against a normal cup of the same volume, and standard 32A and
      // 32AA cups are reported as not covering.
      breastFootprint: 'large',
      // Wears a 32 band on a 28" rib cage, which is the relaxed end.
      bandFit: 'relaxed',
      risePreference: 'low',
    },
  },
  {
    id: 'tall-petite',
    label: '5\'5" short-inseam',
    blurb:
      'Average height with a short inseam, so the extra length sits in the torso. Falls between the petite and standard blocks — petite rises run too short, standard inseams run too long.',
    m: {
      heightIn: 65,
      underbustIn: 29,
      bustIn: 32,
      waistIn: 25,
      hipIn: 34.5,
      inseamIn: 28,
      waistToFloorIn: 39,
      breastShape: 'shallow',
      rootWidth: 'narrow',
    },
  },
  {
    id: 'classic-petite',
    label: '5\'0" petite height + frame',
    blurb: 'Petite on both axes — the body the petite block is actually drafted for.',
    m: {
      heightIn: 60,
      underbustIn: 29,
      bustIn: 34,
      waistIn: 26,
      hipIn: 35,
      inseamIn: 27,
      waistToFloorIn: 37,
      breastShape: 'average',
      rootWidth: 'average',
    },
  },
  {
    id: 'long-torso',
    label: '5\'7" long torso',
    blurb: 'Standard height with the length in the torso rather than the leg.',
    m: {
      heightIn: 67,
      underbustIn: 31,
      bustIn: 37,
      waistIn: 29,
      hipIn: 39,
      inseamIn: 29,
      waistToFloorIn: 40,
      breastShape: 'full-on-bottom',
      rootWidth: 'wide',
    },
  },
]

const SHAPES: { value: BreastShape; label: string }[] = [
  { value: 'shallow', label: 'Shallow / even' },
  { value: 'average', label: 'Average' },
  { value: 'full-on-top', label: 'Full on top' },
  { value: 'full-on-bottom', label: 'Full on bottom' },
]

const ROOTS: { value: RootWidth; label: string }[] = [
  { value: 'narrow', label: 'Narrow (close-set)' },
  { value: 'average', label: 'Average' },
  { value: 'wide', label: 'Wide (wide-set)' },
]

const FOOTPRINTS: { value: NonNullable<Measurements['breastFootprint']>; label: string }[] = [
  { value: 'small', label: 'Small — cups usually cover easily' },
  { value: 'medium', label: 'Medium' },
  { value: 'large', label: 'Large — cups of the right volume still do not cover' },
]

const FOOTPRINT_HINT =
  'How much chest-wall area the breast covers, separate from how far it projects. Choosing Large adds a cup letter, because the tape measures projection and says nothing about area.'

const BAND_FITS: { value: NonNullable<Measurements['bandFit']>; label: string }[] = [
  { value: 'snug', label: 'Snug — band at your rib cage measurement' },
  { value: 'standard', label: 'Standard — about 2" above it' },
  { value: 'relaxed', label: 'Relaxed — about 4" above it' },
]

const RISES: { value: NonNullable<Measurements['risePreference']>; label: string }[] = [
  { value: 'any', label: 'No preference — judge each style on its own terms' },
  { value: 'low', label: 'Low rise' },
  { value: 'mid', label: 'Mid rise' },
  { value: 'high', label: 'High rise' },
]

interface FieldProps {
  id: keyof Measurements
  label: string
  hint: string
  value: number | undefined
  optional?: boolean
  unit: 'in' | 'cm'
  onChange: (v: number | undefined) => void
}

const CM = 2.54

function Field({ id, label, hint, value, optional, unit, onChange }: FieldProps) {
  const shown = value === undefined ? '' : unit === 'cm' ? (value * CM).toFixed(1) : String(value)
  return (
    <div className="field">
      <label htmlFor={id}>
        {label}
        {optional && <span className="optional">optional</span>}
      </label>
      <div className="input-wrap">
        <input
          id={id}
          type="number"
          inputMode="decimal"
          step={unit === 'cm' ? 0.5 : 0.25}
          value={shown}
          onChange={(e) => {
            const raw = e.target.value
            if (raw === '') return onChange(undefined)
            const n = Number(raw)
            if (Number.isNaN(n)) return
            onChange(unit === 'cm' ? Number((n / CM).toFixed(3)) : n)
          }}
        />
        <span className="suffix">{unit}</span>
      </div>
      <p className="hint">{hint}</p>
    </div>
  )
}

interface Props {
  value: Measurements
  unit: 'in' | 'cm'
  onUnitChange: (u: 'in' | 'cm') => void
  onChange: (m: Measurements) => void
}

export default function MeasurementForm({ value, unit, onUnitChange, onChange }: Props) {
  const set = <K extends keyof Measurements>(key: K, v: Measurements[K]) => onChange({ ...value, [key]: v })
  const setNum = (key: keyof Measurements) => (v: number | undefined) => {
    if (key === 'waistToFloorIn') return set('waistToFloorIn', v)
    if (v === undefined || v <= 0) return
    onChange({ ...value, [key]: v })
  }

  return (
    <form className="measurement-form" onSubmit={(e) => e.preventDefault()}>
      <div className="form-head">
        <h2>Your measurements</h2>
        <div className="unit-toggle" role="group" aria-label="Units">
          {(['in', 'cm'] as const).map((u) => (
            <button key={u} type="button" className={u === unit ? 'active' : ''} onClick={() => onUnitChange(u)}>
              {u}
            </button>
          ))}
        </div>
      </div>

      <div className="presets">
        {PRESETS.map((p) => (
          <button key={p.id} type="button" title={p.blurb} onClick={() => onChange(p.m)}>
            {p.label}
          </button>
        ))}
      </div>

      <fieldset>
        <legend>Frame</legend>
        <Field id="heightIn" label="Height" hint="Barefoot." value={value.heightIn} unit={unit} onChange={setNum('heightIn')} />
        <Field
          id="inseamIn"
          label="Inseam"
          hint="Crotch to floor, barefoot."
          value={value.inseamIn}
          unit={unit}
          onChange={setNum('inseamIn')}
        />
        <Field
          id="waistToFloorIn"
          label="Waist to floor"
          hint="Natural waist to floor. The highest-value optional measurement — it makes every rise number exact instead of estimated."
          value={value.waistToFloorIn}
          optional
          unit={unit}
          onChange={setNum('waistToFloorIn')}
        />
      </fieldset>

      <fieldset>
        <legend>Girths</legend>
        <Field
          id="underbustIn"
          label="Underbust"
          hint="Snug around the rib cage, directly under the bust."
          value={value.underbustIn}
          unit={unit}
          onChange={setNum('underbustIn')}
        />
        <Field id="bustIn" label="Bust" hint="Fullest point, standing, unpadded." value={value.bustIn} unit={unit} onChange={setNum('bustIn')} />
        <Field id="waistIn" label="Waist" hint="Natural waist — the narrowest point." value={value.waistIn} unit={unit} onChange={setNum('waistIn')} />
        <Field id="hipIn" label="Hip" hint="Fullest point of the hip and seat." value={value.hipIn} unit={unit} onChange={setNum('hipIn')} />
      </fieldset>

      <fieldset>
        <legend>Preferences</legend>
        <div className="field">
          <label htmlFor="risePreference">Rise you actually wear</label>
          <select
            id="risePreference"
            value={value.risePreference ?? 'any'}
            onChange={(e) => set('risePreference', e.target.value as Measurements['risePreference'])}
          >
            {RISES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
          <p className="hint">
            A low rise is not a failed high rise. With no preference set, each garment is judged against the rise class
            it is closest to.
          </p>
        </div>
      </fieldset>

      <fieldset>
        <legend>Shape hints</legend>
        <p className="hint">Optional, and only used for bra matching. Standard bra-fitting vocabulary.</p>
        <div className="field">
          <label htmlFor="breastShape">Breast shape</label>
          <select
            id="breastShape"
            value={value.breastShape ?? ''}
            onChange={(e) => set('breastShape', (e.target.value || undefined) as BreastShape | undefined)}
          >
            <option value="">Not sure</option>
            {SHAPES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="rootWidth">Root width</label>
          <select
            id="rootWidth"
            value={value.rootWidth ?? ''}
            onChange={(e) => set('rootWidth', (e.target.value || undefined) as RootWidth | undefined)}
          >
            <option value="">Not sure</option>
            {ROOTS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="breastFootprint">Footprint</label>
          <select
            id="breastFootprint"
            value={value.breastFootprint ?? ''}
            onChange={(e) =>
              set('breastFootprint', (e.target.value || undefined) as Measurements['breastFootprint'])
            }
          >
            <option value="">Not sure</option>
            {FOOTPRINTS.map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>
          <p className="hint">{FOOTPRINT_HINT}</p>
        </div>
        <div className="field">
          <label htmlFor="bandFit">Band tightness</label>
          <select
            id="bandFit"
            value={value.bandFit ?? 'standard'}
            onChange={(e) => set('bandFit', e.target.value as Measurements['bandFit'])}
          >
            {BAND_FITS.map((b) => (
              <option key={b.value} value={b.value}>
                {b.label}
              </option>
            ))}
          </select>
          <p className="hint">
            Bands stretch, so a 30 covers roughly a 28&quot; to 32&quot; rib cage. This moves your starting size along
            the sister family without changing the volume.
          </p>
        </div>
      </fieldset>
    </form>
  )
}
