import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Contact Sweep Pick",
  description:
    "Get in touch with the Sweep Pick editorial team for corrections, spec updates, or reader questions about robot vacuums and smart cleaning gear.",
  alternates: { canonical: "/contact" },
};

export default function ContactPage() {
  return (
    <>
      <h1>Contact Us</h1>
      <p>
        Spotted an outdated specification, a model revision we should note, or want to suggest a
        vacuum for an upcoming comparison? We read every reader note.
      </p>
      <h2>Editorial &amp; Reader Inquiries</h2>
      <p>
        Email our editorial desk at <strong>editorial@sweeppick.com</strong>. We typically
        respond within 2 business days.
      </p>
      <h2>Corrections</h2>
      <p>
        If a specification on Sweep Pick is wrong, tell us the model and the correct value with a
        source (manual or manufacturer page) and we will verify and update the article, noting
        the change.
      </p>
      <h2>Press &amp; Review Units</h2>
      <p>
        Manufacturers may request an address for loaner units, subject to our strict policy: we
        never guarantee coverage, preview copy prior to publication, or alter scores based on
        sample submissions.
      </p>
    </>
  );
}
