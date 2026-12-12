import { z } from "zod";
import { SITE_DEFAULTS } from "./constants";

export const envSchema = z.object({
  NEXT_PUBLIC_SITE_URL: z.string().url().default(SITE_DEFAULTS.defaultUrl),
  NEXT_PUBLIC_MEDIA_URL: z.string().url().default(SITE_DEFAULTS.defaultMediaUrl),
  SESSION_SECRET: z.string().min(32, "SESSION_SECRET must be at least 32 characters"),
  API_KEY_SALT: z.string().min(16, "API_KEY_SALT must be at least 16 characters"),
  INDEXNOW_KEY: z.string().min(8, "INDEXNOW_KEY must be at least 8 characters"),
  CRON_SECRET: z.string().min(16, "CRON_SECRET must be at least 16 characters"),
  CREATORS_API_ENABLED: z.enum(["true", "false"]).default("false"),
  CREATORS_CLIENT_ID: z.string().optional().default(""),
  CREATORS_CLIENT_SECRET: z.string().optional().default(""),
});

export type ValidatedEnv = z.infer<typeof envSchema>;

export function parseEnv(rawEnv: Record<string, unknown>): ValidatedEnv {
  return envSchema.parse({
    NEXT_PUBLIC_SITE_URL: rawEnv.NEXT_PUBLIC_SITE_URL || SITE_DEFAULTS.defaultUrl,
    NEXT_PUBLIC_MEDIA_URL: rawEnv.NEXT_PUBLIC_MEDIA_URL || SITE_DEFAULTS.defaultMediaUrl,
    SESSION_SECRET: rawEnv.SESSION_SECRET,
    API_KEY_SALT: rawEnv.API_KEY_SALT,
    INDEXNOW_KEY: rawEnv.INDEXNOW_KEY,
    CRON_SECRET: rawEnv.CRON_SECRET,
    CREATORS_API_ENABLED: rawEnv.CREATORS_API_ENABLED === "true" ? "true" : "false",
    CREATORS_CLIENT_ID: rawEnv.CREATORS_CLIENT_ID || "",
    CREATORS_CLIENT_SECRET: rawEnv.CREATORS_CLIENT_SECRET || "",
  });
}

