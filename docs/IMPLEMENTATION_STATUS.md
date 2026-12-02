# Implementation status

## Milestone 7 animated scoring (2026-12-01)

Round and final results now open with players in a one-time shuffled presentation order and concealed exact totals. Each player's proportional score bar fills, the top score receives a short gold marquee announcement and sound cue, and the rows then animate into the server's official ranking. The first three official positions receive compact gold, silver and bronze medals; tied players retain the same authoritative rank and medal. Player avatars, tappable item/vote/money scorecards, host progression controls and scroll support for a full eight-player table remain available. Final results use cumulative totals. Reduced Motion skips the sequence and renders the finished standings immediately.

| Verification | Result |
| --- | --- |
| `npm run lint` | Passed. |
| `npm run typecheck` | Passed across all workspaces. |
| `npm test` | 22 passed, including scoring math and competition ties. |
| `expo export --platform all` | Android, iOS and web exports succeeded. |
| Scoring browser check | Passed animated round results at 320 × 568 and reduced-motion final results at 390 × 844; verified shuffled start, score-bar growth, winner announcement, official reorder, cumulative scoring and podium medals. |

## Simultaneous bidding and shared lot passes (2026-12-01)

The owner replaced turn-based auctions with simultaneous bidding. Every lot now has a persisted 3-second
opening countdown. Bidding then remains open without a sale deadline until the first accepted bid. The
first bid starts the lobby's 10/15/20/30-second inactivity timer, and each later accepted higher bid resets
the full duration. Deadline callbacks use phase, revision and bid-sequence guards, so an obsolete timer
cannot settle after a newer bid. Settlement still commits ownership, debit and history exactly once.

**Drop Out** permanently removes a player from further bids on that lot; accepted bids remain binding.
If every eligible player drops out before a bid, the item is tossed and the lobby spends one of three
shared round passes. After all three passes, the final active player must bid or claim for $0. The bounded
queue is now `players × slots + 3`. Per-player passes, active seats, turn IDs and leader/challenger roles
were removed from the engine, public contract and app.

The Marquee auction screen displays 3–2–1 with the existing original cue and lot bell, exposes the bid dock
to every eligible player simultaneously, labels paddles **High bid** or **Out**, shows shared passes, and
explains that the timer resets after every accepted bid. Reduced motion preserves countdown text and server
timing while suppressing scaling and movement. How to Play and the lobby timer controls describe the new rules.

Migration `20261201000000_simultaneous_bidding` renames persisted settings to `auctionSeconds`, maps Off to
15 seconds and 60 to 30, adds shared-pass state to saved rounds and converts a legacy active turn without
discarding accepted bids. It applied successfully to the local PostgreSQL database and to the disposable
integration database. No remote database or Hetzner service was changed.

| Verification | Result |
| --- | --- |
| `npm test` | 22 passed, including opening timing, timer resets, stale callbacks, shared passes, Drop Out, $0 claims, departures and complete-round invariants. |
| `npm run test:multiplayer` | 18 passed against a disposable PostgreSQL database, including real Socket.IO reset timing, idempotency, restart recovery, privacy, voting and rematch. |
| `RUN_ROOM_LOAD=1 npm run test:multiplayer` | 19 passed. All 50 simultaneous eight-seat opening bids committed; loopback p95 acknowledgement latency was 120.3 ms. |
| `npm run lint` and `npm run typecheck` | Passed across all workspaces. |
| `npm run export --workspace @going-once/mobile` | Android, iOS and web exports succeeded. |
| `npm run db:migrate` | Applied the simultaneous-bidding migration to the local development database. |

A real-phone playtest remains open for the perceived 3–2–1 timing, simultaneous taps on separate networks,
sound mix, haptics, keyboard layout and reduced-motion experience. The existing browser fixtures describe
the superseded turn UI and were not claimed as current mechanics verification.

## Milestone 7 polish refinement (2026-11-30)

