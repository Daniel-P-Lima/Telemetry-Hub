#!/usr/bin/env bash
# Updates the demo on the server to the latest commit on main: the code from
# git, the images from ghcr.io (published by the Images workflow). Nothing is
# built here: a t3.micro does not have the memory for it.
#
#   ./deploy/aws/deploy.sh
#
# To run an older commit instead, pin its images in deploy/.env:
#   IMAGE_TAG=sha-abc1234
set -euo pipefail

cd "$(dirname "$0")/../.."
compose() { docker compose -f deploy/docker-compose.yml "$@"; }

echo "==> Code"
git pull --ff-only

echo "==> Images"
compose pull --quiet

echo "==> Start"
# --no-build: if an image is missing, fail instead of building on this machine.
compose up -d --no-build --remove-orphans

# Old images stay on disk after a pull; a 20 GB disk fills up in a few deploys.
docker image prune -f > /dev/null

echo "==> Waiting for the dashboard and the API"
for attempt in $(seq 1 40); do
  if curl -sf http://localhost/api/health > /dev/null; then
    compose ps --format 'table {{.Service}}\t{{.Status}}'
    echo "The demo is up."
    exit 0
  fi
  sleep 3
done

compose ps -a --format 'table {{.Service}}\t{{.Status}}'
echo "The API did not answer through Caddy within 2 minutes." >&2
echo "Read the logs: docker compose -f deploy/docker-compose.yml logs --tail=50" >&2
exit 1
