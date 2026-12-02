# Acceptance tests
Automate pure reducer unit/property tests, database integration tests, real Socket.IO multi-client tests, mobile component/e2e tests and physical device smoke tests. Use fake clock, deterministic fixtures, disposable DB. No production data. Suggested Vitest + React Native Testing Library + Maestro or equivalent; verify compatibility.

| ID | Scenario | Expected |
|---|---|---|
| A01 | 3-second opening, simultaneous opening bid and raises | actions rejected before open; any eligible player may bid afterward |
| A02 | negative, fractional, equal, self-raise, over-balance and dropped-out bid | reject without state change |
| A03 | later bid versus old timeout; bid at current deadline | accepted bid resets full timer; old callback stale; late bid rejected |
| A04 | disconnect/departure after accepted bid | bid remains binding and winner is charged exactly once |
| A05 | everyone drops out before any bid | item tossed, nobody charged, one shared pass spent |
| A06 | fourth all-out unbid lot | final Drop Out rejected with `NO_LOT_PASSES`; someone must bid or claim $0 |
| A07 | all players depart | abandon without an extra award or debit |
| A08 | $0 claim then paid bid | claim starts timer; $1 outbid resets it; correct winner settles |
| A09 | simulated 2–8 seats, 3–5 slots | every collection fills, queue ≤ players×slots+3, money conserved, no deadlocks |
| C01 | quotas and sparse bands | correct rounding, redistribution, no duplicate |
| C02 | insufficient distinct eligible categories | reject start with actionable error |
| C03 | catalog edited midgame | snapshot unchanged |
| M01 | wrong/full code, late join | reject; valid authenticated resume works |
| M02 | two devices attempt same seat | identity protected; old connection superseded |
| M03 | host disconnect 30s | transfer once to connected player |
| M04 | disconnect during live inactivity timer | timer is unchanged; reconnect restores high bid, bid sequence and deadline |
| M05 | server restart during opening/live bid | persisted phase/deadline; expired highest bid settles once |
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
| U04 | opening cue, audio/haptics/reduced motion | preferences respected; reduced motion keeps countdown text and timing |

Load target proposed: 50 concurrent 8-player rooms on staging; measure p95 ack latency target <500ms under simulated typical network, no lost committed actions; tune against actual VPS resources. Test restart and backup restoration. Release gate: all deterministic/integration tests pass; full 2-, 4-, 8-player real-device games including 3 rounds, voting on/off; no critical bugs or hidden data leaks; documented known issues. Playtest economics and session length rather than assert fun or balance from synthetic tests.
