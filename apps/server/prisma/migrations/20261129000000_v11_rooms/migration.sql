BEGIN;
LOCK TABLE "Lobby" IN ACCESS EXCLUSIVE MODE;
ALTER TABLE "Lobby" DROP CONSTRAINT "Lobby_code_format";
DO $migration$
DECLARE r record; candidate text;
BEGIN
  FOR r IN SELECT id FROM "Lobby" LOOP
    LOOP
      SELECT string_agg(substr('ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789',1+floor(random()*36)::integer,1),'') INTO candidate FROM generate_series(1,4);
      EXIT WHEN NOT EXISTS (SELECT FROM "Lobby" WHERE code=candidate);
    END LOOP;
    UPDATE "Lobby" SET code=candidate,snapshot=jsonb_set(snapshot,'{code}',to_jsonb(candidate)) WHERE id=r.id;
  END LOOP;
END $migration$;
ALTER TABLE "Lobby" ALTER COLUMN code TYPE varchar(4), ADD CONSTRAINT "Lobby_code_format" CHECK (code ~ '^[A-Z0-9]{4}$');
UPDATE "Lobby" SET settings=jsonb_set(settings,'{turnSeconds}','null'),snapshot=jsonb_set(snapshot,'{settings,turnSeconds}','null') WHERE settings->>'turnSeconds' IN ('5','10','15');
UPDATE "Lobby" SET snapshot=jsonb_set(snapshot,'{game,round,settings,turnSeconds}','null') WHERE snapshot#>>'{game,round,settings,turnSeconds}' IN ('5','10','15');
COMMIT;
