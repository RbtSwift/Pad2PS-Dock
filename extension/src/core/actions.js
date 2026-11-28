// Ações compartilhadas pelas docks, launcher e overlays.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const LOGIN1 = 'org.freedesktop.login1';
const LOGIN1_PATH = '/org/freedesktop/login1';
const SCREENSAVER = 'org.gnome.ScreenSaver';
const SCREENSAVER_PATH = '/org/gnome/ScreenSaver';

function callSessionBus(name, path, iface, method, params = null) {
    try {
        Gio.DBus.session.call(
            name, path, iface, method, params,
            null, Gio.DBusCallFlags.NONE, -1, null,
            (source, result) => {
                try {
                    source.call_finish(result);
                } catch (e) {
                    logError(e, `Pad2PS: ${iface}.${method} falhou`);
                }
            });
        return true;
    } catch (e) {
        logError(e, `Pad2PS: ${iface}.${method} falhou`);
        return false;
    }
}

function spawn(argv) {
    try {
        Gio.Subprocess.new(argv, Gio.SubprocessFlags.NONE);
        return true;
    } catch (e) {
        logError(e, `Pad2PS: falha ao executar ${argv.join(' ')}`);
        return false;
    }
}

export function launchDesktopId(desktopId, args = []) {
    const app = Shell.AppSystem.get_default().lookup_app(desktopId);
    if (!app)
        return false;
    try {
        if (args.length > 0) {
            const context = Gio.AppLaunchContext.new();
            app.launch(null, null, context);
        } else {
            app.activate();
        }
        return true;
    } catch (e) {
        logError(e, `Pad2PS: não foi possível abrir ${desktopId}`);
        return false;
    }
}

export function openUri(uri) {
    try {
        Gio.AppInfo.launch_default_for_uri(uri, null);
        return true;
    } catch (e) {
        logError(e, `Pad2PS: não foi possível abrir ${uri}`);
        return false;
    }
}

export function openTrash() {
    return openUri('trash:///');
}

export function emptyTrash() {
    if (spawn(['gio', 'trash', '--empty']))
        return true;
    return callSessionBus('org.gnome.Nautilus', '/org/gnome/Nautilus',
        'org.gnome.Nautilus.FileOperations', 'EmptyTrash');
}

export function openSettingsPanel(panel = '') {
    if (panel)
        return spawn(['gnome-control-center', panel]);
    return spawn(['gnome-control-center']);
}

export function showDesktop() {
    try {
        const ws = global.workspace_manager.get_active_workspace();
        if (ws)
            ws.activate(global.get_current_time());
        return true;
    } catch (e) {
        return false;
    }
}

export function lockSession() {
    if (callSessionBus(SCREENSAVER, SCREENSAVER_PATH,
        'org.gnome.ScreenSaver', 'Lock'))
        return true;
    return spawn(['loginctl', 'lock-session']);
}

function callPower(method) {
    return callSessionBus(LOGIN1, LOGIN1_PATH, `${LOGIN1}.Manager`, method, null);
}

export function powerOff() {
    if (!callPower('PowerOff'))
        spawn(['systemctl', 'poweroff']);
}

export function reboot() {
    if (!callPower('Reboot'))
        spawn(['systemctl', 'reboot']);
}

export function suspend() {
    if (!callPower('Suspend'))
        spawn(['systemctl', 'suspend']);
}

export function logout() {
    if (GLib.getenv('XDG_SESSION_ID')) {
        const session = GLib.getenv('XDG_SESSION_ID');
        if (callSessionBus(LOGIN1, LOGIN1_PATH, `${LOGIN1}.Manager`,
            'TerminateSession', new GLib.Variant('(s)', [session])))
            return;
    }
    spawn(['gnome-session-quit', '--logout', '--no-prompt']);
}

/** Alterna a visão geral do GNOME (multitarefa). */
export function toggleOverview() {
    try {
        if (Main.overview.visible)
            Main.overview.hide();
        else
            Main.overview.show();
    } catch (e) {
        logError(e, 'Pad2PS: visão geral indisponível');
    }
}
