# InScope UI Reconstruction Plan (UI-Only)

## Executive Summary
This document defines the architectural audit and phased implementation roadmap for the complete UI/presentation layer reconstruction of **InScope**. 

All backend logic, Supabase database schemas, RPCs, API endpoints, authentication flows, realtime sync listeners, price calculations, deadline formulas, dedicated `scope_viewed_at` telemetry, and 1,000-character constraints are **locked and immutable**. This plan focuses exclusively on delivering a world-class, premium SaaS presentation layer with strict, leak-proof isolation between Desktop and Mobile experiences.

---

## 1. Architectural Audit

### 1.1 Screen & Route Inventory

| Route / Screen | User Role | Description & Key UI Elements |
|---|---|---|
| `/` | Public | Marketing landing page: Hero, interactive scope comparison demo, 3-step value proposition, pricing tiers with monthly/annual billing toggle, FAQ accordion, footer CTA. |
| `/login`, `/signup`, `/forgot-password`, `/update-password` | Public / Auth | Authentication flows: Centered auth cards, field validation states, password toggles, action buttons, redirect handling. |
| `/dashboard` | Freelancer | Main dashboard: Top action bar (New Project, Try Demo, Refresh), active project cards grid, project status badges, completion filter link, empty state illustration. |
| `/projects/[id]` | Freelancer | Project Command Center: Header with live indicator, metadata row with dedicated Scope Viewed Status, horizontal utility and action toolbars, 4 workspace tabs (Overview, Scope, Changes, Activity), overview stat cards, revision rounds summary, active change requests list, activity event feed, modal triggers. |
| `/projects/completed` | Freelancer | Archive view: Filtered list of finalized projects with completed timestamps and total values. |
| `/settings`, `/billing`, `/account` | Freelancer | Account administration: Profile info, currency preference selector, Stripe customer portal integration, subscription tier usage indicators. |
| `/scope/[token]` | Client | Public Client Scope Workspace: Header with project parties and live sync indicator, 3 segmented tabs (Scope, Change Requests, Activity), locked baseline scope terms grid, deliverables list, included/excluded comparison cards, legal acknowledgment, prominent Approve Scope & Decline Scope actions. |
| `/change-request/[token]` | Client | Standalone Change Request Approval Page: Header with CR number and status pill, requested change description box, cost & timeline impact strip, baseline vs. new total breakdown table, Approve / Request Revision / Decline actions, expandable negotiation history. |

---

### 1.2 Component & Business Logic Preservation Matrix

The following components encapsulate business logic that **MUST be strictly preserved** without alteration during the visual rebuild:

| Component | Embedded Business Logic to Preserve |
|---|---|
| `app/(dashboard)/projects/[id]/page.tsx` | Supabase realtime subscription (`project:sync:[id]`), `fetchProject` data hydration, `handleSyncSuccess` broadcaster, PDF export handler (`/api/projects/[id]/pdf`), delete project flow, mark complete flow, `formatViewedDate` logic for `scope_viewed_at`. |
| `app/scope/[token]/page.tsx` | Realtime channel sync (`project:sync:[id]` & `scope:sync:[token]`), side-effect-free data fetching (no activity spamming), approval modal submission, decline modal feedback update. |
| `app/change-request/[token]/page.tsx` | Realtime sync broadcast on decision, respond API call (`/api/public/change-request/[token]/respond`), timeline impact date calculation via `addDaysToDateString` and `formatDateDisplay`. |
| `components/CreateChangeRequestModal.tsx` | Strict `maxLength={1000}` limit, live `0 / 1,000` counter, price & days validation, POST to `/api/projects/[id]/change-requests`. |
| `components/FreelanceQuoteCRModal.tsx` & `FreelanceDeclineCRModal.tsx` | Quoting and declining API calls, 1,000-character limits, live counters, error toast handling. |
| `components/client-workspace/ClientRevisionModal.tsx` & `ClientCreateCRModal.tsx` | Negotiation counter-offer submission, 1,000-character limit counter, realtime broadcast trigger. |
| `components/DeclineScopeModal.tsx` & `ApproveScopeModal.tsx` | Client name/email capture, scope decline reason submission, 1,000-character counter. |
| `components/ToastContext.tsx` & `CurrencySelector.tsx` | Global toast dispatching, multi-currency formatting via `SUPPORTED_CURRENCIES`. |

