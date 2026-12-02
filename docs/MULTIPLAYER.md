# Networking and sessions

Socket.IO over TLS; REST health and guest session creation/resume endpoints. The server is authoritative.
Authenticate each socket with an opaque random session token (at least 128 bits), store only its hash
server-side and use secure storage on mobile. A four-character lobby code is discovery, not authentication.
No joining an active game except authenticated reconnect. Lobby max eight, minimum two connected players.

## Contract

Commands carry `{actionId, lobbyId, gameId?, roundId?, auctionId?, revision?, payload}`. Identity comes from
the authenticated socket, never a supplied player ID. Acknowledgements carry
`{ok, actionId, revision, errorCode?}`. Retries reuse the action UUID; action receipts make them idempotent.

The public snapshot includes the lobby and settings, players with balances and collections, shared lot
passes remaining, public history and:

```text
auction: {
  id, itemName, highBid, highestBidderId,
  bidSequence, deadline, droppedOutIds
}
```

`LOT_COUNTDOWN` publishes the current item and its opening deadline. `AUCTION_ACTIVE` publishes `deadline:
null` until the first bid. Each accepted bid increments `bidSequence` and replaces the deadline with the
server acceptance time plus the lobby's configured 10/15/20/30-second inactivity period. The client
countdown is advisory and uses `serverTime`; settlement always uses the persisted server deadline.

| Command | Payload / authorization |
|---|---|
| lobby:create / join | name/avatar or code, guest session |
| lobby:updateSettings | validated settings, host, lobby only |
| lobby:kick | target seat, host, lobby only |
| game:start | host, lobby only |
| auction:bid | total integer amount, connected eligible player not dropped out, current auction |
| auction:dropOut | connected eligible player not already dropped out, current auction |
| voting:open | host, showcase with 3+ eligible players |
| vote:submit | targetPlayerId, voting phase, eligible voter |
| round:reveal | host, showcase or completed voting |
| round:start | host, round results, more rounds |
| game:rematch | host, game results |
| lobby:leave | authenticated member |
| session:resume / state:sync | authenticated member |

The server serializes player commands and due events under the same lobby row lock. A bid is accepted only
if it exceeds the high bid at commit time and arrives before the current deadline. A timer task is guarded
by round ID, round revision, phase and bid sequence; any later accepted bid makes the earlier callback stale.
At expiry the highest accepted bidder is charged and receives the lot exactly once in the same transaction.

The server emits full `state:snapshot` messages after committed changes. Optional sound or animation hints
never mutate authoritative state. Reconnect always receives a full snapshot and reconciles pending commands.
Clients ignore old revisions and request a sync after gaps. Public projections never include ratings, future
queues, ballot targets, tokens or other private state.

Relevant errors include `INVALID_PHASE`, `NOT_HOST`, `STALE_ACTION`, `INVALID_BID`, `INSUFFICIENT_FUNDS`,
`DROPPED_OUT`, `NO_LOT_PASSES`, `LOBBY_FULL`, `INVALID_CODE`, `INELIGIBLE_CONTENT`, `ALREADY_VOTED`,
`VOTING_INCOMPLETE`, `UNAUTHORIZED` and `RATE_LIMITED`.

Handle disconnect races with connection-generation identity; an old socket cannot mark a resumed session
offline. On restart, reload persisted room state and process expired deadlines once. No multi-instance
deployment until distributed serialization and timers are designed.
