BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions, pg_catalog;
SELECT plan(36);

\set owner '42424242-4242-4242-8242-424242424201'
\set player '42424242-4242-4242-8242-424242424202'
\set outsider '42424242-4242-4242-8242-424242424203'
\set unknown '42424242-4242-4242-8242-424242424204'
\set asset '42424242-4242-4242-8242-424242424210'

INSERT INTO auth.users (id) VALUES (:'owner'), (:'player'), (:'outsider');
INSERT INTO puzivo.profiles (id) VALUES (:'owner'), (:'player'), (:'outsider');
INSERT INTO puzivo.private_sharing_eligibility VALUES
  (:'owner', now() + interval '1 day'), (:'player', now() + interval '1 day');
INSERT INTO puzivo.private_uploads (id, owner_id, asset_version, upload_consented_at, expires_at)
VALUES (:'asset', :'owner', 3, now() - interval '1 hour', now() + interval '1 day');

SELECT is((SELECT enabled FROM puzivo.private_sharing_settings), false, 'clean migration defaults sharing off');
SELECT ok((SELECT count(*) >= 8 AND bool_and(relrowsecurity) FROM pg_class WHERE relnamespace = 'puzivo'::regnamespace
  AND starts_with(relname, 'private_') AND relkind = 'r'), 'every private media and sharing table enables RLS');
SELECT ok(NOT has_schema_privilege('authenticated', 'puzivo', 'USAGE'), 'authenticated role cannot access internal data schema');
SELECT ok(NOT has_table_privilege('authenticated', 'puzivo.private_puzzle_invites', 'SELECT'), 'invitation hashes have no client select');
SELECT ok(NOT has_function_privilege('anon', 'public.puzivo_private_sharing(text,jsonb,text)', 'EXECUTE'), 'anon cannot execute the RPC');
SELECT ok(NOT has_function_privilege('service_role', 'public.puzivo_private_sharing(text,jsonb,text)', 'EXECUTE'), 'service key cannot execute the player RPC');
SELECT throws_ok(format(
  'UPDATE puzivo.private_uploads SET state = %L WHERE id = %L', 'approved', :'asset'),
  '23514', NULL, 'approval requires sanitization and moderation');

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :'owner', true) AS claim \gset
SELECT is(public.puzivo_private_sharing('create',
  jsonb_build_object('assetId', :'asset', 'grid', '2x3', 'leagueId', NULL, 'shareConsent', true), 'create') ->> 'status',
  '503', 'direct caller cannot bypass the disabled switch');
RESET ROLE;
UPDATE puzivo.private_sharing_settings SET enabled = true;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :'player', true) AS claim \gset
SELECT is(public.puzivo_private_sharing('create',
  jsonb_build_object('assetId', :'asset', 'grid', '2x3', 'leagueId', NULL, 'shareConsent', true), 'cross-create') ->> 'status',
  '404', 'a different eligible player cannot use an owner upload');
SELECT set_config('request.jwt.claim.sub', :'owner', true) AS claim \gset
SELECT is(public.puzivo_private_sharing('create',
  jsonb_build_object('assetId', :'asset', 'grid', '2x3', 'leagueId', NULL, 'shareConsent', false), 'no-consent') ->> 'status',
  '400', 'consent must be explicit through direct RPC');
SELECT is(public.puzivo_private_sharing('create',
  jsonb_build_object('assetId', :'asset', 'grid', '2x3', 'leagueId', :'unknown', 'shareConsent', true), 'league') ->> 'status',
  '503', 'league publishing remains gated');
SELECT public.puzivo_private_sharing('create',
  jsonb_build_object('assetId', :'asset', 'grid', '2x3', 'leagueId', NULL, 'shareConsent', true), 'create') -> 'body' ->> 'id' AS puzzle \gset
SELECT is(public.puzivo_private_sharing('create',
  jsonb_build_object('assetId', :'asset', 'grid', '2x3', 'leagueId', NULL, 'shareConsent', true), 'create') -> 'body' ->> 'id',
  :'puzzle', 'create retries reuse the same row');
SELECT is(public.puzivo_private_sharing('create',
  jsonb_build_object('assetId', :'asset', 'grid', '3x4', 'leagueId', NULL, 'shareConsent', true), 'create') ->> 'status',
  '409', 'same key cannot change puzzle payload');
SELECT is(public.puzivo_private_sharing('status', jsonb_build_object('id', :'puzzle'), NULL) -> 'body' ->> 'status',
  'pending', 'owner sees quarantine status');
SELECT is(public.puzivo_private_sharing('play', jsonb_build_object('id', :'puzzle'), NULL) ->> 'status',
  '404', 'owner cannot play while the upload is in quarantine');
