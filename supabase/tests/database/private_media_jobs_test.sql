BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions, pg_catalog;
SELECT plan(24);

\set actor 'af140000-0000-4000-8000-000000000001'
\set upload 'af140000-0000-4000-8000-000000000002'
\set resize 'af140000-0000-4000-8000-000000000003'
\set purge 'af140000-0000-4000-8000-000000000004'
INSERT INTO auth.users(id) VALUES (:'actor');
INSERT INTO puzivo.profiles(id) VALUES (:'actor');
INSERT INTO puzivo.private_uploads(id, owner_id, asset_version, upload_consented_at, expires_at)
  VALUES (:'upload', :'actor', 1, now(), now() + interval '1 day');
SELECT ok((SELECT count(*) = 2 FROM pg_class WHERE relrowsecurity AND relnamespace = 'puzivo'::regnamespace
  AND relname IN ('private_media_jobs','private_media_variants')), 'processing relations are private by default');
SELECT ok(NOT has_table_privilege('authenticated','puzivo.private_media_jobs','INSERT'), 'clients cannot enqueue or lease a job by table access');
SELECT ok(NOT has_table_privilege('service_role','puzivo.private_media_variants','SELECT'), 'the broad API role cannot see object keys');
INSERT INTO puzivo.private_media_jobs(id,upload_id,asset_version,job_type) VALUES
  (:'resize',:'upload',1,'sanitize'), (:'purge',:'upload',1,'purge');
SELECT throws_ok(format('INSERT INTO puzivo.private_media_jobs(upload_id,asset_version,job_type) VALUES (%L,1,%L)',:'upload','sanitize'),
  '23505', NULL, 'only one sanitize job per upload revision');
