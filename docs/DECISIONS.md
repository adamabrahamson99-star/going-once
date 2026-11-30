# Decision record and unresolved inputs
User-confirmed requirements are captured throughout the specs. Proposed implementation defaults are not user-confirmed: exact color tokens/tagline; 3–10 slots/default 5; $50/default 15s/one round/voting on; custom budget 1–1000; minimum bid/raise $1; first lot random anchor; 30/40/30 bands and sparse-band fallback; 10s disconnect turn grace, 120s permanent departure, ballot invalidation on departure, skip voting when <2 eligible; 30min empty lobby expiration, 24h server recovery retention, 20 local recent results; host entitlement sharing; nonconsumable purchases; music off; exact technical libraries beyond React Native/Expo/TypeScript; proposed latency/load target. These defaults resolve ambiguities without blocking implementation and may be revised through playtesting. Mandatory voting remains strict for eligible players; no host skip. No real catalog, reviewed ratings, avatar/audio assets, trademark clearance, purchase prices, domain, server specs, credentials or store IDs supplied. These are release inputs, not invented deliverables. This kit specifies software; no application code, infrastructure changes or executed gameplay tests are claimed.

## v1.1 owner decisions

Four-character alphanumeric lobby codes. No Timer by default, with 30 seconds and 60 seconds available. Core play stays on a single surface without paging. The private catalog review lists provisional editorial scores.

## Marquee layout owner decisions (2026-11-29)

The owner chose the Marquee theme: cream paper #FFECC9, coral accent #FE704E, ink #21152C, gold #FFC943 and mint #7FC8A9. Headings use an italic serif wordmark, heavy sans and monospace labels. This replaces the proposed dark tokens. The owner chose three layouts: Marquee bidding, the Paddle Wall lobby (Lobby A) and the Ledger collection showcase (Showcase A). The bid controls are arranged as [-5][-1] $amount [+1][+5], and the +10 shortcut is removed. Showing "Free" in place of $0 in the showcase table is a proposed default.

The owner chose to offer the web build as an installable home-screen app now and to make native builds later. The app icon is a proposed design: a coral bidder paddle with "1" on cream, with its source in `apps/mobile/assets/brand/icon.svg`.

The owner chose Landing C, the swinging sign, for the start screen. The "Now auctioning" label, the decorative paddle initials and the "Join with a code" label are proposed copy.

The owner asked for sound and motion across the game. Background music is now on by default and replaces the proposed "music off" default. It is a calm, original lounge loop, and players can turn it off in Preferences. The bidding page shows a row of player paddles in place of the "Leading" line. The current bidder is highlighted, and the leader's paddle reads LEADING. Showing each other player's remaining money under their paddle is a proposed default.
