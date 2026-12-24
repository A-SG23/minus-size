import type { BottomBrand } from '../engine/types.js'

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

// PacSun grades in one-inch waist steps rather than the usual 00/0/2 jumps,
// which is why it reaches sizes most brands never print.
const PACSUN_SIZES = ['22', '23', '24', '25', '26', '27', '28', '29', '30', '31', '32']
const PACSUN_PUBLISHED = ['23', '24', '25', '26', '27', '28', '29', '30', '31', '32']

/**
 * Aeropostale labels jeans by size plus a length letter — 000R is the size 000
 * in a regular inseam — and never by waist inches. A shopper will not find a
 * "22" on their site, so the engine must not name one. PacSun is the opposite
 * and labels purely by inches.
 *
 * The letter is a length, not a size: 000S, 000R and 000L share a waist, hip
 * and rise and differ only in inseam. The engine grades sizes, so the list holds
 * the R; which length to buy comes from a style's `lengths`, and the agent
 * prints 000S or 000L when the engine's inseam pick is one of those.
 */
const AERO_SIZES = ['000R', '00R', '0R', '2R', '4R', '6R', '8R', '10R', '12R']
/**
 * Every listed size is on their chart. 000 was once thought missing; the chart
 * received 2026-12-23 publishes it at 22.5" waist, 32.5" hip, which is exactly
 * what the grade below had estimated. See data/size_charts/aeropostale.json.
 */
const AERO_PUBLISHED = AERO_SIZES
const DENIM_SIZES = ['23', '24', '25', '26', '27', '28', '29', '30', '31', '32']
const REVICE_SIZES = ['22', '23', '24', '25', '26', '27', '28', '29', '30', '31', '32', '33', '34', '35', '36']
const ALPHA_SIZES = ['00', '0', '2', '4', '6', '8', '10', '12', '14']

