import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { generateScopePDF } from '@/lib/pdf/generator';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // 1. Fetch project data
    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('*')
      .eq('id', id)
      .single();

    if (projectError || !project) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 });
    }

    // 2. Fetch Freelancer Profile
    const { data: profile } = await supabase
      .from('profiles')
      .select('full_name, email')
      .eq('id', project.owner_id)
      .single();

    // 3. Fetch Deliverables & Included
    const { data: scopeItems } = await supabase
      .from('scope_items')
      .select('*')
      .eq('project_id', id)
      .order('sort_order', { ascending: true });

    const deliverables = (scopeItems || [])
      .filter((i) => i.type === 'deliverable')
      .map((i) => i.description);

    const included = (scopeItems || [])
      .filter((i) => i.type === 'included')
      .map((i) => i.description);

    // 4. Fetch Exclusions
    const { data: scopeExclusions } = await supabase
      .from('scope_exclusions')
      .select('*')
      .eq('project_id', id)
      .order('sort_order', { ascending: true });

    const excluded = (scopeExclusions || []).map((e) => e.description);

    // 5. Fetch Change Requests
    const { data: changeRequests } = await supabase
      .from('change_requests')
      .select('*')
      .eq('project_id', id)
      .order('request_number', { ascending: true });

    const approvedSum = (changeRequests || [])
      .filter((cr) => cr.status === 'approved')
      .reduce((sum, cr) => sum + Number(cr.additional_price || 0), 0);

    // Generate PDF
    const pdfBuffer = generateScopePDF({
      projectName: project.project_name,
      clientName: project.client_name,
      clientEmail: project.client_email,
      freelancerName: profile?.full_name || 'Freelancer',
      freelancerEmail: profile?.email,
      currency: project.currency,
      price: Number(project.price),
      totalValue: Number(project.price) + approvedSum,
      deadline: project.deadline,
      revisionRounds: project.revision_rounds,
      additionalRate: Number(project.additional_rate),
      scopeStatus: project.scope_status,
      approvedAt: project.approved_at,
      approvedByName: project.approved_by_name,
      deliverables,
      included,
      excluded,
      changeRequests: (changeRequests || []).map((cr) => ({
        requestNumber: cr.request_number,
        title: cr.title,
        description: cr.description,
        additionalPrice: Number(cr.additional_price),
        additionalDays: cr.additional_days,
        status: cr.status,
        approvedAt: cr.approved_at,
      })),
    });

    const safeFileName = project.project_name.replace(/[^a-zA-Z0-9_-]/g, '_');

    return new Response(pdfBuffer as any, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${safeFileName}_Scope.pdf"`,
      },
    });
  } catch (err: any) {
    console.error('PDF generation error:', err);
    return NextResponse.json({ error: 'Failed to generate PDF' }, { status: 500 });
  }
}
