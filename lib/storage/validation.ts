// ==============================================================================
// INSCOPE FILES: FILE VALIDATION & SANITIZATION UTILITIES
// Enforces 25 MB max file size, MIME whitelist, extension checks,
// and safe filename sanitization.
// ==============================================================================

import {
  ALLOWED_FILE_EXTENSIONS,
  ALLOWED_MIME_TYPES,
  MAX_FILE_SIZE_BYTES,
  AllowedFileExtension,
  AllowedMimeType,
} from './constants';

export interface FileValidationInput {
  name: string;
  size: number;
  mimeType?: string;
}

export interface FileValidationResult {
  valid: boolean;
  error?: string;
  sanitizedName?: string;
  extension?: string;
}

/**
 * Extracts normalized lower-case extension without leading period.
 */
export function getFileExtension(fileName: string): string {
  if (!fileName || typeof fileName !== 'string') return '';
  const cleanName = fileName.trim();
  const lastDot = cleanName.lastIndexOf('.');
  if (lastDot === -1 || lastDot === cleanName.length - 1) return '';
  return cleanName.slice(lastDot + 1).toLowerCase();
}

/**
 * Sanitizes a filename by removing path traversal characters, non-printable / control
 * characters, and restricted punctuation, while safely preserving extension and base name.
 */
export function sanitizeFileName(fileName: string): string {
  if (!fileName || typeof fileName !== 'string') {
    return `attachment_${Date.now()}`;
  }

  // 1. Remove path separators, directory traversal sequences, and leading/trailing whitespace
  let name = fileName
    .trim()
    .replace(/^.*[\\/]/, '') // Strip preceding directory paths (C:\ or /path/to/)
    .replace(/\.\.+/g, '.');  // Replace multiple dots to prevent relative traversal

  const lastDotIndex = name.lastIndexOf('.');
  let baseName = lastDotIndex !== -1 ? name.slice(0, lastDotIndex) : name;
  let extension = lastDotIndex !== -1 ? name.slice(lastDotIndex + 1).toLowerCase() : '';

  // 2. Sanitize base name: replace unsafe characters with underscores/dashes
  baseName = baseName
    .replace(/[\x00-\x1F\x7F<>:"/\\|?*#%&=+$!`~]/g, '') // Remove dangerous ASCII & control chars
    .replace(/\s+/g, '_')                              // Replace spaces with underscores
    .replace(/[^a-zA-Z0-9_\-.]/g, '')                  // Remove any remaining special characters
    .replace(/_+/g, '_')                               // Collapse multiple underscores
    .replace(/^_+|_+$/g, '');                          // Trim leading/trailing underscores

  if (!baseName) {
    baseName = `file_${Date.now()}`;
  }

  // Cap base name length to 120 chars for safety
  if (baseName.length > 120) {
    baseName = baseName.slice(0, 120);
  }

  // 3. Clean extension
  extension = extension.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();

  return extension ? `${baseName}.${extension}` : baseName;
}

/**
 * Validates a file for upload against size, extension whitelist, and MIME type rules.
 */
export function validateFileForUpload(file: FileValidationInput): FileValidationResult {
  if (!file || typeof file !== 'object') {
    return { valid: false, error: 'Invalid file payload.' };
  }

  // 1. Validate File Size
  if (typeof file.size !== 'number' || isNaN(file.size) || file.size <= 0) {
    return { valid: false, error: 'File size must be greater than 0 bytes.' };
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    const sizeInMb = (file.size / (1024 * 1024)).toFixed(2);
    return {
      valid: false,
      error: `File size (${sizeInMb} MB) exceeds the maximum allowed limit of 25 MB.`,
    };
  }

  // 2. Validate Extension
  const extension = getFileExtension(file.name);
  if (!extension) {
    return {
      valid: false,
      error: 'File must have a valid extension (e.g., .pdf, .png, .docx).',
    };
  }

  const isAllowedExt = ALLOWED_FILE_EXTENSIONS.includes(extension as AllowedFileExtension);
  if (!isAllowedExt) {
    return {
      valid: false,
      error: `File type '.${extension}' is not supported. Allowed formats: PDF, PNG, JPG, WEBP, SVG, ZIP, DOCX, XLSX, TXT.`,
    };
  }

  // 3. Validate MIME Type if provided
  if (file.mimeType) {
    const normalizedMime = file.mimeType.trim().toLowerCase();
    const isAllowedMime = ALLOWED_MIME_TYPES.includes(normalizedMime as AllowedMimeType);
    if (!isAllowedMime) {
      return {
        valid: false,
        error: `MIME type '${file.mimeType}' is not supported.`,
      };
    }
  }

  const sanitizedName = sanitizeFileName(file.name);

  return {
    valid: true,
    sanitizedName,
    extension,
  };
}

/**
 * Validates whether adding a file will fit within the user's available storage quota.
 */
export function validateUploadCapacity(
  currentUsedBytes: number,
  newFileSizeBytes: number,
  storageLimitBytes: number
): { allowed: boolean; error?: string } {
  if (storageLimitBytes <= 0) {
    return {
      allowed: false,
      error: 'The Verqio Files add-on is required to upload project attachments.',
    };
  }

  if (currentUsedBytes + newFileSizeBytes > storageLimitBytes) {
    const availableMb = Math.max(0, (storageLimitBytes - currentUsedBytes) / (1024 * 1024)).toFixed(1);
    const requiredMb = (newFileSizeBytes / (1024 * 1024)).toFixed(1);
    return {
      allowed: false,
      error: `Storage quota exceeded. You have ${availableMb} MB remaining, but this file requires ${requiredMb} MB.`,
    };
  }

  return { allowed: true };
}
