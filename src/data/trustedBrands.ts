/**
 * The brand lists shown in the fit survey.
 *
 * Deliberately wider than the brands the engine carries: the point of the
 * survey is to find out where real fit actually comes from, including brands
 * with no size chart in the dataset yet. `engineId` links an option back to a
 * modelled brand when one exists, so answers can be checked against
 * predictions later.
 */

export interface BrandOption {
  id: string
  name: string
  /** Matching entry in BOTTOM_BRANDS / BRA_BRANDS, when we model this brand. */
  engineId?: string
}

export const BOTTOM_BRAND_OPTIONS: BrandOption[] = [
  { id: 'aeropostale', name: 'Aeropostale', engineId: 'aeropostale' },
  { id: 'abercrombie', name: 'Abercrombie & Fitch', engineId: 'abercrombie-curve-love' },
  { id: 'madewell', name: 'Madewell', engineId: 'madewell-petite' },
  { id: 'jcrew', name: 'J.Crew', engineId: 'jcrew-petite' },
  { id: 'anntaylor', name: 'Ann Taylor', engineId: 'anntaylor-petite' },
  { id: 'loft', name: 'LOFT' },
  { id: 'levis', name: "Levi's", engineId: 'levis' },
  { id: 'agolde', name: 'AGOLDE', engineId: 'agolde' },
  { id: 'everlane', name: 'Everlane', engineId: 'everlane' },
  { id: 'uniqlo', name: 'Uniqlo', engineId: 'uniqlo' },
  { id: 'mottandbow', name: 'Mott & Bow', engineId: 'mott-and-bow' },
  { id: 'reformation', name: 'Reformation', engineId: 'reformation-petites' },
  { id: 'gap', name: 'Gap' },
  { id: 'oldnavy', name: 'Old Navy' },
  { id: 'americaneagle', name: 'American Eagle' },
  { id: 'hollister', name: 'Hollister' },
  { id: 'brandymelville', name: 'Brandy Melville' },
  { id: 'zara', name: 'Zara' },
  { id: 'hm', name: 'H&M' },
  { id: 'pacsun', name: 'PacSun', engineId: 'pacsun' },
]

export const BRA_BRAND_OPTIONS: BrandOption[] = [
  { id: 'pepper', name: 'Pepper', engineId: 'pepper' },
  { id: 'aerie', name: 'Aerie', engineId: 'aerie' },
  { id: 'thirdlove', name: 'ThirdLove', engineId: 'thirdlove' },
  { id: 'cuup', name: 'CUUP', engineId: 'cuup' },
  { id: 'artclass', name: 'art class (Target)', engineId: 'artclass' },
  { id: 'hanes', name: 'Hanes', engineId: 'hanes' },
  { id: 'skims', name: 'SKIMS', engineId: 'skims' },
  { id: 'lively', name: 'Lively' },
  { id: 'victoriassecret', name: "Victoria's Secret" },
  { id: 'calvinklein', name: 'Calvin Klein' },
]
