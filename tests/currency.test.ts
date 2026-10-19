import { describe, it, expect } from 'vitest';
import {
  SUPPORTED_CURRENCIES,
  CURRENCIES_LIST,
  convertUSD,
  formatCurrency,
  formatSubscriptionPrice,
  getSubscriptionPricingDetails,
  formatCurrencyLabel,
  getCurrencySymbol,
  BASE_PRICES_USD,
  SupportedCurrency,
} from '../lib/currency';

describe('Currency Subsystem', () => {
  it('should support all 11 required currencies', () => {
    const requiredCurrencies: SupportedCurrency[] = [
      'USD',
      'EUR',
      'GBP',
      'CAD',
      'AUD',
      'NZD',
      'INR',
      'SGD',
      'AED',
      'JPY',
      'CHF',
    ];

    expect(CURRENCIES_LIST.length).toBe(11);
    requiredCurrencies.forEach((code) => {
      expect(SUPPORTED_CURRENCIES[code]).toBeDefined();
      expect(SUPPORTED_CURRENCIES[code].flag).toBeDefined();
      expect(SUPPORTED_CURRENCIES[code].name).toBeDefined();
      expect(SUPPORTED_CURRENCIES[code].symbol).toBeDefined();
      expect(SUPPORTED_CURRENCIES[code].exchangeRateFromUSD).toBeGreaterThan(0);
    });
  });

  it('should convert USD to target currencies correctly', () => {
    expect(convertUSD(100, 'USD')).toBe(100);
    expect(convertUSD(100, 'EUR')).toBe(92);
    expect(convertUSD(100, 'GBP')).toBe(79);
    expect(convertUSD(100, 'INR')).toBe(8350);
    expect(convertUSD(100, 'JPY')).toBe(15500);
  });

  it('should format base subscription prices correctly for monthly and annual billing', () => {
    expect(BASE_PRICES_USD.monthly).toBe(12);
    expect(BASE_PRICES_USD.annual).toBe(120);

    const usdMonthly = formatSubscriptionPrice('USD', 'month');
    const usdAnnual = formatSubscriptionPrice('USD', 'year');

    expect(usdMonthly).toBe('$12.00');
    expect(usdAnnual).toBe('$120.00');
  });

  it('should calculate exact INR pricing, annual savings, and effective monthly rate', () => {
    const inrDetails = getSubscriptionPricingDetails('INR');

    expect(inrDetails.monthlyPrice).toBe('₹1,002');
    expect(inrDetails.annualPrice).toBe('₹10,020');
    expect(inrDetails.annualRegularPrice).toBe('₹12,024');
    expect(inrDetails.annualSavings).toBe('₹2,004');
    expect(inrDetails.annualDiscountPercent).toBe(17);
    expect(inrDetails.annualEffectiveMonthly).toBe('₹835');
  });

  it('should calculate USD pricing details with annual savings and $10/mo equivalent', () => {
    const usdDetails = getSubscriptionPricingDetails('USD');

    expect(usdDetails.monthlyPrice).toBe('$12.00');
    expect(usdDetails.annualPrice).toBe('$120.00');
    expect(usdDetails.annualRegularPrice).toBe('$144.00');
    expect(usdDetails.annualSavings).toBe('$24.00');
    expect(usdDetails.annualDiscountPercent).toBe(17);
    expect(usdDetails.annualEffectiveMonthly).toBe('$10.00');
  });

  it('should format zero-decimal currencies without decimal points', () => {
    const inrMonthly = formatSubscriptionPrice('INR', 'month');
    const jpyMonthly = formatSubscriptionPrice('JPY', 'month');

    expect(inrMonthly).toContain('₹');
    expect(inrMonthly).not.toContain('.');
    expect(jpyMonthly).toContain('¥');
    expect(jpyMonthly).not.toContain('.');
  });

  it('should handle EUR and GBP symbols properly', () => {
    const eurPrice = formatSubscriptionPrice('EUR', 'month');
    const gbpPrice = formatSubscriptionPrice('GBP', 'month');

    expect(eurPrice).toContain('€');
    expect(gbpPrice).toContain('£');
  });

  describe('Currency Display Label Formatting', () => {
    it('should format all 11 currencies matching required specifications exactly', () => {
      expect(formatCurrencyLabel('USD')).toBe('$ USD — US Dollar');
      expect(formatCurrencyLabel('EUR')).toBe('€ EUR — Euro');
      expect(formatCurrencyLabel('GBP')).toBe('£ GBP — British Pound');
      expect(formatCurrencyLabel('CAD')).toBe('$ CAD — Canadian Dollar');
      expect(formatCurrencyLabel('AUD')).toBe('$ AUD — Australian Dollar');
      expect(formatCurrencyLabel('NZD')).toBe('$ NZD — New Zealand Dollar');
      expect(formatCurrencyLabel('INR')).toBe('₹ INR — Indian Rupee');
      expect(formatCurrencyLabel('SGD')).toBe('$ SGD — Singapore Dollar');
      expect(formatCurrencyLabel('AED')).toBe('د.إ AED — UAE Dirham');
      expect(formatCurrencyLabel('JPY')).toBe('¥ JPY — Japanese Yen');
      expect(formatCurrencyLabel('CHF')).toBe('CHF — Swiss Franc');
    });

    it('should format from CurrencyConfig objects identically', () => {
      expect(formatCurrencyLabel(SUPPORTED_CURRENCIES.USD)).toBe('$ USD — US Dollar');
      expect(formatCurrencyLabel(SUPPORTED_CURRENCIES.AED)).toBe('د.إ AED — UAE Dirham');
      expect(formatCurrencyLabel(SUPPORTED_CURRENCIES.CHF)).toBe('CHF — Swiss Franc');
    });

    it('should not duplicate currency code when distinct symbol is unavailable', () => {
      // For CHF, symbol equals code so it should not display "CHF CHF — Swiss Franc"
      const chfLabel = formatCurrencyLabel('CHF');
      expect(chfLabel).toBe('CHF — Swiss Franc');
      expect(chfLabel).not.toContain('CHF CHF');

      // For custom config without distinct symbol
      const customConfig = {
        code: 'XYZ' as any,
        symbol: 'XYZ',
        name: 'XYZ Currency',
        flag: '🏳️',
        exchangeRateFromUSD: 1,
        decimalPlaces: 2,
        symbolPosition: 'prefix' as const,
      };
      expect(formatCurrencyLabel(customConfig)).toBe('XYZ — XYZ Currency');
    });

    it('should correctly retrieve currency symbols via getCurrencySymbol', () => {
      expect(getCurrencySymbol('USD')).toBe('$');
      expect(getCurrencySymbol('EUR')).toBe('€');
      expect(getCurrencySymbol('AED')).toBe('د.إ');
      expect(getCurrencySymbol('CHF')).toBe('CHF');
      expect(getCurrencySymbol()).toBe('$');
    });
  });
});
