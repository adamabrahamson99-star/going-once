# Going Once — Master build guide v1.0

Consolidated specification. Modular docs are the source of truth for future edits. Read AGENTS.md for implementation workflow.

# Product design
Going Once is a portrait-only online party game for 2–8 guests. Bid virtual dollars to assemble the best set, debate with friends, and discover the official ratings. No real-money wagering, cash-out, ads, public matchmaking, chat, voice, or accounts. Same-room and remote play use the same online service. Tagline (proposed): Bid. Build. Brag.

## Session flow
Home → guest name/avatar → host or join → lobby → category reveal → repeated auctions → showcase/debate → optional voting → host-triggered last-to-first results → next round or final results → rematch/exit. Host is a competing player. All players see budgets, collections, purchases and history. Ratings and future items are private until that round's reveal. One category per round; 1–3 rounds, distinct randomly selected categories, fresh budgets and collections every round; cumulative scores determine winner. Recent completed results stored locally. Rematch retains connected guests and editable settings but creates new game ID.

## Settings
Confirmed: 2–8 players; budget presets 25/50/75/100 and custom; configurable collection size and timer including off; 1/2/3 rounds; voting toggle. Proposed defaults: $50, 5 slots (range 3–10), 15 seconds (off/5/10/15/30/60), one round, voting on, integer custom budget 1–1000; enabled starter packs all three. No position requirements. No readiness gate. Start only when at least two connected players and enough eligible distinct categories. Show estimated auction count = players × slots × rounds, not a guaranteed duration.

## Scope
First private alpha: complete gameplay, starter packs, guest reconnect, locally saved results, basic share image; production release adds verified store expansion purchase flow, original licensed assets and polished accessibility. Expansion purchase architecture is required; real purchases must not block free private testing. All three starter packs free; paid expansion content separate. No AI inference in gameplay. Name and tagline not trademark-cleared.

---

# Authoritative rules
## Auction algorithm
For each round freeze seats in lobby join order and starting settings. Select exactly N=seat count × slots distinct items. Choose initial start seat randomly (proposed), then advance the seat anchor by one each lot, wrapping; skip ineligible seats. Maintain current lot, highBid=0, leader=null, passed set, turnId, active seat and deadline. Eligible = collection not full. A positive-balance, nondeparted eligible player can bid if balance >= highBid+1; leader never bids against self and is skipped while leading. First bid at least $1; subsequent total bid at least highBid+1; whole dollars only, <= bidder balance. Pass permanently excludes player for that lot. Insufficient funds auto-skip; no charge until settlement. Timed turn expiry is a pass. No reentry after pass. Reject stale turn IDs, unauthorized actors, noninteger or over-budget bids.

After each action find next clockwise challenger who has not passed and can exceed current bid. If leader exists and no challenger remains, award to leader at highBid. If no leader and no possible bidder remains, allocate at $0 to next zero-balance eligible seat clockwise from lot anchor; otherwise highest balance among eligible seats, ties resolved clockwise from anchor. This includes departed seats for forced allocations (proposed, preserves original slot count). If only one positive eligible player remains with no bid, give them a chance to bid or pass, rather than automatically charging. If all eligible players are bankrupt or departed, resolve without waiting. Completed seats excluded. Each resolution atomically writes ownership and price, deducts price once, advances lot and persists state; never discard an item. If no slots remain move to showcase. Every lot fills exactly one slot. All budgets nonnegative; total spending equals starting budget minus remaining budget.

## Departure policy (proposed clarification)
Temporary disconnect preserves identity and eligibility to win; after 10 seconds on a disconnected turn auto-pass even if timer off (earlier configured deadline wins). Explicit leave during game permanently forfeits winning for entire game, automatically passes future turns, retains acquired items and fills remaining slots under ordinary forced allocation. A departed current leader still receives the item if nobody outbids them, since accepted bids are binding. A disconnected player is marked permanently departed after 120 seconds continuous absence, disclosed on reconnect UI. If no active contenders remain abandon game; one remaining contender may finish and win. Host cannot kick during game. Host migration after 30 seconds disconnected, immediate on explicit exit; oldest connected eligible seat becomes host, no automatic reclaim. Do not pause game on migration.

