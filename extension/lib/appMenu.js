import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import { resolveLanguage, t } from './i18n.js';
import { box as createBox } from './layout.js';
import { launchTerminal, openSettings, openUri, powerAction } from './power.js';
import { Popup, monitorForActor } from './popup.js';
import { appRow, appTile, avatar, divider, iconButton, metroTile, scrollArea, sectionLabel } from './widgets.js';

const FOLDER_DEFINITIONS = [
    { key: 'games', match: ['Game'], icon: 'applications-games-symbolic' },
    { key: 'internet', match: ['Network'], icon: 'network-workgroup-symbolic' },
    { key: 'media', match: ['AudioVideo'], icon: 'applications-multimedia-symbolic' },
    { key: 'graphics', match: ['Graphics'], icon: 'applications-graphics-symbolic' },
    { key: 'office', match: ['Office'], icon: 'x-office-document-symbolic' },
    { key: 'development', match: ['Development'], icon: 'applications-engineering-symbolic' },
    { key: 'system', match: ['System', 'Settings'], icon: 'applications-system-symbolic' },
    { key: 'utilities', match: ['Utility'], icon: 'applications-utilities-symbolic' },
];

const POWER_ACTIONS = [
    ['lock', 'system-lock-screen-symbolic'],
    ['logout', 'system-log-out-symbolic'],
    ['suspend', 'system-suspend-symbolic'],
    ['restart', 'system-reboot-symbolic'],
    ['shutdown', 'system-shutdown-symbolic'],
];

// Category pills of the GNOME/iOS drawer, in the order defined by the design.
const CATEGORY_PILLS = [
    { key: null, label: 'menu.allFolders' },
    { key: 'games', label: 'folder.games' },
    { key: 'internet', label: 'folder.internet' },
    { key: 'media', label: 'folder.media' },
    { key: 'office', label: 'folder.office' },
    { key: 'system', label: 'folder.system' },
];

const GNOME_COLUMNS = 6;
const GNOME_ROWS_PER_PAGE = 4;
const WIN11_COLUMNS = 6;
const WIN11_PINNED_ROWS = 3;
const WIN11_RECOMMENDED = 6;

// Menu geometry per preset, in CSS pixels. Every value is clamped against the
// monitor of the clicked button, so the surface keeps a real width instead of
// collapsing when its scroll views report a near-zero preferred width.
const PRESET_SIZES = {
    windows7: { width: 740, height: 520, minWidth: 640 },
    windows10: { width: 840, height: 540, minWidth: 700 },
    windows11: { width: 660, height: 640, minWidth: 580 },
    gnome: { width: 820, height: 620, minWidth: 620 },
};

function listApplications() {
    const appSystem = Shell.AppSystem.get_default();
    const seen = new Set();
    const apps = [];

    for (const info of Gio.AppInfo.get_all()) {
        if (!info.should_show())
            continue;
        const id = info.get_id();
        if (!id || seen.has(id))
            continue;
        const app = appSystem.lookup_app(id);
        if (!app)
            continue;
        seen.add(id);
        apps.push(app);
    }

    apps.sort((a, b) => a.get_name().localeCompare(b.get_name()));
    return apps;
}

function specialDir(directory) {
    try {
        const path = GLib.get_user_special_dir(directory);
        if (path)
            return Gio.File.new_for_path(path);
    } catch {
        // Fall back to the home directory
    }
    return Gio.File.new_for_path(GLib.get_home_dir());
}

function launchExtensions() {
    for (const command of ['gnome-extensions-app', 'gnome-extensions-app --preferences']) {
        try {
            GLib.spawn_command_line_async(command);
            return;
        } catch {
            // Try the next launcher
        }
    }
}

export class AppMenu {
    constructor(extension, settings, icons) {
        this._extension = extension;
        this._settings = settings;
        this._icons = icons;
        this._appSystem = Shell.AppSystem.get_default();
        this._popup = new Popup({
            styleClass: 'pad2ps-dock-menu',
            onClose: () => this._onPopupClosed(),
        });
        this._powerPopup = null;
        this._anchor = null;
        this._openOptions = {};
        this._rows = [];
        this._searchEntries = [];
        this._emptyLabel = null;
        this._dots = null;
        this._page = 0;
        this._query = '';
        this._folder = null;
        this._windows7All = false;
        this._lang = 'pt';
        this._toggling = false;
    }

    get isOpen() {
        return this._popup.isOpen;
    }

