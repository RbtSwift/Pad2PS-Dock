/*
 * Pad2PS Dock — widgets das preferências.
 *
 * Cada linha liga o widget ao GSettings nos dois sentidos e registra o sinal em
 * um `Bindings`, que é limpo quando a janela fecha.
 *
 * GPL-3.0-or-later.
 */

import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';
import Gtk from 'gi://Gtk';

export class Bindings {
    constructor() {
        this._items = [];
    }

    add(object, id) {
        if (object && id)
            this._items.push({ object, id });
    }

    watch(settings, key, callback) {
        this.add(settings, settings.connect(`changed::${key}`, callback));
    }

    clear() {
        for (const { object, id } of this._items) {
            try {
                object.disconnect(id);
            } catch {
                /* objeto já destruído */
            }
        }
        this._items = [];
    }
}

export function switchRow(bindings, group, settings, key, { title, subtitle = null } = {}) {
    const row = new Adw.SwitchRow({ title, subtitle });
    row.active = settings.get_boolean(key);

    bindings.add(row, row.connect('notify::active', () => {
        if (settings.get_boolean(key) !== row.active)
            settings.set_boolean(key, row.active);
    }));
    bindings.watch(settings, key, () => {
        const value = settings.get_boolean(key);
        if (row.active !== value)
            row.active = value;
    });

    group.add(row);
    return row;
}

export function spinRow(bindings, group, settings, key, { title, subtitle = null, min = 0, max = 100, step = 1 } = {}) {
    const row = new Adw.SpinRow({
        title,
        subtitle,
        adjustment: new Gtk.Adjustment({
            lower: min,
            upper: max,
            step_increment: step,
            page_increment: step * 5,
            value: settings.get_int(key),
        }),
    });
    row.digits = 0;

    bindings.add(row, row.connect('notify::value', () => {
        const value = Math.round(row.value);
        if (settings.get_int(key) !== value)
            settings.set_int(key, value);
    }));
    bindings.watch(settings, key, () => {
        const value = settings.get_int(key);
        if (Math.round(row.value) !== value)
            row.value = value;
    });

    group.add(row);
    return row;
}

export function spinDoubleRow(bindings, group, settings, key, { title, subtitle = null, min = 1, max = 2, step = 0.05 } = {}) {
    const row = new Adw.SpinRow({
        title,
        subtitle,
        digits: 2,
        adjustment: new Gtk.Adjustment({
            lower: min,
            upper: max,
            step_increment: step,
            page_increment: step * 5,
            value: settings.get_double(key),
        }),
    });

    bindings.add(row, row.connect('notify::value', () => {
        const value = Math.round(row.value * 100) / 100;
        if (Math.abs(settings.get_double(key) - value) > 0.001)
            settings.set_double(key, value);
    }));
    bindings.watch(settings, key, () => {
        const value = settings.get_double(key);
        if (Math.abs(row.value - value) > 0.001)
            row.value = value;
    });

    group.add(row);
    return row;
}

export function comboRow(bindings, group, settings, key, { title, subtitle = null, options = [] } = {}) {
    const row = new Adw.ComboRow({
        title,
        subtitle,
        model: Gtk.StringList.new(options.map(option => option.label)),
    });

    const index = options.findIndex(option => option.value === settings.get_string(key));
    row.selected = index >= 0 ? index : 0;

    bindings.add(row, row.connect('notify::selected', () => {
        const option = options[row.selected];
        if (option && settings.get_string(key) !== option.value)
            settings.set_string(key, option.value);
    }));
    bindings.watch(settings, key, () => {
        const current = options.findIndex(option => option.value === settings.get_string(key));
        if (current >= 0 && row.selected !== current)
            row.selected = current;
    });

    group.add(row);
    return row;
}

function rgbaToHex(rgba) {
    const channel = value => Math.round(Math.max(0, Math.min(1, value)) * 255)
        .toString(16)
        .padStart(2, '0');
    return `#${channel(rgba.red)}${channel(rgba.green)}${channel(rgba.blue)}`;
}

export function colorRow(bindings, group, settings, key, { title, subtitle = null } = {}) {
    const row = new Adw.ActionRow({ title, subtitle });

    const button = new Gtk.ColorButton({
        valign: Gtk.Align.CENTER,
        use_alpha: false,
    });

    const rgba = new Gdk.RGBA();
    if (!rgba.parse(settings.get_string(key)))
        rgba.parse('#14141e');
    button.set_rgba(rgba);

    row.add_suffix(button);
    row.activatable_widget = button;

    bindings.add(button, button.connect('color-set', () => {
        const value = rgbaToHex(button.get_rgba());
        if (settings.get_string(key) !== value)
            settings.set_string(key, value);
    }));
    bindings.watch(settings, key, () => {
        const incoming = new Gdk.RGBA();
        if (!incoming.parse(settings.get_string(key)))
            return;
        const current = button.get_rgba();
        if (Math.abs(current.red - incoming.red) > 0.002 ||
            Math.abs(current.green - incoming.green) > 0.002 ||
            Math.abs(current.blue - incoming.blue) > 0.002)
            button.set_rgba(incoming);
    });

    group.add(row);
    return row;
}

/**
 * "Formato 24 horas" grava em org.gnome.desktop.interface clock-format, que é a
 * fonte da verdade usada pela dock — sem chave duplicada para dessincronizar.
 */
export function clockFormatRow(bindings, group, settings, { title, subtitle = null } = {}) {
    const row = new Adw.SwitchRow({
        title,
        subtitle,
        active: settings.clockFormat === '24h',
    });

    bindings.add(row, row.connect('notify::active', () => {
        settings.setClockFormat(row.active ? '24h' : '12h');
    }));
    bindings.add(settings.interfaceSettings, settings.interfaceSettings.connect('changed::clock-format', () => {
        const active = settings.clockFormat === '24h';
        if (row.active !== active)
            row.active = active;
    }));

    group.add(row);
    return row;
}
