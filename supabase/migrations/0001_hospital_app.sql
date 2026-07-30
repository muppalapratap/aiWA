-- JP Super Speciality Hospital: Supabase schema migration
-- Apply with `supabase db push` after linking this repository to your Supabase project.

create table if not exists patients (
  phone text primary key, name text not null, age text,
  known_conditions text, registered_date text
);

create table if not exists doctors (
  name text primary key, specialty text, days text, slots text
);

create table if not exists appointments (
  id text primary key, patient_name text not null, phone text not null,
  doctor text not null, date text not null, time text not null,
  health_issue text, status text not null default 'pending', created_at text
);

create table if not exists users (
  username text primary key, email text unique not null, password_hash text not null,
  role text not null check (role in ('admin', 'staff', 'doctor')),
  status text not null default 'pending', created_at text, approved_at text
);

create table if not exists approval_requests (
  id text primary key, username text not null references users(username) on delete cascade,
  requested_role text not null check (requested_role in ('staff', 'doctor')),
  target_role text not null check (target_role in ('doctor', 'admin')),
  status text not null default 'pending', created_at text, resolved_at text, resolved_by text
);

create index if not exists appointments_date_idx on appointments(date);
create index if not exists appointments_phone_idx on appointments(phone);
create index if not exists approval_requests_target_status_idx on approval_requests(target_role, status);

alter table patients enable row level security;
alter table doctors enable row level security;
alter table appointments enable row level security;
alter table users enable row level security;
alter table approval_requests enable row level security;
