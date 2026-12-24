import BlockChart from './BlockChart'
import BodyDiagram from './BodyDiagram'
import PetitePanel from './PetitePanel'
import RatioChart from './RatioChart'
import type { PetiteAssessment } from '../engine/petite'
import type { ProportionProfile } from '../engine/types'

interface Props {
  profile: ProportionProfile
  assessment: PetiteAssessment
}

export default function ProportionPanel({ profile, assessment }: Props) {
  return (
    <div className="panel">
      <PetitePanel assessment={assessment} />

      <div className="stat-row">
        <div className="stat">
          <span className="stat-value">{profile.crotchToWaistIn.toFixed(1)}&quot;</span>
          <span className="stat-label">Crotch to natural waist</span>
        </div>
        <div className="stat">
          <span className="stat-value">{profile.measurements.inseamIn}&quot;</span>
          <span className="stat-label">Inseam</span>
        </div>
        <div className="stat">
          <span className="stat-value">{profile.hipDropIn.toFixed(1)}&quot;</span>
          <span className="stat-label">Hip drop (decides waistband gap)</span>
        </div>
        <div className="stat">
          <span className="stat-value">{profile.bustSpanIn.toFixed(1)}&quot;</span>
          <span className="stat-label">Bust span (bust minus underbust)</span>
        </div>
      </div>

      <div className="split">
        <BodyDiagram profile={profile} />
        <RatioChart ratios={profile.ratios} />
      </div>

      <BlockChart profile={profile} />

      {/*
        The per-block breakdown (profile.blocks) is still computed in
        proportions.ts — it drives `stranded` and the headline, and the
        BlockChart reads the same block definitions. Only its card list is kept
        off the page; nothing was removed from the engine.
      */}
    </div>
  )
}
