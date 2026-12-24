#!/bin/sh
# Sobe o servidor local, abre o arcade, e dispara a atualização diária.
set -e
ROOT="${HECTOR_ARCADE_ROOT:-$HOME/Games/HectorArcade}"
PORT="${HECTOR_ARCADE_PORT:-8770}"
WWW="$ROOT/www"
# O ?v= (igual ao do index.html) faz o browser largar uma página antiga guardada em cache.
STATE="$ROOT/state"
mkdir -p "$STATE"

if [ ! -f "$WWW/index.html" ]; then
  echo "Hector Arcade não está instalado em $ROOT" >&2
  exit 1
fi

# atalho para os jogos dentro do www
if [ ! -e "$WWW/games" ]; then
  mkdir -p "$ROOT/games"
  ln -sfn "$ROOT/games" "$WWW/games"
fi

# se o servidor já responde, só abre o browser
if curl -fsS "http://127.0.0.1:${PORT}/index.html" >/dev/null 2>&1; then
  open "http://127.0.0.1:${PORT}/?v=16"
  exit 0
fi

cd "$WWW"
HECTOR_ARCADE_PORT="$PORT" HECTOR_ARCADE_WWW="$WWW" \
  python3 "$ROOT/bin/serve.py" >"$STATE/server.log" 2>&1 &
PID=$!
echo "$PID" >"$STATE/server.pid"
trap 'kill "$PID" 2>/dev/null || true' INT TERM EXIT

i=0
while [ "$i" -lt 40 ]; do
  if curl -fsS "http://127.0.0.1:${PORT}/index.html" >/dev/null 2>&1; then
    break
  fi
  i=$((i + 1))
  sleep 0.1
done

HECTOR_ARCADE_ROOT="$ROOT" python3 "$ROOT/bin/update.py" >/dev/null 2>&1 &

open "http://127.0.0.1:${PORT}/?v=16"
wait "$PID"
