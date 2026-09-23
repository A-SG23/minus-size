/**
 * Captions for the lookbook: what is worn in each photograph.
 *
 * The photographs themselves live in `assets/lookbookImages.ts` and render
 * without any of this. An entry here attaches a caption to the image whose `id`
 * it matches, so captions can be written one look at a time and a photograph
 * with nothing written for it yet simply shows on its own.
 */

export interface LookbookItem {
  /** The garment, as you would say it out loud. "Aeropostale 000 super low-rise". */
  label: string
  /** Why it works on a petite frame, or what to watch for. */
  detail: string
}

export interface LookbookEntry {
  /** Must match the `id` of an entry in assets/lookbookImages.ts. */
  id: string
  alt: string
  title: string
  /** Optional one-line framing for the look. */
  caption?: string
  items: LookbookItem[]
}

export const LOOKBOOK: LookbookEntry[] = []
