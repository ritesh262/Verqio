'use client';

import React, { useState, useRef, useEffect, useCallback, useId } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check } from 'lucide-react';

export interface CustomSelectOption<T extends string | number = string> {
  value: T;
  label: string;
  description?: string;
  dotColor?: string;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  disabled?: boolean;
}

export interface CustomSelectProps<T extends string | number = string> {
  options: CustomSelectOption<T>[];
  value: T;
  onChange: (value: T) => void;
  label?: React.ReactNode;
  helperText?: string;
  error?: string;
  disabled?: boolean;
  placeholder?: string;
  preferPlacement?: 'top' | 'bottom' | 'auto';
  id?: string;
  name?: string;
  className?: string;
  triggerClassName?: string;
  menuClassName?: string;
  width?: string | number;
  menuWidth?: string | number;
  size?: 'sm' | 'md' | 'lg';
  ariaLabel?: string;
}

export function CustomSelect<T extends string | number = string>({
  options,
  value,
  onChange,
  label,
  helperText,
  error,
  disabled = false,
  placeholder = 'Select an option',
  preferPlacement = 'auto',
  id,
  name,
  className = '',
  triggerClassName = '',
  menuClassName = '',
  width,
  menuWidth,
  size = 'md',
  ariaLabel,
}: CustomSelectProps<T>) {
  const generatedId = useId();
  const selectId = id || `ds-select-${generatedId.replace(/:/g, '')}`;
  const menuId = `${selectId}-menu`;

  const [isOpen, setIsOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);
  const [coords, setCoords] = useState<{ top: number; left: number; width: number; placement: 'top' | 'bottom' }>({
    top: 0,
    left: 0,
    width: 0,
    placement: 'bottom',
  });

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const selectedOption = options.find((opt) => opt.value === value);

  const calculatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const viewportHeight = window.innerHeight;
    const viewportWidth = window.innerWidth;
    const scrollX = window.scrollX || window.pageXOffset;
    const scrollY = window.scrollY || window.pageYOffset;

    const estimatedMenuHeight = Math.min(options.length * 48 + 16, 260);
    const spaceBelow = viewportHeight - rect.bottom;
    const spaceAbove = rect.top;

    let placement: 'top' | 'bottom' = 'bottom';
    if (preferPlacement === 'top') {
      placement = 'top';
    } else if (preferPlacement === 'bottom') {
      placement = 'bottom';
    } else {
      // Auto
      if (spaceBelow < estimatedMenuHeight && spaceAbove > spaceBelow) {
        placement = 'top';
      } else {
        placement = 'bottom';
      }
    }

    const top = placement === 'top' ? rect.top + scrollY - 6 : rect.bottom + scrollY + 6;
    let left = rect.left + scrollX;

    // Boundary protection for right screen edge
    const targetWidth = typeof menuWidth === 'number' ? menuWidth : rect.width;
    if (left + targetWidth > viewportWidth - 12) {
      left = viewportWidth - targetWidth - 12;
    }
    if (left < 12) left = 12;

    setCoords({
      top,
      left,
      width: rect.width,
      placement,
    });
  }, [options.length, preferPlacement, menuWidth]);

  const openDropdown = useCallback(() => {
    if (disabled) return;
    calculatePosition();
    const currentIndex = options.findIndex((opt) => opt.value === value);
    setHighlightedIndex(currentIndex >= 0 ? currentIndex : 0);
    setIsOpen(true);
  }, [disabled, calculatePosition, options, value]);

  const closeDropdown = useCallback(() => {
    setIsOpen(false);
  }, []);

  const handleSelect = useCallback(
    (option: CustomSelectOption<T>) => {
      if (option.disabled) return;
      onChange(option.value);
      closeDropdown();
      triggerRef.current?.focus();
    },
    [onChange, closeDropdown]
  );

  // Position updates on scroll & resize when open
  useEffect(() => {
    if (isOpen) {
      calculatePosition();

      const handleScrollOrResize = () => {
        calculatePosition();
      };

      const handleClickOutside = (e: MouseEvent) => {
        const target = e.target as Node;
        if (
          triggerRef.current &&
          !triggerRef.current.contains(target) &&
          menuRef.current &&
          !menuRef.current.contains(target)
        ) {
          closeDropdown();
        }
      };

      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          closeDropdown();
          triggerRef.current?.focus();
        }
      };

      window.addEventListener('scroll', handleScrollOrResize, true);
      window.addEventListener('resize', handleScrollOrResize);
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);

      return () => {
        window.removeEventListener('scroll', handleScrollOrResize, true);
        window.removeEventListener('resize', handleScrollOrResize);
        document.removeEventListener('mousedown', handleClickOutside);
        document.removeEventListener('keydown', handleKeyDown);
      };
    }
  }, [isOpen, calculatePosition, closeDropdown]);

  // Keyboard navigation on trigger
  const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;

    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!isOpen) {
        openDropdown();
      } else {
        if (e.key === 'ArrowDown') {
          setHighlightedIndex((prev) => {
            const next = prev + 1;
            return next >= options.length ? 0 : next;
          });
        } else if (e.key === 'ArrowUp') {
          setHighlightedIndex((prev) => {
            const next = prev - 1;
            return next < 0 ? options.length - 1 : next;
          });
        } else if (e.key === 'Enter' || e.key === ' ') {
          if (highlightedIndex >= 0 && highlightedIndex < options.length) {
            handleSelect(options[highlightedIndex]);
          }
        }
      }
    } else if (e.key === 'Tab' && isOpen) {
      closeDropdown();
    }
  };

  const menuContent = isOpen ? (
    <div
      ref={menuRef}
      id={menuId}
      role="listbox"
      aria-label={ariaLabel || (typeof label === 'string' ? label : 'Options')}
      className={`ds-custom-select-menu is-${coords.placement} ${menuClassName}`.trim()}
      style={{
        position: 'absolute',
        top: `${coords.top}px`,
        left: `${coords.left}px`,
        width: menuWidth ? (typeof menuWidth === 'number' ? `${menuWidth}px` : menuWidth) : `${Math.max(coords.width, 160)}px`,
        transform: coords.placement === 'top' ? 'translateY(-100%)' : 'translateY(0)',
        zIndex: 'var(--ds-z-popover-modal, 1250)',
      }}
    >
      {options.map((option, idx) => {
        const isSelected = option.value === value;
        const isHighlighted = idx === highlightedIndex;

        return (
          <div
            key={String(option.value)}
            id={`${selectId}-opt-${idx}`}
            role="option"
            aria-selected={isSelected}
            aria-disabled={option.disabled}
            className={`ds-custom-select-option ${isSelected ? 'is-selected' : ''} ${
              isHighlighted ? 'is-highlighted' : ''
            } ${option.disabled ? 'is-disabled' : ''}`.trim()}
            onClick={() => handleSelect(option)}
            onMouseEnter={() => !option.disabled && setHighlightedIndex(idx)}
          >
            <div className="ds-custom-select-option-main">
              {option.dotColor && (
                <span
                  className="ds-custom-select-dot"
                  style={{
                    backgroundColor: option.dotColor,
                    boxShadow: option.dotColor === '#EF4444' ? '0 0 6px rgba(239,68,68,0.5)' : undefined,
                  }}
                  aria-hidden="true"
                />
              )}
              {option.icon && <span className="ds-custom-select-icon">{option.icon}</span>}
              <div className="ds-custom-select-text-group">
                <span className="ds-custom-select-option-label">{option.label}</span>
                {option.description && (
                  <span className="ds-custom-select-option-desc">{option.description}</span>
                )}
              </div>
            </div>

            <div className="ds-custom-select-option-right">
              {option.badge && <span className="ds-custom-select-badge">{option.badge}</span>}
              {isSelected && (
                <Check size={14} className="ds-custom-select-check" aria-hidden="true" />
              )}
            </div>
          </div>
        );
      })}
    </div>
  ) : null;

  return (
    <div
      className={`ds-custom-select-wrapper ${error ? 'ds-form-has-error' : ''} ${
        disabled ? 'ds-form-disabled' : ''
      } ${className}`.trim()}
      style={{ width: width ? (typeof width === 'number' ? `${width}px` : width) : undefined }}
    >
      {label && (
        <label
          htmlFor={selectId}
          className="ds-form-label"
          style={{
            display: 'block',
            fontSize: '0.8125rem',
            fontWeight: 600,
            color: 'var(--ds-text-primary, #F8FAFC)',
            margin: '0 0 6px 0',
            padding: 0,
            lineHeight: 1.25,
            minHeight: '18px',
            height: '18px',
            boxSizing: 'border-box',
          }}
        >
          {typeof label === 'string' && label.endsWith(' *') ? (
            <>
              {label.slice(0, -2)}{' '}
              <span style={{ color: 'var(--ds-rose-light, #F87171)' }}>*</span>
            </>
          ) : (
            label
          )}
        </label>
      )}

      {/* Hidden fallback select for native forms / SSR markup compatibility */}
      <select
        style={{ display: 'none' }}
        tabIndex={-1}
        aria-hidden="true"
        name={name || id}
        value={value !== undefined ? String(value) : ''}
        onChange={() => {}}
      >
        {options.map((opt) => (
          <option key={String(opt.value)} value={String(opt.value)} disabled={opt.disabled}>
            {opt.label}
          </option>
        ))}
      </select>

      <button
        ref={triggerRef}
        id={selectId}
        type="button"
        role="combobox"
        data-value={value !== undefined ? String(value) : ''}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        aria-controls={menuId}
        aria-label={ariaLabel || (typeof label === 'string' ? label : undefined)}
        disabled={disabled}
        className={`ds-custom-select-trigger ds-select-${size} ${isOpen ? 'is-open' : ''} ${triggerClassName}`.trim()}
        onClick={() => (isOpen ? closeDropdown() : openDropdown())}
        onKeyDown={handleTriggerKeyDown}
      >
        <span className="ds-custom-select-value">
          {selectedOption ? (
            <span className="ds-custom-select-selected-wrap">
              {selectedOption.dotColor && (
                <span
                  className="ds-custom-select-dot"
                  style={{
                    backgroundColor: selectedOption.dotColor,
                    boxShadow: selectedOption.dotColor === '#EF4444' ? '0 0 6px rgba(239,68,68,0.5)' : undefined,
                  }}
                  aria-hidden="true"
                />
              )}
              {selectedOption.icon && (
                <span className="ds-custom-select-icon">{selectedOption.icon}</span>
              )}
              <span className="ds-custom-select-label-text">{selectedOption.label}</span>
            </span>
          ) : (
            <span className="ds-custom-select-placeholder">{placeholder}</span>
          )}
        </span>

        <ChevronDown
          size={15}
          className={`ds-custom-select-arrow ${isOpen ? 'is-rotated' : ''}`}
          aria-hidden="true"
        />
      </button>

      {error && (
        <p className="ds-form-error" role="alert">
          {error}
        </p>
      )}
      {!error && helperText && <p className="ds-form-helper">{helperText}</p>}

      {mounted && menuContent && typeof document !== 'undefined'
        ? createPortal(menuContent, document.body)
        : null}
    </div>
  );
}