---

### 1.3 Desktop vs. Mobile Layout Specifications

```
+-----------------------------------------------------------------------------------+
| DESKTOP ARCHITECTURE (≥ 1024px)                                                   |
| - Max Container Width: 1120px (Centered, generous 32px-40px padding)              |
| - Header: Horizontal layout with breadcrumbs on left, utilities on right          |
| - Overview Stats: 4-column balanced grid (Original, Changes, Total, Deadline)     |
| - Client Scope Terms: 3-column balanced cards (Agreed Price, Deadline, Revisions) |
| - Scope Boundaries: 2-column side-by-side grid (Included vs. Excluded)            |
| - Actions Toolbar: Horizontal flex bar with utility group (left) & primary (right)|
+-----------------------------------------------------------------------------------+

+-----------------------------------------------------------------------------------+
| MOBILE ARCHITECTURE (320px – 768px)                                               |
| - Screen-Optimized Container (16px horizontal padding, 0 horizontal scroll)      |
| - Header: Vertical stacked hierarchy with prominent status badge & back link     |
| - Overview Stats: Structured 3-row metric card with icon + label + value rows     |
| - Client Scope Terms: Full-width stacked cards with clear visual contrast         |
| - Scope Boundaries: Single-column vertically stacked cards (Included then Excluded)|
| - Actions: Full-width stacked touch targets (min-height 44px - 48px)             |
| - Navigation: Sticky mobile bottom navigation bar or compact full-width tabs      |
| - Modals: Bottom-sheet style or full-viewport scrollable dialog with fixed footer |
+-----------------------------------------------------------------------------------+
```

---

### 1.4 CSS Isolation & Leak Prevention Strategy

#### The Root Cause of Prior Regressions
In previous passes, utility classes such as `.desktop-only { display: block !important; }` globally overrode native CSS flex and grid declarations (e.g., overriding `.overview-cards-grid`'s `display: grid` and `.pd-meta-sub`'s `display: flex`), causing horizontal desktop components to collapse into vertical blocks.

#### Strict Isolation Rules for the Rebuild
1. **Zero Global `!important` on Display Utilities**: Never apply `display: block !important` to generic selectors.
2. **Container Queries / Explicit Breakpoint Encapsulation**:
   - Desktop styles exist in base rules or `@media (min-width: 769px)`.
   - Mobile adaptations are strictly enclosed within `@media (max-width: 768px)`, `@media (max-width: 480px)`, and `@media (max-width: 360px)`.
3. **Dedicated Mobile Subcomponents (Where Appropriate)**:
   - For components whose DOM hierarchy fundamentally diverges (e.g., Desktop 4-stat cards vs. Mobile 3-row metric card), keep both clearly separated in JSX and toggle their visibility via display classes that preserve intrinsic display modes (e.g., `.desktop-grid` vs. `.mobile-stack`).
4. **Universal Word & Overflow Containment**:
   - All user-generated text containers must enforce `overflow-wrap: anywhere; word-break: break-word; min-width: 0; max-width: 100%;` to prevent single long words or URLs from stretching cards.

---

## 2. Rebuild Phases & Verification Plan

### Phase 1: CSS Foundation & Design System Tokens
- **Scope**: Reorganize `app/globals.css` with clean CSS custom properties:
  - Backgrounds: Deep sleek neutrals (`--bg-canvas: #0F172A`, `--bg-card: #1E293B`, `--bg-subtle: #334155`).
  - Text & Accents: High-contrast typography (`--text-primary: #F8FAFC`, `--text-secondary: #94A3B8`, `--accent: #10B981`, `--accent-hover: #059669`).
  - Borders & Shadows: Subtle translucent borders (`rgba(255, 255, 255, 0.08)`) and elevation shadows.
  - Sizing Tokens: Standardized radius (`--radius-sm: 6px`, `--radius-md: 10px`, `--radius-lg: 16px`, `--radius-pill: 9999px`).