SELECT is(public.puzivo_private_sharing('issue', jsonb_build_object('id', :'puzzle', 'maxUses', 1, 'expiresAt',
  to_char(now() AT TIME ZONE 'UTC' + interval '1 hour', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')), 'pending-invite') ->> 'status',
  '404', 'owner cannot issue a token before approval');
RESET ROLE;
SELECT throws_ok(format('UPDATE puzivo.private_puzzles SET grid = %L WHERE id = %L', '8x12', :'puzzle'),
  '23514', NULL, 'stored puzzle grid cannot be changed after creation');
UPDATE puzivo.private_uploads SET state = 'approved', sanitized_at = now() - interval '10 minutes',
  moderated_at = now() - interval '5 minutes' WHERE id = :'asset';

SET LOCAL ROLE authenticated;
SELECT is(public.puzivo_private_sharing('play', jsonb_build_object('id', :'puzzle'), NULL) -> 'body' ->> 'mediaId',
  :'asset', 'moderation plus sanitization permits owner metadata');
SELECT is(public.puzivo_private_sharing('issue', jsonb_build_object('id', :'puzzle', 'maxUses', 1, 'expiresAt',
  to_char(now() AT TIME ZONE 'UTC' + interval '2 days', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')), 'long') ->> 'status',
  '400', 'invites cannot outlive puzzles');
SELECT (body ->> 'id') AS invite, (body ->> 'token') AS token FROM
  (SELECT public.puzivo_private_sharing('issue', jsonb_build_object('id', :'puzzle', 'maxUses', 1, 'expiresAt',
    to_char(now() AT TIME ZONE 'UTC' + interval '1 hour', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')), 'issue') -> 'body' AS body) AS issued \gset
SELECT is(public.puzivo_private_sharing('issue', jsonb_build_object('id', :'puzzle', 'maxUses', 1, 'expiresAt',
  to_char(now() AT TIME ZONE 'UTC' + interval '1 hour', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')), 'issue') ->> 'status',
  '409', 'issue retries cannot recover a stored token');
SELECT encode(sha256(convert_to(:'token', 'UTF8')), 'hex') AS token_hash \gset
SELECT set_config('request.jwt.claim.sub', :'outsider', true) AS claim \gset
SELECT is(public.puzivo_private_sharing('redeem', jsonb_build_object('tokenHash', :'token_hash'), 'outsider') ->> 'status',
  '403', 'known token cannot bypass audience eligibility');
SELECT set_config('request.jwt.claim.sub', :'player', true) AS claim \gset
SELECT is(public.puzivo_private_sharing('status', jsonb_build_object('id', :'puzzle'), NULL) ->> 'status',
  '404', 'non-owner cannot see processing state');
SELECT is(public.puzivo_private_sharing('play', jsonb_build_object('id', :'puzzle'), NULL) ->> 'status',
  '404', 'an eligible player without a grant sees no play metadata');
SELECT is(public.puzivo_private_sharing('revoke_invite', jsonb_build_object('id', :'puzzle', 'targetId', :'invite'), 'cross-revoke') ->> 'status',
  '404', 'non-owner cannot revoke an invite by ID');
SELECT public.puzivo_private_sharing('redeem', jsonb_build_object('tokenHash', :'token_hash'), 'redeem')
  -> 'body' ->> 'grantId' AS grant \gset
SELECT is(public.puzivo_private_sharing('redeem', jsonb_build_object('tokenHash', :'token_hash'), 'redeem-again')
  -> 'body' ->> 'grantId', :'grant', 'same recipient reuses the grant after cap is reached');
SELECT is(public.puzivo_private_sharing('play', jsonb_build_object('id', :'puzzle'), NULL) -> 'body' ->> 'id',
  :'puzzle', 'live grant permits frozen metadata');
RESET ROLE;
SELECT is((SELECT uses FROM puzivo.private_puzzle_invites WHERE id = :'invite'), 1, 'one grant spends exactly one use');
INSERT INTO puzivo.private_sharing_blocks VALUES (:'player', :'owner');
SET LOCAL ROLE authenticated;
SELECT is(public.puzivo_private_sharing('play', jsonb_build_object('id', :'puzzle'), NULL) ->> 'status', '404',
  'recipient-side block denies granted play');
RESET ROLE;
DELETE FROM puzivo.private_sharing_blocks WHERE blocker_id = :'player';

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :'owner', true) AS claim \gset
SELECT is(public.puzivo_private_sharing('revoke_grant', jsonb_build_object('id', :'unknown', 'targetId', :'grant'), 'wrong-scope') ->> 'status',
  '404', 'grant identifiers cannot be used outside the parent puzzle');
SELECT is(public.puzivo_private_sharing('revoke_grant', jsonb_build_object('id', :'puzzle', 'targetId', :'grant'), 'grant-cutoff') ->> 'status',
  '200', 'owner revokes a grant');
SELECT set_config('request.jwt.claim.sub', :'player', true) AS claim \gset
SELECT is(public.puzivo_private_sharing('redeem', jsonb_build_object('tokenHash', :'token_hash'), 'redeem')
  ->> 'status', '404', 'grant revocation defeats replay of a committed idempotency key');
SELECT is(public.puzivo_private_sharing('play', jsonb_build_object('id', :'puzzle'), NULL) ->> 'status',
  '404', 'revoked grant immediately denies metadata');
RESET ROLE;

UPDATE puzivo.private_sharing_settings SET enabled = false;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', :'owner', true) AS claim \gset
SELECT is(public.puzivo_private_sharing('play', jsonb_build_object('id', :'puzzle'), NULL) ->> 'status',
  '503', 'kill switch disables play for an eligible former owner');
SELECT is(public.puzivo_private_sharing('delete', jsonb_build_object('id', :'puzzle'), 'delete') ->> 'status',
  '200', 'owner privacy cutoff stays available during shutdown');
SELECT is(public.puzivo_private_sharing('status', jsonb_build_object('id', :'puzzle'), NULL) -> 'body' ->> 'status',
  'revoked', 'owner sees the recorded purge request');
RESET ROLE;
SELECT throws_ok(format('UPDATE puzivo.private_puzzles SET purge_requested_at = NULL WHERE id = %L', :'puzzle'),
  '23514', NULL, 'puzzle revocation cannot be undone by clearing the purge timestamp');

SELECT * FROM finish(true);
ROLLBACK;
