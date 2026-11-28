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
export function launchDesktopId(id) {
    const info = Gio.DesktopAppInfo.new(id);
    if (!info) {
        console.warn(`[Pad2PS Dock] ${id} não encontrado`);
        return false;
    }

    try {
        info.launch([], null);
        return true;
    } catch (error) {
        console.warn(`[Pad2PS Dock] não foi possível abrir ${id}: ${error.message}`);
        return false;
    }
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
