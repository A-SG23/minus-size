import { BOTTOM_BRAND_OPTIONS, BRA_BRAND_OPTIONS } from '../data/trustedBrands'
import type { BrandOption } from '../data/trustedBrands'

interface Props {
  bottoms: string[]
  bras: string[]
  signedIn: boolean
  saved: boolean
  onChange: (next: { bottoms: string[]; bras: string[] }) => void
  onSave: () => void
}

interface GroupProps {
  title: string
  options: BrandOption[]
  selected: string[]
  onToggle: (id: string) => void
  onAll: () => void
  onNone: () => void
}

function Group({ title, options, selected, onToggle, onAll, onNone }: GroupProps) {
  const allOn = selected.length === options.length
  return (
    <section className="brand-group">
      <header>
        <h3>{title}</h3>
        <div className="brand-actions">
          <span className="brand-count">
            {selected.length} of {options.length}
          </span>
          <button type="button" onClick={allOn ? onNone : onAll}>
            {allOn ? 'Clear all' : 'Select all'}
          </button>
        </div>
      </header>
      <div className="brand-grid">
        {options.map((o) => {
          const on = selected.includes(o.id)
          return (
            <button
              key={o.id}
              type="button"
              className={`brand-chip${on ? ' on' : ''}`}
              aria-pressed={on}
              onClick={() => onToggle(o.id)}
            >
              <span aria-hidden="true" className="chip-mark">
                {on ? '✓' : '+'}
              </span>
              {o.name}
            </button>
          )
        })}
      </div>
    </section>
  )
}

export default function TrustedBrandsPanel({ bottoms, bras, signedIn, saved, onChange, onSave }: Props) {
  const toggle = (list: string[], id: string) =>
    list.includes(id) ? list.filter((x) => x !== id) : [...list, id]

  return (
    <div className="panel">
      <p className="headline">What brands provide the best and most reliable fit?</p>
      <p className="explainer">
        Pick every brand that has fit you well. Your answers are the only ground truth this tool has, and they are what
        the size predictions get checked against.
      </p>

      <Group
        title="Bras"
        options={BRA_BRAND_OPTIONS}
        selected={bras}
        onToggle={(id) => onChange({ bottoms, bras: toggle(bras, id) })}
        onAll={() => onChange({ bottoms, bras: BRA_BRAND_OPTIONS.map((o) => o.id) })}
        onNone={() => onChange({ bottoms, bras: [] })}
      />

      <Group
        title="Jeans and pants"
        options={BOTTOM_BRAND_OPTIONS}
        selected={bottoms}
        onToggle={(id) => onChange({ bottoms: toggle(bottoms, id), bras })}
        onAll={() => onChange({ bottoms: BOTTOM_BRAND_OPTIONS.map((o) => o.id), bras })}
        onNone={() => onChange({ bottoms: [], bras })}
      />

      <div className="save-row">
        <button type="button" className="primary large" onClick={onSave} disabled={!signedIn || saved}>
          {saved ? 'Saved' : 'Save'}
        </button>
        {!signedIn && <span className="save-note">Sign in at the top of the page to save your answers.</span>}
      </div>
    </div>
  )
}
