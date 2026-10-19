# UI Architecture Reset Plan: Presentation Layer Isolation & Rebuild

## 1. Executive Summary & Core Invariants

This document defines the complete architectural plan for rebuilding the InScope presentation layer into isolated, namespaced component systems while locking all existing backend and business logic.

### Non-Negotiable Hard Requirements
1. **Behavioral Invariance**: Existing functionality must remain behaviorally identical. Do NOT modify:
   - Event handlers & callbacks
   - API contracts & route handlers
   - Supabase database schema, queries, mutations, and RPCs
   - Realtime subscriptions (`broadcastSync`, `REALTIME_SYNC_EVENT`, channel listeners)
   - Routing & Next.js page conventions
   - Authentication & session lifecycle
   - Permissions & RLS policies
   - Pricing & timeline calculations
   - Scope locking mechanics & `scope_viewed_at` timestamps
   - Change request negotiation & quote workflows
   - PDF export formatting logic
   - Stripe billing & customer portal integration
   - 1,000-character caps & field validation
2. **Explicit Presentation / Data Separation**: Business logic remains strictly in controller pages/hooks (`page.tsx` containers). New UI components are pure presentation: they receive strongly typed props and trigger callback functions without re-implementing business rules.
3. **Zero Legacy CSS Patching**: No more patching old global CSS selectors (`.card`, `.btn`, `.header`, `.title`). Rebuilt components will strictly use their isolated CSS namespaces.
4. **No Premature Deletion**: Old UI implementations remain safe in `.backup_working_baseline` and intact until their replacement passes both automated and visual QA.
5. **Intentional Dual Responsive Composition**: Desktop and mobile are explicitly designed as dedicated compositions. Mobile is never a naive vertical squashing of desktop.
6. **Strict Viewport Matrix**: Every rebuilt screen must be verified at:
   - `320px` (Ultra-compact mobile)
   - `375px` (Compact mobile / iPhone SE)
   - `390px` (Standard mobile / iPhone 14/15/16)
   - `430px` (Large mobile / iPhone Pro Max)
   - `768px` (Tablet)
   - `1024px` (Small desktop / iPad Pro landscape)
   - `1280px` (Standard desktop)
   - `1440px+` (Wide desktop)
7. **Zero Layout Flaws**:
   - Zero horizontal overflow (`overflow-x: hidden` on viewport root, container widths capped at 100%).
   - Zero text collisions (e.g. `$1,500Fixed Scope Agreement` or `Revision Rounds2 rounds included`).
   - Zero text clipping or character truncation (no `text-overflow: ellipsis` on navigation tabs).
   - Zero unstyled/browser-default controls.
   - Zero invisible or low-contrast text.
   - Zero content obscured by sticky/fixed elements.
   - Minimum **44px touch target height/width** for all interactive elements on mobile.
8. **Visual QA Gate**: Automated unit tests (`vitest`) and production compilation (`next build`) are necessary prerequisites, but approval requires visual inspection at all 8 breakpoints.

---

## 2. Business Logic vs. Presentation Layer Boundaries

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                 DATA & BUSINESS LOGIC LAYER (CONTROLLERS)                   │
│                                                                             │
│  app/(dashboard)/projects/[id]/page.tsx   app/scope/[token]/page.tsx        │
│  app/change-request/[token]/page.tsx      app/(dashboard)/dashboard/page.tsx│
│                                                                             │
│  • Manages React state, fetch lifecycle, and error handling                 │
│  • Manages Supabase Realtime Channels (channelRef, broadcastSync)           │
│  • Dispatches API calls (/api/projects, /api/public/scope, etc.)            │
│  • Formats currency & dates using utility libraries                         │
│  • Enforces 1,000-character caps and business validation                    │
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       │ Pure Props & Callbacks
┌──────────────────────────────────────▼──────────────────────────────────────┐
│                    ISOLATED PRESENTATION LAYER                              │
│                                                                             │
│  ┌─────────────────────────┐ ┌──────────────────────┐ ┌──────────────────┐  │
│  │ SHARED DESIGN SYSTEM    │ │ FREELANCER UI        │ │ CLIENT WORKSPACE │  │
│  │ Namespace: .ds-*        │ │ Namespace: .fl-*     │ │ Namespace: .cl-* │  │
│  │ File: design-system.css │ │ File: freelancer.css │ │ File: client.css │  │
│  └─────────────────────────┘ └──────────────────────┘ └──────────────────┘  │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Strict Namespacing & Component Specifications

