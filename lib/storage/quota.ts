// ==============================================================================
// INSCOPE FILES: ADD-ON ENTITLEMENT & STORAGE QUOTA ENGINE
// Evaluates active add-on status from user_addons and computes used/remaining capacity.
// ==============================================================================

import { SupabaseClient } from '@supabase/supabase-js';
import {
  FILES_ADDON_NAME,
  FILES_ADDON_STORAGE_LIMIT_BYTES,
  FILES_NO_ADDON_STORAGE_LIMIT_BYTES,
  MAX_FILE_SIZE_BYTES,
} from './constants';

export interface StorageQuotaResult {
  hasAddon: boolean;
  storageLimitBytes: number;
  storageUsedBytes: number;
  fileCount: number;
  remainingBytes: number;
  usagePercentage: number;
  maxFileSizeBytes: number;
}

/**
 * Checks whether a user has an active InScope Files add-on entitlement.
 *
 * Rules:
 * - Reads exclusively from public.user_addons (subscriptions table is NOT checked for add-ons).
 * - Must have status IN ('active', 'trialing').
 * - If current_period_end is set, it must not be in the past.
 * - Works independently of core plan (Free + Files = allowed, Pro + Files = allowed).
 */
export async function hasFilesAddon(supabase: SupabaseClient, userId: string): Promise<boolean> {
  if (!supabase || !userId) return false;

  try {
    const { data: addon, error } = await supabase
      .from('user_addons')
      .select('status, current_period_end')
      .eq('user_id', userId)
      .eq('addon', FILES_ADDON_NAME)
      .in('status', ['active', 'trialing'])
      .maybeSingle();

    if (error || !addon) {
      return false;
    }

    // Check billing period expiration if present
    if (addon.current_period_end) {
      const expirationDate = new Date(addon.current_period_end);
      if (!isNaN(expirationDate.getTime()) && expirationDate < new Date()) {
        return false;
      }
    }

    return true;
  } catch {
    return false;
  }
}

/**
 * Retrieves the comprehensive storage quota and current usage status for a user.
 */
export async function getUserStorageQuota(
  supabase: SupabaseClient,
  userId: string
): Promise<StorageQuotaResult> {
  const hasAddon = await hasFilesAddon(supabase, userId);
  const storageLimitBytes = hasAddon ? FILES_ADDON_STORAGE_LIMIT_BYTES : FILES_NO_ADDON_STORAGE_LIMIT_BYTES;

  let storageUsedBytes = 0;
  let fileCount = 0;

  try {
    // Attempt 1: Call secure RPC function
    const { data: rpcData, error: rpcError } = await supabase.rpc('get_account_storage_usage', {
      p_owner_id: userId,
    });

    if (!rpcError && rpcData) {
      storageUsedBytes = Number(rpcData.storage_used_bytes || 0);
      fileCount = Number(rpcData.file_count || 0);
    } else {
      // Fallback for mocked environments or direct table query
      const { data: attachments, error: tableError } = await supabase
        .from('attachments')
        .select('file_size')
        .eq('owner_id', userId);

      if (!tableError && Array.isArray(attachments)) {
        fileCount = attachments.length;
        storageUsedBytes = attachments.reduce((sum, item) => sum + (Number(item.file_size) || 0), 0);
      }
    }
  } catch {
    // Graceful fallback to 0 bytes used if query fails
    storageUsedBytes = 0;
    fileCount = 0;
  }

  const remainingBytes = storageLimitBytes > 0 ? Math.max(0, storageLimitBytes - storageUsedBytes) : 0;
  const usagePercentage =
    storageLimitBytes > 0
      ? Math.min(100, Math.round((storageUsedBytes / storageLimitBytes) * 100 * 100) / 100)
      : 0;

  return {
    hasAddon,
    storageLimitBytes,
    storageUsedBytes,
    fileCount,
    remainingBytes,
    usagePercentage,
    maxFileSizeBytes: MAX_FILE_SIZE_BYTES,
  };
}
