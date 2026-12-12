import type { MetadataRoute } from "next";
import { SITE_DEFAULTS } from "@/lib/constants";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: SITE_DEFAULTS.siteName,
    short_name: SITE_DEFAULTS.siteName,
    description: SITE_DEFAULTS.tagline,
    start_url: "/",
    display: "standalone",
    background_color: "#faf9f5",
    theme_color: "#c6613f",
  };
}

