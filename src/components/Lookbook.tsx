import { LOOKBOOK_IMAGES } from '../assets/lookbookImages'
import { LOOKBOOK } from '../data/lookbook'

/**
 * Collage first, captions later.
 *
 * The photographs stand alone until the breakdown of what is worn in each is
 * written, so a look renders its caption block only once it has one in
 * `data/lookbook.ts`. Nothing shows a placeholder.
 */
export default function Lookbook() {
  if (LOOKBOOK_IMAGES.length === 0) {
    return (
      <div className="lookbook-waiting">
        <p>check in soon for inspo!</p>
      </div>
    )
  }

  const captions = new Map(LOOKBOOK.map((entry) => [entry.id, entry]))

  return (
    <div className="lookbook">
      {LOOKBOOK_IMAGES.map((image) => {
        const entry = captions.get(image.id)
        return (
          <figure key={image.id} className="look">
            <div className="look-frame">
              <img
                src={image.src}
                width={image.width}
                height={image.height}
                alt={entry?.alt ?? 'Outfit photograph'}
                loading="lazy"
              />
            </div>

            {entry && (
              <figcaption>
                <ul className="look-items">
                  {entry.items.map((item) => (
                    <li key={item.item}>
                      <span className="look-item">{item.item}</span>
                      <span className="look-size">{item.size}</span>
                    </li>
                  ))}
                </ul>
              </figcaption>
            )}
          </figure>
        )
      })}
    </div>
  )
}
