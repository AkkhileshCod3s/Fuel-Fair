-- 001_auth_groups.sql
-- Adds authentication profiles, group-based data isolation, invite codes,
-- security-definer RLS helpers, and migrates existing carpool data.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. PROFILES
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name TEXT,
    avatar_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_name TEXT;
    v_avatar TEXT;
BEGIN
    v_name := COALESCE(
        NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'), ''),
        NULLIF(TRIM(NEW.raw_user_meta_data->>'name'), ''),
        NULLIF(TRIM(split_part(COALESCE(NEW.email, ''), '@', 1)), '')
    );
    v_avatar := COALESCE(
        NULLIF(TRIM(NEW.raw_user_meta_data->>'avatar_url'), ''),
        NULLIF(TRIM(NEW.raw_user_meta_data->>'picture'), '')
    );

    INSERT INTO public.profiles (id, full_name, avatar_url)
    VALUES (NEW.id, v_name, v_avatar)
    ON CONFLICT (id) DO UPDATE
    SET
        full_name = COALESCE(EXCLUDED.full_name, public.profiles.full_name),
        avatar_url = COALESCE(EXCLUDED.avatar_url, public.profiles.avatar_url);

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_new_user();

-- Backfill profiles for any auth.users that already exist
INSERT INTO public.profiles (id, full_name, avatar_url)
SELECT
    u.id,
    COALESCE(
        NULLIF(TRIM(u.raw_user_meta_data->>'full_name'), ''),
        NULLIF(TRIM(u.raw_user_meta_data->>'name'), ''),
        NULLIF(TRIM(split_part(COALESCE(u.email, ''), '@', 1)), '')
    ),
    COALESCE(
        NULLIF(TRIM(u.raw_user_meta_data->>'avatar_url'), ''),
        NULLIF(TRIM(u.raw_user_meta_data->>'picture'), '')
    )
FROM auth.users u
ON CONFLICT (id) DO NOTHING;

-- ============================================================================
-- 2. GROUPS & GROUP MEMBERS
-- ============================================================================

CREATE OR REPLACE FUNCTION public.generate_invite_code()
RETURNS TEXT
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
    v_chars CONSTANT TEXT := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    v_code TEXT;
    v_bytes BYTEA;
    v_i INTEGER;
    v_exists BOOLEAN;
BEGIN
    LOOP
        -- Built-in gen_random_uuid() avoids the pgcrypto schema problem on Supabase
        v_bytes := decode(substr(replace(gen_random_uuid()::text, '-', ''), 1, 16), 'hex');
        v_code := '';
        FOR v_i IN 0..7 LOOP
            v_code := v_code || substr(v_chars, (get_byte(v_bytes, v_i) % length(v_chars)) + 1, 1);
        END LOOP;

        SELECT EXISTS (
            SELECT 1 FROM public.groups g WHERE g.invite_code = v_code
        ) INTO v_exists;

        EXIT WHEN NOT v_exists;
    END LOOP;

    RETURN v_code;
END;
$$;

CREATE TABLE IF NOT EXISTS public.groups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    owner_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    invite_code TEXT NOT NULL UNIQUE DEFAULT public.generate_invite_code(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.group_members (
    group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'member')),
    joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (group_id, user_id)
);

-- ============================================================================
-- 3. ADD group_id / user_id TO EXISTING TABLES & MIGRATE EXISTING DATA
-- ============================================================================

ALTER TABLE public.members
    ADD COLUMN IF NOT EXISTS group_id UUID REFERENCES public.groups(id) ON DELETE CASCADE;

ALTER TABLE public.members
    ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE public.daily_attendance
    ADD COLUMN IF NOT EXISTS group_id UUID REFERENCES public.groups(id) ON DELETE CASCADE;

ALTER TABLE public.daily_totals
    ADD COLUMN IF NOT EXISTS group_id UUID REFERENCES public.groups(id) ON DELETE CASCADE;

DO $$
DECLARE
    v_legacy_group_id UUID;
