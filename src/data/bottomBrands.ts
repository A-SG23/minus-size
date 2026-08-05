import type { BottomBrand } from '../engine/types'

/**
 * Bottoms brand data.
 *
 * Stored as one anchor size plus a grade rule, which is how real charts are
 * built — a single drafted sample size, graded up and down. Where a brand
 * publishes a range per row (Aeropostale pairs 00–0, 2–4 and so on), the anchor
 * takes the upper value of its row and the grade takes the row's own step.
 *
 * `confidence` applies to the anchor and grade. Rise and inseam confidence is
 * called out separately in `sourceNote`, because those two are the numbers this
 * product actually turns on and they are the hardest to source: rise is a
 * garment spec that appears on product pages, not body charts.
 */

const AERO_SIZES = ['000', '00', '0', '2', '4', '6', '8', '10', '12']
/** What their chart actually publishes. 000 is stocked but not on the chart. */
const AERO_PUBLISHED = ['00', '0', '2', '4', '6', '8', '10', '12']
const DENIM_SIZES = ['23', '24', '25', '26', '27', '28', '29', '30', '31', '32']
const ALPHA_SIZES = ['00', '0', '2', '4', '6', '8', '10', '12', '14']

export const BOTTOM_BRANDS: BottomBrand[] = [
  {
    id: 'aeropostale',
    name: 'Aeropostale',
    url: 'https://www.aeropostale.com',
    sizeSystem: 'alpha-numeric',
    sizeLabels: AERO_SIZES,
    // Their chart: 00–0 = 23.5–24.5" waist / 33.5–34.5" hip; 2–4 = 25.5–26.5 /
    // 35.5–36.5; 6–8 = 27.5–28.5 / 37.5–38.5. One inch per size at the small end.
    anchor: { label: '0', waistIn: 24.5, hipIn: 34.5, frontRiseIn: 10.5 },
    grade: { waistIn: 1.0, hipIn: 1.0, frontRiseIn: 0.125 },
    inseamOptions: [26, 28, 30, 31],
    publishedLabels: AERO_PUBLISHED,
    styles: [
      {
        name: 'Super low-rise regular',
        frontRiseIn: 6,
        inseamOptions: [31],
        confidence: 'verified',
        note: 'Measured off an owned pair in size 000: 6" front rise, 31" inseam, 27" waistband sitting just above the hip.',
      },
    ],
    petiteLine: true,
    stretchIn: 1.5,
    fitNotes: [
      'Their published chart pairs a size 0 waist of 24.5" with a 34.5" hip — a 10" designed drop, which is the number to check your own hip drop against.',
      'Stocks a 000 below the published chart. The waist and hip shown for it here are extrapolated and a verified fit record says the extrapolated hip is several inches too generous.',
      'Also publishes a separate curvy-fit hip column, roughly an inch fuller at the same waist.',
    ],
    confidence: 'verified',
    sourceNote:
      'Waist and hip for 00 and up transcribed from Aeropostale\'s own chart. The super low-rise style specs are measured from an owned garment. Other inseam options are ESTIMATED.',
    source: 'https://www.aeropostale.com/size-charts/womens-size-chart.html',
  },
  {
    id: 'madewell-petite',
    name: 'Madewell Petite',
    url: 'https://www.madewell.com',
    sizeSystem: 'denim-numeric',
    sizeLabels: DENIM_SIZES,
    // A size 27 fits a 28" waist and ~36" hip, so waist = label + 1.
    anchor: { label: '26', waistIn: 27.0, hipIn: 35.0, frontRiseIn: 10.0 },
    grade: { waistIn: 1.0, hipIn: 1.0, frontRiseIn: 0.125 },
    inseamOptions: [26.5, 27.5, 28],
    petiteLine: true,
    stretchIn: 1.5,
    fitNotes: [
      'Petite is the standard fit with a 2" shorter inseam, defined for heights 5\'3" and under and inseams 29" and under.',
      'Published petite rises: Perfect Vintage 10" at a 26.5" inseam, Petite Wide-Leg 9.75" at a 27.5" inseam.',
      'Because petite shortens the leg by a fixed 2", the rise does not come down proportionally on every style.',
    ],
    confidence: 'sourced',
    sourceNote:
      'Rise and inseam are REAL published garment specs from Madewell petite product pages. Waist/hip anchor is derived from their stated size-27-fits-28"-waist rule, not transcribed from the chart.',
    source: 'https://www.madewell.com/womens/denim/',
  },
  {
    id: 'jcrew-petite',
    name: 'J.Crew Petite',
    url: 'https://www.jcrew.com',
    sizeSystem: 'alpha-numeric',
    sizeLabels: ALPHA_SIZES,
    anchor: { label: '4', waistIn: 27.0, hipIn: 37.0, frontRiseIn: 10.75 },
    grade: { waistIn: 1.25, hipIn: 1.25, frontRiseIn: 0.125 },
    inseamOptions: [24, 28.5],
    petiteLine: true,
    stretchIn: 1.0,
    fitNotes: [
      'Petite slim wide jean: 10.75" rise, 24" inseam cropped and 28.5" full length.',
      'The two inseams are far apart — there is no middle length in this style.',
    ],
    confidence: 'sourced',
    sourceNote:
      'Rise 10.75" and both inseams are REAL published specs for the petite slim wide jean. Waist/hip anchor is ESTIMATED.',
    source: 'https://www.jcrew.com/r/size-charts',
  },
  {
    id: 'anntaylor-petite',
    name: 'Ann Taylor Petite',
    url: 'https://www.anntaylor.com',
    sizeSystem: 'alpha-numeric',
    sizeLabels: ALPHA_SIZES,
    anchor: { label: '4', waistIn: 27.5, hipIn: 37.5, frontRiseIn: 10.0 },
    grade: { waistIn: 1.25, hipIn: 1.25, frontRiseIn: 0.125 },
    inseamOptions: [25.5, 27, 28.5],
    petiteLine: true,
    stretchIn: 1.25,
    fitNotes: [
      'Petite pants inseam runs about 28.5" against 31" in the regular line — a 2.5" reduction.',
      'Petite is defined as 5\'4" and under, which is the industry line rather than a frame measurement.',
      'Style inseams vary widely: straight leg 25.5–27", crop 21–23", bootcut and flare 28–31".',
    ],
    confidence: 'sourced',
    sourceNote: 'Inseams are REAL published figures. Rise and the waist/hip anchor are ESTIMATED.',
    source: 'https://www.anntaylor.com/size-chart',
  },
  {
    id: 'abercrombie-curve-love',
    name: 'Abercrombie Curve Love',
    url: 'https://www.abercrombie.com',
    sizeSystem: 'denim-numeric',
    sizeLabels: DENIM_SIZES,
    anchor: { label: '26', waistIn: 27.0, hipIn: 38.0, frontRiseIn: 11.5 },
    grade: { waistIn: 1.0, hipIn: 1.0, frontRiseIn: 0.125 },
    inseamOptions: [23, 25, 27, 29, 31],
    petiteLine: true,
    stretchIn: 1.5,
    fitNotes: [
      'Five lengths two inches apart — extra short, short, regular, long, extra long. Extra short is only stocked in sizes 23–30.',
      'Curve Love adds about 2" at the hip and thigh at the same waist, i.e. a deliberately larger designed hip drop.',
      'Length names are relative to each style, so a cropped jean stays cropped in every length.',
    ],
    confidence: 'sourced',
    sourceNote:
      'Size range 23–37, the five 2"-apart lengths, and the Curve Love +2" hip are REAL. Specific inseam inch values, rise and the waist anchor are ESTIMATED.',
    source: 'https://www.abercrombie.com/shop/us/womens-size-chart',
  },
  {
    id: 'reformation-petites',
    name: 'Reformation Petites',
    url: 'https://www.thereformation.com',
    sizeSystem: 'denim-numeric',
    sizeLabels: DENIM_SIZES,
    anchor: { label: '26', waistIn: 27.0, hipIn: 36.5, frontRiseIn: 11.0 },
    grade: { waistIn: 1.0, hipIn: 1.0, frontRiseIn: 0.125 },
    inseamOptions: [25, 26, 27],
    petiteLine: true,
    stretchIn: 1.0,
    fitNotes: ['Petite line is re-drafted rather than hemmed, so the rise comes down with the inseam.'],
    confidence: 'estimated',
    sourceNote: 'Nothing here is confirmed against Reformation\'s published chart.',
    source: 'https://www.thereformation.com',
  },
  {
    id: 'levis',
    name: "Levi's",
    url: 'https://www.levi.com',
    sizeSystem: 'denim-numeric',
    sizeLabels: DENIM_SIZES,
    anchor: { label: '26', waistIn: 27.5, hipIn: 37.0, frontRiseIn: 10.5 },
    grade: { waistIn: 1.0, hipIn: 1.0, frontRiseIn: 0.125 },
    inseamOptions: [27, 29, 30, 32],
    petiteLine: false,
    stretchIn: 1.0,
    fitNotes: ['Rise varies far more by style than by size — check the individual product spec.'],
    confidence: 'estimated',
    sourceNote: 'Not confirmed against Levi\'s published chart.',
    source: 'https://www.levi.com',
  },
  {
    id: 'agolde',
    name: 'AGOLDE',
    url: 'https://agolde.com',
    sizeSystem: 'denim-numeric',
    sizeLabels: DENIM_SIZES,
    anchor: { label: '26', waistIn: 27.0, hipIn: 36.5, frontRiseIn: 12.0 },
    grade: { waistIn: 1.0, hipIn: 1.0, frontRiseIn: 0.125 },
    inseamOptions: [26, 28, 29],
    petiteLine: false,
    stretchIn: 0.5,
    fitNotes: ['Mostly rigid or low-stretch fabric, so the waist has little give.', 'Tall rises across the range.'],
    confidence: 'estimated',
    sourceNote: 'Not confirmed.',
    source: 'https://agolde.com',
  },
  {
    id: 'everlane',
    name: 'Everlane',
    url: 'https://www.everlane.com',
    sizeSystem: 'denim-numeric',
    sizeLabels: DENIM_SIZES,
    anchor: { label: '26', waistIn: 27.5, hipIn: 37.5, frontRiseIn: 11.25 },
    grade: { waistIn: 1.0, hipIn: 1.0, frontRiseIn: 0.125 },
    inseamOptions: [27, 29, 31],
    petiteLine: false,
    stretchIn: 0.75,
    fitNotes: ['Publishes full garment measurements per style, which makes rise easy to verify per product.'],
    confidence: 'estimated',
    sourceNote: 'Not confirmed, but this brand is the cheapest to promote to verified because the specs are on every product page.',
    source: 'https://www.everlane.com',
  },
  {
    id: 'uniqlo',
    name: 'Uniqlo',
    url: 'https://www.uniqlo.com',
    sizeSystem: 'denim-numeric',
    sizeLabels: DENIM_SIZES,
    anchor: { label: '26', waistIn: 27.0, hipIn: 36.0, frontRiseIn: 10.75 },
    grade: { waistIn: 1.0, hipIn: 1.0, frontRiseIn: 0.125 },
    inseamOptions: [26, 28, 30],
    petiteLine: false,
    stretchIn: 1.25,
    fitNotes: ['Free in-store hemming, so a long inseam costs less here than the number suggests.'],
    confidence: 'estimated',
    sourceNote: 'Not confirmed.',
    source: 'https://www.uniqlo.com',
  },
  {
    id: 'mott-and-bow',
    name: 'Mott & Bow',
    url: 'https://mottandbow.com',
    sizeSystem: 'denim-numeric',
    sizeLabels: DENIM_SIZES,
    anchor: { label: '26', waistIn: 27.0, hipIn: 36.5, frontRiseIn: 11.0 },
    grade: { waistIn: 1.0, hipIn: 1.0, frontRiseIn: 0.125 },
    inseamOptions: [25, 26, 27, 28, 29, 30, 31, 32],
    petiteLine: false,
    stretchIn: 1.0,
    fitNotes: ['Inseam is selectable per order across a wide range, which removes the hem problem without a petite line.'],
    confidence: 'estimated',
    sourceNote: 'Not confirmed.',
    source: 'https://mottandbow.com',
  },
]
