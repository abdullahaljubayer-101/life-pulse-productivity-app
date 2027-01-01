-- The server for live channels keeps its own settings here.
create schema if not exists _realtime;
alter schema _realtime owner to supabase_admin;

-- A table of another app whose changes are sent live.
do $$ begin
  if not exists (select from pg_publication where pubname = 'supabase_realtime') then create publication supabase_realtime; end if;
end $$;
create schema another_app;
create table another_app.news (id integer primary key, title text not null);
grant usage on schema another_app to anon, postgres;
grant select on another_app.news to anon;
grant insert on another_app.news to postgres;
alter publication supabase_realtime add table another_app.news;
