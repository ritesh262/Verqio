import { describe, it, expect, vi } from 'vitest';
import {
  hasFilesAddon,
  getUserStorageQuota,
  FILES_ADDON_STORAGE_LIMIT_BYTES,
  FILES_NO_ADDON_STORAGE_LIMIT_BYTES,
  MAX_FILE_SIZE_BYTES,
  validateFileForUpload,
  validateUploadCapacity,
  sanitizeFileName,
  getFileExtension,
  createSignedUploadTicket,
  getFreelancerSignedDownloadUrl,
  getClientSignedDownloadUrl,
  SIGNED_URL_EXPIRY_FREELANCER_SECONDS,
  SIGNED_URL_EXPIRY_CLIENT_SECONDS,
} from '../lib/storage';

describe('InScope Files: Add-on Entitlement & Storage Quota Engine', () => {
  // Helper to create mock Supabase client
  const createMockSupabase = (options: {
    addonRecord?: any;
    rpcData?: { storage_used_bytes: number; file_count: number } | null;
    attachmentsList?: { file_size: number }[];
    storageUploadResult?: { signedUrl: string; token: string } | null;
    storageDownloadResult?: { signedUrl: string } | null;
  }) => {
    return {
      from: (table: string) => {
        if (table === 'user_addons') {
          return {
            select: (cols: string) => ({
              eq: (col1: string, val1: any) => ({
                eq: (col2: string, val2: any) => ({
                  in: (col3: string, val3: any[]) => ({
                    maybeSingle: async () => ({
                      data: options.addonRecord || null,
                      error: null,
                    }),
                  }),
                }),
              }),
            }),
          };
        }
        if (table === 'attachments') {
          return {
            select: (cols: string) => ({
              eq: (col: string, val: any) => ({
                data: options.attachmentsList || [],
                error: null,
              }),
            }),
          };
        }
        return {
          select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }),
        };
      },
      rpc: async (functionName: string, params: any) => {
        if (functionName === 'get_account_storage_usage') {
          if (options.rpcData !== undefined) {
            return { data: options.rpcData, error: null };
          }
          return { data: null, error: { message: 'RPC not found' } };
        }
        return { data: null, error: null };
      },
      storage: {
        from: (bucket: string) => ({
          createSignedUploadUrl: async (path: string) => {
            if (options.storageUploadResult) {
              return { data: options.storageUploadResult, error: null };
            }
            return { data: null, error: { message: 'Upload URL generation failed' } };
          },
          createSignedUrl: async (path: string, expiresIn: number) => {
            if (options.storageDownloadResult) {
              return { data: { signedUrl: `${options.storageDownloadResult.signedUrl}?expires=${expiresIn}` }, error: null };
            }
            return { data: null, error: { message: 'Download URL generation failed' } };
          },
        }),
      },
    } as any;
  };

  // 1. Free + Files -> 5 GB available
  it('1. Free plan user WITH active Files add-on gets 5 GB quota', async () => {
    const mockSupabase = createMockSupabase({
      addonRecord: {
        status: 'active',
        current_period_end: new Date(Date.now() + 86400000).toISOString(),
      },
      rpcData: { storage_used_bytes: 0, file_count: 0 },
    });

    const isEntitled = await hasFilesAddon(mockSupabase, 'user_free_with_files');
    expect(isEntitled).toBe(true);

    const quota = await getUserStorageQuota(mockSupabase, 'user_free_with_files');
    expect(quota.hasAddon).toBe(true);
    expect(quota.storageLimitBytes).toBe(5368709120); // 5 GB
    expect(quota.remainingBytes).toBe(5368709120);
    expect(quota.storageUsedBytes).toBe(0);
    expect(quota.maxFileSizeBytes).toBe(26214400); // 25 MB
  });

  // 2. Pro + Files -> 5 GB available
  it('2. Pro plan user WITH active Files add-on gets 5 GB quota', async () => {
    const mockSupabase = createMockSupabase({
      addonRecord: {
        status: 'active',
        current_period_end: new Date(Date.now() + 86400000 * 30).toISOString(),
      },
      rpcData: { storage_used_bytes: 104857600, file_count: 5 }, // 100 MB used
    });

    const isEntitled = await hasFilesAddon(mockSupabase, 'user_pro_with_files');
    expect(isEntitled).toBe(true);

    const quota = await getUserStorageQuota(mockSupabase, 'user_pro_with_files');
    expect(quota.hasAddon).toBe(true);
    expect(quota.storageLimitBytes).toBe(5368709120);
    expect(quota.storageUsedBytes).toBe(104857600);
    expect(quota.fileCount).toBe(5);
    expect(quota.remainingBytes).toBe(5368709120 - 104857600);
  });

  // 3. Free without Files -> 0 GB
  it('3. Free plan user WITHOUT Files add-on has 0 GB quota', async () => {
    const mockSupabase = createMockSupabase({
      addonRecord: null, // No record in user_addons
      rpcData: { storage_used_bytes: 0, file_count: 0 },
    });

    const isEntitled = await hasFilesAddon(mockSupabase, 'user_free_no_files');
    expect(isEntitled).toBe(false);

    const quota = await getUserStorageQuota(mockSupabase, 'user_free_no_files');
    expect(quota.hasAddon).toBe(false);
    expect(quota.storageLimitBytes).toBe(0);
    expect(quota.remainingBytes).toBe(0);
  });

  // 4. Pro without Files -> 0 GB
  it('4. Pro plan user WITHOUT Files add-on has 0 GB storage quota', async () => {
    const mockSupabase = createMockSupabase({
      addonRecord: null, // Pro does not automatically include Files add-on
      rpcData: { storage_used_bytes: 0, file_count: 0 },
    });

    const isEntitled = await hasFilesAddon(mockSupabase, 'user_pro_no_files');
    expect(isEntitled).toBe(false);

    const quota = await getUserStorageQuota(mockSupabase, 'user_pro_no_files');
    expect(quota.hasAddon).toBe(false);
    expect(quota.storageLimitBytes).toBe(0);
    expect(quota.remainingBytes).toBe(0);
  });

  // 5. Inactive Files add-on -> blocked
  it('5. Inactive/canceled Files add-on is blocked and returns false', async () => {
    const mockSupabase = createMockSupabase({
      addonRecord: null, // Canceled/inactive query filter in('status', ['active', 'trialing']) returns null
    });

    const isEntitled = await hasFilesAddon(mockSupabase, 'user_canceled_addon');
    expect(isEntitled).toBe(false);

    const quota = await getUserStorageQuota(mockSupabase, 'user_canceled_addon');
    expect(quota.hasAddon).toBe(false);
    expect(quota.storageLimitBytes).toBe(0);
  });

  // 6. Expired Files add-on -> blocked
  it('6. Expired Files add-on (current_period_end in past) is blocked', async () => {
    const mockSupabase = createMockSupabase({
      addonRecord: {
        status: 'active',
        current_period_end: new Date(Date.now() - 86400000).toISOString(), // Expired yesterday
      },
    });

    const isEntitled = await hasFilesAddon(mockSupabase, 'user_expired_addon');
    expect(isEntitled).toBe(false);

    const quota = await getUserStorageQuota(mockSupabase, 'user_expired_addon');
    expect(quota.hasAddon).toBe(false);
    expect(quota.storageLimitBytes).toBe(0);
  });

  // 7. Storage usage calculation
  it('7. Calculates storage usage accurately via RPC and fallback', async () => {
    const mockSupabaseWithRpc = createMockSupabase({
      addonRecord: { status: 'active' },
      rpcData: { storage_used_bytes: 262144000, file_count: 10 }, // 250 MB
    });

    const quota = await getUserStorageQuota(mockSupabaseWithRpc, 'user_123');
    expect(quota.storageUsedBytes).toBe(262144000);
    expect(quota.fileCount).toBe(10);
    // (262144000 / 5368709120) * 100 ~ 4.88%
    expect(quota.usagePercentage).toBeCloseTo(4.88, 1);

    // Fallback test when RPC errors
    const mockSupabaseFallback = createMockSupabase({
      addonRecord: { status: 'active' },
      rpcData: undefined, // Simulates RPC failure
      attachmentsList: [{ file_size: 1000 }, { file_size: 2000 }, { file_size: 3000 }],
    });

    const fallbackQuota = await getUserStorageQuota(mockSupabaseFallback, 'user_123');
    expect(fallbackQuota.storageUsedBytes).toBe(6000);
    expect(fallbackQuota.fileCount).toBe(3);
  });

  // 8. Remaining storage calculation
  it('8. Accurately calculates remaining bytes and prevents negative capacity', async () => {
    const mockSupabase = createMockSupabase({
      addonRecord: { status: 'active' },
      rpcData: { storage_used_bytes: 5000000000, file_count: 50 },
    });

    const quota = await getUserStorageQuota(mockSupabase, 'user_123');
    expect(quota.remainingBytes).toBe(5368709120 - 5000000000);

    // Over-capacity scenario
    const mockSupabaseOver = createMockSupabase({
      addonRecord: { status: 'active' },
      rpcData: { storage_used_bytes: 6000000000, file_count: 60 },
    });

    const quotaOver = await getUserStorageQuota(mockSupabaseOver, 'user_123');
    expect(quotaOver.remainingBytes).toBe(0);
    expect(quotaOver.usagePercentage).toBe(100);
  });

  // 9. 25 MB file accepted
  it('9. Accepts exactly 25 MB (26,214,400 bytes) valid file', () => {
    const validFile = {
      name: 'architecture_diagram.png',
      size: 26214400, // Exactly 25 MB
      mimeType: 'image/png',
    };

    const result = validateFileForUpload(validFile);
    expect(result.valid).toBe(true);
    expect(result.sanitizedName).toBe('architecture_diagram.png');
    expect(result.extension).toBe('png');
  });

  // 10. File larger than 25 MB rejected
  it('10. Rejects file exceeding 25 MB limit (26,214,401 bytes)', () => {
    const oversizedFile = {
      name: 'large_dataset.zip',
      size: 26214401, // 25 MB + 1 byte
      mimeType: 'application/zip',
    };

    const result = validateFileForUpload(oversizedFile);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('exceeds the maximum allowed limit of 25 MB');
  });

  // 11. Allowed MIME types accepted
  it('11. Accepts all specified allowed MIME types and formats', () => {
    const allowedCases = [
      { name: 'document.pdf', size: 1024, mimeType: 'application/pdf' },
      { name: 'photo.jpg', size: 2048, mimeType: 'image/jpeg' },
      { name: 'graphic.png', size: 4096, mimeType: 'image/png' },
      { name: 'modern.webp', size: 1024, mimeType: 'image/webp' },
      { name: 'vector.svg', size: 512, mimeType: 'image/svg+xml' },
      { name: 'archive.zip', size: 1048576, mimeType: 'application/zip' },
      { name: 'contract.docx', size: 50000, mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
      { name: 'budget.xlsx', size: 60000, mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
      { name: 'notes.txt', size: 200, mimeType: 'text/plain' },
    ];

    for (const testCase of allowedCases) {
      const result = validateFileForUpload(testCase);
      expect(result.valid, `Expected ${testCase.name} to be valid`).toBe(true);
    }
  });

  // 12. Unsupported MIME types rejected
  it('12. Rejects unsupported MIME types and dangerous executable extensions', () => {
    const unallowedCases = [
      { name: 'script.exe', size: 5000, mimeType: 'application/x-msdownload' },
      { name: 'malware.sh', size: 1000, mimeType: 'text/x-shellscript' },
      { name: 'movie.mp4', size: 10000000, mimeType: 'video/mp4' },
      { name: 'audio.mp3', size: 5000000, mimeType: 'audio/mpeg' },
      { name: 'archive.tar.gz', size: 2000000, mimeType: 'application/gzip' },
      { name: 'payload.js', size: 1000, mimeType: 'application/javascript' },
    ];

    for (const testCase of unallowedCases) {
      const result = validateFileForUpload(testCase);
      expect(result.valid, `Expected ${testCase.name} to be rejected`).toBe(false);
    }
  });

  // 13. Filename sanitization
  it('13. Sanitizes filenames, strips directory traversal, and preserves extensions safely', () => {
    expect(sanitizeFileName('../../etc/passwd.pdf')).toBe('passwd.pdf');
    expect(sanitizeFileName('..\\..\\Windows\\System32\\calc.png')).toBe('calc.png');
    expect(sanitizeFileName('My Project Scope (Final Revision) #1 [2026]!.pdf')).toBe(
      'My_Project_Scope_Final_Revision_1_2026.pdf'
    );
    expect(sanitizeFileName('   file with spaces and symbols @$%&*  .docx  ')).toBe(
      'file_with_spaces_and_symbols.docx'
    );
    expect(sanitizeFileName('')).toContain('attachment_');
  });

  // 14. Cross-user authorization is rejected & direct upload ticket enforces entitlement
  it('14. Direct upload ticket creation enforces entitlement and rejects unentitled users', async () => {
    // Unentitled user trying to get upload ticket
    const unentitledSupabase = createMockSupabase({
      addonRecord: null,
      rpcData: { storage_used_bytes: 0, file_count: 0 },
    });

    const ticketFailed = await createSignedUploadTicket(unentitledSupabase, {
      ownerId: 'user_without_addon',
      projectId: 'prj_123',
      attachmentId: 'att_456',
      fileName: 'scope.pdf',
      fileSizeBytes: 1048576, // 1 MB
      mimeType: 'application/pdf',
    });

    expect(ticketFailed.success).toBe(false);
    expect(ticketFailed.error).toContain('Verqio Files add-on is required');

    // Entitled user gets signed upload ticket
    const entitledSupabase = createMockSupabase({
      addonRecord: { status: 'active' },
      rpcData: { storage_used_bytes: 0, file_count: 0 },
      storageUploadResult: {
        signedUrl: 'https://supabase.co/storage/v1/upload/sign/inscope-files/user_123/prj_123/att_456/scope.pdf',
        token: 'signed_upload_token_abc',
      },
    });

    const ticketSuccess = await createSignedUploadTicket(entitledSupabase, {
      ownerId: 'user_123',
      projectId: 'prj_123',
      attachmentId: 'att_456',
      fileName: 'scope.pdf',
      fileSizeBytes: 1048576,
      mimeType: 'application/pdf',
    });

    expect(ticketSuccess.success).toBe(true);
    expect(ticketSuccess.signedUrl).toBeDefined();
    expect(ticketSuccess.token).toBe('signed_upload_token_abc');
    expect(ticketSuccess.storagePath).toBe('user_123/prj_123/att_456/scope.pdf');
  });

  it('generates signed download URLs with appropriate TTLs for Freelancer (300s) and Client (60s)', async () => {
    const mockSupabase = createMockSupabase({
      storageDownloadResult: { signedUrl: 'https://supabase.co/storage/v1/object/sign/inscope-files/test.pdf' },
    });

    const freelancerRes = await getFreelancerSignedDownloadUrl(mockSupabase, 'user_1/prj_1/att_1/file.pdf');
    expect(freelancerRes.signedUrl).toContain(`expires=${SIGNED_URL_EXPIRY_FREELANCER_SECONDS}`);

    const clientRes = await getClientSignedDownloadUrl(mockSupabase, 'user_1/prj_1/att_1/file.pdf');
    expect(clientRes.signedUrl).toContain(`expires=${SIGNED_URL_EXPIRY_CLIENT_SECONDS}`);
  });
});
