-- Shift Key: numeric values + units + targets for habits (additive, nullable, no data change)
-- Run once in the Supabase SQL editor.
ALTER TABLE habit_logs ADD COLUMN IF NOT EXISTS value NUMERIC;
ALTER TABLE habits     ADD COLUMN IF NOT EXISTS unit TEXT;
ALTER TABLE habits     ADD COLUMN IF NOT EXISTS target_value NUMERIC;

-- Refresh the PostgREST schema cache so the API sees the new columns immediately
NOTIFY pgrst, 'reload schema';
