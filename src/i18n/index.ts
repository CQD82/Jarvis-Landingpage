import i18n from "i18next";
import { initReactI18next } from "react-i18next";

export const SUPPORTED_LANGUAGES = ["de", "en", "fr", "es", "el"] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export const LANGUAGE_LABELS: Record<SupportedLanguage, string> = {
  de: "Deutsch",
  en: "English",
  fr: "Français",
  es: "Español",
  el: "Ελληνικά",
};

const STORAGE_KEY = "jarvis-lang";

const isSupported = (code: string | null | undefined): code is SupportedLanguage =>
  !!code && (SUPPORTED_LANGUAGES as readonly string[]).includes(code);

/**
 * A manual choice (remembered in localStorage) wins; otherwise the first
 * browser/OS language we support; otherwise English.
 */
function detectLanguage(): SupportedLanguage {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (isSupported(stored)) return stored;
  } catch {
    // Storage can be blocked — fall through to the browser languages.
  }
  for (const tag of navigator.languages ?? [navigator.language]) {
    const base = tag?.slice(0, 2).toLowerCase();
    if (isSupported(base)) return base;
  }
  return "en";
}

// Each locale is its own chunk: a visitor downloads one language instead
// of all five (together they were more than half of the main bundle).
const loaders = import.meta.glob<{ default: Record<string, unknown> }>("./locales/*.json");

i18n
  .use({
    type: "backend",
    read(
      language: string,
      _namespace: string,
      callback: (error: unknown, data: Record<string, unknown> | null) => void,
    ) {
      const load = loaders[`./locales/${language}.json`];
      if (!load) {
        callback(new Error(`No locale for "${language}"`), null);
        return;
      }
      load().then(
        (module) => callback(null, module.default),
        (error: unknown) => callback(error, null),
      );
    },
  })
  .use(initReactI18next)
  .init({
    lng: detectLanguage(),
    fallbackLng: false,
    supportedLngs: SUPPORTED_LANGUAGES,
    load: "languageOnly",
    interpolation: {
      escapeValue: false,
    },
  });

i18n.on("languageChanged", (language) => {
  try {
    window.localStorage.setItem(STORAGE_KEY, language);
  } catch {
    // Not being able to remember the choice is not an error.
  }
});

export default i18n;
