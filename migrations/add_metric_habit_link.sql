-- Shift Key: link a project's metric to a habit (current value = latest habit_log value)
-- Additive, nullable, no data change. Run once in the Supabase SQL editor.
ALTER TABLE projects ADD COLUMN IF NOT EXISTS metric_habit_id TEXT;

NOTIFY pgrst, 'reload schema';
