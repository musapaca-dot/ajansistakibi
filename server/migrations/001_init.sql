create extension if not exists pgcrypto;

create table departments (
  id uuid primary key default gen_random_uuid(),
  name text not null unique
);

create table clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text not null unique,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

create table brands (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references clients(id) on delete cascade,
  name text not null,
  code text not null,
  created_at timestamptz not null default now(),
  unique (client_id, code)
);

create table users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  name text not null,
  title text,
  password_hash text not null,
  role text not null default 'member' check (role in ('admin','manager','traffic','member','client')),
  department_id uuid references departments(id) on delete set null,
  client_id uuid references clients(id) on delete cascade,
  weekly_capacity_hours numeric not null default 40,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table campaigns (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references brands(id) on delete cascade,
  name text not null,
  start_date date,
  end_date date,
  status text not null default 'active' check (status in ('planned','active','done','archived')),
  created_at timestamptz not null default now()
);

create table job_counters (
  prefix text not null,
  year int not null,
  n int not null default 0,
  primary key (prefix, year)
);

create table jobs (
  id uuid primary key default gen_random_uuid(),
  job_no text not null unique,
  client_id uuid not null references clients(id),
  brand_id uuid not null references brands(id),
  campaign_id uuid references campaigns(id) on delete set null,
  title text not null,
  job_type text not null default 'genel',
  stage text not null default 'brief' check (stage in ('brief','fikir','ic_onay','musteri_sunumu','revizyon','final','yayin','kapandi')),
  priority text not null default 'normal' check (priority in ('dusuk','normal','yuksek','acil')),
  revision_limit int not null default 3,
  due_date date,
  owner_id uuid references users(id) on delete set null,
  brief jsonb not null default '{}'::jsonb,
  brief_status text not null default 'taslak' check (brief_status in ('taslak','gonderildi','onaylandi')),
  brief_approved_by uuid references users(id),
  brief_approved_at timestamptz,
  created_by uuid references users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on jobs (client_id);
create index on jobs (stage);

create table job_members (
  job_id uuid not null references jobs(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  primary key (job_id, user_id)
);

create table tasks (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references jobs(id) on delete cascade,
  parent_id uuid references tasks(id) on delete cascade,
  title text not null,
  description text not null default '',
  status text not null default 'yapilacak' check (status in ('yapilacak','yapiliyor','kontrolde','tamam')),
  priority text not null default 'normal' check (priority in ('dusuk','normal','yuksek','acil')),
  start_date date,
  due_date date,
  estimate_hours numeric,
  recurrence text check (recurrence in ('gunluk','haftalik','aylik')),
  position double precision not null default 0,
  created_by uuid references users(id),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
create index on tasks (job_id);

create table task_assignees (
  task_id uuid not null references tasks(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  primary key (task_id, user_id)
);

create table task_dependencies (
  task_id uuid not null references tasks(id) on delete cascade,
  depends_on_id uuid not null references tasks(id) on delete cascade,
  primary key (task_id, depends_on_id),
  check (task_id <> depends_on_id)
);

create table comments (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null check (entity_type in ('job','task')),
  entity_id uuid not null,
  author_id uuid not null references users(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);
create index on comments (entity_type, entity_id);

create table time_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  job_id uuid not null references jobs(id) on delete cascade,
  task_id uuid references tasks(id) on delete set null,
  date date not null,
  minutes int not null default 0 check (minutes >= 0),
  note text not null default '',
  running_since timestamptz,
  status text not null default 'taslak' check (status in ('taslak','gonderildi','onaylandi','reddedildi')),
  reviewed_by uuid references users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index on time_entries (user_id, date);
create index on time_entries (job_id);

create table holidays (
  date date primary key,
  name text not null,
  half_day boolean not null default false
);

create table absences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  start_date date not null,
  end_date date not null,
  kind text not null default 'izin',
  check (end_date >= start_date)
);

create table assets (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references jobs(id) on delete cascade,
  task_id uuid references tasks(id) on delete set null,
  title text not null,
  status text not null default 'ic_inceleme' check (status in ('ic_inceleme','ic_onayli','musteri_incelemesi','revizyon_istendi','onaylandi')),
  round int not null default 0,
  locked_version_id uuid,
  created_by uuid references users(id),
  created_at timestamptz not null default now()
);
create index on assets (job_id);

create table asset_versions (
  id uuid primary key default gen_random_uuid(),
  asset_id uuid not null references assets(id) on delete cascade,
  version int not null,
  file_key text not null,
  file_name text not null,
  mime text not null,
  size bigint not null,
  uploaded_by uuid references users(id),
  created_at timestamptz not null default now(),
  unique (asset_id, version)
);

create table annotations (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references asset_versions(id) on delete cascade,
  author_id uuid references users(id) on delete set null,
  author_name text not null,
  x double precision,
  y double precision,
  page int,
  time_sec double precision,
  body text not null,
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);

create table approvals (
  id uuid primary key default gen_random_uuid(),
  asset_id uuid not null references assets(id) on delete cascade,
  version_id uuid not null references asset_versions(id) on delete cascade,
  stage text not null check (stage in ('ic','musteri')),
  decision text not null check (decision in ('onay','revizyon')),
  by_user_id uuid references users(id) on delete set null,
  by_name text not null,
  note text not null default '',
  created_at timestamptz not null default now()
);

create table share_links (
  token text primary key,
  asset_id uuid not null references assets(id) on delete cascade,
  created_by uuid references users(id),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  title text not null,
  link text not null default '',
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index on notifications (user_id, read_at);
