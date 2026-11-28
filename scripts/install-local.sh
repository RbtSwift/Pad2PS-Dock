#!/usr/bin/env bash
# Pad2PS Dock — local installer (GNOME Shell extension + icons)
set -euo pipefail

UUID="pad2ps-dock@rbtswift"
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
DATA_HOME="${XDG_DATA_HOME:-$HOME/.local/share}"
EXTENSION_DIR="$DATA_HOME/gnome-shell/extensions/$UUID"
ICON_DIR="$DATA_HOME/icons/hicolor/scalable/apps"

if ! command -v glib-compile-schemas >/dev/null 2>&1; then
    echo "glib-compile-schemas não encontrado. Instale glib2 (Fedora) ou libglib2.0-bin (Debian)." >&2
    exit 1
fi

SCHEMA_DIR="$ROOT/extension/schemas"

# O schema precisa estar compilado ANTES da cópia: é o gschemas.compiled que o
# GNOME Shell e o ExtensionPreferences consultam. Sem ele a extensão aborta com
# "GSettings schema org.gnome.shell.extensions.pad2ps-dock not found".
echo "→ Compilando schema em $SCHEMA_DIR"
rm -f "$SCHEMA_DIR/gschemas.compiled"
glib-compile-schemas --strict "$SCHEMA_DIR"

echo "→ Instalando Pad2PS Dock em $EXTENSION_DIR"
rm -rf "$EXTENSION_DIR"
mkdir -p "$EXTENSION_DIR"
cp -R "$ROOT/extension/." "$EXTENSION_DIR/"
install -Dm644 "$SCHEMA_DIR/gschemas.compiled" "$EXTENSION_DIR/schemas/gschemas.compiled"

if ! gsettings --schemadir "$EXTENSION_DIR/schemas" list-keys org.gnome.shell.extensions.pad2ps-dock >/dev/null 2>&1; then
    echo "Falha: o schema não foi encontrado em $EXTENSION_DIR/schemas." >&2
    exit 1
fi
echo "   schema ok: $(gsettings --schemadir "$EXTENSION_DIR/schemas" list-keys org.gnome.shell.extensions.pad2ps-dock | wc -l) chaves"

echo "→ Instalando ícones em $ICON_DIR"
install -Dm644 "$ROOT/assets/pad2ps-dock.svg" "$ICON_DIR/pad2ps-dock.svg"
install -Dm644 "$ROOT/assets/pad2ps-dock-symbolic.svg" "$ICON_DIR/pad2ps-dock-symbolic.svg"
if command -v gtk-update-icon-cache >/dev/null 2>&1; then
    gtk-update-icon-cache -f -t "$DATA_HOME/icons/hicolor" >/dev/null 2>&1 || true
fi

if command -v gnome-extensions >/dev/null 2>&1; then
    gnome-extensions enable "$UUID" >/dev/null 2>&1 || true
fi

# The running Shell only discovers new extensions after a restart, so enable the
# UUID through GSettings as well to make it active on the next login.
if command -v gjs >/dev/null 2>&1; then
    gjs -c "const Gio = imports.gi.Gio; const s = new Gio.Settings({schema_id: 'org.gnome.shell'}); const list = s.get_strv('enabled-extensions'); if (!list.includes('$UUID')) { list.push('$UUID'); s.set_strv('enabled-extensions', list); }" >/dev/null 2>&1 || true
fi

VERSION_NAME="$(python3 -c "import json,sys; print(json.load(open(sys.argv[1]))['version-name'])" "$ROOT/extension/metadata.json")"
SCHEMA_VERSION="$(python3 -c "import json,sys; print(json.load(open(sys.argv[1]))['version'])" "$ROOT/extension/metadata.json")"

echo
echo "Versão instalada: $VERSION_NAME (schema $SCHEMA_VERSION)"

cat <<'EOF'

Pad2PS Dock instalado.

Wayland: saia da sessão e entre novamente (log out / log in), pois o GNOME Shell
não recarrega extensões em tempo de execução.
X11: pressione Alt+F2, digite "r" e Enter para reiniciar o Shell.

Depois abra as preferências com:
  gnome-extensions prefs pad2ps-dock@rbtswift

Se o botão não aparecer, confirme que a extensão está ativa:
  gnome-extensions enable pad2ps-dock@rbtswift
EOF
