#!/usr/bin/env bash
# Serve the app over the local network with Python's built-in HTTP server.
#
#   scripts/serve.sh [port]        (default: 8080, or $PORT)
#   HOST=127.0.0.1 scripts/serve.sh  # only this machine
#
# No addresses are stored in the repo: the usable URLs are read from the
# machine at startup.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PORT="${1:-${PORT:-8080}}"
HOST="${HOST:-0.0.0.0}"

echo "Sirviendo $ROOT en el puerto $PORT (escuchando en $HOST)"
echo "Abre la app desde el móvil en una de estas direcciones:"
for ip in $(hostname -I 2>/dev/null || true); do
  case "$ip" in
    *:*) continue ;;          # skip IPv6
    *)   echo "  http://$ip:$PORT/" ;;
  esac
done

exec python3 -m http.server "$PORT" --bind "$HOST" --directory "$ROOT"
