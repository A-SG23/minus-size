/**
 * Captions for the lookbook: what is worn in each photograph.
 *
 * The photographs themselves live in `assets/lookbookImages.ts` and render
 * without any of this. An entry here attaches a caption to the image whose `id`
 * it matches, so captions can be written one look at a time and a photograph
 * with nothing written for it yet simply shows on its own.
 *
 * Brand names are kept lowercase as written rather than title-cased, which
 * suits the rest of the type on the page.
 */

export interface LookbookItem {
  /** The garment, as you would say it out loud. */
  item: string
  /** The size worn in it. */
  size: string
}

export interface LookbookEntry {
  /** Must match the `id` of an entry in assets/lookbookImages.ts. */
  id: string
  alt: string
  items: LookbookItem[]
}

export const LOOKBOOK: LookbookEntry[] = [
  {
    id: 'IMG_3872',
    alt: 'Mulberry button-down poplin top with black baggy wide-leg jeans',
    items: [
      { item: 'hollister mulberry button-down poplin top', size: 'XS' },
      { item: 'aeropostale super-low baggy wide leg black jeans', size: '000R' },
      { item: 'nike “team green” low dunks', size: '7' },
    ],
  },
  {
    id: 'IMG_4231',
    alt: 'Navy button-down poplin top with medium-wash baggy wide-leg jeans',
    items: [
      { item: 'hollister navy blue button-down poplin top', size: 'XS' },
      { item: 'aeropostale super-low baggy wide leg medium jeans', size: '000R' },
    ],
  },
  {
    id: 'IMG_4977',
    alt: 'Ribbed tank with baggy star-print jeans, outdoors against a brick wall',
    items: [
      { item: 'ambiance ribbed tank', size: 'S' },
      { item: 'aeropostale super-low baggy star jeans', size: '000R' },
      { item: 'goodfellow clog mules', size: '7' },
    ],
  },
  {
    id: 'IMG_4171',
    alt: 'Brown luxe sweater with denim skater jorts',
    items: [
      { item: 'cotton on brown luxe sweater', size: 'XS' },
      { item: 'aeropostale super-low skater jorts', size: '000R' },
    ],
  },
]
