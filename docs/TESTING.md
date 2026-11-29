# Acceptance tests
Automate pure reducer unit/property tests, database integration tests, real Socket.IO multi-client tests, mobile component/e2e tests and physical device smoke tests. Use fake clock, deterministic fixtures, disposable DB. No production data. Suggested Vitest + React Native Testing Library + Maestro or equivalent; verify compatibility.

| ID | Scenario | Expected |
|---|---|---|
| A01 | opening $1, raises, pass | valid ascending bids; pass permanent for lot |
| A02 | out of turn, negative, fractional, over balance, equal bid | reject without state change |
| A03 | duplicate command and concurrent timeout/bid | exactly one accepted transition, no double charge |
| A04 | leader only remaining | award at winning bid once |
| A05 | everyone passes with bankrupt seat | next eligible bankrupt gets free item |
| A06 | all pass, no bankrupt, richest tie | clockwise tie resolution, zero charge |
| A07 | full seat, all bankrupt, all departed | skip full, terminate or abandon correctly |
| A08 | sole positive eligible | gets bid/pass opportunity; never forced to pay |
| A09 | randomized simulated 2–8 seats, 3–10 slots | exactly N unique awards, nonnegative balances, no deadlocks |
| C01 | quotas and sparse bands | correct rounding, redistribution, no duplicate |
| C02 | insufficient distinct eligible categories | reject start with actionable error |
| C03 | catalog edited midgame | snapshot unchanged |
| M01 | wrong/full code, late join | reject; valid authenticated resume works |
| M02 | two devices attempt same seat | identity protected; old connection superseded |
| M03 | host disconnect 30s | transfer once to connected player |
| M04 | timer off, disconnected turn | pass after grace; reconnect restores state |
| M05 | server restart midlot | persisted balance and deadline, no duplicate award |
| M06 | duplicate/reordered packets | revision guard, resync, idempotent action receipt |
| V01 | self vote/duplicate/invalid target | reject |
| V02 | incomplete voting | host reveal rejected, mandatory vote gate |
| V03 | voter/recipient forfeits | invalidate affected ballots, reopen eligible voters, resolve if one remains |
| V04 | voting disabled | skip voting, zero bonus |
| S01 | score ties, votes alter winner | exact integer sums, joint winners, no money bonus |
| S02 | 3 rounds | distinct categories, reset wallets/sets, cumulative sums |
| S03 | departure after round | finalized history unchanged; forfeited not winner |
| P01 | inspect all client traffic pre-reveal | no hidden scores, queue, vote targets, tokens |
| P02 | unauthorized host action | reject |
| P03 | purchase restore, invalid receipt/refund | valid entitlement only, revocation, no duplicate grant |
| U01 | 8 players, smallest device, large text | controls visible, scroll, no clipped bid dock |
| U02 | background/foreground and network loss | no stale input, resync, correct countdown |
| U03 | results share and recent history | final public data only, local clear works |
| U04 | audio/haptics/reduced motion | preferences respected |

Load target proposed: 50 concurrent 8-player rooms on staging; measure p95 ack latency target <500ms under simulated typical network, no lost committed actions; tune against actual VPS resources. Test restart and backup restoration. Release gate: all deterministic/integration tests pass; full 2-, 4-, 8-player real-device games including 3 rounds, voting on/off; no critical bugs or hidden data leaks; documented known issues. Playtest economics and session length rather than assert fun or balance from synthetic tests.
