#!/usr/bin/env bash
# Deploys the latest main branch to the Hetzner staging host.
# Run on the server:  bash ~/going-once-repo/infrastructure/deploy-staging.sh
#
# Everything lives in main() and runs from the last line, so bash reads the whole file before
# running any of it. That keeps the run safe even though the deploy updates this file mid-run.
# Docker commands read from /dev/null so they cannot swallow terminal input.

main() {
  set -eu
  local repo="$HOME/going-once-repo"
  local staging="$HOME/going-once-staging"
  local site="https://going-once.adam-automation.com"
  local backups="$HOME/going-once-backups"
  compose() {
    docker compose -p going-once-staging --env-file "$staging/.env" \
      -f infrastructure/compose.staging.yml -f "$staging/infrastructure/compose.caddy.yml" "$@" </dev/null
  }

  cd "$repo"
  git fetch origin main
  local old new
  old=$(git rev-parse HEAD)
  new=$(git rev-parse origin/main)
  echo "== Deploying $old -> $new"
  git --no-pager log --oneline "$old..$new"

  if git diff --name-only "$old" "$new" -- infrastructure apps/server/.env.example | grep -q .; then
    echo "!! Infrastructure or env template changed:"
    git --no-pager diff --stat "$old" "$new" -- infrastructure apps/server/.env.example
    echo "!! Update $staging/.env or the Caddy override if needed."
    read -r -p "Press Enter to continue, or Ctrl-C to stop: " _ </dev/tty
  fi
  git merge --ff-only origin/main

  local running
  running=$(compose ps -q api)
  test -n "$running"
  docker tag "$(docker inspect --format '{{.Image}}' "$running")" going-once-api:before-repo-deploy

  mkdir -p "$backups"
  local backup
  backup="$backups/going-once-$(date +%Y%m%d-%H%M%S).dump"
  compose exec -T db pg_dump -U going_once -Fc going_once >"$backup"
  test -s "$backup"
  echo "== Database backup: $backup"
  ls -1t "$backups"/*.dump | tail -n +11 | xargs -r rm --

  compose build api
  compose run -T --rm --no-deps api npm run db:migrate
  compose up -d --no-deps --wait --wait-timeout 120 api

  curl -fsS "$site/readyz" >/dev/null
  curl -fsS "$site/play/" | grep -q '/play/_expo/'
  echo "== Deployed $new and health checks passed"
}

main "$@"
exit
