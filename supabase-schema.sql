-- Run this in Supabase SQL Editor to enable private per-user cloud sync.
create table if not exists public.tasks (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  category text not null default 'Work',
  priority text not null default 'Medium',
  due_at timestamptz not null,
  completed boolean not null default false,
  notes text not null default '',
  repeat_rule text not null default 'Never',
  created_at timestamptz not null default now()
);
alter table public.tasks enable row level security;
create policy "Users can read their own tasks" on public.tasks for select using (auth.uid() = user_id);
create policy "Users can insert their own tasks" on public.tasks for insert with check (auth.uid() = user_id);
create policy "Users can update their own tasks" on public.tasks for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users can delete their own tasks" on public.tasks for delete using (auth.uid() = user_id);
-- Enable live updates between devices (safe to run more than once).
do $$ begin
  alter publication supabase_realtime add table public.tasks;
exception when duplicate_object then null;
end $$;
-- Table permissions: signed-in users only; the policies above limit them to their own rows.
revoke all on public.tasks from anon, authenticated;
grant select, insert, update, delete on public.tasks to authenticated;
