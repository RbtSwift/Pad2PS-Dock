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
import Gdk from 'gi://Gdk';
import { _ } from '../../i18n.js';

import { onSettingChanged } from '../SettingsSignals.js';
import { roundedRect } from '../PrefsWidgets.js';


const SHORTCUT_KEY = 'toggle-independent-dock-shortcut';
const MODIFIER_KEYS = [
    Gdk.KEY_Shift_L, Gdk.KEY_Shift_R, Gdk.KEY_Control_L, Gdk.KEY_Control_R,
    Gdk.KEY_Alt_L, Gdk.KEY_Alt_R, Gdk.KEY_Super_L, Gdk.KEY_Super_R, Gdk.KEY_Meta_L, Gdk.KEY_Meta_R,
];


export function edgeArt(edge) {
    const area = new Gtk.DrawingArea({ content_width: 84, content_height: 54, halign: Gtk.Align.CENTER });
    area.set_draw_func((_area, cr, w, h) => {
        roundedRect(cr, 1, 1, w - 2, h - 2, 6);
        cr.setSourceRGBA(1, 1, 1, 0.08);
        cr.fillPreserve();
        cr.setSourceRGBA(1, 1, 1, 0.3);
        cr.setLineWidth(1);
        cr.stroke();

        const thick = 7;
        const gap = 4;
        const isVertical = edge === 'LEFT' || edge === 'RIGHT';
        const long = isVertical ? h * 0.6 : w * 0.6;
        let x = (w - long) / 2;
        let y = (h - long) / 2;
        if (edge === 'BOTTOM') y = h - thick - gap;
        else if (edge === 'TOP') y = gap;
        else if (edge === 'LEFT') x = gap;
        else x = w - thick - gap;

        roundedRect(cr, x, y, isVertical ? thick : long, isVertical ? long : thick, 3);
        cr.setSourceRGBA(1, 1, 1, 0.85);
        cr.fill();
    });
    return area;
}

export function addMonitorRow(group, settings) {
    const monitors = Gdk.Display.get_default().get_monitors();
    const names = [_('Monitor principal')];
    for (let i = 0; i < monitors.get_n_items(); i++) {
        const monitor = monitors.get_item(i);
        names.push(monitor.get_description() || monitor.get_connector() || `${_('Monitor')} ${i + 1}`);
    }

    const row = new Adw.ComboRow({
        title: _('Monitor'),
        subtitle: _('Tela que mostra a dock'),
        model: Gtk.StringList.new(names),
    });

    const sync = () => {
        const index = settings.get_int('preferred-monitor');
        const selected = index >= 0 && index + 1 < names.length ? index + 1 : 0;
        if (row.get_selected() !== selected) row.set_selected(selected);
    };
    row.connect('notify::selected', () => {
        const value = row.get_selected() - 1;
        if (value !== settings.get_int('preferred-monitor')) settings.set_int('preferred-monitor', value);
    });
    onSettingChanged(settings, 'preferred-monitor', sync);
    sync();

    group.add(row);
    return row;
}

function openShortcutDialog(window, settings) {
    const dialog = new Adw.Window({
        transient_for: window,
        modal: true,
        title: _('Definir atalho'),
        default_width: 380,
        default_height: 220,
        resizable: false,
    });

    const content = new Gtk.Box({
        orientation: Gtk.Orientation.VERTICAL,
        spacing: 16,
        margin_top: 24,
        margin_bottom: 24,
        margin_start: 24,
        margin_end: 24,
        valign: Gtk.Align.CENTER,
        halign: Gtk.Align.CENTER,
    });
    content.append(new Gtk.Image({ icon_name: 'preferences-desktop-keyboard-shortcuts-symbolic', pixel_size: 48 }));
    content.append(new Gtk.Label({
        label: _('Pressione uma combinação, ex.: Super+Alt+I\nEsc cancela, Backspace limpa'),
        justify: Gtk.Justification.CENTER,
    }));
    dialog.set_content(content);

    const keys = new Gtk.EventControllerKey();
    keys.connect('key-pressed', (_controller, keyval, keycode, state) => {
        const mask = state & (Gdk.ModifierType.CONTROL_MASK | Gdk.ModifierType.SHIFT_MASK |
            Gdk.ModifierType.ALT_MASK | Gdk.ModifierType.SUPER_MASK);

        if (keyval === Gdk.KEY_Escape && mask === 0) {
            dialog.close();
            return Gdk.EVENT_STOP;
        }
        if ((keyval === Gdk.KEY_BackSpace || keyval === Gdk.KEY_Delete) && mask === 0) {
            settings.set_strv(SHORTCUT_KEY, []);
            dialog.close();
            return Gdk.EVENT_STOP;
        }
        if (MODIFIER_KEYS.includes(keyval)) return Gdk.EVENT_PROPAGATE;

        const lower = Gdk.keyval_to_lower(keyval);
        const accel = Gtk.accelerator_name_with_keycode(null, lower, keycode, mask);
        if (!accel || !Gtk.accelerator_valid(lower, mask)) return Gdk.EVENT_PROPAGATE;

        settings.set_strv(SHORTCUT_KEY, [accel]);
        dialog.close();
        return Gdk.EVENT_STOP;
    });
    dialog.add_controller(keys);
    dialog.present();
}

export function addShortcutRow(group, window, settings) {
    const row = new Adw.ActionRow({
        title: _('Atalho de alternância'),
        subtitle: _('Alternar o modo independente pelo teclado'),
    });

    const label = new Gtk.ShortcutLabel({ disabled_text: _('Nenhum'), valign: Gtk.Align.CENTER });
    const setButton = new Gtk.Button({ child: label, valign: Gtk.Align.CENTER, css_classes: ['flat'] });
    const clearButton = new Gtk.Button({
        icon_name: 'edit-clear-symbolic',
        tooltip_text: _('Remover atalho'),
        valign: Gtk.Align.CENTER,
        css_classes: ['flat', 'circular'],
    });

    const sync = () => {
        const [accel] = settings.get_strv(SHORTCUT_KEY);
        const hasKey = Boolean(accel) && accel.trim() !== '';
        label.set_accelerator(hasKey ? accel : '');
        clearButton.set_visible(hasKey);
    };
    setButton.connect('clicked', () => openShortcutDialog(window, settings));
    clearButton.connect('clicked', () => settings.set_strv(SHORTCUT_KEY, []));
    onSettingChanged(settings, SHORTCUT_KEY, sync);
    sync();

    row.add_suffix(setButton);
    row.add_suffix(clearButton);
    group.add(row);
    return row;
}
