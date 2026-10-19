'use client';

import React, { createContext, useContext, useEffect, useState, useMemo, useCallback } from 'react';
import {
  SupportedCurrency,
  SUPPORTED_CURRENCIES,
  CurrencyConfig,
  formatCurrency,
  convertUSD,
  formatSubscriptionPrice,
  getSubscriptionPricingDetails,
  SubscriptionPricingDetails,
} from '@/lib/currency';
import { createClient } from '@/lib/supabase/client';

interface CurrencyContextType {
  currency: SupportedCurrency;
  setCurrency: (c: SupportedCurrency) => void;
  currencyConfig: CurrencyConfig;
  formatPrice: (amountUSD: number) => string;
  formatSubscription: (period: 'month' | 'year') => string;
  pricingDetails: SubscriptionPricingDetails;
}

const CurrencyContext = createContext<CurrencyContextType>({
  currency: 'USD',
  setCurrency: () => {},
  currencyConfig: SUPPORTED_CURRENCIES.USD,
  formatPrice: (amountUSD: number) => formatCurrency(amountUSD, 'USD'),
  formatSubscription: (period: 'month' | 'year') => formatSubscriptionPrice('USD', period),
  pricingDetails: getSubscriptionPricingDetails('USD'),
});

export function CurrencyProvider({ children }: { children: React.ReactNode }) {
  const [currency, setCurrencyState] = useState<SupportedCurrency>('USD');

  useEffect(() => {
    try {
      const saved = localStorage.getItem('inscope_currency') as SupportedCurrency;
      if (saved && SUPPORTED_CURRENCIES[saved]) {
        setCurrencyState(saved);
      }
    } catch {
      // localStorage may be unavailable in restricted sandbox
    }
  }, []);

  const setCurrency = React.useCallback((c: SupportedCurrency) => {
    if (!SUPPORTED_CURRENCIES[c]) return;
    setCurrencyState(c);
    try {
      localStorage.setItem('inscope_currency', c);
    } catch {
      // ignore
    }

    // Sync with Supabase profile if logged in
    try {
      const supabase = createClient();
      supabase.auth.getUser().then(({ data: { user } }) => {
        if (user) {
          supabase
            .from('profiles')
            .update({ currency: c, updated_at: new Date().toISOString() })
            .eq('id', user.id)
            .then();
        }
      });
    } catch {
      // ignore
    }
  }, []);

  const currencyConfig = useMemo(
    () => SUPPORTED_CURRENCIES[currency] || SUPPORTED_CURRENCIES.USD,
    [currency]
  );

  const formatPrice = React.useCallback(
    (amountUSD: number) => {
      const converted = convertUSD(amountUSD, currency);
      return formatCurrency(converted, currency);
    },
    [currency]
  );

  const formatSubscription = React.useCallback(
    (period: 'month' | 'year') => {
      return formatSubscriptionPrice(currency, period);
    },
    [currency]
  );

  const pricingDetails = useMemo(
    () => getSubscriptionPricingDetails(currency),
    [currency]
  );

  const value = useMemo(
    () => ({
      currency,
      setCurrency,
      currencyConfig,
      formatPrice,
      formatSubscription,
      pricingDetails,
    }),
    [currency, setCurrency, currencyConfig, formatPrice, formatSubscription, pricingDetails]
  );

  return (
    <CurrencyContext.Provider value={value}>
      {children}
    </CurrencyContext.Provider>
  );
}

export function useCurrency() {
  return useContext(CurrencyContext);
}
