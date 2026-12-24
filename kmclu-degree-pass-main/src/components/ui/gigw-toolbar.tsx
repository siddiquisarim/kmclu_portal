import React, { createContext, useContext, useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";

type FontSize = "sm" | "base" | "lg";
type Contrast = "normal" | "high";

interface AccessibilityContextType {
  fontSize: FontSize;
  setFontSize: (size: FontSize) => void;
  contrast: Contrast;
  toggleContrast: () => void;
}

const AccessibilityContext = createContext<AccessibilityContextType>({
  fontSize: "base",
  setFontSize: () => {},
  contrast: "normal",
  toggleContrast: () => {},
});

const PREFS_KEY = "kmclu.a11y";

export function AccessibilityProvider({ children }: { children: React.ReactNode }) {
  const [fontSize, setFontSize] = useState<FontSize>("base");
  const [contrast, setContrast] = useState<Contrast>("normal");
  const [loaded, setLoaded] = useState(false);

  // Remember the visitor's text size and contrast between visits (GIGW).
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(PREFS_KEY) ?? "{}");
      if (saved.fontSize === "sm" || saved.fontSize === "base" || saved.fontSize === "lg") setFontSize(saved.fontSize);
      if (saved.contrast === "high" || saved.contrast === "normal") setContrast(saved.contrast);
    } catch {
      // storage unavailable — defaults are fine
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify({ fontSize, contrast }));
    } catch {
      // ignore
    }
  }, [fontSize, contrast, loaded]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove("text-scale-sm", "text-scale-lg", "high-contrast");

    if (fontSize === "sm") root.classList.add("text-scale-sm");
    if (fontSize === "lg") root.classList.add("text-scale-lg");
    if (contrast === "high") root.classList.add("high-contrast");
  }, [fontSize, contrast]);

  const toggleContrast = () => {
    setContrast((prev) => (prev === "normal" ? "high" : "normal"));
  };

  return (
    <AccessibilityContext.Provider
      value={{ fontSize, setFontSize, contrast, toggleContrast }}
    >
      <div className={contrast === "high" ? "high-contrast-mode" : ""}>
        {children}
      </div>
    </AccessibilityContext.Provider>
  );
}

export const useAccessibility = () => useContext(AccessibilityContext);

export function GigwToolbar() {
  const { fontSize, setFontSize, contrast, toggleContrast } = useAccessibility();

  return (
    <>
      {/* 1. GIGW Mandatory Skip to Main Content Link */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-amber-600 focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-white focus:outline-none focus:ring-2 focus:ring-white"
      >
        Skip to main content / मुख्य सामग्री पर जाएं
      </a>

      {/* 2. Top GIGW Utility Governance Header */}
      <div className="bg-slate-900 text-slate-200 border-b border-white/10 text-xs py-1.5 px-4 sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="font-medium tracking-wide">
              उत्तर प्रदेश सरकार | Government of Uttar Pradesh
            </span>
          </div>

          {/* GIGW Accessibility & Language Tools (right padding leaves room for the docked language toggle) */}
          <div className="flex items-center gap-4 sm:pr-32">
            {/* Font Size Adjusters */}
            <div
              className="flex items-center gap-1 border-r border-slate-700 pr-3"
              role="group"
              aria-label="Text Size Controls"
            >
              <button
                type="button"
                onClick={() => setFontSize("sm")}
                aria-label="Decrease text size"
                className={`px-1.5 py-0.5 rounded text-[11px] font-bold transition hover:bg-slate-800 ${
                  fontSize === "sm" ? "bg-amber-500 text-slate-950" : ""
                }`}
              >
                A-
              </button>
              <button
                type="button"
                onClick={() => setFontSize("base")}
                aria-label="Standard text size"
                className={`px-1.5 py-0.5 rounded text-xs font-bold transition hover:bg-slate-800 ${
                  fontSize === "base" ? "bg-amber-500 text-slate-950" : ""
                }`}
              >
                A
              </button>
              <button
                type="button"
                onClick={() => setFontSize("lg")}
                aria-label="Increase text size"
                className={`px-1.5 py-0.5 rounded text-sm font-bold transition hover:bg-slate-800 ${
                  fontSize === "lg" ? "bg-amber-500 text-slate-950" : ""
                }`}
              >
                A+
              </button>
            </div>

            {/* High Contrast Toggle */}
            <button
              type="button"
              onClick={toggleContrast}
              aria-label="Toggle High Contrast Mode"
              className={`rounded border px-2 py-0.5 text-[11px] font-semibold transition ${
                contrast === "high"
                  ? "border-amber-400 bg-amber-400 text-black"
                  : "border-slate-700 hover:bg-slate-800"
              }`}
            >
              {contrast === "high" ? "Normal View" : "High Contrast"}
            </button>

            {/* Screen Reader Access link */}
            <Link to="/screen-reader" className="hidden sm:inline-block text-slate-400 hover:text-white">
              Screen Reader Access
            </Link>
            <Link to="/sitemap" className="hidden sm:inline-block text-slate-400 hover:text-white">
              Sitemap
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}