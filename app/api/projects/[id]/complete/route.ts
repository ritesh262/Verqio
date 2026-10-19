import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { resolveNotificationsForProject } from '@/lib/notifications/resolution';
import { dispatchActivityNotification } from '@/lib/notifications/engine';
import crypto from 'crypto';

export async function POST(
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

    // 1. Fetch project and verify ownership via RLS
    const { data: project, error: fetchErr } = await supabase
      .from('projects')
      .select('*')
      .eq('id', id)
      .eq('owner_id', user.id)
      .single();

    if (fetchErr || !project) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 });
    }

    // 2. Validate Lifecycle State:
    // Only allow completing when scope is approved & locked.
    // Explicitly reject draft, pending approval, and declined scopes.
    if (project.status === 'completed') {
      return NextResponse.json(
        { error: 'This project is already marked as completed.' },
        { status: 400 }
      );
    }

    const isScopeApproved =
      project.scope_status === 'scope_approved' || project.status === 'scope_approved';

    if (!isScopeApproved) {
      return NextResponse.json(
        {
          error:
            'Only projects with an approved and locked scope can be marked as complete. Draft, pending, or declined projects cannot be completed.',
          code: 'SCOPE_NOT_APPROVED',
        },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();

    // 3. Update project status and completion timestamp
    const { error: updateError } = await supabase
      .from('projects')
      .update({
        status: 'completed',
        completed_at: now,
        updated_at: now,
      })
      .eq('id', id)
      .eq('owner_id', user.id);

    if (updateError) {
      console.error('Failed to complete project:', updateError);
      return NextResponse.json(
        { error: updateError.message || 'Failed to mark project as complete' },
        { status: 500 }
      );
    }

    // 4. Record Activity Event for Audit Trail
    const eventId = crypto.randomUUID();
    await supabase.from('activity_events').insert({
      id: eventId,
      project_id: id,
      event_type: 'project_completed',
      actor_type: 'freelancer',
      actor_id: user.id,
      metadata: {
        completed_at: now,
        project_name: project.project_name,
        client_name: project.client_name,
        price: project.price,
        currency: project.currency,
      },
    });

    // Automatically resolve any outstanding notifications for this completed project
    await resolveNotificationsForProject(supabase, id, 'project_completed');

    // Asynchronously dispatch external notifications with failure isolation
    dispatchActivityNotification({
      eventId,
      projectId: id,
      eventType: 'project_completed',
      metadata: {
        completed_at: now,
        project_name: project.project_name,
        client_name: project.client_name,
        price: project.price,
        currency: project.currency,
      },
    }).catch((err) => {
      console.warn('[Project Complete] Notification dispatch failed non-blockingly:', err);
    });

    return NextResponse.json({
      success: true,
      completed_at: now,
      status: 'completed',
    });
  } catch (err: any) {
    console.error('Project completion error:', err);
    return NextResponse.json(
      { error: err.message || 'Internal server error' },
      { status: 500 }
    );
  }
}
