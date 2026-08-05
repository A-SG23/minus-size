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
      <p className="headline">{profile.headline}</p>

      <PetitePanel assessment={assessment} />

      <div className="stat-row">
        <div className="stat">
          <span className="stat-value">{profile.crotchToWaistIn.toFixed(1)}&quot;</span>
          <span className="stat-label">Crotch to natural waist</span>
          <span className="stat-note">
            {profile.crotchToWaistDeviationIn < -0.25
              ? `${Math.abs(profile.crotchToWaistDeviationIn).toFixed(1)}" shorter than your height predicts`
              : profile.crotchToWaistDeviationIn > 0.25
                ? `${profile.crotchToWaistDeviationIn.toFixed(1)}" longer than your height predicts`
                : 'In line with your height'}
            {profile.waistToFloorEstimated ? ' (estimated)' : ''}
          </span>
        </div>
        <div className="stat">
          <span className="stat-value">{profile.measurements.inseamIn}&quot;</span>
          <span className="stat-label">Inseam</span>
          <span className="stat-note">Standard block is cut for 30–33&quot;</span>
        </div>
        <div className="stat">
          <span className="stat-value">{profile.hipDropIn.toFixed(1)}&quot;</span>
          <span className="stat-label">Hip drop</span>
          <span className="stat-note">Hip minus waist. Decides waistband gap</span>
        </div>
        <div className="stat">
          <span className="stat-value">{profile.bustSpanIn.toFixed(1)}&quot;</span>
          <span className="stat-label">Bust span</span>
          <span className="stat-note">Bust minus underbust. One inch per cup</span>
        </div>
      </div>

      <div className="split">
        <BodyDiagram profile={profile} />
        <RatioChart ratios={profile.ratios} />
      </div>

      <BlockChart profile={profile} />

      {/*
        The per-block breakdown (profile.blocks) is still computed in
        proportions.ts — it drives `stranded` and the headline above, and the
        BlockChart reads the same block definitions. Only its card list is kept
        off the page; nothing was removed from the engine.
      */}
    </div>
  )
}
