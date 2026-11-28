// Menu de aplicativos Deepin (dde-launcher + dde-launchpad + dde-grand-search)
// com pré-visualização rápida de arquivos (dde-file-manager).

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {DDE} from '../core/settings.js';
import {openSettingsPanel, openUri} from '../core/actions.js';
import {UnifiedSearch} from '../core/search.js';
import {QuickLook} from '../core/preview.js';

const SEARCH_HINT = 'Pesquisar aplicativos, arquivos e configurações…';

export class Launcher {
    constructor({settings, theme, catalog, powerOverlay}) {
        this._settings = settings;
        this._theme = theme;
        this._catalog = catalog;
        this._powerOverlay = powerOverlay;
        this._search = new UnifiedSearch(settings, catalog);
        this._search.loadRecents();

        this._overlay = null;
        this._grab = null;
        this._entry = null;
        this._content = null;
        this._footer = null;
        this._dots = null;
        this._quickLook = null;
        this._rows = [];
        this._selected = 0;
        this._query = '';
        this._page = 0;
        this._view = 'apps';
        this._category = 'Todos';
        this._mode = null;
        this._menu = null;

        this._settings.connect('launcher-mode', () => {
            if (this._overlay)
                this.close();
        });
    }

    get visible() {
        return this._overlay != null;
    }

    toggle(dock) {
        if (this._overlay)
            this.close();
        else
            this.open(dock);
    }

    open(dock) {
        if (this._overlay)
            return;
        this._dock = dock;
        this._page = 0;
        this._query = '';
        this._view = 'apps';
        this._category = 'Todos';
        this._mode = this._settings.launcherMode;
        if (this._mode === 'windowed' && dock)
            this._openWindowed(dock);
        else
            this._openFullscreen();
    }

    close() {
        if (this._menu) {
            this._menu.destroy();
            this._menu = null;
        }
        if (this._grab) {
            try {
                Main.popModal(this._grab);
            } catch (e) {
                /* ignore */
            }
            this._grab = null;
        }
        if (this._overlay) {
            const overlay = this._overlay;
            this._overlay = null;
            try {
                overlay.destroy();
            } catch (e) {
                /* ignore */
            }
        }
        this._entry = null;
        this._content = null;
        this._footer = null;
        this._dots = null;
        this._pills = null;
        this._quickLook = null;
        this._rows = [];
        this._selected = 0;
    }

