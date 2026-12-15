import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "About Sweep Pick",
  description:
    "Sweep Pick is an independent robot vacuum and smart cleaning publication: spec-verified reviews, comparisons, and guides for the US, Canada, and UK.",
  alternates: { canonical: "/about" },
};

export default function AboutPage() {
  return (
    <>
      <h1>About Sweep Pick</h1>
      <p>
        <strong>Sweep Pick</strong> is an independent robot vacuum and smart cleaning publication
        for readers in the United States, Canada, and the United Kingdom. We research robot
        vacuums first — plus cordless stick, handheld, upright, and wet-dry cleaners — so you can
        choose based on navigation, obstacle avoidance, suction, dock functions, and maintenance,
        not marketing claims.
      </p>
      <h2>Why We Started Sweep Pick</h2>
      <p>
        Vacuum marketing is full of inflated suction numbers, vague &ldquo;AI obstacle
        avoidance&rdquo; claims, and dock features that sound identical but behave very
        differently. Small details — robot height under your sofa, mop lift on carpet, whether
        the dock washes and dries pads, how often you must replace bags and filters — decide
        whether a vacuum quietly keeps your home clean or becomes another chore.
      </p>
      <h2>Editorial Independence</h2>
      <p>
        We never accept paid placements or compensation from brands in exchange for favorable
        scores. Our work is reader-supported through qualifying retail commissions — read{" "}
        <Link href="/how-we-research">How We Research</Link>, our{" "}
        <Link href="/editorial-policy">Editorial Policy</Link>, and our{" "}
        <Link href="/affiliate-disclosure">Affiliate Disclosure</Link> for complete details.
      </p>
    </>
  );
}
