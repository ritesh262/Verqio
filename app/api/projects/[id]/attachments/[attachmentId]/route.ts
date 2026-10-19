import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { deleteStorageObject } from '@/lib/storage';

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; attachmentId: string }> }
) {
  try {
    const { id: projectId, attachmentId } = await params;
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

    // 2. Find Attachment
    const { data: attachment, error: attachmentError } = await supabase
      .from('attachments')
      .select('*')
      .eq('id', attachmentId)
      .eq('project_id', projectId)
      .eq('owner_id', user.id)
      .maybeSingle();

    if (attachmentError || !attachment) {
      return NextResponse.json({ error: 'Attachment not found' }, { status: 404 });
    }

    // 3. Delete Physical Storage Object
    const storageDeleteRes = await deleteStorageObject(supabase, attachment.storage_path);
    if (!storageDeleteRes.success) {
      console.warn('Storage deletion encountered issue:', storageDeleteRes.error);
      // We continue to attempt database deletion or log warning to avoid blocking DB cleanup
    }

    // 4. Delete Database Record
    const { error: dbDeleteError } = await supabase
      .from('attachments')
      .delete()
      .eq('id', attachmentId)
      .eq('owner_id', user.id);

    if (dbDeleteError) {
      console.error('Error deleting attachment record:', dbDeleteError);
      return NextResponse.json(
        { error: 'Failed to delete attachment record from database' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      id: attachmentId,
      message: 'Attachment deleted successfully',
    });
  } catch (error: any) {
    console.error('Error deleting attachment:', error);
    return NextResponse.json(
      { error: error?.message || 'Internal server error deleting attachment' },
      { status: 500 }
    );
  }
}
