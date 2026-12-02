import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { readStorage, writeStorage } from "../lib/storage";
import { ThemeContext } from "./ThemeContext";

// Keep in sync with the inline script in index.html.
const STORAGE_KEY = "theme";

const readTheme = () => (readStorage(STORAGE_KEY) === "light" ? "light" : "dark");

/**
 * Owns the app theme ("dark" | "light").
 * - Writes <html data-theme="..."> so the CSS tokens in index.css switch.
 * - Persists the choice and syncs it across browser tabs.
 */
export default function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(readTheme);
  const timer = useRef(0);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    writeStorage(STORAGE_KEY, theme);
  }, [theme]);

  // Follow changes made in another tab.
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === STORAGE_KEY) setThemeState(readTheme());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => () => clearTimeout(timer.current), []);

  const setTheme = useCallback((next) => {
    // Briefly enable the cross-fade transition defined in index.css.
    const root = document.documentElement;
    root.setAttribute("data-theme-switching", "");
    clearTimeout(timer.current);
    timer.current = setTimeout(
      () => root.removeAttribute("data-theme-switching"),
      350,
    );
    setThemeState(next);
  }, []);

  const toggleTheme = useCallback(
    () => setTheme(theme === "dark" ? "light" : "dark"),
    [theme, setTheme],
  );

  const value = useMemo(
    () => ({ theme, isDark: theme === "dark", setTheme, toggleTheme }),
    [theme, setTheme, toggleTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