- **Motion and reveal.** The lot/collection card now keeps both faces mounted and makes one eased 520 ms turn, removing the old two-stage 90-degree swap. Category names and the large reveal title pulse gently, and the authoritative reveal window increased from 2.0 to 3.5 seconds. Reduced motion still makes every transition immediate.
- **Category treatment.** The ink banner now separates the category from its prompt with a full gold rule, diamonds and a centered **The prompt** label. The prompt uses the Marquee display face and quotation styling. Browser checks confirmed the banner and lot remain separated at 320 × 568 and 390 × 844.
- **Continuous audio and clicks.** Background music now uses two preloaded copies in Expo Audio's gapless playlist loop. The generated WAV has a zero-sample boundary delta. Shared buttons automatically cycle through three original click sounds; raise/lower/bid controls retain their dedicated cues without doubling.
- **Entry pages.** Host and Join now share a striped marquee guest gate with an auctioneer/bidder badge, themed copy, a large animated avatar preview, the code ticket and a full costumed-critter picker. Their compact layout has no scroll container and keeps both Join fields, all 24 avatars and the submit action visible at 320 × 568.
- **Avatars.** The 24 stable avatar IDs now map to original costumed animals, including the bandit raccoon and classy poodle. A follow-up art pass replaced the flatter anime-adjacent treatment with softly modeled 2.5D storybook materials, proportionate eyes and expressions ranging from skeptical and stoic to serene and smug—not a uniformly smiling cast. The generated transparent atlas and reproducible slicer live with the table assets. Peeks, bows, wiggles, floats and hops run inside circle icons and respect reduced motion.

| Verification | Result |
| --- | --- |
| `npm run lint` | Passed. |
| `npm run typecheck` | Passed across all workspaces. |
| `npm test` | 27 passed, including the 3.5-second reveal deadline. |
| `npm run test:multiplayer` | 18 passed against a disposable local PostgreSQL database; the portable database was stopped afterward. |
| `expo export --platform all` | Android, iOS and web exports succeeded. |
| Browser checks | Landing/entry, prompt layout and v2.1 gameplay checks passed at 320 × 568 and 390 × 844, including reduced motion, three click variants, two-track music preload, card flips and visible controls. |

Actual loop perception, mix balance, haptics and native animation smoothness still need a real-phone listen and motion check.

## Free drop-outs

Dropping out of a lot someone else is winning no longer costs a pass. Passes are spent only to decline a lot nobody has bid on, so the limit still makes players open the bidding, and every free drop-out still ends with the lot having an owner. A turn that times out while someone is winning is also a free drop. The bid dock shows **Drop out** on a contested lot and **Pass · N left** on an unbid one. "How to play" and `docs/GAME_RULES.md` describe the new rule.

## Content review fixes

- **Shorter prompts.** Six prompts over 80 characters were shortened, with the owner's approval, so every prompt fits in two lines on a 320 px phone. The longest is now 79 characters. The changed categories are sp-012, sp-016, fd-008, en-007, en-020 and en-022.
- **Lot title sizing.** The lot title now shrinks to fit the screen width, so the longest item name (62 characters, "The Chronicles of Narnia: The Lion, the Witch and the Wardrobe") shows in full at 320 × 568 and 390 × 844. Before this fix it was cut off at 390 px.
- **Verification.** Lint, typecheck, npm test (25 passing) and npm run test:multiplayer (18 passing) all passed. The browser checks also passed, including one using the longest prompt and item name.

## Category descriptions on the auction card

All 90 scored categories use the workbook's player-facing prompt. Each game freezes the prompt with the category, and the auction card shows it during reveal and bidding. Verified locally with npm run db:migrate, npm run lint, npm run typecheck, npm test (25 passing) and npm run test:multiplayer (18 passing). Mobile web browser checks used the longest prompt at 320 × 568 and 390 × 844 with eight players and visible bid controls.

## Scored auction catalog

