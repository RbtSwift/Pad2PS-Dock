/*
 * Pad2PS Dock — ações de sessão usadas pelo menu de aplicativos.
 *
 * GPL-3.0-or-later.
 */

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

const LOGIND = {
    name: 'org.freedesktop.login1',
    path: '/org/freedesktop/login1',
    iface: 'org.freedesktop.login1.Manager',
};

const SESSION = {
    name: 'org.gnome.SessionManager',
    path: '/org/gnome/SessionManager',
    iface: 'org.gnome.SessionManager',
};

function callLogind(method) {
    Gio.DBus.system.call(
        LOGIND.name, LOGIND.path, LOGIND.iface, method,
        new GLib.Variant('(b)', [true]), null, Gio.DBusCallFlags.NONE, -1, null,
        (source, result) => {
            try {
                source.call_finish(result);
            } catch (error) {
                console.warn(`[Pad2PS Dock] ${method} falhou: ${error.message}`);
            }
        });
}

export function suspend() {
    callLogind('Suspend');
}

export function reboot() {
    callLogind('Reboot');
}

export function powerOff() {
    callLogind('PowerOff');
}

export function logout() {
    Gio.DBus.session.call(
        SESSION.name, SESSION.path, SESSION.iface, 'Logout',
        new GLib.Variant('(u)', [0]), null, Gio.DBusCallFlags.NONE, -1, null,
        (source, result) => {
            try {
                source.call_finish(result);
            } catch (error) {
                console.warn(`[Pad2PS Dock] Logout falhou: ${error.message}`);
            }
        });
}

/** Abre um .desktop pelo id (Configurações, Terminal, Monitor do sistema). */
export function launchDesktopId(id, args = []) {
    const info = Gio.DesktopAppInfo.new(id);
    if (!info) {
        console.warn(`[Pad2PS Dock] ${id} não encontrado`);
        return false;
    }

    try {
        info.launch(args.map(arg => String(arg)), null);
        return true;
    } catch (error) {
        console.warn(`[Pad2PS Dock] não foi possível abrir ${id}: ${error.message}`);
        return false;
    }
}

/** Abre um painel do gnome-control-center (ex.: 'wifi', 'power', 'display'). */
export function openSettingsPanel(panel) {
    if (typeof panel !== 'string' || !/^[a-z0-9-]+$/.test(panel))
        return false;

    try {
        Gio.Subprocess.new(['gnome-control-center', panel], Gio.SubprocessFlags.NONE);
        return true;
    } catch (error) {
        console.warn(`[Pad2PS Dock] painel '${panel}': ${error.message}`);
        return launchDesktopId('org.gnome.Settings.desktop', [panel]);
    }
}

/** Abre qualquer URI no aplicativo padrão (web, arquivo, trash:///). */
export function openUri(uri) {
    if (!uri)
        return false;

    try {
        Gio.AppInfo.launch_default_for_uri(String(uri), null);
        return true;
    } catch (error) {
        console.warn(`[Pad2PS Dock] não foi possível abrir ${uri}: ${error.message}`);
        return false;
    }
}

/** Abre a lixeira no gerenciador de arquivos. */
export function openTrash() {
    return openUri('trash:///');
}

/** Esvazia a lixeira sem bloquear o Shell (`gio trash --empty`). */
export function emptyTrash() {
    try {
        Gio.Subprocess.new(['gio', 'trash', '--empty'], Gio.SubprocessFlags.NONE);
        return true;
    } catch (error) {
        console.warn(`[Pad2PS Dock] esvaziar lixeira: ${error.message}`);
        return false;
    }
}

/** Bloqueia a sessão pelo ScreenSaver, com loginctl como reserva. */
export function lock() {
    Gio.DBus.session.call(
        'org.gnome.ScreenSaver', '/org/gnome/ScreenSaver', 'org.gnome.ScreenSaver', 'Lock',
        null, null, Gio.DBusCallFlags.NONE, -1, null,
        (source, result) => {
            try {
                source.call_finish(result);
            } catch (error) {
                console.warn(`[Pad2PS Dock] Lock falhou: ${error.message}`);
                try {
                    GLib.spawn_command_line_async('loginctl lock-session');
                } catch (fallbackError) {
                    console.warn(`[Pad2PS Dock] loginctl: ${fallbackError.message}`);
                }
            }
        });
}

/** Abre uma pasta/arquivo no aplicativo padrão. */
export function openPath(path) {
    if (!path)
        return false;

    try {
        Gio.AppInfo.launch_default_for_uri(Gio.File.new_for_path(path).get_uri(), null);
        return true;
    } catch (error) {
        console.warn(`[Pad2PS Dock] não foi possível abrir ${path}: ${error.message}`);
        return false;
    }
}
