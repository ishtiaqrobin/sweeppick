import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "How We Research Vacuums",
  description:
    "Sweep Pick's spec-verified research method for robot vacuums and smart cleaning gear.",
  alternates: { canonical: "/how-we-research" },
  robots: { index: false, follow: true },
};

export default function HowWeTestPage() {
  return (
    <>
      <h1>How We Research Vacuums</h1>
      <p>
        This page has moved. Read our full methodology at{" "}
        <Link href="/how-we-research">How We Research</Link> — spec-verified research, honest
        labelling of manufacturer claims, and our own editorial scores (never Amazon ratings or
        prices).
      </p>
    </>
  );
}
