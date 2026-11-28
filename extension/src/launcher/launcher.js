/*
 * Pad2PS Dock — menu de aplicativos.
 *
 * Três estilos, como pedido:
 *  · launchpad  → janela compacta do dde-launchpad (busca no topo, categorias,
 *                 grade e rodapé com energia/configurações);
 *  · fullscreen → grade translúcida em tela cheia do dde-launcher;
 *  · windows7   → duas colunas: categorias/busca/lista à esquerda e perfil,
 *                 pastas, atalhos do sistema e energia à direita.
 *
 * O popup é um PopupMenu do Shell com o `popup-menu-content` zerado por CSS,
 * então nunca aparece uma ponta quadrada atrás da superfície arredondada.
 *
 * GPL-3.0-or-later.
 */

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Pango from 'gi://Pango';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import { launchDesktopId, logout, openPath, powerOff, reboot, suspend } from '../core/actions.js';
import { UnifiedSearch } from '../core/search.js';

const SIDE_MARGIN = 48;
const TERMINAL_CANDIDATES = ['org.gnome.Console.desktop', 'org.gnome.Ptyxis.desktop', 'org.gnome.Terminal.desktop'];

const SPECIAL_DIRECTORIES = [
    ['user-home-symbolic', 'Pasta pessoal', () => GLib.get_home_dir()],
    ['folder-documents-symbolic', 'Documentos', () => GLib.get_user_special_dir(GLib.UserDirectory.DIRECTORY_DOCUMENTS)],
    ['folder-download-symbolic', 'Downloads', () => GLib.get_user_special_dir(GLib.UserDirectory.DIRECTORY_DOWNLOAD)],
    ['folder-pictures-symbolic', 'Imagens', () => GLib.get_user_special_dir(GLib.UserDirectory.DIRECTORY_PICTURES)],
    ['folder-music-symbolic', 'Músicas', () => GLib.get_user_special_dir(GLib.UserDirectory.DIRECTORY_MUSIC)],
    ['folder-videos-symbolic', 'Vídeos', () => GLib.get_user_special_dir(GLib.UserDirectory.DIRECTORY_VIDEOS)],
];

function createIcon(app, size) {
    try {
        const icon = app.create_icon_texture(size);
        if (icon)
            return icon;
    } catch (error) {
        console.warn(`[Pad2PS Dock] ícone de ${app.get_id()}: ${error.message}`);
    }
    return new St.Icon({ icon_name: 'application-x-executable', icon_size: size });
}

function wrapLabel(label, width) {
    label.set_width(width);
    label.clutter_text.set_line_wrap(true);
    label.clutter_text.set_line_wrap_mode(Pango.WrapMode.WORD_CHAR);
    label.clutter_text.set_ellipsize(Pango.EllipsizeMode.END);
    label.clutter_text.set_justify(Pango.Justification.CENTER);
    return label;
}

/** Cartão quadrado de aplicativo (grade do launchpad/fullscreen). */
class AppTile {
    constructor(app, { iconSize, cellWidth, onActivate }) {
        this.app = app;

        this.actor = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            style_class: 'pad2ps-tile',
            reactive: true,
            track_hover: true,
            width: cellWidth,
            x_align: Clutter.ActorAlign.CENTER,
        });

        this._icon = createIcon(app, iconSize);
        this._icon.set_x_align(Clutter.ActorAlign.CENTER);
        this.actor.add_child(this._icon);

        this._label = wrapLabel(new St.Label({
            text: app.get_name(),
            style_class: 'pad2ps-tile-label',
            x_align: Clutter.ActorAlign.CENTER,
        }), cellWidth - 10);
        this.actor.add_child(this._label);

        this.actor.connect('button-press-event', (actor, event) => {
            if (event.get_button() === 1) {
                onActivate?.(app);
                return Clutter.EVENT_STOP;
            }
            return Clutter.EVENT_PROPAGATE;
        });
    }

    setSelected(selected) {
        if (selected)
            this.actor.add_style_class_name('pad2ps-tile-selected');
        else
            this.actor.remove_style_class_name('pad2ps-tile-selected');
    }
}

