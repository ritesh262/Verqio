'use client';

import React, { useState, useRef, useEffect, useCallback, useMemo, useId } from 'react';
import { createPortal } from 'react-dom';
import { Search, ChevronDown, Check, FolderKanban, X } from 'lucide-react';

export interface ProjectSelectOption {
  id: string;
  project_name?: string;
  name?: string;
  client_name?: string;
  client_email?: string;
}

export interface ProjectSelectProps {
  projects?: ProjectSelectOption[];
  value: string;
  onChange: (projectId: string) => void;
  
  // Customization & Options
  allowAll?: boolean;
  allLabel?: string;
  allValue?: string;
  
  allowGeneral?: boolean;
  generalLabel?: string;
  generalValue?: string;
  
  placeholder?: string;
  label?: React.ReactNode;
  helperText?: string;
  error?: string;
  disabled?: boolean;
  required?: boolean;
  id?: string;
  name?: string;
  className?: string;
  triggerClassName?: string;
  menuClassName?: string;
  width?: string | number;
  menuWidth?: string | number;
  size?: 'sm' | 'md' | 'lg';
  ariaLabel?: string;
  preferPlacement?: 'top' | 'bottom' | 'auto';
}

export function ProjectSelect({
  projects = [],
  value = '',
  onChange,
  allowAll = false,
  allLabel,
  allValue = 'all',
  allowGeneral = false,
  generalLabel = 'General / Business Expense',
  generalValue = '',
  placeholder = 'Select a project...',
  label,
  helperText,
  error,
  disabled = false,
  required = false,
  id,
  name,
  className = '',
  triggerClassName = '',
  menuClassName = '',
  width,
  menuWidth,
  size = 'md',
  ariaLabel,
  preferPlacement = 'auto',
}: ProjectSelectProps) {
  const generatedId = useId();
  const selectId = id || `ds-proj-select-${generatedId.replace(/:/g, '')}`;
  const menuId = `${selectId}-menu`;
  const listboxId = `${selectId}-listbox`;

  const [isOpen, setIsOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    width: number;
    placement: 'top' | 'bottom';
  }>({
    top: 0,
    left: 0,
    width: 0,
    placement: 'bottom',
  });

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const listboxRef = useRef<HTMLUListElement | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Safe projects array
  const safeProjects = useMemo(() => {
    return Array.isArray(projects) ? projects.filter(Boolean) : [];
  }, [projects]);

  // Find selected project details
  const selectedProject = useMemo(() => {
    if (!value || value === allValue || (allowGeneral && value === generalValue)) {
      return null;
    }
    return safeProjects.find((p) => p.id === value) || null;
  }, [safeProjects, value, allValue, allowGeneral, generalValue]);

  // Computed All Projects Label
  const effectiveAllLabel = useMemo(() => {
    if (allLabel) return allLabel;
    return `All Projects (${safeProjects.length})`;
  }, [allLabel, safeProjects.length]);

  // Filter projects by search query (Project Name, Client Name, Client Email)
  const filteredProjects = useMemo(() => {
    if (!searchQuery || !searchQuery.trim()) return safeProjects;
    const q = searchQuery.toLowerCase().trim();
    return safeProjects.filter((p) => {
      const projName = (p.project_name || p.name || '').toLowerCase();
      const clientName = (p.client_name || '').toLowerCase();
      const clientEmail = (p.client_email || '').toLowerCase();
      return projName.includes(q) || clientName.includes(q) || clientEmail.includes(q);
    });
  }, [safeProjects, searchQuery]);

  // Formulated list of selectable items
  const selectableItems = useMemo(() => {
    const items: Array<{
      id: string;
      title: string;
      subtitle?: string;
      isAll?: boolean;
      isGeneral?: boolean;
    }> = [];

    const q = (searchQuery || '').toLowerCase().trim();

    // 1. All Projects option (if allowed)
    if (allowAll) {
      if (!q || effectiveAllLabel.toLowerCase().includes(q) || 'all projects'.includes(q)) {
        items.push({
          id: allValue,
          title: effectiveAllLabel,
          isAll: true,
        });
      }
    }

    // 2. General option (if allowed)
    if (allowGeneral) {
      if (!q || generalLabel.toLowerCase().includes(q) || 'general business expense'.includes(q)) {
        items.push({
          id: generalValue,
          title: generalLabel,
          isGeneral: true,
        });
      }
    }

    // 3. Filtered project items
    filteredProjects.forEach((p) => {
      items.push({
        id: p.id,
        title: p.project_name || p.name || 'Untitled Project',
        subtitle: p.client_name ? `Client: ${p.client_name}` : undefined,
      });
    });

    return items;
  }, [
    allowAll,
    effectiveAllLabel,
    allValue,
    allowGeneral,
    generalLabel,
    generalValue,
    filteredProjects,
    searchQuery,
  ]);

  // Intelligent positioning calculation (with upward flip if space below is limited)
  const calculatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const viewportHeight = window.innerHeight;
    const viewportWidth = window.innerWidth;
    const scrollX = window.scrollX || window.pageXOffset;
    const scrollY = window.scrollY || window.pageYOffset;

    const estimatedMenuHeight = Math.min(selectableItems.length * 48 + 56, 360);
    const spaceBelow = viewportHeight - rect.bottom;
    const spaceAbove = rect.top;

    let placement: 'top' | 'bottom' = 'bottom';
    if (preferPlacement === 'top') {
      placement = 'top';
    } else if (preferPlacement === 'bottom') {
      placement = 'bottom';
    } else {
      // Auto: Flip upward if space below is too tight and space above has more room
      if (spaceBelow < estimatedMenuHeight && spaceAbove > spaceBelow) {
        placement = 'top';
      } else {
        placement = 'bottom';
      }
    }

    const top = placement === 'top' ? rect.top + scrollY - 6 : rect.bottom + scrollY + 6;
    let left = rect.left + scrollX;

    const targetWidth = typeof menuWidth === 'number' ? menuWidth : Math.max(rect.width, 240);
    if (left + targetWidth > viewportWidth - 12) {
      left = viewportWidth - targetWidth - 12;
    }
    if (left < 12) left = 12;

    setCoords({
      top,
      left,
      width: Math.max(rect.width, 240),
      placement,
    });
  }, [selectableItems.length, preferPlacement, menuWidth]);

  // Open dropdown & focus search input
  const openDropdown = useCallback(() => {
    if (disabled) return;
    calculatePosition();
    setSearchQuery('');

    // Pre-highlight current value
    const currentIdx = selectableItems.findIndex((item) => item.id === value);
    setHighlightedIndex(currentIdx >= 0 ? currentIdx : 0);
    setIsOpen(true);

    setTimeout(() => {
      searchInputRef.current?.focus();
    }, 40);
  }, [disabled, calculatePosition, selectableItems, value]);

  const closeDropdown = useCallback(() => {
    setIsOpen(false);
    setSearchQuery('');
  }, []);

  const handleSelect = useCallback(
    (optionId: string) => {
      onChange(optionId);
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

      const handleGlobalKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          closeDropdown();
          triggerRef.current?.focus();
        }
      };

      window.addEventListener('resize', handleScrollOrResize);
      window.addEventListener('scroll', handleScrollOrResize, true);
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleGlobalKeyDown, true);

      return () => {
        window.removeEventListener('resize', handleScrollOrResize);
        window.removeEventListener('scroll', handleScrollOrResize, true);
        document.removeEventListener('mousedown', handleClickOutside);
        document.removeEventListener('keydown', handleGlobalKeyDown, true);
      };
    }
  }, [isOpen, calculatePosition, closeDropdown]);

  // Keyboard navigation inside dropdown / search input
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isOpen) {
      if (e.key === 'Enter' || e.key === 'ArrowDown' || e.key === ' ' || e.key === 'ArrowUp') {
        e.preventDefault();
        openDropdown();
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        selectableItems.length > 0 ? (prev + 1) % selectableItems.length : 0
      );
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        selectableItems.length > 0 ? (prev - 1 + selectableItems.length) % selectableItems.length : 0
      );
      return;
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      if (highlightedIndex >= 0 && highlightedIndex < selectableItems.length) {
        const item = selectableItems[highlightedIndex];
        if (item) {
          handleSelect(item.id);
        }
      }
      return;
    }

    if (e.key === 'Tab') {
      closeDropdown();
    }
  };

  // Determine trigger display content
  const triggerLabel = useMemo(() => {
    if (allowAll && value === allValue) {
      return {
        title: effectiveAllLabel,
        subtitle: undefined,
        isAll: true,
      };
    }
    if (allowGeneral && value === generalValue) {
      return {
        title: generalLabel,
        subtitle: undefined,
        isGeneral: true,
      };
    }
    if (selectedProject) {
      return {
        title: selectedProject.project_name || selectedProject.name || 'Untitled Project',
        subtitle: selectedProject.client_name ? `Client: ${selectedProject.client_name}` : undefined,
        isProject: true,
      };
    }
    return null;
  }, [allowAll, value, allValue, effectiveAllLabel, allowGeneral, generalValue, generalLabel, selectedProject]);

  return (
    <div
      className={`ds-project-select-wrapper ${className}`.trim()}
      style={{ width: width || 'auto' }}
    >
      {/* Optional Top Label */}
      {label && (
        <label htmlFor={selectId} className="ds-form-label" style={{ marginBottom: '6px' }}>
          {label}
        </label>
      )}

      {/* Hidden Native Select for Form Compatibility & Testing */}
      <select
        id={`${selectId}-native`}
        name={name}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        disabled={disabled}
        tabIndex={-1}
        aria-hidden="true"
        style={{
          position: 'absolute',
          opacity: 0,
          pointerEvents: 'none',
          height: 0,
          width: 0,
          margin: 0,
          padding: 0,
          border: 0,
        }}
      >
        {allowAll && <option value={allValue}>{effectiveAllLabel}</option>}
        {allowGeneral && <option value={generalValue}>{generalLabel}</option>}
        {safeProjects.map((p) => (
          <option key={p.id} value={p.id}>
            {p.project_name || p.name} {p.client_name ? `(${p.client_name})` : ''}
          </option>
        ))}
      </select>

      {/* TRIGGER BUTTON */}
      <button
        ref={triggerRef}
        id={selectId}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={listboxId}
        aria-label={ariaLabel || (typeof label === 'string' ? label : placeholder)}
        aria-invalid={Boolean(error)}
        disabled={disabled}
        className={`ds-project-select-trigger ds-select-${size} ${isOpen ? 'is-open' : ''} ${
          error ? 'is-invalid' : ''
        } ${triggerClassName}`.trim()}
        onClick={() => {
          if (isOpen) closeDropdown();
          else openDropdown();
        }}
        onKeyDown={handleKeyDown}
      >
        <div className="ds-project-select-trigger-content">
          <FolderKanban
            size={size === 'sm' ? 14 : 16}
            className="ds-project-select-trigger-icon"
            aria-hidden="true"
          />
          <div className="ds-project-select-trigger-text">
            {triggerLabel ? (
              <div className="ds-project-select-selected-group">
                <span className="ds-project-select-selected-title">{triggerLabel.title}</span>
                {triggerLabel.subtitle && (
                  <span className="ds-project-select-selected-subtitle">{triggerLabel.subtitle}</span>
                )}
              </div>
            ) : (
              <span className="ds-project-select-placeholder">{placeholder}</span>
            )}
          </div>
        </div>

        <span className={`ds-project-select-chevron ${isOpen ? 'is-rotated' : ''}`} aria-hidden="true">
          <ChevronDown size={size === 'sm' ? 14 : 15} />
        </span>
      </button>

      {/* ERROR & HELPER MESSAGES */}
      {error && <div className="ds-form-error">{error}</div>}
      {!error && helperText && <div className="ds-form-helper">{helperText}</div>}

      {/* PORTAL DROPDOWN POPOVER */}
      {mounted &&
        isOpen &&
        createPortal(
          <div
            ref={menuRef}
            id={menuId}
            role="dialog"
            aria-label="Project Selector Dropdown"
            className={`ds-project-select-menu ${
              coords.placement === 'top' ? 'is-placement-top' : 'is-placement-bottom'
            } ${menuClassName}`.trim()}
            style={{
              position: 'absolute',
              top: `${coords.top}px`,
              left: `${coords.left}px`,
              width: typeof menuWidth === 'number' ? `${menuWidth}px` : `${coords.width}px`,
              minWidth: '240px',
              maxWidth: 'calc(100vw - 24px)',
              transform: coords.placement === 'top' ? 'translateY(-100%)' : 'translateY(0)',
              zIndex: 'var(--ds-z-popover-modal, 1250)',
            }}
          >
            {/* 1. SEARCH BAR (Sticky at Top) */}
            <div className="ds-project-select-search-wrap">
              <Search size={14} className="ds-project-select-search-icon" aria-hidden="true" />
              <input
                ref={searchInputRef}
                type="text"
                className="ds-project-select-search-input"
                placeholder="Search projects or clients..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setHighlightedIndex(0);
                }}
                onKeyDown={handleKeyDown}
                aria-label="Search projects or clients"
              />
              {searchQuery && (
                <button
                  type="button"
                  className="ds-project-select-search-clear"
                  onClick={() => {
                    setSearchQuery('');
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Clear search"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            {/* 2. OPTIONS LIST (Scrollable) */}
            <ul
              ref={listboxRef}
              id={listboxId}
              role="listbox"
              aria-label="Projects"
              className="ds-project-select-list"
              tabIndex={-1}
            >
              {selectableItems.length === 0 ? (
                <li className="ds-project-select-empty" role="presentation">
                  <div className="ds-project-select-empty-title">No projects found</div>
                  <div className="ds-project-select-empty-desc">
                    Try a different project or client name.
                  </div>
                </li>
              ) : (
                selectableItems.map((item, idx) => {
                  const isSelected = item.id === value;
                  const isHighlighted = idx === highlightedIndex;

                  return (
                    <li
                      key={item.id || `item-${idx}`}
                      id={`${selectId}-option-${idx}`}
                      role="option"
                      aria-selected={isSelected}
                      className={`ds-project-select-option ${isSelected ? 'is-selected' : ''} ${
                        isHighlighted ? 'is-highlighted' : ''
                      } ${item.isAll ? 'is-all-option' : ''}`}
                      onClick={() => handleSelect(item.id)}
                      onMouseEnter={() => setHighlightedIndex(idx)}
                    >
                      <div className="ds-project-select-option-content">
                        <div className="ds-project-select-option-title">{item.title}</div>
                        {item.subtitle && (
                          <div className="ds-project-select-option-subtitle">{item.subtitle}</div>
                        )}
                      </div>

                      {isSelected && (
                        <span className="ds-project-select-check" aria-hidden="true">
                          <Check size={14} color="var(--ds-emerald-light, #34D399)" />
                        </span>
                      )}
                    </li>
                  );
                })
              )}
            </ul>
          </div>,
          document.body
        )}
    </div>
  );
}
