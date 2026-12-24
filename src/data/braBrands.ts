import type { BraBrand } from '../engine/types.js'

/**
 * Bra brand data.
 *
 * `confidence` is per brand and means what it says:
 *   verified  — the band/cup range came from the brand's own published guide
 *   sourced   — from a fit guide, press page or review aggregator
 *   estimated — no source found; the range is a working guess
 *
 * `bandRunsIn`   positive = band runs loose, wearer usually sizes down
 * `cupRunsSteps` positive = cups run large in volume, in cup letters
 *
 * Both of those are still weak across the board. Only CUUP and Aerie have any
 * published or widely-reported directional statement; the rest are zeroed
 * rather than guessed, because a wrong offset is worse than no offset.
 */
// Panache / Cleo was removed on 2026-12-21. Its range starts at a C cup and runs
// to a K; minus. is for a B cup and under, and the brand's own entry conceded it
// was "outside the frame criteria used here". Carrying a brand that cannot dress
// the user makes the catalogue look bigger and the recommendations worse.

export const BRA_BRANDS: BraBrand[] = [
  {
    id: 'halobliss',
    name: 'Halobliss',
    url: 'https://www.amazon.com/s?k=halobliss+bra',
    bandRange: [28, 42],
    // AAA sits at -1 on the shared index, below AA.
    cupRange: [-1, 5],
    bandRunsIn: 0,
    cupRunsSteps: 0,
    wireWidth: 'average',
    goreHeight: 'low',
    // Their published US Regular table, transcribed. Matched against directly,
    // which is also what lets the engine say the range does not reach a body
    // rather than always returning some size.
    sizeTable: [
      { label: '32AA', band: 32, underbustIn: 27.6, overbustIn: 31.5 },
      { label: '32A', band: 32, underbustIn: 27.6, overbustIn: 32.5 },
      { label: '32B', band: 32, underbustIn: 27.6, overbustIn: 33.5 },
      { label: '34AAA', band: 34, underbustIn: 29.5, overbustIn: 32.5 },
      { label: '34AA', band: 34, underbustIn: 29.5, overbustIn: 33.4 },
      { label: '34A', band: 34, underbustIn: 29.5, overbustIn: 34.4 },
      { label: '34B', band: 34, underbustIn: 29.5, overbustIn: 35.4 },
      { label: '36AAA', band: 36, underbustIn: 31.5, overbustIn: 34.5 },
      { label: '36AA', band: 36, underbustIn: 31.5, overbustIn: 35.4 },
      { label: '36A', band: 36, underbustIn: 31.5, overbustIn: 36.4 },
      { label: '36B', band: 36, underbustIn: 31.5, overbustIn: 37.4 },
      { label: '38AAA', band: 38, underbustIn: 33.5, overbustIn: 37.4 },
      { label: '38AA', band: 38, underbustIn: 33.5, overbustIn: 38.4 },
      { label: '38A', band: 38, underbustIn: 33.5, overbustIn: 39.4 },
    ],
    wideSetSisterUp: true,
    suitsShapes: ['shallow', 'average'],
    notes: [
      'Grades down to AAA, further than any other range here, and drafted specifically for small, wide-set, shallow breasts.',
      'Band runs about 4.5" above the rib cage, so their 32 is drafted for a 27.6" underbust and their 34 for a 29.5".',
      'Cups step about an inch of bust−underbust apart: roughly 3.0" is a AAA, 3.9" a AA, 4.9" an A, 5.9" a B.',
      'For wide-set breasts they advise taking the sister size up in band and down in cup, which closes the centre gap instead of pushing the breasts together.',
      'No AAA is offered at the 32 band, so the smallest cup they make on their narrowest band is a 32AA.',
    ],
    petiteRelevance:
      'The only range here that publishes a AAA. Its floor still sits at a 3.0" bust−underbust span, so a shallower chest than that falls below even their smallest cup.',
    confidence: 'verified',
    sourceNote:
      'The US Regular table is transcribed from their published size chart. Note their 38 row is inconsistent with the 32–36 rows: its AAA carries the span the other bands call AA, so the 38 sizes are effectively one letter off. Sold through Amazon.',
    source: 'https://www.amazon.com/s?k=halobliss+bra',
  },
  {
    id: 'artclass',
    name: 'art class (Target)',
    url: 'https://www.target.com',
    // Prints only an A. No AA is offered at all — the coverage tier does that
    // job instead, which is why the printed cup understates the range.
    bandRange: [28, 40],
    cupRange: [1, 1],
    bandRunsIn: 0,
    cupRunsSteps: 0,
    wireWidth: 'average',
    goreHeight: 'low',
    gradesFootprint: true,
    volumeTiers: [
      {
        id: 'small',
        label: 'Small',
        cupOffset: -1,
        footprint: 'small',
        note: 'Shortest cup, covering the least. Wears like an AA at the same band',
      },
      {
        id: 'medium',
        label: 'Medium',
        cupOffset: 0,
        footprint: 'medium',
        note: 'Regular coverage. A standard A cup at the same band',
      },
      {
        id: 'large',
        label: 'Large',
        cupOffset: 1,
        footprint: 'large',
        note: 'Cup runs further up the breast, covering more area at the same volume',
      },
    ],
    suitsShapes: ['shallow', 'average'],
    notes: [
      'Sizes on three axes: band, printed cup, and a Small/Medium/Large tier for how far the cup runs up the breast.',
      'A teen line rather than a womenswear range. Teen ranges grade coverage because developing bodies vary in coverage independently of volume, and that turns out to serve slight adult frames too.',
    ],
    petiteRelevance:
      'Prints only an A, but the tier carries the range an AA-to-B would elsewhere. The one system found that separates coverage from volume, which is exactly the split a shallow projection on a wide footprint needs.',
    confidence: 'sourced',
    sourceNote:
      'The A-only cup range and the Small/Medium/Large coverage tiers are a first-hand wearer report, backed by a verified fit record (32A Medium, perfect fit). The band range is ESTIMATED.',
    source: 'https://www.target.com',
  },
  {
    id: 'hanes',
    name: 'Hanes',
    url: 'https://www.hanes.com',
    // The girls' strapless and wire-free molded charts both start at a 30
    // band (data/size_charts/hanes.json). The top end is still unconfirmed.
    bandRange: [30, 44],
    cupRange: [1, 5],
    bandRunsIn: 0,
    cupRunsSteps: 0,
    wireWidth: 'average',
    goreHeight: 'low',
    gradesFootprint: true,
    // Only the teen range carries tiers, so untiered pairings are sold too.
    tiersOptional: true,
    volumeTiers: [
      {
        id: 'small',
        label: 'Small',
        cupOffset: -1,
        footprint: 'small',
        note: 'Teen lightly lined invisible t-shirt bra, shortest cup',
      },
      {
        id: 'medium',
        label: 'Medium',
        cupOffset: 0,
        footprint: 'medium',
        note: 'Teen lightly lined invisible t-shirt bra, regular coverage',
      },
      {
        id: 'large',
        label: 'Large',
        cupOffset: 1,
        footprint: 'large',
        note: 'Teen lightly lined invisible t-shirt bra, cup runs further up the breast',
      },
    ],
    suitsShapes: ['shallow', 'average'],
    notes: [
      'Their teen lightly lined invisible t-shirt bra carries the same Small/Medium/Large coverage tier as art class. The womenswear range does not.',
      'Balconette styles are wide and shallow by construction, a horizontally cut cup that covers area without demanding projection.',
      'Cut, not size, is what makes those work: a full-coverage 32A and a balconette 32A hold the same volume in very different footprints.',
      'Their girls\' strapless chart sets the band at rib cage plus 4: a 28" rib cage is a 32 (M), a 26" a 30 (S).',
      'Their girls\' wire-free molded chart gives one "chest" figure per size, and in wear it tracks the rib cage rather than the bust: 27.5" is a 32A. Read as a bust, it sizes a petite frame two bands too big.',
    ],
    petiteRelevance:
      'One of only two ranges found that grade coverage separately, and the tier sits on a mainstream t-shirt bra rather than a specialist product.',
    confidence: 'sourced',
    sourceNote:
      'The balconette fit and the teen line\'s S/M/L tiers are both first-hand wearer reports, the balconette backed by a verified fit record (32A, perfect). The 30-band floor and the rib-cage-plus-4 band rule are from Hanes\'s own girls\' charts. The top of the band range and the cup range are ESTIMATED.',
    source: 'https://www.hanes.com',
  },
  {
    id: 'auden',
    name: 'Auden (Target)',
    url: 'https://www.target.com/s?searchTerm=auden+bra',
    bandRange: [32, 38],
    // AA to G. Only the 32 band reaches AA; 34 and up start at A.
    cupRange: [0, 7],
    bandRunsIn: 0,
    cupRunsSteps: 0,
    // From the measured 32A strapless: the cup width covered the full
    // footprint, so width is not marked as a problem. Left 'average' rather
    // than 'wide' because one garment's cup is not a brand's wire.
    wireWidth: 'average',
    goreHeight: 'medium',
    // The same garment's wire is drafted for a projected breast and stands
    // away from a shallow one, gaping at the top. That is a shape judgement
    // from a measured fit record, not a guess, so shallow is left out.
    suitsShapes: ['average', 'full-on-top', 'full-on-bottom'],
    // Their own chart, transcribed in data/size_charts/auden.json. Underbust is
    // the midpoint of each band's printed range; overbust is as printed.
    sizeTable: [
      { label: '32AA', band: 32, underbustIn: 27.5, overbustIn: 32 },
      { label: '32A', band: 32, underbustIn: 27.5, overbustIn: 33 },
      { label: '32B', band: 32, underbustIn: 27.5, overbustIn: 34 },
      { label: '32C', band: 32, underbustIn: 27.5, overbustIn: 35 },
      { label: '32D', band: 32, underbustIn: 27.5, overbustIn: 36 },
      { label: '32DD', band: 32, underbustIn: 27.5, overbustIn: 37 },
      { label: '32DDD', band: 32, underbustIn: 27.5, overbustIn: 38 },
      { label: '32G', band: 32, underbustIn: 27.5, overbustIn: 39 },
      { label: '34A', band: 34, underbustIn: 29.5, overbustIn: 35 },
      { label: '34B', band: 34, underbustIn: 29.5, overbustIn: 36 },
      { label: '34C', band: 34, underbustIn: 29.5, overbustIn: 37 },
      { label: '34D', band: 34, underbustIn: 29.5, overbustIn: 38 },
      { label: '34DD', band: 34, underbustIn: 29.5, overbustIn: 39 },
      { label: '34DDD', band: 34, underbustIn: 29.5, overbustIn: 40 },
      { label: '34G', band: 34, underbustIn: 29.5, overbustIn: 41 },
      { label: '36A', band: 36, underbustIn: 31.5, overbustIn: 37 },
      { label: '36B', band: 36, underbustIn: 31.5, overbustIn: 38 },
      { label: '36C', band: 36, underbustIn: 31.5, overbustIn: 39 },
      { label: '36D', band: 36, underbustIn: 31.5, overbustIn: 40 },
      { label: '36DD', band: 36, underbustIn: 31.5, overbustIn: 41 },
      { label: '36DDD', band: 36, underbustIn: 31.5, overbustIn: 42 },
      { label: '36G', band: 36, underbustIn: 31.5, overbustIn: 43 },
      { label: '38A', band: 38, underbustIn: 33.5, overbustIn: 39 },
      { label: '38B', band: 38, underbustIn: 33.5, overbustIn: 40 },
      { label: '38C', band: 38, underbustIn: 33.5, overbustIn: 41 },
      { label: '38D', band: 38, underbustIn: 33.5, overbustIn: 42 },
      { label: '38DD', band: 38, underbustIn: 33.5, overbustIn: 43 },
      { label: '38DDD', band: 38, underbustIn: 33.5, overbustIn: 44 },
      { label: '38G', band: 38, underbustIn: 33.5, overbustIn: 45 },
    ],
    notes: [
      'Their chart starts at 32AA, for a 27-28" rib cage and a 32" bust. Below that bust, 32AA is the closest they make.',
      'Bralettes and camis run alpha: 32A and 32B are an XS, 32C and 34A an S.',
      'The band, not the cup, decides how the wire sits: a band up carries a wider wire. Their 34 band starts at 34A, so there is no 34AA, the sister of a 32A, to go up to.',
    ],
    petiteRelevance:
      'Charts down to a 32AA, which is further than most mainstream ranges, but stops there: a bust under 32" is off the bottom of the chart.',
    confidence: 'verified',
    sourceNote:
      'Size table transcribed from Auden\'s own chart on the strapless bra page. Construction (wire, shape) is from one measured fit record, the 32A lightly lined strapless.',
    source: 'https://www.target.com/s?searchTerm=auden+bra',
  },
  {
    id: 'pepper',
    name: 'Pepper',
    url: 'https://www.wearpepper.com',
    bandRange: [30, 42],
    cupRange: [0, 2], // AA–B
    bandRunsIn: 0,
    cupRunsSteps: 0,
    wireWidth: 'narrow',
    goreHeight: 'low',
    suitsShapes: ['shallow', 'average'],
    notes: [
      'Designs only for AA, A and B cups — the pattern is drafted small rather than graded down from a larger block.',
      'Publishes explicit sister-size guidance: band too big but cups right, go down a band and up a cup.',
    ],
    petiteRelevance:
      'The clearest match for a petite frame by these criteria: their entire range sits at or under the B-cup threshold, across bands 30–42.',
    confidence: 'verified',
    sourceNote: 'Band range 30–42 and cup range AA–B confirmed from Pepper\'s own fit guide. Wire width and gore height are from their product marketing, not a spec.',
    source: 'https://www.wearpepper.com/pages/fit-guide',
  },
  {
    id: 'aerie',
    name: 'Aerie',
    url: 'https://www.ae.com/us/en/c/aerie/bras/cat6480280',
    bandRange: [30, 40],
    cupRange: [1, 6], // A–DDD
    bandRunsIn: 0,
    cupRunsSteps: 0,
    wireWidth: 'average',
    goreHeight: 'medium',
    suitsShapes: ['average', 'shallow'],
    notes: [
      'Bands 30–40, cups A–DDD.',
      'Aerie states true to size; secondary fit guides report the band running slightly large. Left at zero because the two disagree.',
      'Heavy bralette and wireless assortment, where band stretch matters more than wire shape.',
    ],
    petiteRelevance: 'Carries a 30 band and stocks A cups widely, but starts at A rather than AA.',
    confidence: 'sourced',
    sourceNote: 'Range from Aerie\'s published bra FAQ and secondary size guides. Not transcribed from an official size table.',
    source: 'https://www.ae.com/aerie-real-life/2020/02/13/bra-questions-answers-how-to-measure-size-fit/',
  },
  {
    id: 'thirdlove',
    name: 'ThirdLove',
    url: 'https://www.thirdlove.com',
    bandRange: [32, 48],
    cupRange: [0, 9], // AA–I
    bandRunsIn: 0,
    cupRunsSteps: 0,
    wireWidth: 'average',
    goreHeight: 'medium',
    suitsShapes: ['average', 'full-on-bottom'],
    notes: [
      'Half-cup sizes fill the gaps between whole letters — useful when bust−band lands on a half inch.',
      'Sources disagree on the range: their plus-size page says 32–44 / AA–H, their size chart lists bands to 48 and cups to I.',
    ],
    petiteRelevance: 'Grades AA, but the band range starts at 32 — a 30 band is out.',
    confidence: 'sourced',
    sourceNote: 'Two ThirdLove pages give different ranges. The wider of the two is stored; verify against a live product filter before trusting an exclusion.',
    source: 'https://www.thirdlove.com/pages/bra-size-chart',
  },
  {
    id: 'cuup',
    name: 'CUUP',
    url: 'https://cuup.com',
    bandRange: [30, 38],
    cupRange: [1, 7],
    bandRunsIn: -1,
    cupRunsSteps: 0,
    wireWidth: 'wide',
    goreHeight: 'medium',
    suitsShapes: ['full-on-bottom', 'average'],
    notes: [
      'Runs slim in the band — CUUP itself recommends sizing up one band if you are between sizes.',
      'Unlined, projected cups.',
    ],
    petiteRelevance: 'A narrow root is a poor match for their wire width regardless of how small the band is.',
    confidence: 'sourced',
    sourceNote: 'The "runs slim in the band, size up one" guidance is CUUP\'s own and is reflected in bandRunsIn. The band/cup range itself is not confirmed.',
    source: 'https://cuup.com/pages/size-guide',
  },
  {
    id: 'littlewomen',
    name: 'Little Women',
    url: 'https://www.littlewomen.com',
    bandRange: [28, 38],
    cupRange: [0, 2],
    bandRunsIn: 0,
    cupRunsSteps: 0,
    wireWidth: 'narrow',
    goreHeight: 'low',
    suitsShapes: ['shallow'],
    notes: ['UK specialist in small cups on small bands.', 'Reported to carry 28 bands, which almost no US range does.'],
    petiteRelevance: 'The only entry here reaching a 28 band — relevant if your rib cage measures under 29".',
    confidence: 'estimated',
    sourceNote: 'Range not confirmed against their published chart. Treat the 28 band as a lead to verify, not a fact.',
    source: 'https://www.littlewomen.com',
  },
  {
    id: 'negative',
    name: 'Negative Underwear',
    url: 'https://negativeunderwear.com',
    bandRange: [30, 38],
    cupRange: [1, 5],
    bandRunsIn: 0,
    cupRunsSteps: 0,
    wireWidth: 'average',
    goreHeight: 'low',
    suitsShapes: ['shallow', 'average'],
    notes: ['Minimal, low-gore construction with little padding.'],
    petiteRelevance: 'Low gore and shallow cups suit a short torso and a shallow root.',
    confidence: 'estimated',
    sourceNote: 'Range and fit characteristics not confirmed.',
    source: 'https://negativeunderwear.com',
  },
  {
    id: 'natori',
    name: 'Natori',
    url: 'https://www.natori.com',
    // From their Bliss Perfect chart (data/size_charts/natori.json), which
    // runs 28 to 44. Replaces an unconfirmed 30 to 40.
    bandRange: [28, 44],
    // AA to DD. Their chart names no cups, so the wearer's rule sets them:
    // standard cup sizing on the bust over the band number, half an inch a
    // cup, +0.5" an AA, +1" an A, +1.5" a B. Across the chart's bust ranges
    // that runs from AA (bands 28 to 36) to DD (bands 42 and 44).
    cupRange: [0, 5],
    bandRunsIn: 0,
    cupRunsSteps: 0,
    wireWidth: 'average',
    goreHeight: 'medium',
    suitsShapes: ['average', 'full-on-top'],
    notes: [
      'Mid-range grading, no petite-specific engineering.',
      'Their Bliss Perfect chart maps a 27-28" rib cage to a 32 band (XS), 25-26" to a 30 and 23-24" to a 28 (both XXS). The wearer confirms the rib-to-band reading: a 28" rib cage is a 32.',
      'Cups go up half an inch at a time from just over the band: a 32AA is cut for a 32.5" bust, a 32A for 33", a 32B for 33.5". A bust under the band number is below their smallest cup.',
    ],
    petiteRelevance: 'Charts a 28 band, for a 23-24" rib cage, which few mainstream ranges reach. Cups start at AA.',
    confidence: 'sourced',
    sourceNote:
      'Band range transcribed from Natori\'s Bliss Perfect chart, which gives band, alpha size, bust and rib cage but no cup. The cup range applies the wearer\'s rule (half an inch a cup over the band) to the chart\'s bust ranges.',
    source: 'https://www.natori.com',
  },
  {
    id: 'wacoal',
    name: 'Wacoal',
    url: 'https://www.wacoal-america.com',
    bandRange: [30, 44],
    cupRange: [1, 9],
    bandRunsIn: 0,
    cupRunsSteps: 0,
    wireWidth: 'wide',
    goreHeight: 'high',
    suitsShapes: ['full-on-top', 'full-on-bottom', 'average'],
    notes: ['Full-coverage construction, tall centre gore.'],
    petiteRelevance: 'Tall gore and wide wires crowd a short torso and a narrow root.',
    confidence: 'estimated',
    sourceNote: 'Range not confirmed.',
    source: 'https://www.wacoal-america.com',
  },
  {
    id: 'skims',
    name: 'SKIMS',
    url: 'https://skims.com',
    bandRange: [32, 44],
    cupRange: [1, 6],
    bandRunsIn: 0,
    cupRunsSteps: 0,
    wireWidth: 'average',
    goreHeight: 'medium',
    suitsShapes: ['average', 'full-on-bottom'],
    notes: ['Relies on stretch fabric rather than structure.'],
    petiteRelevance: 'No band under 32 and no cup under A.',
    confidence: 'estimated',
    sourceNote: 'Range not confirmed.',
    source: 'https://skims.com',
  },
]