    toggle(anchor, options = {}) {
        // Guard against duplicated menus from rapid double clicks: the popup is
        // closed before a new one is built, never opened twice.
        if (this._toggling)
            return;

        this._toggling = true;
        try {
            if (this.isOpen)
                this.close();
            else
                this.open(anchor, options);
        } finally {
            this._toggling = false;
        }
    }

    open(anchor, options = {}) {
        if (this.isOpen)
            this.close();

        this._anchor = anchor;
        this._openOptions = options;
        this._lang = resolveLanguage(this._settings);
        this._page = 0;
        this._query = '';
        this._folder = null;
        this._windows7All = false;
        this._rebuild();

        const preset = this._settings.get_string('menu-preset');
        const size = this._menuSize(preset, anchor);
        this._popup.open(anchor, { ...options, ...size });
    }

    /**
     * Preset size limited to 90% of the width and 85% of the height of the
     * monitor that owns the anchor button.
     */
    _menuSize(preset, anchor) {
        const base = PRESET_SIZES[preset] ?? PRESET_SIZES.gnome;
        const monitor = monitorForActor(anchor) ??
            Main.layoutManager.primaryMonitor ??
            Main.layoutManager.currentMonitor ??
            null;
        const monitorWidth = monitor?.width ?? 1366;
        const monitorHeight = monitor?.height ?? 768;
        const width = Math.max(420, Math.min(base.width, Math.round(monitorWidth * 0.9)));
        const height = Math.max(320, Math.min(base.height, Math.round(monitorHeight * 0.85)));
        return { width, height, minWidth: Math.min(base.minWidth, width) };
    }

    close() {
        this._popup.close();
    }

    destroy() {
        this._powerPopup?.destroy();
        this._powerPopup = null;
        this._popup.destroy();
    }

    _onPopupClosed() {
        this._rows = [];
        this._searchEntries = [];
        this._emptyLabel = null;
        this._dots = null;
        this._anchor = null;
    }

    _rebuild() {
        // Drop references to actors destroyed by setContent() before rebuilding.
        this._rows = [];
        this._searchEntries = [];
        this._emptyLabel = null;
        this._dots = null;

        const preset = this._settings.get_string('menu-preset');
        let actor;
        if (preset === 'windows7')
            actor = this._buildWindows7();
        else if (preset === 'windows10')
            actor = this._buildWindows10();
        else if (preset === 'windows11')
            actor = this._buildWindows11();
        else
            actor = this._buildGnome();

        this._popup.setContent(actor);
    }

    // ---------------------------------------------------------------- shared

    _label(key, styleClass) {
        return sectionLabel(t(this._lang, key), styleClass);
    }

    _userName() {
        try {
            return GLib.get_real_name() || GLib.get_user_name();
        } catch {
            return GLib.get_user_name();
        }
    }

    _favorites() {
        const ids = [];
        try {
            const shellSettings = new Gio.Settings({ schema_id: 'org.gnome.shell' });
            ids.push(...shellSettings.get_strv('favorite-apps'));
        } catch {
            // Ignore settings failures
        }

        const apps = [];
        for (const id of ids) {
            const app = this._appSystem.lookup_app(id);
            if (app && !apps.includes(app))
                apps.push(app);
        }
        return apps;
    }

    _running() {
        return this._appSystem.get_running().slice().sort((a, b) => a.get_name().localeCompare(b.get_name()));
    }

    _searchEntry({ pill = false, height = 36, iconSide = 'primary', style = null } = {}) {
        const entry = new St.Entry({
            style_class: pill ? 'pad2ps-dock-search pad2ps-dock-search-pill' : 'pad2ps-dock-search',
            hint_text: t(this._lang, 'menu.search'),
            can_focus: true,
            x_expand: true,
        });
        entry.style = `height: ${height}px;`;

        try {
            const icon = new St.Icon({
                icon_name: 'system-search-symbolic',
                icon_size: 14,
                style_class: 'pad2ps-dock-search-icon',
            });
            if (iconSide === 'secondary')
                entry.set_secondary_icon(icon);
            else
                entry.set_primary_icon(icon);
        } catch {
            // Search icons are optional
        }

        if (style)
            entry.style = `${entry.style} ${style}`;

        entry.clutter_text.connect('text-changed', () => this._applyFilter(entry.get_text()));
        this._searchEntries.push(entry);
        return entry;
    }

    _registerRow(actor, apps, buttons, page = null) {
        this._rows.push({ actor, apps, buttons, page });
    }

