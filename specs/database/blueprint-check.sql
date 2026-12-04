-- Run after core.sql in a disposable PostgreSQL database as the setup role.
-- All fixture data and the test role roll back at the end.
BEGIN;
SET LOCAL search_path TO puzivo_blueprint, pg_catalog;
DO $$
DECLARE
 owner1 constant uuid := 'a0000000-0000-0000-0000-000000000001';
 owner2 constant uuid := 'a0000000-0000-0000-0000-000000000002';
 league constant uuid := 'b0000000-0000-0000-0000-000000000001';
 sponsor constant uuid := 'c0000000-0000-0000-0000-000000000001';
 campaign constant uuid := 'd0000000-0000-0000-0000-000000000001';
 asset constant uuid := 'e0000000-0000-0000-0000-000000000001';
 variant constant uuid := 'f0000000-0000-0000-0000-000000000001';
 photo constant uuid := 'e0000000-0000-0000-0000-000000000002';
 photo_variant constant uuid := 'f0000000-0000-0000-0000-000000000002';
 creative constant uuid := '10000000-0000-0000-0000-000000000001';
 decision constant uuid := '20000000-0000-0000-0000-000000000001';
 opportunity constant uuid := '30000000-0000-0000-0000-000000000001';
 puzzle_definition constant uuid := '40000000-0000-0000-0000-000000000001';
 puzzle1 constant uuid := '50000000-0000-0000-0000-000000000001';
 puzzle2 constant uuid := '50000000-0000-0000-0000-000000000002';
 invite constant uuid := '60000000-0000-0000-0000-000000000001';