Applied the scored catalog migration to the local game database and verified all three pack totals against the workbook (90 categories and 6,679 active items). The multiplayer acceptance suite now checks the lobby catalog and deals a two-player opening round using the stored names and ratings. Verified locally with npm run db:migrate, npm run lint, npm run typecheck, npm test and npm run test:multiplayer. Hosted deployment is pending.

## v2.1 rules and lobby

The game now plays by the v2.1 rules in `docs/GAME_RULES.md`:
- 3 passes per round, each costing one, with a required bid once they run out
- tossed lots when everyone passes, replaced from a larger item queue
- $0 claims, items drawn 55 / 35 / 10
- scores of items + 25 per vote + leftover money
- voting only with 3 or more players

The engine in `packages/game-engine` records a tossed lot as an entry with no winner, so the item queue, auction rows and history stay aligned. Tossed auctions are saved as TOSSED and spare items as UNUSED. Rounds saved before v2.1 load with a full set of passes.

The migration `20261130000000_v21_presets` moves every stored lobby to the nearest preset and drops the voting toggle, in both the settings column and the room snapshot. It was checked against sample old lobbies: $37 became $40, 8 slots became 5, and a 15 s timer became off. It does not touch rounds already in progress.

The new public endpoint `GET /catalog/packs` lists pack names and the names of categories large enough to play. It never sends items or ratings.

In the app:
- **Lobby:** tap-to-cycle setting buttons, a Theme card picker (`ThemePicker.tsx`) with scrolling category columns, and tap-a-paddle to remove a player. The old settings editor is removed.
- **Bidding:** an ink category banner on the lot card and a ⇄ Collections flip showing each player's set. Paddles show pass dots, PASSED and LEADING tags. There are tossed and free-claim states, a "Pass · N left" button, a "Take it free" dock for broke players, and a lot counter showing slots left.
- **Results:** the leftover-money part of the score, and "How to play" text for the new rules.

Verification:
- **Tests:** lint, the workspace typecheck, 25 unit tests (16 engine, including a randomized check across every player count, slot count and budget) and 17 multiplayer integration tests, plus the 50-room load test (18 in all, opening-bid p95 150.8 ms on loopback), passed.
- **Unit coverage:** tossed lots, NO_PASSES, timeout bids, $0 claims, departed seats, rounds saved before v2.1, and scoring with ties and leftover money.
- **Integration coverage:** a tossed lot saved as TOSSED, unused spares, 25-point votes, leftover money, two-player games that cannot vote, and names-only pack lists.
- **Browser checks:** `v21.cjs` covers preset cycling, theme toggling (keeping at least one pack), the card flip, pass counts, NO_PASSES, take-it-free, tossed lots and showcase voting. It ran at 320 × 568 and 390 × 844 with motion, plus 390 × 844 with reduced motion. The earlier layout and landing checks still pass.
- **Exports:** Expo exports for Android, iOS and web succeeded.

Still to do:
- Only 3 categories (one per pack) have items, so games of more than 3 rounds cannot start until the new content is drafted.
- Real-phone checks and playtesting of the "must bid" rule remain.

## Installable web app and app icon

Players can add the web build at /play/ to their home screen, and it opens full-screen without browser bars. `apps/mobile/public/index.html` replaces the default web template. It adds the web app manifest, theme color, favicon, Apple touch icon and Apple full-screen tags. The page background is now cream, so there is no white flash while loading. `public/manifest.webmanifest` sets standalone display, portrait orientation and the Marquee colors, and lists regular and maskable icons. All paths are relative, so the same files work at / locally and under /play/ on staging. The server needs no change, because `express.static` already serves the files with the correct types.

`app.json` now uses `userInterfaceStyle: light` for the cream theme and sets the app icon, the Android adaptive icon and the web favicon in preparation for EAS builds. The icon PNGs are rendered from `assets/brand/icon.svg`, whose comment lists every size and scale.

