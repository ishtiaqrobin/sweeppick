import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Editorial Policy",
  description:
    "Sweep Pick editorial policy: independence, no paid placements, spec verification, corrections, and affiliate transparency.",
  alternates: { canonical: "/editorial-policy" },
};

export default function EditorialPolicyPage() {
  return (
    <>
      <h1>Editorial Policy</h1>
      <h2>Independence</h2>
      <p>
        Sweep Pick recommendations are made by our editorial team. Brands and retailers cannot pay
        for placement, ranking, or score changes, and affiliate commission rates do not influence
        which products we recommend.
      </p>
      <h2>Accuracy &amp; Labelling</h2>
      <p>
        Specifications are verified against manufacturer manuals and official pages where
        available. Manufacturer-stated figures are labelled as such; we do not present them as
        independent measurements, and we do not claim hands-on testing that did not happen. See{" "}
        <Link href="/how-we-research">How We Research</Link>.
      </p>
      <h2>Prices &amp; Ratings</h2>
      <p>
        We do not display Amazon prices, deals, availability, or Amazon star ratings. Scores on
        Sweep Pick are our own editorial scores. Check the retailer for current price and stock.
      </p>
      <h2>Corrections</h2>
      <p>
        Verified errors are corrected promptly and the article&apos;s updated date is refreshed.
        Report a possible error via our <Link href="/contact">Contact</Link> page.
      </p>
      <h2>Affiliate Transparency</h2>
      <p>
        Retail links may earn us a commission at no extra cost to you. Full details are in our{" "}
        <Link href="/affiliate-disclosure">Affiliate Disclosure</Link>.
      </p>
    </>
  );
}
