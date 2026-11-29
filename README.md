# Going Once

Going Once is a portrait mobile party game about bidding virtual dollars to assemble the best set. Guests can host or join a private table, configure a game, and play an auction round through collection showcase. See [Implementation status](docs/IMPLEMENTATION_STATUS.md) for verification and [the build roadmap](docs/BUILD_ROADMAP.md) for upcoming milestones.

## Local setup

Use the Node.js version in `.nvmrc`, its bundled npm, and Docker with Compose. Run these commands from the workspace root.

```sh
npm ci
npm run db:generate
docker compose -f infrastructure/compose.yml up -d --wait
```

Copy `apps/server/.env.example` to `apps/server/.env`. The example points to the local Compose database. An exported `DATABASE_URL` takes precedence, so check that it targets the intended database before running migrations.

```sh
npm run db:migrate
npm run dev:server
```

The server listens on `http://127.0.0.1:3000` by default. Check `/healthz` for liveness and `/readyz` for database readiness.

In another terminal, use `npm run dev:mobile` to start Expo. Open the app with a compatible Expo Go client or a configured simulator or emulator. For a desktop preview, run `npm run dev:mobile -- --web`.

```sh
npm run lint
npm run typecheck
npm test
npm run export --workspace @going-once/mobile
```

Run `docker compose -f infrastructure/compose.yml down` to stop the database and retain its local volume.

## Multiplayer development

The server creates a guest credential at `POST /sessions`. Resume it with a bearer token at `POST /sessions/resume`, or connect Socket.IO with `auth: { token }`. The native client stores credentials in Expo SecureStore. The web preview uses per-tab session storage.

For local phone play, bind the development server to the PC's LAN address or set `HOST=0.0.0.0` in its development environment. Keep PostgreSQL on loopback. In Expo development mode the app uses the Metro host on API port 3000. Set `EXPO_PUBLIC_API_URL` to override it. For web testing, include the browser's exact origin in the server's comma-separated `ALLOWED_ORIGINS`.

## Importing a catalog

The importer reads `DATABASE_URL` from the server environment. Use nested JSON to define packs, categories and items. A JSON catalog contains a `packs` array. Each pack and category has a slug, display name and boolean active flag. Each category contains items with a stable UUID, name, integer rating from 0 through 100 and boolean active flag. The fixture generator below demonstrates the full shape.

CSV imports update items in existing categories. Use the header `pack_slug,category_slug,item_id,item_name,rating,active`, UTF-8, and literal `true` or `false` values. An omitted record is retained. Set its active flag to false to deactivate it. Each import runs in a single transaction. Dry runs check database constraints and roll back.

To populate a **local practice database**, generate synthetic data with the following PowerShell commands from the workspace root. Set `DATABASE_URL` to the intended local database and run `npm run db:migrate` first.

```powershell
$fixture = Join-Path ([IO.Path]::GetTempPath()) 'going-once-practice.json'
[IO.File]::WriteAllText($fixture, (node tests/fixtures/catalog.mjs))
npm.cmd run content:import -w @going-once/server -- --file "$fixture" --version practice-1 --dry-run
npm.cmd run content:import -w @going-once/server -- --file "$fixture" --version practice-1
```

For a device playtest, open the same Expo preview on both phones. Host on the first phone and join with its four-character code on the second. Select three slots for a six-lot round. Bid or pass in turn, visit Sets and History, and check that both players see the same purchases and final showcase. With voting enabled, the host opens voting and each guest confirms a vote for another collection. Once all eligible guests vote, reveal the standings. In a multi-round game the host starts the next round. After the final reveal, return to the lobby for a rematch.

### Multiplayer acceptance tests

Every socket command takes an action UUID and a payload. A successful create or join acknowledgement includes the lobby and player IDs. Subsequent commands address the lobby by ID. Bids and passes also carry the current game, round, auction, and turn IDs from the snapshot. Retries reuse the original action UUID. See [the multiplayer contract](docs/MULTIPLAYER.md).

To run the multiplayer acceptance suite, start local PostgreSQL. In PowerShell at the workspace root, set the test connection and run the suite. The connection needs permission to create a database. Each run creates, migrates, and removes its own uniquely named database with synthetic catalog records.

```powershell
$env:TEST_DATABASE_URL = 'postgresql://going_once:going_once_local@127.0.0.1:55432/postgres'
npm.cmd run test:multiplayer
```

## Documents

Read [AGENTS.md](AGENTS.md) and the [master build guide](MASTER_BUILD_GUIDE.md) before coding. The modular specifications govern behavior. The master guide is a consolidated snapshot.

- [ GAME_DESIGN.md ](docs/GAME_DESIGN.md)
- [ GAME_RULES.md ](docs/GAME_RULES.md)
- [ CONTENT_SYSTEM.md ](docs/CONTENT_SYSTEM.md)
- [ MULTIPLAYER.md ](docs/MULTIPLAYER.md)
- [ ARCHITECTURE.md ](docs/ARCHITECTURE.md)
- [ DATABASE_SCHEMA.md ](docs/DATABASE_SCHEMA.md)
- [ UI_UX_SPEC.md ](docs/UI_UX_SPEC.md)
- [ MONETIZATION.md ](docs/MONETIZATION.md)
- [ DEPLOYMENT.md ](docs/DEPLOYMENT.md)
- [ TESTING.md ](docs/TESTING.md)
- [ BUILD_ROADMAP.md ](docs/BUILD_ROADMAP.md)
- [ DECISIONS.md ](docs/DECISIONS.md)