Verification ran `expo config`, lint, the workspace typecheck, 18 tests, the layout, sound and landing browser checks, and Expo exports for Android, iOS and web. A staging-style export with the /play base path was served through `express.static` exactly as the API serves it. The /play request redirected to /play/ and the app rendered. The manifest returned `application/manifest+json`, and all icons returned 200. Chrome's installability check reported no errors in a normal profile. Its only report in an incognito profile is expected there. Adding to the home screen on a real iPhone and Android phone remains a device check.

## Sound, music and motion pass

`components/TableFeedback.tsx` is now a single `FeedbackProvider` mounted above every screen. Any page can play a cue, and music continues between pages. The lobby and showcase screens had lost the feedback component when they became full-screen layouts. They now get sounds and haptics again. Preferences moved to a v2 storage key that keeps the earlier Sound, Haptics and Reduce motion choices and turns music on. On the web, music waits for the first tap or key press, as browsers require.

`apps/mobile/scripts/make-sounds.mjs` generates every sound from code with seeded noise, so the files are original and reproducible. The sounds are a desk bell for each new lot, rising and falling pops for raise and lower, a gavel knock for a bid and a soft click for buttons. The music is a 27-second, 72 BPM lounge loop of electric piano, bass, brushes and a little vibraphone. The existing cue still marks phase changes and the start of your turn. Another player's bid plays the knock. The new files add about 1.3 MB to the app.

Animation changes:

- On the bidding page, each new lot slides onto the block and the high bid, now shown on the card, bounces when it rises.
- A row of player paddles replaces the "Leading" line. The current bidder's paddle is inked and bobs, and the leader's paddle reads LEADING. Each other paddle shows that player's remaining money.
- The lobby room-code sign sways, and each raised paddle sways on its own rhythm.
- Landing links and every showcase button click. Shared helpers live in `components/motion.ts`.

All motion stops for system or in-app reduced motion.

Verification passed lint, the workspace typecheck, 18 tests and Expo exports for Android, iOS and web. `marquee.cjs` now runs at 320 × 568 and 390 × 844 with motion, plus 390 × 844 with reduced motion. It recorded the bell, pops, knock, tap and music playing at the right moments. It confirmed the lobby sign and paddles sway with motion and hold still with reduced motion, and that LEADING sits under the leader's paddle. Layouts still fit without scrolling. `landing.cjs` confirmed that music does not start before the first tap. The music loop seam was checked numerically. These tests confirm that each sound starts, not how it sounds. Volume balance, the music mix on phone speakers and haptics still need a listen on a device.

## Landing C · Swinging sign

The start screen is now `apps/mobile/components/Landing.tsx`. A coral "Going Once!" sign hangs on two strings. It drops in with a spring and then sways. Below it, a crowd of eight decorative bidder paddles bobs at staggered times while "+$1" floats up, and the Host button pulses gently. How to play, Recent games and Preferences open in the crowd's space, which scrolls internally. The page never scrolls. Decorative elements are hidden from screen readers. Motion uses React Native Animated with the native driver on devices. The animation stops completely when the system Reduce Motion setting or the in-app Reduce motion preference is on. TableFeedback reports the motion setting once both values are known, and the sign stays hidden until then, so it never flashes before the drop. GameExtras and TableFeedback gained optional controlled-panel props. Their other uses are unchanged.

Verification passed lint, the workspace typecheck, 18 tests, the earlier layout check (`marquee.cjs`) and Expo exports for Android, iOS and web. The Chromium check `.local-tools/browser-test/landing.cjs` passed at 320 × 568 and 390 × 844. The sign dropped from above the screen and then swayed. All five actions stayed inside the viewport without page scrolling. Every panel opened. The in-app Reduce motion setting and system reduced motion both held the sign still. Host opened guest setup. Native animation smoothness, including the `transformOrigin` swing on iOS and Android, still needs to be checked on a device.

## Marquee layouts

