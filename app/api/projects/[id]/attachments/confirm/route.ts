import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import {
  hasFilesAddon,
  getUserStorageQuota,
  validateFileForUpload,
  validateUploadCapacity,
  buildStoragePath,
  verifyStorageObjectExists,
} from '@/lib/storage';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: projectId } = await params;
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // 1. Verify Project Ownership
    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('id, owner_id')
      .eq('id', projectId)
      .single();

    if (projectError || !project || project.owner_id !== user.id) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 });
    }

    // 2. Verify Files Add-on is Active
    const isEntitled = await hasFilesAddon(supabase, user.id);
    if (!isEntitled) {
      return NextResponse.json(
        {
          error: 'Verqio Files add-on is required to confirm attachments.',
          code: 'UPGRADE_REQUIRED',
        },
        { status: 403 }
      );
    }

    // 3. Parse and Validate Request Payload
    const body = await req.json();
    const attachmentId = body.attachmentId || body.attachment_id;
    const fileName = body.fileName || body.file_name;
    const fileSize = Number(body.fileSize ?? body.file_size);
    const mimeType = body.mimeType || body.mime_type;
    const entityType = body.entityType || body.entity_type || 'general';
    const entityId = body.entityId || body.entity_id || null;

    if (!attachmentId || typeof attachmentId !== 'string') {
      return NextResponse.json({ error: 'attachmentId is required' }, { status: 400 });
    }

    if (!fileName || typeof fileName !== 'string') {
      return NextResponse.json({ error: 'fileName is required' }, { status: 400 });
    }

    const validation = validateFileForUpload({
      name: fileName,
      size: fileSize,
      mimeType,
    });

    if (!validation.valid || !validation.sanitizedName) {
      return NextResponse.json({ error: validation.error || 'Invalid file payload.' }, { status: 400 });
    }

    // 4. Validate Entity Context
    if (!['scope', 'change_request', 'activity', 'general'].includes(entityType)) {
      return NextResponse.json(
        { error: `Invalid entity type: ${entityType}` },
        { status: 400 }
      );
    }

    if (entityType === 'change_request') {
      if (!entityId) {
        return NextResponse.json(
          { error: 'entityId is required for change_request entityType' },
          { status: 400 }
        );
      }
      const { data: cr, error: crError } = await supabase
        .from('change_requests')
        .select('id, project_id')
        .eq('id', entityId)
        .eq('project_id', projectId)
        .maybeSingle();

      if (crError || !cr) {
        return NextResponse.json(
          { error: 'Change request not found on this project' },
          { status: 400 }
        );
      }
    } else if (entityType === 'activity') {
      if (!entityId) {
        return NextResponse.json(
          { error: 'entityId is required for activity entityType' },
          { status: 400 }
        );
      }
      const { data: act, error: actError } = await supabase
        .from('activity_events')
        .select('id, project_id')
        .eq('id', entityId)
        .eq('project_id', projectId)
        .maybeSingle();

      if (actError || !act) {
        return NextResponse.json(
          { error: 'Activity event not found on this project' },
          { status: 400 }
        );
      }
    }

    // 5. Verify Storage Quota
    const quota = await getUserStorageQuota(supabase, user.id);
    const capacityCheck = validateUploadCapacity(
      quota.storageUsedBytes,
      fileSize,
      quota.storageLimitBytes
    );

    if (!capacityCheck.allowed) {
      return NextResponse.json(
        { error: capacityCheck.error, code: 'QUOTA_EXCEEDED' },
        { status: 403 }
      );
    }

    // 6. Construct Expected Storage Path (Do not trust client-supplied paths)
    const storagePath = buildStoragePath({
      ownerId: user.id,
      projectId,
      attachmentId,
      fileName: validation.sanitizedName,
    });

    // 7. Verify Object Exists in Supabase Storage
    const objectCheck = await verifyStorageObjectExists(supabase, storagePath);
    if (!objectCheck.exists) {
      return NextResponse.json(
        { error: 'Uploaded object was not found in storage. Upload must be completed before confirming.' },
        { status: 400 }
      );
    }

    // 8. Prevent Duplicate Confirmation / Replay Attacks
    const { data: existing } = await supabase
      .from('attachments')
      .select('id, storage_path')
      .or(`id.eq.${attachmentId},storage_path.eq.${storagePath}`)
      .maybeSingle();

    if (existing) {
      return NextResponse.json(
        { error: 'Attachment has already been confirmed' },
        { status: 409 }
      );
    }

    // 9. Insert Record into public.attachments
    const { data: newAttachment, error: insertError } = await supabase
      .from('attachments')
      .insert({
        id: attachmentId,
        owner_id: user.id,
        project_id: projectId,
        entity_type: entityType,
        entity_id: entityId || null,
        storage_path: storagePath,
        file_name: validation.sanitizedName,
        file_size: fileSize,
        mime_type: mimeType || 'application/octet-stream',
        uploaded_by_type: 'freelancer',
        uploaded_by_name: user.user_metadata?.full_name || '',
      })
      .select()
      .single();

    if (insertError || !newAttachment) {
      console.error('Error inserting attachment record:', insertError);
      return NextResponse.json(
        { error: 'Failed to record attachment in database' },
        { status: 500 }
      );
    }

    // 10. Return Confirmed Attachment Metadata
    return NextResponse.json({
      attachment: {
        id: newAttachment.id,
        projectId: newAttachment.project_id,
        entityType: newAttachment.entity_type,
        entityId: newAttachment.entity_id,
        fileName: newAttachment.file_name,
        fileSize: Number(newAttachment.file_size),
        mimeType: newAttachment.mime_type,
        uploadedByType: newAttachment.uploaded_by_type,
        uploadedByName: newAttachment.uploaded_by_name,
        createdAt: newAttachment.created_at,
      },
    });
  } catch (error: any) {
    console.error('Error confirming attachment:', error);
    return NextResponse.json(
      { error: error?.message || 'Internal server error confirming attachment' },
      { status: 500 }
    );
  }
}
