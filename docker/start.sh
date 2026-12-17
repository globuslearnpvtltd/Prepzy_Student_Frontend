#!/bin/sh
# Prepzy student-web container start (see DOCKER.md).
#   serve (default)  build with this server's settings if not built yet, then start the server
#   build            only build (run it before switching to a new image, so the switch takes seconds)
#
# The settings are this server's env file, mounted at apps/student-web/.env.production. A build is kept per
# (image, env file) in the volume at apps/student-web/.builds; the newest two are kept, so the running version is
# never removed while the next one is prepared.
set -eu
cd "/repo/$APP_DIR"

if [ ! -f .env.production ]; then
  echo "No settings: mount this environment's env file at /repo/$APP_DIR/.env.production (docker-compose.yml does it from APP_ENV)." >&2
  exit 1
fi

STAMP=$(cat /repo/.image-build-id .env.production | sha256sum | cut -c1-16)
export NEXT_DIST_DIR=".builds/$STAMP"

if [ ! -f "$NEXT_DIST_DIR/.prepzy-complete" ]; then
  echo "Building student-web with this server's settings (build $STAMP). This takes a few minutes, once per image and env file."
  try=1
  while :; do
    rm -rf "$NEXT_DIST_DIR"
    if /repo/node_modules/.bin/next build --no-lint; then break; fi
    if [ "$try" -ge 3 ]; then echo "Build failed 3 times." >&2; exit 1; fi
    # Google Fonts now and then answers with a font address next/font can't read ("reading '1'").
    echo "Build failed (try $try of 3). Trying again in 10 s."
    try=$((try + 1))
    sleep 10
  done
  touch "$NEXT_DIST_DIR/.prepzy-complete"
fi

# Keep the newest two builds (this one and the one still running in the previous container).
ls -1dt .builds/*/ 2>/dev/null | tail -n +3 | while read -r old; do rm -rf "$old"; done

if [ "${1:-serve}" = build ]; then
  echo "Build $STAMP is ready."
  exit 0
fi
echo "Starting student-web (build $STAMP) on port $PORT."
exec /repo/node_modules/.bin/next start -p "$PORT" -H "$HOSTNAME"
