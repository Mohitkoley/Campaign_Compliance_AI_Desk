/**
 * Supported campaign languages.
 *
 * Most Indian campaign creatives are produced in a regional language, with the
 * message baked into the image or spoken in a video rather than typed as text.
 * Every analysis path therefore carries a language through extraction,
 * reasoning, and the rewrite suggestions handed back to the social media team.
 */

export type SupportedLanguageCode =
  | "en"
  | "hi"
  | "mr"
  | "ta"
  | "te"
  | "bn"
  | "kn"
  | "ml"
  | "gu"
  | "pa"
  | "or"
  | "as"
  | "ur"
  | "other";

export type SupportedLanguage = {
  code: SupportedLanguageCode;
  name: string;
  nativeName: string;
  script: string;
};

export const supportedLanguages: readonly SupportedLanguage[] = [
  { code: "en", name: "English", nativeName: "English", script: "Latin" },
  { code: "hi", name: "Hindi", nativeName: "हिन्दी", script: "Devanagari" },
  { code: "mr", name: "Marathi", nativeName: "मराठी", script: "Devanagari" },
  { code: "ta", name: "Tamil", nativeName: "தமிழ்", script: "Tamil" },
  { code: "te", name: "Telugu", nativeName: "తెలుగు", script: "Telugu" },
  { code: "bn", name: "Bengali", nativeName: "বাংলা", script: "Bengali" },
  { code: "kn", name: "Kannada", nativeName: "ಕನ್ನಡ", script: "Kannada" },
  { code: "ml", name: "Malayalam", nativeName: "മലയാളം", script: "Malayalam" },
  { code: "gu", name: "Gujarati", nativeName: "ગુજરાતી", script: "Gujarati" },
  { code: "pa", name: "Punjabi", nativeName: "ਪੰਜਾਬੀ", script: "Gurmukhi" },
  { code: "or", name: "Odia", nativeName: "ଓଡ଼ିଆ", script: "Odia" },
  { code: "as", name: "Assamese", nativeName: "অসমীয়া", script: "Bengali" },
  { code: "ur", name: "Urdu", nativeName: "اردو", script: "Perso-Arabic" },
  { code: "other", name: "Other", nativeName: "Other", script: "Unknown" },
] as const;

const languageByCode = new Map<string, SupportedLanguage>(
  supportedLanguages.map((language) => [language.code, language]),
);

const languageByName = new Map<string, SupportedLanguage>(
  supportedLanguages.flatMap((language) => [
    [language.name.toLowerCase(), language] as const,
    [language.nativeName.toLowerCase(), language] as const,
  ]),
);

/**
 * Unicode ranges that identify an Indic script with no model call. Used as a
 * cheap pre-check so pasted vernacular text is routed correctly even when no
 * AI provider is configured.
 */
const scriptRanges: Array<{ code: SupportedLanguageCode; pattern: RegExp }> = [
  { code: "ta", pattern: /[஀-௿]/ },
  { code: "te", pattern: /[ఀ-౿]/ },
  { code: "kn", pattern: /[ಀ-೿]/ },
  { code: "ml", pattern: /[ഀ-ൿ]/ },
  { code: "gu", pattern: /[઀-૿]/ },
  { code: "pa", pattern: /[਀-੿]/ },
  { code: "or", pattern: /[଀-୿]/ },
  { code: "bn", pattern: /[ঀ-৿]/ },
  { code: "ur", pattern: /[؀-ۿ]/ },
  { code: "hi", pattern: /[ऀ-ॿ]/ },
];

export function resolveLanguage(value?: string | null): SupportedLanguage | null {
  if (!value) return null;

  const trimmed = value.trim().toLowerCase();
  if (!trimmed) return null;

  return languageByCode.get(trimmed) ?? languageByName.get(trimmed) ?? null;
}

export function languageName(code?: string | null) {
  return resolveLanguage(code)?.name ?? "Unknown";
}

export function languageNativeName(code?: string | null) {
  return resolveLanguage(code)?.nativeName ?? languageName(code);
}

/**
 * Detects the script of a text sample without calling a model.
 *
 * Devanagari is shared by Hindi and Marathi, so a Devanagari sample resolves to
 * Hindi here and is corrected by the model-backed detection when one is
 * available. Returns `null` when nothing recognizable is present.
 */
export function detectScriptLanguage(text?: string | null): SupportedLanguageCode | null {
  if (!text) return null;

  const sample = text.slice(0, 4000);

  for (const { code, pattern } of scriptRanges) {
    if (pattern.test(sample)) return code;
  }

  return /[A-Za-z]/.test(sample) ? "en" : null;
}

export function isIndicLanguage(code?: string | null) {
  const resolved = resolveLanguage(code);
  return Boolean(resolved && resolved.code !== "en" && resolved.code !== "other");
}
