'use client';

import React, { useMemo } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export const DEFAULT_PAGE_SIZE = 10;

export interface DataPaginationProps {
  currentPage: number;
  totalItems: number;
  pageSize?: number;
  onPageChange: (page: number) => void;
  itemName?: string;
  className?: string;
  ariaLabel?: string;
}

/**
 * Generates an array of page numbers with smart ellipsis.
 * e.g., for 10 pages when on page 5: [1, '...', 4, 5, 6, '...', 10]
 */
export function getPaginationPageNumbers(
  currentPage: number,
  totalPages: number
): (number | string)[] {
  if (totalPages <= 1) return [1];
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  const pages: (number | string)[] = [];
  const sidePages = 1; // Number of pages to show around current page

  // Always show first page
  pages.push(1);

  const startPage = Math.max(2, currentPage - sidePages);
  const endPage = Math.min(totalPages - 1, currentPage + sidePages);

  if (startPage > 2) {
    pages.push('ellipsis-start');
  }

  for (let i = startPage; i <= endPage; i++) {
    pages.push(i);
  }

  if (endPage < totalPages - 1) {
    pages.push('ellipsis-end');
  }

  // Always show last page
  pages.push(totalPages);

  return pages;
}

export function DataPagination({
  currentPage,
  totalItems,
  pageSize = DEFAULT_PAGE_SIZE,
  onPageChange,
  itemName = 'records',
  className = '',
  ariaLabel = 'Pagination Navigation',
}: DataPaginationProps) {
  const safePageSize = Math.max(1, pageSize);
  const totalPages = Math.max(1, Math.ceil(totalItems / safePageSize));
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages);

  const startItem = totalItems === 0 ? 0 : (safeCurrentPage - 1) * safePageSize + 1;
  const endItem = Math.min(safeCurrentPage * safePageSize, totalItems);

  const pageNumbers = useMemo(
    () => getPaginationPageNumbers(safeCurrentPage, totalPages),
    [safeCurrentPage, totalPages]
  );

  // If there are no items or only 1 page with no items, render a clean compact counter or return null if totalItems is 0
  if (totalItems === 0) {
    return null;
  }

  return (
    <nav
      className={`ds-pagination ${className}`.trim()}
      aria-label={ariaLabel}
      role="navigation"
    >
      {/* Result Count Indicator */}
      <div className="ds-pagination-info" aria-live="polite">
        Showing{' '}
        <span className="ds-pagination-count">
          {startItem}–{endItem}
        </span>{' '}
        of <span className="ds-pagination-total">{totalItems}</span> {itemName}
      </div>

      {/* Pagination Controls (only shown if more than 1 page) */}
      {totalPages > 1 && (
        <div className="ds-pagination-controls">
          {/* Previous Button */}
          <button
            type="button"
            className="ds-pagination-btn ds-pagination-prev"
            onClick={() => onPageChange(safeCurrentPage - 1)}
            disabled={safeCurrentPage <= 1}
            aria-label="Go to previous page"
          >
            <ChevronLeft size={15} aria-hidden="true" />
            <span>Previous</span>
          </button>

          {/* Numbered Page Buttons */}
          <div className="ds-pagination-pages" role="list">
            {pageNumbers.map((p, idx) => {
              if (typeof p === 'string') {
                return (
                  <span
                    key={`ellipsis-${idx}`}
                    className="ds-pagination-ellipsis"
                    aria-hidden="true"
                  >
                    …
                  </span>
                );
              }

              const isActive = p === safeCurrentPage;
              return (
                <button
                  key={`page-${p}`}
                  type="button"
                  className={`ds-pagination-page-btn ${isActive ? 'active' : ''}`}
                  onClick={() => onPageChange(p)}
                  aria-label={`Page ${p}`}
                  aria-current={isActive ? 'page' : undefined}
                >
                  {p}
                </button>
              );
            })}
          </div>

          {/* Next Button */}
          <button
            type="button"
            className="ds-pagination-btn ds-pagination-next"
            onClick={() => onPageChange(safeCurrentPage + 1)}
            disabled={safeCurrentPage >= totalPages}
            aria-label="Go to next page"
          >
            <span>Next</span>
            <ChevronRight size={15} aria-hidden="true" />
          </button>
        </div>
      )}
    </nav>
  );
}
