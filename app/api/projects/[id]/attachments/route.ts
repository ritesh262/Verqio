import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export async function GET(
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

    // 2. Parse Query Filters
    const searchParams = req.nextUrl.searchParams;
    const entityType = searchParams.get('entityType') || searchParams.get('entity_type');
    const entityId = searchParams.get('entityId') || searchParams.get('entity_id');

    // 3. Query Attachments
    let query = supabase
      .from('attachments')
      .select('*')
      .eq('project_id', projectId)
      .eq('owner_id', user.id)
      .order('created_at', { ascending: false });

    if (entityType) {
      query = query.eq('entity_type', entityType);
    }

    if (entityId) {
      query = query.eq('entity_id', entityId);
    }

    const { data: attachments, error: attachmentsError } = await query;

    if (attachmentsError) {
      console.error('Error fetching project attachments:', attachmentsError);
      return NextResponse.json(
        { error: 'Failed to fetch attachments' },
        { status: 500 }
      );
    }

    // 4. Return Clean Metadata
    const cleanedAttachments = (attachments || []).map((att) => ({
      id: att.id,
      projectId: att.project_id,
      entityType: att.entity_type,
      entityId: att.entity_id,
      fileName: att.file_name,
      fileSize: Number(att.file_size),
      mimeType: att.mime_type,
      uploadedByType: att.uploaded_by_type,
      uploadedByName: att.uploaded_by_name,
      createdAt: att.created_at,
    }));

    return NextResponse.json({ attachments: cleanedAttachments });
  } catch (error: any) {
    console.error('Error in attachments list API:', error);
    return NextResponse.json(
      { error: error?.message || 'Internal server error fetching attachments' },
      { status: 500 }
    );
  }
}
