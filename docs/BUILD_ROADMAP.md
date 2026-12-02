# Implementation roadmap
Do not build all phases in one unreviewed change. Each milestone ends with commands run, passing tests, changed files, known issues and owner review. Do not mark incomplete tests as passed.

| Milestone | Deliverable | Gate |
|---|---|---|
| 1 Foundation | workspace, Expo app, server, shared schema, Prisma, local compose, lint/typecheck/CI | clean install, health, DB migration, mobile opens |
| 2 Auction engine | pure reducer, simultaneous bids, resettable inactivity timers, shared lot passes and settlement | A01–A09 pass |
| 3 Lobby/network | sessions, code, host permissions, socket projection, recovery | M01–M06 and P01/P02 pass |
| 4 Content | import CLI, synthetic fixture, category selection, balanced draw | C01–C03 pass; owner review launch catalog |
| 5 Mobile core | home/setup/join/lobby/settings/category/auction/collections/history | 2+ devices play complete round |
| 6 Rounds/votes | showcase, mandatory optional votes, round/cumulative results, rematch | V01–V04, S01–S03 pass |
| 7 Polish | avatar assets, animations, audio, haptics, accessibility | U01/U02/U04 pass |
| 8 Extras | tutorial, local history, share image, expansion billing abstraction/sandbox | U03/P03 pass in applicable environment |
| 9 QA | load/recovery/security/device tests, playtest tuning | release gates in TESTING |
| 10 Deployment | staged Hetzner deployment and private beta | owner approves infra changes, TLS, backup restore, tester builds |
| 11 Public readiness | verified store billing, approved content/assets, policy/store review | owner approves public release |

First Codex task: inspect repository, read AGENTS and all specs, report existing files and conflicts, create implementation plan and proceed with milestone 1 only. If repository empty, scaffold. No destructive rewrite or production deploy. Add docs/IMPLEMENTATION_STATUS.md tracking milestone, tests and deviations. Ask owner only for consequential unresolved decisions, credentials or destructive actions; implement proposed defaults behind configuration otherwise.