    _applyFilter(text) {
        this._query = (text ?? '').trim().toLowerCase();
        let visible = 0;

        for (const row of this._rows) {
            const matching = row.apps.filter((app) =>
                !this._query || app.get_name().toLowerCase().includes(this._query));

            for (const entry of row.buttons)
                entry.button.visible = matching.includes(entry.app);

            const onPage = this._query || row.page === null || row.page === this._page;
            row.actor.visible = matching.length > 0 && onPage;
            if (row.actor.visible)
                visible += matching.length || 1;
        }

        if (this._emptyLabel)
            this._emptyLabel.visible = this._query.length > 0 && visible === 0;

        this._updateDots();
    }

    _updateDots() {
        if (!this._dots)
            return;

        this._dots.destroy_all_children();
        const total = this._pageCount();
        this._dots.visible = this._query.length === 0;

        for (let index = 0; index < total; index++) {
            const active = index === this._page;
            const dot = new St.Button({
                style_class: active ? 'pad2ps-dock-dot pad2ps-dock-dot-active' : 'pad2ps-dock-dot',
                can_focus: true,
            });
            dot.set_size(active ? 22 : 8, 8);
            dot.connect('clicked', () => {
                this._page = index;
                for (const entry of this._searchEntries)
                    entry.text = '';
                this._query = '';
                this._applyFilter('');
            });
            this._dots.add_child(dot);
        }
    }

    _pageCount() {
        let pages = 0;
        for (const row of this._rows) {
            if (row.page !== null)
                pages = Math.max(pages, row.page + 1);
        }
        return Math.max(1, pages);
    }

    _launch(app) {
        this.close();
        Main.overview.hide();
        try {
            const appInfo = app.get_app_info();
            const supportsNewWindow = appInfo?.supports_uris?.() !== false;
            if (app.state === Shell.AppState.STOPPED || !app.get_windows().length)
                app.open_new_window(-1);
            else if (supportsNewWindow)
                app.open_new_window(-1);
            else
                app.activate();
        } catch (error) {
            logError(error, 'Pad2PS Dock: could not launch application');
        }
    }

    _appRow(app, { size = 24, subtitle = null, styleClass = 'pad2ps-dock-row-button' } = {}) {
        const button = appRow(app, this._icons, { size, subtitle, styleClass });
        button.connect('clicked', () => this._launch(app));
        return button;
    }

    _appTile(app, { size = 44, width = 96, height = 80 } = {}) {
        const button = appTile(app, this._icons, { size, width, height });
        button.connect('clicked', () => this._launch(app));
        return button;
    }

    _metroTile(app, { size = 32, width = 96, height = 96, accent = false } = {}) {
        const button = metroTile(app, this._icons, { size, width, height, accent });
        button.connect('clicked', () => this._launch(app));
        return button;
    }

    /** Builds a row whose click runs the callback without closing the menu. */
    _actionRow(iconName, label, callback, styleClass = 'pad2ps-dock-row-button') {
        const boxLayout = createBox({ vertical: false, style_class: 'pad2ps-dock-link-row-box' });
        boxLayout.add_child(new St.Icon({ icon_name: iconName, icon_size: 16, style_class: 'pad2ps-dock-link-icon' }));
        boxLayout.add_child(new St.Label({
            text: label,
            style_class: 'pad2ps-dock-link-label',
            x_expand: true,
            x_align: Clutter.ActorAlign.START,
        }));
        const button = new St.Button({
            style_class: styleClass,
            can_focus: true,
            track_hover: true,
            x_expand: true,
            child: boxLayout,
        });
        button.accessible_name = label;
        button.connect('clicked', callback);
        return button;
    }

    _linkRow(iconName, label, callback, styleClass = 'pad2ps-dock-row-button') {
        return this._actionRow(iconName, label, () => {
            this.close();
            callback();
        }, styleClass);
    }

    _places() {
        return [
            ['place.home', GLib.UserDirectory.DIRECTORY_DOCUMENTS, 'user-home-symbolic', GLib.get_home_dir()],
            ['place.documents', GLib.UserDirectory.DIRECTORY_DOCUMENTS, 'folder-documents-symbolic', null],
            ['place.downloads', GLib.UserDirectory.DIRECTORY_DOWNLOAD, 'folder-download-symbolic', null],
            ['place.pictures', GLib.UserDirectory.DIRECTORY_PICTURES, 'folder-pictures-symbolic', null],
            ['place.music', GLib.UserDirectory.DIRECTORY_MUSIC, 'folder-music-symbolic', null],
            ['place.videos', GLib.UserDirectory.DIRECTORY_VIDEOS, 'folder-videos-symbolic', null],
        ];
    }

