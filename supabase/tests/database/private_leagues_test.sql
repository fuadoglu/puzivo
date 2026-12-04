BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions, pg_catalog;
SELECT plan(31);

\set owner '44554455-0000-4000-8000-000000000001'
\set player '44554455-0000-4000-8000-000000000002'
\set visitor '44554455-0000-4000-8000-000000000003'
\set outsider '44554455-0000-4000-8000-000000000004'
\set missing '44554455-0000-4000-8000-000000000005'

INSERT INTO auth.users (id) VALUES (:'owner'), (:'player'), (:'visitor'), (:'outsider');
INSERT INTO puzivo.profiles (id) VALUES (:'owner'), (:'player'), (:'visitor'), (:'outsider');
SELECT is((SELECT count(*) FROM pg_class WHERE relnamespace = 'puzivo'::regnamespace
  AND relname IN ('leagues','league_members','league_invites','league_invite_admissions','league_requests','league_write_limits')
  AND relrowsecurity), 6::bigint, 'all league tables enable RLS');
SELECT ok(NOT has_function_privilege('anon', 'public.puzivo_league_action(text,jsonb,text)', 'EXECUTE'), 'anon cannot execute league RPC');
SELECT ok(NOT has_function_privilege('service_role', 'public.puzivo_league_action(text,jsonb,text)', 'EXECUTE'),
  'service role has no player RPC grant');
SELECT ok(NOT has_table_privilege('authenticated', 'puzivo.league_invites', 'SELECT'), 'clients cannot read invite digests directly');
SELECT is((SELECT enabled FROM puzivo.private_sharing_settings), false, 'league migration leaves hosted sharing disabled');

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :'owner', true) AS claim \gset
SELECT public.puzivo_league_action('create', '{"name":"Puzzle circle","cadence":"weekly","privacy":"private"}',
  'create') -> 'body' ->> 'id' AS league \gset
SELECT is(public.puzivo_league_action('create', '{"privacy":"private","cadence":"weekly","name":"Puzzle circle"}',
  'create') -> 'body' ->> 'id', :'league', 'same-key creation is idempotent');
SELECT is(public.puzivo_league_action('create', '{"name":"Changed","cadence":"weekly","privacy":"private"}',
  'create') ->> 'status', '409', 'same key with a changed name is rejected');
SELECT is(public.puzivo_league_action('create', '{"name":"Public","cadence":"weekly","privacy":"public"}',
  'public') ->> 'status', '400', 'public league is rejected at the database boundary');
SELECT is(public.puzivo_league_action('detail', jsonb_build_object('id', :'league'), NULL) -> 'body' ->> 'role',
  'owner', 'creation atomically creates the owner membership');
SELECT is(public.puzivo_league_action('leave', jsonb_build_object('id', :'league'), 'leave') ->> 'status',
  '409', 'the owner cannot leave without transferring');
RESET ROLE;
SELECT throws_ok(format('INSERT INTO puzivo.league_members(league_id, player_id, role) VALUES (%L,%L,%L)',
  :'league', :'outsider', 'owner'), '23505', NULL, 'duplicate owner is rejected by the unique index');
SELECT throws_ok(format(
  'DO $d$ BEGIN UPDATE puzivo.leagues SET owner_id = %L WHERE id = %L; SET CONSTRAINTS puzivo.league_owner_is_member IMMEDIATE; END $d$',
  :'outsider', :'league'), '23503', NULL, 'deferred ownership constraint rejects orphaned ownership');

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :'player', true) AS claim \gset
SELECT is(public.puzivo_league_action('list', '{"after":null}', NULL) -> 'body', '[]'::jsonb,
  'unrelated signed player sees no private leagues');
SELECT is(public.puzivo_league_action('roster', jsonb_build_object('id', :'league', 'after', NULL), NULL)
  ->> 'status', '404', 'roster does not disclose membership to outsiders');
