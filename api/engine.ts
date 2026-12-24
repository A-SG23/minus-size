/*
 * The minus. sizing engines, exposed over HTTP for the Miss Minus agent.
 *
 * This is the "typed tool" of PRD R2. It calls the engines and serializes what
 * they returned. It does not compute, round, re-rank or adjust any fit figure —
 * every number below comes straight out of src/engine/*. If a fit rule needs
 * changing, it changes there and both the browser and the agent pick it up from
 * the same commit.
 *
 * The response deliberately carries the brand's `sourceNote`, `source` and
 * `confidence` alongside each match, and the actual size-chart row used. That
 * is what lets the agent cite real numbers (user story 4) without a database
 * copy of the charts (plan §4).
 */

import { BOTTOM_BRANDS } from '../src/data/bottomBrands.js'
import { BRA_BRANDS } from '../src/data/braBrands.js'
import { recommendBottoms } from '../src/engine/bottoms.js'
import { recommendBras } from '../src/engine/bra.js'
import { assessPetite } from '../src/engine/petite.js'
import { computeProfile } from '../src/engine/proportions.js'
import type { BottomMatch, BraMatch } from '../src/engine/types.js'
import { ValidationError, parseRequest } from './_schema.js'

const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8' }

/** How many ranked candidates to hand the agent. It may only choose among these. */
const TOP_N = 5

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS })
}

function braMatch(m: BraMatch) {
  return {
    brand: {
      id: m.brand.id,
      name: m.brand.name,
      confidence: m.brand.confidence,
      sourceNote: m.brand.sourceNote,
      source: m.brand.source,
      url: m.brand.url,
      petiteRelevance: m.brand.petiteRelevance,
      gradesFootprint: m.brand.gradesFootprint ?? false,
    },
    size: { label: m.size.label, band: m.size.band, cup: m.size.cup, cupIndex: m.size.cupIndex },
    tier: m.tier ? { id: m.tier.id, label: m.tier.label, footprint: m.tier.footprint, note: m.tier.note } : undefined,
    available: m.available,
    trusted: m.trusted,
    score: m.score,
    note: m.note,
    reasons: m.reasons,
    cautions: m.cautions,
  }
}

function bottomMatch(m: BottomMatch) {
  return {
    brand: {
      id: m.brand.id,
      name: m.brand.name,
      confidence: m.brand.confidence,
      sourceNote: m.brand.sourceNote,
      source: m.brand.source,
      url: m.brand.url,
      sizeSystem: m.brand.sizeSystem,
      petiteLine: m.brand.petiteLine,
      stretchIn: m.brand.stretchIn,
      /* Ordered, so the agent can step one size either way for the
       * within-one-size metric without inventing an ordering. */
      sizeLabels: m.brand.sizeLabels,
      /* A published chart row and a stocked size are different things. */
      publishedLabels: m.brand.publishedLabels ?? m.brand.sizeLabels,
    },
    style: m.style
      ? {
          name: m.style.name,
          frontRiseIn: m.style.frontRiseIn,
          confidence: m.style.confidence,
          /* Which inseam is the short, regular and long, where the source says.
           * Pure data: the engine still picks `bestInseam` on its own. The agent
           * reads this to name the length and to answer "what about the long?" */
          lengths: m.style.lengths,
        }
      : undefined,
    /* The chart row the engine actually used, for citation.
     *
     * `frontRiseIn` is the rise the engine SCORED on, which is the style's own
     * measured rise when a style matched, and the graded brand figure only when
     * none did. The two can be four inches apart: Aeropostale's graded row puts
     * a 000 at 10.25" while the super low-rise style it actually scored is 6".
     * Publishing the graded number here showed a shopper a rise belonging to no
     * garment they could buy, so the style's figure wins and `riseIsGraded`
     * says when it did not. */
    size: {
      label: m.size.label,
      waistIn: m.size.waistIn,
      hipIn: m.size.hipIn,
      frontRiseIn: m.frontRiseIn,
      // Graded when no style matched, or when the style's rise was measured
      // at another size and graded to this one.
      riseIsGraded: !m.style || (m.style.riseGrade !== undefined && m.style.riseGrade.fromLabel !== m.size.label),
    },
    chartEstimated: m.chartEstimated,
    trusted: m.trusted,
    score: m.score,
    /* The chart's drop mismatch, and the gap it predicts at this rise. */
    dropMismatchIn: m.dropMismatchIn,
    waistGapIn: m.waistGapIn,
    riseClass: m.riseClass,
    riseExcessIn: m.riseExcessIn,
    riseSits: m.riseSits,
    bestInseam: m.bestInseam,
    /* The alteration. Computed by the engine, never by the model. */
    hemIn: m.hemIn,
    note: m.note,
    reasons: m.reasons,
    cautions: m.cautions,
  }
}

/*
 * Exported by HTTP method, never as a default.
 *
 * Vercel's Node runtime treats a default-exported function as a Node-style
 * `(req, res)` handler: it would pass an IncomingMessage, which has no
 * `.json()`, and ignore the Response this returns, so every call would hang
 * until maxDuration. Named GET/POST exports take its web-standard path instead
 * (see `compileUserCode` in @vercel/node). Any other method gets the runtime's
 * own 405.
 */
