# Decision record and unresolved inputs

## Animated scoring owner decision (2026-12-01)

Round and final scoring screens present players in a shuffled visual order while their score bars fill, announce the top score, and then quickly settle into the authoritative ranking. First, second and third place receive small gold, silver and bronze position medals; official competition ties keep their shared rank and matching medal. Round results animate the current round score, while final results animate cumulative totals. This sequence is presentation-only and never changes server results. Reduced Motion skips directly to the completed ranked standings.

## Simultaneous bidding owner decisions (2026-12-01)

These decisions supersede the turn-based auction, per-player passes, free post-bid drop-outs and
off/30/60-second timer rules below.

- Every lot has a server-authoritative 3-second opening countdown with an audio/visual bidding-open cue.
- After the countdown, every eligible connected player may bid at any time. There is no active seat,
  leader or challenger role. The server tracks only the highest accepted bid and its bidder for settlement.
- Lobby timer presets are 10 / 15 / 20 / 30 seconds, defaulting to 15. No timer runs before the first bid.
  The first accepted bid starts the inactivity timer and every later accepted higher bid resets it to the
  full configured duration. The highest accepted bid wins when the timer expires.
- **Drop Out** permanently removes a player from that lot. Accepted bids remain binding, including when
  their bidder later drops out, disconnects or departs.
- If every eligible player drops out before any bid, the lot is tossed and the lobby spends one of three
  shared lot passes. Shared passes reset each round. Once all three are used, the final active player may
  not drop out of an unbid lot and must bid, including a $0 claim when broke.
- Dropping out after a bid never spends a shared pass. Even if everyone drops out, the inactivity timer
  continues and the highest accepted bid wins at expiry.
- Each round queues `players × slots + 3` distinct items, providing exactly the three possible replacements.

User-confirmed requirements are captured throughout the specs. Proposed implementation defaults are not user-confirmed: exact color tokens/tagline; 3–10 slots/default 5; $50/default 15s/one round/voting on; custom budget 1–1000; minimum bid/raise $1; first lot random anchor; 30/40/30 bands and sparse-band fallback; 10s disconnect turn grace, 120s permanent departure, ballot invalidation on departure, skip voting when <2 eligible; 30min empty lobby expiration, 24h server recovery retention, 20 local recent results; host entitlement sharing; nonconsumable purchases; music off; exact technical libraries beyond React Native/Expo/TypeScript; proposed latency/load target. These defaults resolve ambiguities without blocking implementation and may be revised through playtesting. Mandatory voting remains strict for eligible players; no host skip. No real catalog, reviewed ratings, avatar/audio assets, trademark clearance, purchase prices, domain, server specs, credentials or store IDs supplied. These are release inputs, not invented deliverables. This kit specifies software; no application code, infrastructure changes or executed gameplay tests are claimed.

## Milestone 7 polish direction (2026-11-30)

The owner requested a smoother card flip, a more decorative category/prompt divider, a longer category reveal, continuous background music, more varied button sounds, themed Host/Join entry pages, and small costumed animal avatars with subtle in-circle gestures. The category reveal is 3.5 seconds. Motion and avatar gestures remain subject to both system and in-app reduced-motion settings. The animal portraits use lightly modeled 2.5D storybook styling, proportionate eyes and varied expressions rather than anime/chibi styling or a uniformly smiling cast.

## Historical v2.1 owner decisions (2026-11-30; superseded where conflicting)

The following are confirmed by the owner:
- 3 passes per player, reset each round. A pass is spent only to decline a lot nobody has bid on, and with none left a player must open the bidding. (Updated 2026-11-30: dropping out of a lot someone else is winning is free, and so is a timeout on such a lot. This replaces "every pass costs one".)
- An all-pass lot is tossed and replaced; nobody receives it.
- Items are drawn mostly good (55% good, 35% medium, 10% poor).
- Leftover money counts toward the score, and each vote is worth 25 points.
- Voting happens only with 3 or more players.
- Settings are tap-to-cycle presets: budget $10–$50, slots 3–5, timer off / 30 s / 1 min, rounds 1–5.
- The theme picker uses cards that mix several packs.
- The lot card flips to show every player's collection.
- New content is drafted later.

The following are proposed defaults, flagged for review:
- Leftover money counts at $1 = 1 point, and items are drawn 55 / 35 / 10.
- A broke player can take an unbid lot free or spend a pass. With no passes, they take it automatically.
- When the timer runs out with no passes left, it bids the minimum for the player. A disconnected player is skipped without spending money.
- A player who leaves stops receiving items.
- The theme picker lists only categories with enough items for the smallest game (12).
- The host removes a player by tapping their paddle.

The 6 proposed expansion packs and the 10 categories per pack are listed in `docs/Going Once catalog.xlsx` for review. No items or scores are drafted yet.

## v1.1 owner decisions

Four-character alphanumeric lobby codes. No Timer by default, with 30 seconds and 60 seconds available. Core play stays on a single surface without paging. The private catalog review lists provisional editorial scores.

## Marquee layout owner decisions (2026-11-29)

The owner chose the Marquee theme: cream paper #FFECC9, coral accent #FE704E, ink #21152C, gold #FFC943 and mint #7FC8A9. Headings use an italic serif wordmark, heavy sans and monospace labels. This replaces the proposed dark tokens. The owner chose three layouts: Marquee bidding, the Paddle Wall lobby (Lobby A) and the Ledger collection showcase (Showcase A). The bid controls are arranged as [-5][-1] $amount [+1][+5], and the +10 shortcut is removed. Showing "Free" in place of $0 in the showcase table is a proposed default.

The owner chose to offer the web build as an installable home-screen app now and to make native builds later. The app icon is a proposed design: a coral bidder paddle with "1" on cream, with its source in `apps/mobile/assets/brand/icon.svg`.

The owner chose Landing C, the swinging sign, for the start screen. The "Now auctioning" label, the decorative paddle initials and the "Join with a code" label are proposed copy.

The owner asked for sound and motion across the game. Background music is now on by default and replaces the proposed "music off" default. It is a calm, original lounge loop, and players can turn it off in Preferences. The bidding page shows a row of player paddles in place of the "Leading" line. The current bidder is highlighted, and the leader's paddle reads LEADING. Showing each other player's remaining money under their paddle is a proposed default.
