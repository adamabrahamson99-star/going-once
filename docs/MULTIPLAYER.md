# Networking and sessions
Socket.IO over TLS; REST health and guest session creation/resume endpoints. Server authoritative; authenticate each socket with opaque random session token (>=128 bits), store hash server-side, secure storage on mobile; lobby code is discovery, not authentication. Manual reentry of code resumes only with stored credential; offer separate recovery secret if cross-device recovery is desired later. Code alone never impersonates a player. Four uppercase alphanumeric characters, cryptographically random, unique active lobby index, case-insensitive input. Rate limit join/create and actions; sanitize 1–20 character display names (proposed); avatars restricted to catalog IDs. No joining active game except authenticated reconnect. Lobby max eight, min two connected; remove disconnected lobby seats before start. Host-only settings/kick/start/reveal/next/rematch validated server-side. Kick revokes lobby membership. Lobby idle expiration proposed 30 minutes with no connected users; active games with all departed abandoned. Persist completed games server-side for short recovery window (proposed 24h), local history remains; retention configurable.

## Contract
Commands carry {actionId, lobbyId, gameId?, roundId?, auctionId?, turnId?, payload}; identity derived from authenticated socket, not supplied playerId. Ack {ok, actionId, revision, errorCode?}. Retry same actionId after timeout; persist deduplication per session; stale actions rejected. Public snapshot {revision, phase, lobby, gameId, roundIndex, categoryName, settings, players:[id,name,avatarId,balance,collection,status], auction:{id,itemName,highBid,leaderId,activePlayerId,turnId,deadline}, history, voting:{submittedCount,requiredCount,mySubmitted}, revealedResults}. Private session data only to owner. No unrevealed ratings, future queues, ballot targets or tokens in broadcast. Client ignores old revisions, requests snapshot on gaps; reconnect always full snapshot and pending command reconciliation. Server time included; client countdown advisory.

| Command | Payload / authorization |
|---|---|
| lobby:create / join | name/avatar or code, guest session |
| lobby:updateSettings | validated settings, host, lobby only |
| lobby:kick | target seat, host, lobby only |
| game:start | host, lobby only |
| auction:bid | total integer amount, current active seat/turn |
| auction:pass | active seat/turn |
| voting:open | host, showcase |
| vote:submit | targetPlayerId, voting phase, eligible voter |
| round:reveal | host, showcase if off or completed voting |
| round:start | host, round results, more rounds |
| game:rematch | host, game results |
| lobby:leave | authenticated member |
| session:resume / state:sync | authenticated member |

Server emits state:snapshot after committed changes, auction:resolved and phase transitions as optional animation hints; hints never mutate authoritative state. Error codes INVALID_PHASE, NOT_HOST, NOT_TURN, STALE_ACTION, INVALID_BID, INSUFFICIENT_FUNDS, LOBBY_FULL, INVALID_CODE, INELIGIBLE_CONTENT, ALREADY_VOTED, VOTING_INCOMPLETE, UNAUTHORIZED, RATE_LIMITED. Handle disconnect race with connection generation IDs; old socket cannot mark resumed session offline. Deadline tasks use turnId + revision guard. On restart reload persisted state and process expired deadlines once. No multi-instance deployment until distributed serialization and timers are designed.
