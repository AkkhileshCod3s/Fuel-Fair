-- 004_roles_payments_defaults.sql
-- Adds audit columns (updated_by, updated_at), saved group fuel defaults,
-- IST-date role-enforced RLS on daily_attendance/daily_totals, payments table + RLS,
-- and role/membership RPCs (set_member_role, leave_group, remove_group_member).
-- Idempotent: safe to re-run in the Supabase SQL Editor.

-- ============================================================================
-- 1. AUDIT COLUMNS ON daily_attendance & daily_totals
-- ============================================================================

ALTER TABLE public.daily_attendance
    ADD COLUMN IF NOT EXISTS updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE public.daily_attendance
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

ALTER TABLE public.daily_totals
    ADD COLUMN IF NOT EXISTS updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE public.daily_totals
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE OR REPLACE FUNCTION public.stamp_daily_audit_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    NEW.updated_at := now();
    NEW.updated_by := COALESCE(auth.uid(), NEW.updated_by);
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_daily_attendance_audit ON public.daily_attendance;
CREATE TRIGGER trg_daily_attendance_audit
    BEFORE INSERT OR UPDATE ON public.daily_attendance
    FOR EACH ROW
    EXECUTE FUNCTION public.stamp_daily_audit_fields();

DROP TRIGGER IF EXISTS trg_daily_totals_audit ON public.daily_totals;
CREATE TRIGGER trg_daily_totals_audit
    BEFORE INSERT OR UPDATE ON public.daily_totals
    FOR EACH ROW
    EXECUTE FUNCTION public.stamp_daily_audit_fields();

-- ============================================================================
-- 2. SAVED GROUP FUEL DEFAULTS ON groups
-- ============================================================================

ALTER TABLE public.groups
    ADD COLUMN IF NOT EXISTS default_distance_km NUMERIC NOT NULL DEFAULT 0;

ALTER TABLE public.groups
    ADD COLUMN IF NOT EXISTS default_mileage_kmpl NUMERIC NOT NULL DEFAULT 0;

ALTER TABLE public.groups
    ADD COLUMN IF NOT EXISTS default_petrol_price NUMERIC NOT NULL DEFAULT 0;

-- ============================================================================
-- 3. SECURITY-DEFINER ROLE & DATE HELPERS
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_group_owner(target_group_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.group_members gm
        WHERE gm.group_id = target_group_id
          AND gm.user_id = auth.uid()
          AND gm.role = 'owner'
    );
$$;

CREATE OR REPLACE FUNCTION public.is_user_linked_member(target_group_id UUID, target_member_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.members m
        WHERE m.id = target_member_id
          AND m.group_id = target_group_id
          AND m.user_id = auth.uid()
    );
$$;