    _placeRows() {
        const boxLayout = createBox({ vertical: true, style_class: 'pad2ps-dock-link-list' });
        for (const [key, directory, icon, explicitPath] of this._places()) {
            const file = explicitPath ? Gio.File.new_for_path(explicitPath) : specialDir(directory);
            boxLayout.add_child(this._linkRow(icon, t(this._lang, key), () => openUri(file.get_uri())));
        }
        return boxLayout;
    }

    _systemRows() {
        const boxLayout = createBox({ vertical: true, style_class: 'pad2ps-dock-link-list' });
        boxLayout.add_child(this._linkRow('applications-system-symbolic', t(this._lang, 'menu.settings'), () => openSettings()));
        boxLayout.add_child(this._linkRow('utilities-terminal-symbolic', t(this._lang, 'menu.terminal'), () => launchTerminal()));
        boxLayout.add_child(this._linkRow('preferences-other-symbolic', t(this._lang, 'menu.dockSettings'), () => this._extension.openPreferences()));
        boxLayout.add_child(this._linkRow('web-browser-symbolic', t(this._lang, 'menu.portal'), () => openUri('https://pad2ps.com.br')));
        return boxLayout;
    }

    _empty() {
        this._emptyLabel = new St.Label({
            text: t(this._lang, 'menu.noResults'),
            style_class: 'pad2ps-dock-empty',
            x_align: Clutter.ActorAlign.CENTER,
        });
        this._emptyLabel.visible = false;
        return this._emptyLabel;
    }

    _listBody(apps) {
        const list = createBox({ vertical: true, style_class: 'pad2ps-dock-list' });
        for (const app of apps) {
            const button = this._appRow(app, { size: 32 });
            list.add_child(button);
            this._registerRow(button, [app], [{ app, button }]);
        }
        return list;
    }

    _alphabeticalBody(apps, { page = null, size = 24 } = {}) {
        const container = createBox({ vertical: true, style_class: 'pad2ps-dock-alphabetical' });
        let currentLetter = '';
        let header = null;
        let headerApps = [];

        for (const app of apps) {
            const letter = (app.get_name().charAt(0) || '#').toLocaleUpperCase();
            if (letter !== currentLetter) {
                if (header)
                    this._registerRow(header, headerApps, []);
                currentLetter = letter;
                header = sectionLabel(letter, 'pad2ps-dock-letter');
                headerApps = [];
                container.add_child(header);
            }
            headerApps.push(app);

            const button = this._appRow(app, { size });
            container.add_child(button);
            this._registerRow(button, [app], [{ app, button }], page);
        }

        if (header)
            this._registerRow(header, headerApps, []);
        return container;
    }

    _showPowerMenu(anchor) {
        if (this._powerPopup?.isOpen) {
            this._powerPopup.close();
            this._powerPopup = null;
            return;
        }

        this._powerPopup?.destroy();
        const popup = new Popup({
            styleClass: 'pad2ps-dock-context',
            autoDestroy: true,
            onClose: () => {
                if (this._powerPopup === popup)
                    this._powerPopup = null;
            },
        });
        const content = createBox({ vertical: true, style_class: 'pad2ps-dock-context-content' });
        for (const [action, icon] of POWER_ACTIONS) {
            const label = t(this._lang, `power.${action}`);
            content.add_child(this._actionRow(icon, label, () => {
                popup.close();
                powerAction(action);
            }));
        }
        popup.setContent(content);
        popup.open(anchor, { side: 'right', gap: 6 });
        this._powerPopup = popup;
    }

    // -------------------------------------------------------------- presets