/** Linha de aplicativo (lista do modo Windows 7). */
class AppRow {
    constructor(app, { iconSize, onActivate }) {
        this.app = app;

        this.actor = new St.BoxLayout({
            style_class: 'pad2ps-app-row',
            reactive: true,
            track_hover: true,
            x_expand: true,
        });

        this.actor.add_child(createIcon(app, iconSize));
        this.actor.add_child(new St.Label({
            text: app.get_name(),
            style_class: 'pad2ps-app-row-label',
            x_expand: true,
            x_align: Clutter.ActorAlign.START,
            y_align: Clutter.ActorAlign.CENTER,
        }));

        this.actor.connect('button-press-event', (actor, event) => {
            if (event.get_button() === 1) {
                onActivate?.(app);
                return Clutter.EVENT_STOP;
            }
            return Clutter.EVENT_PROPAGATE;
        });
    }

    setSelected(selected) {
        if (selected)
            this.actor.add_style_class_name('pad2ps-app-row-selected');
        else
            this.actor.remove_style_class_name('pad2ps-app-row-selected');
    }
}

/** Linha de resultado da busca unificada (Grand Search). */
class SearchRow {
    constructor(item, { onActivate }) {
        this.item = item;

        this.actor = new St.BoxLayout({
            style_class: 'pad2ps-search-row',
            reactive: true,
            track_hover: true,
            x_expand: true,
        });

        const icon = item.app
            ? createIcon(item.app, 28)
            : new St.Icon({
                icon_name: item.icon ?? 'application-x-executable',
                icon_size: 24,
            });
        icon.set_y_align(Clutter.ActorAlign.CENTER);
        this.actor.add_child(icon);

        const labels = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            x_expand: true,
            y_align: Clutter.ActorAlign.CENTER,
        });

        labels.add_child(new St.Label({
            text: item.title,
            style_class: 'pad2ps-search-row-title',
            x_align: Clutter.ActorAlign.START,
        }));

        if (item.subtitle) {
            labels.add_child(new St.Label({
                text: item.subtitle,
                style_class: 'pad2ps-search-row-subtitle',
                x_align: Clutter.ActorAlign.START,
            }));
        }

        this.actor.add_child(labels);

        this.actor.connect('button-press-event', (actor, event) => {
            if (event.get_button() === 1) {
                onActivate?.();
                return Clutter.EVENT_STOP;
            }
            return Clutter.EVENT_PROPAGATE;
        });
    }

    activate() {
        this.item.activate();
    }

    setSelected(selected) {
        if (selected)
            this.actor.add_style_class_name('pad2ps-search-row-selected');
        else
            this.actor.remove_style_class_name('pad2ps-search-row-selected');
    }
}

export class Launcher {
    constructor({ settings, catalog, openPreferences }) {
        this._settings = settings;
        this._catalog = catalog;
        this._openPreferences = openPreferences;
        this._search = new UnifiedSearch({ catalog, settings });

        this._menu = null;
        this._surface = null;
        this._cells = [];
        this._selected = -1;
        this._category = null;
        this._columns = 1;
    }

    /* ------------------------------------------------------------- abrir */

    toggle(sourceActor) {
        if (this._menu) {
            this.close();
            return;
        }
        this.open(sourceActor);
    }

    open(sourceActor) {
        if (this._menu)
            return;

        this._category = null;
        this._render();

        const menu = new PopupMenu.PopupMenu(sourceActor, 0.5, St.Side.NONE);
        menu.box.add_style_class_name('pad2ps-launcher');
        menu.actor.add_style_class_name('pad2ps-launcher-actor');
        menu.box.add_child(this._surface);
        menu.actor.connect('captured-event', (actor, event) => this._onKeyEvent(event));
        menu.connect('open-state-changed', (self, isOpen) => {
            if (isOpen) {
                this._focusSearch();
                return;
            }
            this._onClosed(self);
        });

        this._menu = menu;
        menu.open();
    }

