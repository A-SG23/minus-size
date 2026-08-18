/**
 * Lookbook entries: an outfit photograph plus a breakdown of the petite pieces
 * worn in it.
 *
 * Empty on purpose. The Lookbook page renders its waiting message whenever this
 * array is empty and switches to the framed grid the moment there is anything
 * in it, so adding the first look is a data change and nothing else. No
 * placeholder entries — an empty gallery is honest, a fake one is not.
 *
 * Images go in as data URIs so the app still bundles to a single self-contained
 * page. `scripts/bundle-single-file.mjs` explains why that matters, and
 * `src/assets/landingImage.ts` is the worked example of the encoding step.
 */

export interface LookbookItem {
  /** The garment, as you would say it out loud. "Aeropostale 000 super low-rise". */
  label: string
  /** Why it works on a petite frame, or what to watch for. */
  detail: string
}

export interface LookbookEntry {
  id: string
  /** Data URI for the outfit photograph. */
  image: string
  alt: string
  title: string
  /** Optional one-line framing for the look. */
  caption?: string
  items: LookbookItem[]
}

export const LOOKBOOK: LookbookEntry[] = []
