# Mobile UI specification
Portrait only, Marquee theme (owner decision, see DECISIONS). Tokens: paper #FFECC9, ink #21152C, accent #FE704E, gold #FFC943, mint #7FC8A9, stripe #FFE2A5, zebra #FFDF9E, error #9B1C1C. The superseded dark tokens were bg #10131D, surface #202436 and primary #A78BFA. Use accessible contrast, text labels alongside status colors, minimum 44pt/48dp targets, safe areas, dynamic text, screen reader labels, reduced motion. Typography bold sans, tabular numeric bids, spacing 4/8/12/16/24, rounded cards. Playful competitive copy. 24 original mixed animal/human/robot/monster illustrated avatars proposed; no copyrighted assets. Text-only items.

The player catalog now uses 24 original costumed animal portraits with lightly modeled 2.5D storybook styling, proportionate eyes and varied expressions. Their circle icons make small costume-appropriate peeks, bows, hops, floats or wiggles, and hold still when reduced motion is enabled.

## Screen requirements
| Screen | Requirements |
|---|---|
| Home | Going Once wordmark, Host, Join, Recent Games, How to Play, Settings, optional resume |
| Guest setup | Name and avatar grid; reuse local preferences |
| Join | Non-scrolling single-screen entry; four-character code uppercase, validation, errors, resume if credential matches |
| Lobby | Code copy/share, eight seats, host badge, connection, kick pregame, editable themes/settings host only, start validation |
| Themes | Sports/Entertainment/Food & Drink free, expansion locked state and purchase/restore; guests read-only |
| Settings | No separate page. Lobby buttons cycle Budget $10–50, Slots 3–5, inactivity Timer 10/15/20/30s and Rounds 1–5; Theme opens a card picker with a scrolling category list per pack. Voting is automatic with 3+ players. |
| Category reveal | Round number, category, budget reset; 3.5-second animated reveal |
| Auction | Round/lot progress, current item, highest accepted bid, player paddles with balance/slot/drop-out status, 3-second opening, inactivity countdown, simultaneous bid/Drop Out dock and collection-card flip |
| Sets | Every player's item names and prices, empty slots, no rating |
| History | Past lot, buyer, price, free allocation reason; previous rounds accessible |
| Showcase | All completed sets, no current-round scores, host opens vote/reveal |
| Voting | Other eligible sets only, single selection confirmation, locked receipt, submitted count; no targets visible to others |
| Results | Shuffled player list with filling score bars, top-score announcement, quick reorder into official standings, podium medals (shared for official ties), base + bonus detail, cumulative final standings, host next/replay; Reduced Motion shows the completed order immediately |
| Recent games | Locally persisted completed results, detail, clear history |
| Preferences | Sound, optional music, haptics, reduced motion, help, purchase restore |

Bid input initializes to highBid+1 (or $1 before the first bid); controls remain [-5][-1] $amount [+1][+5] with direct numeric input. A broke player sees Claim for $0. Clamp shortcuts to balance or disable and show total bid, not increment. Every connected eligible player who has not dropped out sees the dock at the same time. **Drop Out** is permanent for the lot and its confirmation text explains that accepted bids stay binding. The current highest bidder cannot raise against themselves but may drop out. Never optimistically change bids, wallets or ownership. Show `Waiting for first bid` before the timer exists and `N seconds until sold · resets on every bid` afterward. Paddles show **High bid** or **Out**, never turn/leader roles. Reconnect or stale state disables inputs. Lobby validation errors explain insufficient categories or disconnected players.

Animations: join pop, category card, bid bounce, timer pulse, SOLD stamp, tossed item, collection complete and the shuffled score-bar/reorder reveal. Every lot visibly counts 3–2–1, then plays the existing original lot bell and opens bidding. Reduced motion keeps the authoritative delay and text but suppresses scaling/movement; scoring lands directly on the ranked, medaled result. Sound effects respect the Sound toggle; background music remains on by default with its toggle. The lot card uses one eased 520 ms two-face turn. Share result images use final public data only. Persist recent 20 completed games locally (proposed), with no account sync. How to Play explains simultaneous bids, resettable inactivity timing, permanent Drop Out and three shared lot passes. Provide loading, empty, error and offline states for each screen.
