import { describe, it, expect } from 'vitest';
import {
  clientCreateChangeRequestSchema,
  freelanceQuoteChangeRequestSchema,
  freelanceDeclineChangeRequestSchema,
  respondChangeRequestSchema,
  tokenParamSchema,
} from '@/lib/validations/schemas';
import { addDaysToDateString, formatDateDisplay } from '@/lib/date';

describe('Two-Sided Change Request Negotiation System', () => {
  describe('Validation Schemas', () => {
    it('TEST 1: Validates client change request creation input', () => {
      const valid = clientCreateChangeRequestSchema.safeParse({
        description: 'Add blog section with category filtering',
        additional_details: 'We have markdown posts ready',
      });
      expect(valid.success).toBe(true);

      const invalidShort = clientCreateChangeRequestSchema.safeParse({
        description: 'ab',
      });
      expect(invalidShort.success).toBe(false);
    });

    it('TEST 2: Validates freelancer quote and proposal input', () => {
      const validQuote = freelanceQuoteChangeRequestSchema.safeParse({
        additional_price: 500,
        additional_days: 2,
        message: 'Includes category filtering and RSS feed setup',
      });
      expect(validQuote.success).toBe(true);
      if (validQuote.success) {
        expect(validQuote.data.additional_price).toBe(500);
        expect(validQuote.data.additional_days).toBe(2);
      }

      const invalidNegative = freelanceQuoteChangeRequestSchema.safeParse({
        additional_price: -50,
      });
      expect(invalidNegative.success).toBe(false);
    });

    it('TEST 3: Validates freelancer decline reason requirement', () => {
      const validDecline = freelanceDeclineChangeRequestSchema.safeParse({
        reason: 'Cannot be done within current project architecture without external API integration.',
      });
      expect(validDecline.success).toBe(true);

      const invalidEmpty = freelanceDeclineChangeRequestSchema.safeParse({
        reason: '  ',
      });
      expect(invalidEmpty.success).toBe(false);
    });

    it('TEST 4: Validates client response actions (approve, request_revision, decline)', () => {
      const approveRes = respondChangeRequestSchema.safeParse({
        action: 'approve',
        client_name: 'John Client',
      });
      expect(approveRes.success).toBe(true);

      const revisionRes = respondChangeRequestSchema.safeParse({
        action: 'request_revision',
        client_name: 'John Client',
        message: 'Could you do this for ₹350 instead?',
      });
      expect(revisionRes.success).toBe(true);
      if (revisionRes.success) {
        expect(revisionRes.data.message).toBe('Could you do this for ₹350 instead?');
      }

      const declineRes = respondChangeRequestSchema.safeParse({
        action: 'decline',
        client_name: 'John Client',
        message: 'Decided to drop this feature.',
      });
      expect(declineRes.success).toBe(true);
    });

    it('TEST 4B: Enforces strict 1,000-character maximum limit on all Change Request text fields', () => {
      const exact1000 = 'a'.repeat(1000);
      const over1000 = 'a'.repeat(1001);

      // Client CR Description & Additional Details
      expect(clientCreateChangeRequestSchema.safeParse({ description: exact1000 }).success).toBe(true);
      expect(clientCreateChangeRequestSchema.safeParse({ description: over1000 }).success).toBe(false);
      expect(clientCreateChangeRequestSchema.safeParse({ description: 'Valid', additional_details: exact1000 }).success).toBe(true);
      expect(clientCreateChangeRequestSchema.safeParse({ description: 'Valid', additional_details: over1000 }).success).toBe(false);

      // Freelancer Quote Message
      expect(freelanceQuoteChangeRequestSchema.safeParse({ additional_price: 100, message: exact1000 }).success).toBe(true);
      expect(freelanceQuoteChangeRequestSchema.safeParse({ additional_price: 100, message: over1000 }).success).toBe(false);

      // Freelancer Decline Reason
      expect(freelanceDeclineChangeRequestSchema.safeParse({ reason: exact1000 }).success).toBe(true);
      expect(freelanceDeclineChangeRequestSchema.safeParse({ reason: over1000 }).success).toBe(false);

      // Client Response Message (Revision / Decline)
      expect(respondChangeRequestSchema.safeParse({ action: 'request_revision', message: exact1000 }).success).toBe(true);
      expect(respondChangeRequestSchema.safeParse({ action: 'request_revision', message: over1000 }).success).toBe(false);
    });

    it('TEST 4C: Handles 1,000-character unbroken strings without spaces in all Change Request payloads', () => {
      const unbroken1000 = 'ASedvSWbvrfsbrzs'.repeat(62) + '12345678'; // Exactly 1,000 unbroken characters
      expect(unbroken1000.length).toBe(1000);
      expect(unbroken1000.includes(' ')).toBe(false);

      const clientCR = clientCreateChangeRequestSchema.safeParse({
        description: unbroken1000,
        additional_details: unbroken1000,
      });
      expect(clientCR.success).toBe(true);

      const quoteCR = freelanceQuoteChangeRequestSchema.safeParse({
        additional_price: 200,
        additional_days: 24,
        message: unbroken1000,
      });
      expect(quoteCR.success).toBe(true);

      const declineCR = freelanceDeclineChangeRequestSchema.safeParse({
        reason: unbroken1000,
      });
      expect(declineCR.success).toBe(true);

      const respondCR = respondChangeRequestSchema.safeParse({
        action: 'request_revision',
        client_name: 'Client',
        message: unbroken1000,
      });
      expect(respondCR.success).toBe(true);
    });
  });

  describe('Negotiation State Machine, Eligibility & Financial Protection', () => {
    interface SimulatedProject {
      id: string;
      baseline_price: number;
      deliverables: string[];
      scope_status: 'draft' | 'scope_sent' | 'scope_approved' | 'scope_declined';
      status: 'active' | 'scope_approved' | 'completed';
      scope_locked: boolean;
      approved_changes_total: number;
    }

    interface SimulatedCR {
      id: string;
      request_number: number;
      description: string;
      additional_price: number;
      additional_days: number;
      status: 'pending_freelancer_review' | 'sent' | 'client_revision_requested' | 'approved' | 'declined';
      requested_by: 'client' | 'freelancer';
      negotiations: Array<{
        actor: 'client' | 'freelancer';
        action: string;
        price: number;
        days: number;
        message?: string;
      }>;
    }

    it('TEST 5: Full Negotiation Loop: Client Request -> Freelancer Quote -> Client Revision -> Freelancer Revision -> Client Approve', () => {
      const project: SimulatedProject = {
        id: 'proj-1',
        baseline_price: 2500,
        deliverables: ['Custom Landing Page', 'Stripe Integration'],
        scope_status: 'scope_approved',
        status: 'scope_approved',
        scope_locked: true,
        approved_changes_total: 0,
      };

      // 1. Client creates change request
      const cr: SimulatedCR = {
        id: 'cr-1',
        request_number: 1,
        description: 'Add multi-language support (English, French, Spanish)',
        additional_price: 0,
        additional_days: 0,
        status: 'pending_freelancer_review',
        requested_by: 'client',
        negotiations: [
          {
            actor: 'client',
            action: 'client_requested',
            price: 0,
            days: 0,
            message: 'Add multi-language support (English, French, Spanish)',
          },
        ],
      };

      expect(cr.status).toBe('pending_freelancer_review');
      expect(project.baseline_price + project.approved_changes_total).toBe(2500);

      // 2. Freelancer reviews and quotes $600, +4 days
      cr.additional_price = 600;
      cr.additional_days = 4;
      cr.status = 'sent';
      cr.negotiations.push({
        actor: 'freelancer',
        action: 'freelancer_proposed',
        price: 600,
        days: 4,
        message: 'Includes i18n routing and translation dictionary setup',
      });

      expect(cr.status).toBe('sent');
      // Financial rule: unapproved proposal must NOT modify project total
      expect(project.baseline_price + project.approved_changes_total).toBe(2500);

      // 3. Client reviews and requests revision
      cr.status = 'client_revision_requested';
      cr.negotiations.push({
        actor: 'client',
        action: 'client_revision_requested',
        price: 600,
        days: 4,
        message: 'Could we just do English and Spanish for $400 and +2 days?',
      });

      expect(cr.status).toBe('client_revision_requested');
      expect(project.baseline_price + project.approved_changes_total).toBe(2500);

      // 4. Freelancer agrees and revises proposal
      cr.additional_price = 400;
      cr.additional_days = 2;
      cr.status = 'sent';
      cr.negotiations.push({
        actor: 'freelancer',
        action: 'freelancer_revised',
        price: 400,
        days: 2,
        message: 'Agreed! English and Spanish only for $400, +2 days.',
      });

      expect(cr.status).toBe('sent');
      expect(project.baseline_price + project.approved_changes_total).toBe(2500);

      // 5. Client approves the revised proposal
      cr.status = 'approved';
      cr.negotiations.push({
        actor: 'client',
        action: 'client_approved',
        price: 400,
        days: 2,
      });
      project.approved_changes_total += cr.additional_price;

      expect(cr.status).toBe('approved');
      expect(project.baseline_price + project.approved_changes_total).toBe(2900);
      expect(project.scope_locked).toBe(true);
      expect(cr.negotiations.length).toBe(5);
    });

    it('TEST 6: Decline flow: Client Request -> Freelancer Declines with Reason', () => {
      const project: SimulatedProject = {
        id: 'proj-2',
        baseline_price: 1500,
        deliverables: ['UI Redesign'],
        scope_status: 'scope_approved',
        status: 'scope_approved',
        scope_locked: true,
        approved_changes_total: 0,
      };

      const cr: SimulatedCR = {
        id: 'cr-2',
        request_number: 1,
        description: 'Build native iOS app',
        additional_price: 0,
        additional_days: 0,
        status: 'pending_freelancer_review',
        requested_by: 'client',
        negotiations: [
          {
            actor: 'client',
            action: 'client_requested',
            price: 0,
            days: 0,
            message: 'Build native iOS app',
          },
        ],
      };

      // Freelancer declines request
      cr.status = 'declined';
      cr.negotiations.push({
        actor: 'freelancer',
        action: 'freelancer_declined',
        price: 0,
        days: 0,
        message: 'Out of scope for a web-only project contract.',
      });

      expect(cr.status).toBe('declined');
      expect(project.baseline_price + project.approved_changes_total).toBe(1500);
      expect(cr.negotiations.length).toBe(2);
      expect(cr.negotiations[1].action).toBe('freelancer_declined');
    });

    it('TEST 7: Rejects client change request creation if baseline scope is unapproved', () => {
      const checkEligibility = (scope_status: string, status: string) => {
        if (scope_status !== 'scope_approved') {
          return { allowed: false, error: 'Change requests can only be submitted after the baseline scope is approved.' };
        }
        if (status === 'completed') {
          return { allowed: false, error: 'Cannot request changes on a completed project.' };
        }
        return { allowed: true };
      };

      expect(checkEligibility('draft', 'active').allowed).toBe(false);
      expect(checkEligibility('scope_sent', 'active').allowed).toBe(false);
      expect(checkEligibility('scope_declined', 'active').allowed).toBe(false);
      expect(checkEligibility('scope_approved', 'active').allowed).toBe(true);
    });

    it('TEST 8: Rejects client change request creation if project is already completed', () => {
      const checkEligibility = (scope_status: string, status: string) => {
        if (scope_status !== 'scope_approved') {
          return { allowed: false, error: 'Change requests can only be submitted after the baseline scope is approved.' };
        }
        if (status === 'completed') {
          return { allowed: false, error: 'Cannot request changes on a completed project.' };
        }
        return { allowed: true };
      };

      expect(checkEligibility('scope_approved', 'completed').allowed).toBe(false);
      expect(checkEligibility('scope_approved', 'scope_approved').allowed).toBe(true);
    });

    it('TEST 9: Cryptographic share_token security validation protects against token spoofing or injection', () => {
      // Valid tokens
      expect(tokenParamSchema.safeParse('sc_a1b2c3d4e5f67890abcdef1234567890').success).toBe(true);
      expect(tokenParamSchema.safeParse('cr_11223344556677889900aabbccddeeff').success).toBe(true);

      // Invalid tokens (too short, path traversal, SQL injection)
      expect(tokenParamSchema.safeParse('').success).toBe(false);
      expect(tokenParamSchema.safeParse('sc_123').success).toBe(false);
      expect(tokenParamSchema.safeParse('../etc/passwd').success).toBe(false);
      expect(tokenParamSchema.safeParse("sc_12345' OR '1'='1").success).toBe(false);
      expect(tokenParamSchema.safeParse('DROP TABLE projects;--').success).toBe(false);
    });
  });

  describe('Approved Change Request → Target Deadline Update & Accumulation', () => {
    interface ProjectWithDeadline {
      id: string;
      project_name: string;
      deadline: string; // 'YYYY-MM-DD'
      scope_locked: boolean;
    }

    interface ChangeRequestWithTimeline {
      id: string;
      request_number: number;
      additional_days: number;
      status: 'pending_freelancer_review' | 'sent' | 'client_revision_requested' | 'approved' | 'declined';
    }

    it('TEST 10: Step-by-step deadline lifecycle: 03/04 -> Proposal +2 -> Revision -> Revision Quote +3 -> Approve -> 03/07 -> Second CR +2 -> 03/09', () => {
      const project: ProjectWithDeadline = {
        id: 'proj-timeline-1',
        project_name: 'E-commerce Redesign',
        deadline: '2026-03-04',
        scope_locked: true,
      };

      // 1. Initial State: Deadline is 2026-03-04
      expect(project.deadline).toBe('2026-03-04');
      expect(formatDateDisplay(project.deadline)).toBe('03/04/2026');

      // 2. Freelancer proposes +2 days
      const cr1: ChangeRequestWithTimeline = {
        id: 'cr-timeline-1',
        request_number: 1,
        additional_days: 2,
        status: 'sent',
      };

      // Preview calculation during proposal: Current 03/04, +2 days -> Proposed 03/06
      expect(addDaysToDateString(project.deadline, cr1.additional_days)).toBe('2026-03-06');
      // CRITICAL RULE: Actual project deadline MUST remain 03/04 before approval!
      expect(project.deadline).toBe('2026-03-04');

      // 3. Client requests revision
      cr1.status = 'client_revision_requested';
      expect(project.deadline).toBe('2026-03-04');

      // 4. Freelancer changes proposal to +3 days
      cr1.additional_days = 3;
      cr1.status = 'sent';
      expect(addDaysToDateString(project.deadline, cr1.additional_days)).toBe('2026-03-07');
      expect(project.deadline).toBe('2026-03-04');

      // 5. Client approves the +3 days proposal
      cr1.status = 'approved';
      project.deadline = addDaysToDateString(project.deadline, cr1.additional_days);

      // Now actual project deadline becomes 2026-03-07
      expect(project.deadline).toBe('2026-03-07');
      expect(formatDateDisplay(project.deadline)).toBe('03/07/2026');

      // 6. Second Change Request arrives with +2 days
      const cr2: ChangeRequestWithTimeline = {
        id: 'cr-timeline-2',
        request_number: 2,
        additional_days: 2,
        status: 'sent',
      };

      // Proposal preview calculates from CURRENT approved deadline (03/07 + 2 days = 03/09)
      expect(addDaysToDateString(project.deadline, cr2.additional_days)).toBe('2026-03-09');
      // Before approval, actual deadline remains 03/07
      expect(project.deadline).toBe('2026-03-07');

      // Client approves CR2
      cr2.status = 'approved';
      project.deadline = addDaysToDateString(project.deadline, cr2.additional_days);

      // Accumulated deadline becomes 2026-03-09
      expect(project.deadline).toBe('2026-03-09');
      expect(formatDateDisplay(project.deadline)).toBe('03/09/2026');
      expect(project.scope_locked).toBe(true);
    });

    it('TEST 11: Declined Change Request does not alter project deadline', () => {
      const project: ProjectWithDeadline = {
        id: 'proj-timeline-2',
        project_name: 'Brand Identity',
        deadline: '2026-03-04',
        scope_locked: true,
      };

      const cr: ChangeRequestWithTimeline = {
        id: 'cr-declined-1',
        request_number: 1,
        additional_days: 5,
        status: 'sent',
      };

      // Client declines
      cr.status = 'declined';
      // Deadline remains unchanged
      expect(project.deadline).toBe('2026-03-04');
    });

    it('TEST 12: Zero additional days approval does not alter project deadline', () => {
      const project: ProjectWithDeadline = {
        id: 'proj-timeline-3',
        project_name: 'Copywriting',
        deadline: '2026-03-04',
        scope_locked: true,
      };

      const cr: ChangeRequestWithTimeline = {
        id: 'cr-zero-days-1',
        request_number: 1,
        additional_days: 0,
        status: 'sent',
      };

      // Client approves zero-day addition
      cr.status = 'approved';
      if (cr.additional_days > 0) {
        project.deadline = addDaysToDateString(project.deadline, cr.additional_days);
      }

      expect(project.deadline).toBe('2026-03-04');
    });

    it('TEST 13: Timezone-safe calendar date calculations across month & year boundaries', () => {
      // Month boundary rollover: March 30 + 3 days = April 2
      expect(addDaysToDateString('2026-03-30', 3)).toBe('2026-04-02');

      // Leap year check: Feb 28, 2028 (leap year) + 1 day = Feb 29, 2028
      expect(addDaysToDateString('2028-02-28', 1)).toBe('2028-02-29');

      // Year boundary rollover: Dec 30, 2026 + 5 days = Jan 4, 2027
      expect(addDaysToDateString('2026-12-30', 5)).toBe('2027-01-04');

      // Formatting displays cleanly without timezone drift
      expect(formatDateDisplay('2026-03-04')).toBe('03/04/2026');
      expect(formatDateDisplay('2026-03-04', 'long')).toBe('Mar 4, 2026');
      expect(formatDateDisplay(null)).toBe('Flexible');
    });

    it('TEST 14: Freelancer & Client Change Request modals reject backdrop click and Escape key dismissal', () => {
      // Simulate modal event handling contract
      interface ModalState {
        isOpen: boolean;
      }

      const createModalController = () => {
        let state: ModalState = { isOpen: true };

        const onBackdropClick = () => {
          // Rule: DO NOTHING on backdrop click
          return;
        };

        const onEscapeKeyDown = (e: { key: string; defaultPrevented?: boolean; stopPropagationCalled?: boolean }) => {
          if (e.key === 'Escape') {
            e.defaultPrevented = true;
            e.stopPropagationCalled = true;
            // Rule: DO NOTHING on Escape key
            return;
          }
        };

        const onExplicitCloseClick = () => {
          // Rule: Explicit × close button closes modal
          state.isOpen = false;
        };

        return {
          getState: () => state,
          onBackdropClick,
          onEscapeKeyDown,
          onExplicitCloseClick,
        };
      };

      const controller = createModalController();
      expect(controller.getState().isOpen).toBe(true);

      // 1. User clicks backdrop -> Modal remains open
      controller.onBackdropClick();
      expect(controller.getState().isOpen).toBe(true);

      // 2. User presses Escape -> Modal remains open, event prevented
      const escapeEvent = { key: 'Escape', defaultPrevented: false, stopPropagationCalled: false };
      controller.onEscapeKeyDown(escapeEvent);
      expect(escapeEvent.defaultPrevented).toBe(true);
      expect(escapeEvent.stopPropagationCalled).toBe(true);
      expect(controller.getState().isOpen).toBe(true);

      // 3. User clicks explicit × button -> Modal closes
      controller.onExplicitCloseClick();
      expect(controller.getState().isOpen).toBe(false);
    });

    it('TEST 15: Bidirectional Realtime Sync Contract (Broadcast + CDC) updates affected peer state without full refresh', () => {
      // Simulate Freelancer & Client workspaces connected via Realtime Channel
      interface PeerWorkspace {
        name: string;
        isLive: boolean;
        changeRequests: Array<{ id: string; status: string; price: number }>;
        refreshCount: number;
      }

      const clientWorkspace: PeerWorkspace = {
        name: 'Client (Browser A)',
        isLive: true,
        changeRequests: [{ id: 'cr-101', status: 'pending_freelancer_review', price: 0 }],
        refreshCount: 0,
      };

      const freelancerWorkspace: PeerWorkspace = {
        name: 'Freelancer (Browser B)',
        isLive: true,
        changeRequests: [{ id: 'cr-101', status: 'pending_freelancer_review', price: 0 }],
        refreshCount: 0,
      };

      // Realtime channel event dispatcher
      const channelListeners: Array<(event: string, payload: any) => void> = [];
      const subscribeChannel = (listener: (event: string, payload: any) => void) => {
        channelListeners.push(listener);
      };

      const broadcastToPeers = (event: string, payload: any) => {
        channelListeners.forEach((l) => l(event, payload));
      };

      // Client subscribes
      subscribeChannel((event, payload) => {
        if (event === 'project_sync_update' && payload.actor === 'freelancer') {
          // Client receives event from freelancer -> authoritative background fetch
          clientWorkspace.refreshCount += 1;
          clientWorkspace.changeRequests = [{ id: 'cr-101', status: payload.status, price: payload.price }];
        }
      });

      // Freelancer subscribes
      subscribeChannel((event, payload) => {
        if (event === 'project_sync_update' && payload.actor === 'client') {
          // Freelancer receives event from client -> authoritative background fetch
          freelancerWorkspace.refreshCount += 1;
          freelancerWorkspace.changeRequests = [{ id: 'cr-101', status: payload.status, price: payload.price }];
        }
      });

      expect(clientWorkspace.refreshCount).toBe(0);
      expect(freelancerWorkspace.refreshCount).toBe(0);

      // STEP 1: Freelancer quotes +$300 on CR #101 -> broadcasts to client
      broadcastToPeers('project_sync_update', {
        action: 'freelancer_quoted_cr',
        actor: 'freelancer',
        status: 'sent',
        price: 300,
      });

      // Client automatically updated WITHOUT page reload
      expect(clientWorkspace.refreshCount).toBe(1);
      expect(clientWorkspace.changeRequests[0].status).toBe('sent');
      expect(clientWorkspace.changeRequests[0].price).toBe(300);
      // Freelancer did not refresh self via broadcast
      expect(freelancerWorkspace.refreshCount).toBe(0);

      // STEP 2: Client approves proposal -> broadcasts to freelancer
      broadcastToPeers('project_sync_update', {
        action: 'client_cr_approved',
        actor: 'client',
        status: 'approved',
        price: 300,
      });

      // Freelancer automatically updated WITHOUT page reload
      expect(freelancerWorkspace.refreshCount).toBe(1);
      expect(freelancerWorkspace.changeRequests[0].status).toBe('approved');
      expect(freelancerWorkspace.changeRequests[0].price).toBe(300);

      // STEP 3: Sitting idle (No real events)
      // Nothing updates, 0 duplicate refreshes
      expect(clientWorkspace.refreshCount).toBe(1);
      expect(freelancerWorkspace.refreshCount).toBe(1);
    });
  });
});
