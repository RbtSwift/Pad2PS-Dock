import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

function sessionManager(method) {
    Gio.DBus.session.call(
        'org.gnome.SessionManager',
        '/org/gnome/SessionManager',
        'org.gnome.SessionManager',
        method,
        new GLib.Variant('(u)', [0]),
        null,
        Gio.DBusCallFlags.NONE,
        -1,
        null,
        null
    );
}

function loginManager(method) {
    Gio.DBus.system.call(
        'org.freedesktop.login1',
        '/org/freedesktop/login1',
        'org.freedesktop.login1.Manager',
        method,
        new GLib.Variant('(b)', [false]),
        null,
        Gio.DBusCallFlags.NONE,
        -1,
        null,
        null
    );
}

export function powerAction(action) {
    try {
        switch (action) {
        case 'logout':
            sessionManager('Logout');
            break;
        case 'lock':
            if (Main.screenShield)
                Main.screenShield.lock(true);
            else
                Gio.DBus.session.call('org.gnome.ScreenSaver', '/org/gnome/ScreenSaver', 'org.gnome.ScreenSaver', 'Lock', null, null, Gio.DBusCallFlags.NONE, -1, null, null);
            break;
        case 'suspend':
            loginManager('Suspend');
            break;
        case 'restart':
            loginManager('Reboot');
            break;
        case 'shutdown':
            loginManager('PowerOff');
            break;
        default:
            break;
        }
    } catch (error) {
        logError(error, 'Pad2PS Dock: power action failed');
    }
}

export function launchTerminal() {
    const candidates = [
        'org.gnome.Console.desktop',
        'org.gnome.Terminal.desktop',
        'kgx.desktop',
        'com.gexperts.Tilix.desktop',
        'org.kde.konsole.desktop',
    ];

    try {
        const appSystem = Shell.AppSystem.get_default();
        for (const id of candidates) {
            const app = appSystem.lookup_app(id);
            if (app) {
                app.open_new_window(-1);
                return;
            }
        }
    } catch {
        // Fall through to command-line launch
    }

    for (const command of ['ptyxis --new-window', 'kgx', 'gnome-terminal', 'x-terminal-emulator']) {
        try {
            GLib.spawn_command_line_async(command);
            return;
        } catch {
            // Try the next terminal
        }
    }
}

export function openSettings() {
    for (const command of ['gnome-control-center', 'gtk-launch gnome-control-center']) {
        try {
            GLib.spawn_command_line_async(command);
            return;
        } catch {
            // Try the next command
        }
    }
}

export function openUri(uri) {
    try {
        Gio.AppInfo.launch_default_for_uri(uri, null);
    } catch (error) {
        logError(error, `Pad2PS Dock: could not open ${uri}`);
    }
}