    /** Preset A — Windows 7: two classic columns. */
    _buildWindows7() {
        const all = listApplications();
        const favorites = this._favorites();
        const running = this._running();
        const pinned = (favorites.length ? favorites : all).slice(0, 8);
        const recent = [...running, ...all]
            .filter((app, index, list) => list.indexOf(app) === index && !pinned.includes(app))
            .slice(0, 7);

        const root = createBox({ vertical: false, style_class: 'pad2ps-dock-menu-panel pad2ps-dock-win7' });

        // -------- left: pinned/recent or the alphabetical tree, plus search
        const left = createBox({ vertical: true, x_expand: true, style_class: 'pad2ps-dock-win7-left' });
        const body = createBox({ vertical: true, style_class: 'pad2ps-dock-win7-body' });

        if (this._windows7All) {
            body.add_child(this._label('menu.allPrograms'));
            body.add_child(this._alphabeticalBody(all, { size: 28 }));
        } else {
            body.add_child(this._label('menu.pinned'));
            body.add_child(this._listBody(pinned));
            body.add_child(divider());
            body.add_child(this._label('menu.recent'));
            body.add_child(this._listBody(recent));
        }

        left.add_child(scrollArea(body));
        left.add_child(this._empty());

        const toggle = new St.Button({
            style_class: 'pad2ps-dock-win7-all',
            can_focus: true,
            track_hover: true,
            x_expand: true,
        });
        const toggleContent = createBox({ vertical: false, style_class: 'pad2ps-dock-win7-all-box' });
        toggleContent.add_child(new St.Label({
            text: t(this._lang, this._windows7All ? 'menu.back' : 'menu.allPrograms'),
            style_class: 'pad2ps-dock-win7-all-label',
            x_expand: true,
            x_align: Clutter.ActorAlign.START,
        }));
        toggleContent.add_child(new St.Icon({
            icon_name: this._windows7All ? 'go-previous-symbolic' : 'go-next-symbolic',
            icon_size: 12,
            style_class: 'pad2ps-dock-link-icon',
        }));
        toggle.child = toggleContent;
        toggle.connect('clicked', () => {
            this._windows7All = !this._windows7All;
            this._rebuild();
        });
        left.add_child(toggle);
        left.add_child(this._searchEntry({ height: 36, iconSide: 'secondary' }));

        // -------- right: account header, places, system links and power
        const right = createBox({ vertical: true, style_class: 'pad2ps-dock-win7-right' });

        const header = createBox({ vertical: false, style_class: 'pad2ps-dock-user-header' });
        header.add_child(avatar(36));
        const names = createBox({ vertical: true, x_expand: true, style_class: 'pad2ps-dock-user-text' });
        names.add_child(new St.Label({
            text: this._userName(),
            style_class: 'pad2ps-dock-user-name',
            x_align: Clutter.ActorAlign.START,
        }));
        names.add_child(new St.Label({
            text: t(this._lang, 'menu.localAccount'),
            style_class: 'pad2ps-dock-user-sub',
            x_align: Clutter.ActorAlign.START,
        }));
        header.add_child(names);
        header.add_child(new St.Icon({
            gicon: Gio.icon_new_for_string(`${this._extension.path}/icons/pad2ps-dock.svg`),
            icon_size: 22,
        }));
        right.add_child(header);
        right.add_child(divider());
        right.add_child(this._placeRows());
        right.add_child(divider());

        const system = createBox({ vertical: true, style_class: 'pad2ps-dock-link-list' });
        system.add_child(this._linkRow('applications-system-symbolic', t(this._lang, 'menu.settings'), () => openSettings()));
        system.add_child(this._linkRow('application-x-addon-symbolic', t(this._lang, 'menu.extensions'), () => launchExtensions()));
        system.add_child(this._linkRow('utilities-terminal-symbolic', t(this._lang, 'menu.terminal'), () => launchTerminal()));
        right.add_child(system);
        right.add_child(new St.Widget({ y_expand: true }));

        const split = createBox({ vertical: false, style_class: 'pad2ps-dock-split', x_expand: true });
        const actions = [
            ['shutdown', 'system-shutdown-symbolic'],
            ['lock', 'system-lock-screen-symbolic'],
            ['restart', 'system-reboot-symbolic'],
        ];
        actions.forEach(([action, icon], index) => {
            const inner = createBox({ vertical: false, style_class: 'pad2ps-dock-split-inner' });
            inner.add_child(new St.Icon({ icon_name: icon, icon_size: 13, style_class: 'pad2ps-dock-link-icon' }));
            inner.add_child(new St.Label({
                text: t(this._lang, `power.${action}`),
                style_class: 'pad2ps-dock-split-label',
            }));
            const classes = ['pad2ps-dock-split-button'];
            if (index === 0)
                classes.push('pad2ps-dock-split-button-first');
            if (index === actions.length - 1)
                classes.push('pad2ps-dock-split-button-last');
            const button = new St.Button({
                style_class: classes.join(' '),
                can_focus: true,
                track_hover: true,
                x_expand: true,
                child: inner,
            });
            button.accessible_name = t(this._lang, `power.${action}`);
            button.connect('clicked', () => {
                this.close();
                powerAction(action);
            });
            split.add_child(button);
        });
        right.add_child(split);

        root.add_child(left);
        root.add_child(right);
        return root;
    }