## Round end and votes
Show complete sets and prices with no ratings. Host opens voting after debate if enabled; otherwise can reveal. Each nondeparted participant must submit exactly one immutable vote for a different nondeparted player. Anonymous totals only after reveal; no early closing or abstention for eligible players. Disconnect retains required vote until reconnect or permanent departure; after departure exclude that voter's ballot and ballots targeting them, reopen affected voters' ballot (proposed exception to lock); if fewer than two eligible players remain bypass voting as impossible, zero bonus. Freeze valid ballots atomically when all required votes exist. Host reveal only after voting complete; host cannot override. Reveal round ratings, base sums, vote totals, bonus and round/cumulative ranks. Score = sum(integer item ratings) + 10 × received valid votes; voting off yields zero. Unused money has no score effect. Ties share rank (competition ranking 1,1,3) and joint winners. Exclude forfeited players from winning; historical finalized rounds immutable. Overall sum of finalized round scores; max per round 100×slots+10×(players−1). Reveal tied groups together last to first. Host starts next round after results; no repeated categories within game. Host can return connected players to lobby after final results.

---

# Content and balancing
Server-only versioned content catalog. ThemePack(id, slug, name, entitlementKey nullable, active); Category(id, packId, name, active); Item(id, categoryId, name, rating integer 0–100, active). Text only; no item images. Ratings curated by developer, subjective and versioned, never generated live. Snapshot selected item names and ratings on game start to prevent edits altering ongoing games.

Starter proposed category list: Sports: NBA Starting 5, NFL Legends, Soccer Dream Team, Greatest Athletes, MLB Legends. Entertainment: Greatest Movies, TV Shows, Movie Villains, Disney Characters, Comedy Movies. Food & Drink: Fast Food Chains, Pizza Toppings, Best Snacks, Candy, Breakfast Foods. These are candidate categories, not supplied finished datasets. Aim 100–250 distinct entries where meaningful. Verify content and naming/licensing before commercial release. No duplicate normalized names in category.

Balanced draw proposed: low 0–49 (30%), medium 50–79 (40%), high 80–100 (30%). For N items compute quota floors then distribute remaining slots by largest fractional remainder, tie order high, medium, low. Sample uniformly without replacement within each band then Fisher–Yates shuffle with server random source. If a band has fewer than quota, cap and redistribute deficits among bands with remaining capacity by closest-to-target proportions; never duplicate; reject only if total items < N. Log distribution privately. Select distinct eligible categories uniformly from union of enabled, entitled packs; each must contain >= N items. Validate enough categories for requested rounds before start, no silent repeats. No pool preview or tier distribution in public payloads. Test with seeded RNG; production uses secure random seed.

CSV columns: pack_slug,category_slug,item_id,item_name,rating,active. JSON equivalent nested packs/categories/items. Import CLI validates entire file before transactional upsert, supports dry-run, version and explicit deactivate; no implicit deletion. Reject invalid IDs, duplicate names, noninteger ratings, missing references. Provide synthetic fixture data for tests only, excluded from production. Developer must supply and review actual rating catalog before release; do not claim generated ratings are approved.

---

# Networking and sessions
Socket.IO over TLS; REST health and guest session creation/resume endpoints. Server authoritative; authenticate each socket with opaque random session token (>=128 bits), store hash server-side, secure storage on mobile; lobby code is discovery, not authentication. Manual reentry of code resumes only with stored credential; offer separate recovery secret if cross-device recovery is desired later. Code alone never impersonates a player. Six uppercase alphanumeric characters, cryptographically random, unique active lobby index, case-insensitive input. Rate limit join/create and actions; sanitize 1–20 character display names (proposed); avatars restricted to catalog IDs. No joining active game except authenticated reconnect. Lobby max eight, min two connected; remove disconnected lobby seats before start. Host-only settings/kick/start/reveal/next/rematch validated server-side. Kick revokes lobby membership. Lobby idle expiration proposed 30 minutes with no connected users; active games with all departed abandoned. Persist completed games server-side for short recovery window (proposed 24h), local history remains; retention configurable.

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