export async function handler(req: Request): Promise<Response> {
  if (req.method === 'GET') {
    // A readiness probe the agent and the host can both use. It also returns the
    // brand ids and display names, because the agent's parse step has to map a
    // shopper's "aero" or "art class" onto an exact id and must never invent
    // one: a wrong brand silently routes the answer to the wrong size chart.
    // One source of truth, read rather than duplicated in Python.
    return json({
      ok: true,
      braBrands: BRA_BRANDS.length,
      bottomBrands: BOTTOM_BRANDS.length,
      brands: {
        bras: BRA_BRANDS.map((b) => ({ id: b.id, name: b.name })),
        // The style names too, for the same reason: "the Kaia" has to map onto
        // an exact style or onto nothing, never onto a near miss.
        bottoms: BOTTOM_BRANDS.map((b) => ({
          id: b.id,
          name: b.name,
          styles: (b.styles ?? []).map((s) => s.name),
        })),
      },
    })
  }
  if (req.method !== 'POST') {
    return json({ error: 'method not allowed' }, 405)
  }

  let parsed
  try {
    parsed = parseRequest(await req.json())
  } catch (err) {
    if (err instanceof ValidationError) {
      // `code` and `detail` let the agent ask one targeted question instead of
      // reflecting a raw message back at the wearer.
      return json({ error: err.message, code: err.code, detail: err.detail }, 422)
    }
    return json({ error: 'body must be valid JSON' }, 400)
  }

  const { measurements, trustedIds, brandId, styleName, category } = parsed

  const profile = computeProfile(measurements)

  const braBrands = brandId ? BRA_BRANDS.filter((b) => b.id === brandId) : BRA_BRANDS
  let bottomBrands = brandId ? BOTTOM_BRANDS.filter((b) => b.id === brandId) : BOTTOM_BRANDS

  // A named style narrows the brand to that style before it reaches the
  // engine. This selects the input; the engine scores it exactly as it scores
  // any style. Bras have no styles, so a bra request ignores it.
  if (styleName && category !== 'bra') {
    const brand = bottomBrands[0]
    const style = brand?.styles?.find((s) => s.name === styleName)
    if (!brand || !style) {
      return json(
        {
          error: 'unknown styleName',
          brandId,
          styleName,
          knownStyles: (brand?.styles ?? []).map((s) => s.name),
        },
        404,
      )
    }
    bottomBrands = [{ ...brand, styles: [style] }]
  }

  // An unknown brandId is reported rather than silently answered on no data.
  // The agent must be able to say "I have no chart for this brand" instead of
  // guessing, which is the failure mode the PRD risk table names first.
  if (brandId && braBrands.length === 0 && bottomBrands.length === 0) {
    return json(
      {
        error: 'unknown brandId',
        brandId,
        knownBraBrands: BRA_BRANDS.map((b) => b.id),
        knownBottomBrands: BOTTOM_BRANDS.map((b) => b.id),
      },
      404,
    )
  }

  const wantBras = category === 'bra' || category === 'both'
  const wantBottoms = category === 'bottoms' || category === 'both'

  const bras = wantBras && braBrands.length ? recommendBras(profile, braBrands, trustedIds) : null
  const bottoms = wantBottoms && bottomBrands.length ? recommendBottoms(profile, bottomBrands, trustedIds) : null
  const petite = bras ? assessPetite(measurements, bras.recommended) : null

  return json({
    profile: {
      measurements: profile.measurements,
      bustSpanIn: profile.bustSpanIn,
      waistToFloorIn: profile.waistToFloorIn,
      waistToFloorEstimated: profile.waistToFloorEstimated,
      vertical: profile.vertical,
      curve: profile.curve,
      crotchToWaistIn: profile.crotchToWaistIn,
      crotchToWaistDeviationIn: profile.crotchToWaistDeviationIn,
      hipDropIn: profile.hipDropIn,
      headline: profile.headline,
    },
    petite: petite
      ? {
          isPetiteFrame: petite.isPetiteFrame,
          isPetiteHeight: petite.isPetiteHeight,
          isPartialPetiteFrame: petite.isPartialPetiteFrame,
          frame: petite.frame,
          frameMetCount: petite.frameMetCount,
          heightMarginIn: petite.heightMarginIn,
          summary: petite.summary,
        }
      : null,
    bras: bras
      ? {
          recommended: {
            label: bras.recommended.label,
            band: bras.recommended.band,
            cup: bras.recommended.cup,
            cupIndex: bras.recommended.cupIndex,
          },
          legacy: { label: bras.legacy.label },
          sisterSizes: bras.sisterSizes.map((s) => s.label),
          matches: bras.matches.slice(0, TOP_N).map(braMatch),
          notes: bras.notes,
        }
      : null,
    bottoms: bottoms
      ? {
          trueHighRiseIn: bottoms.trueHighRiseIn,
          midRiseIn: bottoms.midRiseIn,
          lowRiseIn: bottoms.lowRiseIn,
          targetInseamIn: bottoms.targetInseamIn,
          matches: bottoms.matches.slice(0, TOP_N).map(bottomMatch),
          notes: bottoms.notes,
        }
      : null,
  })
}

export const GET = handler
export const POST = handler
