-- v2.1 owner decisions: lobby settings use presets (budget 10–50 in tens, 3–5 slots, timer off/30/60,
-- 1–5 rounds) and voting is automatic with 3+ players, so the votingEnabled toggle is removed.
-- Move every stored lobby (the settings column and the copy inside the room snapshot) to the
-- nearest preset. Rounds already in progress keep their own frozen budget and slot count.
WITH normalized AS (
  SELECT
    id,
    jsonb_build_object(
      'budget', LEAST(50, GREATEST(10, (ROUND(COALESCE((settings ->> 'budget')::numeric, 50) / 10) * 10)::int)),
      'slots', LEAST(5, GREATEST(3, COALESCE((settings ->> 'slots')::int, 5))),
      'turnSeconds', CASE
        WHEN settings ->> 'turnSeconds' IN ('30', '60') THEN settings -> 'turnSeconds'
        ELSE 'null'::jsonb
      END,
      'rounds', LEAST(5, GREATEST(1, COALESCE((settings ->> 'rounds')::int, 1))),
      'enabledPackSlugs', CASE
        WHEN jsonb_typeof(settings -> 'enabledPackSlugs') = 'array'
          AND jsonb_array_length(settings -> 'enabledPackSlugs') > 0 THEN settings -> 'enabledPackSlugs'
        ELSE '["sports", "entertainment", "food-drink"]'::jsonb
      END
    ) AS value
  FROM "Lobby"
)
UPDATE "Lobby" AS lobby
SET
  settings = normalized.value,
  snapshot = jsonb_set(lobby.snapshot, '{settings}', normalized.value)
FROM normalized
WHERE normalized.id = lobby.id;