    close() {
        if (!this._menu)
            return;
        this._menu.close();
    }

    _onClosed(menu) {
        if (this._menu !== menu)
            return;

        this._menu = null;
        this._surface = null;
        this._searchEntry = null;
        this._holder = null;
        this._bodyScroll = null;
        this._chipsHolder = null;
        this._cells = [];
        this._selected = -1;
        this._category = null;

        GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
            try {
                menu.destroy();
            } catch {
                /* já destruído */
            }
            return GLib.SOURCE_REMOVE;
        });
    }

    destroy() {
        const menu = this._menu;
        this._menu = null;
        this._surface = null;
        this._searchEntry = null;
        this._holder = null;
        this._bodyScroll = null;
        this._chipsHolder = null;
        this._cells = [];
        this._selected = -1;

        if (!menu)
            return;
        try {
            menu.close();
            menu.destroy();
        } catch {
            /* já destruído */
        }
    }

    /* --------------------------------------------------------- superfície */

    _render() {
        const style = this._settings.menuStyle;

        this._surface?.destroy();
        this._cells = [];
        this._selected = -1;
        this._columns = 1;

        const surface = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            style_class: `pad2ps-launcher-surface pad2ps-surface-${style}`,
        });
        this._surface = surface;

        this._searchEntry = this._buildSearchEntry();
        surface.add_child(this._buildHeader(style));

        this._chipsHolder = new St.BoxLayout({ style_class: 'pad2ps-chips-holder' });
        surface.add_child(this._chipsHolder);

        this._bodyScroll = new St.ScrollView({
            style_class: 'pad2ps-launcher-scroll',
            hscrollbar_policy: St.PolicyType.NEVER,
            vscrollbar_policy: style === 'windows7' ? St.PolicyType.NEVER : St.PolicyType.AUTOMATIC,
            x_expand: true,
            y_expand: true,
        });
        this._holder = new St.BoxLayout({ orientation: Clutter.Orientation.VERTICAL, style_class: 'pad2ps-launcher-body' });
        this._bodyScroll.set_child(this._holder);
        surface.add_child(this._bodyScroll);

        if (style !== 'windows7')
            surface.add_child(this._buildFooter());

        this._applySurfaceSize(surface, style);
        this._refreshBody();
    }

    _rebuildSurface() {
        const menu = this._menu;
        const previous = this._surface;

        if (previous) {
            if (menu)
                menu.box.remove_child(previous);
            previous.destroy();
            this._surface = null;
        }

        this._render();

        if (menu)
            menu.box.add_child(this._surface);

        this._focusSearch();
    }

    _applySurfaceSize(surface, style) {
        const monitor = Main.layoutManager.primaryMonitor;
        const width = monitor?.width ?? 1920;
        const height = monitor?.height ?? 1080;

        if (style === 'fullscreen') {
            surface.set_size(
                Math.max(760, width - SIDE_MARGIN * 2),
                Math.max(480, height - 180)
            );
            return;
        }

        if (style === 'windows7') {
            surface.set_size(Math.min(960, width - SIDE_MARGIN * 2), Math.max(520, Math.min(660, height - 220)));
            return;
        }

        surface.set_size(Math.min(900, width - SIDE_MARGIN * 2), Math.max(520, Math.min(640, height - 240)));
    }

    _buildHeader(style) {
        const header = new St.BoxLayout({
            style_class: 'pad2ps-launcher-header',
            x_expand: true,
        });

        header.add_child(this._headerButton('system-shutdown-symbolic', 'Desligar', () => powerOff()));
        header.add_child(this._searchEntry);

        header.add_child(this._headerButton(
            style === 'fullscreen' ? 'view-restore-symbolic' : 'view-fullscreen-symbolic',
            style === 'fullscreen' ? 'Modo janela' : 'Tela cheia',
            () => this._toggleFullscreen()
        ));
        header.add_child(this._headerButton('emblem-system-symbolic', 'Preferências do Pad2PS Dock', () => {
            this.close();
            this._openPreferences?.();
        }));

        return header;
    }

    _headerButton(iconName, _tooltip, callback) {
        const button = new St.Button({
            style_class: 'pad2ps-header-button',
            can_focus: false,
            reactive: true,
            track_hover: true,
        });
        button.set_child(new St.Icon({ icon_name: iconName, icon_size: 16 }));
        button.connect('clicked', callback);
        return button;
    }

    _toggleFullscreen() {
        const next = this._settings.menuStyle === 'fullscreen' ? 'launchpad' : 'fullscreen';
        this._settings.gsettings.set_string('app-menu-style', next);
        this._rebuildSurface();
    }

    _buildSearchEntry() {
        const entry = new St.Entry({
            style_class: 'pad2ps-search',
            hint_text: 'Pesquisar apps, arquivos, configurações…',
            can_focus: true,
            x_expand: true,
            track_hover: true,
        });

        entry.set_primary_icon(new St.Icon({
            icon_name: 'system-search-symbolic',
            icon_size: 16,
            style_class: 'pad2ps-search-icon',
        }));

        entry.clutter_text.connect('text-changed', () => this._refreshBody(false));
        return entry;
    }

    _buildFooter() {
        const footer = new St.BoxLayout({
            style_class: 'pad2ps-launcher-footer',
            x_expand: true,
        });

        footer.add_child(this._buildPowerButtons());
        footer.add_child(new St.Widget({ x_expand: true }));

        const settings = new St.Button({
            style_class: 'pad2ps-footer-button',
            can_focus: false,
            reactive: true,
            track_hover: true,
        });
        settings.set_child(new St.Icon({ icon_name: 'emblem-system-symbolic', icon_size: 16 }));
        settings.connect('clicked', () => {
            this.close();
            this._openPreferences?.();
        });
        footer.add_child(settings);

        return footer;
    }

    _buildPowerButtons() {
        const actions = [
            ['weather-clear-night-symbolic', () => suspend()],
            ['system-reboot-symbolic', () => reboot()],
            ['system-shutdown-symbolic', () => powerOff()],
            ['system-log-out-symbolic', () => logout()],
        ];

        const row = new St.BoxLayout({ style_class: 'pad2ps-power-row' });

        for (const [iconName, callback] of actions) {
            const button = new St.Button({
                style_class: 'pad2ps-power-button',
                can_focus: false,
                reactive: true,
                track_hover: true,
            });
            button.set_child(new St.Icon({ icon_name: iconName, icon_size: 15 }));
            button.connect('clicked', callback);
            row.add_child(button);
        }

        return row;
    }

    /* -------------------------------------------------------------- chips */

    _rebuildChips() {
        if (!this._chipsHolder)
            return;

        let child;
        while ((child = this._chipsHolder.get_first_child()))
            child.destroy();

        this._chipsHolder.add_child(this._buildChips());
    }

    _buildChips() {
        const scroll = new St.ScrollView({
            style_class: 'pad2ps-chips-scroll',
            hscrollbar_policy: St.PolicyType.NEVER,
            vscrollbar_policy: St.PolicyType.NEVER,
            x_expand: true,
        });

        const row = new St.BoxLayout({ style_class: 'pad2ps-chips' });
        row.add_child(this._chip('Todos', null));

        for (const category of this._catalog.categories)
            row.add_child(this._chip(category.name, category.name));

        scroll.set_child(row);
        return scroll;
    }

    _chip(label, category) {
        const active = this._category === category;
        const button = new St.Button({
            style_class: active ? 'pad2ps-chip pad2ps-chip-active' : 'pad2ps-chip',
            label,
            can_focus: false,
            reactive: true,
            track_hover: true,
        });

        button.connect('clicked', () => {
            this._category = category;
            this._refreshBody();
            this._focusSearch();
        });

        return button;
    }

    _buildBackRow() {
        if (!this._category)
            return null;

        const row = new St.BoxLayout({ style_class: 'pad2ps-back-row' });
        row.add_child(new St.Label({ text: this._category, style_class: 'pad2ps-section-title' }));

        const back = new St.Button({
            style_class: 'pad2ps-back-button',
            label: '← Voltar',
            can_focus: false,
            reactive: true,
            track_hover: true,
        });
        back.connect('clicked', () => {
            this._category = null;
            this._refreshBody();
            this._focusSearch();
        });
        row.add_child(back);

        return row;
    }

    /* ------------------------------------------------------------ conteúdo */

    _refreshBody(rebuildChips = true) {
        if (!this._holder)
            return;

        if (rebuildChips)
            this._rebuildChips();

        let child;
        while ((child = this._holder.get_first_child()))
            child.destroy();

        this._cells = [];
        this._selected = -1;
        this._columns = 1;

        const text = this._searchEntry?.get_text().trim() ?? '';

        if (text) {
            this._holder.add_child(this._buildResults(text));
            if (this._cells.length > 0)
                this._setSelection(0, false);
            return;
        }

        const apps = this._category
            ? this._catalog.appsInCategory(this._category)
            : this._catalog.apps;

        const back = this._buildBackRow();
        if (back)
            this._holder.add_child(back);

        if (apps.length === 0) {
            this._holder.add_child(new St.Label({
                text: 'Nenhum aplicativo instalado.',
                style_class: 'pad2ps-empty',
            }));
            return;
        }

        if (this._settings.menuStyle === 'windows7')
            this._holder.add_child(this._buildWindows7(apps));
        else
            this._holder.add_child(this._buildGrid(apps));

        if (this._cells.length > 0)
            this._setSelection(0, false);
    }

    /** Resultados agrupados em seções, como no dde-grand-search. */
    _buildResults(text) {
        const holder = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            style_class: 'pad2ps-search-results',
            x_expand: true,
        });

        const sections = this._search.search(text);

        if (sections.length === 0) {
            holder.add_child(new St.Label({
                text: `Nenhum resultado para “${text}”.`,
                style_class: 'pad2ps-empty',
            }));
            return holder;
        }

        for (const section of sections) {
            holder.add_child(new St.Label({
                text: section.title,
                style_class: 'pad2ps-search-section',
                x_align: Clutter.ActorAlign.START,
            }));

            for (const item of section.items) {
                const row = new SearchRow(item, { onActivate: () => this._activateItem(item) });
                this._cells.push(row);
                holder.add_child(row.actor);
            }
        }

        return holder;
    }

    _activateItem(item) {
        this.close();
        try {
            item.activate();
        } catch (error) {
            console.warn(`[Pad2PS Dock] resultado da busca: ${error.message}`);
        }
    }

    _buildGrid(apps) {
        const style = this._settings.menuStyle;
        const columns = style === 'fullscreen' ? 8 : 6;
        const iconSize = this._settings.menuIconSize;
        const cellWidth = iconSize + 64;

        this._columns = columns;

        const grid = new St.BoxLayout({ orientation: Clutter.Orientation.VERTICAL, style_class: 'pad2ps-grid' });
        grid.set_width(columns * cellWidth);

        for (let index = 0; index < apps.length; index += columns) {
            const row = new St.BoxLayout({ style_class: 'pad2ps-grid-row' });
            row.set_width(columns * cellWidth);

            for (let column = index; column < Math.min(index + columns, apps.length); column++) {
                const tile = new AppTile(apps[column], {
                    iconSize,
                    cellWidth,
                    onActivate: app => this._activateApp(app),
                });
                this._cells.push(tile);
                row.add_child(tile.actor);
            }

            grid.add_child(row);
        }

        return grid;
    }

    _buildWindows7(apps) {
        this._columns = 1;

        const layout = new St.BoxLayout({
            style_class: 'pad2ps-win7',
            x_expand: true,
            y_expand: true,
        });

        const scroll = new St.ScrollView({
            style_class: 'pad2ps-win7-scroll',
            hscrollbar_policy: St.PolicyType.NEVER,
            vscrollbar_policy: St.PolicyType.AUTOMATIC,
            x_expand: true,
            y_expand: true,
        });

        const list = new St.BoxLayout({ orientation: Clutter.Orientation.VERTICAL, style_class: 'pad2ps-win7-list' });
        for (const app of apps) {
            const row = new AppRow(app, {
                iconSize: 28,
                onActivate: item => this._activateApp(item),
            });
            this._cells.push(row);
            list.add_child(row.actor);
        }

        scroll.set_child(list);
        layout.add_child(scroll);
        layout.add_child(this._buildProfile());

        return layout;
    }

    _buildProfile() {
        const profile = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            style_class: 'pad2ps-profile',
        });
        profile.set_width(260);

        const user = new St.BoxLayout({ style_class: 'pad2ps-profile-user' });
        user.add_child(new St.Icon({
            icon_name: 'avatar-default-symbolic',
            icon_size: 40,
            style_class: 'pad2ps-avatar',
            y_align: Clutter.ActorAlign.CENTER,
        }));

        const nameBox = new St.BoxLayout({ orientation: Clutter.Orientation.VERTICAL, y_align: Clutter.ActorAlign.CENTER });
        nameBox.add_child(new St.Label({ text: GLib.get_user_name(), style_class: 'pad2ps-profile-name' }));
        nameBox.add_child(new St.Label({ text: 'Pad2PS Dock', style_class: 'pad2ps-profile-sub' }));
        user.add_child(nameBox);
        profile.add_child(user);

        profile.add_child(this._divider());

        for (const [iconName, label, getPath] of SPECIAL_DIRECTORIES) {
            const path = getPath();
            if (!path)
                continue;
            profile.add_child(this._profileLink(iconName, label, () => openPath(path)));
        }

        profile.add_child(this._divider());

        profile.add_child(this._profileLink('preferences-system-symbolic', 'Configurações',
            () => launchDesktopId('org.gnome.Settings.desktop')));
        profile.add_child(this._profileLink('system-file-manager-symbolic', 'Arquivos',
            () => launchDesktopId('org.gnome.Nautilus.desktop')));
        profile.add_child(this._profileLink('utilities-terminal-symbolic', 'Terminal',
            () => this._launchFirstAvailable(TERMINAL_CANDIDATES)));
        profile.add_child(this._profileLink('utilities-system-monitor-symbolic', 'Monitor do sistema',
            () => this._launchFirstAvailable(['org.gnome.SystemMonitor.desktop', 'gnome-system-monitor.desktop'])));

        profile.add_child(new St.Widget({ y_expand: true }));
        profile.add_child(this._divider());
        profile.add_child(this._buildPowerButtons());

        return profile;
    }

    _launchFirstAvailable(ids) {
        for (const id of ids) {
            if (Gio.DesktopAppInfo.new(id)) {
                launchDesktopId(id);
                return;
            }
        }
        console.warn(`[Pad2PS Dock] nenhum destes .desktop existe: ${ids.join(', ')}`);
    }

    _divider() {
        return new St.Widget({ style_class: 'pad2ps-profile-divider', height: 1, x_expand: true });
    }

    _profileLink(iconName, label, callback) {
        const button = new St.Button({
            style_class: 'pad2ps-profile-link',
            can_focus: false,
            reactive: true,
            track_hover: true,
            x_expand: true,
        });

        const box = new St.BoxLayout({ style_class: 'pad2ps-profile-link-box' });
        box.add_child(new St.Icon({ icon_name: iconName, icon_size: 16, y_align: Clutter.ActorAlign.CENTER }));
        box.add_child(new St.Label({
            text: label,
            x_expand: true,
            x_align: Clutter.ActorAlign.START,
            y_align: Clutter.ActorAlign.CENTER,
            style_class: 'pad2ps-profile-link-label',
        }));

        button.set_child(box);
        button.connect('clicked', callback);
        return button;
    }

    _activateApp(app) {
        this.close();
        try {
            app.activate();
        } catch (error) {
            console.warn(`[Pad2PS Dock] abrir ${app.get_id()}: ${error.message}`);
            try {
                app.open_new_window(-1);
            } catch {
                /* aplicativo não pode ser aberto */
            }
        }
    }

    /* ------------------------------------------------------------- teclado */

    _focusSearch() {
        if (!this._searchEntry)
            return;
        this._searchEntry.grab_key_focus();
    }

    _entryHasText() {
        return (this._searchEntry?.get_text().length ?? 0) > 0;
    }

    _onKeyEvent(event) {
        if (event.type() !== Clutter.EventType.KEY_PRESS)
            return Clutter.EVENT_PROPAGATE;

        const symbol = event.get_key_symbol();

        switch (symbol) {
        case Clutter.KEY_Escape:
            this.close();
            return Clutter.EVENT_STOP;
        case Clutter.KEY_Up:
            this._moveSelection(0, -1);
            return Clutter.EVENT_STOP;
        case Clutter.KEY_Down:
            this._moveSelection(0, 1);
            return Clutter.EVENT_STOP;
        case Clutter.KEY_Left:
            if (this._entryHasText())
                return Clutter.EVENT_PROPAGATE;
            this._moveSelection(-1, 0);
            return Clutter.EVENT_STOP;
        case Clutter.KEY_Right:
            if (this._entryHasText())
                return Clutter.EVENT_PROPAGATE;
            this._moveSelection(1, 0);
            return Clutter.EVENT_STOP;
        case Clutter.KEY_Return:
        case Clutter.KEY_KP_Enter:
            this._activateSelected();
            return Clutter.EVENT_STOP;
        default:
            return Clutter.EVENT_PROPAGATE;
        }
    }

    _moveSelection(deltaX, deltaY) {
        if (this._cells.length === 0)
            return;

        const columns = Math.max(1, this._columns);
        let next = this._selected;

        if (next < 0) {
            next = 0;
        } else if (deltaY !== 0) {
            const candidate = next + deltaY * columns;
            if (candidate >= 0 && candidate < this._cells.length)
                next = candidate;
            else if (deltaY > 0)
                next = this._cells.length - 1;
        } else if (deltaX !== 0) {
            const candidate = next + deltaX;
            if (candidate >= 0 && candidate < this._cells.length)
                next = candidate;
        }

        this._setSelection(next, true);
    }

    _setSelection(index, scrollToIt) {
        if (index < 0 || index >= this._cells.length)
            return;

        this._cells[this._selected]?.setSelected(false);
        this._selected = index;
        const cell = this._cells[index];
        cell?.setSelected(true);

        if (scrollToIt)
            this._scrollIntoView(cell);
    }

    _scrollIntoView(cell) {
        if (!cell || !this._bodyScroll)
            return;

        const [, cellY] = cell.actor.get_transformed_position();
        const [, holderY] = this._holder.get_transformed_position();
        const [, scrollY] = this._bodyScroll.get_transformed_position();

        const top = cellY - holderY;
        const height = this._bodyScroll.height;
        const adjustment = this._bodyScroll.vscroll_adjustment;
        if (!adjustment)
            return;

        const visibleTop = adjustment.value - (holderY - scrollY);
        const visibleBottom = visibleTop + height;

        if (top < visibleTop)
            adjustment.value = Math.max(0, adjustment.value - (visibleTop - top) - 16);
        else if (top + cell.actor.height > visibleBottom)
            adjustment.value += (top + cell.actor.height) - visibleBottom + 16;
    }

    _activateSelected() {
        if (this._cells.length === 0)
            return;

        const index = this._selected >= 0 ? this._selected : 0;
        const cell = this._cells[index];
        if (!cell)
            return;

        if (typeof cell.activate === 'function') {
            this.close();
            cell.activate();
            return;
        }

        this._activateApp(cell.app);
    }
}