The mobile client now uses the owner-selected Marquee theme. The lot appears on a tilted coral card, and the bid dock reads [-5][-1] $amount [+1][+5] above Pass and Bid. The Paddle Wall lobby puts the room code on the card and gives each player a bidder paddle with their avatar, plus Host, You and Reconnecting tags and dashed open seats. On screens shorter than 720 px, the lobby uses smaller paddles and a single settings line. The Ledger showcase uses a collector picker and shows the selected player's full collection, the total spent and the amount left in a table that never scrolls. Voting, results, home and settings use the same tokens through the shared styles.

New files are `apps/mobile/components/LobbyPaddles.tsx` and `ShowcaseLedger.tsx`. Changed files are `LiveTable.tsx`, `AuctionDock.tsx`, `table.tsx` (theme tokens, Masthead and BlockCard), `app/index.tsx`, `app/_layout.tsx` and `app.json`. No server, protocol or game-rule code changed.

Verification passed lint, the workspace typecheck, 18 foundation and auction tests, and Expo exports for Android, iOS and web. A Chromium check (`.local-tools/browser-test/marquee.cjs`) served a web export against a mocked socket at 320 × 568 and 390 × 844. It covered a six-seat lobby, a full eight-seat lobby, a bid turn and an eight-player showcase with ten slots. All screens fit without page scrolling, and every action button was inside the viewport. The −5 button was disabled at the minimum bid, +1 and +5 were disabled at the wallet cap, and the stepping totals were correct. The showcase picker stayed at two rows, and the table rows did not overlap. Device checks with large text, the keyboard and native rendering of the tilted cards and dashed paddles remain open.

## v1.1 playtest fixes

Verified with lint, TypeScript, 18 foundation and auction tests, 16 multiplayer and content tests, and a production web export. A 320 x 568 browser with eight simulated seats showed Start game, Bid, Pass, and vote confirmation inside the viewport. Physical keyboard and enlarged-text testing remains open.

Removed the general screen pager. Live auctions, voting and final standings expose core actions inline. Guest avatars, settings and result details can be expanded on demand. Four-character lobby codes and a default untimed turn replace the original defaults. Apply both v1.1 Prisma migrations during a break between games. Old room codes are reassigned. The catalog migration updates matching practice items while existing auctions retain their snapshots. See [all 240 proposed ratings](CATALOG_V1_1.md).

## Browser beta candidate · Milestones 9 and 10

Packaged the single-screen auction client under /play/ with an HTTPS connection to the staging API. The API HTTP handler serves the browser assets and redirects /play to /play/. Two independent mobile-width Chromium clients loaded the packaged static files via the updated local HTTP handler, used real staging guest sessions and sockets, completed six lots, voted, revealed results and rematched to the lobby. The test checked that Pass fit inside the active bidder’s viewport. The initial session-ready event now preserves guest setup if the player starts typing before connection completes.

Lint, typecheck, 18 foundation and auction tests and 17 multiplayer tests passed. The local 50-room opening-bid burst recorded 117.1 ms p95. Public /readyz responded ready. Deployment of the web files and an actual two-network phone and keyboard check remain pending. See infrastructure/STAGING.md for packaging, rollout and rollback.

## Milestones 8–10 · Extras, QA and staging preparation

**Milestone 8.** GameExtras adds a tutorial, the most recent 20 final standings on the device, local clear, and a PNG result card. The share surface contains display names, placements and scores only. Web downloads the image and native uses the device share sheet. The server billing interface accepts provider-verified, guest-bound records, applies grants idempotently, and handles revocation. Pack selection checks the host’s active entitlements. The test-only provider is exercised without any store account or charge. Native purchase/restore UI and real store verification await product IDs and a provider. Native sharing and capture of a newly finished game remain device checks.

