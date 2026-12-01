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
| Settings | (v2.1) No separate page. Lobby buttons cycle Budget $10–50, Slots 3–5, Timer off/30s/1m and Rounds 1–5; Theme opens a card picker with a scrolling category list per pack. Voting is automatic with 3+ players. |
| Category reveal | Round number, category, budget reset; 3.5-second animated reveal |
| Auction | Round/lot progress, current item, high bid/leader, player cards with balance/slot progress/status, countdown, bid/pass dock; tabs Sets and History |
| Sets | Every player's item names and prices, empty slots, no rating |
| History | Past lot, buyer, price, free allocation reason; previous rounds accessible |
| Showcase | All completed sets, no current-round scores, host opens vote/reveal |
| Voting | Other eligible sets only, single selection confirmation, locked receipt, submitted count; no targets visible to others |
| Results | Last-to-first reveal including tied groups, base + bonus = score, cumulative standings, individual ratings, host next/replay |
| Recent games | Locally persisted completed results, detail, clear history |
| Preferences | Sound, optional music, haptics, reduced motion, help, purchase restore |

Bid input initializes to highBid+1 (or 1); controls laid out as [-5][-1] $amount [+1][+5] (owner decision), direct numeric input. Clamp shortcuts to balance or disable; direct input validated. Show total bid, not increment; confirm via Bid button; Pass commits immediately. Disable while not turn or pending ack; preserve controls when browsing sets/history via sticky turn dock or return-to-auction prompt. Never optimistically deduct funds. Eight players use compact scrollable cards; active seat always identifiable. Reconnect banner and stale state disables inputs. Lobby validation errors explain insufficient categories or disconnected players.

Animations: join pop, category card, bid bounce, timer pulse, SOLD stamp, forced item message, collection complete, score count/confetti. The lot card uses one eased 520 ms two-face turn rather than a midpoint content swap. Moderate durations, no required delay for reduced motion. Sound effects with toggle, background music on by default with a Music toggle (owner decision), haptics toggle. Music uses a preloaded continuous playlist loop. Original/licensed audio only. Share result image generated locally from final public data, no session IDs, join codes or hidden ballots; native share sheet. Persist recent 20 completed games locally (proposed), no account sync. How to Play explains forced allocation and optional voting. Provide loading, empty, error and offline states for each screen.
