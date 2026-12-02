# Authoritative rules

## Simultaneous auction rules (owner decisions, 2026-12-01)

These rules replace all turn-based auction and per-player-pass rules below.

- **Opening.** Each lot appears with a persisted, server-authoritative 3-second countdown. Player actions
  are rejected until it expires. Bidding then opens for every connected, eligible player at once with no
  active seat, leader or challenger role.
- **Bids.** Bids are binding whole-dollar totals. The first paid bid is at least $1; a player with a $0
  balance may make a $0 claim on an unbid lot. Every later bid must exceed the current high bid by at
  least $1 and may not exceed the bidder's balance. The current highest bidder cannot raise their own bid.
  Only the winner pays, atomically with ownership at settlement.
- **Inactivity timer.** Lobby presets are 10 / 15 / 20 / 30 seconds. No sale deadline exists before the
  first accepted bid. The first bid starts the timer, and every later accepted bid replaces the deadline
  with `acceptedAt + auctionSeconds`. Invalid, duplicate, unaffordable and late bids do not reset it. At
  expiry the highest accepted bid wins. A bid at or after the authoritative deadline is late.
- **Drop Out.** Drop Out permanently excludes that player from further bids on the current lot. There is
  no re-entry. An already accepted bid remains binding after its bidder drops out, disconnects or departs.
  If a bid exists, the timer continues even when every player has dropped out.
- **Shared lot passes.** If every eligible player drops out before any bid, the item is tossed, nobody
  pays or receives it, and the lobby spends one of three shared passes for that round. After three tossed
  lots, the final active player cannot drop out of an unbid lot and must open at $1 or claim at $0 when
  broke. Shared passes reset each round; dropping out after a bid never spends one.
- **Eligibility and departures.** Eligible means not departed and collection not full. A disconnected
  eligible player remains in the lot until reconnect or permanent departure. If departure leaves all
  remaining eligible players dropped out on an unbid lot, spend a shared pass when available; otherwise
  restore the most recent connected drop-out so the lot cannot deadlock. A departed highest bidder can
  still receive the item because accepted bids are binding.
- **Serialization.** The server serializes actions under the lobby transaction lock. Concurrent bids or a
  final Drop Out versus first bid resolve in commit order. Deadline callbacks carry round revision, phase
  and bid sequence guards, so a timer superseded by a later bid cannot settle the lot.
- **Queue and completion.** Queue exactly `players × slots + 3` distinct items. Tossed lots consume a queue
  entry but fill no collection slot. Unneeded replacements are marked unused. The round ends when every
  nondeparted player has a full collection or no eligible players remain.

## Historical v2.1 rules (superseded where conflicting)

These rules replace the older text below wherever the two conflict.

