import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export async function GET(req: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get('projectId') || searchParams.get('project');
    const entityType = searchParams.get('entityType');

    // 1. Query attachments belonging to the authenticated freelancer
    let query = supabase
      .from('attachments')
      .select(`
        id,
        project_id,
        entity_type,
        entity_id,
        file_name,
        file_size,
        mime_type,
        uploaded_by_type,
        uploaded_by_name,
        created_at,
        projects (
          id,
          project_name,
          client_name
        )
      `)
      .eq('owner_id', user.id)
      .order('created_at', { ascending: false });

    if (projectId) {
      query = query.eq('project_id', projectId);
    }

    if (entityType) {
      query = query.eq('entity_type', entityType);
    }

    const { data: attachments, error: attachmentsError } = await query;

    if (attachmentsError) {
      console.error('Error fetching all attachments:', attachmentsError);
      return NextResponse.json(
        { error: 'Failed to fetch attachments' },
        { status: 500 }
      );
    }

    // 2. Format response cleanly
    const cleanedAttachments = (attachments || []).map((att: any) => {
      const proj = Array.isArray(att.projects) ? att.projects[0] : att.projects;
      return {
        id: att.id,
        projectId: att.project_id,
        projectName: proj?.project_name || 'Untitled Project',
        clientName: proj?.client_name || 'Client',
        entityType: att.entity_type,
        entityId: att.entity_id,
        fileName: att.file_name,
        fileSize: Number(att.file_size),
        mimeType: att.mime_type,
        uploadedByType: att.uploaded_by_type,
        uploadedByName: att.uploaded_by_name,
        createdAt: att.created_at,
      };
    });

    return NextResponse.json({ attachments: cleanedAttachments });
  } catch (error: any) {
    console.error('Error in GET /api/attachments:', error);
    return NextResponse.json(
      { error: error?.message || 'Internal server error' },
      { status: 500 }
    );
  }
}