BEGIN
    IF EXISTS (SELECT 1 FROM public.members WHERE group_id IS NULL)
       OR EXISTS (SELECT 1 FROM public.daily_attendance WHERE group_id IS NULL)
       OR EXISTS (SELECT 1 FROM public.daily_totals WHERE group_id IS NULL) THEN

        INSERT INTO public.groups (name, owner_id)
        VALUES ('Carpool Group', NULL)
        RETURNING id INTO v_legacy_group_id;

        UPDATE public.members
        SET group_id = v_legacy_group_id
        WHERE group_id IS NULL;

        UPDATE public.daily_attendance
        SET group_id = v_legacy_group_id
        WHERE group_id IS NULL;

        UPDATE public.daily_totals
        SET group_id = v_legacy_group_id
        WHERE group_id IS NULL;
    END IF;
END $$;

ALTER TABLE public.members
    ALTER COLUMN group_id SET NOT NULL;

ALTER TABLE public.daily_attendance
    ALTER COLUMN group_id SET NOT NULL;

ALTER TABLE public.daily_totals
    ALTER COLUMN group_id SET NOT NULL;

-- Update uniqueness and primary keys to include group_id
ALTER TABLE public.daily_attendance
    DROP CONSTRAINT IF EXISTS unique_date_member;

ALTER TABLE public.daily_attendance
    DROP CONSTRAINT IF EXISTS unique_group_date_member;

ALTER TABLE public.daily_attendance
    ADD CONSTRAINT unique_group_date_member UNIQUE (group_id, date, member_id);

ALTER TABLE public.daily_totals
    DROP CONSTRAINT IF EXISTS daily_totals_pkey;

ALTER TABLE public.daily_totals
    ADD CONSTRAINT daily_totals_pkey PRIMARY KEY (group_id, date);

CREATE INDEX IF NOT EXISTS idx_members_group_id ON public.members (group_id);
CREATE UNIQUE INDEX IF NOT EXISTS unique_group_member_user
    ON public.members (group_id, user_id)
    WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_daily_attendance_group_date ON public.daily_attendance (group_id, date);
CREATE INDEX IF NOT EXISTS idx_group_members_user_id ON public.group_members (user_id);

-- ============================================================================
-- 4. SECURITY DEFINER HELPER FUNCTIONS (NON-RECURSIVE RLS)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_group_member(target_group_id UUID)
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
    );
$$;

CREATE OR REPLACE FUNCTION public.is_group_admin(target_group_id UUID)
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
          AND gm.role IN ('owner', 'admin')
    );
$$;

CREATE OR REPLACE FUNCTION public.shares_group_with(target_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.group_members gm1
        JOIN public.group_members gm2 ON gm1.group_id = gm2.group_id
        WHERE gm1.user_id = auth.uid()
          AND gm2.user_id = target_user_id
    );
$$;

-- ============================================================================
-- 5. DROP OLD PERMISSIVE ANON POLICIES & ENABLE STRICT RLS
-- ============================================================================

DROP POLICY IF EXISTS anon_select_members ON public.members;
DROP POLICY IF EXISTS anon_insert_members ON public.members;
DROP POLICY IF EXISTS anon_update_members ON public.members;

DROP POLICY IF EXISTS anon_select_daily_attendance ON public.daily_attendance;
DROP POLICY IF EXISTS anon_insert_daily_attendance ON public.daily_attendance;
DROP POLICY IF EXISTS anon_update_daily_attendance ON public.daily_attendance;

DROP POLICY IF EXISTS anon_select_daily_totals ON public.daily_totals;
DROP POLICY IF EXISTS anon_insert_daily_totals ON public.daily_totals;
DROP POLICY IF EXISTS anon_update_daily_totals ON public.daily_totals;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_totals ENABLE ROW LEVEL SECURITY;

-- Profiles policies
DROP POLICY IF EXISTS profiles_select_own_or_group ON public.profiles;
CREATE POLICY profiles_select_own_or_group
    ON public.profiles FOR SELECT TO authenticated
    USING (auth.uid() = id OR public.shares_group_with(id));

DROP POLICY IF EXISTS profiles_insert_own ON public.profiles;
CREATE POLICY profiles_insert_own
    ON public.profiles FOR INSERT TO authenticated
    WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS profiles_update_own ON public.profiles;
CREATE POLICY profiles_update_own
    ON public.profiles FOR UPDATE TO authenticated
    USING (auth.uid() = id)
    WITH CHECK (auth.uid() = id);

-- Groups policies
DROP POLICY IF EXISTS groups_select_member ON public.groups;
CREATE POLICY groups_select_member
    ON public.groups FOR SELECT TO authenticated
    USING (public.is_group_member(id) OR owner_id = auth.uid());