SELECT set_config('request.jwt.claim.sub', :'owner', true) AS claim \gset
SELECT to_char(now() AT TIME ZONE 'UTC' + interval '1 hour', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS expiry \gset
SELECT (body ->> 'id') AS invite, (body ->> 'token') AS secret FROM
  (SELECT public.puzivo_league_action('issue', jsonb_build_object('id', :'league', 'maxUses', 1, 'expiresAt', :'expiry'),
    'issue') -> 'body' AS body) AS issued \gset
SELECT is(public.puzivo_league_action('issue', jsonb_build_object('id', :'league', 'maxUses', 1, 'expiresAt', :'expiry'),
  'issue') ->> 'status', '409', 'invite issuance retry cannot return the token');
SELECT encode(sha256(convert_to(:'secret', 'UTF8')), 'hex') AS digest \gset
SELECT set_config('request.jwt.claim.sub', :'player', true) AS claim \gset
SELECT is(public.puzivo_league_action('redeem', jsonb_build_object('tokenHash', :'digest'), 'redeem') -> 'body' ->> 'role',
  'member', 'an admission creates an ordinary member');
SELECT is(public.puzivo_league_action('redeem', jsonb_build_object('tokenHash', :'digest'), 'retry') -> 'body' ->> 'id',
  :'league', 'an active member can retry an exhausted token');
SELECT is(public.puzivo_league_action('issue', jsonb_build_object('id', :'league', 'maxUses', 1, 'expiresAt', :'expiry'),
  'member-issue') ->> 'status', '403', 'a member cannot issue an invitation');
SELECT is(public.puzivo_league_action('update', jsonb_build_object('id', :'league', 'changes', '{"name":"Escalated"}'::jsonb),
  'member-update') ->> 'status', '403', 'a member cannot update private settings');
SELECT set_config('request.jwt.claim.sub', :'visitor', true) AS claim \gset
SELECT is(public.puzivo_league_action('redeem', jsonb_build_object('tokenHash', :'digest'), 'visitor') ->> 'status',
  '404', 'exhausted invitation cannot admit another player');
RESET ROLE;
SELECT is((SELECT uses FROM puzivo.league_invites WHERE id = :'invite'), 1, 'duplicate redemption consumed one use');
SELECT id AS member FROM puzivo.league_members WHERE league_id = :'league' AND player_id = :'player' \gset

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :'owner', true) AS claim \gset
SELECT is(public.puzivo_league_action('role', jsonb_build_object('id', :'league', 'memberId', :'member', 'role', 'admin'),
  'promote') -> 'body' ->> 'id', :'member', 'owner may promote a scoped member');
SELECT set_config('request.jwt.claim.sub', :'player', true) AS claim \gset
SELECT public.puzivo_league_action('issue', jsonb_build_object('id', :'league', 'maxUses', 2, 'expiresAt', :'expiry'),
  'admin-issue') -> 'body' ->> 'id' AS admin_invite \gset
SELECT ok(:'admin_invite'::uuid IS NOT NULL, 'league admin may issue invites');
SELECT set_config('request.jwt.claim.sub', :'owner', true) AS claim \gset
SELECT is(public.puzivo_league_action('role', jsonb_build_object('id', :'league', 'memberId', :'member', 'role', 'member'),
  'demote') ->> 'status', '200', 'owner can demote league admin');
RESET ROLE;
SELECT ok((SELECT revoked_at IS NOT NULL FROM puzivo.league_invites WHERE id = :'admin_invite'),
  'demotion permanently revokes outstanding invites issued as admin');

SET LOCAL ROLE authenticated;
SELECT is(public.puzivo_league_action('transfer', jsonb_build_object('id', :'league', 'memberId', :'member'),
  'transfer') ->> 'status', '200', 'owner can transfer to a member');
SELECT is(public.puzivo_league_action('transfer', jsonb_build_object('id', :'league', 'memberId', :'member'),
  'transfer') ->> 'status', '200', 'same-key transfer acknowledges without a second transfer');
SELECT is(public.puzivo_league_action('detail', jsonb_build_object('id', :'league'), NULL) -> 'body' ->> 'role',
  'admin', 'previous owner is demoted to admin');
RESET ROLE;
SET CONSTRAINTS puzivo.league_owner_is_member IMMEDIATE;
SELECT is((SELECT owner_id FROM puzivo.leagues WHERE id = :'league'), :'player'::uuid,
  'deferred constraint passes with the new owner');
SELECT is((SELECT count(*) FROM puzivo.league_members WHERE league_id = :'league' AND role = 'owner'), 1::bigint,
  'transfer leaves exactly one active owner');

INSERT INTO puzivo.league_write_limits VALUES (:'outsider', date_trunc('minute', clock_timestamp()) + interval '1 minute', 60)
  ON CONFLICT (actor_id) DO UPDATE SET attempts = 60, window_start = excluded.window_start;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :'outsider', true) AS claim \gset
SELECT is(public.puzivo_league_action('create', '{"name":"Limited","cadence":"weekly","privacy":"private"}',
  'limited') ->> 'status', '429', 'direct RPC applies the write quota');
RESET ROLE;

SELECT * FROM finish(true);
ROLLBACK;
