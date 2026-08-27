import BlockScatter from './BlockScatter'
import type { Region } from './BlockScatter'
import { GIRTH_BLOCKS, SIZING_BLOCKS } from '../engine/reference'
import type { ProportionProfile } from '../engine/types'

const VERTICAL_REGIONS: Region[] = SIZING_BLOCKS.map((b) => ({
  id: b.id,
  short: b.short,
  label: `${b.label}: drafted for ${b.heightIn[0]}–${b.heightIn[1]}" height and a ${b.inseamIn[0]}–${b.inseamIn[1]}" inseam.`,
  x: b.inseamIn,
  y: b.heightIn,
}))

const GIRTH_REGIONS: Region[] = GIRTH_BLOCKS.map((b) => ({
  id: b.id,
  short: b.short,
  label: `${b.label}: ${b.waistIn[0]}–${b.waistIn[1]}" waist and a ${b.bustIn[0]}–${b.bustIn[1]}" bust. ${b.note}`,
  x: b.waistIn,
  y: b.bustIn,
}))

export default function BlockChart({ profile }: { profile: ProportionProfile }) {
  const m = profile.measurements

  return (
    <>
      <BlockScatter
        title="Which block do you fall into?"
        xTitle="Inseam"
        yTitle="Height"
        xDomain={[23, 38]}
        yDomain={[56, 75]}
        xTicks={[24, 26, 28, 30, 32, 34, 36, 38]}
        yTicks={[56, 60, 64, 68, 72]}
        regions={VERTICAL_REGIONS}
        point={{ x: m.inseamIn, y: m.heightIn }}
        ariaLabel="Height against inseam, against the blocks US womenswear is cut from"
      />

      <BlockScatter
        title="And on girth?"
        xTitle="Waist"
        yTitle="Bust"
        xDomain={[18, 37]}
        yDomain={[26, 45]}
        xTicks={[18, 21, 24, 27, 30, 33, 36]}
        yTicks={[28, 32, 36, 40, 44]}
        regions={GIRTH_REGIONS}
        point={{ x: m.waistIn, y: m.bustIn }}
        ariaLabel="Waist against bust, against the ranges brands actually grade"
      />
    </>
  )
}