---

# Architecture
Chosen mobile: React Native + Expo + TypeScript, Expo Router, Zustand for client view state, native secure storage for guest credential, local SQLite or AsyncStorage for recent results/preferences. Proposed backend: Node.js LTS + Express + Socket.IO, PostgreSQL + Prisma, runtime schema validation (Zod), npm workspaces. Pin mutually compatible versions after checking official docs; no guessed version numbers. Single authoritative server instance on existing Hetzner VPS, containerized, behind existing HTTPS proxy or Caddy if none. Never overwrite existing reverse proxy or applications. Use development builds for native purchase/haptic/audio modules as required, not assume Expo Go supports them.

## Layout
apps/mobile/{app,components,features,stores,services,assets}; apps/server/{src,prisma}; packages/shared (public DTOs, validators); packages/game-engine (pure deterministic server-only reducer, never bundled mobile); content/; infrastructure/; tests/; docs/. Keep private catalog, rating data and engine server-only. Shared schemas distinguish public projection from internal state.

## State machine
LOBBY → CATEGORY_REVEAL → AUCTION_ACTIVE ↔ AUCTION_RESOLVED → SHOWCASE → VOTING (if on) → REVEAL_READY → ROUND_RESULTS → CATEGORY_REVEAL (next round) or GAME_RESULTS → LOBBY (new game). Also ABANDONED terminal. Server owns transition timing; proposed reveal/settlement presentation windows 2s/1s, persisted deadlines. Host actions cannot skip required phase. Final round produces cumulative result atomically with final round result, UI can show both. Reconnect during animation renders current authoritative phase; animation never gates correctness.

## Consistency
Pure reducer(state, validatedCommand, clock, rng) returns new state + effects. Serialize commands and timeout events per lobby; in DB transaction lock lobby/game row, verify revision, write state + action receipt + normalized ledger/result updates, commit before broadcast. Durable state snapshot JSON plus normalized audit rows; treat snapshot as recovery source and ledger as transactionally consistent audit. DB uniqueness prevents double awards and votes. Timer scheduler derives from persisted deadlines, uses idempotent commands. Use fake clock and seeded RNG in tests. Avoid unbounded recursive lot resolution (queue transitions).

## Security
Private DB network, least privilege roles, environment secrets, TLS, restricted CORS/origins as applicable, bounded payloads, rate limiting and structured redacted logs; never log tokens or ballot mappings. Public DTO allowlist, no raw ORM objects in socket response. No ratings or queue in mobile bundle, public endpoints or analytics. Host has no privileged game data. Validate all purchase receipts server-side. Minimal guest data and retention; provide local history clear and session reset. No actual currency transfer or gambling.

---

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

---

# Mobile UI specification
Portrait only, dark modern competitive. Proposed tokens: bg #10131D, surface #202436, primary #A78BFA, money #B6F36E, gold #EAC361, text #FFFFFF, muted #9195A8. Use accessible contrast, text labels alongside status colors, minimum 44pt/48dp targets, safe areas, dynamic text, screen reader labels, reduced motion. Typography bold sans, tabular numeric bids, spacing 4/8/12/16/24, rounded cards. Playful competitive copy. 24 original mixed animal/human/robot/monster illustrated avatars proposed; no copyrighted assets. Text-only items.

