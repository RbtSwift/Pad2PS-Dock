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
import { appRow, appTile, divider, grid, iconButton, scrollArea, sectionLabel } from './widgets.js';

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

const GNOME_PAGE_ROWS = 4;

// Menu geometry per preset, in CSS pixels. Every value is clamped against the
// monitor of the clicked button, so the surface keeps a real width instead of
// collapsing when its scroll views report a near-zero preferred width.
const PRESET_SIZES = {
    windows7: { width: 760, height: 540, minWidth: 640 },
    windows10: { width: 860, height: 560, minWidth: 660 },
    windows11: { width: 760, height: 660, minWidth: 600 },
    gnome: { width: 780, height: 660, minWidth: 600 },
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
        this._anchor = null;
        this._openOptions = {};
        this._rows = [];
        this._searchEntries = [];
        this._emptyLabel = null;
        this._pageBar = null;
        this._pagesLabel = null;
        this._page = 0;
        this._query = '';
        this._folder = null;
        this._gnomeGrid = null;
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
        this._popup.destroy();
    }

    _onPopupClosed() {
        this._rows = [];
        this._searchEntries = [];
        this._emptyLabel = null;
        this._pageBar = null;
        this._pagesLabel = null;
        this._gnomeGrid = null;
        this._anchor = null;
    }

    _rebuild() {
        // Drop references to actors destroyed by setContent() before rebuilding.
        this._rows = [];
        this._searchEntries = [];
        this._emptyLabel = null;
        this._pageBar = null;
        this._pagesLabel = null;
        this._query = '';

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

    _searchEntry() {
        const entry = new St.Entry({
            style_class: 'pad2ps-dock-search',
            hint_text: t(this._lang, 'menu.search'),
            can_focus: true,
            x_expand: true,
        });

        try {
            entry.set_primary_icon(new St.Icon({
                icon_name: 'system-search-symbolic',
                icon_size: 16,
                style_class: 'pad2ps-dock-search-icon',
            }));
        } catch {
            // Primary icons are optional
        }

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
                visible += matching.length;
        }

        if (this._emptyLabel)
            this._emptyLabel.visible = this._query.length > 0 && visible === 0;

        if (this._pageBar)
            this._pageBar.visible = this._query.length === 0;

        this._updatePageBar();
    }

    _updatePageBar() {
        if (!this._pageBar)
            return;

        this._pageBar.destroy_all_children();
        const total = this._pageCount();
        for (let index = 0; index < total; index++) {
            const dot = new St.Button({
                style_class: 'pad2ps-dock-page-dot',
                can_focus: true,
            });
            dot.set_size(index === this._page ? 18 : 8, 8);
            if (index === this._page)
                dot.add_style_class_name('pad2ps-dock-page-dot-active');
            dot.connect('clicked', () => {
                this._page = index;
                this._query = '';
                GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
                    this._applyFilter('');
                    return GLib.SOURCE_REMOVE;
                });
            });
            this._pageBar.add_child(dot);
        }

        if (this._pagesLabel) {
            this._pagesLabel.text = `${t(this._lang, 'menu.page')} ${this._page + 1}/${Math.max(1, total)}`;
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

    _goToPage(delta) {
        const total = this._pageCount();
        this._page = (this._page + delta + total) % total;
        this._query = '';
        for (const entry of this._searchEntries)
            entry.text = '';
        this._applyFilter('');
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

    _appButton(app, options = {}) {
        const button = options.tile
            ? appTile(app, this._icons, options)
            : appRow(app, this._icons, options);
        button.connect('clicked', () => this._launch(app));
        return button;
    }

    _linkRow(iconName, label, callback, styleClass = 'pad2ps-dock-row-button') {
        const box = createBox({ vertical: false, style_class: 'pad2ps-dock-link-row-box' });
        box.add_child(new St.Icon({ icon_name: iconName, icon_size: 16, style_class: 'pad2ps-dock-link-icon' }));
        box.add_child(new St.Label({ text: label, style_class: 'pad2ps-dock-link-label', x_expand: true, x_align: Clutter.ActorAlign.START }));
        const button = new St.Button({
            style_class: styleClass,
            can_focus: true,
            track_hover: true,
            x_expand: true,
            child: box,
        });
        button.accessible_name = label;
        button.connect('clicked', () => {
            this.close();
            callback();
        });
        return button;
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
        const box = createBox({ vertical: true, style_class: 'pad2ps-dock-link-list' });
        for (const [key, directory, icon, explicitPath] of this._places()) {
            const file = explicitPath ? Gio.File.new_for_path(explicitPath) : specialDir(directory);
            box.add_child(this._linkRow(icon, t(this._lang, key), () => openUri(file.get_uri())));
        }
        return box;
    }

    _systemRows() {
        const box = createBox({ vertical: true, style_class: 'pad2ps-dock-link-list' });
        box.add_child(this._linkRow('applications-system-symbolic', t(this._lang, 'menu.settings'), () => openSettings()));
        box.add_child(this._linkRow('utilities-terminal-symbolic', t(this._lang, 'menu.terminal'), () => launchTerminal()));
        box.add_child(this._linkRow('preferences-other-symbolic', t(this._lang, 'menu.dockSettings'), () => this._extension.openPreferences()));
        box.add_child(this._linkRow('web-browser-symbolic', t(this._lang, 'menu.portal'), () => openUri('https://pad2ps.com.br')));
        return box;
    }

    _powerRow() {
        const box = createBox({ vertical: false, style_class: 'pad2ps-dock-power' });
        for (const [action, icon] of POWER_ACTIONS) {
            const button = iconButton({
                iconName: icon,
                size: 16,
                styleClass: 'pad2ps-dock-power-button',
            });
            button.accessible_name = t(this._lang, `power.${action}`);
            button.connect('clicked', () => {
                this.close();
                powerAction(action);
            });
            box.add_child(button);
        }
        return box;
    }

    _header(title) {
        const box = createBox({ vertical: false, style_class: 'pad2ps-dock-menu-header' });
        box.add_child(new St.Icon({
            gicon: Gio.icon_new_for_string(`${this._extension.path}/icons/pad2ps-dock.svg`),
            icon_size: 22,
        }));
        box.add_child(new St.Label({ text: title, style_class: 'pad2ps-dock-menu-title', x_expand: true, x_align: Clutter.ActorAlign.START }));
        return box;
    }

    _empty() {
        this._emptyLabel = new St.Label({
            text: t(this._lang, 'menu.noResults'),
            style_class: 'pad2ps-dock-empty',
        });
        this._emptyLabel.visible = false;
        return this._emptyLabel;
    }

    _listBody(apps) {
        const list = createBox({ vertical: true, style_class: 'pad2ps-dock-list' });
        for (const app of apps) {
            const button = this._appButton(app, { size: 28 });
            list.add_child(button);
            this._registerRow(button, [app], [{ app, button }]);
        }
        return list;
    }

    _alphabeticalBody(apps, { page = null, columns = 1 } = {}) {
        const container = createBox({ vertical: true, style_class: 'pad2ps-dock-list' });
        let currentLetter = '';

        for (const app of apps) {
            const letter = app.get_name().charAt(0).toLocaleUpperCase();
            if (columns === 1 && letter !== currentLetter) {
                currentLetter = letter;
                const label = sectionLabel(letter, 'pad2ps-dock-letter');
                container.add_child(label);
                this._registerRow(label, [app], []);
            }
            const button = this._appButton(app, { size: 28 });
            container.add_child(button);
            this._registerRow(button, [app], [{ app, button }], page);
        }
        return container;
    }

    _tilesBody(apps, { columns = 3, size = 40, width = 104, height = 104, page = null } = {}) {
        const buttons = apps.map((app, index) => {
            const button = this._appButton(app, { tile: true, size, width, height });
            if (index % 3 === 1)
                button.add_style_class_name('pad2ps-dock-tile-accent');
            return button;
        });

        const container = grid(buttons, columns, { gap: 8 });
        const rows = container.get_children();
        rows.forEach((row, index) => {
            const rowApps = apps.slice(index * columns, index * columns + columns);
            const rowButtons = buttons
                .slice(index * columns, index * columns + columns)
                .map((button, offset) => ({ app: rowApps[offset], button }));
            this._registerRow(row, rowApps, rowButtons, page);
        });
        return container;
    }

    // -------------------------------------------------------------- presets

    _buildWindows7() {
        const apps = listApplications();
        const root = createBox({ vertical: false, style_class: 'pad2ps-dock-menu-panel pad2ps-dock-win7' });

        const mainColumn = createBox({ vertical: true, style_class: 'pad2ps-dock-column', x_expand: true });
        mainColumn.add_child(this._label('menu.allApps'));
        mainColumn.add_child(scrollArea(this._listBody(apps)));
        mainColumn.add_child(this._searchEntry());
        mainColumn.add_child(this._empty());

        const sideColumn = createBox({ vertical: true, style_class: 'pad2ps-dock-side pad2ps-dock-column' });
        sideColumn.add_child(this._label('menu.places'));
        sideColumn.add_child(this._placeRows());

        const systemLabel = this._label('menu.system');
        systemLabel.style = 'margin-top: 10px;';
        sideColumn.add_child(systemLabel);
        sideColumn.add_child(this._systemRows());
        sideColumn.add_child(new St.Widget({ y_expand: true }));
        sideColumn.add_child(divider());
        sideColumn.add_child(this._powerRow());

        root.add_child(mainColumn);
        root.add_child(divider({ vertical: true }));
        root.add_child(sideColumn);
        return root;
    }

    _buildWindows10() {
        const apps = listApplications();
        const favorites = this._favorites();
        const running = this._running();
        const tileApps = [...favorites, ...running.filter((app) => !favorites.includes(app))]
            .filter((app, index, list) => list.indexOf(app) === index)
            .slice(0, 9);

        const root = createBox({ vertical: false, style_class: 'pad2ps-dock-menu-panel pad2ps-dock-win10' });

        const listColumn = createBox({ vertical: true, style_class: 'pad2ps-dock-column', x_expand: true });
        listColumn.add_child(this._header('Pad2PS'));
        listColumn.add_child(this._searchEntry());
        listColumn.add_child(scrollArea(this._alphabeticalBody(apps)));
        listColumn.add_child(this._empty());

        const tilesColumn = createBox({ vertical: true, style_class: 'pad2ps-dock-side pad2ps-dock-column' });
        tilesColumn.add_child(this._label('menu.pinned'));
        if (tileApps.length)
            tilesColumn.add_child(this._tilesBody(tileApps, { columns: 3 }));
        else
            tilesColumn.add_child(new St.Label({ text: t(this._lang, 'menu.noResults'), style_class: 'pad2ps-dock-empty' }));
        tilesColumn.add_child(new St.Widget({ y_expand: true }));
        tilesColumn.add_child(divider());
        tilesColumn.add_child(this._systemRows());
        tilesColumn.add_child(this._powerRow());

        root.add_child(listColumn);
        root.add_child(divider({ vertical: true }));
        root.add_child(tilesColumn);
        return root;
    }

    _buildWindows11() {
        const apps = listApplications();
        const favorites = this._favorites();
        const running = this._running();
        const pinned = [...favorites, ...apps.filter((app) => !favorites.includes(app))].slice(0, 18);
        const recommended = [...running, ...apps.filter((app) => !running.includes(app))].slice(0, 6);

        const root = createBox({ vertical: true, style_class: 'pad2ps-dock-menu-panel pad2ps-dock-win11' });

        const header = createBox({ vertical: false, style_class: 'pad2ps-dock-win11-header' });
        header.add_child(this._header(GLib.get_real_name() ?? GLib.get_user_name()));
        const shutdown = iconButton({ iconName: 'system-shutdown-symbolic', size: 16, styleClass: 'pad2ps-dock-power-button' });
        shutdown.accessible_name = t(this._lang, 'power.shutdown');
        shutdown.connect('clicked', () => {
            this.close();
            powerAction('shutdown');
        });
        header.add_child(shutdown);
        root.add_child(header);

        const search = this._searchEntry();
        search.style = 'margin: 4px 40px 12px 40px;';
        root.add_child(search);

        root.add_child(this._label('menu.pinned'));
        const pinnedBox = this._tilesBody(pinned, { columns: 6, size: 36, width: 96, height: 92 });
        root.add_child(pinnedBox);

        const recommendedLabel = this._label('menu.recommended');
        recommendedLabel.style = 'margin-top: 12px;';
        root.add_child(recommendedLabel);

        const recGrid = createBox({ vertical: true, style_class: 'pad2ps-dock-recommended' });
        for (let index = 0; index < recommended.length; index += 2) {
            const row = createBox({ vertical: false, style_class: 'pad2ps-dock-grid-row' });
            row.style = 'spacing: 8px;';
            const rowApps = recommended.slice(index, index + 2);
            const entries = rowApps.map((app) => {
                const button = this._appButton(app, { size: 26 });
                button.x_expand = true;
                return { app, button };
            });
            for (const entry of entries)
                row.add_child(entry.button);
            this._registerRow(row, rowApps, entries);
            recGrid.add_child(row);
        }
        root.add_child(recGrid);
        root.add_child(this._empty());

        const footer = createBox({ vertical: false, style_class: 'pad2ps-dock-win11-footer' });
        footer.add_child(this._linkRow('preferences-other-symbolic', t(this._lang, 'menu.dockSettings'), () => this._extension.openPreferences()));
        footer.add_child(new St.Widget({ x_expand: true }));
        footer.add_child(this._powerRow());
        root.add_child(footer);

        return root;
    }

    _buildGnome() {
        const allApps = listApplications();
        const folders = this._folderList(allApps);
        const apps = this._folder
            ? allApps.filter((app) => folders.get(this._folder)?.includes(app))
            : allApps;

        const root = createBox({ vertical: true, style_class: 'pad2ps-dock-menu-panel pad2ps-dock-gnome' });

        const header = createBox({ vertical: false, style_class: 'pad2ps-dock-gnome-header' });
        header.add_child(this._header('Pad2PS Dock'));
        header.add_child(this._searchEntry());
        root.add_child(header);

        const folderStrip = createBox({ vertical: false, style_class: 'pad2ps-dock-folders' });
        const folderButton = (key, label, icon) => {
            const button = new St.Button({
                style_class: 'pad2ps-dock-folder',
                can_focus: true,
                track_hover: true,
            });
            const box = createBox({ vertical: true, style_class: 'pad2ps-dock-folder-box' });
            box.add_child(new St.Icon({ icon_name: icon, icon_size: 30 }));
            box.add_child(new St.Label({ text: label, style_class: 'pad2ps-dock-folder-label' }));
            button.child = box;
            if (this._folder === key)
                button.add_style_class_name('pad2ps-dock-folder-active');
            button.connect('clicked', () => {
                this._folder = key;
                this._page = 0;
                this._query = '';
                this._rebuild();
            });
            return button;
        };

        folderStrip.add_child(folderButton(null, t(this._lang, 'menu.allFolders'), 'view-app-grid-symbolic'));
        for (const folder of FOLDER_DEFINITIONS) {
            if (!folders.get(folder.key)?.length)
                continue;
            folderStrip.add_child(folderButton(folder.key, t(this._lang, `folder.${folder.key}`), folder.icon));
        }
        root.add_child(scrollArea(folderStrip, { hscroll: true }));

        const rowsContainer = createBox({ vertical: true, style_class: 'pad2ps-dock-grid', spacing: 8 });
        const columns = 6;
        for (let index = 0; index < apps.length; index += columns) {
            const rowApps = apps.slice(index, index + columns);
            const row = createBox({ vertical: false, style_class: 'pad2ps-dock-grid-row', spacing: 8 });
            const entries = rowApps.map((app) => {
                const button = this._appButton(app, { tile: true, size: 38, width: 104, height: 100 });
                row.add_child(button);
                return { app, button };
            });
            const page = Math.floor(index / columns / GNOME_PAGE_ROWS);
            this._registerRow(row, rowApps, entries, page);
            rowsContainer.add_child(row);
        }

        const gridView = scrollArea(rowsContainer);
        gridView.y_expand = true;
        root.add_child(gridView);
        root.add_child(this._empty());

        this._pageBar = createBox({ vertical: false, style_class: 'pad2ps-dock-pages' });
        this._pagesLabel = new St.Label({ text: '', style_class: 'pad2ps-dock-pages-label' });

        const footer = createBox({ vertical: false, style_class: 'pad2ps-dock-gnome-footer' });
        const previous = iconButton({ iconName: 'go-previous-symbolic', size: 16, styleClass: 'pad2ps-dock-page-arrow' });
        previous.connect('clicked', () => this._goToPage(-1));
        const next = iconButton({ iconName: 'go-next-symbolic', size: 16, styleClass: 'pad2ps-dock-page-arrow' });
        next.connect('clicked', () => this._goToPage(1));

        footer.add_child(previous);
        footer.add_child(this._pageBar);
        footer.add_child(next);
        footer.add_child(this._pagesLabel);
        footer.add_child(new St.Widget({ x_expand: true }));
        const settingsButton = iconButton({ iconName: 'emblem-system-symbolic', size: 16, styleClass: 'pad2ps-dock-power-button' });
        settingsButton.accessible_name = t(this._lang, 'menu.dockSettings');
        settingsButton.connect('clicked', () => {
            this.close();
            this._extension.openPreferences();
        });
        footer.add_child(settingsButton);
        const lockButton = iconButton({ iconName: 'system-lock-screen-symbolic', size: 16, styleClass: 'pad2ps-dock-power-button' });
        lockButton.connect('clicked', () => {
            this.close();
            powerAction('lock');
        });
        footer.add_child(lockButton);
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