- **Safety Gate**: Rebuild CSS foundation without touching JSX. Verify desktop baseline renders identically with zero layout shifts.

### Phase 2: Navigation & Header Components
- **Scope**:
  - `components/Header.tsx`: Desktop navbar with logo, nav links, auth buttons; mobile slide-out/responsive nav.
  - `components/client-workspace/WorkspaceHeader.tsx`: Project status, live indicator, and party identity.
- **Verification**: Test breakpoints at 1440px, 1024px, 768px, 390px, 320px.

### Phase 3: Freelancer Dashboard & Project Overview
- **Scope**:
  - `app/(dashboard)/dashboard/page.tsx` & `components/ProjectCard.tsx`.
  - `app/(dashboard)/projects/[id]/page.tsx` (Overview Tab):
    - Desktop: 4-column overview stats grid, horizontal action toolbar, metadata row with Scope Viewed indicator.
    - Mobile: Structured info card stack, 3-row metric card, 2×2 utility button grid, full-width primary CTA.
- **Verification**: Verify desktop 4-column layout remains intact. Verify mobile stacks cleanly with 0 horizontal overflow.

### Phase 4: Client Workspace & Scope View
- **Scope**:
  - `app/scope/[token]/page.tsx` & `components/client-workspace/ScopeTabContent.tsx`.
  - Desktop: 3-column terms grid, 2-column Included/Excluded comparison, side-by-side Approve/Decline actions.
  - Mobile: Document review callout, structured project terms card, distinct Included/Excluded cards, full-width action buttons.
- **Verification**: Test scope approval flow, scope decline flow, and real-time synchronization between client and freelancer.

### Phase 5: Change Requests & Negotiation Flow
- **Scope**:
  - `components/client-workspace/ChangeRequestsTabContent.tsx` & `app/change-request/[token]/page.tsx`.
  - Desktop: Compact proposal callout, price breakdown table, action toolbar.
  - Mobile: Impact stats card (`+Price` / `+Days`), before/after deadline flow, stacked action buttons.
  - Expandable negotiation history with clean timeline nodes.
- **Verification**: Verify counter-offers, quoting, and 1,000-character live counter on both desktop and mobile.

### Phase 6: Modals Overhaul
- **Scope**:
  - `CreateProjectModal.tsx`, `CreateChangeRequestModal.tsx`, `ReviseScopeModal.tsx`, `CompleteProjectModal.tsx`, `ApproveScopeModal.tsx`, `DeclineScopeModal.tsx`, `FreelanceQuoteCRModal.tsx`, `FreelanceDeclineCRModal.tsx`, `ClientRevisionModal.tsx`.
  - Center-modal on desktop; bottom-sheet/full-screen scrollable dialog on mobile.
  - Live `0 / 1,000` character limit indicators with strict enforcement.
- **Verification**: Verify keyboard trap (Esc close behavior where allowed, backdrop click isolation, form submission without double-submit).

### Phase 7: Marketing Landing Page & Auth Screens
- **Scope**:
  - `app/page.tsx`: Hero section, interactive demo card, pricing calculator with billing toggle, FAQ accordion.
  - `app/(auth)/*`: Login, Signup, Password reset cards.
- **Verification**: Automated test suite (`npm test`) passing 56/56 tests + `npm run build` compiling 0 errors.

---

## 3. Mandatory Invariance Checklist

Before declaring any phase complete, the following checklist must be satisfied:

- [ ] **Desktop Layout Invariance**: Desktop viewport (≥1024px) retains full horizontal grids, side-by-side toolbars, and uncollapsed metadata rows.
- [ ] **No Telemetry Spam**: Document viewing updates `projects.scope_viewed_at` silently without generating `activity_events` spam.
- [ ] **Realtime Synchronization**: Realtime sync broadcasts operate instantly without polling (`setInterval`/`setTimeout`).
- [ ] **Strict Character Capping**: All long-text fields enforce `1,000` characters max with live counting.
- [ ] **Zero Horizontal Scroll**: Viewports at 320px, 375px, 390px, 430px, 768px, 1024px, and 1440px have 0 overflow-x blowout.
- [ ] **Build & Test Green**: `npm test` passes all 56 tests and `npm run build` succeeds with code 0.
