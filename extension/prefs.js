import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';

import { ExtensionPreferences } from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import { resolveLanguage, t } from './lib/i18n.js';
import { hexToRgb, normalizeHex } from './lib/theme.js';

function hexToRgba(hex) {
    const [r, g, b] = hexToRgb(hex, [18, 18, 24]);
    const rgba = new Gdk.RGBA();
    rgba.red = r / 255;
    rgba.green = g / 255;
    rgba.blue = b / 255;
    rgba.alpha = 1;
    return rgba;
}

function rgbaToHex(rgba) {
    const channel = (value) => Math.round(Math.min(1, Math.max(0, value)) * 255)
        .toString(16)
        .padStart(2, '0');
    return `#${channel(rgba.red)}${channel(rgba.green)}${channel(rgba.blue)}`;
}

export default class Pad2PSDockPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        this._settings = this.getSettings();
        const lang = resolveLanguage(this._settings);
        this._lang = lang;
        this._window = window;

        window.set_default_size(780, 840);
        window.set_search_enabled(true);

        const appearance = new Adw.PreferencesPage({
            title: t(lang, 'prefs.appearance'),
            icon_name: 'applications-graphics-symbolic',
        });
        const behaviour = new Adw.PreferencesPage({
            title: t(lang, 'prefs.behaviour'),
            icon_name: 'preferences-system-symbolic',
        });
        const menu = new Adw.PreferencesPage({
            title: t(lang, 'prefs.menu'),
            icon_name: 'view-app-grid-symbolic',
        });
        const about = new Adw.PreferencesPage({
            title: t(lang, 'prefs.about'),
            icon_name: 'help-about-symbolic',
        });

        this._buildAppearance(appearance, lang);
        this._buildBehaviour(behaviour, lang);
        this._buildMenu(menu, lang);
        this._buildAbout(about, lang);

        window.add(appearance);
        window.add(behaviour);
        window.add(menu);
        window.add(about);
    }

    _buildAppearance(page, lang) {
        const layout = new Adw.PreferencesGroup({
            title: t(lang, 'prefs.appearance'),
            description: t(lang, 'prefs.description'),
        });
        page.add(layout);

        this._combo(layout, 'bar-mode', t(lang, 'prefs.barMode'), null, [
            ['floating', t(lang, 'prefs.barMode.floating')],
            ['full', t(lang, 'prefs.barMode.full')],
        ]);

        this._combo(layout, 'bar-position', t(lang, 'prefs.position'), null, [
            ['bottom', t(lang, 'prefs.position.bottom')],
            ['top', t(lang, 'prefs.position.top')],
            ['left', t(lang, 'prefs.position.left')],
            ['right', t(lang, 'prefs.position.right')],
        ]);

        this._combo(layout, 'bar-alignment', t(lang, 'prefs.alignment'), null, [
            ['center', t(lang, 'prefs.alignment.center')],
            ['start', t(lang, 'prefs.alignment.start')],
        ]);

        const colors = new Adw.PreferencesGroup({ title: t(lang, 'prefs.background') });
        page.add(colors);

        this._combo(colors, 'background-style', t(lang, 'prefs.background'), null, [
            ['pad2ps', t(lang, 'prefs.background.pad2ps')],
            ['solid', t(lang, 'prefs.background.solid')],
            ['gradient', t(lang, 'prefs.background.gradient')],
        ]);

        this._color(colors, 'background-color', t(lang, 'prefs.backgroundColor'));
        this._color(colors, 'accent-color', t(lang, 'prefs.accentColor'));

        const geometry = new Adw.PreferencesGroup({ title: t(lang, 'prefs.iconSize') });
        page.add(geometry);

        this._spin(geometry, 'opacity', t(lang, 'prefs.opacity'), { lower: 0.3, upper: 1, step: 0.05, digits: 2 });
        this._spin(geometry, 'corner-radius', t(lang, 'prefs.radius'), { lower: 0, upper: 40, step: 1 });
        this._spin(geometry, 'icon-size', t(lang, 'prefs.iconSize'), { lower: 20, upper: 64, step: 2 });
        this._spin(geometry, 'spacing', t(lang, 'prefs.spacing'), { lower: 0, upper: 20, step: 1 });
        this._spin(geometry, 'margin', t(lang, 'prefs.margin'), { lower: 0, upper: 64, step: 1 });
    }

    _buildBehaviour(page, lang) {
        const behaviour = new Adw.PreferencesGroup({ title: t(lang, 'prefs.behaviour') });
        page.add(behaviour);

        this._switch(behaviour, 'intellihide', t(lang, 'prefs.intellihide'), t(lang, 'prefs.intellihideDesc'));
        this._switch(behaviour, 'group-windows', t(lang, 'prefs.groupWindows'));
        this._switch(behaviour, 'show-window-previews', t(lang, 'prefs.previews'));
        this._switch(behaviour, 'circularize-icons', t(lang, 'prefs.circularize'), t(lang, 'prefs.circularizeDesc'));

        const bar = new Adw.PreferencesGroup({ title: t(lang, 'prefs.barMode.full') });
        page.add(bar);

        this._switch(bar, 'show-clock', t(lang, 'prefs.showClock'));
        this._switch(bar, 'show-quick-settings', t(lang, 'prefs.showQuick'));
        this._switch(bar, 'show-separator', t(lang, 'prefs.showSeparator'));

        const monitors = new Adw.PreferencesGroup({
            title: t(lang, 'prefs.monitors'),
            description: t(lang, 'prefs.monitorsDesc'),
        });
        page.add(monitors);

        this._combo(monitors, 'monitor-mode', t(lang, 'prefs.monitorMode'), t(lang, 'prefs.monitor.hint'), [
            ['primary', t(lang, 'prefs.monitorMode.primary')],
            ['specific', t(lang, 'prefs.monitorMode.specific')],
            ['all', t(lang, 'prefs.monitorMode.all')],
        ]);
        this._monitorCombo(monitors, lang);

        const panel = new Adw.PreferencesGroup({ title: t(lang, 'prefs.panelButton') });
        page.add(panel);

        this._switch(panel, 'panel-button', t(lang, 'prefs.panelButton'));
        this._combo(panel, 'panel-icon-style', t(lang, 'prefs.panelIcon'), null, [
            ['color', t(lang, 'prefs.panelIcon.color')],
            ['symbolic', t(lang, 'prefs.panelIcon.symbolic')],
        ]);
    }

    _buildMenu(page, lang) {
        const presets = new Adw.PreferencesGroup({ title: t(lang, 'prefs.menu') });
        page.add(presets);

        this._combo(presets, 'menu-preset', t(lang, 'prefs.preset'), null, [
            ['gnome', t(lang, 'prefs.preset.gnome')],
            ['windows11', t(lang, 'prefs.preset.windows11')],
            ['windows10', t(lang, 'prefs.preset.windows10')],
            ['windows7', t(lang, 'prefs.preset.windows7')],
        ]);

        const language = new Adw.PreferencesGroup({ title: t(lang, 'prefs.language') });
        page.add(language);

        this._combo(language, 'language', t(lang, 'prefs.language'), t(lang, 'prefs.languageHint'), [
            ['system', t(lang, 'prefs.language.system')],
            ['pt', t(lang, 'prefs.language.pt')],
            ['en', t(lang, 'prefs.language.en')],
        ]);
    }

    _buildAbout(page, lang) {
        const about = new Adw.PreferencesGroup({ title: t(lang, 'prefs.about') });
        page.add(about);

        about.add(new Adw.ActionRow({
            title: 'Pad2PS Dock',
            subtitle: t(lang, 'prefs.aboutText'),
        }));

        about.add(new Adw.ActionRow({
            title: t(lang, 'prefs.version'),
            subtitle: this.metadata['version-name'] ?? '1.0.2',
        }));

        about.add(this._linkRow(t(lang, 'prefs.openPortal'), 'https://pad2ps.com.br'));
        about.add(this._linkRow(t(lang, 'prefs.openRepo'), 'https://github.com/RbtSwift/Pad2PS-Dock'));
        about.add(this._linkRow('Discord', 'https://discord.gg/TWfKNvGkcj'));
    }

    _linkRow(title, uri) {
        const row = new Adw.ActionRow({ title, activatable: true });
        row.add_suffix(new Gtk.Image({ icon_name: 'adw-external-link-symbolic' }));
        row.connect('activated', () => {
            try {
                Gio.AppInfo.launch_default_for_uri(uri, null);
            } catch {
                // Ignore unopened links
            }
        });
        return row;
    }

    _combo(group, key, title, subtitle, options) {
        const row = new Adw.ComboRow({
            title,
            subtitle: subtitle ?? null,
            model: Gtk.StringList.new(options.map(([, label]) => label)),
        });

        const current = this._settings.get_string(key);
        const index = Math.max(0, options.findIndex(([value]) => value === current));
        row.selected = index;

        row.connect('notify::selected', () => {
            const selected = options[row.selected];
            if (selected)
                this._settings.set_string(key, selected[0]);
        });

        group.add(row);
        return row;
    }

    /**
     * Lists the connected monitors as reported by GDK, so the specific-monitor
     * mode uses the same indexes the Shell hands to the extension.
     */
    _monitorCombo(group, lang) {
        const row = new Adw.ComboRow({ title: t(lang, 'prefs.monitor') });
        const display = Gdk.Display.get_default();

        const rebuild = () => {
            const labels = [];
            try {
                const monitors = display?.get_monitors?.();
                if (monitors) {
                    for (let index = 0; index < monitors.get_n_items(); index++) {
                        const monitor = monitors.get_item(index);
                        const geometry = monitor.get_geometry();
                        const primary = monitor.is_primary?.() ? ` ${t(lang, 'prefs.monitor.primary')}` : '';
                        labels.push(`Monitor ${index + 1} · ${geometry.width}×${geometry.height}${primary}`);
                    }
                }
            } catch {
                // Fall through to the single-monitor label
            }

            if (!labels.length)
                labels.push('Monitor 1');

            row.model = Gtk.StringList.new(labels);
            const saved = this._settings.get_int('monitor-index');
            row.selected = Math.min(Math.max(saved, 0), labels.length - 1);
        };

        rebuild();
        row.connect('notify::selected', () => this._settings.set_int('monitor-index', row.selected));
        try {
            display?.connect('monitors-changed', () => rebuild());
        } catch {
            // Older GDK releases may not expose the signal
        }

        group.add(row);
        return row;
    }

    _switch(group, key, title, subtitle = null) {
        const row = new Adw.SwitchRow({ title, subtitle });
        row.active = this._settings.get_boolean(key);
        row.connect('notify::active', () => this._settings.set_boolean(key, row.active));
        group.add(row);
        return row;
    }

    _spin(group, key, title, { lower, upper, step = 1, digits = 0 }) {
        const isDouble = digits > 0;
        const adjustment = new Gtk.Adjustment({
            lower,
            upper,
            step_increment: step,
            page_increment: step * 5,
        });
        const row = new Adw.SpinRow({
            title,
            adjustment,
            digits,
        });
        row.value = isDouble ? this._settings.get_double(key) : this._settings.get_int(key);
        row.connect('notify::value', () => {
            if (isDouble)
                this._settings.set_double(key, row.value);
            else
                this._settings.set_int(key, Math.round(row.value));
        });
        group.add(row);
        return row;
    }

    _color(group, key, title) {
        const dialog = new Gtk.ColorDialog({ with_alpha: false });
        const button = new Gtk.ColorDialogButton({ dialog });
        button.rgba = hexToRgba(this._settings.get_string(key));

        const row = new Adw.ActionRow({ title });
        row.add_suffix(button);
        row.activatable_widget = button;

        button.connect('notify::rgba', () => {
            this._settings.set_string(key, normalizeHex(rgbaToHex(button.rgba), '#121218'));
        });

        group.add(row);
        return row;
    }
}