- **Passes and dropping out.** (Updated 2026-11-30.) Each player gets 3 passes per round. On a lot nobody has bid on, you bid or pass, and passing costs one pass. Once someone is winning the lot (including a $0 claim), you raise or **drop out**. Dropping out is free and takes you out of that lot. With no passes left you must open the bidding on an unbid lot. If you cannot afford to raise, your turn is skipped at no cost.
- **Tossed lots.** If every player still in the lot passes and nobody has bid, the item is tossed. Nobody receives it, nobody pays, and the next item comes up. The seat anchor still advances. Random free allocation, including the "zero balance" and "highest balance" rules, is removed.
- **Players with $0.** A player with $0 gets a turn on a lot nobody has bid on. They can take it free (a $0 claim) or spend a pass. A player with $0 and no passes left takes it free automatically. Either way, anyone with money can still outbid the $0 claim.
- **Timer and disconnection.** When a turn runs out while someone is winning, the player drops out for free. On an unbid lot, a pass is spent if one is left. Otherwise a connected player makes the minimum bid ($1), or claims for $0 when broke, and a disconnected player is skipped without spending money.
- **Leaving.** A player who leaves stops receiving items. The round ends when every remaining player has a full collection. A departed leader still receives a lot they were winning.
- **Item queue.** Each round queues players × (slots + 3) items, so tossed lots always have replacements. Items not needed are marked unused.
- **Scoring.** Score = item ratings + 25 points per vote received + 1 point per leftover dollar.
- **Voting.** Voting is automatic with 3 or more players still in the game. Games with 2 players skip voting and award no vote points. The voting on/off setting is removed.
- **Settings presets.** Budget $10 / 20 / 30 / 40 / 50, slots 3 / 4 / 5, timer off / 30 s / 1 min, rounds 1–5, and one or more theme packs.
## Auction algorithm
For each round freeze seats in lobby join order and starting settings. Select exactly N=seat count × slots distinct items. Choose initial start seat randomly (proposed), then advance the seat anchor by one each lot, wrapping; skip ineligible seats. Maintain current lot, highBid=0, leader=null, passed set, turnId, active seat and deadline. Eligible = collection not full. A positive-balance, nondeparted eligible player can bid if balance >= highBid+1; leader never bids against self and is skipped while leading. First bid at least $1; subsequent total bid at least highBid+1; whole dollars only, <= bidder balance. Pass permanently excludes player for that lot. Insufficient funds auto-skip; no charge until settlement. Timed turn expiry is a pass. No reentry after pass. Reject stale turn IDs, unauthorized actors, noninteger or over-budget bids.

After each action find next clockwise challenger who has not passed and can exceed current bid. If leader exists and no challenger remains, award to leader at highBid. If no leader and no possible bidder remains, allocate at $0 to next zero-balance eligible seat clockwise from lot anchor; otherwise highest balance among eligible seats, ties resolved clockwise from anchor. This includes departed seats for forced allocations (proposed, preserves original slot count). If only one positive eligible player remains with no bid, give them a chance to bid or pass, rather than automatically charging. If all eligible players are bankrupt or departed, resolve without waiting. Completed seats excluded. Each resolution atomically writes ownership and price, deducts price once, advances lot and persists state; never discard an item. If no slots remain move to showcase. Every lot fills exactly one slot. All budgets nonnegative; total spending equals starting budget minus remaining budget.

## Departure policy (proposed clarification)
Temporary disconnect preserves identity and eligibility to win; after 10 seconds on a disconnected turn auto-pass even if timer off (earlier configured deadline wins). Explicit leave during game permanently forfeits winning for entire game, automatically passes future turns, retains acquired items and fills remaining slots under ordinary forced allocation. A departed current leader still receives the item if nobody outbids them, since accepted bids are binding. A disconnected player is marked permanently departed after 120 seconds continuous absence, disclosed on reconnect UI. If no active contenders remain abandon game; one remaining contender may finish and win. Host cannot kick during game. Host migration after 30 seconds disconnected, immediate on explicit exit; oldest connected eligible seat becomes host, no automatic reclaim. Do not pause game on migration.

## Round end and votes
Show complete sets and prices with no ratings. Host opens voting after debate if enabled; otherwise can reveal. Each nondeparted participant must submit exactly one immutable vote for a different nondeparted player. Anonymous totals only after reveal; no early closing or abstention for eligible players. Disconnect retains required vote until reconnect or permanent departure; after departure exclude that voter's ballot and ballots targeting them, reopen affected voters' ballot (proposed exception to lock); if fewer than two eligible players remain bypass voting as impossible, zero bonus. Freeze valid ballots atomically when all required votes exist. Host reveal only after voting complete; host cannot override. Reveal round ratings, base sums, vote totals, bonus and round/cumulative ranks. Score = sum(integer item ratings) + 10 × received valid votes; voting off yields zero. Unused money has no score effect. Ties share rank (competition ranking 1,1,3) and joint winners. Exclude forfeited players from winning; historical finalized rounds immutable. Overall sum of finalized round scores; max per round 100×slots+10×(players−1). Reveal tied groups together last to first. Host starts next round after results; no repeated categories within game. Host can return connected players to lobby after final results.