DROP POLICY IF EXISTS groups_insert_owner ON public.groups;
CREATE POLICY groups_insert_owner
    ON public.groups FOR INSERT TO authenticated
    WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS groups_update_admin ON public.groups;
CREATE POLICY groups_update_admin
    ON public.groups FOR UPDATE TO authenticated
    USING (public.is_group_admin(id))
    WITH CHECK (public.is_group_admin(id));

DROP POLICY IF EXISTS groups_delete_owner ON public.groups;
CREATE POLICY groups_delete_owner
    ON public.groups FOR DELETE TO authenticated
    USING (owner_id = auth.uid());

-- Group members policies
DROP POLICY IF EXISTS group_members_select_member ON public.group_members;
CREATE POLICY group_members_select_member
    ON public.group_members FOR SELECT TO authenticated
    USING (public.is_group_member(group_id));

DROP POLICY IF EXISTS group_members_insert_admin_or_creator ON public.group_members;
CREATE POLICY group_members_insert_admin_or_creator
    ON public.group_members FOR INSERT TO authenticated
    WITH CHECK (
        public.is_group_admin(group_id)
        OR (
            user_id = auth.uid()
            AND role = 'owner'
            AND EXISTS (
                SELECT 1 FROM public.groups g
                WHERE g.id = group_id AND g.owner_id = auth.uid()
            )
        )
    );

DROP POLICY IF EXISTS group_members_update_admin ON public.group_members;
CREATE POLICY group_members_update_admin
    ON public.group_members FOR UPDATE TO authenticated
    USING (public.is_group_admin(group_id))
    WITH CHECK (public.is_group_admin(group_id));

DROP POLICY IF EXISTS group_members_delete_admin_or_self ON public.group_members;
CREATE POLICY group_members_delete_admin_or_self
    ON public.group_members FOR DELETE TO authenticated
    USING (public.is_group_admin(group_id) OR user_id = auth.uid());

-- Members (carpool roster) policies
DROP POLICY IF EXISTS members_select_group ON public.members;
CREATE POLICY members_select_group
    ON public.members FOR SELECT TO authenticated
    USING (public.is_group_member(group_id));

DROP POLICY IF EXISTS members_insert_admin ON public.members;
CREATE POLICY members_insert_admin
    ON public.members FOR INSERT TO authenticated
    WITH CHECK (public.is_group_admin(group_id));

DROP POLICY IF EXISTS members_update_admin ON public.members;
CREATE POLICY members_update_admin
    ON public.members FOR UPDATE TO authenticated
    USING (public.is_group_admin(group_id))
    WITH CHECK (public.is_group_admin(group_id));

DROP POLICY IF EXISTS members_delete_admin ON public.members;
CREATE POLICY members_delete_admin
    ON public.members FOR DELETE TO authenticated
    USING (public.is_group_admin(group_id));

-- Daily attendance policies
DROP POLICY IF EXISTS daily_attendance_select_group ON public.daily_attendance;
CREATE POLICY daily_attendance_select_group
    ON public.daily_attendance FOR SELECT TO authenticated
    USING (public.is_group_member(group_id));

DROP POLICY IF EXISTS daily_attendance_insert_group ON public.daily_attendance;
CREATE POLICY daily_attendance_insert_group
    ON public.daily_attendance FOR INSERT TO authenticated
    WITH CHECK (public.is_group_member(group_id));

DROP POLICY IF EXISTS daily_attendance_update_group ON public.daily_attendance;
CREATE POLICY daily_attendance_update_group
    ON public.daily_attendance FOR UPDATE TO authenticated
    USING (public.is_group_member(group_id))
    WITH CHECK (public.is_group_member(group_id));

DROP POLICY IF EXISTS daily_attendance_delete_group ON public.daily_attendance;
CREATE POLICY daily_attendance_delete_group
    ON public.daily_attendance FOR DELETE TO authenticated
    USING (public.is_group_member(group_id));

-- Daily totals policies
DROP POLICY IF EXISTS daily_totals_select_group ON public.daily_totals;
CREATE POLICY daily_totals_select_group
    ON public.daily_totals FOR SELECT TO authenticated
    USING (public.is_group_member(group_id));

DROP POLICY IF EXISTS daily_totals_insert_group ON public.daily_totals;
CREATE POLICY daily_totals_insert_group
    ON public.daily_totals FOR INSERT TO authenticated
    WITH CHECK (public.is_group_member(group_id));

