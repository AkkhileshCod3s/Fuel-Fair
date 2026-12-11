CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    is_car_owner BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    is_active BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS daily_attendance (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    date DATE NOT NULL,
    member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    is_present BOOLEAN NOT NULL,
    cost_share NUMERIC NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT unique_date_member UNIQUE (date, member_id)
);

CREATE TABLE IF NOT EXISTS daily_totals (
    date DATE PRIMARY KEY,
    total_cost NUMERIC NOT NULL DEFAULT 0,
    present_count INTEGER NOT NULL DEFAULT 0,
    is_holiday BOOLEAN NOT NULL DEFAULT false,
    distance_km NUMERIC DEFAULT 0,
    mileage_kmpl NUMERIC DEFAULT 0,
    petrol_price NUMERIC DEFAULT 0
);

ALTER TABLE daily_totals ALTER COLUMN distance_km SET DEFAULT 0;
ALTER TABLE daily_totals ALTER COLUMN mileage_kmpl SET DEFAULT 0;
ALTER TABLE daily_totals ALTER COLUMN petrol_price SET DEFAULT 0;

-- One-time cleanup: older app versions stamped schema defaults (40/16/100) into
-- every synced row. Reset those to 0 so devices show truly empty/zero inputs.
UPDATE daily_totals SET distance_km = 0, mileage_kmpl = 0, petrol_price = 0
WHERE (distance_km, mileage_kmpl, petrol_price) = (40, 16, 100);

ALTER TABLE members ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_totals ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'members' AND policyname = 'anon_select_members'
    ) THEN
        CREATE POLICY anon_select_members ON members FOR SELECT TO anon USING (true);
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'members' AND policyname = 'anon_insert_members'
    ) THEN
        CREATE POLICY anon_insert_members ON members FOR INSERT TO anon WITH CHECK (true);
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'members' AND policyname = 'anon_update_members'
    ) THEN
        CREATE POLICY anon_update_members ON members FOR UPDATE TO anon USING (true) WITH CHECK (true);
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'daily_attendance' AND policyname = 'anon_select_daily_attendance'
    ) THEN
        CREATE POLICY anon_select_daily_attendance ON daily_attendance FOR SELECT TO anon USING (true);
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'daily_attendance' AND policyname = 'anon_insert_daily_attendance'
    ) THEN
        CREATE POLICY anon_insert_daily_attendance ON daily_attendance FOR INSERT TO anon WITH CHECK (true);
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'daily_attendance' AND policyname = 'anon_update_daily_attendance'
    ) THEN
        CREATE POLICY anon_update_daily_attendance ON daily_attendance FOR UPDATE TO anon USING (true) WITH CHECK (true);
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'daily_totals' AND policyname = 'anon_select_daily_totals'
    ) THEN
        CREATE POLICY anon_select_daily_totals ON daily_totals FOR SELECT TO anon USING (true);
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'daily_totals' AND policyname = 'anon_insert_daily_totals'
    ) THEN
        CREATE POLICY anon_insert_daily_totals ON daily_totals FOR INSERT TO anon WITH CHECK (true);
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'daily_totals' AND policyname = 'anon_update_daily_totals'
    ) THEN
        CREATE POLICY anon_update_daily_totals ON daily_totals FOR UPDATE TO anon USING (true) WITH CHECK (true);
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'members'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE members;
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'daily_attendance'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE daily_attendance;
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'daily_totals'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE daily_totals;
    END IF;
END $$;
