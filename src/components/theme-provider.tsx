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
 */

type Theme = "light" | "dark";

interface ThemeContextValue {
  theme: Theme;
  resolvedTheme: Theme;
  setTheme: (theme: Theme) => void;
}

const STORAGE_KEY = "theme";

const ThemeContext = React.createContext<ThemeContextValue | null>(null);

function readStoredTheme(fallback: Theme): Theme {
  if (typeof window === "undefined") return fallback;
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === "light" || stored === "dark") return stored;
  } catch {
    // localStorage can throw in private mode / blocked-cookie contexts.
  }
  return fallback;
}

function applyThemeClass(theme: Theme) {
  const root = document.documentElement;
  root.classList.remove("light", "dark");
  root.classList.add(theme);
  root.style.colorScheme = theme;
}

export function ThemeProvider({
  children,
  defaultTheme = "light",
}: {
  children: React.ReactNode;
  defaultTheme?: Theme;
}) {
  // Lazy initialiser reads localStorage on the client and falls back to the
  // default during SSR, so no setState-in-effect is needed.
  const [theme, setThemeState] = React.useState<Theme>(() =>
    readStoredTheme(defaultTheme)
  );

  // Apply the class before paint. This only touches the DOM — no state update.
  React.useLayoutEffect(() => {
    applyThemeClass(theme);
  }, [theme]);

  const setTheme = React.useCallback((next: Theme) => {
    setThemeState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage failures — the class is applied by the effect.
    }
  }, []);

  const value = React.useMemo<ThemeContextValue>(
    () => ({ theme, resolvedTheme: theme, setTheme }),
    [theme, setTheme]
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