BEGIN
 INSERT INTO profiles(id,account_type) VALUES (owner1,'guest'),(owner2,'registered');
 INSERT INTO leagues(id,owner_id,name,cadence) VALUES (league,owner1,'Blueprint fixture','weekly');
 BEGIN
  SET CONSTRAINTS league_owner_is_member IMMEDIATE;
  RAISE EXCEPTION 'league accepted a missing owner membership';
 EXCEPTION WHEN foreign_key_violation THEN NULL;
 END;
 INSERT INTO league_members(league_id,user_id,role) VALUES (league,owner1,'owner'),(league,owner2,'member');
 SET CONSTRAINTS league_owner_is_member IMMEDIATE;
 SET CONSTRAINTS league_owner_is_member DEFERRED;
 UPDATE league_members SET role='member' WHERE league_id=league AND user_id=owner1;
 UPDATE league_members SET role='owner' WHERE league_id=league AND user_id=owner2;
 UPDATE leagues SET owner_id=owner2 WHERE id=league;
 SET CONSTRAINTS league_owner_is_member IMMEDIATE;

 INSERT INTO advertisers VALUES (sponsor,'Blueprint fixture');
 INSERT INTO campaigns(id,advertiser_id,status,currency,starts_at,ends_at,billing_model,price_minor,budget_milli_minor)
 VALUES (campaign,sponsor,'active','USD','2026-12-04T00:00Z','2026-12-05T00:00Z','cpm',125,1000);
 INSERT INTO campaign_daily_budgets(campaign_id,day,budget_milli_minor) VALUES (campaign,'2026-12-04',250);
 INSERT INTO media_assets(id,scope,state,license_ref) VALUES (asset,'ad','published','fixture');
 INSERT INTO media_variants VALUES (variant,asset,'ad',1,'fixture.webp',repeat('a',64),100,150);
 INSERT INTO creatives(id,campaign_id,media_variant_id,revision) VALUES (creative,campaign,variant,1);
 INSERT INTO ad_decisions(id,campaign_id,creative_id,opportunity_id,country,state,currency,billing_model,
                          reserved_milli_minor,budget_day,reserved_at,expires_at)
 VALUES (decision,campaign,creative,opportunity,'AZ','reserved','USD','cpm',125,'2026-12-04',
         '2026-12-04T01:00Z','2026-12-04T01:05Z');
 INSERT INTO budget_ledger(id,decision_id,event_type,amount_milli_minor)
 VALUES ('70000000-0000-0000-0000-000000000001',decision,'reserve',125);
 BEGIN
  UPDATE campaigns SET spent_milli_minor=900,reserved_milli_minor=125 WHERE id=campaign;
  RAISE EXCEPTION 'campaign accepted spend above lifetime cap';
 EXCEPTION WHEN check_violation THEN NULL;
 END;
 BEGIN
  UPDATE campaign_daily_budgets SET spent_milli_minor=200,reserved_milli_minor=125 WHERE campaign_id=campaign;
  RAISE EXCEPTION 'campaign accepted spend above daily cap';
 EXCEPTION WHEN check_violation THEN NULL;
 END;
 BEGIN
  INSERT INTO budget_ledger(id,decision_id,event_type,amount_milli_minor)
  VALUES ('70000000-0000-0000-0000-000000000002',decision,'settle',126);
  RAISE EXCEPTION 'ledger accepted an amount different from the reservation';
 EXCEPTION WHEN foreign_key_violation THEN NULL;
 END;
 INSERT INTO budget_ledger(id,decision_id,event_type,amount_milli_minor)
 VALUES ('70000000-0000-0000-0000-000000000002',decision,'settle',125);
 BEGIN
  INSERT INTO budget_ledger(id,decision_id,event_type,amount_milli_minor)
  VALUES ('70000000-0000-0000-0000-000000000003',decision,'release',125);
  RAISE EXCEPTION 'ledger accepted a second terminal event';
 EXCEPTION WHEN unique_violation THEN NULL;
 END;

 INSERT INTO media_assets(id,owner_id,scope,state) VALUES (photo,owner1,'private','ready');
 INSERT INTO media_variants VALUES (photo_variant,photo,'private',1,'private.webp',repeat('b',64),100,150);
 BEGIN
  INSERT INTO puzzle_definitions VALUES (puzzle_definition,variant,'private',2,3,1,'v1','v1');
  RAISE EXCEPTION 'ad variant was relabeled as a private photo';
 EXCEPTION WHEN foreign_key_violation THEN NULL;
 END;
 INSERT INTO puzzle_definitions VALUES (puzzle_definition,photo_variant,'private',2,3,1,'v1','v1');
 BEGIN
  INSERT INTO challenges(id,puzzle_id,media_scope,starts_at,ends_at,reference_ms,scope)
  VALUES ('90000000-0000-0000-0000-000000000001',puzzle_definition,'private','2026-12-04','2026-12-05',5000,'official');
  RAISE EXCEPTION 'official challenge accepted private media';
 EXCEPTION WHEN check_violation THEN NULL;
 END;
 INSERT INTO private_puzzles(id,owner_id,puzzle_id,league_id,state,consented_at,expires_at) VALUES
  (puzzle1,owner1,puzzle_definition,NULL,'ready','2026-12-04T01:00Z','2026-12-05T01:00Z'),
  (puzzle2,owner2,puzzle_definition,NULL,'ready','2026-12-04T01:00Z','2026-12-05T01:00Z');
 INSERT INTO private_puzzle_invites(id,puzzle_id,token_hash,expires_at,max_uses)
 VALUES (invite,puzzle1,repeat('a',64),'2026-12-04T01:05Z',1);
 BEGIN
  UPDATE private_puzzle_invites SET uses=2 WHERE id=invite;
  RAISE EXCEPTION 'invite exceeded its use cap';
 EXCEPTION WHEN check_violation THEN NULL;
 END;
 BEGIN
  INSERT INTO private_puzzle_grants VALUES
   ('80000000-0000-0000-0000-000000000001',puzzle2,invite,owner1,'2026-12-04T01:05Z',NULL);
  RAISE EXCEPTION 'invite created a grant for another puzzle';
 EXCEPTION WHEN foreign_key_violation THEN NULL;
 END;
END;
$$;

CREATE ROLE puzivo_blueprint_probe NOLOGIN;
GRANT puzivo_blueprint_probe TO CURRENT_USER;
DO $$
BEGIN
 IF has_schema_privilege('puzivo_blueprint_probe','puzivo_blueprint','USAGE') THEN
  RAISE EXCEPTION 'public schema access leaked';
 END IF;
END;
$$;
-- Give the probe SQL grants to independently verify the RLS layer.
GRANT USAGE ON SCHEMA puzivo_blueprint TO puzivo_blueprint_probe;
GRANT SELECT, INSERT ON ALL TABLES IN SCHEMA puzivo_blueprint TO puzivo_blueprint_probe;
SET LOCAL ROLE puzivo_blueprint_probe;
DO $$
BEGIN
 IF EXISTS (SELECT FROM profiles) OR EXISTS (SELECT FROM private_puzzles)
    OR EXISTS (SELECT FROM budget_ledger) THEN
  RAISE EXCEPTION 'RLS leaked a private record';
 END IF;
 BEGIN
  INSERT INTO profiles (id,account_type) VALUES ('a0000000-0000-0000-0000-000000000003','guest');
  RAISE EXCEPTION 'RLS allowed an unauthorized write';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
END;
$$;
RESET ROLE;
ROLLBACK;