**Milestone 9.** With a disposable PostgreSQL database, set RUN_ROOM_LOAD=1 and TEST_DATABASE_URL, then run `npm run test:multiplayer`. All 17 tests passed, including sandbox purchase restore, privacy, host authorization, restart recovery and a load test. On loopback, 50 eight-seat rooms issued 50 simultaneous opening bids, with all 50 committed and p95 acknowledgement latency of 166.7 ms. This measures one burst; sustained staging load, device-network latency and human playtest tuning remain open. The 18 foundation/auction tests, lint, workspace typecheck and all three Expo exports passed. A browser smoke test opened the tutorial and a seeded history entry, downloaded a valid PNG, cleared history, and verified the clear after reload.

**Milestone 10.** Added an API Dockerfile, isolated staging Compose project, internal EAS build profile, and [staging handoff](../infrastructure/STAGING.md). Docker is unavailable on the development PC. Container build, backup restore rehearsal, TLS and signed beta installation remain unverified. The target VPS, approved hostname and proxy changes, signing setup and store products have not been supplied. No remote rollout was performed.

## Milestone 7 · Mobile polish and accessibility

The mobile client includes 24 original pixel portraits with named screen-reader controls, an original synthesized cue and music loop, and native haptic feedback. Preferences persist locally, music starts off, and system or player reduced-motion preferences suppress status animations. The bid dock scrolls within a bounded area for small screens and larger fonts. Backgrounding closes the guest connection and returning triggers session synchronization.

Changed areas include the mobile app screen, AuctionDock, TableFeedback, the avatar catalog, bundled artwork and audio, and Expo dependencies and configuration.

Local verification passed: `npm test` (18 tests), `npm run test:multiplayer` (15 tests), `npm run lint`, `npm run typecheck`, and Expo exports for Android, iOS and web. A 320 × 568 Chromium session verified that sound and motion preferences survived reloading the exported app with system reduced motion enabled.

U01, U02 and U04 still need device acceptance. Check an eight-seat auction with large text and the keyboard open, background and resume during a timed bid, and verify actual audio, haptics and reduced motion on a phone.

## Milestone 6 ? Voting, results and rematches

The host can open voting after showcase, reveal finalized scores, advance through up to three frozen categories, and return connected players to the lobby for a rematch. A round resets wallets and collections while carrying forward finalized scores. Each player sees their own submission receipt and the table's progress. The server reveals item ratings and anonymous vote totals with results. Tied players share placement and appear together in the last-to-first reveal.

The implementation uses the proposed departure rule. Permanent departure invalidates that player's current ballot and votes for their collection before reveal. Disconnection preserves ballot eligibility. With one eligible player remaining, voting is bypassed with zero bonus. Finalized rounds retain their scores.

Server changes are in `apps/server/src/rooms/`, the shared snapshot and command schemas, and the multiplayer transport. The rematch migration preserves historical seats while allowing guests to join later games. The Expo end-of-round controls and standings are in `apps/mobile/components/RoundEnd.tsx`.

| Local verification | Result |
| --- | --- |
| `npm test` | 18 passed |
| `npm run test:multiplayer` | 15 passed, including V01?V04 and S01?S03 using real Socket.IO clients and a disposable PostgreSQL database. Covered invalid votes, disconnection and resume, immutable finalized scores, a three-round game, competition ranks, joint winners and a rematch with voting off. |
| `npm run lint` and `npm run typecheck` | Both passed |
| `expo export --platform all --source-maps external` | Android, iOS and web exports succeeded |
| Two mobile-width browser clients | Hosted and joined, bought all six lots, confirmed private votes, revealed final standings, and both returned to the same lobby |

Physical phone verification and review of launch catalog ratings remain open. Milestone 7 covers polish and accessibility.


## Milestone 5 · Mobile core

The Expo app supports guest profiles, creating and joining a room, host settings, category reveal, bidding and passing, collections, purchase history, and the end-of-round showcase. The mobile screens live in `apps/mobile/app/index.tsx` and `apps/mobile/components/`. Profiles use temporary emoji avatars pending Milestone 7 artwork.

Two independent mobile-width Chromium sessions hosted and joined the same lobby, played six lots, and both reached showcase. Android, iOS, and web production bundles were generated locally. Their source maps contained no server, game-engine, or test-fixture paths. Physical two-device acceptance remains open. See the README for the phone playtest.

