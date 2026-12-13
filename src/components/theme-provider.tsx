"use client";

import * as React from "react";

/**
 * Minimal theme provider — replaces `next-themes`.
 *
 * WHY: `next-themes` injects a blocking inline `<script>` via
 * `dangerouslySetInnerHTML`. Turbopack's `keepNames` transform rewrites the
 * function inside that string to `__name(k2, "k2")`, but the `__name` helper
 * only exists in the module scope of the bundle — not inside the inline
 * script. The result is `ReferenceError: __name is not defined` on every page.
 *
 * Upstream: https://github.com/pacocoursey/next-themes/issues/370
 *
 * This provider does the same job with no injected script:
 *  - reads the stored preference in a layout effect (before paint)
 *  - toggles the `dark` class on <html>
 *  - persists to localStorage
 *
 * The preference is "light" | "dark" | "system". `resolvedTheme` is the
 * concrete "light" | "dark" actually applied; when the preference is
 * "system" it follows `prefers-color-scheme` and updates live if the OS
 * setting changes.
 */

type Theme = "light" | "dark" | "system";
type ResolvedTheme = "light" | "dark";

interface ThemeContextValue {
  theme: Theme;
  resolvedTheme: ResolvedTheme;
  setTheme: (theme: Theme) => void;
}

const STORAGE_KEY = "theme";
const DARK_QUERY = "(prefers-color-scheme: dark)";

const ThemeContext = React.createContext<ThemeContextValue | null>(null);

function readStoredTheme(fallback: Theme): Theme {
  if (typeof window === "undefined") return fallback;
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === "light" || stored === "dark" || stored === "system") {
      return stored;
    }
  } catch {
    // localStorage can throw in private mode / blocked-cookie contexts.
  }
  return fallback;
}

function subscribeToSystemTheme(onChange: () => void): () => void {
  const media = window.matchMedia(DARK_QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function systemThemeSnapshot(): ResolvedTheme {
  return window.matchMedia(DARK_QUERY).matches ? "dark" : "light";
}

function systemThemeServerSnapshot(): ResolvedTheme {
  return "light";
}

function applyThemeClass(theme: ResolvedTheme) {
  const root = document.documentElement;
  root.classList.remove("light", "dark");
  root.classList.add(theme);
  root.style.colorScheme = theme;
}

export function ThemeProvider({
  children,
  defaultTheme = "system",
}: {
  children: React.ReactNode;
  defaultTheme?: Theme;
}) {
  // Lazy initialiser reads localStorage on the client and falls back to the
  // default during SSR, so no setState-in-effect is needed.
  const [theme, setThemeState] = React.useState<Theme>(() =>
    readStoredTheme(defaultTheme)
  );
  // Live OS preference; updates automatically when it changes, which is
  // what makes "system" track the OS in real time.
  const systemTheme = React.useSyncExternalStore(
    subscribeToSystemTheme,
    systemThemeSnapshot,
    systemThemeServerSnapshot
  );
  const resolvedTheme: ResolvedTheme = theme === "system" ? systemTheme : theme;

  // Apply the class before paint. This only touches the DOM — no state update.
  React.useLayoutEffect(() => {
    applyThemeClass(resolvedTheme);
  }, [resolvedTheme]);

  const setTheme = React.useCallback((next: Theme) => {
    setThemeState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage failures — the class is applied by the effect.
    }
  }, []);

  const value = React.useMemo<ThemeContextValue>(
    () => ({ theme, resolvedTheme, setTheme }),
    [theme, resolvedTheme, setTheme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const context = React.useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
}
