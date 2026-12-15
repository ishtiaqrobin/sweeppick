import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "How We Research Vacuums",
  description:
    "Sweep Pick's spec-verified research method for robot vacuums and smart cleaning gear: manufacturer manuals, verified specifications, and honest labelling of what we have and have not measured.",
  alternates: { canonical: "/how-we-research" },
};

export default function HowWeResearchPage() {
  return (
    <>
      <h1>How We Research Vacuums</h1>
      <p>
        Sweep Pick is a research-first publication. Most of our recommendations are built by
        verifying specifications against manufacturer manuals, official product pages, and
        retailer listings, then comparing models on the features that decide real-world results.
        We label claims honestly: a manufacturer-stated specification is never presented as our
        own measurement, and we never claim hands-on testing we did not do.
      </p>
      <h2>1. Specification Verification</h2>
      <ul>
        <li>
          <strong>Suction (Pa), battery minutes, dustbin/water-tank size, height, and noise</strong>{" "}
          are checked against manuals and official spec sheets. Where sources disagree, we note
          the conflict instead of picking the flattering number.
        </li>
        <li>
          <strong>Navigation and obstacle avoidance</strong> are classified by type (LiDAR,
          camera vSLAM, structured light, gyroscope, random-bump) because the type predicts
          mapping quality better than brand names for the same technology.
        </li>
        <li>
          <strong>Dock functions</strong> are listed exactly: self-empty (bagged or bagless), mop
          washing, hot-air drying, water refill, and detergent — not just &ldquo;all-in-one
          dock&rdquo;.
        </li>
      </ul>
      <h2>2. Fit for Real Homes</h2>
      <ul>
        <li>Robot height vs. common sofa/bed clearance, threshold climbing, and dark-floor cliff-sensor behaviour.</li>
        <li>Pet-hair suitability: brush-roll design, filtration, and obstacle avoidance around pet waste and cables.</li>
        <li>Floor mix: mop lift height on carpet, hard-floor water control, and carpet boost behaviour.</li>
        <li>Maintenance reality: bag/filter/brush replacement cadence and app/voice support (Alexa, Google, Matter where stated).</li>
      </ul>
      <h2>3. Scoring</h2>
      <p>
        Sweep Pick scores are our own editorial judgement out of 5, weighing verified specs,
        feature completeness for the category, maintenance burden, and known model weaknesses.
        They are <strong>not</strong> Amazon star ratings, and we do not display Amazon prices or
        deals.
      </p>
      <h2>4. Updates &amp; Corrections</h2>
      <p>
        Models are revised and replaced frequently. Articles carry an updated date, and material
        spec corrections are applied after verification. See our{" "}
        <Link href="/editorial-policy">Editorial Policy</Link> and{" "}
        <Link href="/affiliate-disclosure">Affiliate Disclosure</Link>.
      </p>
    </>
  );
}
