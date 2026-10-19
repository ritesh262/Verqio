// ==============================================================================
// INSCOPE FILES: STORAGE CONSTANTS
// Centralized configuration for storage limits, bucket identifiers, MIME types,
// and URL expiration lifetimes.
// ==============================================================================

/**
 * Feature Availability Flag:
 * Controls whether InScope Files is currently enabled in production or in "Coming Soon" mode.
 * - false: Coming Soon mode (UI displays coming soon state, uploads disabled, no checkout)
 * - true: Active mode (Entitlement checks determine user access)
 */
export const FILES_FEATURE_AVAILABLE = false;

export const FILES_ADDON_NAME = 'files' as const;

// Storage limits (in bytes)
export const FILES_ADDON_STORAGE_LIMIT_BYTES = 5 * 1024 * 1024 * 1024; // 5 GB = 5,368,709,120 bytes
export const FILES_NO_ADDON_STORAGE_LIMIT_BYTES = 0; // 0 bytes without add-on
export const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB = 26,214,400 bytes

// Storage bucket name
export const STORAGE_BUCKET_NAME = 'inscope-files' as const;

// Signed URL TTLs
export const SIGNED_URL_EXPIRY_FREELANCER_SECONDS = 300; // 5 minutes for authenticated dashboard
export const SIGNED_URL_EXPIRY_CLIENT_SECONDS = 60; // 60 seconds for token-authenticated client workspace

// Allowed file MIME types
export const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/svg+xml',
  'application/zip',
  'application/x-zip-compressed',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain',
] as const;

export type AllowedMimeType = (typeof ALLOWED_MIME_TYPES)[number];

// Allowed file extensions
export const ALLOWED_FILE_EXTENSIONS = [
  'pdf',
  'png',
  'jpg',
  'jpeg',
  'webp',
  'svg',
  'zip',
  'docx',
  'xlsx',
  'txt',
] as const;

export type AllowedFileExtension = (typeof ALLOWED_FILE_EXTENSIONS)[number];

// Entity types for attachments
export const ATTACHMENT_ENTITY_TYPES = ['scope', 'change_request', 'activity', 'general'] as const;
export type AttachmentEntityType = (typeof ATTACHMENT_ENTITY_TYPES)[number];

// Uploaded by actor types
export const ATTACHMENT_UPLOADER_TYPES = ['freelancer', 'client'] as const;
export type AttachmentUploaderType = (typeof ATTACHMENT_UPLOADER_TYPES)[number];
