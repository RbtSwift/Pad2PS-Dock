/*
* Pad2PS Dock — modification by the Pad2PS team (RbtSwift), 2026.
* Based on the Dhruva engine <https://github.com/NarkAgni/dhruva>.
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


import Gtk from 'gi://Gtk';
import Gio from 'gi://Gio';
import Adw from 'gi://Adw';
import { gettext as _ } from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';


function findTopHeaderBar(widget) {
    if (!widget) return null;
    if (widget.get_show_end_title_buttons && widget.pack_start) {
        return widget;
    }

    let child = widget.get_first_child();
    while (child) {
        const found = findTopHeaderBar(child);
        if (found) return found;
        child = child.get_next_sibling();
    }
    return null;
}

function restoreDefaults(window, settings) {
    const dialog = new Adw.MessageDialog({
        transient_for: window,
        modal: true,
        heading: _('Restaurar padrões'),
        body: _('Todos os ajustes do Pad2PS Dock voltam ao valor padrão. Continuar?'),
    });
    dialog.add_response('cancel', _('Cancelar'));
    dialog.add_response('restore', _('Restaurar'));
    dialog.set_response_appearance('restore', Adw.ResponseAppearance.DESTRUCTIVE);
    dialog.connect('response', (_dialog, response) => {
        if (response !== 'restore') return;
        for (const key of settings.settings_schema.list_keys()) settings.reset(key);
    });
    dialog.present();
}

export function setupHeaderBar(prefs, window, settings) {
    window.set_search_enabled(true);

    const headerBar = findTopHeaderBar(window);
    if (!headerBar) return;

    const brand = new Gtk.Box({ spacing: 10, valign: Gtk.Align.CENTER });
    const mark = Gtk.Image.new_from_file(`${prefs.path}/icons/logo.svg`);
    mark.set_pixel_size(22);
    brand.append(mark);
    brand.append(new Gtk.Label({
        label: _('Configurações do Pad2PS Dock'),
        css_classes: ['pad2ps-prefs-title'],
        valign: Gtk.Align.CENTER,
    }));
    brand.append(new Gtk.Label({
        label: 'PAD2PS',
        css_classes: ['pad2ps-prefs-badge'],
        valign: Gtk.Align.CENTER,
    }));
    headerBar.pack_start(brand);

    const resetButton = new Gtk.Button({
        icon_name: 'edit-undo-symbolic',
        tooltip_text: _('Restaurar padrões'),
        valign: Gtk.Align.CENTER,
        css_classes: ['flat', 'circular'],
    });
    resetButton.connect('clicked', () => restoreDefaults(window, settings));
    headerBar.pack_end(resetButton);

    const repoButton = new Gtk.Button({
        icon_name: 'web-browser-symbolic',
        tooltip_text: _('Pad2PS Dock no GitHub'),
        valign: Gtk.Align.CENTER,
        css_classes: ['flat', 'circular'],
    });
    repoButton.connect('clicked', () => {
        Gio.AppInfo.launch_default_for_uri(
            'https://github.com/RbtSwift/Pad2PS-Dock',
            window.get_display().get_app_launch_context()
        );
    });
    headerBar.pack_end(repoButton);
}