    /** Preset B — Windows 10: rail, alphabetical column and Metro tiles. */
    _buildWindows10() {
        const all = listApplications();
        const favorites = this._favorites();

        const root = createBox({ vertical: false, style_class: 'pad2ps-dock-menu-panel pad2ps-dock-win10' });

        // -------- rail: tiny symbolic actions anchored to the bottom
        const rail = createBox({ vertical: true, style_class: 'pad2ps-dock-win10-rail' });
        rail.add_child(new St.Widget({ y_expand: true }));

        const railButton = (iconName, label, callback) => {
            const button = new St.Button({
                style_class: 'pad2ps-dock-rail-button',
                can_focus: true,
                track_hover: true,
                child: new St.Icon({ icon_name: iconName, icon_size: 18 }),
            });
            button.accessible_name = label;
            button.connect('clicked', callback);
            return button;
        };

        rail.add_child(railButton('avatar-default-symbolic', t(this._lang, 'menu.dockSettings'), () => {
            this.close();
            this._extension.openPreferences();
        }));
        rail.add_child(railButton('folder-home-symbolic', t(this._lang, 'place.home'), () => {
            this.close();
            openUri(Gio.File.new_for_path(GLib.get_home_dir()).get_uri());
        }));
        rail.add_child(railButton('emblem-system-symbolic', t(this._lang, 'menu.settings'), () => {
            this.close();
            openSettings();
        }));
        const power = railButton('system-shutdown-symbolic', t(this._lang, 'menu.power'), () => {});
        power.connect('clicked', () => this._showPowerMenu(power));
        rail.add_child(power);

        // -------- center: search plus the alphabetical application list
        const center = createBox({ vertical: true, style_class: 'pad2ps-dock-win10-list' });
        center.add_child(this._searchEntry({ height: 34 }));
        center.add_child(scrollArea(this._alphabeticalBody(all)));
        center.add_child(this._empty());

        // -------- right: named sections of Metro tiles
        const tiles = createBox({ vertical: true, style_class: 'pad2ps-dock-win10-tiles' });

        const used = new Set();
        const take = (apps, limit) => apps
            .filter((app) => {
                if (!app || used.has(app))
                    return false;
                used.add(app);
                return true;
            })
            .slice(0, limit);
        const hasCategory = (app, names) => {
            try {
                const parts = (app.get_app_info()?.get_categories() ?? '').split(';');
                return names.some((entry) => parts.includes(entry));
            } catch {
                return false;
            }
        };

        const pad2psApps = all.filter((app) =>
            `${app.get_name()} ${app.get_id() ?? ''}`.toLowerCase().includes('pad2ps'));
        const sections = [
            ['menu.productive', take([...favorites, ...all.filter((app) =>
                hasCategory(app, ['Office', 'Development', 'Utility']))], 9)],
            ['menu.gamesMedia', take(all.filter((app) =>
                hasCategory(app, ['Game', 'AudioVideo', 'Player', 'Graphics'])), 8)],
            ['menu.pad2ps', take(pad2psApps, 4)],
        ].filter(([, apps]) => apps.length);

        for (const [key, apps] of sections)
            tiles.add_child(this._metroSection(key, apps));

        if (!sections.length)
            tiles.add_child(this._empty());

        tiles.style = 'padding: 16px 18px;';

        root.add_child(rail);
        root.add_child(center);
        root.add_child(scrollArea(tiles));
        return root;
    }

    /**
     * Metro rows of 512px: wide blocks are 200px (two cells) and medium blocks
     * 96px, so every row fills the tile area exactly.
     */
    _metroSection(titleKey, apps) {
        const section = createBox({ vertical: true, style_class: 'pad2ps-dock-metro-section' });
        section.add_child(this._label(titleKey, 'pad2ps-dock-metro-title'));

        const patterns = [[200, 96, 96, 96], [96, 96, 200, 96], [96, 96, 96, 96, 96]];
        let cursor = 0;
        let rowIndex = 0;

        while (cursor < apps.length) {
            const pattern = patterns[rowIndex % patterns.length];
            const rowApps = apps.slice(cursor, cursor + pattern.length);
            const row = createBox({ vertical: false, style_class: 'pad2ps-dock-metro-row' });
            const entries = [];

            rowApps.forEach((app, offset) => {
                const button = this._metroTile(app, {
                    size: 32,
                    width: pattern[offset] ?? 96,
                    height: 96,
                    accent: cursor === 0 && offset === 0,
                });
                row.add_child(button);
                entries.push({ app, button });
            });

            this._registerRow(row, rowApps, entries);
            section.add_child(row);
            cursor += rowApps.length;
            rowIndex += 1;
        }

        return section;
    }

