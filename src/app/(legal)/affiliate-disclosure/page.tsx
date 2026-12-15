import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Affiliate Disclosure",
  description: "FTC and Amazon Associates Program disclosure for Sweep Pick.",
  alternates: { canonical: "/affiliate-disclosure" },
};

export default function AffiliateDisclosurePage() {
  return (
    <>
      <h1>Affiliate Disclosure</h1>
      <p>
        <strong>As an Amazon Associate I earn from qualifying purchases.</strong>
      </p>
      <p>
        Sweep Pick participates in the Amazon Services LLC Associates Program (including US, UK,
        and Canada marketplaces), an affiliate advertising program designed to provide a means
        for sites to earn advertising fees by advertising and linking to Amazon.com,
        Amazon.co.uk, Amazon.ca, and affiliated sites.
      </p>
      <h2>How Affiliate Commissions Work</h2>
      <p>
        When you click a retail link on Sweep Pick and complete a qualifying purchase, we may earn
        a small referral commission at <strong>zero extra cost to you</strong>. Retail prices
        remain identical whether you use our links or visit the retailer directly.
      </p>
      <h2>No Prices or Amazon Ratings on Sweep Pick</h2>
      <p>
        Sweep Pick does not have access to Amazon&apos;s Creators API, so we do not display Amazon
        prices, deals, availability, or Amazon star ratings. Any score shown on Sweep Pick is our
        own editorial score. Always check the retailer page for current price and availability
        before buying.
      </p>
      <h2>Editorial Integrity</h2>
      <p>
        Affiliate partnerships never dictate our editorial scores or top picks. Products are
        chosen on verified specifications, feature fit for real homes, build quality, and
        long-term maintenance costs.
      </p>
    </>
  );
}
