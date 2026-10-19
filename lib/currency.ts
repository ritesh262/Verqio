// ==============================================================================
// CENTRALIZED CURRENCY & PRICING SUBSYSTEM
// Provides static/dynamic exchange rates abstraction, 11 major currencies, and
// locale-aware subscription price formatting.
// ==============================================================================

export type SupportedCurrency =
  | 'USD'
  | 'EUR'
  | 'GBP'
  | 'CAD'
  | 'AUD'
  | 'NZD'
  | 'INR'
  | 'SGD'
  | 'AED'
  | 'JPY'
  | 'CHF';

export interface CurrencyConfig {
  code: SupportedCurrency;
  symbol: string;
  name: string;
  flag: string;
  exchangeRateFromUSD: number;
  decimalPlaces: number;
  symbolPosition: 'prefix' | 'suffix';
}

export const BASE_PRICES_USD = {
  monthly: 12,
  annual: 120,
};

export const SUPPORTED_CURRENCIES: Record<SupportedCurrency, CurrencyConfig> = {
  USD: {
    code: 'USD',
    symbol: '$',
    name: 'US Dollar',
    flag: '🇺🇸',
    exchangeRateFromUSD: 1.0,
    decimalPlaces: 2,
    symbolPosition: 'prefix',
  },
  EUR: {
    code: 'EUR',
    symbol: '€',
    name: 'Euro',
    flag: '🇪🇺',
    exchangeRateFromUSD: 0.92,
    decimalPlaces: 2,
    symbolPosition: 'prefix',
  },
  GBP: {
    code: 'GBP',
    symbol: '£',
    name: 'British Pound',
    flag: '🇬🇧',
    exchangeRateFromUSD: 0.79,
    decimalPlaces: 2,
    symbolPosition: 'prefix',
  },
  CAD: {
    code: 'CAD',
    symbol: '$',
    name: 'Canadian Dollar',
    flag: '🇨🇦',
    exchangeRateFromUSD: 1.36,
    decimalPlaces: 2,
    symbolPosition: 'prefix',
  },
  AUD: {
    code: 'AUD',
    symbol: '$',
    name: 'Australian Dollar',
    flag: '🇦🇺',
    exchangeRateFromUSD: 1.52,
    decimalPlaces: 2,
    symbolPosition: 'prefix',
  },
  NZD: {
    code: 'NZD',
    symbol: '$',
    name: 'New Zealand Dollar',
    flag: '🇳🇿',
    exchangeRateFromUSD: 1.64,
    decimalPlaces: 2,
    symbolPosition: 'prefix',
  },
  INR: {
    code: 'INR',
    symbol: '₹',
    name: 'Indian Rupee',
    flag: '🇮🇳',
    exchangeRateFromUSD: 83.5,
    decimalPlaces: 0,
    symbolPosition: 'prefix',
  },
  SGD: {
    code: 'SGD',
    symbol: '$',
    name: 'Singapore Dollar',
    flag: '🇸🇬',
    exchangeRateFromUSD: 1.35,
    decimalPlaces: 2,
    symbolPosition: 'prefix',
  },
  AED: {
    code: 'AED',
    symbol: 'د.إ',
    name: 'UAE Dirham',
    flag: '🇦🇪',
    exchangeRateFromUSD: 3.67,
    decimalPlaces: 2,
    symbolPosition: 'prefix',
  },
  JPY: {
    code: 'JPY',
    symbol: '¥',
    name: 'Japanese Yen',
    flag: '🇯🇵',
    exchangeRateFromUSD: 155.0,
    decimalPlaces: 0,
    symbolPosition: 'prefix',
  },
  CHF: {
    code: 'CHF',
    symbol: 'CHF',
    name: 'Swiss Franc',
    flag: '🇨🇭',
    exchangeRateFromUSD: 0.9,
    decimalPlaces: 2,
    symbolPosition: 'prefix',
  },
};

export const CURRENCIES_LIST: CurrencyConfig[] = Object.values(SUPPORTED_CURRENCIES);

/**
 * Formats a currency label in the standard format:
 * "[currency symbol] [currency code] — [currency name]"
 * E.g. "$ USD — US Dollar", "د.إ AED — UAE Dirham"
 * If a distinct symbol is not available or equals the currency code,
 * displays only the currency code before the dash (e.g. "CHF — Swiss Franc").
 */
