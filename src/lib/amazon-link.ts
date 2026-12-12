import type { AffiliateMode } from "./constants";

export interface AffiliateLinkSettings {
  affiliateMode: AffiliateMode;
  amazonTagUs: string;
  amazonTagUk?: string;
  amazonTagCa?: string;
}

const ASIN_PATH_REGEX =
  /(?:\/dp\/|\/gp\/product\/|\/gp\/aw\/d\/|\/exec\/obidos\/asin\/|\/product\/)([A-Z0-9]{10})(?:[/?&#]|$)/i;

const AMAZON_HOST_REGEX = /^(?:www\.|smile\.|m\.)?amazon\.(?:com|co\.uk|ca)$/i;

export function isValidAsin(asin: string): boolean {
  return /^[A-Z0-9]{10}$/i.test(asin.trim());
}

/**
 * Extracts a 10-character Amazon ASIN either from a raw ASIN string or from a
 * host-validated Amazon URL (amazon.com, amazon.co.uk, amazon.ca).
 * Rejects non-Amazon domains, lookalike domains, and non-HTTP(S) schemes.
 */
export function extractAsin(urlOrAsin: string): string | null {
  const trimmed = urlOrAsin.trim();
  if (isValidAsin(trimmed)) {
    return trimmed.toUpperCase();
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return null;
  }

  if (!AMAZON_HOST_REGEX.test(parsed.hostname)) {
    return null;
  }

  const match = parsed.pathname.match(ASIN_PATH_REGEX);
  return match?.[1] ? match[1].toUpperCase() : null;
}

export function isAffiliateActive(
  settings: Pick<AffiliateLinkSettings, "affiliateMode">
): boolean {
  return settings.affiliateMode === "active";
}

export function buildAmazonUrl(asin: string, settings: AffiliateLinkSettings): string {
  const cleanAsin = asin.trim().toUpperCase();
  const base = `https://www.amazon.com/dp/${cleanAsin}`;

  if (settings.affiliateMode === "disabled" || !settings.amazonTagUs?.trim()) {
    return base;
  }

  return `${base}?tag=${encodeURIComponent(settings.amazonTagUs.trim())}`;
}

export function buildAmazonUrlForCountry(
  asin: string,
  settings: AffiliateLinkSettings,
  country: "us" | "uk" | "ca" = "us"
): string {
  const cleanAsin = asin.trim().toUpperCase();
  const domainMap = {
    us: "www.amazon.com",
    uk: "www.amazon.co.uk",
    ca: "www.amazon.ca",
  } as const;
  const tagMap = {
    us: settings.amazonTagUs,
    uk: settings.amazonTagUk || settings.amazonTagUs,
    ca: settings.amazonTagCa || settings.amazonTagUs,
  } as const;

  const base = `https://${domainMap[country]}/dp/${cleanAsin}`;
  const selectedTag = tagMap[country]?.trim();

  if (settings.affiliateMode === "disabled" || !selectedTag) {
    return base;
  }

  return `${base}?tag=${encodeURIComponent(selectedTag)}`;
}

export function rewriteAmazonHref(rawHref: string, settings: AffiliateLinkSettings): string {
  let decodedHref = rawHref.replace(/&amp;/g, "&");
  if (/tag%3D/i.test(decodedHref)) {
    try {
      decodedHref = decodeURIComponent(decodedHref);
    } catch {
      // keep raw if malformed
    }
  }

  let parsed: URL;
  try {
    parsed = new URL(decodedHref);
  } catch {
    return rawHref;
  }

  if (!AMAZON_HOST_REGEX.test(parsed.hostname)) {
    return rawHref;
  }

  if (settings.affiliateMode === "disabled") {
    parsed.searchParams.delete("tag");
    return parsed.toString();
  }

  const hostLower = parsed.hostname.toLowerCase();
  let tagToApply = settings.amazonTagUs?.trim() || "";
  if (hostLower.endsWith(".co.uk") && settings.amazonTagUk?.trim()) {
    tagToApply = settings.amazonTagUk.trim();
  } else if (hostLower.endsWith(".ca") && settings.amazonTagCa?.trim()) {
    tagToApply = settings.amazonTagCa.trim();
  }

  if (tagToApply) {
    parsed.searchParams.set("tag", tagToApply);
  }

  return parsed.toString();
}

export function applyAffiliateModeToHtml(
  html: string,
  settings: AffiliateLinkSettings
): string {
  if (!html) return "";

  return html.replace(
    /<a\b([^>]*?)\bhref=(["'])([^"']*amazon\.(?:com|co\.uk|ca)[^"']*)\2([^>]*)>/gi,
    (_full, before: string, quote: string, href: string, after: string) => {
      const updatedHref = rewriteAmazonHref(href, settings).replace(/&/g, "&amp;");
      return `<a${before}href=${quote}${updatedHref}${quote}${after}>`;
    }
  );
}
