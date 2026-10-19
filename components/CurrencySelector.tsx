'use client';

import React, { useState, useRef, useEffect } from 'react';
import { useCurrency } from './CurrencyContext';
import { CURRENCIES_LIST, SupportedCurrency } from '@/lib/currency';

export interface CurrencySelectorProps {
  variant?: 'default' | 'pricing';
  className?: string;
}

export function CurrencySelector({ variant = 'default', className = '' }: CurrencySelectorProps = {}) {
  const { currency, setCurrency, currencyConfig } = useCurrency();
  const [isOpen, setIsOpen] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState(-1);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  // Close on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  // Keyboard navigation
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isOpen) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
        e.preventDefault();
        setIsOpen(true);
        setFocusedIndex(CURRENCIES_LIST.findIndex((c) => c.code === currency));
      }
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      setIsOpen(false);
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setFocusedIndex((prev) => (prev + 1) % CURRENCIES_LIST.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setFocusedIndex((prev) => (prev - 1 + CURRENCIES_LIST.length) % CURRENCIES_LIST.length);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (focusedIndex >= 0 && focusedIndex < CURRENCIES_LIST.length) {
        setCurrency(CURRENCIES_LIST[focusedIndex].code);
        setIsOpen(false);
      }
    } else if (e.key === 'Tab') {
      setIsOpen(false);
    }
  };

  const handleSelect = (code: SupportedCurrency) => {
    setCurrency(code);
    setIsOpen(false);
  };

  const hasDistinctSymbol = currencyConfig.symbol && currencyConfig.symbol.trim().toUpperCase() !== currency.toUpperCase();

  return (
    <div className={`ds-currency-wrapper ${variant === 'pricing' ? 'ds-currency-pricing' : ''} ${className}`} ref={dropdownRef}>
      <button
        type="button"
        className={`ds-currency-trigger ${variant === 'pricing' ? 'ds-currency-trigger-pricing' : ''}`}
        onClick={() => setIsOpen(!isOpen)}
        onKeyDown={handleKeyDown}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={`Select currency, current currency is ${currency}`}
        id="currency-selector-trigger"
      >
        <span style={{ fontSize: '0.9375rem', lineHeight: 1 }} aria-hidden="true">
          {currencyConfig.flag || '🌐'}
        </span>
        <span style={{ fontWeight: 600 }}>{currency}</span>
        {hasDistinctSymbol && (
          <span style={{ color: 'var(--ds-text-muted, #94A3B8)', fontSize: '0.8125rem', fontWeight: 500 }}>
            ({currencyConfig.symbol.trim()})
          </span>
        )}
        <span
          style={{
            fontSize: '0.6875rem',
            color: 'var(--ds-text-muted, #94A3B8)',
            marginLeft: '0.15rem',
            display: 'inline-block',
            transform: isOpen ? 'rotate(180deg)' : 'none',
            transition: 'transform 180ms ease',
          }}
          aria-hidden="true"
        >
          ▾
        </span>
      </button>

      {isOpen && (
        <ul
          className={`ds-currency-dropdown ${variant === 'pricing' ? 'ds-currency-dropdown-pricing' : ''}`}
          role="listbox"
          aria-labelledby="currency-selector-trigger"
          ref={listRef}
          tabIndex={-1}
        >
          {CURRENCIES_LIST.map((c, index) => {
            const isSelected = c.code === currency;
            const isFocused = index === focusedIndex;

            return (
              <li
                key={c.code}
                role="option"
                aria-selected={isSelected}
                className={`ds-currency-option ${isSelected ? 'selected' : ''} ${
                  isFocused ? 'focused' : ''
                }`}
                onClick={() => handleSelect(c.code)}
                onMouseEnter={() => setFocusedIndex(index)}
              >
                <span>{c.flag}</span>
                {c.symbol && c.symbol.trim().toUpperCase() !== c.code.toUpperCase() && (
                  <span style={{ color: 'var(--ds-text-secondary)', fontSize: '0.8125rem' }}>{c.symbol.trim()}</span>
                )}
                <strong style={{ color: isSelected ? 'var(--ds-emerald-light)' : 'var(--ds-text-primary)' }}>{c.code}</strong>
                <span style={{ color: 'var(--ds-text-muted)' }}>—</span>
                <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.name}</span>
                {isSelected && <span style={{ color: 'var(--ds-emerald)', fontWeight: 700 }}>✓</span>}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
