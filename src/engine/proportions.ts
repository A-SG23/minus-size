import { describeHeight } from './petite'
import { POPULATION, RISE_CONTOUR_ALLOWANCE_IN, SIZING_BLOCKS } from './reference'
import type {
  BlockAssessment,
  BlockVerdict,
  CurveArchetype,
  Measurements,
  ProportionProfile,
  Ratio,
  Stat,
  VerticalArchetype,
} from './types'

const z = (value: number, stat: Stat) => (value - stat.mean) / stat.sd

/** How far outside a range a value sits. Zero when inside. */
const rangeMiss = (value: number, [lo, hi]: [number, number]) =>
  value < lo ? value - lo : value > hi ? value - hi : 0

const signed = (n: number, digits = 1) => `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(digits)}`

function reading(zScore: number, more: string, less: string): string {
  const a = Math.abs(zScore)
  if (a < 0.5) return 'in line with the population average'
  const strength = a < 1 ? 'slightly' : a < 2 ? 'notably' : 'far'
  return `${strength} ${zScore > 0 ? more : less} than average`
}

/**
 * Natural-waist height. Measured if given, otherwise estimated from height.
 *
 * The estimate is the weak link in rise matching — an estimated waist height
 * pushes the whole rise calculation around by whatever the person's torso
 * deviates from average, which for this product's users is exactly the thing
 * that deviates. The UI flags it.
 */
function resolveWaistToFloor(m: Measurements): { value: number; estimated: boolean } {
  if (m.waistToFloorIn && m.waistToFloorIn > 0) {
    return { value: m.waistToFloorIn, estimated: false }
  }
  return { value: m.heightIn * POPULATION.waistToFloorRatio.mean, estimated: true }
}

function buildRatios(m: Measurements, waistToFloorIn: number, hipDropIn: number, bustSpanIn: number): Ratio[] {
  const legRatio = m.inseamIn / m.heightIn
  const waistFloorRatio = waistToFloorIn / m.heightIn
  const whr = m.waistIn / m.hipIn

  return [
    {
      key: 'legRatio',
      label: 'Leg length share',
      value: legRatio,
      display: legRatio.toFixed(3),
      unit: 'inseam ÷ height',
      population: POPULATION.legRatio,
      z: z(legRatio, POPULATION.legRatio),
      reading: reading(z(legRatio, POPULATION.legRatio), 'more leg', 'less leg'),
    },
    {
      key: 'waistHeight',
      label: 'Waist height share',
      value: waistFloorRatio,
      display: waistFloorRatio.toFixed(3),
      unit: 'waist-to-floor ÷ height',
      population: POPULATION.waistToFloorRatio,
      z: z(waistFloorRatio, POPULATION.waistToFloorRatio),
      reading: reading(z(waistFloorRatio, POPULATION.waistToFloorRatio), 'higher-waisted', 'lower-waisted'),
    },
    {
      key: 'whr',
      label: 'Waist-to-hip ratio',
      value: whr,
      display: whr.toFixed(2),
      unit: 'waist ÷ hip',
      population: POPULATION.waistHipRatio,
      z: z(whr, POPULATION.waistHipRatio),
      reading: reading(z(whr, POPULATION.waistHipRatio), 'straighter', 'more defined at the waist'),
    },
    {
      key: 'hipDrop',
      label: 'Hip drop',
      value: hipDropIn,
      display: `${hipDropIn.toFixed(1)}"`,
      unit: 'hip − waist',
      population: POPULATION.hipDrop,
      z: z(hipDropIn, POPULATION.hipDrop),
      reading: reading(z(hipDropIn, POPULATION.hipDrop), 'more curve through the hip', 'less curve through the hip'),
    },
    {
      key: 'bustSpan',
      label: 'Bust span',
      value: bustSpanIn,
      display: `${bustSpanIn.toFixed(1)}"`,
      unit: 'bust − underbust',
      population: POPULATION.bustSpan,
      z: z(bustSpanIn, POPULATION.bustSpan),
      reading: reading(z(bustSpanIn, POPULATION.bustSpan), 'fuller in the cup', 'shallower in the cup'),
    },
  ]
}