DROP POLICY IF EXISTS daily_totals_update_group ON public.daily_totals;
CREATE POLICY daily_totals_update_group
    ON public.daily_totals FOR UPDATE TO authenticated
    USING (public.is_group_member(group_id))
    WITH CHECK (public.is_group_member(group_id));

DROP POLICY IF EXISTS daily_totals_delete_group ON public.daily_totals;
CREATE POLICY daily_totals_delete_group
    ON public.daily_totals FOR DELETE TO authenticated
    USING (public.is_group_member(group_id));

-- ============================================================================
-- 6. GROUP & CLAIM RPC FUNCTIONS
-- ============================================================================

CREATE OR REPLACE FUNCTION public.join_group_by_code(code TEXT)
RETURNS public.groups
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_clean_code TEXT := UPPER(TRIM(COALESCE(code, '')));
    v_group public.groups;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    IF v_clean_code = '' THEN
        RAISE EXCEPTION 'Invite code is required';
    END IF;

    SELECT *
    INTO v_group
    FROM public.groups
    WHERE UPPER(invite_code) = v_clean_code
    LIMIT 1;

    IF v_group.id IS NULL THEN
        RAISE EXCEPTION 'Invalid invite code';
    END IF;

    INSERT INTO public.group_members (group_id, user_id, role)
    VALUES (v_group.id, v_user_id, 'member')
    ON CONFLICT (group_id, user_id) DO NOTHING;

    RETURN v_group;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_group(group_name TEXT)
RETURNS public.groups
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_clean_name TEXT := TRIM(COALESCE(group_name, ''));
    v_group public.groups;
    v_profile_name TEXT;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    IF v_clean_name = '' THEN
        RAISE EXCEPTION 'Group name is required';
    END IF;

    SELECT COALESCE(NULLIF(TRIM(full_name), ''), 'Owner')
    INTO v_profile_name
    FROM public.profiles
    WHERE id = v_user_id;

    IF v_profile_name IS NULL THEN
        v_profile_name := 'Owner';
    END IF;

    INSERT INTO public.groups (name, owner_id)
    VALUES (v_clean_name, v_user_id)
    RETURNING * INTO v_group;

    INSERT INTO public.group_members (group_id, user_id, role)
    VALUES (v_group.id, v_user_id, 'owner');

    -- Auto-add creator as the first carpool member (car owner)
    INSERT INTO public.members (group_id, user_id, name, is_car_owner, is_active)
    VALUES (v_group.id, v_user_id, v_profile_name, true, true);

    RETURN v_group;
END;
$$;

CREATE OR REPLACE FUNCTION public.claim_member(target_member_id UUID)
RETURNS public.members
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_member public.members;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    SELECT *
    INTO v_member
    FROM public.members
    WHERE id = target_member_id;

    IF v_member.id IS NULL THEN
        RAISE EXCEPTION 'Member not found';
    END IF;

    IF NOT public.is_group_member(v_member.group_id) THEN
        RAISE EXCEPTION 'Not authorized for this group';
    END IF;

    IF v_member.user_id IS NOT NULL AND v_member.user_id <> v_user_id THEN
        RAISE EXCEPTION 'Member is already linked to another user';
    END IF;

    UPDATE public.members
    SET user_id = NULL
    WHERE group_id = v_member.group_id
      AND user_id = v_user_id
      AND id <> target_member_id;

    UPDATE public.members
    SET user_id = v_user_id
    WHERE id = target_member_id
    RETURNING * INTO v_member;

    RETURN v_member;
END;
$$;

REVOKE ALL ON FUNCTION public.is_group_member(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_group_admin(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.shares_group_with(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.join_group_by_code(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.create_group(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.claim_member(UUID) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.is_group_member(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_group_admin(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.shares_group_with(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.join_group_by_code(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_group(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.claim_member(UUID) TO authenticated;

-- ============================================================================
-- 7. REALTIME PUBLICATION & REPLICA IDENTITY
-- ============================================================================

ALTER TABLE public.members REPLICA IDENTITY FULL;
ALTER TABLE public.daily_attendance REPLICA IDENTITY FULL;
ALTER TABLE public.daily_totals REPLICA IDENTITY FULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'group_members'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.group_members;
    END IF;
END $$;