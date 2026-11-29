-- Growth Center schema. Paste into Supabase → SQL Editor → Run. The app seeds itself on first load.
create table if not exists campaigns (
  id text primary key, name text not null, channel text not null, bet text not null default 'Non-bet',
  owner_id text not null, budget numeric not null default 0, in_kind numeric not null default 0,
  status text not null default 'active' check (status in ('active','paused','stopped')),
  planned_showup numeric not null default 0.8, plan_confirmed numeric not null default 0,
  kind text not null default 'standard' check (kind in ('standard','tickets','contingent')),
  notes text default '', updated_at timestamptz default now()
);
create table if not exists daily_metrics (
  campaign_id text not null references campaigns(id) on delete cascade, date date not null,
  spend numeric default 0, impressions int default 0, clicks int default 0, sessions int default 0, identified int default 0,
  registrations int default 0, confirmations int default 0, cancellations int default 0, opt_outs int default 0, engaged int default 0,
  tickets_sold int default 0, colleges_signed int default 0, referral_confirms int default 0,
  primary key (campaign_id, date)
);
create table if not exists tasks (
  id text primary key, title text not null, campaign_id text references campaigns(id) on delete set null,
  owner_id text not null, deadline date, priority text default 'medium' check (priority in ('high','medium','low')),
  status text default 'todo' check (status in ('todo','doing','done')), rationale text default '',
  source text default 'manual', created_at timestamptz default now(), updated_at timestamptz
);
-- The app talks to Supabase only from server routes using the service-role key. Lock the tables to everyone else.
alter table campaigns enable row level security;
alter table daily_metrics enable row level security;
alter table tasks enable row level security;
