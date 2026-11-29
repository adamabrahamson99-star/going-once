# Logical database schema
Codex implement Prisma migrations with constraints and indexes; UUID IDs except lobby codes and stable catalog slugs. All times UTC. Use integer dollars and scores. Foreign keys and transactional invariants required.

| Entity | Fields / constraints |
|---|---|
| ThemePack | id, slug unique, name, entitlementKey nullable, active |
| Category | id, packId FK, slug, name, active; unique(packId,slug) |
| Item | id, categoryId FK, name, normalizedName, rating check 0..100, active, contentVersion; unique(categoryId,normalizedName) |
| GuestSession | id, tokenHash unique, createdAt, lastSeenAt, expiresAt |
| Lobby | id, code unique while active, hostMemberId, status, settings JSON, revision, snapshot JSON, updatedAt |
| LobbyMember | id, lobbyId, sessionId, displayName, avatarId, seat, status, disconnectedAt; unique(lobbyId,sessionId), unique(lobbyId,seat) |
| Game | id, lobbyId, settingsSnapshot, status, startedAt, endedAt |
| GamePlayer | id, gameId, memberId, seat, forfeitedAt; unique(gameId,memberId) |
| Round | id, gameId, number, categoryId, categoryNameSnapshot, status, privateQueue JSON, deadline; unique(gameId,number), unique(gameId,categoryId) |
| RoundPlayer | id, roundId, gamePlayerId, balance check >=0; unique(roundId,gamePlayerId) |
| Auction | id, roundId, sequence, itemId, itemNameSnapshot, ratingSnapshot, status, winnerId nullable, price nullable, reason; unique(roundId,sequence), unique(roundId,itemId) |
| Bid | id, auctionId, playerId, amount check >0, actionId, createdAt |
| CollectionEntry | id, roundPlayerId, auctionId unique, slotIndex, price, itemId, ratingSnapshot; unique(roundPlayerId,slotIndex) |
| Vote | id, roundId, voterId, recipientId, status; unique(roundId,voterId), check voter != recipient; update invalidated ballot only under departure rule |
| RoundResult | roundId, gamePlayerId, baseScore, voteCount, bonusScore, totalScore, placement nullable; unique(roundId,gamePlayerId) |
| GameResult | gameId, gamePlayerId, totalScore, placement nullable, winner, forfeited; unique(gameId,gamePlayerId) |
| ActionReceipt | sessionId, actionId, response JSON, revision, createdAt; composite unique |
| Entitlement | id, sessionId, platform, productId, storeTransactionRef unique, status, verifiedAt |

Add indexes on lobby code/status, session expiration, round/game foreign keys, auction sequence and pending deadlines. Use partial unique active-code index if codes recycled; simpler unique until expired lobby removed. Database checks via SQL migrations where ORM cannot express them. No public direct database access. Purchase restore uses store verification, not reliance on guest token alone. Retention cleanup preserves integrity and removes expired guest identifiers; no deletion of active games. Never put production catalog fixtures or secrets in client artifacts.
