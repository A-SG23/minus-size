export type Route = 'home' | 'ask' | 'proportions' | 'bras' | 'bottoms' | 'lookbook'

export const NAV: { id: Exclude<Route, 'home'>; label: string }[] = [
  { id: 'ask', label: 'Ask Miss Minus' },
  { id: 'proportions', label: 'Proportion Profile' },
  { id: 'bras', label: 'Bras' },
  { id: 'bottoms', label: 'Bottoms' },
  { id: 'lookbook', label: 'Lookbook' },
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