## Screen requirements
| Screen | Requirements |
|---|---|
| Home | Going Once wordmark, Host, Join, Recent Games, How to Play, Settings, optional resume |
| Guest setup | Name and avatar grid; reuse local preferences |
| Join | Six-character code uppercase, validation, errors, resume if credential matches |
| Lobby | Code copy/share, eight seats, host badge, connection, kick pregame, editable themes/settings host only, start validation |
| Themes | Sports/Entertainment/Food & Drink free, expansion locked state and purchase/restore; guests read-only |
| Settings | budget presets/custom, slots, timer/off, rounds, voting toggle; total auction count |
| Category reveal | Round number, category, budget reset; short animation |
| Auction | Round/lot progress, current item, high bid/leader, player cards with balance/slot progress/status, countdown, bid/pass dock; tabs Sets and History |
| Sets | Every player's item names and prices, empty slots, no rating |
| History | Past lot, buyer, price, free allocation reason; previous rounds accessible |
| Showcase | All completed sets, no current-round scores, host opens vote/reveal |
| Voting | Other eligible sets only, single selection confirmation, locked receipt, submitted count; no targets visible to others |
| Results | Last-to-first reveal including tied groups, base + bonus = score, cumulative standings, individual ratings, host next/replay |
| Recent games | Locally persisted completed results, detail, clear history |
| Preferences | Sound, optional music, haptics, reduced motion, help, purchase restore |

Bid input initializes to highBid+1 (or 1); plus/minus, quick +1/+5/+10, direct numeric input. Clamp shortcuts to balance or disable; direct input validated. Show total bid, not increment; confirm via Bid button; Pass commits immediately. Disable while not turn or pending ack; preserve controls when browsing sets/history via sticky turn dock or return-to-auction prompt. Never optimistically deduct funds. Eight players use compact scrollable cards; active seat always identifiable. Reconnect banner and stale state disables inputs. Lobby validation errors explain insufficient categories or disconnected players.

Animations: join pop, category card, bid bounce, timer pulse, SOLD stamp, forced item message, collection complete, score count/confetti. Moderate durations, no required delay for reduced motion. Sound effects with toggle, optional music off by default (proposed), haptics toggle. Original/licensed audio only. Share result image generated locally from final public data, no session IDs, join codes or hidden ballots; native share sheet. Persist recent 20 completed games locally (proposed), no account sync. How to Play explains forced allocation and optional voting. Provide loading, empty, error and offline states for each screen.

---

# Expansion purchases
Confirmed: in-app purchases for expansions, initial private testing. Reconcile earlier free launch decision by making all three starter packs free permanently for MVP; future expansion packs paid. Proposed nonconsumable per-pack purchase; host entitlement unlocks pack for all guests in that lobby, no guest purchase needed. No ads, subscriptions, consumable currency, wagering or cash-out. Host migration during game preserves frozen pack eligibility; on rematch new host's entitlements determine selectable packs, remove locked selections with notice.

Use native Apple/Google billing through a compatible React Native purchase library or managed purchase service selected after verifying current official documentation. Server verifies transaction with store or trusted provider; idempotent entitlement grant, refund/revocation handling, restore purchases on guest device, store account is external identity; do not promise cross-platform transfer without accounts. Never trust client boolean or accept payment outside platform rules for digital packs. Provide clear price from store, purchase pending/canceled/error states, restore and support. Private alpha uses sandbox or explicit test entitlement only on nonproduction environment; no real charges, no purchase bypass in production. Paid pack prices/names, store accounts/product identifiers and legal policy are pending owner decisions. Verify current store requirements before public release; no live products configured by this documentation.

---

# Deployment to existing Hetzner server
Local first: use pinned Node package manager and Expo development builds; Docker Compose PostgreSQL with local-only port; migrations and seed test catalog. .env.example documents DATABASE_URL, API_PUBLIC_URL, PORT, SESSION_TOKEN_PEPPER, allowed origins, content path, log level, retention settings and optional store verification credentials. No real secrets in repo. Mobile EXPO_PUBLIC_API_URL contains HTTPS endpoint only; never put secrets in EXPO_PUBLIC variables.

