#!/bin/sh
# Instala o Hector Arcade em ~/Games/HectorArcade e cria o .app.
set -e
SRC=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
ROOT="${HECTOR_ARCADE_ROOT:-$HOME/Games/HectorArcade}"
APPDIR="$HOME/Applications"
APP="$APPDIR/Hector Arcade.app"
PORT="${HECTOR_ARCADE_PORT:-8770}"

echo "A instalar Hector Arcade em $ROOT"

mkdir -p "$ROOT/bin" "$ROOT/www" "$ROOT/games" "$ROOT/state" "$APPDIR"

# launcher + atualizador
cp "$SRC/bin/launch.sh" "$SRC/bin/update.py" "$SRC/bin/install.sh" "$SRC/bin/serve.py" "$ROOT/bin/"
chmod 755 "$ROOT/bin/launch.sh" "$ROOT/bin/update.py" "$ROOT/bin/install.sh" "$ROOT/bin/serve.py"

# www (abertura, menu, catálogo)
# não apaga games/ já descarregados
rsync -a --delete \
  --exclude games \
  --exclude status.json \
  "$SRC/www/" "$ROOT/www/"

# os jogos ficam em $ROOT/games, visíveis em /games via symlink
ln -sfn "$ROOT/games" "$ROOT/www/games"

# primeira cópia: GitHub Pages (main.zip); se falhar, pastas locais
echo "A obter os jogos (GitHub Pages / cópia local)…"
HECTOR_ARCADE_ROOT="$ROOT" python3 "$ROOT/bin/update.py" --bootstrap

# .app
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
cat > "$APP/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>Hector Arcade</string>
  <key>CFBundleDisplayName</key><string>Hector Arcade</string>
  <key>CFBundleIdentifier</key><string>com.oliverbill.hectorarcade</string>
  <key>CFBundleVersion</key><string>1.0</string>
  <key>CFBundleShortVersionString</key><string>1.0</string>
  <key>CFBundleExecutable</key><string>hector-arcade</string>
  <key>CFBundleIconFile</key><string>AppIcon</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>LSMinimumSystemVersion</key><string>11.0</string>
  <key>NSHighResolutionCapable</key><true/>
</dict>
</plist>
PLIST

cat > "$APP/Contents/MacOS/hector-arcade" <<EXE
#!/bin/sh
export HECTOR_ARCADE_ROOT="$ROOT"
export HECTOR_ARCADE_PORT="$PORT"
exec "$ROOT/bin/launch.sh"
EXE
chmod 755 "$APP/Contents/MacOS/hector-arcade"

if command -v sips >/dev/null 2>&1 && command -v iconutil >/dev/null 2>&1; then
  ICONSET=$(mktemp -d)
  ICONSET="$ICONSET/AppIcon.iconset"
  mkdir -p "$ICONSET"
  for s in 16 32 64 128 256 512 1024; do
    sips -z "$s" "$s" "$SRC/www/icon.png" --out "$ICONSET/icon_${s}x${s}.png" >/dev/null
  done
  cp "$ICONSET/icon_32x32.png" "$ICONSET/icon_16x16@2x.png"
  cp "$ICONSET/icon_64x64.png" "$ICONSET/icon_32x32@2x.png"
  cp "$ICONSET/icon_256x256.png" "$ICONSET/icon_128x128@2x.png"
  cp "$ICONSET/icon_512x512.png" "$ICONSET/icon_256x256@2x.png"
  cp "$ICONSET/icon_1024x1024.png" "$ICONSET/icon_512x512@2x.png"
  iconutil -c icns -o "$APP/Contents/Resources/AppIcon.icns" "$ICONSET" 2>/dev/null || true
fi

# atualização diária às 06:00, mesmo sem abrir o jogo
PLIST_PATH="$HOME/Library/LaunchAgents/com.oliverbill.hectorarcade.update.plist"
mkdir -p "$HOME/Library/LaunchAgents"
cat > "$PLIST_PATH" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>com.oliverbill.hectorarcade.update</string>
  <key>ProgramArguments</key>
  <array>
    <string>/usr/bin/python3</string>
    <string>$ROOT/bin/update.py</string>
  </array>
  <key>EnvironmentVariables</key>
  <dict>
    <key>HECTOR_ARCADE_ROOT</key><string>$ROOT</string>
  </dict>
  <key>StartCalendarInterval</key>
  <dict>
    <key>Hour</key><integer>6</key>
    <key>Minute</key><integer>0</integer>
  </dict>
  <key>StandardOutPath</key><string>$ROOT/state/launchd.out</string>
  <key>StandardErrorPath</key><string>$ROOT/state/launchd.err</string>
</dict>
</plist>
PLIST
uid=$(id -u)
launchctl bootout "gui/$uid" "$PLIST_PATH" >/dev/null 2>&1 || true
launchctl bootstrap "gui/$uid" "$PLIST_PATH" >/dev/null 2>&1 || launchctl load "$PLIST_PATH"

echo
echo "Instalado."
echo "  pasta:  $ROOT"
echo "  app:    $APP"
echo "  jogos:  http://127.0.0.1:${PORT}/  (QR na rede local quando o servidor sobe)"
echo
open "$APP"