    /* ------------------------------------------------------- fullscreen */
    _openFullscreen() {
        const monitor = Main.layoutManager.monitors[this._dock?.monitorIndex]
            ?? Main.layoutManager.primaryMonitor;

        const overlay = new St.Widget({
            style_class: 'pad2ps-launcher pad2ps-launcher-fullscreen',
            reactive: true,
            can_focus: true,
            layout_manager: new Clutter.BinLayout(),
            x: monitor.x,
            y: monitor.y,
            width: monitor.width,
            height: monitor.height,
        });
        this._theme.apply(overlay);

        const column = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            style_class: 'pad2ps-launcher-column',
            x_align: Clutter.ActorAlign.FILL,
            y_align: Clutter.ActorAlign.FILL,
        });

        column.add_child(this._buildSearchBar({compact: false}));
        this._content = new St.BoxLayout({
            orientation: Clutter.Orientation.HORIZONTAL,
            style_class: 'pad2ps-launcher-content',
            x_expand: true,
            y_expand: true,
        });
        column.add_child(this._content);
        column.add_child(this._buildFooter(true));
        overlay.add_child(column);

        Main.uiGroup.add_child(overlay);
        this._overlay = overlay;

        overlay.connect('key-press-event', (actor, event) => this._onKeyPress(event));
        overlay.connect('scroll-event', (actor, event) => {
            const direction = event.get_scroll_direction();
            if (direction === Clutter.ScrollDirection.UP || direction === Clutter.ScrollDirection.LEFT)
                this._changePage(-1);
            else if (direction === Clutter.ScrollDirection.DOWN || direction === Clutter.ScrollDirection.RIGHT)
                this._changePage(1);
            return Clutter.EVENT_STOP;
        });

        try {
            this._grab = Main.pushModal(overlay);
        } catch (e) {
            this._grab = null;
        }
        this._entry.grab_key_focus();
        overlay.opacity = 0;
        overlay.ease_property('opacity', 255, {
            duration: 160,
            mode: Clutter.AnimationMode.EASE_OUT_QUAD,
        });
        this._render();
    }

    /* --------------------------------------------------------- windowed */
    _openWindowed(dock) {
        const menu = new PopupMenu.PopupMenu(dock.launcherButton, 0.5, dock.arrowSide);
        Main.uiGroup.add_child(menu.actor);
        menu.box.add_style_class_name('pad2ps-launcher-popup');
        menu.actor.add_style_class_name('pad2ps-launcher-popup-actor');

        const card = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            style_class: 'pad2ps-launcher pad2ps-launcher-windowed',
            width: DDE.windowedWidth,
            height: DDE.windowedHeight,
        });
        this._theme.apply(card);

        card.add_child(this._buildSearchBar({compact: true}));
        card.add_child(this._buildPills());
        this._content = new St.BoxLayout({
            orientation: Clutter.Orientation.HORIZONTAL,
            style_class: 'pad2ps-launcher-content',
            x_expand: true,
            y_expand: true,
        });
        card.add_child(this._content);
        card.add_child(this._buildFooter(false));

        menu.box.add_child(card);
        menu.connect('open-state-changed', (popup, open) => {
            if (!open && this._menu === popup) {
                this._menu = null;
                this._overlay = null;
                this._content = null;
                this._entry = null;
                this._quickLook = null;
            }
        });

        this._overlay = card;
        this._menu = menu;
        menu.open();
        this._entry.grab_key_focus();
        this._render();
    }

    /* ------------------------------------------------------------- parts */
    _buildSearchBar({compact = false} = {}) {
        const bar = new St.BoxLayout({
            orientation: Clutter.Orientation.HORIZONTAL,
            style_class: 'pad2ps-launcher-searchbar',
            x_align: Clutter.ActorAlign.CENTER,
            x_expand: compact,
        });
        // Tela cheia: pílula de busca curta e centralizada, como no dde-launcher.
        if (!compact)
            bar.set_width(560);
        this._entry = new St.Entry({
            hint_text: SEARCH_HINT,
            style_class: 'pad2ps-launcher-search',
            can_focus: true,
            x_expand: true,
        });
        this._entry.clutter_text.connect('text-changed', () => {
            this._query = this._entry.text.trim();
            this._page = 0;
            this._render();
        });
        this._entry.clutter_text.connect('key-press-event', (actor, event) => this._onKeyPress(event));
        this._entry.clutter_text.connect('activate', () => this._activateFirst());
        bar.add_child(this._entry);
        return bar;
    }

    /** Pílulas horizontais de categoria do dde-launchpad. */
    _buildPills() {
        this._pills = new St.BoxLayout({
            orientation: Clutter.Orientation.HORIZONTAL,
            style_class: 'pad2ps-launcher-pills',
            x_align: Clutter.ActorAlign.CENTER,
        });
        this._renderPills();
        return this._pills;
    }

    _renderPills() {
        if (!this._pills)
            return;
        while (this._pills.get_first_child())
            this._pills.remove_child(this._pills.get_first_child());

        const names = ['Todos', ...this._catalog.categories.map(category => category.name)];
        for (const name of names) {
            const button = new St.Button({
                style_class: 'pad2ps-launcher-pill',
                can_focus: true,
                label: name,
            });
            if (name === this._category)
                button.add_style_class_name('selected');
            button.connect('clicked', () => {
                this._category = name;
                this._page = 0;
                this._render();
            });
            this._pills.add_child(button);
        }
    }

    _buildFooter(fullscreen) {
        const footer = new St.BoxLayout({
            orientation: Clutter.Orientation.HORIZONTAL,
            style_class: 'pad2ps-launcher-footer',
        });

        this._viewButton = new St.Button({
            style_class: 'pad2ps-launcher-view-toggle',
            can_focus: true,
        });
        const viewContent = new St.BoxLayout({
            orientation: Clutter.Orientation.HORIZONTAL,
            style_class: 'pad2ps-launcher-view-content',
        });
        viewContent.add_child(new St.Icon({icon_name: 'view-app-grid-symbolic', icon_size: 16}));
        viewContent.add_child(new St.Label({
            text: 'Categorias',
            style_class: 'pad2ps-launcher-view-label',
        }));
        this._viewButton.set_child(viewContent);
        this._viewButton.connect('clicked', () => {
            this._view = this._view === 'apps' ? 'categories' : 'apps';
            this._page = 0;
            this._render();
        });
        footer.add_child(this._viewButton);

        this._dots = new St.BoxLayout({
            orientation: Clutter.Orientation.HORIZONTAL,
            style_class: 'pad2ps-launcher-dots',
            x_expand: true,
            x_align: Clutter.ActorAlign.CENTER,
        });
        footer.add_child(this._dots);

        if (!fullscreen) {
            const footerActions = new St.BoxLayout({
                orientation: Clutter.Orientation.HORIZONTAL,
                style_class: 'pad2ps-launcher-footer-actions',
            });
            const user = GLib.get_user_name();
            footerActions.add_child(new St.Icon({
                icon_name: 'avatar-default-symbolic',
                icon_size: 20,
                style_class: 'pad2ps-launcher-avatar',
            }));
            footerActions.add_child(new St.Label({text: user, style_class: 'pad2ps-launcher-user'}));

            const settingsButton = new St.Button({
                style_class: 'pad2ps-launcher-footer-button',
                can_focus: true,
                child: new St.Icon({icon_name: 'emblem-system-symbolic', icon_size: 16}),
            });
            settingsButton.connect('clicked', () => {
                this.close();
                openSettingsPanel();
            });
            footerActions.add_child(settingsButton);

            const powerButton = new St.Button({
                style_class: 'pad2ps-launcher-footer-button',
                can_focus: true,
                child: new St.Icon({icon_name: 'system-shutdown-symbolic', icon_size: 16}),
            });
            powerButton.connect('clicked', () => {
                this.close();
                this._powerOverlay?.show();
            });
            footerActions.add_child(powerButton);
            footer.add_child(footerActions);
        } else {
            const powerButton = new St.Button({
                style_class: 'pad2ps-launcher-footer-button',
                can_focus: true,
                child: new St.Icon({icon_name: 'system-shutdown-symbolic', icon_size: 18}),
            });
            powerButton.connect('clicked', () => {
                this.close();
                this._powerOverlay?.show();
            });
            footer.add_child(powerButton);
        }

        return footer;
    }

    /* ------------------------------------------------------------ pages */
    _pageSize() {
        if (this._mode === 'windowed')
            return DDE.windowedColumns * DDE.windowedRows;
        return Math.max(4, Math.min(10, this._settings.launcherColumns)) * DDE.launcherRows;
    }

    _entriesForView() {
        const category = this._catalog.categories.find(item => item.name === this._category);
        if (category?.apps.length)
            return category.apps;
        return this._catalog.apps;
    }

    /* ----------------------------------------------------------- render */
    _render() {
        if (!this._content)
            return;
        while (this._content.get_first_child())
            this._content.remove_child(this._content.get_first_child());
        this._rows = [];
        this._selected = 0;

        if (this._quickLook) {
            this._quickLook.destroy();
            this._quickLook = null;
        }

        if (this._settings.searchEnabled && this._query.length > 0) {
            this._renderSearch();
            return;
        }

        const windowed = this._mode === 'windowed';
        this._renderPills();

        if (!windowed && this._view === 'categories')
            this._renderCategoriesSidebar();

        const gridHost = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            style_class: 'pad2ps-launcher-grid-host',
            x_expand: true,
            y_expand: true,
        });
        this._content.add_child(gridHost);

        const entries = this._entriesForView();
        const pageSize = this._pageSize();
        const pageCount = Math.max(1, Math.ceil(entries.length / pageSize));
        this._page = Math.max(0, Math.min(this._page, pageCount - 1));
        const start = this._page * pageSize;
        const pageEntries = entries.slice(start, start + pageSize);

        const columns = windowed
            ? DDE.windowedColumns
            : Math.max(4, Math.min(10, this._settings.launcherColumns));
        const iconSize = windowed ? DDE.windowedIconSize : this._settings.launcherIconSize;
        const cellSpacing = windowed ? 8 : 18;
        const grid = new St.Widget({
            style_class: 'pad2ps-launcher-grid',
            layout_manager: new Clutter.GridLayout({
                column_spacing: cellSpacing,
                row_spacing: cellSpacing,
            }),
            x_expand: true,
            y_expand: true,
        });
        const layout = grid.layout_manager;

        pageEntries.forEach((entry, index) => {
            const column = index % columns;
            const row = Math.floor(index / columns);
            layout.attach(this._appTile(entry, iconSize), column, row, 1, 1);
        });

        gridHost.add_child(grid);

        if (this._viewButton) {
            this._viewButton.visible = !windowed;
            const label = this._viewButton.get_child().get_last_child();
            if (label)
                label.text = this._view === 'apps' ? 'Categorias' : 'Aplicativos';
        }
        this._renderDots(pageCount);
    }

    _appTile(entry, iconSize) {
        const button = new St.Button({
            style_class: 'pad2ps-launcher-tile',
            can_focus: true,
            x_expand: true,
            y_expand: true,
        });
        const box = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            style_class: 'pad2ps-launcher-tile-box',
        });
        box.add_child(new St.Icon({
            gicon: entry.icon,
            icon_size: iconSize,
            style_class: 'pad2ps-launcher-tile-icon',
            fallback_icon_name: 'application-x-executable',
        }));
        const label = new St.Label({
            text: entry.name,
            style_class: 'pad2ps-launcher-tile-label',
            x_align: Clutter.ActorAlign.CENTER,
        });
        label.clutter_text.line_wrap = true;
        label.clutter_text.ellipsize = 3;
        box.add_child(label);
        button.set_child(box);
        button.connect('clicked', () => {
            this._launchApp(entry);
        });
        return button;
    }

    _renderCategoriesSidebar() {
        const sidebar = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            style_class: 'pad2ps-launcher-categories',
        });
        const categories = [{name: 'Todos', apps: this._catalog.apps}, ...this._catalog.categories];
        for (const category of categories) {
            const button = new St.Button({
                style_class: 'pad2ps-launcher-category',
                can_focus: true,
                label: category.name,
            });
            if (category.name === this._category)
                button.add_style_class_name('selected');
            button.connect('clicked', () => {
                this._category = category.name;
                this._page = 0;
                this._render();
            });
            sidebar.add_child(button);
        }
        this._content.add_child(sidebar);
    }

    _renderDots(pageCount) {
        if (!this._dots)
            return;
        while (this._dots.get_first_child())
            this._dots.remove_child(this._dots.get_first_child());
        if (pageCount <= 1)
            return;
        for (let index = 0; index < pageCount; index++) {
            const dot = new St.Button({style_class: 'pad2ps-launcher-dot', can_focus: false});
            if (index === this._page)
                dot.add_style_class_name('active');
            dot.connect('clicked', () => {
                this._page = index;
                this._render();
            });
            this._dots.add_child(dot);
        }
    }

    /* ----------------------------------------------------------- search */
    _renderSearch() {
        const groups = this._search.search(this._query);
        const list = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            style_class: 'pad2ps-launcher-search-results',
            x_expand: true,
        });

        const resultsHost = new St.BoxLayout({
            orientation: Clutter.Orientation.HORIZONTAL,
            style_class: 'pad2ps-launcher-search-host',
            x_expand: true,
            y_expand: true,
        });
        resultsHost.add_child(list);

        if (this._settings.previewEnabled) {
            this._quickLook = new QuickLook();
            resultsHost.add_child(this._quickLook);
        }
        this._content.add_child(resultsHost);

        let empty = true;
        for (const group of groups) {
            if (!group.items.length)
                continue;
            empty = false;
            list.add_child(new St.Label({
                text: group.title,
                style_class: 'pad2ps-launcher-section',
            }));
            for (const item of group.items)
                list.add_child(this._resultRow(item));
        }

        if (empty) {
            list.add_child(new St.Label({
                text: 'Nenhum resultado',
                style_class: 'pad2ps-launcher-empty',
            }));
        }
        if (this._viewButton)
            this._viewButton.visible = false;
        this._renderDots(0);
        this._updateSelection();
    }

    _resultRow(item) {
        const button = new St.Button({
            style_class: 'pad2ps-launcher-result',
            can_focus: true,
            x_expand: true,
        });
        const box = new St.BoxLayout({
            orientation: Clutter.Orientation.HORIZONTAL,
            style_class: 'pad2ps-launcher-result-box',
        });

        let icon;
        if (item.kind === 'app')
            icon = new St.Icon({gicon: item.app.icon, icon_size: 28});
        else if (item.kind === 'file')
            icon = new St.Icon({icon_name: 'text-x-generic-symbolic', icon_size: 24});
        else if (item.kind === 'settings')
            icon = new St.Icon({icon_name: 'emblem-system-symbolic', icon_size: 24});
        else if (item.kind === 'calc')
            icon = new St.Icon({icon_name: 'accessories-calculator-symbolic', icon_size: 24});
        else
            icon = new St.Icon({icon_name: 'web-browser-symbolic', icon_size: 24});
        box.add_child(icon);

        const texts = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            style_class: 'pad2ps-launcher-result-texts',
            x_expand: true,
        });
        texts.add_child(new St.Label({text: item.title, style_class: 'pad2ps-launcher-result-title'}));
        if (item.subtitle)
            texts.add_child(new St.Label({text: item.subtitle, style_class: 'pad2ps-launcher-result-subtitle'}));
        box.add_child(texts);

        button.set_child(box);
        button.item = item;
        button.connect('clicked', () => this._activateItem(item));
        button.connect('notify::hover', () => {
            if (button.hover) {
                this._selected = this._rows.indexOf(button);
                this._updateSelection();
            }
        });
        this._rows.push(button);
        return button;
    }

    _updateSelection() {
        this._rows.forEach((row, index) => {
            row.remove_style_class_name('selected');
            if (index === this._selected) {
                row.add_style_class_name('selected');
                if (row.item?.kind === 'file' && this._quickLook)
                    this._quickLook.showFile(row.item.uri);
            }
        });
    }

    _activateFirst() {
        if (this._rows.length > 0)
            this._rows[this._selected]?.emit('clicked', 0);
    }

    _activateItem(item) {
        switch (item.kind) {
        case 'app':
            this._launchApp(item.app);
            break;
        case 'file':
            openUri(item.uri);
            this.close();
            break;
        case 'settings':
            openSettingsPanel(item.panel);
            this.close();
            break;
        case 'calc':
            try {
                St.Clipboard.get_default().set_text(St.ClipboardType.CLIPBOARD, String(item.value));
            } catch (e) {
                /* ignore */
            }
            this.close();
            break;
        case 'web':
            openUri(`https://duckduckgo.com/?q=${encodeURIComponent(item.query)}`);
            this.close();
            break;
        default:
            break;
        }
    }

    _launchApp(entry) {
        try {
            const app = entry.app ?? Shell.AppSystem.get_default().lookup_app(entry.id);
            app?.activate();
        } catch (e) {
            logError(e, `Pad2PS: não foi possível abrir ${entry.id}`);
        }
        this.close();
    }

    /* --------------------------------------------------------- keyboard */
    _changePage(delta) {
        if (this._query)
            return;
        this._page = Math.max(0, this._page + delta);
        this._render();
    }

    _onKeyPress(event) {
        const symbol = event.get_key_symbol();
        if (symbol === Clutter.KEY_Escape) {
            this.close();
            return Clutter.EVENT_STOP;
        }
        if (symbol === Clutter.KEY_Left || symbol === Clutter.KEY_Page_Up) {
            this._changePage(-1);
            return Clutter.EVENT_STOP;
        }
        if (symbol === Clutter.KEY_Right || symbol === Clutter.KEY_Page_Down) {
            this._changePage(1);
            return Clutter.EVENT_STOP;
        }
        if (symbol === Clutter.KEY_Down || symbol === Clutter.KEY_Tab) {
            if (this._rows.length) {
                this._selected = Math.min(this._rows.length - 1, this._selected + 1);
                this._updateSelection();
                return Clutter.EVENT_STOP;
            }
        }
        if (symbol === Clutter.KEY_Up) {
            if (this._rows.length) {
                this._selected = Math.max(0, this._selected - 1);
                this._updateSelection();
                return Clutter.EVENT_STOP;
            }
        }
        if (symbol === Clutter.KEY_Return || symbol === Clutter.KEY_KP_Enter) {
            if (this._rows.length) {
                this._activateFirst();
                return Clutter.EVENT_STOP;
            }
        }
        if (symbol === Clutter.KEY_space && this._rows.length) {
            const item = this._rows[this._selected]?.item;
            if (item?.kind === 'file' && this._quickLook && this._settings.previewEnabled) {
                this._quickLook.showFile(item.uri);
                return Clutter.EVENT_STOP;
            }
        }
        return Clutter.EVENT_PROPAGATE;
    }

    destroy() {
        this.close();
        this._catalog = null;
        this._theme = null;
    }
}
