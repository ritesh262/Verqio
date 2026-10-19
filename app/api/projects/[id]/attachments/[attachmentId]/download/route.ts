import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { getFreelancerSignedDownloadUrl } from '@/lib/storage';

export async function GET(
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

    // 2. Find Attachment Belonging to this Project and User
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

    // 3. Generate Signed Download URL (300-second TTL for Freelancer)
    const { signedUrl, error: signedUrlError } = await getFreelancerSignedDownloadUrl(
      supabase,
      attachment.storage_path
    );

    if (signedUrlError || !signedUrl) {
      return NextResponse.json(
        { error: signedUrlError || 'Failed to generate download URL' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      signedUrl,
      fileName: attachment.file_name,
      fileSize: Number(attachment.file_size),
      mimeType: attachment.mime_type,
      expiresIn: 300,
    });
  } catch (error: any) {
    console.error('Error generating download URL:', error);
    return NextResponse.json(
      { error: error?.message || 'Internal server error generating download URL' },
      { status: 500 }
    );
  }
}
