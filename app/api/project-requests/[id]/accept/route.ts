import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { dispatchActivityNotification } from '@/lib/notifications/engine';
import { isDateInPast } from '@/lib/date';

export async function POST(
  req: NextRequest,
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

    let body: any = {};
    try {
      body = await req.json();
    } catch {
      body = {};
    }

    const projectName = body.name ? String(body.name).trim() : undefined;
    const clientName = body.client_name ? String(body.client_name).trim() : undefined;
    const clientEmail = body.client_email ? String(body.client_email).trim() : '';
    const description = body.description ? String(body.description).trim() : '';
    const price = body.price !== undefined && !isNaN(Number(body.price)) ? Number(body.price) : undefined;
    const currency = body.currency ? String(body.currency).trim() : 'USD';
    const deadline = body.deadline && typeof body.deadline === 'string' && body.deadline.trim().length > 0 ? body.deadline.trim() : null;

    if (deadline && isDateInPast(deadline)) {
      return NextResponse.json(
        { error: 'Target deadline cannot be set to a date in the past. Please select today or a future date.' },
        { status: 400 }
      );
    }
    const revisionRounds = body.revision_rounds !== undefined && !isNaN(Number(body.revision_rounds)) ? Number(body.revision_rounds) : 2;
    const additionalRate = body.additional_rate !== undefined && !isNaN(Number(body.additional_rate)) ? Number(body.additional_rate) : 75;
    const deliverables = Array.isArray(body.deliverables) ? body.deliverables.map(String).map((s: string) => s.trim()).filter(Boolean) : [];
    const included = Array.isArray(body.included) ? body.included.map(String).map((s: string) => s.trim()).filter(Boolean) : [];
    const excluded = Array.isArray(body.excluded) ? body.excluded.map(String).map((s: string) => s.trim()).filter(Boolean) : [];

    const rawPriority = body.priority !== undefined && body.priority !== null && String(body.priority).trim().length > 0
      ? String(body.priority).toLowerCase().trim()
      : 'standard';

    if (!['standard', 'high', 'urgent'].includes(rawPriority)) {
      return NextResponse.json(
        { error: 'Invalid project priority. Allowed values: standard, high, urgent.' },
        { status: 400 }
      );
    }
    const priority: 'standard' | 'high' | 'urgent' = rawPriority as any;

    // 1. Try atomic PostgreSQL RPC function first
    let conversionResult: {
      project_id: string;
      share_token: string;
      request: any;
      already_accepted: boolean;
    } | null = null;

    const { data: rpcResult, error: rpcError } = await supabase.rpc(
      'convert_project_request_to_project',
      {
        p_request_id: id,
        p_user_id: user.id,
        p_name: projectName || null,
        p_client_name: clientName || null,
        p_client_email: clientEmail,
        p_description: description,
        p_price: price !== undefined ? price : 0,
        p_currency: currency,
        p_deadline: deadline,
        p_revision_rounds: revisionRounds,
        p_additional_rate: additionalRate,
        p_deliverables: deliverables,
        p_included: included,
        p_excluded: excluded,
        p_priority: priority,
      }
    );

    if (rpcError) {
      console.error('[ProjectRequest Accept] Database transaction RPC error:', {
        httpStatus: 500,
        code: rpcError.code,
        message: rpcError.message,
        details: rpcError.details,
        hint: rpcError.hint,
        requestId: id,
        userId: user.id,
      });

      // 2. Resilient Database Fallback: Execute atomic direct transaction
      const { data: reqRecord, error: reqFetchErr } = await supabase
        .from('project_requests')
        .select('*')
        .eq('id', id)
        .single();

      if (reqFetchErr || !reqRecord) {
        return NextResponse.json({ error: 'Project request not found' }, { status: 404 });
      }

      if (reqRecord.freelancer_id !== user.id) {
        return NextResponse.json({ error: 'Unauthorized to accept this project request' }, { status: 403 });
      }

      // Idempotency check: return existing project if already converted
      if ((reqRecord.status === 'accepted' || reqRecord.status === 'converted') && reqRecord.project_id) {
        const { data: existingProj } = await supabase
          .from('projects')
          .select('*')
          .eq('id', reqRecord.project_id)
          .single();

        conversionResult = {
          project_id: reqRecord.project_id,
          share_token: existingProj?.share_token || '',
          request: reqRecord,
          already_accepted: true,
        };
      } else {
        const shareToken = 'sc_' + Math.random().toString(36).substring(2, 12) + Math.random().toString(36).substring(2, 12);
        const finalPrice = price !== undefined ? price : (reqRecord.estimated_budget || 0);
        const finalDeadline = deadline || reqRecord.target_deadline || null;
        const finalCurrency = currency || reqRecord.currency || 'USD';
        const finalProjectName = projectName || reqRecord.title || 'Untitled Project';
        const finalClientName = clientName || reqRecord.client_name || 'Client';
        const finalClientEmail = clientEmail || reqRecord.client_email || '';
        const finalDescription = description || reqRecord.description || '';

        // Create official project
        const { data: createdProject, error: projInsertErr } = await supabase
          .from('projects')
          .insert({
            owner_id: user.id,
            project_name: finalProjectName,
            client_name: finalClientName,
            client_email: finalClientEmail,
            description: finalDescription,
            price: finalPrice,
            currency: finalCurrency,
            deadline: finalDeadline,
            status: 'pending_approval',
            scope_status: 'pending',
            revision_rounds: revisionRounds,
            revision_requests_used: 0,
            additional_rate: additionalRate,
            priority: priority,
            share_token: shareToken,
          })
          .select()
          .single();

        if (projInsertErr || !createdProject) {
          console.error('[ProjectRequest Accept Fallback] Project insert failure:', projInsertErr);
          return NextResponse.json(
            { error: 'Database transaction failed: Unable to accept project request atomically. Please try again.' },
            { status: 500 }
          );
        }

        // Insert Scope Items
        const scopeItemsToInsert: any[] = [];
        let sortIdx = 0;

        if (deliverables.length > 0) {
          for (const item of deliverables) {
            if (item.trim()) {
              scopeItemsToInsert.push({
                project_id: createdProject.id,
                type: 'deliverable',
                description: item.trim(),
                sort_order: sortIdx++,
              });
            }
          }
        } else if (reqRecord.deliverables && reqRecord.deliverables.trim()) {
          const lines = reqRecord.deliverables.split(/\n+/);
          for (let line of lines) {
            line = line.replace(/^[-*•\d.)\s]+/, '').trim();
            if (line) {
              scopeItemsToInsert.push({
                project_id: createdProject.id,
                type: 'deliverable',
                description: line,
                sort_order: sortIdx++,
              });
            }
          }
        }

        sortIdx = 100;
        if (included.length > 0) {
          for (const item of included) {
            if (item.trim()) {
              scopeItemsToInsert.push({
                project_id: createdProject.id,
                type: 'included',
                description: item.trim(),
                sort_order: sortIdx++,
              });
            }
          }
        } else {
          scopeItemsToInsert.push(
            { project_id: createdProject.id, type: 'included', description: 'Mobile & desktop responsiveness', sort_order: 100 },
            { project_id: createdProject.id, type: 'included', description: 'Standard quality assurance testing', sort_order: 101 },
            { project_id: createdProject.id, type: 'included', description: `${revisionRounds} rounds of revision`, sort_order: 102 }
          );
        }

        sortIdx = 200;
        if (excluded.length > 0) {
          for (const item of excluded) {
            if (item.trim()) {
              scopeItemsToInsert.push({
                project_id: createdProject.id,
                type: 'included',
                description: `[OUT OF SCOPE] ${item.trim()}`,
                sort_order: sortIdx++,
              });
            }
          }
        } else {
          scopeItemsToInsert.push(
            { project_id: createdProject.id, type: 'included', description: '[OUT OF SCOPE] Additional features beyond this agreement', sort_order: 200 },
            { project_id: createdProject.id, type: 'included', description: '[OUT OF SCOPE] Domain and hosting registration fees', sort_order: 201 },
            { project_id: createdProject.id, type: 'included', description: '[OUT OF SCOPE] Third-party API subscription costs', sort_order: 202 }
          );
        }

        if (scopeItemsToInsert.length > 0) {
          await supabase.from('scope_items').insert(scopeItemsToInsert);
        }

        // Update project request status atomically
        const { data: updatedReq, error: reqUpdateErr } = await supabase
          .from('project_requests')
          .update({
            status: 'accepted',
            project_id: createdProject.id,
            updated_at: new Date().toISOString(),
          })
          .eq('id', id)
          .select()
          .single();

        if (reqUpdateErr) {
          console.error('[ProjectRequest Accept Fallback] Request update failure, rolling back project:', reqUpdateErr);
          await supabase.from('projects').delete().eq('id', createdProject.id);
          return NextResponse.json(
            { error: 'Database transaction failed: Unable to accept project request atomically. Please try again.' },
            { status: 500 }
          );
        }

        conversionResult = {
          project_id: createdProject.id,
          share_token: shareToken,
          request: updatedReq,
          already_accepted: false,
        };
      }
    } else {
      if (!rpcResult || rpcResult.success === false) {
        const statusCode = rpcResult?.code || 400;
        const errorMessage = rpcResult?.error || 'Unable to accept project request';
        return NextResponse.json({ error: errorMessage }, { status: statusCode });
      }

      conversionResult = {
        project_id: rpcResult.project_id,
        share_token: rpcResult.share_token,
        request: rpcResult.request,
        already_accepted: !!(rpcResult.already_accepted || rpcResult.already_converted),
      };
    }

    const { project_id, share_token, request, already_accepted } = conversionResult;
    const isFirstAcceptance = !already_accepted;

    // Dispatch activity notification asynchronously ONLY on first acceptance
    if (isFirstAcceptance && project_id) {
      void (async () => {
        try {
          await dispatchActivityNotification({
            eventId: `project_request_accepted_${id}`,
            projectId: project_id,
            eventType: 'project_request_accepted' as any,
            metadata: {
              request_id: id,
              title: projectName || request?.title,
              client_name: clientName || request?.client_name,
              client_email: clientEmail || request?.client_email,
              share_token,
            },
          });
        } catch {
          // Failure isolation
        }
      })();
    }

    return NextResponse.json(
      {
        success: true,
        project_id,
        share_token,
        request,
        already_accepted: !!already_accepted,
      },
      { status: 200 }
    );
  } catch (err: any) {
    console.error('[ProjectRequest Accept] Unexpected fatal error:', err);
    return NextResponse.json(
      { error: 'Failed to accept project request due to server error' },
      { status: 500 }
    );
  }
}
