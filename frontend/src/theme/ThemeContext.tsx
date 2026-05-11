import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type ThemeName = "light" | "dark";
export type FontScale = "compact" | "comfortable" | "large";

const STORAGE_KEY = "yamax_theme";
const FONT_KEY = "yamax_font_scale";

const FONT_SCALES: Record<FontScale, number> = {
  compact: 0.92,
  comfortable: 1,
  large: 1.12,
};

type ThemeContextValue = {
  theme: ThemeName;
  setTheme: (t: ThemeName) => void;
  toggleTheme: () => void;
  fontScale: FontScale;
  setFontScale: (f: FontScale) => void;
};

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

function readStoredTheme(): ThemeName {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "dark" || stored === "light") return stored;
  } catch {
    /* ignore */
  }
  if (typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches) {
    return "dark";
  }
  return "light";
}

function readStoredFont(): FontScale {
  try {
    const stored = localStorage.getItem(FONT_KEY) as FontScale | null;
    if (stored && stored in FONT_SCALES) return stored;
  } catch {
    /* ignore */
  }
  return "comfortable";
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeName>(() => readStoredTheme());
  const [fontScale, setFontScaleState] = useState<FontScale>(() => readStoredFont());

  useEffect(() => {
    document.body.dataset.theme = theme;
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      /* ignore */
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.style.setProperty("--yx-font-scale", String(FONT_SCALES[fontScale]));
    try {
      localStorage.setItem(FONT_KEY, fontScale);
    } catch {
      /* ignore */
    }
  }, [fontScale]);

  const setTheme = useCallback((t: ThemeName) => setThemeState(t), []);
  const setFontScale = useCallback((f: FontScale) => setFontScaleState(f), []);
  const toggleTheme = useCallback(
    () => setThemeState((t) => (t === "light" ? "dark" : "light")),
    [],
  );

  const value = useMemo(
    () => ({ theme, setTheme, toggleTheme, fontScale, setFontScale }),
    [theme, setTheme, toggleTheme, fontScale, setFontScale],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used within ThemeProvider");
  }
  return ctx;
}