REVOKE ALL ON FUNCTION public.is_group_owner(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_user_linked_member(UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_group_owner(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_user_linked_member(UUID, UUID) TO authenticated;

-- ============================================================================
-- 4. ROLE-ENFORCED RLS FOR daily_attendance & daily_totals
--    - owner/admin: any date
--    - regular member: today in Asia/Kolkata only
-- ============================================================================

DROP POLICY IF EXISTS daily_attendance_insert_group ON public.daily_attendance;
DROP POLICY IF EXISTS daily_attendance_update_group ON public.daily_attendance;
DROP POLICY IF EXISTS daily_attendance_delete_group ON public.daily_attendance;

CREATE POLICY daily_attendance_insert_group
    ON public.daily_attendance FOR INSERT TO authenticated
    WITH CHECK (
        public.is_group_admin(group_id)
        OR (
            public.is_group_member(group_id)
            AND date = (now() AT TIME ZONE 'Asia/Kolkata')::date
        )
    );

CREATE POLICY daily_attendance_update_group
    ON public.daily_attendance FOR UPDATE TO authenticated
    USING (
        public.is_group_admin(group_id)
        OR (
            public.is_group_member(group_id)
            AND date = (now() AT TIME ZONE 'Asia/Kolkata')::date
        )
    )
    WITH CHECK (
        public.is_group_admin(group_id)
        OR (
            public.is_group_member(group_id)
            AND date = (now() AT TIME ZONE 'Asia/Kolkata')::date
        )
    );

CREATE POLICY daily_attendance_delete_group
    ON public.daily_attendance FOR DELETE TO authenticated
    USING (
        public.is_group_admin(group_id)
        OR (
            public.is_group_member(group_id)
            AND date = (now() AT TIME ZONE 'Asia/Kolkata')::date
        )
    );

DROP POLICY IF EXISTS daily_totals_insert_group ON public.daily_totals;
DROP POLICY IF EXISTS daily_totals_update_group ON public.daily_totals;
DROP POLICY IF EXISTS daily_totals_delete_group ON public.daily_totals;

CREATE POLICY daily_totals_insert_group
    ON public.daily_totals FOR INSERT TO authenticated
    WITH CHECK (
        public.is_group_admin(group_id)
        OR (
            public.is_group_member(group_id)
            AND date = (now() AT TIME ZONE 'Asia/Kolkata')::date
        )
    );

CREATE POLICY daily_totals_update_group
    ON public.daily_totals FOR UPDATE TO authenticated
    USING (
        public.is_group_admin(group_id)
        OR (
            public.is_group_member(group_id)
            AND date = (now() AT TIME ZONE 'Asia/Kolkata')::date
        )
    )
    WITH CHECK (
        public.is_group_admin(group_id)
        OR (
            public.is_group_member(group_id)
            AND date = (now() AT TIME ZONE 'Asia/Kolkata')::date
        )
    );

CREATE POLICY daily_totals_delete_group
    ON public.daily_totals FOR DELETE TO authenticated
    USING (
        public.is_group_admin(group_id)
        OR (
            public.is_group_member(group_id)
            AND date = (now() AT TIME ZONE 'Asia/Kolkata')::date
        )
    );

-- ============================================================================
-- 5. PAYMENTS TABLE & RLS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
    from_member_id UUID NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
    to_member_id UUID NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
    amount NUMERIC NOT NULL CHECK (amount > 0),
    note TEXT,
    paid_on DATE NOT NULL DEFAULT ((now() AT TIME ZONE 'Asia/Kolkata')::date),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed')),
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    confirmed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payments_group_paid_on
    ON public.payments (group_id, paid_on DESC, created_at DESC);

CREATE OR REPLACE FUNCTION public.stamp_payment_audit_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        NEW.created_by := COALESCE(auth.uid(), NEW.created_by);
        IF NEW.status = 'confirmed' THEN
            NEW.confirmed_by := COALESCE(auth.uid(), NEW.confirmed_by);
        END IF;
    ELSIF TG_OP = 'UPDATE' THEN
        IF NEW.status = 'confirmed' AND OLD.status <> 'confirmed' THEN
            NEW.confirmed_by := COALESCE(auth.uid(), NEW.confirmed_by);
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_payments_audit ON public.payments;
CREATE TRIGGER trg_payments_audit
    BEFORE INSERT OR UPDATE ON public.payments
    FOR EACH ROW
    EXECUTE FUNCTION public.stamp_payment_audit_fields();

ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS payments_select_group ON public.payments;
CREATE POLICY payments_select_group
    ON public.payments FOR SELECT TO authenticated
    USING (public.is_group_member(group_id));

DROP POLICY IF EXISTS payments_insert_group ON public.payments;
CREATE POLICY payments_insert_group
    ON public.payments FOR INSERT TO authenticated
    WITH CHECK (
        public.is_group_admin(group_id)
        OR (
            public.is_group_member(group_id)
            AND status = 'pending'
            AND confirmed_by IS NULL
            AND (created_by IS NULL OR created_by = auth.uid())
            AND public.is_user_linked_member(group_id, from_member_id)
        )
    );

DROP POLICY IF EXISTS payments_update_admin ON public.payments;
CREATE POLICY payments_update_admin
    ON public.payments FOR UPDATE TO authenticated
    USING (public.is_group_admin(group_id))
    WITH CHECK (public.is_group_admin(group_id));

DROP POLICY IF EXISTS payments_delete_admin ON public.payments;
CREATE POLICY payments_delete_admin
    ON public.payments FOR DELETE TO authenticated
    USING (public.is_group_admin(group_id));

ALTER TABLE public.payments REPLICA IDENTITY FULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'payments'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.payments;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'groups'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.groups;
    END IF;
END $$;

-- ============================================================================
-- 6. ROLE MANAGEMENT & LEAVE/REMOVE RPCS
-- ============================================================================

CREATE OR REPLACE FUNCTION public.set_member_role(
    group_id UUID,
    user_id UUID,
    role TEXT
)
RETURNS public.group_members
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller_id UUID := auth.uid();
    v_target public.group_members;
    v_clean_role TEXT := LOWER(TRIM(COALESCE(set_member_role.role, '')));
BEGIN
    IF v_caller_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    IF NOT public.is_group_owner(set_member_role.group_id) THEN
        RAISE EXCEPTION 'Only the group owner can change member roles';
    END IF;

    IF v_clean_role NOT IN ('admin', 'member') THEN
        RAISE EXCEPTION 'Role must be admin or member';
    END IF;

    IF set_member_role.user_id = v_caller_id THEN
        RAISE EXCEPTION 'Cannot change the group owner''s role';
    END IF;

    SELECT *
    INTO v_target
    FROM public.group_members gm
    WHERE gm.group_id = set_member_role.group_id
      AND gm.user_id = set_member_role.user_id;

    IF v_target.user_id IS NULL THEN
        RAISE EXCEPTION 'Member not found in group';
    END IF;

    IF v_target.role = 'owner' THEN
        RAISE EXCEPTION 'Cannot change the group owner''s role';
    END IF;

    UPDATE public.group_members gm
    SET role = v_clean_role
    WHERE gm.group_id = set_member_role.group_id
      AND gm.user_id = set_member_role.user_id
    RETURNING * INTO v_target;

    RETURN v_target;
END;
$$;

CREATE OR REPLACE FUNCTION public.leave_group(group_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller_id UUID := auth.uid();
    v_role TEXT;
BEGIN
    IF v_caller_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    SELECT gm.role
    INTO v_role
    FROM public.group_members gm
    WHERE gm.group_id = leave_group.group_id
      AND gm.user_id = v_caller_id;

    IF v_role IS NULL THEN
        RAISE EXCEPTION 'You are not a member of this group';
    END IF;

    IF v_role = 'owner' THEN
        RAISE EXCEPTION 'Group owner cannot leave the group. Delete the group or transfer ownership first.';
    END IF;

    DELETE FROM public.group_members gm
    WHERE gm.group_id = leave_group.group_id
      AND gm.user_id = v_caller_id;

    UPDATE public.members m
    SET is_active = false
    WHERE m.group_id = leave_group.group_id
      AND m.user_id = v_caller_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.remove_group_member(
    group_id UUID,
    user_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller_id UUID := auth.uid();
    v_caller_role TEXT;
    v_target_role TEXT;
BEGIN
    IF v_caller_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    SELECT gm.role
    INTO v_caller_role
    FROM public.group_members gm
    WHERE gm.group_id = remove_group_member.group_id
      AND gm.user_id = v_caller_id;

    IF v_caller_role NOT IN ('owner', 'admin') THEN
        RAISE EXCEPTION 'Only group owner or admin can remove members';
    END IF;

    SELECT gm.role
    INTO v_target_role
    FROM public.group_members gm
    WHERE gm.group_id = remove_group_member.group_id
      AND gm.user_id = remove_group_member.user_id;

    IF v_target_role IS NULL THEN
        RAISE EXCEPTION 'User is not a member of this group';
    END IF;

    IF v_target_role = 'owner' THEN
        RAISE EXCEPTION 'Cannot remove the group owner';
    END IF;

    IF v_caller_role = 'admin' AND v_target_role = 'admin' THEN
        RAISE EXCEPTION 'Admins cannot remove another admin';
    END IF;

    DELETE FROM public.group_members gm
    WHERE gm.group_id = remove_group_member.group_id
      AND gm.user_id = remove_group_member.user_id;

    UPDATE public.members m
    SET is_active = false
    WHERE m.group_id = remove_group_member.group_id
      AND m.user_id = remove_group_member.user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.set_member_role(UUID, UUID, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.leave_group(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.remove_group_member(UUID, UUID) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.set_member_role(UUID, UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.leave_group(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.remove_group_member(UUID, UUID) TO authenticated;