    /** Preset C — Windows 11: search, pinned grid and recommendations. */
    _buildWindows11() {
        const all = listApplications();
        const favorites = this._favorites();
        const pinned = [...favorites, ...all.filter((app) => !favorites.includes(app))]
            .slice(0, WIN11_COLUMNS * WIN11_PINNED_ROWS);
        const running = this._running();
        const recommended = [...running, ...all]
            .filter((app, index, list) => list.indexOf(app) === index && !pinned.includes(app))
            .slice(0, WIN11_RECOMMENDED);

        const root = createBox({ vertical: true, style_class: 'pad2ps-dock-menu-panel pad2ps-dock-win11' });

        const search = this._searchEntry({ pill: true, height: 40 });
        search.x_expand = true;
        search.style = `${search.style} margin: 18px 22px 8px 22px;`;
        root.add_child(search);

        const header = createBox({ vertical: false, style_class: 'pad2ps-dock-section-header' });
        header.add_child(new St.Label({
            text: t(this._lang, 'menu.pinned'),
            style_class: 'pad2ps-dock-section-title',
            x_expand: true,
            x_align: Clutter.ActorAlign.START,
        }));
        const allApps = new St.Button({
            style_class: 'pad2ps-dock-compact-button',
            can_focus: true,
            track_hover: true,
        });
        const allAppsContent = createBox({ vertical: false, style_class: 'pad2ps-dock-compact-box' });
        allAppsContent.add_child(new St.Label({
            text: t(this._lang, 'menu.allAppsShort'),
            style_class: 'pad2ps-dock-compact-label',
        }));
        allAppsContent.add_child(new St.Icon({ icon_name: 'go-next-symbolic', icon_size: 12 }));
        allApps.child = allAppsContent;
        allApps.connect('clicked', () => {
            this.close();
            Main.overview.show();
            try {
                Main.overview.showApps();
            } catch {
                // Older shells only expose the activities overview
            }
        });
        header.add_child(allApps);
        root.add_child(header);

        const gridBox = createBox({ vertical: true, style_class: 'pad2ps-dock-win11-grid' });
        for (let index = 0; index < pinned.length; index += WIN11_COLUMNS) {
            const rowApps = pinned.slice(index, index + WIN11_COLUMNS);
            const row = createBox({ vertical: false, style_class: 'pad2ps-dock-win11-row' });
            const entries = rowApps.map((app) => {
                const button = this._appTile(app, { size: 44, width: 92, height: 78 });
                row.add_child(button);
                return { app, button };
            });
            this._registerRow(row, rowApps, entries);
            gridBox.add_child(row);
        }
        root.add_child(gridBox);
        root.add_child(this._empty());

        const recHeader = createBox({ vertical: false, style_class: 'pad2ps-dock-section-header pad2ps-dock-recommended-header' });
        recHeader.add_child(new St.Label({
            text: t(this._lang, 'menu.recommended'),
            style_class: 'pad2ps-dock-section-title',
            x_expand: true,
            x_align: Clutter.ActorAlign.START,
        }));
        root.add_child(recHeader);

        const recBox = createBox({ vertical: true, style_class: 'pad2ps-dock-win11-recommended' });
        for (let index = 0; index < recommended.length; index += 2) {
            const rowApps = recommended.slice(index, index + 2);
            const row = createBox({ vertical: false, style_class: 'pad2ps-dock-recommended-row' });
            const entries = rowApps.map((app) => {
                const button = this._appRow(app, {
                    size: 32,
                    subtitle: t(this._lang, 'menu.openedRecently'),
                    styleClass: 'pad2ps-dock-recommended-item',
                });
                row.add_child(button);
                return { app, button };
            });
            this._registerRow(row, rowApps, entries);
            recBox.add_child(row);
        }
        root.add_child(recBox);
        root.add_child(new St.Widget({ y_expand: true }));

        const footer = createBox({ vertical: false, style_class: 'pad2ps-dock-win11-footer' });
        footer.add_child(avatar(28));
        footer.add_child(new St.Label({
            text: this._userName(),
            style_class: 'pad2ps-dock-footer-name',
            x_expand: true,
            x_align: Clutter.ActorAlign.START,
        }));
        const power = iconButton({
            iconName: 'system-shutdown-symbolic',
            size: 16,
            styleClass: 'pad2ps-dock-footer-power',
        });
        power.accessible_name = t(this._lang, 'power.shutdown');
        power.connect('clicked', () => this._showPowerMenu(power));
        footer.add_child(power);
        root.add_child(footer);

        return root;
    }

