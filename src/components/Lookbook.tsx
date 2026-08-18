import { LOOKBOOK } from '../data/lookbook'

export default function Lookbook() {
  if (LOOKBOOK.length === 0) {
    return (
      <div className="lookbook-waiting">
        <p>check in soon for inspo!</p>
      </div>
    )
  }

  return (
    <div className="lookbook">
      {LOOKBOOK.map((entry) => (
        <figure key={entry.id} className="look">
          <div className="look-frame">
            <img src={entry.image} alt={entry.alt} />
          </div>
          <figcaption>
            <h3>{entry.title}</h3>
            {entry.caption && <p className="look-caption">{entry.caption}</p>}
            <dl className="look-items">
              {entry.items.map((item) => (
                <div key={item.label}>
                  <dt>{item.label}</dt>
                  <dd>{item.detail}</dd>
                </div>
              ))}
            </dl>
          </figcaption>
        </figure>
      ))}
    </div>
  )
}
