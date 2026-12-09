-- profiles: one row per 5C Fit account, holding what onboarding asks for.
-- Run once in Supabase -> SQL Editor. Safe to run again.
--
-- Logins themselves live in Supabase Auth (auth.users: email, password hash,
-- confirmation). This table only holds app settings, keyed by the same user id.
-- Meal logs are not stored here yet; they stay on the device for now.

create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  first_name  text,
  college     text,          -- Pomona, CMC, Scripps, Harvey Mudd, Pitzer
  -- everything else from onboarding and the Me tab: background, dietary,
  -- allergens, otherAllergens, tracking, justMeals, goals, usualMeals
  settings    jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Each person can see and change only their own row. Nobody else can read it,
-- not even with the app's public key.
alter table public.profiles enable row level security;

drop policy if exists "Users read their own profile" on public.profiles;
create policy "Users read their own profile"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "Users create their own profile" on public.profiles;
create policy "Users create their own profile"
  on public.profiles for insert
  to authenticated
  with check ((select auth.uid()) = id);

drop policy if exists "Users update their own profile" on public.profiles;
create policy "Users update their own profile"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Keep updated_at current.
create or replace function public.profiles_touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists profiles_touch_updated_at on public.profiles;
create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row execute function public.profiles_touch_updated_at();

-- Create the profile the moment an account is created, from the onboarding
-- answers the app sends with sign-up (supabase.auth.signUp options.data).
-- This works even when email confirmation is on, when the app has no session
-- yet and couldn't write the row itself.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  insert into public.profiles (id, first_name, college, settings)
  values (
    new.id,
    nullif(meta ->> 'first_name', ''),
    nullif(meta ->> 'college', ''),
    coalesce(meta -> 'settings', '{}'::jsonb)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

notify pgrst, 'reload schema';
