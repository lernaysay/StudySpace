begin;
alter table public.study_tasks add column if not exists category text not null default 'task' check (category in ('task','assignment'));
alter table public.study_tasks add column if not exists subject_id uuid;
do $$ begin
if not exists (select 1 from pg_constraint where conname='study_tasks_subject_owner_fk' and conrelid='public.study_tasks'::regclass) then
alter table public.study_tasks add constraint study_tasks_subject_owner_fk foreign key (subject_id,user_id) references public.subjects(id,user_id) on delete set null (subject_id);
end if;
end $$;
commit;
