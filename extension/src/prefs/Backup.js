/*
* Pad2PS Dock — modification by the Pad2PS team (RbtSwift), 2026.
*
* This program is free software: you can redistribute it and/or modify
* it under the terms of the GNU General Public License as published by
* the Free Software Foundation, either version 3 of the License, or
* any later version.
*
* This program is distributed in the hope that it will be useful,
* but WITHOUT ANY WARRANTY; without even the implied warranty of
* MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
* GNU General Public License for more details.
*
* You should have received a copy of the GNU General Public License
* along with this program. If not, see <https://www.gnu.org/licenses/>.
*/


import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import { _ } from '../i18n.js';


const GNOME_SHELL_SCHEMA = 'org.gnome.shell';
const PINNED_FILE = 'pad2ps-apps.json';
const FOLDERS_FILE = 'pad2ps-folders.json';


export function exportConfig(window, settings, uuid) {
    const dialog = new Gtk.FileDialog({
        title: _('Exportar configurações do Pad2PS Dock'),
        initial_name: 'pad2ps-dock-config.json',
    });

    dialog.save(window, null, (dlg, result) => {
        let file;
        try {
            file = dlg.save_finish(result);
        } catch (_e) {
            return;
        }

        const isIndependent = settings.get_boolean('independent-dock');
        const configDir = GLib.build_filenamev([GLib.get_user_config_dir(), uuid]);
        const config = { settings: {}, favorites: [], pinnedApps: null, folders: null };

        for (const key of settings.list_keys()) {
            if (isIndependent && key === 'app-folders') continue;
            config.settings[key] = settings.get_value(key).deep_unpack();
        }

        const readJson = name => {
            try {
                const [, contents] = GLib.file_get_contents(GLib.build_filenamev([configDir, name]));
                return JSON.parse(new TextDecoder().decode(contents));
            } catch (_e) {
                return [];
            }
        };

        if (isIndependent) {
            config.pinnedApps = readJson(PINNED_FILE);
            config.folders = readJson(FOLDERS_FILE);
        } else {
            config.favorites = new Gio.Settings({ schema_id: GNOME_SHELL_SCHEMA }).get_strv('favorite-apps');
        }

        const path = file.get_path();
        if (path) GLib.file_set_contents(path, JSON.stringify(config, null, 2));
    });
}

export function importConfig(window, settings, uuid) {
    const filter = new Gtk.FileFilter();
    filter.set_name(_('Configurações do Pad2PS Dock (JSON)'));
    filter.add_mime_type('application/json');
    const filters = Gio.ListStore.new(Gtk.FileFilter);
    filters.append(filter);

    const dialog = new Gtk.FileDialog({ title: _('Importar configurações do Pad2PS Dock'), filters });
    dialog.open(window, null, (dlg, result) => {
        let file;
        try {
            file = dlg.open_finish(result);
        } catch (_e) {
            return;
        }

        file.load_contents_async(null, (source, res) => {
            let config;
            try {
                const [, contents] = source.load_contents_finish(res);
                config = JSON.parse(new TextDecoder().decode(contents));
            } catch (_e) {
                return;
            }

            const schema = settings.settings_schema;
            for (const [key, value] of Object.entries(config.settings || {})) {
                if (!schema.has_key(key)) continue;
                const type = schema.get_key(key).get_value_type().dup_string();
                try {
                    settings.set_value(key, new GLib.Variant(type, value));
                } catch (_e) {
                    // A backup from another version can hold a value this schema rejects.
                }
            }

            const configDir = GLib.build_filenamev([GLib.get_user_config_dir(), uuid]);
            const writeJson = (name, data) => {
                GLib.mkdir_with_parents(configDir, 0o755);
                GLib.file_set_contents(GLib.build_filenamev([configDir, name]), JSON.stringify(data, null, 2));
            };

            if (settings.get_boolean('independent-dock')) {
                if (Array.isArray(config.pinnedApps)) writeJson(PINNED_FILE, config.pinnedApps);
                if (Array.isArray(config.folders)) writeJson(FOLDERS_FILE, config.folders);
            } else if (Array.isArray(config.favorites)) {
                new Gio.Settings({ schema_id: GNOME_SHELL_SCHEMA }).set_strv('favorite-apps', config.favorites);
            }
        });
    });
}

export function confirmResetAll(window, settings) {
    const isAlert = Boolean(Adw.AlertDialog);
    const heading = _('Restaurar todos os ajustes?');
    const body = _('O Pad2PS Dock volta a como era no primeiro dia. Isso não pode ser desfeito.');

    const dialog = isAlert
        ? new Adw.AlertDialog({ heading, body })
        : new Adw.MessageDialog({ heading, body, transient_for: window, modal: true });

    dialog.add_response('cancel', _('Cancelar'));
    dialog.add_response('reset', _('Restaurar'));
    dialog.set_response_appearance('reset', Adw.ResponseAppearance.DESTRUCTIVE);
    dialog.connect('response', (dlg, response) => {
        if (response === 'reset') settings.list_keys().forEach(key => settings.reset(key));
        if (!isAlert) dlg.close();
    });

    if (isAlert) dialog.present(window);
    else dialog.present();
}