## Milestone 4 · Content

`apps/server/src/content/` provides the versioned JSON and CSV import CLI with transactional validation, explicit deactivation, and dry runs. `apps/server/src/rooms/game.ts` draws unique items from rating bands and freezes the selected items for each round. `tests/fixtures/catalog.mjs` supplies 240 synthetic items for local tests. Launch names and ratings still require owner review.

| Verification | Result |
| --- | --- |
| `npm run test:multiplayer` | C01–C03 passed against a disposable PostgreSQL database, covering balanced and sparse draws, insufficient categories, atomic import rollback, and a catalog edit during a live game. |
| `npm test` | All 18 foundation and auction tests passed. |
| `npm run lint` and `npm run typecheck` | Both passed across the workspace. |

## Milestone 3 · Lobby and multiplayer

The server authenticates guests, creates private lobbies, enforces host permissions, starts auctions from eligible free catalog content, and reconnects players to full public snapshots. A PostgreSQL transaction locks the lobby and commits its revision, action receipt, bids, ownership, and balances before broadcasting. Socket replacement, host transfer, forfeiture, and timeout processing use the persisted room state.

The shared wire contract lives in `packages/shared/src/multiplayer.ts`. The server transport is in `apps/server/src/multiplayer.ts`, with command handling, game setup, public projection, and storage in `apps/server/src/rooms/`. The native client services in `apps/mobile/services/` store credentials, retry commands, discard stale snapshots, and resynchronize after revision gaps.

The implementation uses the proposed 30-second host transfer, 10-second disconnected-turn grace, 120-second forfeiture, and 30-minute empty-lobby expiry. The server uses a configurable 24-hour recovery window for abandoned games and a configurable 24-hour guest credential lifetime after issuance or authentication. The 24 proposed avatar IDs are available for profile validation. Artwork belongs to Milestone 7.

Game start freezes the distinct categories and item queues for the requested rounds. The multiplayer suite inserts synthetic items into its disposable database. An empty or undersized real catalog produces `INELIGIBLE_CONTENT`. Catalog import, content-specific tests, and owner review are scheduled for Milestone 4. Play currently reaches showcase. Voting and subsequent rounds belong to Milestone 6.

### Milestone 3 verification

| Check | Local result |
| --- | --- |
| `npm run test:multiplayer` | Passed M01–M06 and P01/P02 with real Socket.IO clients and migrated PostgreSQL 17.12. Tests cover seat contention, token expiry, rate limits, stale sockets, host transfer, disconnect grace, room expiry, revision gaps, and pre-reveal traffic. |
| Abrupt restart during a live bid | The test terminated the server process, let the challenge deadline expire, and restarted the normal server entry point. The guest resumed with exactly one collection entry, the correct balance, and the original action receipt. |
| `npm test` | All 18 foundation and auction tests passed. |
| `npm run lint` and `npm run typecheck` | Both passed across the workspace. |
| `expo export --platform all --source-maps external` | iOS, Android, and web exports passed. Inspection found zero server or game-engine source paths in their source maps. |
| `npm audit --audit-level=low` | Reported zero known vulnerabilities. |

The multiplayer test command now runs in the CI workflow after local database setup. This milestone was verified locally. The native credential store and a two-phone lobby flow still need device testing when the Milestone 5 screens are connected.

## Milestone 2 · Auction engine

The server workspace can import `@going-once/game-engine`. The engine takes frozen seats, settings, and a private ordered item queue. Each accepted turn returns a new round snapshot. Settlement records one award and its debit together. Timers identify the round, revision, and active turn so replayed callbacks cannot settle an item twice.

The engine uses the proposed random first seat, $1 minimum bid and raise, 10-second disconnected-turn grace, two-second category reveal, and one-second settlement display. Departed seats remain eligible for forced allocations. Tests inject the first-seat draw and server time for reproducible rounds.