    /** Preset D — GNOME/iOS: airy paginated drawer with category pills. */
    _buildGnome() {
        const all = listApplications();
        const folders = this._folderList(all);
        const apps = this._folder ? (folders.get(this._folder) ?? []) : all;

        const root = createBox({ vertical: true, style_class: 'pad2ps-dock-menu-panel pad2ps-dock-gnome' });

        const searchRow = createBox({ vertical: false, style_class: 'pad2ps-dock-gnome-search-row' });
        searchRow.add_child(new St.Widget({ x_expand: true }));
        const search = this._searchEntry({ pill: true, height: 38 });
        search.set_size(360, 38);
        search.x_expand = false;
        searchRow.add_child(search);
        searchRow.add_child(new St.Widget({ x_expand: true }));
        root.add_child(searchRow);

        const pills = createBox({ vertical: false, style_class: 'pad2ps-dock-pills' });
        pills.add_child(new St.Widget({ x_expand: true }));
        for (const pill of CATEGORY_PILLS) {
            if (pill.key && !folders.get(pill.key)?.length)
                continue;
            const active = this._folder === pill.key;
            const label = new St.Label({
                text: t(this._lang, pill.label),
                style_class: 'pad2ps-dock-pill-label',
            });
            const button = new St.Button({
                style_class: active ? 'pad2ps-dock-pill pad2ps-dock-pill-active' : 'pad2ps-dock-pill',
                can_focus: true,
                track_hover: true,
                child: label,
            });
            button.accessible_name = label.text;
            button.connect('clicked', () => {
                this._folder = pill.key;
                this._page = 0;
                this._rebuild();
            });
            pills.add_child(button);
        }
        pills.add_child(new St.Widget({ x_expand: true }));
        root.add_child(pills);

        const container = createBox({ vertical: true, style_class: 'pad2ps-dock-app-grid' });
        for (let index = 0; index < apps.length; index += GNOME_COLUMNS) {
            const rowApps = apps.slice(index, index + GNOME_COLUMNS);
            const row = createBox({ vertical: false, style_class: 'pad2ps-dock-app-grid-row' });
            const entries = rowApps.map((app) => {
                const button = this._appTile(app, { size: 52, width: 106, height: 104 });
                row.add_child(button);
                return { app, button };
            });
            const page = Math.floor(index / GNOME_COLUMNS / GNOME_ROWS_PER_PAGE);
            this._registerRow(row, rowApps, entries, page);
            container.add_child(row);
        }

        container.style = 'padding: 4px 24px;';
        const view = scrollArea(container);
        view.y_expand = true;
        root.add_child(view);
        root.add_child(this._empty());

        const footer = createBox({ vertical: false, style_class: 'pad2ps-dock-gnome-footer' });
        footer.add_child(new St.Widget({ x_expand: true }));
        this._dots = createBox({ vertical: false, style_class: 'pad2ps-dock-dots' });
        footer.add_child(this._dots);
        footer.add_child(new St.Widget({ x_expand: true }));

        const settings = iconButton({
            iconName: 'emblem-system-symbolic',
            size: 16,
            styleClass: 'pad2ps-dock-footer-icon',
        });
        settings.accessible_name = t(this._lang, 'menu.dockSettings');
        settings.connect('clicked', () => {
            this.close();
            this._extension.openPreferences();
        });
        footer.add_child(settings);

        const lock = iconButton({
            iconName: 'system-lock-screen-symbolic',
            size: 16,
            styleClass: 'pad2ps-dock-footer-icon',
        });
        lock.accessible_name = t(this._lang, 'power.lock');
        lock.connect('clicked', () => {
            this.close();
            powerAction('lock');
        });
        footer.add_child(lock);
        root.add_child(footer);

        this._applyFilter('');
        return root;
    }

    _folderList(apps) {
        const folders = new Map();
        for (const folder of FOLDER_DEFINITIONS) {
            const matches = apps.filter((app) => {
                let categories = '';
                try {
                    categories = app.get_app_info()?.get_categories() ?? '';
                } catch {
                    categories = '';
                }
                const parts = categories.split(';');
                return folder.match.some((entry) => parts.includes(entry));
            });
            if (matches.length)
                folders.set(folder.key, matches);
        }
        return folders;
    }
}
