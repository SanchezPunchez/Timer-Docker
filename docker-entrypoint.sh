#!/bin/sh
set -eu

PUID="${PUID:-99}"
PGID="${PGID:-100}"

case "$PUID:$PGID" in
  *[!0-9:]*|:*|*:) echo "PUID und PGID müssen numerisch sein." >&2; exit 1 ;;
esac

mkdir -p /data
chown -R "$PUID:$PGID" /data

exec gosu "$PUID:$PGID" "$@"
