BEGIN;

CREATE FUNCTION puzivo.ad_minor_amount(value jsonb)
RETURNS bigint LANGUAGE sql IMMUTABLE STRICT SET search_path = '' AS $$
  SELECT CASE WHEN jsonb_typeof(value) = 'string' AND (value #>> '{}') ~ '^(0|[1-9][0-9]{0,15})$'
    THEN CASE WHEN (value #>> '{}')::numeric <= 9223372036854775 THEN (value #>> '{}')::bigint END END;
$$;
REVOKE ALL ON FUNCTION puzivo.ad_minor_amount(jsonb) FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION puzivo_rpc.ad_campaign_action(action_name text, args jsonb, request_key text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  claims jsonb := NULLIF(current_setting('request.jwt.claims', true), '')::jsonb;
  actor uuid := CASE WHEN (claims ->> 'sub') ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    THEN (claims ->> 'sub')::uuid END;
  draft_fields constant text[] := ARRAY['name','includeCountries','excludeCountries','startsAt','endsAt',
    'totalBudgetMinor','dailyBudgetMinor','placements','priority','frequencyCap','impressionCommitment'];
  keys text[];
  target uuid;
  advertiser uuid;
  campaign puzivo.ad_campaigns%ROWTYPE;
  next_campaign puzivo.ad_campaigns%ROWTYPE;
  previous puzivo.ad_campaign_receipts%ROWTYPE;
  inputs jsonb;
  changes jsonb;
  key_fingerprint bytea;
  body_fingerprint bytea;
  wrote boolean := false;
  status_body text;
  page jsonb;
  field text;
BEGIN
  PERFORM set_config('response.headers', '[{"Cache-Control":"private, no-store"}]', true);
  IF actor IS NULL THEN RETURN '{"status":401}'::jsonb; END IF;
  IF (claims ->> 'aal') IS DISTINCT FROM 'aal2'
     OR (claims -> 'is_anonymous') IS DISTINCT FROM 'false'::jsonb
     OR NOT EXISTS (SELECT 1 FROM puzivo.profiles WHERE id = actor AND access_state = 'active' FOR SHARE)
     OR NOT EXISTS (SELECT 1 FROM puzivo.ad_manager_grants WHERE player_id = actor)
    THEN RETURN '{"status":403}'::jsonb; END IF;

  CASE action_name
    WHEN 'list' THEN keys := ARRAY['after'];
    WHEN 'create' THEN keys := ARRAY['campaign'];
    WHEN 'patch' THEN keys := ARRAY['id','changes'];
    WHEN 'pause' THEN keys := ARRAY['id'];
    ELSE RETURN '{"status":400}'::jsonb;
  END CASE;
  IF jsonb_typeof(args) IS DISTINCT FROM 'object' OR octet_length(args::text) > 8192
    THEN RETURN '{"status":400}'::jsonb; END IF;
  IF NOT (args ?& keys) OR args - keys <> '{}'::jsonb
     OR (action_name = 'list' AND (request_key IS NOT NULL OR
       (args -> 'after' <> 'null'::jsonb AND COALESCE(args ->> 'after', '') !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$')))
     OR (action_name <> 'list' AND (request_key IS NULL OR request_key !~ '^[A-Za-z0-9._~-]{1,128}$'))
     OR (args ? 'id' AND COALESCE(args ->> 'id', '') !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$')
    THEN RETURN '{"status":400}'::jsonb; END IF;

  IF action_name = 'list' THEN
    target := (args ->> 'after')::uuid;
    SELECT COALESCE(jsonb_agg(to_jsonb(items) ORDER BY items.id), '[]'::jsonb) INTO page FROM (
      SELECT c.id, c.name, c.state AS status, c.currency, c.version,
        (c.total_milli_minor / 1000)::text AS "budgetMinor", c.spent_milli_minor::text AS "spentMilliMinor"
      FROM puzivo.ad_campaigns AS c JOIN puzivo.ad_manager_grants AS g ON g.advertiser_id = c.advertiser_id
      WHERE g.player_id = actor AND (target IS NULL OR c.id > target)
      ORDER BY c.id LIMIT 51
    ) AS items;
    RETURN jsonb_build_object('status', 200, 'body', page);
  END IF;

  IF action_name = 'create' THEN
    inputs := args -> 'campaign';
    keys := draft_fields || ARRAY['advertiserId','billing'];
    IF jsonb_typeof(inputs) IS DISTINCT FROM 'object' OR jsonb_typeof(inputs -> 'billing') IS DISTINCT FROM 'object'
      THEN RETURN '{"status":400}'::jsonb; END IF;
    IF NOT (inputs ?& keys) OR inputs - keys <> '{}'::jsonb
       OR COALESCE(inputs ->> 'advertiserId', '') !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
       OR NOT ((inputs -> 'billing') ?& ARRAY['model','priceMinor','currency'])
       OR (inputs -> 'billing') - ARRAY['model','priceMinor','currency'] <> '{}'::jsonb
      THEN RETURN '{"status":400}'::jsonb; END IF;
    advertiser := (inputs ->> 'advertiserId')::uuid;
  ELSIF action_name = 'patch' THEN
    changes := args -> 'changes';
    IF jsonb_typeof(changes) <> 'object' THEN RETURN '{"status":400}'::jsonb; END IF;
    IF changes - (draft_fields || 'expectedVersion'::text) <> '{}'::jsonb
       OR changes - 'expectedVersion' = '{}'::jsonb
       OR jsonb_typeof(changes -> 'expectedVersion') IS DISTINCT FROM 'number'
       OR COALESCE(changes ->> 'expectedVersion', '') !~ '^[1-9][0-9]{0,9}$'
      THEN RETURN '{"status":400}'::jsonb; END IF;
    IF (changes ->> 'expectedVersion')::numeric > 2147483647 THEN RETURN '{"status":400}'::jsonb; END IF;
  END IF;

  target := (args ->> 'id')::uuid;
  IF action_name <> 'create' THEN
    SELECT c.advertiser_id INTO advertiser FROM puzivo.ad_campaigns AS c WHERE c.id = target;
  END IF;
  PERFORM 1 FROM puzivo.ad_manager_grants AS g WHERE g.player_id = actor AND g.advertiser_id = advertiser FOR SHARE;
  IF NOT FOUND THEN RETURN '{"status":404}'::jsonb; END IF;

  key_fingerprint := sha256(convert_to(request_key, 'UTF8'));
  body_fingerprint := sha256(convert_to(args::text, 'UTF8'));
  PERFORM pg_advisory_xact_lock(hashtextextended('ad-campaign:' || actor::text || ':' || action_name || ':' || request_key, 0));
  SELECT r.* INTO previous FROM puzivo.ad_campaign_receipts AS r
    WHERE r.actor_id = actor AND r.action = action_name AND r.key_digest = key_fingerprint;
  status_body := CASE WHEN action_name = 'pause' THEN 'completed' ELSE 'draft' END;
  IF FOUND THEN
    IF previous.body_digest <> body_fingerprint THEN RETURN '{"status":409}'::jsonb; END IF;
    RETURN jsonb_build_object('status', 200, 'body', jsonb_build_object('id', previous.campaign_id, 'status', status_body));
  END IF;

  IF action_name <> 'create' THEN
    SELECT c.* INTO campaign FROM puzivo.ad_campaigns AS c WHERE c.id = target AND c.advertiser_id = advertiser FOR UPDATE;
    IF NOT FOUND THEN RETURN '{"status":404}'::jsonb; END IF;
  END IF;

  IF action_name = 'pause' THEN
    IF campaign.state NOT IN ('active', 'paused') THEN RETURN '{"status":409}'::jsonb; END IF;
    IF campaign.state = 'active' THEN
      UPDATE puzivo.ad_campaigns SET state = 'paused', version = version + 1 WHERE id = target RETURNING * INTO campaign;
      wrote := true;
    END IF;
  ELSE
    IF action_name = 'patch' THEN
      IF campaign.state <> 'draft' OR campaign.version <> (changes ->> 'expectedVersion')::integer
        OR campaign.version = 2147483647 THEN RETURN '{"status":409}'::jsonb; END IF;
      inputs := jsonb_build_object('name', campaign.name,
        'startsAt', to_char(campaign.starts_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
        'endsAt', to_char(campaign.ends_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
        'totalBudgetMinor', (campaign.total_milli_minor / 1000)::text, 'dailyBudgetMinor', (campaign.daily_milli_minor / 1000)::text,
        'placements', campaign.placements, 'priority', campaign.priority, 'frequencyCap', campaign.frequency_cap,
        'impressionCommitment', campaign.impression_commitment,
        'includeCountries', (SELECT COALESCE(jsonb_agg(c.code ORDER BY c.code), '[]'::jsonb)
          FROM puzivo.ad_campaign_countries AS c WHERE c.campaign_id = target AND c.mode = 'include'),
        'excludeCountries', (SELECT COALESCE(jsonb_agg(c.code ORDER BY c.code), '[]'::jsonb)
          FROM puzivo.ad_campaign_countries AS c WHERE c.campaign_id = target AND c.mode = 'exclude')
      ) || (changes - 'expectedVersion');
      next_campaign.geo_version := campaign.geo_version;
    ELSE
      SELECT geo_version INTO next_campaign.geo_version FROM puzivo.client_config WHERE singleton;
      IF NOT FOUND THEN RETURN '{"status":503}'::jsonb; END IF;
      next_campaign.billing_model := inputs -> 'billing' ->> 'model';
      next_campaign.price_minor := puzivo.ad_minor_amount(inputs -> 'billing' -> 'priceMinor');
      next_campaign.currency := inputs -> 'billing' ->> 'currency';
      SELECT minor_unit INTO next_campaign.currency_minor_unit FROM puzivo.ad_currency_units WHERE code = next_campaign.currency;
      IF NOT FOUND OR COALESCE(next_campaign.billing_model, '') NOT IN ('cpm','cpc','fixed')
         OR next_campaign.price_minor IS NULL THEN RETURN '{"status":400}'::jsonb; END IF;
    END IF;

    next_campaign.name := inputs ->> 'name';
    next_campaign.total_milli_minor := puzivo.ad_minor_amount(inputs -> 'totalBudgetMinor') * 1000;
    next_campaign.daily_milli_minor := puzivo.ad_minor_amount(inputs -> 'dailyBudgetMinor') * 1000;
    IF jsonb_typeof(inputs -> 'name') <> 'string' OR char_length(next_campaign.name) NOT BETWEEN 1 AND 100
       OR next_campaign.name <> btrim(next_campaign.name) OR next_campaign.name !~ '[^[:space:]]'
       OR next_campaign.name ~ '[[:cntrl:]]' OR next_campaign.name ~ U&'[\202A-\202E\2066-\2069]'
       OR next_campaign.total_milli_minor IS NULL OR next_campaign.daily_milli_minor IS NULL
       OR next_campaign.daily_milli_minor > next_campaign.total_milli_minor
       OR jsonb_typeof(inputs -> 'priority') <> 'number' OR (inputs ->> 'priority') !~ '^([0-9]{1,3}|1000)$'
       OR jsonb_typeof(inputs -> 'frequencyCap') <> 'number' OR (inputs ->> 'frequencyCap') !~ '^([1-9]|10)$'
       OR ((inputs -> 'impressionCommitment') <> 'null'::jsonb AND
         (jsonb_typeof(inputs -> 'impressionCommitment') <> 'number'
          OR (inputs ->> 'impressionCommitment') !~ '^([1-9][0-9]{0,8}|1000000000)$'))
       OR jsonb_typeof(inputs -> 'placements') <> 'array'
       OR jsonb_typeof(inputs -> 'includeCountries') <> 'array'
       OR jsonb_typeof(inputs -> 'excludeCountries') <> 'array'
      THEN RETURN '{"status":400}'::jsonb; END IF;

    FOREACH field IN ARRAY ARRAY['startsAt','endsAt'] LOOP
      IF COALESCE(inputs ->> field, '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T([01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9]\.[0-9]{3}Z$'
        THEN RETURN '{"status":400}'::jsonb; END IF;
    END LOOP;
    BEGIN
      next_campaign.starts_at := (inputs ->> 'startsAt')::timestamptz;
      next_campaign.ends_at := (inputs ->> 'endsAt')::timestamptz;
    EXCEPTION WHEN invalid_datetime_format OR datetime_field_overflow THEN
      RETURN '{"status":400}'::jsonb;
    END;
    IF next_campaign.ends_at <= next_campaign.starts_at THEN RETURN '{"status":400}'::jsonb; END IF;
    next_campaign.priority := (inputs ->> 'priority')::integer;
    next_campaign.frequency_cap := (inputs ->> 'frequencyCap')::integer;
    next_campaign.impression_commitment := (inputs ->> 'impressionCommitment')::integer;
    SELECT array_agg(placement ORDER BY placement) INTO next_campaign.placements
      FROM jsonb_array_elements_text(inputs -> 'placements') AS placement;
    IF next_campaign.placements IS NULL OR next_campaign.placements NOT IN
      (ARRAY['next_level'], ARRAY['sponsored_collection'], ARRAY['next_level','sponsored_collection'])
       OR array_position(next_campaign.placements, NULL) IS NOT NULL
       OR jsonb_array_length(inputs -> 'includeCountries') > 249 OR jsonb_array_length(inputs -> 'excludeCountries') > 249
      THEN RETURN '{"status":400}'::jsonb; END IF;
    IF EXISTS (
      SELECT 1 FROM (
        SELECT jsonb_array_elements_text(inputs -> 'includeCountries') AS code
        UNION ALL SELECT jsonb_array_elements_text(inputs -> 'excludeCountries')
      ) AS entered LEFT JOIN puzivo.geo_countries AS g ON g.geo_version = next_campaign.geo_version AND g.code = entered.code
      GROUP BY entered.code, g.code HAVING g.code IS NULL OR count(*) > 1
    ) THEN RETURN '{"status":400}'::jsonb; END IF;

    IF action_name = 'create' THEN
      INSERT INTO puzivo.ad_campaigns (advertiser_id, name, starts_at, ends_at, geo_version, currency,
        currency_minor_unit, billing_model, price_minor, total_milli_minor, daily_milli_minor,
        placements, priority, frequency_cap, impression_commitment)
      VALUES (advertiser, next_campaign.name, next_campaign.starts_at, next_campaign.ends_at, next_campaign.geo_version,
        next_campaign.currency, next_campaign.currency_minor_unit, next_campaign.billing_model, next_campaign.price_minor,
        next_campaign.total_milli_minor, next_campaign.daily_milli_minor, next_campaign.placements, next_campaign.priority,
        next_campaign.frequency_cap, next_campaign.impression_commitment) RETURNING * INTO campaign;
    ELSE
      IF campaign.spent_milli_minor > next_campaign.total_milli_minor - campaign.reserved_milli_minor
        THEN RETURN '{"status":409}'::jsonb; END IF;
      UPDATE puzivo.ad_campaigns SET name = next_campaign.name, starts_at = next_campaign.starts_at,
        ends_at = next_campaign.ends_at, total_milli_minor = next_campaign.total_milli_minor,
        daily_milli_minor = next_campaign.daily_milli_minor, placements = next_campaign.placements,
        priority = next_campaign.priority, frequency_cap = next_campaign.frequency_cap,
        impression_commitment = next_campaign.impression_commitment, version = version + 1
        WHERE id = target RETURNING * INTO campaign;
      DELETE FROM puzivo.ad_campaign_countries WHERE campaign_id = target;
    END IF;
    INSERT INTO puzivo.ad_campaign_countries (campaign_id, geo_version, code, mode)
      SELECT campaign.id, campaign.geo_version, country, 'include' FROM jsonb_array_elements_text(inputs -> 'includeCountries') AS country
      UNION ALL SELECT campaign.id, campaign.geo_version, country, 'exclude' FROM jsonb_array_elements_text(inputs -> 'excludeCountries') AS country;
    wrote := true;
  END IF;

  IF wrote THEN
    INSERT INTO puzivo.ad_campaign_audit (actor_id, campaign_id, action, campaign_version)
      VALUES (actor, campaign.id, action_name, campaign.version);
  END IF;
  INSERT INTO puzivo.ad_campaign_receipts VALUES (actor, action_name, key_fingerprint, body_fingerprint, campaign.id);
  RETURN jsonb_build_object('status', 200, 'body', jsonb_build_object('id', campaign.id, 'status', status_body));
END;
$$;

CREATE FUNCTION puzivo_rpc.ad_delivery()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  claims jsonb := NULLIF(current_setting('request.jwt.claims', true), '')::jsonb;
  actor uuid := CASE WHEN (claims ->> 'sub') ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    THEN (claims ->> 'sub')::uuid END;
BEGIN
  PERFORM set_config('response.headers', '[{"Cache-Control":"private, no-store"}]', true);
  IF actor IS NULL THEN RETURN '{"status":401}'::jsonb; END IF;
  IF NOT EXISTS (SELECT 1 FROM puzivo.profiles WHERE id = actor AND access_state = 'active')
    THEN RETURN '{"status":404}'::jsonb; END IF;
  IF EXISTS (SELECT 1 FROM puzivo.ad_delivery_settings WHERE singleton AND NOT enabled)
    THEN RETURN '{"status":204}'::jsonb; END IF;
  RETURN '{"status":503}'::jsonb;
END;
$$;

CREATE FUNCTION public.puzivo_ad_campaign_action(action_name text, args jsonb, request_key text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$
  SELECT puzivo_rpc.ad_campaign_action(action_name, args, request_key);
$$;
CREATE FUNCTION public.puzivo_ad_delivery()
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$
  SELECT puzivo_rpc.ad_delivery();
$$;
REVOKE ALL ON FUNCTION puzivo_rpc.ad_campaign_action(text, jsonb, text), puzivo_rpc.ad_delivery(),
  public.puzivo_ad_campaign_action(text, jsonb, text), public.puzivo_ad_delivery()
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION puzivo_rpc.ad_campaign_action(text, jsonb, text), puzivo_rpc.ad_delivery(),
  public.puzivo_ad_campaign_action(text, jsonb, text), public.puzivo_ad_delivery() TO authenticated;

COMMIT;
