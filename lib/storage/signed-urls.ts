// ==============================================================================
// INSCOPE FILES: SIGNED URL & DIRECT STORAGE ACCESS FOUNDATION
// Backend utilities for generating signed upload tickets and secure download URLs.
// Direct-to-Supabase upload avoids proxying 25 MB files through Next.js serverless routes.
// ==============================================================================

import { SupabaseClient } from '@supabase/supabase-js';
import {
  SIGNED_URL_EXPIRY_CLIENT_SECONDS,
  SIGNED_URL_EXPIRY_FREELANCER_SECONDS,
  STORAGE_BUCKET_NAME,
} from './constants';
import { sanitizeFileName, validateFileForUpload, validateUploadCapacity } from './validation';
import { getUserStorageQuota } from './quota';

export interface StoragePathParams {
  ownerId: string;
  projectId: string;
  attachmentId: string;
  fileName: string;
}

export interface UploadTicketParams extends StoragePathParams {
  fileSizeBytes: number;
  mimeType?: string;
}

export interface UploadTicketResult {
  success: boolean;
  signedUrl?: string;
  token?: string;
  storagePath?: string;
  sanitizedFileName?: string;
  error?: string;
}

/**
 * Builds the canonical relative path within the inscope-files bucket:
 * `<owner_id>/<project_id>/<attachment_id>/<sanitized_filename>`
 */
export function buildStoragePath(params: StoragePathParams): string {
  const sanitized = sanitizeFileName(params.fileName);
  return `${params.ownerId}/${params.projectId}/${params.attachmentId}/${sanitized}`;
}

/**
 * Generates a signed upload ticket for direct-to-Supabase Storage uploading.
 * Validates add-on entitlement, quota capacity, file size, and extension before issuing URL.
 */
export async function createSignedUploadTicket(
  supabase: SupabaseClient,
  params: UploadTicketParams
): Promise<UploadTicketResult> {
  // 1. Validate file parameters
  const validation = validateFileForUpload({
    name: params.fileName,
    size: params.fileSizeBytes,
    mimeType: params.mimeType,
  });

  if (!validation.valid || !validation.sanitizedName) {
    return {
      success: false,
      error: validation.error || 'Invalid file payload.',
    };
  }

  // 2. Validate user storage quota & add-on entitlement
  const quota = await getUserStorageQuota(supabase, params.ownerId);
  const capacityCheck = validateUploadCapacity(
    quota.storageUsedBytes,
    params.fileSizeBytes,
    quota.storageLimitBytes
  );

  if (!capacityCheck.allowed) {
    return {
      success: false,
      error: capacityCheck.error || 'Storage quota exceeded.',
    };
  }

  // 3. Construct storage path
  const storagePath = buildStoragePath({
    ownerId: params.ownerId,
    projectId: params.projectId,
    attachmentId: params.attachmentId,
    fileName: validation.sanitizedName,
  });

  try {
    // 4. Request signed upload URL from Supabase Storage
    const { data, error } = await supabase.storage
      .from(STORAGE_BUCKET_NAME)
      .createSignedUploadUrl(storagePath);

    if (error || !data) {
      return {
        success: false,
        error: error?.message || 'Failed to create signed upload ticket from storage provider.',
      };
    }

    return {
      success: true,
      signedUrl: data.signedUrl,
      token: data.token,
      storagePath,
      sanitizedFileName: validation.sanitizedName,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'An unexpected error occurred generating upload ticket.',
    };
  }
}

/**
 * Generates a signed download URL with 300s (5-minute) TTL for the Freelancer Dashboard.
 */
export async function getFreelancerSignedDownloadUrl(
  supabase: SupabaseClient,
  storagePath: string
): Promise<{ signedUrl?: string; error?: string }> {
  try {
    const { data, error } = await supabase.storage
      .from(STORAGE_BUCKET_NAME)
      .createSignedUrl(storagePath, SIGNED_URL_EXPIRY_FREELANCER_SECONDS);

    if (error || !data?.signedUrl) {
      return { error: error?.message || 'Failed to generate signed download URL.' };
    }

    return { signedUrl: data.signedUrl };
  } catch (err: any) {
    return { error: err?.message || 'Error generating download URL.' };
  }
}

/**
 * Generates a signed download URL with 60s (1-minute) TTL for the Client Workspace.
 */
export async function getClientSignedDownloadUrl(
  supabase: SupabaseClient,
  storagePath: string
): Promise<{ signedUrl?: string; error?: string }> {
  try {
    const { data, error } = await supabase.storage
      .from(STORAGE_BUCKET_NAME)
      .createSignedUrl(storagePath, SIGNED_URL_EXPIRY_CLIENT_SECONDS);

    if (error || !data?.signedUrl) {
      return { error: error?.message || 'Failed to generate signed download URL for client.' };
    }

    return { signedUrl: data.signedUrl };
  } catch (err: any) {
    return { error: err?.message || 'Error generating client download URL.' };
  }
}

/**
 * Verifies that an object actually exists in the private inscope-files storage bucket.
 */
export async function verifyStorageObjectExists(
  supabase: SupabaseClient,
  storagePath: string
): Promise<{ exists: boolean; size?: number; error?: string }> {
  try {
    const lastSlash = storagePath.lastIndexOf('/');
    const folder = lastSlash !== -1 ? storagePath.slice(0, lastSlash) : '';
    const fileName = lastSlash !== -1 ? storagePath.slice(lastSlash + 1) : storagePath;

    const { data: files, error } = await supabase.storage
      .from(STORAGE_BUCKET_NAME)
      .list(folder, { search: fileName });

    if (error) {
      return { exists: false, error: error.message };
    }

    const matched = (files || []).find((f) => f.name === fileName);
    if (!matched) {
      return { exists: false };
    }

    return {
      exists: true,
      size: matched.metadata?.size,
    };
  } catch (err: any) {
    return { exists: false, error: err?.message };
  }
}

/**
 * Removes an object from the inscope-files storage bucket.
 */
export async function deleteStorageObject(
  supabase: SupabaseClient,
  storagePath: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const { error } = await supabase.storage
      .from(STORAGE_BUCKET_NAME)
      .remove([storagePath]);

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message };
  }
}

