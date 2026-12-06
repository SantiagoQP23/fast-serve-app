import { getLocales } from "expo-localization";

/**
 * Countries a restaurant can be created in. Same list as the backend
 * (restaurant-countries.ts), which derives currency and time zone from the
 * code. Names are kept here because Hermes has no Intl.DisplayNames.
 */
export const RESTAURANT_COUNTRIES: Record<string, { es: string; en: string }> =
  {
    AR: { es: "Argentina", en: "Argentina" },
    BO: { es: "Bolivia", en: "Bolivia" },
    BR: { es: "Brasil", en: "Brazil" },
    CA: { es: "Canadá", en: "Canada" },
    CL: { es: "Chile", en: "Chile" },
    CO: { es: "Colombia", en: "Colombia" },
    CR: { es: "Costa Rica", en: "Costa Rica" },
    CU: { es: "Cuba", en: "Cuba" },
    DE: { es: "Alemania", en: "Germany" },
    DO: { es: "República Dominicana", en: "Dominican Republic" },
    EC: { es: "Ecuador", en: "Ecuador" },
    ES: { es: "España", en: "Spain" },
    FR: { es: "Francia", en: "France" },
    GB: { es: "Reino Unido", en: "United Kingdom" },
    GT: { es: "Guatemala", en: "Guatemala" },
    HN: { es: "Honduras", en: "Honduras" },
    IT: { es: "Italia", en: "Italy" },
    MX: { es: "México", en: "Mexico" },
    NI: { es: "Nicaragua", en: "Nicaragua" },
    PA: { es: "Panamá", en: "Panama" },
    PE: { es: "Perú", en: "Peru" },
    PR: { es: "Puerto Rico", en: "Puerto Rico" },
    PT: { es: "Portugal", en: "Portugal" },
    PY: { es: "Paraguay", en: "Paraguay" },
    SV: { es: "El Salvador", en: "El Salvador" },
    US: { es: "Estados Unidos", en: "United States" },
    UY: { es: "Uruguay", en: "Uruguay" },
    VE: { es: "Venezuela", en: "Venezuela" },
  };

export const DEFAULT_RESTAURANT_COUNTRY = "EC";

export const countryName = (code: string, language: string): string => {
  const names = RESTAURANT_COUNTRIES[code];
  if (!names) return code;
  return language.startsWith("en") ? names.en : names.es;
};

/** Options for a picker, sorted by name in the app language. */
export const countryOptions = (language: string) =>
  Object.keys(RESTAURANT_COUNTRIES)
    .map((code) => ({ value: code, label: countryName(code, language) }))
    .sort((a, b) => a.label.localeCompare(b.label, language));

/** The phone's region when it's a supported country, else Ecuador. */
export const guessRestaurantCountry = (): string => {
  try {
    const region = getLocales()[0]?.regionCode?.toUpperCase();
    if (region && RESTAURANT_COUNTRIES[region]) return region;
  } catch {
    // No locale info (web or old device): fall back below.
  }
  return DEFAULT_RESTAURANT_COUNTRY;
};
