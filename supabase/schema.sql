-- ============================================================================
-- CampusCare AI — Complete Supabase PostgreSQL Schema & RLS Policies
-- Tables: profiles, buildings, issues, images, updates, assignments, notifications
-- Roles enforced: Student, Maintenance Staff, Administrator
-- Storage bucket: issue-images (private bucket with signed URL / policy access)
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. Tables
-- ----------------------------------------------------------------------------

create table if not exists public.profiles (
  id bigserial primary key,
  auth_user_id uuid unique references auth.users (id) on delete cascade,
  uid text not null unique,
  email text not null,
  full_name text not null,
  role text not null default 'Student'
    check (role in ('Student', 'Maintenance Staff', 'Administrator')),
  department text,
  avatar_initials text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.buildings (
  id bigserial primary key,
  code text not null unique,
  name text not null unique,
  zone text not null,
  lead_coordinator text not null,
  hours text not null,
  operational_state text not null default 'open'
    check (operational_state in ('open', 'high-demand', 'after-hours', 'maintenance')),
  created_at timestamptz not null default now()
);

create table if not exists public.issues (
  id bigserial primary key,
  issue_code text not null unique,
  building_id bigint references public.buildings (id) on delete set null,
  reporter_profile_id bigint references public.profiles (id) on delete set null,
  reporter_uid text not null,
  reporter_name text not null,
  title text not null,
  description text not null,
  category text not null,
  campus_zone text not null,
  location_detail text,
  priority text not null default 'standard'
    check (priority in ('urgent', 'high', 'standard', 'low')),
  priority_score integer not null default 50
    check (priority_score >= 0 and priority_score <= 100),
  status text not null default 'reported'
    check (status in ('reported', 'verified', 'assigned', 'in-progress', 'resolved')),
  assigned_staff_name text not null default 'Unassigned',
  submitted_label text not null,
  day_of_week text not null default 'Sun',
  age_hours integer not null default 0,
  response_minutes integer not null default 20,
  resolution_minutes integer,
  analysis_source text default 'manual'
    check (analysis_source in ('ai', 'fallback', 'manual')),
  supporting_evidence_json jsonb not null default '[]'::jsonb,
  priority_override_json jsonb,
  timestamps_json jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.images (
  id bigserial primary key,
  issue_id bigint not null references public.issues (id) on delete cascade,
  uploaded_by_profile_id bigint references public.profiles (id) on delete set null,
  image_kind text not null default 'issue'
    check (image_kind in ('issue', 'resolution', 'evidence')),
  storage_key text not null,
  mime_type text not null default 'image/jpeg',
  size_bytes integer not null default 0,
  caption text not null,
  uploaded_by_name text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.updates (
  id bigserial primary key,
  issue_id bigint not null references public.issues (id) on delete cascade,
  author_profile_id bigint references public.profiles (id) on delete set null,
  update_type text not null default 'progress_note'
    check (update_type in ('status_change', 'progress_note', 'corroboration')),
  status_at_time text not null,
  status_label text,
  author_name text not null,
  author_role text not null,
  note text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.assignments (
  id bigserial primary key,
  issue_id bigint not null references public.issues (id) on delete cascade,
  assignee_profile_id bigint references public.profiles (id) on delete set null,
  assigned_by_profile_id bigint references public.profiles (id) on delete set null,
  assignee_name text not null,
  role_title text not null default 'Maintenance Staff',
  notes text,
  is_active boolean not null default true,
  assigned_at timestamptz not null default now(),
  completed_at timestamptz
);

create table if not exists public.notifications (
  id bigserial primary key,
  recipient_profile_id bigint references public.profiles (id) on delete cascade,
  recipient_uid text,
  recipient_role text not null default 'All'
    check (recipient_role in ('Student', 'Maintenance Staff', 'Administrator', 'All')),
  issue_id bigint references public.issues (id) on delete cascade,
  issue_code text,
  event_type text not null
    check (event_type in ('report_submitted', 'assigned', 'status_changed', 'duplicate_detected', 'resolved')),
  title text not null,
  message text not null,
  actor_name text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 2. Indexes
-- ----------------------------------------------------------------------------

create index if not exists idx_profiles_uid on public.profiles (uid);
create index if not exists idx_profiles_auth_user_id on public.profiles (auth_user_id);
create index if not exists idx_profiles_role on public.profiles (role);
create index if not exists idx_profiles_email on public.profiles (email);

create index if not exists idx_buildings_name on public.buildings (name);
create index if not exists idx_buildings_zone on public.buildings (zone);

create index if not exists idx_issues_code on public.issues (issue_code);
create index if not exists idx_issues_building_id on public.issues (building_id);
create index if not exists idx_issues_reporter_uid on public.issues (reporter_uid);
create index if not exists idx_issues_status on public.issues (status);
create index if not exists idx_issues_category on public.issues (category);
create index if not exists idx_issues_priority_score on public.issues (priority_score desc);
create index if not exists idx_issues_created_at on public.issues (created_at desc);

create index if not exists idx_images_issue_id on public.images (issue_id);
create index if not exists idx_images_kind on public.images (image_kind);

create index if not exists idx_updates_issue_id on public.updates (issue_id);
create index if not exists idx_updates_created_at on public.updates (created_at desc);

create index if not exists idx_assignments_issue_id on public.assignments (issue_id);
create index if not exists idx_assignments_assignee_id on public.assignments (assignee_profile_id);
create index if not exists idx_assignments_active on public.assignments (is_active);

create index if not exists idx_notifications_recipient_uid on public.notifications (recipient_uid);
create index if not exists idx_notifications_recipient_role on public.notifications (recipient_role);
create index if not exists idx_notifications_issue_id on public.notifications (issue_id);
create index if not exists idx_notifications_is_read on public.notifications (is_read);
create index if not exists idx_notifications_created_at on public.notifications (created_at desc);

-- ----------------------------------------------------------------------------
-- 3. Automatic updated_at Trigger
-- ----------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_issues_updated_at on public.issues;
create trigger trg_issues_updated_at
  before update on public.issues
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. Role Helper Functions for Row Level Security
-- ----------------------------------------------------------------------------

create or replace function public.current_profile_id()
returns bigint
language sql
stable
security definer
set search_path = public
as $$
  select id from public.profiles where auth_user_id = auth.uid() limit 1;
$$;

create or replace function public.current_app_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select role from public.profiles where auth_user_id = auth.uid() limit 1),
    'Student'
  );
$$;

create or replace function public.current_app_uid()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select uid from public.profiles where auth_user_id = auth.uid() limit 1),
    auth.uid()::text
  );
$$;

-- ----------------------------------------------------------------------------
-- 5. Row Level Security (RLS)
-- ----------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.buildings enable row level security;
alter table public.issues enable row level security;
alter table public.images enable row level security;
alter table public.updates enable row level security;
alter table public.assignments enable row level security;
alter table public.notifications enable row level security;

-- PROFILES
drop policy if exists "profiles_select_self_or_staff" on public.profiles;
create policy "profiles_select_self_or_staff"
  on public.profiles for select
  to authenticated
  using (
    auth_user_id = auth.uid()
    or public.current_app_role() in ('Maintenance Staff', 'Administrator')
  );

drop policy if exists "profiles_insert_self" on public.profiles;
create policy "profiles_insert_self"
  on public.profiles for insert
  to authenticated
  with check (
    auth_user_id = auth.uid()
    and role = 'Student'
  );

drop policy if exists "profiles_update_self_or_admin" on public.profiles;
create policy "profiles_update_self_or_admin"
  on public.profiles for update
  to authenticated
  using (
    auth_user_id = auth.uid()
    or public.current_app_role() = 'Administrator'
  )
  with check (
    public.current_app_role() = 'Administrator'
    or (
      auth_user_id = auth.uid()
      and role = public.current_app_role()
    )
  );

-- BUILDINGS (readable by all authenticated campus users, writable by Administrators)
drop policy if exists "buildings_select_authenticated" on public.buildings;
create policy "buildings_select_authenticated"
  on public.buildings for select
  to authenticated
  using (true);

drop policy if exists "buildings_manage_admin" on public.buildings;
create policy "buildings_manage_admin"
  on public.buildings for all
  to authenticated
  using (public.current_app_role() = 'Administrator')
  with check (public.current_app_role() = 'Administrator');

-- ISSUES
-- Students: read campus facilities/public reports or their own reports; submit new reports
-- Maintenance Staff: read all operational reports; update progress/status on issues
-- Administrators: full access across all issues
drop policy if exists "issues_select_rbac" on public.issues;
create policy "issues_select_rbac"
  on public.issues for select
  to authenticated
  using (
    public.current_app_role() in ('Administrator', 'Maintenance Staff')
    or reporter_uid = public.current_app_uid()
    or category not in ('Mental Health', 'Medical Triage')
  );

drop policy if exists "issues_insert_authenticated" on public.issues;
create policy "issues_insert_authenticated"
  on public.issues for insert
  to authenticated
  with check (
    reporter_uid = public.current_app_uid()
  );

drop policy if exists "issues_update_staff_or_admin" on public.issues;
create policy "issues_update_staff_or_admin"
  on public.issues for update
  to authenticated
  using (
    public.current_app_role() in ('Administrator', 'Maintenance Staff')
  )
  with check (
    public.current_app_role() = 'Administrator'
    or (
      public.current_app_role() = 'Maintenance Staff'
      and status in ('assigned', 'in-progress', 'resolved')
    )
  );

drop policy if exists "issues_delete_admin" on public.issues;
create policy "issues_delete_admin"
  on public.issues for delete
  to authenticated
  using (public.current_app_role() = 'Administrator');

-- IMAGES
drop policy if exists "images_select_visible_issues" on public.images;
create policy "images_select_visible_issues"
  on public.images for select
  to authenticated
  using (
    exists (
      select 1 from public.issues i
      where i.id = images.issue_id
        and (
          public.current_app_role() in ('Administrator', 'Maintenance Staff')
          or i.reporter_uid = public.current_app_uid()
          or i.category not in ('Mental Health', 'Medical Triage')
        )
    )
  );

drop policy if exists "images_insert_by_role" on public.images;
create policy "images_insert_by_role"
  on public.images for insert
  to authenticated
  with check (
    (
      image_kind in ('issue', 'evidence')
      and exists (select 1 from public.issues i where i.id = images.issue_id)
    )
    or (
      image_kind = 'resolution'
      and public.current_app_role() in ('Maintenance Staff', 'Administrator')
    )
  );

-- UPDATES (status timeline + progress notes + corroborations)
drop policy if exists "updates_select_visible_issues" on public.updates;
create policy "updates_select_visible_issues"
  on public.updates for select
  to authenticated
  using (
    exists (
      select 1 from public.issues i
      where i.id = updates.issue_id
        and (
          public.current_app_role() in ('Administrator', 'Maintenance Staff')
          or i.reporter_uid = public.current_app_uid()
          or i.category not in ('Mental Health', 'Medical Triage')
        )
    )
  );

drop policy if exists "updates_insert_by_role" on public.updates;
create policy "updates_insert_by_role"
  on public.updates for insert
  to authenticated
  with check (
    public.current_app_role() in ('Administrator', 'Maintenance Staff')
    or (
      update_type in ('progress_note', 'corroboration')
      and exists (
        select 1 from public.issues i
        where i.id = updates.issue_id
          and (
            i.reporter_uid = public.current_app_uid()
            or i.category not in ('Mental Health', 'Medical Triage')
          )
      )
    )
  );

-- ASSIGNMENTS (viewable by staff/admin or issue reporter; writable only by Administrator)
drop policy if exists "assignments_select_rbac" on public.assignments;
create policy "assignments_select_rbac"
  on public.assignments for select
  to authenticated
  using (
    public.current_app_role() in ('Administrator', 'Maintenance Staff')
    or exists (
      select 1 from public.issues i
      where i.id = assignments.issue_id
        and i.reporter_uid = public.current_app_uid()
    )
  );

drop policy if exists "assignments_manage_admin" on public.assignments;
create policy "assignments_manage_admin"
  on public.assignments for all
  to authenticated
  using (public.current_app_role() = 'Administrator')
  with check (public.current_app_role() = 'Administrator');

-- NOTIFICATIONS
drop policy if exists "notifications_select_recipient" on public.notifications;
create policy "notifications_select_recipient"
  on public.notifications for select
  to authenticated
  using (
    public.current_app_role() = 'Administrator'
    or recipient_uid = public.current_app_uid()
    or recipient_role = public.current_app_role()
    or recipient_role = 'All'
  );

drop policy if exists "notifications_update_read_recipient" on public.notifications;
create policy "notifications_update_read_recipient"
  on public.notifications for update
  to authenticated
  using (
    public.current_app_role() = 'Administrator'
    or recipient_uid = public.current_app_uid()
    or recipient_role = public.current_app_role()
    or recipient_role = 'All'
  )
  with check (
    public.current_app_role() = 'Administrator'
    or recipient_uid = public.current_app_uid()
    or recipient_role = public.current_app_role()
    or recipient_role = 'All'
  );

drop policy if exists "notifications_insert_staff_or_admin" on public.notifications;
create policy "notifications_insert_staff_or_admin"
  on public.notifications for insert
  to authenticated
  with check (
    public.current_app_role() in ('Administrator', 'Maintenance Staff')
    or event_type = 'report_submitted'
  );

-- ----------------------------------------------------------------------------
-- 6. Seed Campus Buildings (Idempotent)
-- ----------------------------------------------------------------------------

insert into public.buildings (code, name, zone, lead_coordinator, hours, operational_state)
values
  ('TURING-HALL', 'Turing Hall', 'Engineering & Labs Quad', 'Marcus Vance · Lead Facilities Tech', '7:00 AM – 10:00 PM', 'open'),
  ('MEMORIAL-UNI', 'Memorial Union', 'Central Campus Core', 'Dr. Maya Lin · Campus Wellness', '24/7 Campus Dispatch', 'open'),
  ('NORTH-QUAD', 'North Quad Residence', 'North Campus Housing', 'Priya Nair · Electrical & Lighting', '24/7 Residential Support', 'high-demand'),
  ('ENG-LIBRARY', 'Engineering Library', 'Academic Commons', 'Elena Rostova, LPC', '7:30 AM – 11:30 PM', 'open'),
  ('WEST-HALL', 'West Hall Commons', 'West Campus Housing', 'Jordan Alvarez, MSW', '8:00 AM – 11:00 PM', 'open'),
  ('SOUTH-PAV', 'South Pavilion', 'Athletic & Student Services', 'Devon Brooks · Access Technicians', '6:30 AM – 9:30 PM', 'after-hours')
on conflict (name) do nothing;

-- ----------------------------------------------------------------------------
-- 7. Supabase Storage Bucket & Policies for Issue Images
-- ----------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'issue-images',
  'issue-images',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "issue_images_read_authenticated" on storage.objects;
create policy "issue_images_read_authenticated"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'issue-images');

drop policy if exists "issue_images_insert_authenticated" on storage.objects;
create policy "issue_images_insert_authenticated"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'issue-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "issue_images_delete_owner_or_admin" on storage.objects;
create policy "issue_images_delete_owner_or_admin"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'issue-images'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.current_app_role() = 'Administrator'
    )
  );