### A. Shared Design System Primitives (`components/ui/*`)
*Namespace: `.ds-*` | Styles: `app/design-system.css`*

1. **`Button` (`.ds-btn`)**:
   - Variants: `.ds-btn-primary` (solid emerald `#10B981`, dark text `#080B12`, bold 700), `.ds-btn-secondary` (elevated slate surface `#151F30`, border `rgba(255,255,255,0.11)`, white text), `.ds-btn-outline` (transparent + border), `.ds-btn-outline-danger` (transparent + red border), `.ds-btn-danger` (solid red `#EF4444`).
   - Sizes: `.ds-btn-sm` (34px height), `.ds-btn-md` (40px height), `.ds-btn-lg` (48px height).
   - Mobile: Min 44px touch height, accessible tap padding.
2. **`Card` (`.ds-card`)**:
   - Layers: `.ds-card-surface` (`#0F1726`), `.ds-card-elevated` (`#151F30`), `.ds-card-inner` (`#1B2638`).
   - Standardized borders (`rgba(255,255,255,0.09)`) and padding (`1.5rem` desktop, `1rem` mobile).
3. **`Badge` (`.ds-badge`)**:
   - Variants: `.ds-badge-success` (emerald), `.ds-badge-warning` (amber), `.ds-badge-danger` (rose), `.ds-badge-neutral` (slate).
   - Pill radius, uppercase tracking, high-contrast labels.
4. **`Form Controls` (`.ds-input`, `.ds-textarea`, `.ds-select`)**:
   - Background `#1B2638`, border `rgba(255,255,255,0.12)`, text `#F8FAFC`, placeholder `#64748B`. Focus emerald halo.
5. **`Modal` (`.ds-modal-*`)**:
   - `ModalBackdrop` (dark obsidian overlay `#080B12` @ 84% opacity with backdrop blur).
   - `ModalContainer`: Desktop centered (`480px` / `680px`), Mobile full width with `16px` gutters and internal scrolling.
   - `ModalHeader`, `ModalBody`, `ModalFooter` (sticky footer on mobile).
6. **`Tabs` (`.ds-tabs-*`)**:
   - Segmented container, elevated active pill, count badge, zero text clipping or ellipsis truncation.
7. **`StatCard` (`.ds-stat-card`)**:
   - Explicit vertical flex container (label on top `#94A3B8`, value on bottom `#F8FAFC` 1.5rem bold).

---

### B. Freelancer UI Component System (`components/freelancer/*`)
*Namespace: `.fl-*` | Styles: `app/freelancer.css`*

1. **`FreelancerHeader` (`.fl-header`)**:
   - **Desktop**: Brand shield logo, navigation links (`Dashboard`, `Settings`), `CurrencySelector`, `Upgrade to Pro` CTA, user pill, `Sign Out`.
   - **Mobile**: Brand logo + accessible hamburger drawer.
2. **`ProjectHero` (`.fl-hero`)**:
   - **Desktop**: Breadcrumb `← Back to Projects`, large near-white title (`#F8FAFC`), Live pill, Scope approval badge, Client & Currency metadata.
   - **Mobile**: Stacked layout with readable title and wrapped metadata.
3. **`ProjectActions` (`.fl-actions`)**:
   - **Desktop**: Single cohesive horizontal toolbar with uniform heights.
   - **Mobile**: Stacked composition: full-width `+ New Change Request` at top, 2-column grid for utility buttons (`Refresh`, `Copy Link`, `Preview`, `PDF Export`, `Edit Scope`), full-width `Delete Project` at bottom.
4. **`ProjectTabs` (`.fl-tabs`)**:
   - 4 Tabs: `Overview`, `Scope 🔒`, `Changes [N]`, `Activity [N]`.
   - Mobile: Touch-scrollable flex bar with zero character truncation.
5. **`ProjectStats` (`.fl-stats`)**:
   - 4 Metric cards: `Original Scope Price`, `Approved Changes`, `Total Project Value`, `Target Deadline`.
   - Scope status banner with vibrant emerald check and readable timestamp.
6. **`ScopeSummary` (`.fl-scope-summary`)**:
   - Clean document card with deliverables list, 2-column Included/Excluded grid, and terms breakdown.
7. **`ChangeRequestCard` (`.fl-cr-card`)**:
   - Request number, status badge, cost impact (+$$$), timeline impact (+days), negotiation timeline drawer, and action buttons (`Quote`, `Decline`).
