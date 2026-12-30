/** `system` follows the phone or the computer. */
export const themes = ["system", "light", "dark"] as const;
export type Theme = (typeof themes)[number];

/** All of them have 100 small units, like 100 poisha in a taka, so an amount is always a whole number of those. */
export const currencies = {
  BDT: { name: "Bangladeshi taka", sign: "৳" },
  INR: { name: "Indian rupee", sign: "₹" },
  USD: { name: "US dollar", sign: "$" },
  EUR: { name: "Euro", sign: "€" },
  GBP: { name: "British pound", sign: "£" },
  AED: { name: "UAE dirham", sign: "AED" },
  SAR: { name: "Saudi riyal", sign: "SAR" },
  MYR: { name: "Malaysian ringgit", sign: "RM" },
  SGD: { name: "Singapore dollar", sign: "S$" },
  CAD: { name: "Canadian dollar", sign: "C$" },
  AUD: { name: "Australian dollar", sign: "A$" },
} as const satisfies Record<string, { name: string; sign: string }>;

export type Currency = keyof typeof currencies;
export const currencyCodes = Object.keys(currencies) as [Currency, ...Currency[]];

/** What a new account starts with. */
export const firstPreferences = { theme: "system", currency: "BDT", timeZone: "Asia/Dhaka" } as const satisfies {
  theme: Theme;
  currency: Currency;
  timeZone: string;
};