| Check | Result |
| --- | --- |
| `npm test` | Passed all 18 workspace tests, including 13 auction tests covering A01–A09. |
| A09 simulations | All 224 seeded rounds reached showcase. Each item had one owner, every seat filled its slots, and each player's spending plus remaining balance matched the starting budget. |
| `npm run lint` and `npm run typecheck` | Passed for the full workspace. |
| `expo export --platform all --source-maps external` | Android, iOS, and web exported successfully. Inspection of all three platforms' source maps found zero auction-engine or server source paths. |

Implementation and tests are in `packages/game-engine/src/auction.ts` and `auction.test.ts`. The engine package and TypeScript configuration, server dependency, root test command, and npm lockfile include the new workspace.

The A03 tests exercise both event orders against the reducer. Milestone 3 adds the database concurrency and restart recovery checks.

## Milestone 1 · Foundation

The original folder contained the development kit and modular specifications. The foundation now lives in npm workspaces for the Expo mobile app, Express server, and shared TypeScript schemas. The original product specifications still govern implementation.

- `apps/mobile` contains the portrait Expo Router starter screen.
- `apps/server` contains the HTTP health and readiness routes, Prisma schema, and initial PostgreSQL migration.
- `packages/shared` validates the public lobby settings. The database models and private fields stay in the server workspace.
- `infrastructure/compose.yml` defines the local PostgreSQL service. `.github/workflows/ci.yml` defines clean install, checks, mobile bundle export, migration, and HTTP smoke tests.

The shared validator uses the proposed settings in [DECISIONS.md](DECISIONS.md). The starter screen uses the proposed dark palette in [UI_UX_SPEC.md](UI_UX_SPEC.md). The initial migration reserves lobby codes for as long as their rows exist, using the simpler uniqueness option in [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md).

## Verification

| Check | Result |
| --- | --- |
| `npm ci` | Passed with Node.js 24.17.0 and npm 11.13.0. |
| `npm audit --audit-level=low` | Reported zero vulnerabilities with scoped updates to the Expo fingerprint and Prisma CLI dependencies. |
| `npm run db:generate` | Generated Prisma Client. |
| `npm run lint` and `npm run typecheck` | Passed across the workspace. |
| `npm test` | Passed five foundation tests for validation and HTTP health behavior. |
| `npm run db:migrate` | Applied the migration to a disposable PostgreSQL 17.12 instance. A second run found no pending migrations. |
| `prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code` | Prisma reported no schema differences after applying the migration. |
| HTTP smoke test | The running server returned HTTP 200 from both `/healthz` and `/readyz` against the migrated database. |
| `npm run export --workspace @going-once/mobile` | Expo produced iOS, Android, and web bundles. |
| Physical phone launch | Passed on 2026-11-28. The owner opened the project in Expo Go and confirmed the Going Once starter card appeared on their phone. |

Database checks used portable PostgreSQL on loopback because Docker was unavailable on the Windows machine. Docker Compose and GitHub Actions runs remain unverified. The kit arrived without a Git repository or remote. Hetzner deployment remains a later milestone.

## Continue development

Follow [the local setup instructions](../README.md). This Windows workspace also has an ignored portable Node.js install at `.local-tools/node-v24.17.0-win-x64` and a local-only server environment file. If Node.js is absent from PATH, prepend the portable install for the active PowerShell session.

```powershell
$env:Path = (Resolve-Path '.local-tools/node-v24.17.0-win-x64').Path + ';' + $env:Path
```

On this machine, run the initialized PostgreSQL instance in a dedicated PowerShell terminal if Docker is unavailable. It uses the same port and local credentials as the Compose configuration, so use only one instance at a time.

```powershell
& '.local-tools/postgres/package/native/bin/postgres.exe' -D (Resolve-Path '.local-tools/pgdata').Path -h 127.0.0.1 -p 55432
```

See the current milestone entries at the top for subsequent implementation and verification.
