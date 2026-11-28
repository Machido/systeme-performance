-- Shift Key: "lower is better" direction for metric milestones and project metrics
-- (additive, defaulted, no data change). Run once in the Supabase SQL editor.
ALTER TABLE project_milestones ADD COLUMN IF NOT EXISTS direction TEXT DEFAULT 'increase';
ALTER TABLE projects           ADD COLUMN IF NOT EXISTS metric_direction TEXT DEFAULT 'increase';

-- Allow only the two known values (NULL is treated as 'increase' by the app)
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'project_milestones_direction_check') THEN
    ALTER TABLE project_milestones ADD CONSTRAINT project_milestones_direction_check CHECK (direction IN ('increase', 'decrease'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'projects_metric_direction_check') THEN
    ALTER TABLE projects ADD CONSTRAINT projects_metric_direction_check CHECK (metric_direction IN ('increase', 'decrease'));
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
