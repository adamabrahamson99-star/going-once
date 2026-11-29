# Staging handoff

## Deploy from the private GitHub repository

The staging Dockerfile builds the Expo web bundle from the checked-out source and includes it in the API image. The repository is `git@github.com:adamabrahamson99-star/going-once.git`. Give the staging host a dedicated read-only GitHub deploy key. Keep its private key, staging .env and Caddy Compose override on the host.

Clone into a separate directory alongside the existing staging installation. After registering the public key, verify GitHub's SSH host fingerprint on first connection:

```sh
git -c core.sshCommand="ssh -i $HOME/.ssh/going_once_github -o IdentitiesOnly=yes" clone git@github.com:adamabrahamson99-star/going-once.git "$HOME/going-once-repo"
cd "$HOME/going-once-repo"
git config core.sshCommand "ssh -i $HOME/.ssh/going_once_github -o IdentitiesOnly=yes"
```

For the web beta release, run the following between games on the existing staging host. This uses the same Compose project and database volume. The build runs before replacing the API. This release uses the migrations already present on staging.

```sh
(
  set -eu
  cd "$HOME/going-once-repo"
  git pull --ff-only origin main
  git rev-parse HEAD
  staging="$HOME/going-once-staging"
  compose() { docker compose -p going-once-staging --env-file "$staging/.env" -f infrastructure/compose.staging.yml -f "$staging/infrastructure/compose.caddy.yml" "$@"; }
  running=$(compose ps -q api)
  test -n "$running"
  docker tag "$(docker inspect --format '{{.Image}}' "$running")" going-once-api:before-repo-deploy
  compose build api
  compose up -d --no-deps --wait --wait-timeout 120 api
  curl -fsS https://going-once.adam-automation.com/readyz
  curl -fsS https://going-once.adam-automation.com/play/ | grep -q '/play/_expo/'
)
```

For an API rollback, retag `going-once-api:before-repo-deploy` as `going-once-staging-api` and run the same Compose up command with `--no-build`. Future releases with database changes require a backup and a migration plan before rollout.

## Browser beta on the existing staging API

Run `infrastructure/package-web-beta.ps1` from PowerShell with the workspace Node toolchain on PATH. Upload `.local-tools/going-once-web-beta.tar.gz` to the staging operator's home and compare its SHA-256 with the packaging output. The archive contains the updated API HTTP handler and the browser export. The existing Caddy rule forwards /play/ and Socket.IO to the same API container.

During a gap between playtests, run the following in the staging SSH session. Building happens while the old API runs. The final Compose command replaces the game API container and briefly disconnects clients.

```sh
(
  set -eu
  cd "$HOME/going-once-staging"
  compose() { docker compose --env-file .env -f infrastructure/compose.staging.yml -f infrastructure/compose.caddy.yml "$@"; }
  running=$(compose ps -q api)
  test -n "$running"
  previous=$(docker inspect --format '{{.Image}}' "$running")
  docker tag "$previous" going-once-api:before-web-beta
  tar -xzf "$HOME/going-once-web-beta.tar.gz"
  compose build api
  compose up -d --no-deps --wait --wait-timeout 120 api
  curl -fsS https://going-once.adam-automation.com/readyz
  curl -fsS https://going-once.adam-automation.com/play/ | grep -q '/play/_expo/'
)
```

If the new API fails, tag `going-once-api:before-web-beta` with the staging Compose API image name (default `going-once-staging-api`) and repeat the same `up` command with `--no-build`. The web release requires no database migration. After rollout, open /play/ from two phones on different networks and finish an auction, vote and return to the lobby.

The Compose project runs one API and one PostgreSQL instance. Only the API is published, on a chosen loopback port. The private Expo build profile is in `apps/mobile/eas.json`.

## Before rollout

Record the target hostname, available resources, occupied ports, current TLS proxy, volumes and backup destination. Confirm the owner approves this host and the specific proxy and service changes. Capture the current proxy configuration and a restorable database backup. Keep secrets outside the repository.

## Isolated staging

Set POSTGRES_PASSWORD, DATABASE_URL (using hostname db, database and user going_once), SESSION_TOKEN_PEPPER, ALLOWED_ORIGINS and STAGING_API_PORT in the staging environment. URL-encode credentials in DATABASE_URL. From the repository root run the following on the approved staging host:

```sh
docker compose -f infrastructure/compose.staging.yml config --quiet
docker compose -f infrastructure/compose.staging.yml build api
docker compose -f infrastructure/compose.staging.yml up -d db
docker compose -f infrastructure/compose.staging.yml run --rm api npm run db:migrate
docker compose -f infrastructure/compose.staging.yml up -d api
```

Import the private test catalog through the server CLI. Verify /healthz and /readyz on loopback, then route the approved HTTPS hostname to the API port with WebSocket upgrades enabled. Check guest creation, authenticated reconnect, and a complete auction from two networks. Record the image ID, migration state, database backup reference and previous proxy configuration before switching traffic. For rollback, route traffic back to the previous compatible API. Restore an incompatible database backup to a separate volume and verify it before switching.

## Restore rehearsal and private builds

Use pg_dump in custom format against staging. Encrypt the archive for off-host storage. Restore it with pg_restore --exit-on-error into a fresh isolated database. Compare migration history and counts for games, bids, collection entries and results, then start a separate API against the restored database and verify a recovered game. Record restore time and the backup reference.

Configure the owner-approved app identifiers, Expo project association and signing credentials. Set EXPO_PUBLIC_API_URL to the staging HTTPS origin in the EAS preview environment. From apps/mobile build with the staging profile for each platform. Check installation and real-device play before inviting additional testers.

