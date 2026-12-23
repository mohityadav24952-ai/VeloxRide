-- Runs on every start; every statement is safe to repeat.
-- A separate schema keeps these tables out of Supabase's public REST API.
create schema if not exists velox;

create table if not exists velox.users (
    id uuid primary key default gen_random_uuid(),
    firstname text not null,
    lastname text not null default '',
    email text not null unique,
    password text not null,
    password_changed_at timestamptz not null default to_timestamp(0),
    created_at timestamptz not null default now()
);

-- Google's id for the account. A password of '!' means none is set.
alter table velox.users add column if not exists google_sub text unique;

create table if not exists velox.captains (
    id uuid primary key default gen_random_uuid(),
    firstname text not null,
    lastname text not null default '',
    email text not null unique,
    password text not null,
    vehicle_type text not null check (vehicle_type in ('car', 'moto', 'auto')),
    vehicle_color text not null,
    vehicle_plate text not null,
    vehicle_capacity int not null check (vehicle_capacity between 1 and 8),
    upi_id text,
    status text not null default 'inactive' check (status in ('active', 'inactive')),
    connected boolean not null default false,
    lat double precision,
    lng double precision,
    located_at timestamptz,
    rating_sum int not null default 0,
    rating_count int not null default 0,
    is_demo boolean not null default false,
    blocked boolean not null default false,
    password_changed_at timestamptz not null default to_timestamp(0),
    created_at timestamptz not null default now()
);

create table if not exists velox.promos (
    code text primary key,
    kind text not null check (kind in ('percent', 'flat')),
    value int not null check (value > 0 and (kind = 'flat' or value <= 100)),
    max_discount int,           -- for 'percent', in rupees
    min_fare int not null default 0,
    usage_limit int,            -- all riders together; null = no limit
    active boolean not null default true,
    expires_at timestamptz,
    created_at timestamptz not null default now()
);

insert into velox.promos (code, kind, value, max_discount) values ('WELCOME50', 'percent', 50, 60)
    on conflict do nothing;

create table if not exists velox.rides (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references velox.users (id),
    captain_id uuid references velox.captains (id),
    pickup text not null,
    pickup_lat double precision not null,
    pickup_lng double precision not null,
    destination text not null,
    destination_lat double precision not null,
    destination_lng double precision not null,
    vehicle_type text not null check (vehicle_type in ('car', 'moto', 'auto')),
    fare int not null,  -- what the rider pays, after the discount
    discount int not null default 0,  -- covered by VeloxRide, still earned by the captain
    promo_code text references velox.promos (code),
    distance int not null,  -- metres
    duration int not null,  -- seconds
    route jsonb not null default '[]',  -- [[lat, lng], ...]
    status text not null default 'pending'
        check (status in ('scheduled', 'pending', 'accepted', 'ongoing', 'completed', 'cancelled')),
    cancelled_by text check (cancelled_by in ('user', 'captain', 'system')),
    otp text not null,
    otp_attempts int not null default 0,
    payment_status text not null default 'unpaid' check (payment_status in ('unpaid', 'paid')),
    payment_method text check (payment_method in ('cash', 'upi', 'online')),
    payment_id text,
    order_id text,
    rating int check (rating between 1 and 5),
    feedback text,
    share_token text unique,
    scheduled_for timestamptz,
    searching_since timestamptz not null default now(),
    created_at timestamptz not null default now(),
    completed_at timestamptz
);

-- The database itself guarantees one active ride per rider and per captain.
create unique index if not exists one_active_ride_per_user
    on velox.rides (user_id) where status in ('pending', 'accepted', 'ongoing');
-- A captain has two places: the second is only used by shared rides.
alter table velox.rides add column if not exists shared boolean not null default false;
alter table velox.rides add column if not exists seat int not null default 0 check (seat in (0, 1));
alter table velox.rides add column if not exists pool_id uuid;      -- the same for both halves of a shared trip
alter table velox.rides add column if not exists solo_fare int;     -- restored if the other rider leaves before the start
alter table velox.rides add column if not exists solo_discount int;
drop index if exists velox.one_active_ride_per_captain;
create unique index if not exists one_active_ride_per_seat
    on velox.rides (captain_id, seat) where status in ('accepted', 'ongoing');
create index if not exists rides_by_pool on velox.rides (pool_id) where pool_id is not null;
create index if not exists rides_by_date on velox.rides (created_at);
create index if not exists rides_by_user on velox.rides (user_id, created_at desc);
create index if not exists rides_by_captain on velox.rides (captain_id, created_at desc);

-- Which captains were offered a ride, and who declined it.
create table if not exists velox.ride_offers (
    ride_id uuid not null references velox.rides (id) on delete cascade,
    captain_id uuid not null references velox.captains (id) on delete cascade,
    declined boolean not null default false,
    primary key (ride_id, captain_id)
);

create table if not exists velox.messages (
    id uuid primary key default gen_random_uuid(),
    ride_id uuid not null references velox.rides (id) on delete cascade,
    sender text not null check (sender in ('user', 'captain')),
    body text not null,
    created_at timestamptz not null default clock_timestamp()
);
create index if not exists messages_by_ride on velox.messages (ride_id, created_at);

-- Only a hash is stored, so a leaked table cannot be used to reset passwords.
create table if not exists velox.password_resets (
    token_hash text primary key,
    role text not null check (role in ('user', 'captain')),
    account_id uuid not null,
    expires_at timestamptz not null
);

create table if not exists velox.revoked_tokens (
    jti text primary key,
    expires_at timestamptz not null
);

create table if not exists velox.push_subscriptions (
    endpoint text not null,
    role text not null check (role in ('user', 'captain')),
    account_id uuid not null,
    p256dh text not null,
    auth text not null,
    lang text not null default 'en',
    primary key (endpoint, role)
);
create index if not exists push_by_account on velox.push_subscriptions (role, account_id);

create table if not exists velox.settings (
    name text primary key,
    value jsonb not null
);

alter table velox.users enable row level security;
alter table velox.captains enable row level security;
alter table velox.rides enable row level security;
alter table velox.ride_offers enable row level security;
alter table velox.promos enable row level security;
alter table velox.messages enable row level security;
alter table velox.password_resets enable row level security;
alter table velox.revoked_tokens enable row level security;
alter table velox.push_subscriptions enable row level security;
alter table velox.settings enable row level security;