export function formatCurrencyLabel(
  currency: SupportedCurrency | CurrencyConfig | string
): string {
  let config: CurrencyConfig | undefined;

  if (typeof currency === 'object' && currency !== null && 'code' in currency) {
    config = currency;
  } else if (typeof currency === 'string') {
    config = SUPPORTED_CURRENCIES[currency as SupportedCurrency];
  }

  if (!config) {
    config = SUPPORTED_CURRENCIES.USD;
  }

  const symbol = config.symbol ? config.symbol.trim() : '';
  const hasDistinctSymbol =
    symbol !== '' && symbol.toUpperCase() !== config.code.toUpperCase();

  if (hasDistinctSymbol) {
    return `${symbol} ${config.code} — ${config.name}`;
  }

  return `${config.code} — ${config.name}`;
}

/**
 * Returns the clean currency symbol for a currency code, defaulting to '$'.
 */
export function getCurrencySymbol(
  currencyCode?: SupportedCurrency | string
): string {
  if (!currencyCode) return '$';
  const config = SUPPORTED_CURRENCIES[currencyCode as SupportedCurrency];
  return config ? config.symbol.trim() : '$';
}

/**
 * Converts a USD base amount to the targeted currency using current exchange rates.
 */
export function convertUSD(amountUSD: number, targetCurrency: SupportedCurrency): number {
  const config = SUPPORTED_CURRENCIES[targetCurrency] || SUPPORTED_CURRENCIES.USD;
  const converted = amountUSD * config.exchangeRateFromUSD;

  if (config.decimalPlaces === 0) {
    return Math.round(converted);
  }
  // Round to 2 decimal places cleanly
  return Math.round(converted * 100) / 100;
}

/**
 * Formats a currency amount into a clean, locale-aware string.
 */
export function formatCurrency(
  amount: number,
  currencyCode: SupportedCurrency | string = 'USD'
): string {
  const code = (SUPPORTED_CURRENCIES[currencyCode as SupportedCurrency]
    ? currencyCode
    : 'USD') as SupportedCurrency;
  const config = SUPPORTED_CURRENCIES[code];

  const formattedNumber =
    config.decimalPlaces === 0
      ? Math.round(amount).toLocaleString('en-US')
      : amount.toLocaleString('en-US', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        });

  const sym = config.symbol ? config.symbol.trim() : '';
  const separator = sym.length > 1 || /^[A-Za-z]+$/.test(sym) ? ' ' : '';
  return `${sym}${separator}${formattedNumber}`;
}

/**
 * Returns the converted & formatted subscription price for InScope Pro.
 */
export function formatSubscriptionPrice(
  currencyCode: SupportedCurrency | string = 'USD',
  period: 'month' | 'year' = 'month'
): string {
  const code = (SUPPORTED_CURRENCIES[currencyCode as SupportedCurrency]
    ? currencyCode
    : 'USD') as SupportedCurrency;
  const baseUSD = period === 'month' ? BASE_PRICES_USD.monthly : BASE_PRICES_USD.annual;
  const converted = convertUSD(baseUSD, code);
  return formatCurrency(converted, code);
}

export interface SubscriptionPricingDetails {
  monthlyPrice: string;
  annualPrice: string;
  annualRegularPrice: string;
  annualSavings: string;
  annualDiscountPercent: number;
  annualEffectiveMonthly: string;
  rawMonthly: number;
  rawAnnual: number;
}

/**
 * Returns comprehensive subscription pricing details for the requested currency,
 * including regular annual equivalent, total savings, discount percentage, and effective monthly rate.
 */
export function getSubscriptionPricingDetails(
  currencyCode: SupportedCurrency | string = 'USD'
): SubscriptionPricingDetails {
  const code = (SUPPORTED_CURRENCIES[currencyCode as SupportedCurrency]
    ? currencyCode
    : 'USD') as SupportedCurrency;

  const rawMonthly = convertUSD(BASE_PRICES_USD.monthly, code);
  const rawAnnual = convertUSD(BASE_PRICES_USD.annual, code);

  // Regular annual equivalent is 12x the monthly price
  const rawAnnualRegular = rawMonthly * 12;
  const rawSavings = Math.max(0, rawAnnualRegular - rawAnnual);
  const discountPercent =
    rawAnnualRegular > 0 ? Math.round((rawSavings / rawAnnualRegular) * 100) : 0;

  const config = SUPPORTED_CURRENCIES[code];
  const rawEffectiveMonthly =
    config.decimalPlaces === 0
      ? Math.round(rawAnnual / 12)
      : Math.round((rawAnnual / 12) * 100) / 100;

  return {
    monthlyPrice: formatCurrency(rawMonthly, code),
    annualPrice: formatCurrency(rawAnnual, code),
    annualRegularPrice: formatCurrency(rawAnnualRegular, code),
    annualSavings: formatCurrency(rawSavings, code),
    annualDiscountPercent: discountPercent,
    annualEffectiveMonthly: formatCurrency(rawEffectiveMonthly, code),
    rawMonthly,
    rawAnnual,
  };
}
