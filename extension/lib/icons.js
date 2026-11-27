import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import St from 'gi://St';

import { accentColor, rgba } from './theme.js';

/**
 * Resolves application icons through the active St icon theme. Every icon is
 * recreated when `org.gnome.desktop.interface icon-theme` changes, so circular
 * Reversal-style sets and colour variants apply instantly without restarting
 * the Shell.
 */
export class IconProvider {
    constructor(settings) {
        this._settings = settings;
        this._listeners = new Set();
        this._interface = new Gio.Settings({ schema_id: 'org.gnome.desktop.interface' });
        this._themeSignal = this._interface.connect('changed::icon-theme', () => this._emitChanged());
        this._accentSignal = settings.connect('changed::accent-color', () => this._emitChanged());
    }

    connect(callback) {
        this._listeners.add(callback);
        return () => this._listeners.delete(callback);
    }

    _emitChanged() {
        for (const callback of this._listeners)
            callback();
    }

    get themeName() {
        try {
            return this._interface.get_string('icon-theme');
        } catch {
            return 'Adwaita';
        }
    }

    iconNames(app) {
        try {
            const icon = app.get_icon();
            if (icon instanceof Gio.ThemedIcon)
                return icon.get_names();
        } catch {
            // Fall through to the empty list
        }
        return [];
    }

    /**
     * True when the active theme actually ships a dedicated icon for the app,
     * which is the signal that the app already matches the current icon set.
     */
    hasThemedIcon(app) {
        let theme = null;
        try {
            theme = St.IconTheme?.get_default?.() ?? null;
        } catch {
            theme = null;
        }
        if (!theme)
            return true;

        const names = this.iconNames(app);
        if (!names.length)
            return false;

        try {
            return names.some((name) => theme.has_icon(name));
        } catch {
            return true;
        }
    }

    createAppIcon(app, size) {
        const framed = this._settings.get_boolean('circularize-icons') && !this.hasThemedIcon(app);
        // Icons float bare on the surface: the bin is exactly the icon box and
        // carries no plate, border or background at rest. Menus and the dock
        // paint the hover highlight themselves.
        const tile = new St.Bin({
            style_class: 'pad2ps-dock-icon-tile',
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER,
            x_expand: false,
            y_expand: false,
        });
        tile.set_size(size, size);

        const icon = app.create_icon_texture(size);
        if (!icon)
            return tile;

        if (framed) {
            const accent = accentColor(this._settings);
            const plate = new St.Bin({
                style_class: 'pad2ps-dock-icon-frame',
                x_align: Clutter.ActorAlign.CENTER,
                y_align: Clutter.ActorAlign.CENTER,
            });
            plate.set_size(size, size);
            plate.style = `border-radius: ${Math.round(size / 2)}px; border: 1px solid ${rgba(accent, 0.32)}; background-color: ${rgba(accent, 0.10)};`;
            icon.icon_size = Math.round(size * 0.76);
            plate.child = icon;
            tile.child = plate;
        } else {
            tile.child = icon;
        }

        return tile;
    }

    destroy() {
        if (this._themeSignal) {
            this._interface.disconnect(this._themeSignal);
            this._themeSignal = 0;
        }
        if (this._accentSignal) {
            this._settings.disconnect(this._accentSignal);
            this._accentSignal = 0;
        }
        this._listeners.clear();
        this._interface = null;
    }
}