SELECT format('INSERT INTO puzivo.private_media_variants(upload_id,asset_version,kind,width,height,byte_size,sha256,object_key)
  VALUES (%L,1,%%L,%%s,%%s,1000,repeat(''a'',64),%%L)', :'upload') AS insert_variant \gset
SELECT 'private/' || :'upload' || '/1/master/' || repeat('a',64) || '.webp' AS master \gset
SELECT 'private/' || :'upload' || '/1/thumbnail/' || repeat('a',64) || '.webp' AS thumb \gset
SELECT throws_ok(format(:'insert_variant','master',960,1440,:'master'), '23514', NULL, 'finished products require a running sanitize job');
SELECT throws_ok(format('UPDATE puzivo.private_media_jobs SET state = %L, attempts=1, lease_digest=sha256(convert_to(''lease'', ''UTF8'')),
  lease_until=clock_timestamp() + interval ''1 hour'' WHERE id = %L','running',:'resize'), '23514', NULL, 'lease length is bounded');
SELECT throws_ok(format('UPDATE puzivo.private_media_jobs SET state = %L, attempts=1, lease_digest=sha256(convert_to(''lease'', ''UTF8'')),
  lease_until=clock_timestamp() + interval ''1 minute'' WHERE id = %L','running',:'purge'), '23514', NULL, 'a live quarantined upload cannot be purged');
UPDATE puzivo.private_media_jobs SET state='running', attempts=1, lease_digest=sha256(convert_to('resize', 'UTF8')),
  lease_until=clock_timestamp() + interval '5 minutes' WHERE id=:'resize';
SELECT throws_ok(format('UPDATE puzivo.private_media_jobs SET state = %L, lease_digest = NULL, lease_until = NULL WHERE id = %L','complete',:'resize'),
  '23514', 'Media job work products are incomplete', 'sanitize completion requires the variants');
SELECT throws_ok(format(:'insert_variant','master',960,1440,'catalog/shared.webp'), '23514', NULL, 'an object key cannot escape its private scope');
SELECT throws_ok(format(:'insert_variant','master',960,1000,:'master'), '23514', NULL, 'derived media geometry must stay portrait');
SELECT lives_ok(format(:'insert_variant','master',960,1440,:'master'), 'a running sanitize job can record its master');
SELECT lives_ok(format(:'insert_variant','thumbnail',160,240,:'thumb'), 'a running sanitize job can record its thumbnail');
SELECT throws_ok(format(:'insert_variant','master',960,1440,:'master'), '23505', NULL, 'only one master can exist per upload revision');
UPDATE puzivo.private_media_jobs SET state='complete', lease_digest=NULL, lease_until=NULL WHERE id=:'resize';
SELECT is((SELECT state FROM puzivo.private_media_jobs WHERE id=:'resize'), 'complete', 'complete after both private variants are recorded');
SELECT throws_ok(format('DELETE FROM puzivo.private_uploads WHERE id = %L', :'upload'), '23514', NULL, 'a live private object cannot disappear from the registry');
SELECT throws_ok(format('UPDATE puzivo.private_media_variants SET purged_at = clock_timestamp() WHERE upload_id = %L',:'upload'),
  '23514', NULL, 'purge metadata requires a running purge job');
UPDATE puzivo.private_uploads SET state='withdrawn' WHERE id=:'upload';
UPDATE puzivo.private_media_jobs SET state='running', attempts=1, lease_digest=sha256(convert_to('purge', 'UTF8')),
  lease_until=clock_timestamp() + interval '5 minutes' WHERE id=:'purge';
SELECT throws_ok(format('UPDATE puzivo.private_media_jobs SET state = %L, lease_digest = NULL, lease_until = NULL WHERE id = %L','complete',:'purge'),
  '23514', 'Media job work products are incomplete', 'purge cannot finish while variants remain live');
UPDATE puzivo.private_media_variants SET purged_at=statement_timestamp() WHERE upload_id=:'upload';
UPDATE puzivo.private_media_jobs SET state='complete', lease_digest=NULL, lease_until=NULL WHERE id=:'purge';
SELECT lives_ok(format('DELETE FROM puzivo.private_uploads WHERE id = %L', :'upload'), 'fully purged records can be removed for account deletion');
SELECT is((SELECT count(*) FROM puzivo.private_media_variants WHERE upload_id=:'upload'), 0::bigint, 'derived media records are removed with the upload');
SELECT ok(NOT (SELECT enabled FROM puzivo.private_sharing_settings WHERE singleton), 'processing schema leaves sharing disabled');

INSERT INTO puzivo.private_uploads(id, owner_id, asset_version, upload_consented_at, expires_at)
  VALUES (:'upload', :'actor', 1, now(), now() + interval '1 day');
INSERT INTO puzivo.private_media_jobs(id,upload_id,asset_version,job_type) VALUES (:'resize',:'upload',1,'sanitize');
DO $$
BEGIN
  FOR attempt IN 1..5 LOOP
    UPDATE puzivo.private_media_jobs SET state='running', attempts=attempt, lease_digest=sha256(convert_to('retry-' || attempt, 'UTF8')),
      lease_until=clock_timestamp() + interval '5 minutes' WHERE id='af140000-0000-4000-8000-000000000003';
    IF attempt < 5 THEN
      UPDATE puzivo.private_media_jobs SET state='queued', available_at=clock_timestamp() + interval '20 milliseconds',
        lease_digest=NULL, lease_until=NULL WHERE id='af140000-0000-4000-8000-000000000003';
      PERFORM pg_sleep(0.04);
    END IF;
  END LOOP;
END;
$$;
SELECT is((SELECT attempts FROM puzivo.private_media_jobs WHERE id=:'resize'), 5::smallint, 'a retry increments exactly one attempt');
SELECT throws_ok(format('UPDATE puzivo.private_media_jobs SET state=%L, available_at=clock_timestamp() + interval ''1 minute'',
  lease_digest=NULL, lease_until=NULL WHERE id=%L','queued',:'resize'), '23514', NULL, 'the retry cap prevents perpetual processing');
SELECT throws_ok(format('UPDATE puzivo.private_media_jobs SET state=%L, lease_digest=NULL, lease_until=NULL WHERE id=%L','failed',:'resize'),
  '23514', NULL, 'terminal failure requires a reason code');
SELECT lives_ok(format('UPDATE puzivo.private_media_jobs SET state=%L, lease_digest=NULL, lease_until=NULL, last_error=%L WHERE id=%L',
  'failed','codec_timeout',:'resize'), 'a terminal worker failure can be recorded');

SELECT * FROM finish(true);
ROLLBACK;
