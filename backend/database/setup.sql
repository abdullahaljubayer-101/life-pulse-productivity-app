-- Prepares the shared Supabase project for Life Pulse. Run it once, as "postgres", in the SQL editor of Supabase.
-- Before that, replace CHANGE_ME with a long random password: openssl rand -hex 32
--
-- It makes one role and one schema. My other apps in this project are not touched, and nothing is added to auth.users.
-- The tables come after this, with: npm run migrate --workspace backend

create role life_pulse_app with login password 'CHANGE_ME';

-- Only somebody who belongs to a role may make a schema for it.
grant life_pulse_app to postgres;

create schema life_pulse authorization life_pulse_app;
