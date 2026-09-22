import { LANDING_IMAGE } from '../assets/landingImage'

export default function Landing() {
  return (
    <section className="landing">
      <div className="landing-copy">
        <h1>petite clothes that fit.</h1>
        <p>
          Petite doesn&apos;t just mean &ldquo;short&rdquo; or &ldquo;small.&rdquo; It comes in many different frames.
          Many petite articles of clothing fit some petite girls and don&apos;t fit others.
        </p>
        <p>If you live this struggle, minus is here to help you.</p>
      </div>

      <div className="landing-image">
        <img src={LANDING_IMAGE} alt="A rail of delicate bras on gold hangers" />
      </div>
    </section>
  )
}