function assessBlocks(m: Measurements, crotchToWaistIn: number, hipDropIn: number): BlockAssessment[] {
  return SIZING_BLOCKS.map((block) => {
    const matches: string[] = []
    const mismatches: string[] = []

    const heightMiss = rangeMiss(m.heightIn, block.heightIn)
    if (heightMiss === 0) matches.push(`Height ${m.heightIn}" is inside the ${block.heightIn[0]}–${block.heightIn[1]}" range`)
    else mismatches.push(`Height is ${signed(heightMiss)}" outside the ${block.heightIn[0]}–${block.heightIn[1]}" range`)

    const inseamMiss = rangeMiss(m.inseamIn, block.inseamIn)
    if (inseamMiss === 0) matches.push(`Inseam ${m.inseamIn}" is inside the ${block.inseamIn[0]}–${block.inseamIn[1]}" range`)
    else mismatches.push(`Inseam is ${signed(inseamMiss)}" outside the ${block.inseamIn[0]}–${block.inseamIn[1]}" range`)

    // A block's "high rise" should land at or just under the natural waist.
    const riseTarget = crotchToWaistIn + RISE_CONTOUR_ALLOWANCE_IN
    const riseMiss = rangeMiss(riseTarget, block.highRiseIn)
    if (riseMiss === 0) matches.push(`Its high rise (${block.highRiseIn[0]}–${block.highRiseIn[1]}") lands at your natural waist`)
    else if (riseMiss > 0) mismatches.push(`Its high rise stops ${Math.abs(riseMiss).toFixed(1)}" below your natural waist`)
    else mismatches.push(`Its high rise sits ${Math.abs(riseMiss).toFixed(1)}" above your natural waist and will fold`)

    const dropMiss = rangeMiss(hipDropIn, block.hipDropIn)
    if (dropMiss === 0) matches.push(`Hip drop ${hipDropIn.toFixed(1)}" matches the block's ${block.hipDropIn[0]}–${block.hipDropIn[1]}"`)
    else if (dropMiss < 0) mismatches.push(`Your hip drop is ${Math.abs(dropMiss).toFixed(1)}" less than drafted — expect waistband gap`)
    else mismatches.push(`Your hip drop is ${dropMiss.toFixed(1)}" more than drafted — expect the hip to bind before the waist closes`)

    let verdict: BlockVerdict = 'misses'
    if (mismatches.length === 0) verdict = 'fits'
    else if (matches.length >= 2) verdict = 'partial'

    return { blockId: block.id, label: block.label, verdict, matches, mismatches }
  })
}

function classifyVertical(legRatioZ: number): VerticalArchetype {
  if (legRatioZ >= 0.75) return 'long-leg-short-torso'
  if (legRatioZ <= -0.75) return 'short-leg-long-torso'
  return 'balanced'
}

function classifyCurve(hipDropZ: number): CurveArchetype {
  if (hipDropZ >= 0.75) return 'curvy'
  if (hipDropZ <= -0.75) return 'straight'
  return 'moderate'
}

const VERTICAL_COPY: Record<VerticalArchetype, string> = {
  'long-leg-short-torso': 'long legs on a short torso',
  balanced: 'an average leg-to-torso split',
  'short-leg-long-torso': 'a long torso on short legs',
}

/**
 * Leg share and torso length are separate signals and can disagree.
 *
 * Someone can have an exactly average inseam-to-height ratio while their
 * natural waist still sits low — average legs, short torso. Reporting only the
 * leg ratio would call that body "balanced" and miss the thing that actually
 * misfits, so the headline reports whichever signal is further from average.
 */
function buildHeadline(
  m: Measurements,
  vertical: VerticalArchetype,
  torsoDeviationIn: number,
  blocks: BlockAssessment[],
  stranded: boolean,
): string {
  const stature = describeHeight(m.heightIn)

  let shape: string
  if (Math.abs(torsoDeviationIn) >= 0.5 && vertical === 'balanced') {
    shape =
      torsoDeviationIn < 0
        ? `legs that are an average share of your height but a torso ${Math.abs(torsoDeviationIn).toFixed(1)}" shorter than that height predicts`
        : `legs that are an average share of your height but a torso ${torsoDeviationIn.toFixed(1)}" longer than that height predicts`
  } else {
    shape = VERTICAL_COPY[vertical]
  }

  if (!stranded) {
    const fitting = blocks.find((b) => b.verdict === 'fits')
    return `At ${stature} with ${shape}, you sit inside the ${fitting?.label.toLowerCase() ?? 'standard block'}.`
  }

  const partial = blocks.filter((b) => b.verdict === 'partial').map((b) => b.label.toLowerCase())
  if (partial.length > 0) {
    return `At ${stature} with ${shape}, you fall between blocks — the ${partial.join(' and ')} each get part of you right and neither gets all of it.`
  }
  return `At ${stature} with ${shape}, no standard block is drafted for your proportions.`
}

export function computeProfile(m: Measurements): ProportionProfile {
  const { value: waistToFloorIn, estimated } = resolveWaistToFloor(m)
  const crotchToWaistIn = waistToFloorIn - m.inseamIn
  // What the same height would give on population-average proportions.
  const crotchToWaistExpectedIn =
    m.heightIn * (POPULATION.waistToFloorRatio.mean - POPULATION.legRatio.mean)
  const crotchToWaistDeviationIn = crotchToWaistIn - crotchToWaistExpectedIn
  const hipDropIn = m.hipIn - m.waistIn
  const bustSpanIn = m.bustIn - m.underbustIn

  const ratios = buildRatios(m, waistToFloorIn, hipDropIn, bustSpanIn)
  const legRatioZ = ratios.find((r) => r.key === 'legRatio')!.z
  const hipDropZ = ratios.find((r) => r.key === 'hipDrop')!.z

  const blocks = assessBlocks(m, crotchToWaistIn, hipDropIn)
  const stranded = !blocks.some((b) => b.verdict === 'fits')
  const vertical = classifyVertical(legRatioZ)

  return {
    measurements: m,
    ratios,
    crotchToWaistIn,
    crotchToWaistExpectedIn,
    crotchToWaistDeviationIn,
    waistToFloorIn,
    waistToFloorEstimated: estimated,
    hipDropIn,
    bustSpanIn,
    vertical,
    curve: classifyCurve(hipDropZ),
    blocks,
    stranded,
    headline: buildHeadline(m, vertical, crotchToWaistDeviationIn, blocks, stranded),
  }
}
