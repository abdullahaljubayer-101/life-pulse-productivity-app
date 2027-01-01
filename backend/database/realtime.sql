-- Lets people of Life Pulse listen on the private channels of their own groups. Run it once in the SQL editor of the
-- shared Supabase project. A second run changes nothing.
--
-- Both rules are only about channel names that start with "life-pulse:". No table, key, publication or policy of my
-- other apps is touched. The role of the app may not do this, so it is not a migration.

begin;

-- Somebody with a pass of the API may listen on the channels that the pass names. Nobody may send, because there is no
-- policy for that. The API sends with its secret key, which needs none.
drop policy if exists "life pulse: listen with a pass" on realtime.messages;
create policy "life pulse: listen with a pass" on realtime.messages
for select to anon
using (
  realtime.messages.extension = 'broadcast'
  and (select realtime.topic()) like 'life-pulse:%'
  and coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb -> 'life_pulse_channels' ? (select realtime.topic()), false)
);

-- If another app gets a wide policy later, like "everybody may read all channels", this one still keeps the channels of
-- Life Pulse closed. For every other channel name, it says yes and changes nothing.
drop policy if exists "life pulse: nobody else" on realtime.messages;
create policy "life pulse: nobody else" on realtime.messages
as restrictive for all to public
using (
  coalesce((select realtime.topic()), '') not like 'life-pulse:%'
  or (
    realtime.messages.extension = 'broadcast'
    and coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb -> 'life_pulse_channels' ? (select realtime.topic()), false)
  )
)
with check (coalesce((select realtime.topic()), '') not like 'life-pulse:%');

commit;

-- To take it back:
-- drop policy "life pulse: listen with a pass" on realtime.messages;
-- drop policy "life pulse: nobody else" on realtime.messages;
