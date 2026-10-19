/**
 * Timezone-safe calendar date utilities for InScope
 * Prevents UTC / local offset drift when adding calendar days or formatting dates.
 */

/**
 * Adds calendar days to a 'YYYY-MM-DD' date string.
 * Uses UTC date calculations to guarantee zero timezone shift.
 */
export function addDaysToDateString(dateStr: string | null | undefined, days: number): string {
  if (!dateStr || !dateStr.trim()) return '';
  const clean = dateStr.trim();
  const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return clean;

  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10) - 1; // 0-indexed in JS Date
  const day = parseInt(match[3], 10);

  const d = new Date(Date.UTC(year, month, day));
  d.setUTCDate(d.getUTCDate() + (days || 0));

  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');

  return `${y}-${m}-${dd}`;
}

/**
 * Formats a 'YYYY-MM-DD' date string for display (e.g. '03/04/2026' or 'Mar 4, 2026')
 */
export function formatDateDisplay(dateStr: string | null | undefined, style: 'short' | 'long' = 'short'): string {
  if (!dateStr || !dateStr.trim()) return 'Flexible';
  const clean = dateStr.trim();
  const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return clean;

  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10) - 1;
  const day = parseInt(match[3], 10);

  const d = new Date(Date.UTC(year, month, day));
  
  if (style === 'long') {
    return d.toLocaleDateString('en-US', {
      timeZone: 'UTC',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }

  // 'MM/DD/YYYY'
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const y = d.getUTCFullYear();
  return `${m}/${dd}/${y}`;
}

/**
 * Returns today's calendar date as 'YYYY-MM-DD' in local time (or provided reference).
 */
export function getTodayDateString(referenceDate?: Date): string {
  const d = referenceDate || new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Checks if a 'YYYY-MM-DD' date is strictly in the past (before today's calendar date).
 * Today is valid (returns false).
 * Future dates are valid (returns false).
 * Past dates return true.
 * Empty or invalid dates return false (handled separately).
 */
export function isDateInPast(dateStr: string | null | undefined, referenceDate?: Date): boolean {
  if (!dateStr || !dateStr.trim()) return false;
  const clean = dateStr.trim();
  const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return false;

  const todayStr = getTodayDateString(referenceDate);
  return clean.slice(0, 10) < todayStr;
}

/**
 * Validates that a project date is today or in the future.
 */
export function validateDateNotPast(
  dateStr: string | null | undefined,
  fieldName = 'Target deadline',
  referenceDate?: Date
): { valid: boolean; error?: string } {
  if (!dateStr || !dateStr.trim()) {
    return { valid: true };
  }
  if (isDateInPast(dateStr, referenceDate)) {
    return {
      valid: false,
      error: `${fieldName} cannot be set to a date in the past. Please select today or a future date.`,
    };
  }
  return { valid: true };
}