export const BOTTOM_BRANDS: BottomBrand[] = [
  {
    id: 'pacsun',
    name: 'PacSun',
    url: 'https://www.pacsun.com/womens/jeans/',
    sizeSystem: 'denim-numeric',
    sizeLabels: PACSUN_SIZES,
    publishedLabels: PACSUN_PUBLISHED,
    // Published chart: size 23 = 24" waist / 34.5" hip, size 24 = 25" / 35.5".
    // Waist runs one inch above the size label, a clean 1" grade to size 29,
    // which this grade reproduces exactly. From 30 up the chart steps 1.5", so
    // the graded 30–32 run up to 1.5" small, all past the 30" waist scope.
    // See data/size_charts/pacsun.json.
    anchor: { label: '24', waistIn: 25.0, hipIn: 35.5, frontRiseIn: 10.0 },
    grade: { waistIn: 1.0, hipIn: 1.0, frontRiseIn: 0.125 },
    inseamOptions: [31, 33.25, 35],
    styles: [
      {
        name: 'Kaia Ultimate Low Rise',
        frontRiseIn: 7,
        inseamOptions: [31, 33.25, 35],
        // Regular is the measured 33.25"; the listing says 33". Short and long
        // are the listing's.
        lengths: { S: 31, R: 33.25, L: 35 },
        confidence: 'verified',
        note: 'Measured off an owned pair in size 22: 7" front rise, 33.25" regular inseam, 26" waistband, 32" hip. The listing gives a 7.5" rise, a 22.5" leg opening and 31" short, 33" regular, 35" long. Baggy, ultra-slouchy leg. The lowest rise PacSun sells, and still an inch above a true super low.',
      },
      {
        name: 'Low Rise',
        frontRiseIn: 8.5,
        inseamOptions: [31, 33.25, 35],
        confidence: 'verified',
        note: 'Measured off an owned pair in size 22: 8.5" front rise, 33.25" regular inseam, 26" waistband, 32" hip. Reaches the navel on a 5\'4.5" wearer, so it wears as a mid rise despite the name.',
      },
      {
        name: 'Casey Low Rise Baggy',
        frontRiseIn: 9.25,
        inseamOptions: [31, 33, 35],
        lengths: { S: 31, R: 33, L: 35 },
        confidence: 'verified',
        note: 'Published product spec: 9.25" rise, 22.25" leg opening, in 31" short, 33" regular and 35" long. Baggy, ultra-slouchy leg. Baggy cuts run a taller rise than fitted low-rise styles.',
      },
      {
        name: 'Mid rise',
        frontRiseIn: 10.0,
        inseamOptions: [31, 33.25, 35],
        confidence: 'sourced',
        note: 'Wearer reports about 10". Resale listings categorise PacSun mid rise as 8.5–10.5".',
      },
      {
        name: 'Light Mom Jean',
        frontRiseIn: 11.0,
        inseamOptions: [24.5, 26.5, 28.5],
        lengths: { S: 24.5, R: 26.5, L: 28.5 },
        confidence: 'verified',
        note: 'Published product spec: 11" rise, relaxed and tapered, in 24.5" short, 26.5" regular and 28.5" long.',
      },
      {
        name: 'Light High Waisted Straight Leg',
        frontRiseIn: 12.0,
        inseamOptions: [25, 27, 29],
        lengths: { S: 25, R: 27, L: 29 },
        confidence: 'verified',
        note: 'Published product spec: 12" rise, in 25" short, 27" regular and 29" long.',
      },
    ],
    petiteLine: false,
    stretchIn: 1.25,
    fitNotes: [
      'Grades in one-inch waist steps rather than 00/0/2, and stocks a 22 on essentially every jean even though the chart starts at 23.',
      'Inseam varies enormously by style: the Casey baggy runs 31/33/35 while the Mom jean runs 24.5/26.5/28.5. Check the style, not the brand.',
      'Styles carry women\'s names and the rise varies far more by style than by size, so check the named style rather than the brand.',
    ],
    confidence: 'verified',
    sourceNote:
      'Waist and hip transcribed from PacSun\'s published chart (sizes 23 and up; data/size_charts/pacsun.json). The Casey rise, leg opening and three lengths, and the Kaia\'s short and long, are REAL published product specs. The Kaia Ultimate Low Rise and Low Rise are MEASURED off owned pairs in size 22 (7" and 8.5" front rise, 33.25" regular inseam). The mid-rise figure remains a first-hand wearer report. Size 22 is stocked but sits below the published chart.',
    source: 'https://www.pacsun.com/sizechart-womens-jeans.html',
  },
  {
    id: 'aeropostale',
    name: 'Aeropostale',
    url: 'https://www.aeropostale.com',
    sizeSystem: 'alpha-numeric',
    sizeLabels: AERO_SIZES,
    // Their chart: 000 = 22.5" waist / 32.5" hip; 00–0 = 23.5–24.5 / 33.5–34.5;
    // 2–4 = 25.5–26.5 / 35.5–36.5; 6–8 = 27.5–28.5 / 37.5–38.5. One inch per
    // size from 000 to 8, which this grade reproduces exactly. From 10 up the
    // chart steps 1.5" in the waist, so the graded 10R and 12R run 0.5–1" small;
    // both are at or past the 30" waist scope.
    anchor: { label: '0R', waistIn: 24.5, hipIn: 34.5, frontRiseIn: 10.5 },
    grade: { waistIn: 1.0, hipIn: 1.0, frontRiseIn: 0.125 },
    inseamOptions: [26, 28, 30, 31],
    publishedLabels: AERO_PUBLISHED,
    styles: [
      {
        name: 'Super Low-Rise',
        // Measured 6" on an owned 000R. Aeropostale lists 7.75" at size 6, five
        // sizes up, and the wearer confirms the rise climbs with size: 0.35" a
        // size joins the two.
        frontRiseIn: 6,
        riseGrade: { fromLabel: '000R', perSizeIn: 0.35 },
        // Worn lengths, which outrank the listing: the regular is sold as 32.5"
        // and washes down to 31" on the wearer's own pairs. Long 33" is hers;
        // short 29" applies the listing's 2" step to her regular.
        inseamOptions: [29, 31, 33],
        lengths: { S: 29, R: 31, L: 33 },
        confidence: 'verified',
        note: 'Measured off an owned 000R pair: 6" front rise, 31" inseam, 26" waistband and 31.25" hip, the band sitting at the hip and pelvic bone. The reference fit for a petite frame — no alteration of any kind. The listing gives a 7.75" rise at size 6 and a 32.5" regular inseam that washes down to 31".',
      },
      {
        name: 'Super Low-Rise Skater Jorts',
        // Cut on the jean's block, so it grades the same way.
        frontRiseIn: 6,
        riseGrade: { fromLabel: '000R', perSizeIn: 0.35 },
        inseamOptions: [15.5],
        confidence: 'verified',
        note: 'Measured off an owned pair in size 22. Identical to the super low-rise jean at the waist, hip and rise; only the inseam differs at 15.5". Within this block the waist, hip and rise hold across the line and only length changes.',
      },
      {
        name: 'Super Low-Rise Baggy Wide Leg',
        // Published at a size 6. The jean's 0.35" a size is ASSUMED here too, so
        // a 000 is graded to 8" rather than handed the size 6's 9.75".
        frontRiseIn: 9.75,
        riseGrade: { fromLabel: '6R', perSizeIn: 0.35 },
        inseamOptions: [29.5],
        confidence: 'verified',
        note: 'Published product spec: 9.75" rise measured on a size 6, with a 29.5" regular inseam at size 000. Baggy wide-leg cuts run a much taller rise than the fitted super low-rise.',
      },
    ],
    petiteLine: true,
    stretchIn: 1.5,
    fitNotes: [
      'Their published chart pairs a size 0 waist of 24.5" with a 34.5" hip — a 10" designed drop, which is the number to check your own hip drop against.',
      'Labels by size and length letter (000R is a size 000 regular), never by waist inches. The letter is the inseam: on the Super Low-Rise the short is 29", the regular 31" and the long 33", all at the same waist and hip.',
      'Their chart puts a 000 at a 32.5" hip, and a verified fit record says it wears well on a 30" hip with no gap at all. A super low-rise waistband sits on the hip, so the chart\'s waist-to-hip drop overstates the gap on this cut.',
      'Also publishes a separate curvy-fit hip column, roughly an inch fuller at the same waist.',
    ],
    confidence: 'verified',
    sourceNote:
      'Waist and hip for every listed size transcribed from Aeropostale\'s own chart, 000 included (data/size_charts/aeropostale.json). The Super Low-Rise rise is measured from an owned 000R; its three lengths are the wearer\'s worn figures. The brand-level inseam options are ESTIMATED and only apply to a style with no specs.',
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
    styles: [
      {
        name: 'Curve Love Ultra High Rise 90s Straight',
        frontRiseIn: 11.5,
        inseamOptions: [23, 25, 27, 29, 31],
        confidence: 'verified',
        note: 'Published product spec: 11.5" ultra high rise, fitted at the top and easing through the thigh into a straight leg.',
      },
    ],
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
    inseamOptions: [26.5, 27.5, 29, 29.5, 31],
    styles: [
      {
        name: 'The Low-Key Jean',
        frontRiseIn: 9.625,
        inseamOptions: [31],
        confidence: 'verified',
        note: 'Published product spec: 9.625" front rise, 31" inseam.',
      },
      {
        name: 'The Mid-Way Jean',
        frontRiseIn: 10.375,
        inseamOptions: [31],
        confidence: 'verified',
        note: 'Published product spec: 10.375" front rise, wide full-length leg, 31" inseam.',
      },
      {
        name: 'The Original Cheeky Jean',
        frontRiseIn: 11.75,
        inseamOptions: [26.5],
        confidence: 'verified',
        note: 'Published product spec: 11.75" rise, 26.5" ankle inseam.',
      },
      {
        name: 'The Way-High Slim Jean',
        frontRiseIn: 12.0,
        inseamOptions: [29, 31],
        confidence: 'verified',
        note: 'Published product spec: 12" front rise, 29" ankle and 31" regular inseams.',
      },
      {
        name: 'The Way-High Jean',
        frontRiseIn: 12.5,
        inseamOptions: [27.5, 29.5],
        confidence: 'verified',
        note: 'Published product spec: 12.5" rise, straight leg, 27.5" and 29.5" inseams.',
      },
    ],
    petiteLine: false,
    stretchIn: 0.75,
    fitNotes: [
      'Publishes a front rise and inseam on every product page, which is why five styles here carry real specs.',
      'Rise spans 9.625" to 12.5" across the range, so the style matters far more than the size.',
    ],
    confidence: 'sourced',
    sourceNote:
      'All five style rises and inseams are REAL published product specs. The waist/hip anchor and grade are still ESTIMATED.',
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
  {
    id: 'revice',
    name: 'Revice',
    // No confirmed official URL yet, so a search rather than a guessed domain.
    url: 'https://duckduckgo.com/?q=Revice+Denim',
    sizeSystem: 'denim-numeric',
    sizeLabels: REVICE_SIZES,
    // Revice publishes garment measurements only: hip, rise and inseam, plus a
    // "top jean circumference" that is the waistband laid round (30" on a 23).
    // There is no body waist on the chart at all, so every size is marked as an
    // estimate and the engine damps its waist-gap figure to match.
    publishedLabels: [],
    // waistIn is ESTIMATED at size + 1", the rule PacSun and Madewell both
    // publish. It is deliberately not the 30" top circumference: that is a
    // garment figure, and a 22" waist told it is a 30" is the error this
    // project exists to avoid. Hip and rise are as published, and the rise is
    // graded by size on their own chart, 8" at a 23 rising 0.25" a size.
    anchor: { label: '23', waistIn: 24, hipIn: 34, frontRiseIn: 8 },
    grade: { waistIn: 1.0, hipIn: 1.0, frontRiseIn: 0.25 },
    inseamOptions: [34],
    petiteLine: false,
    // Unknown. Zero claims no give it may not have.
    stretchIn: 0,
    fitNotes: [
      'Every size comes in one length, a 34" inseam.',
      'Their chart starts at 23, with a 34" hip and a 30" top opening. The wearer reports a 22 too, with a 29" opening, so the 22 here is graded.',
      'Rise is graded by size: 8" at a 23, up 0.25" a size to 11.25" at a 36.',
      'What Revice calls the waist is the top opening of a super low jean, which sits below the navel, not at the natural waist. Size these by the hip.',
    ],
    confidence: 'estimated',
    sourceNote:
      'Hip, rise and inseam transcribed from Revice\'s own chart (data/size_charts/revice.json). The chart measures the garment; whether its hip is the garment\'s or the body\'s is unconfirmed. The body waist is ESTIMATED: Revice does not publish one.',
    source: 'https://duckduckgo.com/?q=Revice+Denim+size+chart',
  },
]
