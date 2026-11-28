// Helpers das preferências: linhas Libadwaita ligadas ao GSettings.

import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';

function withOptionalSubtitle(params, subtitle) {
    if (typeof subtitle === 'string' && subtitle.length > 0)
        params.subtitle = subtitle;
    return params;
}

export function comboRow({title, subtitle, key, settings, options}) {
    const row = new Adw.ComboRow(withOptionalSubtitle({
        title,
        model: Gtk.StringList.new(options.map(option => option.label)),
    }, subtitle));

    const values = options.map(option => option.value);
    const sync = () => {
        const current = settings.settings.get_string(key);
        const index = Math.max(0, values.indexOf(current));
        if (row.selected !== index)
            row.selected = index;
    };
    row.connect('notify::selected', () => {
        const value = values[row.selected];
        if (value && settings.settings.get_string(key) !== value)
            settings.settings.set_string(key, value);
    });
    const id = settings.connect(key, sync);
    row.connect('destroy', () => settings.disconnectSignal(id));
    sync();
    return row;
}

export function switchRow({title, subtitle, key, settings}) {
    const row = new Adw.SwitchRow(withOptionalSubtitle({title}, subtitle));
    const sync = () => {
        const value = settings.settings.get_boolean(key);
        if (row.active !== value)
            row.active = value;
    };
    row.connect('notify::active', () => {
        if (settings.settings.get_boolean(key) !== row.active)
            settings.settings.set_boolean(key, row.active);
    });
    const id = settings.connect(key, sync);
    row.connect('destroy', () => settings.disconnectSignal(id));
    sync();
    return row;
}

export function spinRow({title, subtitle, key, settings, min, max, step = 1, digits = 0}) {
    const row = new Adw.SpinRow(withOptionalSubtitle({
        title,
        digits,
        adjustment: new Gtk.Adjustment({
            lower: min,
            upper: max,
            step_increment: step,
            page_increment: step * 5,
        }),
    }, subtitle));

    const read = () => digits > 0
        ? settings.settings.get_double(key)
        : settings.settings.get_int(key);
    const write = value => {
        if (digits > 0)
            settings.settings.set_double(key, value);
        else
            settings.settings.set_int(key, Math.round(value));
    };

    const sync = () => {
        const value = read();
        if (Math.abs(row.value - value) > 1e-6)
            row.value = value;
    };
    row.connect('notify::value', () => {
        if (Math.abs(read() - row.value) > 1e-6)
            write(row.value);
    });
    const id = settings.connect(key, sync);
    row.connect('destroy', () => settings.disconnectSignal(id));
    sync();
    return row;
}

export function group(title, rows) {
    const groupWidget = new Adw.PreferencesGroup({title});
    for (const row of rows)
        groupWidget.add(row);
    return groupWidget;
}

export function page({title, iconName, groups}) {
    const pageWidget = new Adw.PreferencesPage({
        title,
        icon_name: iconName,
    });
    for (const groupWidget of groups)
        pageWidget.add(groupWidget);
    return pageWidget;
}
