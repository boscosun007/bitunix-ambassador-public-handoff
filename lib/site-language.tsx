"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toTraditionalChinese } from "./traditional-chinese";

export type SiteLanguage = "zh" | "en" | "es" | "pt";

const PUBLIC_STORAGE_KEY = "bitunix-ambassador-language";

export function isSiteLanguage(value: unknown): value is SiteLanguage {
  return value === "en" || value === "zh" || value === "es" || value === "pt";
}

export function useSiteLanguage() {
  const [language, setLanguageState] = useState<SiteLanguage>("en");
  const languageSelectionVersion = useRef(0);

  useEffect(() => {
    const requestVersion = languageSelectionVersion.current;
    const saved = window.localStorage.getItem(PUBLIC_STORAGE_KEY);
    if (!isSiteLanguage(saved)) return;
    const timer = window.setTimeout(() => {
      if (requestVersion === languageSelectionVersion.current) setLanguageState(saved);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const setLanguage = useCallback((next: SiteLanguage) => {
    languageSelectionVersion.current += 1;
    setLanguageState(next);
    window.localStorage.setItem(PUBLIC_STORAGE_KEY, next);
    document.documentElement.lang = next === "zh" ? "zh-Hant" : next === "pt" ? "pt-BR" : next;
  }, []);

  useEffect(() => {
    document.documentElement.lang = language === "zh" ? "zh-Hant" : language === "pt" ? "pt-BR" : language;
    document.title = localeText(language,
      "Bitunix 全球大使计划｜让影响力突破边界",
      "Bitunix Global Ambassador Program | Let Your Influence Go Beyond Borders",
      "Programa Global de Embajadores Bitunix | Lleva tu influencia más allá",
      "Programa Global de Embaixadores Bitunix | Leve sua influência além");
  }, [language]);

  return {
    language,
    setLanguage,
    isEnglish: language === "en",
    isSpanish: language === "es",
    isPortuguese: language === "pt",
    isInternational: language !== "zh",
  };
}

export function localeText(language: SiteLanguage, zh: string, en: string, es: string, pt: string) {
  return language === "zh" ? toTraditionalChinese(zh) : language === "es" ? es : language === "pt" ? pt : en;
}

export function LanguageSwitcher({
  language,
  onChange,
  className = "",
}: {
  language: SiteLanguage;
  onChange: (language: SiteLanguage) => void;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const labels: Record<SiteLanguage, string> = {
    en: "English",
    zh: "繁體中文",
    es: "Español",
    pt: "Português",
  };
  const chooseLanguage = (next: SiteLanguage) => {
    onChange(next);
    setOpen(false);
    setDismissed(true);
    window.requestAnimationFrame(() => triggerRef.current?.focus());
  };

  return (
    <div
      className={`language-switcher${open ? " is-open" : ""}${dismissed ? " is-dismissed" : ""} ${className}`.trim()}
      onMouseEnter={() => { if (!dismissed) setOpen(true); }}
      onMouseLeave={() => { setOpen(false); setDismissed(false); }}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false); }}
    >
      <button
        ref={triggerRef}
        type="button"
        className="language-switcher-trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={localeText(language, "切換語言", "Switch language", "Cambiar idioma", "Alterar idioma")}
        onClick={() => { setDismissed(false); setOpen((current) => !current); }}
        onFocus={() => { if (!dismissed) setOpen(true); }}
      >
        <svg viewBox="0 0 24 24" focusable="false">
          <circle cx="12" cy="12" r="8.5" />
          <path d="M3.8 12h16.4M12 3.5c2.4 2.3 3.7 5.1 3.7 8.5S14.4 18.2 12 20.5C9.6 18.2 8.3 15.4 8.3 12S9.6 5.8 12 3.5Z" />
        </svg>
        <span>{labels[language]}</span>
        <i aria-hidden="true">⌄</i>
      </button>
      <div className="language-switcher-menu">
        <select
          className="language-switcher-native-options"
          aria-label={localeText(language, "語言選項", "Language options", "Opciones de idioma", "Opções de idioma")}
          value={language}
          size={4}
          onChange={(event) => chooseLanguage(event.target.value as SiteLanguage)}
        >
          {(["en", "zh", "es", "pt"] as SiteLanguage[]).map((option) => (
            <option value={option} key={option}>{labels[option]}</option>
          ))}
        </select>
      </div>
    </div>
  );
}
