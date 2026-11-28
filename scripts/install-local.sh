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

echo "→ Instalando Pad2PS Dock em $EXTENSION_DIR"
rm -rf "$EXTENSION_DIR"
mkdir -p "$EXTENSION_DIR"
cp -R "$ROOT/extension/." "$EXTENSION_DIR/"
rm -f "$EXTENSION_DIR/schemas/gschemas.compiled"
glib-compile-schemas "$EXTENSION_DIR/schemas"

if command -v msgfmt >/dev/null 2>&1; then
    echo "→ Compilando catálogos (.mo) em $EXTENSION_DIR/locale"
    for po in "$EXTENSION_DIR"/po/*.po; do
        [ -e "$po" ] || continue
        lang="$(basename "$po" .po)"
        out="$EXTENSION_DIR/locale/$lang/LC_MESSAGES/$UUID.mo"
        mkdir -p "$(dirname "$out")"
        msgfmt -c -o "$out" "$po"
    done
fi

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
