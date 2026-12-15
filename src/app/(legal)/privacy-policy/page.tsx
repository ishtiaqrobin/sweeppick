import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "Privacy Policy for Sweep Pick visitors across the United States, Canada, and the United Kingdom.",
  alternates: { canonical: "/privacy-policy" },
};

export default function PrivacyPolicyPage() {
  return (
    <>
      <h1>Privacy Policy</h1>
      <p>
        Sweep Pick respects your privacy. We do not require visitor registration or sell personal
        data.
      </p>
      <h2>1. Analytics</h2>
      <p>
        We use privacy-respecting web analytics (Cloudflare Web Analytics and, where enabled,
        Google Analytics) to understand aggregate page traffic and performance. Analytics data is
        used in aggregate to improve our guides.
      </p>
      <h2>2. Outbound Affiliate Links</h2>
      <p>
        When you click an outbound link to Amazon (US, UK, or Canada), Amazon may set cookies on
        its own domain in accordance with Amazon&apos;s Privacy Notice in order to attribute
        qualifying referral purchases. We also log anonymous outbound click counts (post ID,
        ASIN, and general country code) to evaluate guide helpfulness.
      </p>
      <h2>3. Your Rights (GDPR / UK GDPR / CCPA)</h2>
      <p>
        If you contact us via email, your correspondence is used solely to reply to your inquiry
        and deleted upon request.
      </p>
    </>
  );
}
