-- Simultaneous bidding: the lobby chooses a 10/15/20/30-second inactivity timer.
-- Old Off settings become the new 15-second default; 60 seconds is capped at 30.
WITH normalized AS (
  SELECT
    id,
    (settings - 'turnSeconds') || jsonb_build_object(
      'auctionSeconds', CASE
        WHEN settings ->> 'auctionSeconds' IN ('10', '15', '20', '30')
          THEN (settings ->> 'auctionSeconds')::int
        WHEN settings ->> 'turnSeconds' = '30' THEN 30
        WHEN settings ->> 'turnSeconds' = '60' THEN 30
        ELSE 15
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

-- Normalize an in-progress round without discarding it. Missing shared-pass state starts with all
-- three lobby passes available. Completed history and normalized audit rows are untouched.
UPDATE "Lobby"
SET snapshot = jsonb_set(
  jsonb_set(
    snapshot,
    '{game,round,settings}',
    ((snapshot #> '{game,round,settings}'::text[]) - 'turnSeconds'::text) || jsonb_build_object(
      'auctionSeconds', CASE
        WHEN snapshot #>> '{game,round,settings,auctionSeconds}' IN ('10', '15', '20', '30')
          THEN (snapshot #>> '{game,round,settings,auctionSeconds}')::int
        WHEN snapshot #>> '{game,round,settings,turnSeconds}' = '30' THEN 30
        WHEN snapshot #>> '{game,round,settings,turnSeconds}' = '60' THEN 30
        ELSE 15
      END
    )
  ),
  '{game,round,sharedLotPassesUsed}',
  COALESCE(snapshot #> '{game,round,sharedLotPassesUsed}', '0'::jsonb),
  true
)
WHERE snapshot #> '{game,round}' IS NOT NULL;

-- Convert the only incompatible legacy stage shape. Existing accepted high bids remain binding;
-- an unbid legacy turn becomes the new untimed open-bidding state.
UPDATE "Lobby"
SET snapshot = jsonb_set(
  snapshot,
  '{game,round,stage}',
  jsonb_build_object(
    'phase', 'AUCTION_ACTIVE',
    'highBid', COALESCE((snapshot #>> '{game,round,stage,highBid}')::int, 0),
    'highestBidderId', COALESCE(snapshot #> '{game,round,stage,leaderId}', 'null'::jsonb),
    'droppedOut', COALESCE(snapshot #> '{game,round,stage,passed}', '[]'::jsonb),
    'bidSequence', CASE WHEN snapshot #>> '{game,round,stage,leaderId}' IS NULL THEN 0 ELSE 1 END,
    'deadline', CASE
      WHEN snapshot #>> '{game,round,stage,leaderId}' IS NULL THEN 'null'::jsonb
      ELSE COALESCE(
        snapshot #> '{game,round,stage,biddingDeadline}',
        snapshot #> '{game,round,stage,deadline}',
        'null'::jsonb
      )
    END
  )
)
WHERE snapshot #>> '{game,round,stage,phase}' = 'AUCTION_ACTIVE';

UPDATE "Game"
SET "settingsSnapshot" = ("settingsSnapshot" - 'turnSeconds') || jsonb_build_object(
  'auctionSeconds', CASE
    WHEN "settingsSnapshot" ->> 'auctionSeconds' IN ('10', '15', '20', '30')
      THEN ("settingsSnapshot" ->> 'auctionSeconds')::int
    WHEN "settingsSnapshot" ->> 'turnSeconds' IN ('30', '60') THEN 30
    ELSE 15
  END
);
