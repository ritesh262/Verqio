'use client';

import React, { useRef } from 'react';
import { Search, X } from 'lucide-react';

export interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  style?: React.CSSProperties;
  size?: 'sm' | 'md' | 'lg';
  autoFocus?: boolean;
  ariaLabel?: string;
  onClear?: () => void;
  id?: string;
  name?: string;
}

export function SearchInput({
  value,
  onChange,
  placeholder = 'Search...',
  className = '',
  style,
  size = 'md',
  autoFocus = false,
  ariaLabel = 'Search',
  onClear,
  id,
  name,
}: SearchInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleClear = () => {
    onChange('');
    if (onClear) {
      onClear();
    }
    inputRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape' && value) {
      e.preventDefault();
      handleClear();
    }
  };

  const iconSizes = {
    sm: 13,
    md: 14,
    lg: 16,
  };

  const clearSizes = {
    sm: 12,
    md: 13,
    lg: 15,
  };

  return (
    <div
      className={`ds-search-input-wrap ds-search-${size} ${className}`.trim()}
      style={style}
      role="search"
    >
      <Search
        size={iconSizes[size]}
        className="ds-search-icon"
        aria-hidden="true"
      />
      <input
        ref={inputRef}
        id={id}
        name={name}
        type="text"
        className="ds-search-input"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        autoFocus={autoFocus}
        aria-label={ariaLabel}
        autoComplete="off"
        spellCheck="false"
      />
      {value ? (
        <button
          type="button"
          className="ds-search-clear-btn"
          onClick={handleClear}
          aria-label="Clear search"
          tabIndex={0}
        >
          <X size={clearSizes[size]} aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}