8. **`ActivityFeed` (`.fl-activity-feed`)**:
   - Chronological audit log with status badges and actor timestamps.
9. **`ScopeEditor` (`.fl-scope-editor`)**:
   - Dedicated deliverables editor and boundary lists for revision workflows.

---

### C. Client Workspace UI Component System (`components/client-workspace/*`)
*Namespace: `.cl-*`*

1. **`ClientWorkspaceHeader` (`.cl-workspace-header`)**:
   - Integrated card surface with top utility bar (brand, "Client Workspace" badge, Live indicator, Refresh button), overline `OFFICIAL SCOPE AGREEMENT`, project title, client/freelancer metadata, and prominent status pill (`⏳ Awaiting Your Approval` / `🔒 Scope Approved` / `✓ Project Completed`).
2. **`ClientWorkspaceTabs` (`.cl-workspace-tabs`)**:
   - 3 Tabs: `Scope`, `Change Requests [N]` (responsive label: `Changes [N]` on mobile), `Activity [N]`.
3. **`ClientTermsGrid` (`.cl-terms-grid`)**:
   - 3 Cards: `Agreed Price`, `Deadline`, `Revision Rounds`.
   - Explicit column layout preventing text collision with subtitles.
4. **`Deliverables` (`.cl-deliverables`)**:
   - Elevated `#151F30` container with header `DELIVERABLES` and `#1B2638` inner item rows with clean borders and bullets.
5. **`IncludedExcluded` (`.cl-boundaries`)**:
   - Desktop: 2-column grid. Left: `INCLUDED IN SCOPE` with emerald checkmarks. Right: `NOT INCLUDED` with rose crosses.
   - Mobile: 1-column stacked sections.
6. **`ApprovalActions` (`.cl-approval-bar`)**:
   - Desktop: Side-by-side prominent action buttons (`✓ Approve Scope` & `✕ Decline Scope`) with legal disclaimer.
   - Mobile: 100% full-width stacked buttons contained entirely within the card and viewport.
7. **`ClientChangeRequestCard` (`.cl-cr-card`)**:
   - Client change request cards with proposal callouts, price/day impacts, and approve/decline/revision actions.
8. **`ClientActivity` (`.cl-activity`)**:
   - Audit trail of scope milestones and approvals.

---

## 4. Vertical Slice Execution Roadmap

To guarantee stability, implementation proceeds in **isolated vertical slices**. After each slice, execution STOPS for formal verification and approval before advancing.

```
Slice 1: Shared Design System Primitives (.ds-*)
  │
  ▼ (STOP & Verify)
Slice 2: Freelancer Header, Dashboard & Project Overview (.fl-*)
  │
  ▼ (STOP & Verify)
Slice 3: Freelancer Scope & Editor Components
  │
  ▼ (STOP & Verify)
Slice 4: Freelancer Change Requests & Activity Feed
  │
  ▼ (STOP & Verify)
Slice 5: Client Workspace Header & Scope Presentation (.cl-*)
  │
  ▼ (STOP & Verify)
Slice 6: Client Change Requests & Activity
  │
  ▼ (STOP & Verify)
Slice 7: Modals System (.ds-modal-*)
  │
  ▼ (STOP & Verify)
Slice 8: Dashboard & Archive Views
  │
  ▼ (STOP & Verify)
Slice 9: Auth & Marketing Screens
  │
  ▼ (Final Full Verification)
Production Signoff
```

### Reporting Checklist for Every Slice
At the conclusion of each slice, the agent must output:
1. **Files Changed**: List of all created/modified presentation files.
2. **Business Logic Files Untouched**: Confirmation of controllers and backend APIs remaining pristine.
3. **Desktop Verification (1024px, 1280px, 1440px)**: Spacing, alignment, contrast, typography.
4. **Mobile Verification (320px, 375px, 390px, 430px, 768px)**: Viewport containment, touch targets (≥44px), zero overflow, zero collision.
5. **Automated Unit Tests**: Vitest test suite status (`npm test`).
6. **Production Build**: Next.js compilation status (`npm run build`).
7. **Remaining Known Issues**: Honest callout of any edge cases before proceeding.

---

## 5. Approval & Next Step

Upon user approval of this plan, work will begin strictly on **Slice 1: Shared Design System Primitives** (`components/ui/*` and `app/design-system.css`), without modifying existing page code or business logic.

**STOPPED AS INSTRUCTED. Awaiting explicit approval to begin Slice 1.**
