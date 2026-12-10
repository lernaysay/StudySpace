begin;
alter table public.study_tasks drop constraint if exists study_tasks_category_check;
alter table public.study_tasks add constraint study_tasks_category_check check (category in ('task','assignment','exam'));
commit;
