export type Route = 'home' | 'proportions' | 'bras' | 'bottoms'

export const NAV: { id: Exclude<Route, 'home'>; label: string }[] = [
  { id: 'proportions', label: 'Proportion Profile' },
  { id: 'bras', label: 'Bras' },
  { id: 'bottoms', label: 'Bottoms' },
]

interface Props {
  route: Route
  onNavigate: (route: Route) => void
}

export default function SiteHeader({ route, onNavigate }: Props) {
  return (
    <header className="site-nav">
      <button type="button" className="wordmark" onClick={() => onNavigate('home')}>
        minus.
      </button>

      <nav aria-label="Sections">
        {NAV.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`nav-item${route === item.id ? ' current' : ''}`}
            aria-current={route === item.id ? 'page' : undefined}
            onClick={() => onNavigate(item.id)}
          >
            {item.label}
          </button>
        ))}
      </nav>
    </header>
  )
}
