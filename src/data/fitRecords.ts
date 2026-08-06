/**
 * Verified fit records — garments a real person owns and how they actually fit.
 *
 * This is the dataset the roadmap called the long game, and it is the only
 * ground truth in the project. Everything else predicts; these observe. When a
 * prediction and a record disagree, the record wins and the model is wrong.
 *
 * Source: one wearer, 20F, 5'4.5", waist 22", hip 28", inseam 31", underbust
 * 28", bust 30", armscye 11–12", upper arm 10". Self-reported, first-hand.
 *
 * One wearer is not a dataset — every conclusion drawn from these records is a
 * sample of one and generalises to nobody until more are collected. What it is
 * good for right now is catching places where the engine is confidently wrong.
 */

export type FitVerdict = 'perfect' | 'good' | 'too-big' | 'too-small'
export type FitCategory = 'bottoms' | 'top' | 'bra'

export interface FitRecord {
  id: string
  category: FitCategory
  brand: string
  /** Links to an entry in BOTTOM_BRANDS / BRA_BRANDS when we carry that brand. */
  brandId?: string
  product: string
  size: string
  verdict: FitVerdict
  note: string
  /** Measured garment specs, where the wearer has them. */
  garment?: {
    frontRiseIn?: number
    inseamIn?: number
    /** Circumference of the waistband as worn, which for a low rise is not the natural waist. */
    waistbandIn?: number
    waistbandSits?: string
  }
}

export const FIT_RECORDS: FitRecord[] = [
  {
    id: 'aero-000',
    category: 'bottoms',
    brand: 'Aeropostale',
    brandId: 'aeropostale',
    product: 'Super low-rise regular jean',
    size: '000',
    verdict: 'perfect',
    note: 'The only jean worn. Fits at every point with no alteration.',
    garment: {
      frontRiseIn: 6,
      inseamIn: 31,
      waistbandIn: 27,
      waistbandSits: 'just above the hip',
    },
  },
  {
    id: 'brandy-26',
    category: 'bottoms',
    brand: 'Brandy Melville',
    product: 'Standard one-size bottoms',
    size: '26 / US 2',
    verdict: 'too-big',
    note: 'Their "one size" is a US 2 with a ~26" waist — four inches above this wearer\'s 22".',
  },
  {
    id: 'hm-xs',
    category: 'top',
    brand: 'H&M',
    product: 'Tops, general',
    size: 'XS',
    verdict: 'good',
    note: 'XS off the shelf fits across the range.',
  },
  {
    id: 'hm-xxs',
    category: 'top',
    brand: 'H&M',
    product: 'Dinner / date tops',
    size: 'XXS',
    verdict: 'good',
    note: 'XXS also fits in fitted evening styles.',
  },
  {
    id: 'pacsun-xs',
    category: 'top',
    brand: 'PacSun',
    product: 'Hoodie',
    size: 'XS',
    verdict: 'good',
    note: 'Falls slightly oversized horizontally, which is the intended look.',
  },
  {
    id: 'cottonon-xxs',
    category: 'top',
    brand: 'Cotton On',
    product: 'Daily long-sleeve fitted top',
    size: 'XXS',
    verdict: 'perfect',
    note: 'Hugs without squeezing — the closest thing to a full-body fit reading in this set.',
  },
  {
    id: 'catandjack-32a-m',
    category: 'bra',
    brand: 'Cat & Jack (Target)',
    brandId: 'catandjack',
    product: 'Bra with separate footprint sizing',
    size: '32A, Medium',
    verdict: 'perfect',
    note: 'The M is a third axis — chest-wall area covered, graded separately from band and cup. The only mainstream range found that does this, and the only one that resolves a shallow projection on a wide footprint.',
  },
  {
    id: 'hanes-32a-balconette',
    category: 'bra',
    brand: 'Hanes',
    brandId: 'hanes',
    product: 'Balconette',
    size: '32A',
    verdict: 'perfect',
    note: 'Balconette cut is wide and shallow by construction, which is why it works where a full-coverage 32A does not.',
  },
  {
    id: 'generic-32aa',
    category: 'bra',
    brand: 'General ranges',
    product: 'Standard 32A / 32AA',
    size: '32A / 32AA',
    verdict: 'too-small',
    note: 'Volume is right, footprint is not — the cup does not cover the breast\'s surface area even though projection is slight.',
  },
  {
    id: 'band-family',
    category: 'bra',
    brand: 'General ranges',
    product: 'Band and cup pairings tried',
    size: '30A / 28B',
    verdict: 'too-small',
    note: 'Neither fits, and neither is in the same volume family as the 32A that does. The family is 28C, 30B, 32A, 34AA — a 34AA is expected to work despite the 28" rib cage, because a band is not the rib cage measurement.',
  },
]