Before touching existing VPS, inventory OS, CPU/RAM/disk, running containers/services, listening ports, existing reverse proxy and domain/DNS; obtain explicit owner approval for changes. No SSH credentials or server inventory provided. Use isolated Compose project going-once, private DB network and named volume, unique internal port, no public DB port; reuse existing proxy with separate hostname and WebSocket support, or Caddy only if no conflict. Do not stop unrelated services, modify shared firewall blindly, or overwrite proxy configs. Back up existing config and DB; run migrations with backup and rollback plan. Health endpoint /healthz, readiness /readyz, TLS, restart policy, log rotation, metrics for active rooms, event latency, errors, reconnects, disk. DB backup encrypted off-host and restore drill. Deploy staging before production; verify restart recovery, real devices on separate networks, no data leakage. Roll back application image and compatible migration if failure. Single instance initially; assess capacity through load tests, not assumed. No deployment performed by this guide.

Private distribution: configure unique bundle/package IDs, Apple/Google developer accounts, signing, Expo EAS profiles or equivalent, TestFlight and Android internal testing. Check current platform rules, privacy disclosures and purchase requirements before release. Keep staging and production separate. Domain, server resources, signing credentials and store products remain owner inputs.

---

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

---

# Implementation roadmap
Do not build all phases in one unreviewed change. Each milestone ends with commands run, passing tests, changed files, known issues and owner review. Do not mark incomplete tests as passed.

| Milestone | Deliverable | Gate |
|---|---|---|
| 1 Foundation | workspace, Expo app, server, shared schema, Prisma, local compose, lint/typecheck/CI | clean install, health, DB migration, mobile opens |
| 2 Auction engine | pure reducer, timers, rotation, settlement, forced allocation | A01–A09 pass |
| 3 Lobby/network | sessions, code, host permissions, socket projection, recovery | M01–M06 and P01/P02 pass |
| 4 Content | import CLI, synthetic fixture, category selection, balanced draw | C01–C03 pass; owner review launch catalog |
| 5 Mobile core | home/setup/join/lobby/settings/category/auction/sets/history | 2+ devices play complete round |
| 6 Rounds/votes | showcase, mandatory optional votes, round/cumulative results, rematch | V01–V04, S01–S03 pass |
| 7 Polish | avatar assets, animations, audio, haptics, accessibility | U01/U02/U04 pass |
| 8 Extras | tutorial, local history, share image, expansion billing abstraction/sandbox | U03/P03 pass in applicable environment |
| 9 QA | load/recovery/security/device tests, playtest tuning | release gates in TESTING |
| 10 Deployment | staged Hetzner deployment and private beta | owner approves infra changes, TLS, backup restore, tester builds |
| 11 Public readiness | verified store billing, approved content/assets, policy/store review | owner approves public release |

First Codex task: inspect repository, read AGENTS and all specs, report existing files and conflicts, create implementation plan and proceed with milestone 1 only. If repository empty, scaffold. No destructive rewrite or production deploy. Add docs/IMPLEMENTATION_STATUS.md tracking milestone, tests and deviations. Ask owner only for consequential unresolved decisions, credentials or destructive actions; implement proposed defaults behind configuration otherwise.

---

# Decision record and unresolved inputs
User-confirmed requirements are captured throughout the specs. Proposed implementation defaults are not user-confirmed: exact color tokens/tagline; 3–10 slots/default 5; $50/default 15s/one round/voting on; custom budget 1–1000; minimum bid/raise $1; first lot random anchor; 30/40/30 bands and sparse-band fallback; 10s disconnect turn grace, 120s permanent departure, ballot invalidation on departure, skip voting when <2 eligible; 30min empty lobby expiration, 24h server recovery retention, 20 local recent results; host entitlement sharing; nonconsumable purchases; music off; exact technical libraries beyond React Native/Expo/TypeScript; proposed latency/load target. These defaults resolve ambiguities without blocking implementation and may be revised through playtesting. Mandatory voting remains strict for eligible players; no host skip. No real catalog, reviewed ratings, avatar/audio assets, trademark clearance, purchase prices, domain, server specs, credentials or store IDs supplied. These are release inputs, not invented deliverables. This kit specifies software; no application code, infrastructure changes or executed gameplay tests are claimed.
