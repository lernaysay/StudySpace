begin;
alter table public.subjects add column if not exists goal_hours numeric not null default 40, add column if not exists initial_hours numeric not null default 0, add column if not exists exam_date date, add column if not exists notes text not null default '';
alter table public.study_sessions add column if not exists subject_name text not null default 'Unknown subject', add column if not exists started_at timestamptz;
alter table public.user_settings alter column daily_goal set default 180, alter column weekly_goal set default 1260;
commit;
