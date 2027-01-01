-- users.role is NOT NULL DEFAULT 'worker', and sign-up creates the profile row
-- before the person picks a role. The API only accepted a role "while the
-- account has none", which after that row exists is never: everyone who
-- signed up and chose "I'm hiring" or "I'm a staffing agency" silently stayed
-- a worker. Record the moment a role is actually chosen instead; role select
-- may set it once, until then.
alter table public.users add column if not exists role_selected_at timestamptz;

-- Every account that already exists keeps its role: treat it as chosen.
update public.users set role_selected_at = coalesce(role_selected_at, created_at, now())
 where role_selected_at is null;
