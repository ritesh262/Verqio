-- ==============================================================================
-- VERQIO: FINANCE MANAGER MODULE (EXPENSES & PAYMENTS INFRASTRUCTURE)
-- ==============================================================================

-- 1. EXPENSES TABLE
CREATE TABLE IF NOT EXISTS public.expenses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
    description TEXT NOT NULL,
    category TEXT NOT NULL CHECK (length(trim(category)) > 0),
    amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
    date DATE NOT NULL DEFAULT CURRENT_DATE,
    notes TEXT DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. PROJECT PAYMENTS TABLE
CREATE TABLE IF NOT EXISTS public.project_payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
    received_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (received_amount >= 0),
    date DATE NOT NULL DEFAULT CURRENT_DATE,
    description TEXT NOT NULL DEFAULT 'Project Payment',
    status TEXT NOT NULL DEFAULT 'received' CHECK (status IN (
        'received',
        'pending',
        'partial',
        'overdue'
    )),
    notes TEXT DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. INDEXES FOR HIGH-PERFORMANCE FINANCIAL QUERIES
CREATE INDEX IF NOT EXISTS idx_expenses_owner ON public.expenses(owner_id);
CREATE INDEX IF NOT EXISTS idx_expenses_project ON public.expenses(project_id);
CREATE INDEX IF NOT EXISTS idx_expenses_date ON public.expenses(date);

CREATE INDEX IF NOT EXISTS idx_payments_owner ON public.project_payments(owner_id);
CREATE INDEX IF NOT EXISTS idx_payments_project ON public.project_payments(project_id);
CREATE INDEX IF NOT EXISTS idx_payments_status ON public.project_payments(status);
CREATE INDEX IF NOT EXISTS idx_payments_date ON public.project_payments(date);

-- 4. ROW LEVEL SECURITY (RLS)
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_payments ENABLE ROW LEVEL SECURITY;

-- Expenses RLS Policies
DROP POLICY IF EXISTS "Users can view own expenses" ON public.expenses;
CREATE POLICY "Users can view own expenses"
    ON public.expenses FOR SELECT
    USING (auth.uid() = owner_id);

DROP POLICY IF EXISTS "Users can insert own expenses" ON public.expenses;
CREATE POLICY "Users can insert own expenses"
    ON public.expenses FOR INSERT
    WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "Users can update own expenses" ON public.expenses;
CREATE POLICY "Users can update own expenses"
    ON public.expenses FOR UPDATE
    USING (auth.uid() = owner_id);

DROP POLICY IF EXISTS "Users can delete own expenses" ON public.expenses;
CREATE POLICY "Users can delete own expenses"
    ON public.expenses FOR DELETE
    USING (auth.uid() = owner_id);

-- Project Payments RLS Policies
DROP POLICY IF EXISTS "Users can view own payments" ON public.project_payments;
CREATE POLICY "Users can view own payments"
    ON public.project_payments FOR SELECT
    USING (auth.uid() = owner_id);

DROP POLICY IF EXISTS "Users can insert own payments" ON public.project_payments;
CREATE POLICY "Users can insert own payments"
    ON public.project_payments FOR INSERT
    WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "Users can update own payments" ON public.project_payments;
CREATE POLICY "Users can update own payments"
    ON public.project_payments FOR UPDATE
    USING (auth.uid() = owner_id);

DROP POLICY IF EXISTS "Users can delete own payments" ON public.project_payments;
CREATE POLICY "Users can delete own payments"
    ON public.project_payments FOR DELETE
    USING (auth.uid() = owner_id);
