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


import St from 'gi://St';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GMenu from 'gi://GMenu';
import Shell from 'gi://Shell';
import Clutter from 'gi://Clutter';
import AccountsService from 'gi://AccountsService';
import * as SystemActions from 'resource:///org/gnome/shell/misc/systemActions.js';
import * as UserWidget from 'resource:///org/gnome/shell/ui/userWidget.js';
import { _ } from '../../i18n.js';

import { isActorAlive } from '../../core/Utils.js';
import { TimeoutTracker } from '../../core/TimeoutTracker.js';
import {
    vbox, hbox, label, button, iconButton, pillButton, sectionLabel, sectionHeader,
    appIcon, folderIcon, onSecondaryClick,
} from './StartMenuWidgets.js';


/* GNOME / iOS — 820 x 580, grade 6 x 4 */
const GNOME_ICON_SIZE = 48;
const GNOME_COLUMNS = 6;
const GNOME_ROWS = 4;
const GNOME_PAGE_SIZE = GNOME_COLUMNS * GNOME_ROWS;
const GNOME_SPACING = 4;
const GNOME_CELL_HEIGHT = 86;
const PAGE_MS = 260;

/* Windows 7 — 600 x 530. Como no ArcMenu, só a coluna de atalhos tem largura
   fixa: o painel esquerdo fica com o que sobra, então nenhuma conta de pixels
   precisa bater com a superfície do menu. */
const WIN7_RIGHT_WIDTH = 260;
const WIN7_ROW_HEIGHT = 32;
const WIN7_CATEGORY_HEIGHT = 40;
const WIN7_ICON_SIZE = 22;
const WIN7_LINK_ICON = 16;
const WIN7_POWER_SIZE = 34;
const WIN7_POWER_GAP = 12;
const WIN7_PINNED_MAX = 5;
const WIN7_CATEGORIES = [
    {
        id: 'accessories', name: 'Acessórios', icon: 'applications-accessories-symbolic',
        fallback: 'applications-utilities-symbolic', color: '#f4c95d',
        match: ['Acessórios', 'Accessibility', 'Calculator', 'TextEditor'],
        menus: ['Accessories', 'Accessibility'],
    },
    {
        id: 'graphics', name: 'Gráficos', icon: 'applications-graphics-symbolic',
        fallback: 'applications-graphics-symbolic', color: '#c084fc',
        match: ['Gráficos', 'Graphics', 'Photography', 'Publishing', 'Scanning', '2DGraphics', 'VectorGraphics', 'RasterGraphics'],
        menus: ['Graphics'],
    },
    {
        id: 'internet', name: 'Internet', icon: 'applications-internet-symbolic',
        fallback: 'network-workgroup-symbolic', color: '#60a5fa',
        match: ['Network', 'WebBrowser', 'Email', 'Chat', 'InstantMessaging', 'FileTransfer', 'RemoteAccess', 'Feed'],
        menus: ['Internet', 'Network'],
    },
    {
        id: 'games', name: 'Jogos', icon: 'applications-games-symbolic',
        fallback: 'applications-games-symbolic', color: '#fb923c',
        match: ['Jogos', 'Game', 'Emulator'],
        menus: ['Games'],
    },
    {
        id: 'media', name: 'Multimídia', icon: 'applications-multimedia-symbolic',
        fallback: 'applications-multimedia-symbolic', color: '#f472b6',
        match: ['Multimídia', 'AudioVideo', 'Audio', 'Video', 'Player', 'TV', 'Recorder'],
        menus: ['Multimedia', 'Sound'],
    },
    {
        id: 'office', name: 'Escritório', icon: 'applications-office-symbolic',
        fallback: 'x-office-document-symbolic', color: '#34d399',
        match: ['Escritório', 'Office', 'WordProcessor', 'Spreadsheet', 'Presentation', 'Database', 'ProjectManagement'],
        menus: ['Office'],
    },
    {
        id: 'system', name: 'Sistema', icon: 'applications-system-symbolic',
        fallback: 'applications-system-symbolic', color: '#38bdf8',
        match: ['System', 'Settings', 'Configurações', 'PackageManager', 'Security', 'Monitor', 'HardwareSettings', 'Screensaver'],
        menus: ['System', 'Settings', 'Administration'],
    },
    {
        id: 'utilities', name: 'Utilitários', icon: 'applications-utilities-symbolic',
        fallback: 'applications-utilities-symbolic', color: '#22d3ee',
        match: ['Utility', 'Utilitários', 'FileManager', 'TerminalEmulator', 'Compression', 'Archiving', 'FileTools', 'Development', 'Core'],
        menus: ['Utilities'],
    },
];

/* Windows 10 — 780 x 520 */
const WIN10_WIDTH = 780;
const WIN10_RAIL_WIDTH = 48;
const WIN10_LIST_WIDTH = 250;
const WIN10_TILES_WIDTH = 482;
const WIN10_LIST_ICON = 24;
const WIN10_TILE_ICON = 32;
const WIN10_TILE_MEDIUM = 136;
const WIN10_TILE_WIDE = 278;
const WIN10_TILE_HEIGHT = 90;
const WIN10_TILE_GAP = 6;

const SIDE_LINKS = [
    ['folder-home-symbolic', 'Pasta pessoal', GLib.UserDirectory.DIRECTORY_DOCUMENTS, null],
];

const CATEGORY_RULES = [
    { id: 'internet', name: 'Internet', match: ['Network', 'WebBrowser', 'Email', 'Chat', 'InstantMessaging', 'FileTransfer', 'RemoteAccess', 'Feed'] },
    { id: 'office', name: 'Escritório', match: ['Escritório', 'WordProcessor', 'Spreadsheet', 'Presentation', 'Database', 'ProjectManagement'] },
    { id: 'media', name: 'Multimídia', match: ['AudioVideo', 'Audio', 'Video', 'Player', 'Músicas', 'TV', 'Recorder'] },
    { id: 'graphics', name: 'Gráficos', match: ['Gráficos', 'Photography', 'Publishing', 'Scanning', '2DGraphics', 'VectorGraphics', 'RasterGraphics'] },
    { id: 'development', name: 'Development', match: ['Development', 'IDE', 'Debugger', 'RevisionControl', 'Building', 'GUIDesigner', 'Profiling', 'Translation'] },
    { id: 'games', name: 'Jogos', match: ['Game', 'Emulator'] },
    { id: 'system', name: 'System', match: ['System', 'Configurações', 'PackageManager', 'Security', 'Monitor', 'HardwareSettings', 'Screensaver'] },
    { id: 'utilities', name: 'Utilitários', match: ['Utility', 'FileManager', 'Calculadora', 'TextEditor', 'TerminalEmulator', 'Compression', 'Archiving', 'Accessibility', 'FileTools', 'Core'] },
];


function letterOf(name) {
    const first = (name || '').trim().charAt(0).toUpperCase();
    return first || '#';
}

function sortedApps(apps) {
    return [...apps].sort((a, b) => a.get_name().localeCompare(b.get_name()));
}

/* Shell.App não expõe categorias (nem sempre tem um desktop file): elas vêm
   do Gio.AppInfo. Sem isso o filtro por categoria estourava com
   "app.get_categories is not a function" e deixava o painel vazio. */
function appCategories(app) {
    if (!app || !app.get_app_info) return [];
    const info = app.get_app_info();
    const raw = info && typeof info.get_categories === 'function' ? info.get_categories() : '';
    return String(raw || '').split(';').map(name => name.trim()).filter(Boolean);
}

/* ArcMenu reads the XDG applications.menu tree, so an app counts for a category
   even when its desktop file leaves Categories empty (common in Flatpaks). */
/* A árvore é cara de montar, mas precisa acompanhar instalações/remoções de
   apps, então o cache tem prazo (o ArcMenu recarrega a cada abertura). */
const MENU_TREE_TTL_US = 60 * 1000000;
let menuTreeCache = null;
let menuTreeStamp = 0;

function applicationsMenuTree() {
    const now = GLib.get_monotonic_time();
    if (menuTreeCache && now - menuTreeStamp < MENU_TREE_TTL_US) return menuTreeCache;
    menuTreeCache = null;
    try {
        const tree = GMenu.Tree.new('applications.menu',
            GMenu.TreeFlags.SORT_DISPLAY_NAME | GMenu.TreeFlags.INCLUDE_EXCLUDED);
        tree.load_sync();
        menuTreeCache = tree;
        menuTreeStamp = now;
    } catch (_e) {
        menuTreeCache = null;
    }
    return menuTreeCache;
}

/* O StartMenu solta o cache ao ser destruído: sem isso a GMenu.Tree ficava viva
   depois do disable() da extensão. */
export function resetMenuTreeCache() {
    menuTreeCache = null;
    menuTreeStamp = 0;
}

/* GMenu is only partially introspected, so the tree walks with iterators. A
   entrada guarda o Gio.AppInfo: quando o índice do Shell está desatualizado,
   ele ainda permite montar um Shell.App para o app da categoria. */
function collectMenuEntries(directory, entries) {
    const iter = directory.iter();
    let type;
    while ((type = iter.next()) !== GMenu.TreeItemType.INVALID) {
        if (type === GMenu.TreeItemType.ENTRY) {
            const entry = iter.get_entry();
            try {
                entries.set(entry.get_desktop_file_id(), entry.get_app_info());
            } catch (_e) {
                /* entradas quebradas não podem derrubar a lista da categoria */
            }
        } else if (type === GMenu.TreeItemType.DIRECTORY) {
            collectMenuEntries(iter.get_directory(), entries);
        }
    }
    return entries;
}

function menuEntriesForCategory(names) {
    const entries = new Map();
    if (!names || names.length === 0) return entries;
    const tree = applicationsMenuTree();
    if (!tree) return entries;

    const wanted = names.map(name => name.toLocaleLowerCase());
    const root = tree.get_root_directory();
    let type;
    const iter = root.iter();
    while ((type = iter.next()) !== GMenu.TreeItemType.INVALID) {
        if (type !== GMenu.TreeItemType.DIRECTORY) continue;
        const directory = iter.get_directory();
        if (typeof directory.get_is_nodisplay === 'function' && directory.get_is_nodisplay()) continue;
        const menuId = (directory.get_menu_id() || '').toLocaleLowerCase();
        /* O id do menu é estável (Accessories), mas o nome exibido pode estar
           traduzido (Acessórios) — os dois precisam casar. */
        const display = typeof directory.get_name === 'function'
            ? (directory.get_name() || '').toLocaleLowerCase()
            : '';
        if (wanted.some(name => menuId.includes(name) || (display && display.includes(name))))
            collectMenuEntries(directory, entries);
    }
    return entries;
}


export class PresetHomeView {
    constructor(menu) {
        this._menu = menu;
        this._style = menu.settings.get_string('start-menu-style');
        this._timers = new TimeoutTracker();
        this._systemActions = SystemActions.getDefault();
        this._user = null;
        this._pages = [];
        this._page = 0;
        this._pageButtons = [];
        this._activeCategory = 'all';
        this._apps = sortedApps(menu.data.installedApps());
        this._win7Mode = 'categories';
        this._win7Category = null;
        this._win7Query = '';
        this._win7Mute = false;
        this._win7VisibleApps = [];
        this._railExpanded = false;

        const isWin = this._style === 'windows7' || this._style === 'windows10';
        this.actor = vbox(isWin ? 'spacing: 0;' : 'spacing: 14px;', { x_expand: true, y_expand: true });

        if (this._style === 'windows7') this._buildWindows7();
        else if (this._style === 'windows10') this._buildWindows10();
        else this._buildGnome();
    }

    get style() {
        return this._style;
    }

    _pinnedItems() {
        return this._menu.data.pinnedItems();
    }

    _userNameText() {
        const user = this._user;
        return (user && (user.get_real_name() || user.get_user_name())) || GLib.get_user_name();
    }

    _avatar(size, styleClass) {
        const user = AccountsService.UserManager.get_default().get_user(GLib.get_user_name());
        this._user = user;
        const avatar = new UserWidget.Avatar(user, { styleClass, iconSize: size });
        avatar.update();
        return avatar;
    }

    _win7Link(name, icon, onClick) {
        const content = hbox('spacing: 10px;', { x_expand: true });
        content.add_child(new St.Icon({
            icon_name: icon, icon_size: WIN7_LINK_ICON,
            style_class: 'pad2ps-win7-link-icon', y_align: Clutter.ActorAlign.CENTER,
        }));
        content.add_child(label(name, 'pad2ps-win7-link-label', {
            x_expand: true, x_align: Clutter.ActorAlign.START, y_align: Clutter.ActorAlign.CENTER,
        }));
        return button('pad2ps-win7-link', content, onClick, this, {
            x_expand: true, x_align: Clutter.ActorAlign.FILL, height: WIN7_ROW_HEIGHT,
        });
    }

    _appRow(app) {
        const content = hbox('spacing: 10px;', { x_expand: true, x_align: Clutter.ActorAlign.FILL });
        const icon = appIcon(app, WIN7_ICON_SIZE);
        icon.y_align = Clutter.ActorAlign.CENTER;
        content.add_child(icon);
        const name = label(app.get_name(), 'pad2ps-win7-label', {
            x_align: Clutter.ActorAlign.START, x_expand: true, y_align: Clutter.ActorAlign.CENTER,
        });
        content.add_child(name);
        const row = button('pad2ps-win7-row', content, () => this._menu.launchApp(app), this, {
            x_expand: true, x_align: Clutter.ActorAlign.FILL, height: WIN7_ROW_HEIGHT,
        });
        onSecondaryClick(row, (x, y) => this._win7AppMenu(app, x, y), this);
        this._menu.tooltip?.bind(row, name);
        return row;
    }

    /* ArcMenu agrupa a lista com um cabeçalho de letra simples; o ícone de
       pasta extra só ocupava espaço e quebrava o alinhamento das linhas. */
    _letteredTree(apps) {
        const list = vbox('spacing: 1px;', { x_expand: true, x_align: Clutter.ActorAlign.FILL });
        let currentLetter = null;
        for (const app of apps) {
            const letter = letterOf(app.get_name());
            if (letter !== currentLetter) {
                if (currentLetter !== null) {
                    list.add_child(new St.Widget({ style_class: 'pad2ps-start-letter-rule', x_expand: true }));
                }
                currentLetter = letter;
                list.add_child(label(letter, 'pad2ps-win7-letter', {
                    x_align: Clutter.ActorAlign.START, x_expand: true,
                }));
            }
            list.add_child(this._appRow(app));
        }
        if (apps.length === 0) {
            list.add_child(label(_('Nenhum app encontrado'), 'pad2ps-start-empty', { x_align: Clutter.ActorAlign.START }));
        }
        return list;
    }

    /* ------------------------------------------------------------ Windows 7 */

    _buildWindows7() {
        /* Sem largura nem altura fixas: a área de conteúdo do menu já define o
           tamanho, então as colunas acompanham e nada é cortado em telas
           baixas (antes o corpo tinha 528 px fixos e era clipado). */
        const body = hbox('spacing: 0;', { x_expand: true, y_expand: true });
        body.add_child(this._win7Left());
        body.add_child(this._win7Right());
        this.actor.add_child(body);
    }

    _win7Left() {
        const col = vbox('spacing: 0;', {
            style_class: 'pad2ps-win7-left',
            x_expand: true,
            x_align: Clutter.ActorAlign.FILL,
            y_expand: true,
        });

        /* Área de fixados no topo, como no menu do Windows 7 (e no Redmond do
           ArcMenu): some quando o usuário entra numa categoria ou pesquisa. */
        this._win7PinnedBox = vbox('spacing: 1px;', { x_expand: true });
        col.add_child(this._win7PinnedBox);
        this._win7PinnedDivider = new St.Widget({ style_class: 'pad2ps-win7-divider', x_expand: true });
        col.add_child(this._win7PinnedDivider);
        this._win7RefreshPinned();

        this._win7Body = new St.Widget({
            layout_manager: new Clutter.BinLayout(),
            style_class: 'pad2ps-win7-body',
            x_expand: true,
            y_expand: true,
            clip_to_allocation: true,
        });
        col.add_child(this._win7Body);
        this._win7FillList();

        col.add_child(new St.Widget({ style_class: 'pad2ps-win7-divider', x_expand: true }));

        const toggleContent = hbox('spacing: 8px;', { x_expand: true });
        this._win7ToggleIcon = new St.Icon({
            icon_name: 'go-next-symbolic', icon_size: 16,
            style_class: 'pad2ps-win7-accent-icon', y_align: Clutter.ActorAlign.CENTER,
        });
        toggleContent.add_child(this._win7ToggleIcon);
        toggleContent.add_child(label('', 'pad2ps-win7-toggle-label', {
            x_expand: true, x_align: Clutter.ActorAlign.START, y_align: Clutter.ActorAlign.CENTER,
        }));
        this._win7Toggle = button('pad2ps-win7-toggle', toggleContent, () => this._toggleWin7List(), this, {
            x_expand: true, x_align: Clutter.ActorAlign.FILL, height: WIN7_CATEGORY_HEIGHT,
        });
        col.add_child(this._win7Toggle);
        this._syncWin7Toggle();

        const entry = new St.Entry({
            style_class: 'pad2ps-win7-search',
            hint_text: _('Pesquisar programas...'),
            can_focus: true,
            x_expand: true,
        });
        entry.clutter_text.connectObject(
            'text-changed', () => {
                if (this._win7Mute) return;
                this._win7Query = entry.text.trim().toLocaleLowerCase();
                this._win7FillList();
                this._syncWin7Toggle();
            },
            'activate', () => this._activateWin7First(),
            'key-press-event', (_actor, event) => this._onWin7EntryKey(event),
            this
        );
        this._win7Entry = entry;
        col.add_child(entry);
        return col;
    }

    _onWin7EntryKey(event) {
        const symbol = event.get_key_symbol();
        if (symbol === Clutter.KEY_Down) {
            this._win7FocusList();
            return Clutter.EVENT_STOP;
        }
        /* Esc limpa a busca sem fechar o menu, como no menu do Windows. */
        if (symbol === Clutter.KEY_Escape && this._win7Entry.text) {
            this._win7ClearSearch();
            return Clutter.EVENT_STOP;
        }
        return Clutter.EVENT_PROPAGATE;
    }

    _win7FocusList() {
        if (!isActorAlive(this._win7Body)) return;
        this._win7Body.navigate_focus(null, St.DirectionType.TAB_FORWARD, false);
    }

    _win7EntryHasFocus() {
        const focus = global.stage.key_focus;
        return Boolean(focus) && Boolean(this._win7Entry) &&
            (focus === this._win7Entry || this._win7Entry.contains(focus));
    }

    _activateWin7First() {
        const app = this._win7VisibleApps[0];
        if (app) this._menu.launchApp(app);
    }

    filter(text) {
        const query = (text || '').trim().toLocaleLowerCase();
        if (this._style === 'windows10') this._filterWin10(query);
        else if (this._style === 'windows7') this._filterWin7(query);
    }

    _filterWin10(query) {
        if (!this._win10Scroll) return;
        const apps = query ? this._apps.filter(app => app.get_name().toLocaleLowerCase().includes(query)) : this._apps;
        this._win10Scroll.set_child(this._win10LetterList(apps));
    }

    _filterWin7(query) {
        this._win7Query = query;
        this._win7SetSearchText(query);
        this._win7FillList();
        this._syncWin7Toggle();
    }

    _win7FillList() {
        if (!isActorAlive(this._win7Body)) return;
        this._win7Body.destroy_all_children();

        const wrap = vbox('spacing: 2px;', { x_expand: true, y_expand: true });
        let apps = null;

        /* O "Voltar" entra antes de montar a lista: se a resolução de uma
           categoria falhar, o painel continua navegável em vez de ficar vazio. */
        if (this._win7Query) {
            wrap.add_child(this._win7Back(_('Voltar'), () => this._win7ClearSearch()));
            apps = this._win7SearchApps(this._win7Query);
            wrap.add_child(this._win7Scroll(this._letteredTree(apps)));
        } else if (this._win7Mode === 'category' && this._win7Category) {
            wrap.add_child(this._win7Back(_('Voltar'), () => this._win7ShowCategories()));
            apps = this._win7CategoryApps(this._win7Category);
            wrap.add_child(this._win7Scroll(this._letteredTree(apps)));
        } else if (this._win7Mode === 'all') {
            /* Neste modo o próprio botão do rodapé já vira "Voltar". */
            apps = this._apps;
            wrap.add_child(this._win7Scroll(this._letteredTree(apps)));
        } else {
            wrap.add_child(this._win7Scroll(this._win7CategoryList()));
        }

        this._win7VisibleApps = apps || [];
        this._win7Body.add_child(wrap);
        this._syncWin7Pinned();
    }

    _win7SearchApps(query) {
        return this._apps.filter(app => app.get_name().toLocaleLowerCase().includes(query));
    }

    _win7CategoryApps(category) {
        try {
            return this._appsForCategory(category);
        } catch (e) {
            console.warn(`[Pad2PS Dock] Falha ao listar ${category.id}:`, e.message);
            return sortedApps(this._apps.filter(app =>
                appCategories(app).some(name => category.match.includes(name))));
        }
    }

    _win7RefreshPinned() {
        if (!isActorAlive(this._win7PinnedBox)) return;
        this._win7PinnedBox.destroy_all_children();

        const items = this._pinnedItems().slice(0, WIN7_PINNED_MAX);
        for (const item of items) {
            if (item.app) this._win7PinnedBox.add_child(this._appRow(item.app));
            else if (item.folder) this._win7PinnedBox.add_child(this._win7FolderRow(item));
        }
        this._win7PinnedCount = items.length;
        this._syncWin7Pinned();
    }

    _win7FolderRow(item) {
        const content = hbox('spacing: 10px;', { x_expand: true, x_align: Clutter.ActorAlign.FILL });
        content.add_child(folderIcon(item.apps, WIN7_ICON_SIZE));
        const name = label(item.folder.name, 'pad2ps-win7-label', {
            x_align: Clutter.ActorAlign.START, x_expand: true, y_align: Clutter.ActorAlign.CENTER,
        });
        content.add_child(name);

        const row = button('pad2ps-win7-row', content, () => this._menu.showFolder(item.key), this, {
            x_expand: true, x_align: Clutter.ActorAlign.FILL, height: WIN7_ROW_HEIGHT,
        });
        this._menu.tooltip?.bind(row, name);
        return row;
    }

    _syncWin7Pinned() {
        const show = this._win7Mode === 'categories' && !this._win7Query && this._win7PinnedCount > 0;
        if (isActorAlive(this._win7PinnedBox)) this._win7PinnedBox.visible = show;
        if (isActorAlive(this._win7PinnedDivider)) this._win7PinnedDivider.visible = show;
    }

    /* O StartMenu chama refreshPinned() quando a lista de fixados muda. */
    refreshPinned() {
        this._win7RefreshPinned();
    }

    _win7Scroll(child) {
        const scroll = new St.ScrollView({
            style_class: 'pad2ps-win7-scroll',
            x_expand: true,
            y_expand: true,
            hscrollbar_policy: St.PolicyType.NEVER,
            vscrollbar_policy: St.PolicyType.AUTOMATIC,
            overlay_scrollbars: true,
        });
        scroll.set_child(child);
        return scroll;
    }

    _win7Back(text, onClick) {
        const content = hbox('spacing: 8px;', { x_expand: true });
        content.add_child(new St.Icon({
            icon_name: 'go-previous-symbolic', icon_size: 14,
            style_class: 'pad2ps-win7-accent-icon', y_align: Clutter.ActorAlign.CENTER,
        }));
        content.add_child(label(text, 'pad2ps-win7-back-label', {
            x_expand: true, x_align: Clutter.ActorAlign.START, y_align: Clutter.ActorAlign.CENTER,
        }));
        return button('pad2ps-win7-back', content, onClick, this, {
            x_expand: true, x_align: Clutter.ActorAlign.FILL, height: WIN7_ROW_HEIGHT,
        });
    }

    _win7CategoryList() {
        const list = vbox('spacing: 2px;', { x_expand: true, y_expand: true });
        for (const category of WIN7_CATEGORIES) {
            const content = hbox('spacing: 12px;', { x_expand: true });
            content.add_child(new St.Icon({
                icon_name: category.icon,
                fallback_icon_name: category.fallback,
                icon_size: WIN7_ICON_SIZE,
                style: `color: ${category.color};`,
                y_align: Clutter.ActorAlign.CENTER,
            }));
            content.add_child(label(_(category.name), 'pad2ps-win7-cat-name', {
                x_expand: true, x_align: Clutter.ActorAlign.START, y_align: Clutter.ActorAlign.CENTER,
            }));
            content.add_child(new St.Icon({
                icon_name: 'go-next-symbolic', icon_size: 14,
                style_class: 'pad2ps-win7-cat-arrow', y_align: Clutter.ActorAlign.CENTER,
            }));
            list.add_child(button('pad2ps-win7-cat', content, () => this._win7ShowCategory(category), this, {
                x_expand: true, x_align: Clutter.ActorAlign.FILL, height: WIN7_CATEGORY_HEIGHT,
            }));
        }
        return list;
    }

    /* A categoria escolhida à mão manda mais que a do desktop file e que a
       árvore de menus: o app aparece só na categoria que o usuário pediu. */
    _win7CategoryOverrides() {
        try {
            const map = this._menu.settings.get_value('win7-app-categories').deepUnpack();
            return map && typeof map === 'object' ? map : {};
        } catch (_e) {
            return {};
        }
    }

    _win7SetAppCategory(app, categoryId) {
        const id = app.get_id();
        if (!id) return;

        const overrides = this._win7CategoryOverrides();
        if (categoryId) overrides[id] = categoryId;
        else delete overrides[id];
        this._menu.settings.set_value('win7-app-categories', new GLib.Variant('a{ss}', overrides));

        this._win7FillList();
        this._syncWin7Toggle();
    }

    _win7AppMenu(app, x, y) {
        const items = this._menu.appMenuItems(app);
        if (app.get_id()) {
            items.push({
                text: _('Categoria no menu'),
                icon: 'view-list-symbolic',
                run: () => this._win7CategoryPicker(app, x, y),
            });
        }
        this._menu.showContextMenu(items, x, y);
    }

    _win7CategoryPicker(app, x, y) {
        const current = this._win7CategoryOverrides()[app.get_id()] || null;

        const items = [{
            text: current ? `   ${_('Categoria automática')}` : `✓ ${_('Categoria automática')}`,
            icon: 'emblem-default-symbolic',
            run: () => this._win7SetAppCategory(app, null),
        }];
        for (const category of WIN7_CATEGORIES) {
            const isCurrent = current === category.id;
            items.push({
                text: isCurrent ? `✓ ${_(category.name)}` : `   ${_(category.name)}`,
                icon: category.icon,
                run: () => this._win7SetAppCategory(app, category.id),
            });
        }
        this._menu.showContextMenu(items, x, y);
    }

    _appsForCategory(category) {
        const menuEntries = menuEntriesForCategory(category.menus);
        const overrides = this._win7CategoryOverrides();
        const appSystem = Shell.AppSystem.get_default();
        const seen = new Set();
        const apps = [];

        const add = app => {
            if (!app) return;
            const id = app.get_id();
            if (!id || seen.has(id)) return;
            const info = app.get_app_info ? app.get_app_info() : null;
            /* O ArcMenu só lista apps que aparecem em menus (should_show). */
            if (info && typeof info.should_show === 'function' && !info.should_show()) return;
            seen.add(id);
            apps.push(app);
        };

        for (const app of this._apps) {
            const override = overrides[app.get_id()];
            if (override) {
                if (override === category.id) add(app);
                continue;
            }
            if (appCategories(app).some(name => category.match.includes(name)) || menuEntries.has(app.get_id()))
                add(app);
        }

        /* Entries that only exist in the menu tree still resolve through Shell;
           when the Shell index is stale the GMenu app info builds the app. */
        for (const [id, info] of menuEntries) {
            if (overrides[id]) continue;
            let app = appSystem.lookup_app(id);
            if (!app && info) {
                try {
                    app = new Shell.App({ app_info: info });
                } catch (_e) {
                    app = null;
                }
            }
            add(app);
        }

        return sortedApps(apps);
    }

    _win7ShowCategory(category) {
        this._win7Mode = 'category';
        this._win7Category = category;
        this._win7Query = '';
        this._win7SetSearchText('');
        this._win7FillList();
        this._syncWin7Toggle();
    }

    _win7ShowCategories() {
        this._win7Mode = 'categories';
        this._win7Category = null;
        this._win7Query = '';
        this._win7SetSearchText('');
        this._win7FillList();
        this._syncWin7Toggle();
    }

    _win7ClearSearch() {
        this._win7Query = '';
        this._win7SetSearchText('');
        this._win7FillList();
        this._syncWin7Toggle();
        if (isActorAlive(this._win7Entry)) this._win7Entry.grab_key_focus();
    }

    _win7SetSearchText(text) {
        if (!this._win7Entry || this._win7Entry.text === text) return;
        this._win7Mute = true;
        this._win7Entry.text = text;
        this._win7Mute = false;
    }

    _toggleWin7List() {
        if (this._win7Mode === 'all') {
            this._win7ShowCategories();
            return;
        }
        this._win7Mode = 'all';
        this._win7Category = null;
        this._win7Query = '';
        this._win7SetSearchText('');
        this._win7FillList();
        this._syncWin7Toggle();
    }

    _syncWin7Toggle() {
        if (!this._win7Toggle) return;
        const isAll = this._win7Mode === 'all';
        this._win7ToggleIcon.icon_name = isAll ? 'go-previous-symbolic' : 'go-next-symbolic';
        this._win7Toggle.get_child().get_last_child().text = isAll ? _('Voltar') : _('Todos os Apps');
        /* Enquanto pesquisa, o menu de apps daria um passo para trás na busca. */
        this._win7Toggle.visible = !this._win7Query;
    }

    _win7Right() {
        const col = vbox('spacing: 0;', {
            style_class: 'pad2ps-win7-right',
            width: WIN7_RIGHT_WIDTH,
            x_expand: false,
            y_expand: true,
        });

        const head = hbox('spacing: 10px; margin-bottom: 10px;', { x_expand: true });
        head.add_child(this._avatar(40, 'pad2ps-win7-avatar'));
        const names = vbox('spacing: 1px;', { x_expand: true, y_align: Clutter.ActorAlign.CENTER });
        names.add_child(label(this._userNameText(), 'pad2ps-win7-user', { x_align: Clutter.ActorAlign.START }));
        names.add_child(label('Pad2PS OS', 'pad2ps-win7-badge', { x_align: Clutter.ActorAlign.START }));
        head.add_child(names);
        col.add_child(head);

        /* ArcMenu coloca os atalhos num ScrollView para que a coluna nunca
           estoure a altura do menu em telas baixas. */
        const links = vbox('spacing: 0;', { x_expand: true });
        const folders = [
            [_('Pasta pessoal'), 'user-home-symbolic', () => this._openWin7Path(GLib.get_home_dir())],
            [_('Área de trabalho'), 'user-desktop-symbolic', () => this._openSpecial(GLib.UserDirectory.DIRECTORY_DESKTOP)],
            [_('Documentos'), 'folder-documents-symbolic', () => this._openSpecial(GLib.UserDirectory.DIRECTORY_DOCUMENTS)],
            [_('Downloads'), 'folder-download-symbolic', () => this._openSpecial(GLib.UserDirectory.DIRECTORY_DOWNLOAD)],
            [_('Músicas'), 'folder-music-symbolic', () => this._openSpecial(GLib.UserDirectory.DIRECTORY_MUSIC)],
            [_('Imagens'), 'folder-pictures-symbolic', () => this._openSpecial(GLib.UserDirectory.DIRECTORY_PICTURES)],
            [_('Vídeos'), 'folder-videos-symbolic', () => this._openSpecial(GLib.UserDirectory.DIRECTORY_VIDEOS)],
        ];
        for (const [name, icon, onClick] of folders) links.add_child(this._win7Link(name, icon, onClick));

        links.add_child(new St.Widget({ style_class: 'pad2ps-win7-divider', x_expand: true }));

        links.add_child(this._win7Link(_('Programas'), 'system-software-install-symbolic',
            () => this._menu.launchAppId('org.gnome.Software.desktop')));
        links.add_child(this._win7Link(_('Configurações'), 'emblem-system-symbolic',
            () => this._menu.launchAppId('org.gnome.Settings.desktop')));
        links.add_child(this._win7Link(_('Aparência Pad2PS'), 'preferences-desktop-theme-symbolic',
            () => this._openPreferences()));

        col.add_child(this._win7Scroll(links));
        col.add_child(this._win7PowerRow());
        return col;
    }

    _win7PowerRow() {
        const box = vbox('spacing: 0;', { x_expand: true, y_expand: false });
        box.add_child(new St.Widget({ style_class: 'pad2ps-win7-divider', x_expand: true }));

        const power = hbox(`spacing: ${WIN7_POWER_GAP}px;`, { x_expand: true, x_align: Clutter.ActorAlign.CENTER });
        const actions = this._systemActions;
        [
            [actions.can_logout, _('Sair da sessão'), 'system-log-out-symbolic', () => actions.activateLogout()],
            [actions.can_lock_screen, _('Bloquear tela'), 'system-lock-screen-symbolic', () => actions.activateLockScreen()],
            [actions.can_restart, _('Reiniciar'), 'system-reboot-symbolic', () => actions.activateRestart()],
            [actions.can_power_off, _('Desligar'), 'system-shutdown-symbolic', () => actions.activatePowerOff()],
        ].filter(([available]) => available).forEach(([, name, icon, run]) => {
            power.add_child(button('pad2ps-win7-power', new St.Icon({ icon_name: icon, icon_size: 16 }),
                () => this._runAction(run), this, {
                    width: WIN7_POWER_SIZE, height: WIN7_POWER_SIZE, accessible_name: name,
                }));
        });

        /* O ArcMenu mostra todas as opções de energia; aqui elas ficam num
           menu extra para não espremer os quatro botões principais. */
        const more = button('pad2ps-win7-power', new St.Icon({ icon_name: 'view-more-symbolic', icon_size: 16 }),
            () => this._showSessionMenu(more), this, {
                width: WIN7_POWER_SIZE, height: WIN7_POWER_SIZE, accessible_name: _('Mais opções da sessão'),
            });
        power.add_child(more);

        box.add_child(power);
        return box;
    }

    _openWin7Path(path) {
        if (path) this._menu.openUri(Gio.File.new_for_path(path).get_uri());
    }

    _openPreferences() {
        const open = this._menu._dockUI ? this._menu._dockUI.openPrefsCallback : null;
        if (!open) return;
        this._menu.close();
        open();
    }

    /* ----------------------------------------------------------- Windows 10 */

    _buildWindows10() {
        const body = hbox('spacing: 0;', { x_expand: true, y_expand: true, width: WIN10_WIDTH });
        body.add_child(this._win10Rail());
        body.add_child(this._win10List());
        body.add_child(this._win10Tiles());
        this.actor.add_child(body);
    }

    _win10Rail() {
        this._rail = vbox('spacing: 2px;', {
            style_class: 'pad2ps-win10-rail',
            width: WIN10_RAIL_WIDTH,
            x_expand: false,
            y_expand: true,
        });

        const burger = button('pad2ps-win10-rail-btn', new St.Icon({ icon_name: 'open-menu-symbolic', icon_size: 18 }),
            () => this._showRailMenu(burger), this, { height: 44, width: WIN10_RAIL_WIDTH, accessible_name: _('Mais') });
        this._rail.add_child(burger);
        this._rail.add_child(new St.Widget({ y_expand: true }));

        this._rail.add_child(this._railButton('user-home-symbolic', _('Pasta pessoal'),
            () => this._menu.openUri(Gio.File.new_for_path(GLib.get_home_dir()).get_uri())));
        this._rail.add_child(this._railButton('document-open-symbolic', _('Documentos'),
            () => this._openSpecial(GLib.UserDirectory.DIRECTORY_DOCUMENTS)));
        this._rail.add_child(this._railButton('folder-pictures-symbolic', _('Imagens'),
            () => this._openSpecial(GLib.UserDirectory.DIRECTORY_PICTURES)));
        this._rail.add_child(this._railAvatar());
        this._rail.add_child(this._railButton('emblem-system-symbolic', _('Configurações'),
            () => this._menu.launchAppId('org.gnome.Settings.desktop')));
        this._rail.add_child(this._railButton('system-shutdown-symbolic', _('Energia'),
            actor => this._showSessionMenu(actor), 'pad2ps-start-power'));
        return this._rail;
    }

    _railButton(icon, name, onClick, extraClass = null) {
        const content = new St.Bin({
            x_expand: true,
            x_align: Clutter.ActorAlign.CENTER,
            child: new St.Icon({ icon_name: icon, icon_size: 18 }),
        });
        const btn = button(extraClass ? `pad2ps-win10-rail-btn ${extraClass}` : 'pad2ps-win10-rail-btn', content,
            () => onClick(btn), this, {
                height: 44, width: WIN10_RAIL_WIDTH, accessible_name: name, can_focus: true,
            });
        return btn;
    }

    /* O Windows 10 deixa a foto da conta na rail, junto do botão de energia. */
    _railAvatar() {
        const avatar = this._avatar(26, 'pad2ps-win10-avatar');
        const content = new St.Bin({
            x_expand: true,
            x_align: Clutter.ActorAlign.CENTER,
            child: avatar,
        });
        const btn = button('pad2ps-win10-rail-btn', content, () => this._showRailUserMenu(btn), this, {
            height: 44, width: WIN10_RAIL_WIDTH, accessible_name: _('Sua conta'), can_focus: true,
        });
        return btn;
    }

    _showRailUserMenu(actor) {
        const [x, y] = actor.get_transformed_position();
        const [width] = actor.get_transformed_size();
        this._menu.showContextMenu([
            { text: _('Configurações'), icon: 'emblem-system-symbolic', run: () => this._menu.launchAppId('org.gnome.Settings.desktop') },
            { text: _('Aparência Pad2PS'), icon: 'preferences-desktop-theme-symbolic', run: () => this._openPreferences() },
            { text: _('Bloquear'), icon: 'system-lock-screen-symbolic', run: () => this._runAction(() => this._systemActions.activateLockScreen()) },
            { text: _('Sair'), icon: 'system-log-out-symbolic', run: () => this._runAction(() => this._systemActions.activateLogout()) },
        ], x + width, y);
    }

    _openSpecial(directory) {
        const path = GLib.get_user_special_dir(directory);
        if (path) this._menu.openUri(Gio.File.new_for_path(path).get_uri());
    }

    /* Windows 10 opens the rail shortcuts in a small flyout, so the three
       columns inside the menu keep their exact widths. */
    _showRailMenu(actor) {
        const [x, y] = actor.get_transformed_position();
        const [width, height] = actor.get_transformed_size();
        const items = [
            { text: _('Pasta pessoal'), icon: 'user-home-symbolic', run: () => this._menu.openUri(Gio.File.new_for_path(GLib.get_home_dir()).get_uri()) },
            { text: _('Documentos'), icon: 'document-open-symbolic', run: () => this._openSpecial(GLib.UserDirectory.DIRECTORY_DOCUMENTS) },
            { text: _('Imagens'), icon: 'folder-pictures-symbolic', run: () => this._openSpecial(GLib.UserDirectory.DIRECTORY_PICTURES) },
            { text: _('Músicas'), icon: 'folder-music-symbolic', run: () => this._openSpecial(GLib.UserDirectory.DIRECTORY_MUSIC) },
            { text: _('Configurações'), icon: 'emblem-system-symbolic', run: () => this._menu.launchAppId('org.gnome.Settings.desktop') },
            { text: _('Desligar / Sair'), icon: 'system-shutdown-symbolic', run: () => this._showSessionMenu(actor) },
        ];
        this._menu.showContextMenu(items, x + width, y + height);
    }

    _win10List() {
        const col = vbox('spacing: 0;', {
            style_class: 'pad2ps-win10-list',
            width: WIN10_LIST_WIDTH,
            x_expand: false,
            y_expand: true,
        });

        const scroll = new St.ScrollView({
            x_expand: true,
            y_expand: true,
            hscrollbar_policy: St.PolicyType.NEVER,
            vscrollbar_policy: St.PolicyType.AUTOMATIC,
        });
        scroll.set_child(this._win10LetterList(this._apps));
        this._win10Scroll = scroll;
        col.add_child(scroll);
        return col;
    }

    _win10LetterList(apps) {
        const list = vbox('spacing: 0;', { x_expand: true });
        let currentLetter = null;
        for (const app of apps) {
            const letter = letterOf(app.get_name());
            if (letter !== currentLetter) {
                if (currentLetter !== null) {
                    list.add_child(new St.Widget({ style_class: 'pad2ps-start-letter-rule', x_expand: true }));
                }
                currentLetter = letter;
                list.add_child(label(letter, 'pad2ps-win10-letter', { x_align: Clutter.ActorAlign.START }));
            }
            const content = hbox('spacing: 8px;', { x_expand: true, x_align: Clutter.ActorAlign.START });
            content.add_child(appIcon(app, WIN10_LIST_ICON));
            const name = label(app.get_name(), 'pad2ps-win10-app', {
                x_align: Clutter.ActorAlign.START, x_expand: true, y_align: Clutter.ActorAlign.CENTER,
            });
            content.add_child(name);
            const row = button('pad2ps-win10-row', content, () => this._menu.launchApp(app), this, {
                x_expand: true, x_align: Clutter.ActorAlign.FILL, height: 36,
            });
            onSecondaryClick(row, (x, y) => this._menu.showContextMenu(this._menu.appMenuItems(app), x, y), this);
            this._menu.tooltip?.bind(row, name);
            list.add_child(row);
        }
        if (apps.length === 0) list.add_child(label(_('Nenhum app encontrado'), 'pad2ps-start-empty'));
        return list;
    }

    _win10Tiles() {
        const col = vbox('spacing: 10px;', {
            style_class: 'pad2ps-win10-tiles',
            width: WIN10_TILES_WIDTH,
            x_expand: true,
            y_expand: true,
        });

        const pinned = this._pinnedItems();
        const half = Math.ceil(pinned.length / 2);
        const groups = [
            { title: _('Produtividade'), items: pinned.slice(0, half) },
            { title: _('Jogos & Ecossistema Pad2PS'), items: pinned.slice(half) },
        ];

        for (const group of groups) {
            col.add_child(label(group.title, 'pad2ps-win10-group', { x_align: Clutter.ActorAlign.START }));
            col.add_child(this._tileGrid(group.items));
        }

        const scroll = new St.ScrollView({
            style_class: 'pad2ps-start-scroll',
            width: WIN10_TILES_WIDTH,
            x_expand: true,
            y_expand: true,
            hscrollbar_policy: St.PolicyType.NEVER,
            vscrollbar_policy: St.PolicyType.AUTOMATIC,
            overlay_scrollbars: true,
        });
        scroll.set_child(col);
        return scroll;
    }

    _tileGrid(items) {
        const grid = vbox(`spacing: ${WIN10_TILE_GAP}px;`, { x_expand: true, x_align: Clutter.ActorAlign.START });
        if (items.length === 0) {
            grid.add_child(label(_('Fixe apps pela lista Todos os apps'), 'pad2ps-start-meta', { x_align: Clutter.ActorAlign.START }));
            return grid;
        }

        let index = 0;
        let isFirstRow = true;
        while (index < items.length) {
            const row = hbox(`spacing: ${WIN10_TILE_GAP}px;`, { x_align: Clutter.ActorAlign.START });
            if (isFirstRow && items.length > 2) {
                row.add_child(this._tile(items[index], WIN10_TILE_WIDE, WIN10_TILE_HEIGHT, true));
                index += 1;
                isFirstRow = false;
                if (index < items.length) {
                    row.add_child(this._tile(items[index], WIN10_TILE_MEDIUM, WIN10_TILE_HEIGHT, false));
                    index += 1;
                }
            } else {
                for (let i = 0; i < 3 && index < items.length; i++) {
                    row.add_child(this._tile(items[index], WIN10_TILE_MEDIUM, WIN10_TILE_HEIGHT, false));
                    index += 1;
                }
            }
            grid.add_child(row);
        }
        return grid;
    }

    _tile(item, width, height, isWide) {
        const app = item.app ?? null;
        const content = new St.Widget({
            layout_manager: new Clutter.BinLayout(),
            width,
            height,
        });

        const icon = app ? appIcon(app, WIN10_TILE_ICON) : folderIcon(item.apps, WIN10_TILE_ICON);
        icon.x_align = Clutter.ActorAlign.CENTER;
        icon.y_align = Clutter.ActorAlign.CENTER;
        content.add_child(icon);

        content.add_child(label(app ? app.get_name() : item.folder.name, 'pad2ps-win10-tile-name', {
            x_align: Clutter.ActorAlign.START,
            y_align: Clutter.ActorAlign.END,
        }));

        const tile = button(isWide ? 'pad2ps-win10-tile pad2ps-win10-tile-wide' : 'pad2ps-win10-tile', content,
            () => {
                if (app) this._menu.launchApp(app);
                else this._menu.showFolder(item.key);
            }, this, { width, height });
        if (app) onSecondaryClick(tile, (x, y) => this._menu.showContextMenu(this._menu.appMenuItems(app), x, y), this);
        return tile;
    }

    /* ---------------------------------------------------------------- GNOME */

    _buildGnome() {
        this._pagerWidth = this._menu.contentWidth;
        this._pillRow = hbox('spacing: 6px; padding: 0 2px;', { x_expand: true, x_align: Clutter.ActorAlign.CENTER });
        this._categoryPills = [];

        this._pillScroll = new St.ScrollView({
            x_expand: true,
            hscrollbar_policy: St.PolicyType.EXTERNAL,
            vscrollbar_policy: St.PolicyType.NEVER,
            overlay_scrollbars: true,
            clip_to_allocation: true,
        });
        this._pillScroll.set_child(this._pillRow);
        this.actor.add_child(this._pillScroll);

        this._pagerView = new St.Widget({
            layout_manager: new Clutter.BinLayout(),
            clip_to_allocation: true,
            reactive: true,
            x_expand: true,
            x_align: Clutter.ActorAlign.FILL,
            y_expand: true,
            width: this._pagerWidth,
        });
        this._pagerView.connectObject('scroll-event', (_actor, event) => this._onPagerScroll(event), this);
        this._pager = hbox('spacing: 0;', { x_align: Clutter.ActorAlign.START, y_align: Clutter.ActorAlign.START });
        this._pagerView.add_child(this._pager);
        this._pagerView._revealChild = actor => this._showPageOf(actor);
        this.actor.add_child(this._pagerView);

        this._dots = hbox('spacing: 6px; padding-top: 2px;', { x_align: Clutter.ActorAlign.CENTER });
        this.actor.add_child(this._dots);

        this._buildPills();
        this._populatePager();
        this.actor.add_child(this._buildFooter());
    }

    _buildFooter() {
        const footer = hbox('spacing: 8px; padding-top: 6px;');
        footer.add_child(this._avatar(36, 'pad2ps-start-avatar'));
        this._userName = label(this._userNameText(), 'pad2ps-start-user', { y_align: Clutter.ActorAlign.CENTER, x_expand: true });
        footer.add_child(this._userName);
        footer.add_child(iconButton('emblem-system-symbolic', _('Configurações'), () => this._menu.launchAppId('org.gnome.Settings.desktop'), this));
        footer.add_child(iconButton('system-lock-screen-symbolic', _('Bloquear'), () => this._runAction(() => this._systemActions.activateLockScreen()), this));
        const power = iconButton('system-shutdown-symbolic', _('Desligar / Sair'), () => this._showSessionMenu(power), this);
        power.add_style_class_name('pad2ps-start-power');
        footer.add_child(power);
        return footer;
    }

    _buildPills() {
        this._pillRow.destroy_all_children();
        this._categoryPills = [];
        const entries = [{ id: 'all', name: _('Todas') }, ...this._categoryGroups().map(group => ({ id: group.id, name: group.name }))];

        entries.forEach(entry => {
            const pill = button('pad2ps-start-cat-pill', new St.Label({ text: entry.name }), () => this._selectCategory(entry.id), this, {
                can_focus: true,
            });
            pill._categoryId = entry.id;
            pill.checked = entry.id === this._activeCategory;
            this._categoryPills.push(pill);
            this._pillRow.add_child(pill);
        });
    }

    _categoryGroups() {
        const groups = new Map();
        for (const app of this._apps) {
            const categories = appCategories(app);
            const assigned = CATEGORY_RULES.find(rule => rule.match.some(name => categories.includes(name))) || null;
            const id = assigned ? assigned.id : 'other';
            const name = assigned ? _(assigned.name) : _('Outros');
            if (!groups.has(id)) groups.set(id, { id, name, apps: [] });
            groups.get(id).apps.push(app);
        }
        const order = [...CATEGORY_RULES.map(rule => rule.id), 'other'];
        return order.filter(id => groups.has(id)).map(id => groups.get(id));
    }

    _selectCategory(id) {
        if (id === this._activeCategory) return;
        this._activeCategory = id;
        for (const pill of this._categoryPills) pill.checked = pill._categoryId === id;
        this._populatePager();
    }

    _categoryApps() {
        if (this._activeCategory === 'all') return this._apps;
        const group = this._categoryGroups().find(entry => entry.id === this._activeCategory);
        return group ? group.apps : this._apps;
    }

    _populatePager() {
        this._pager.destroy_all_children();
        this._pages = [];
        const apps = this._categoryApps();
        const pageCount = Math.max(1, Math.ceil(apps.length / GNOME_PAGE_SIZE));
        const cellWidth = Math.floor((this._pagerWidth - GNOME_SPACING * (GNOME_COLUMNS - 1)) / GNOME_COLUMNS);

        for (let pageIndex = 0; pageIndex < pageCount; pageIndex++) {
            const page = vbox(`spacing: ${GNOME_SPACING}px;`, { width: this._pagerWidth });
            const slice = apps.slice(pageIndex * GNOME_PAGE_SIZE, (pageIndex + 1) * GNOME_PAGE_SIZE);
            for (let start = 0; start < slice.length; start += GNOME_COLUMNS) {
                const row = hbox(`spacing: ${GNOME_SPACING}px;`, { x_align: Clutter.ActorAlign.CENTER });
                slice.slice(start, start + GNOME_COLUMNS).forEach(app => row.add_child(this._gnomeCell(app, cellWidth)));
                page.add_child(row);
            }
            if (slice.length === 0) page.add_child(label(_('Nenhum app encontrado'), 'pad2ps-start-empty'));
            this._pager.add_child(page);
            this._pages.push(page);
        }

        this._page = Math.min(this._page, pageCount - 1);
        this._pager.translation_x = -this._page * this._pagerWidth;
        this._buildDots();
    }

    _gnomeCell(app, width) {
        const content = vbox('spacing: 6px; padding: 10px 4px 8px;', { x_expand: true });
        content.add_child(appIcon(app, GNOME_ICON_SIZE));
        const name = label(app.get_name(), 'pad2ps-start-cell-label', { x_align: Clutter.ActorAlign.CENTER });
        content.add_child(name);
        const cell = button('pad2ps-start-item', content, () => this._menu.launchApp(app), this, {
            width,
            height: GNOME_CELL_HEIGHT,
        });
        onSecondaryClick(cell, (x, y) => this._menu.showContextMenu(this._menu.appMenuItems(app), x, y), this);
        this._menu.tooltip?.bind(cell, name);
        return cell;
    }

    _buildDots() {
        this._dots.destroy_all_children();
        this._dots.visible = this._pages.length > 1;
        this._pageButtons = this._pages.map((_page, index) => {
            const dot = new St.Button({
                style_class: 'pad2ps-start-page-dot',
                can_focus: false,
                accessible_name: _('Página %d').format(index + 1),
                y_align: Clutter.ActorAlign.CENTER,
            });
            dot.connectObject('clicked', () => this._setPage(index), this);
            this._dots.add_child(dot);
            return dot;
        });
        this._syncDots();
    }

    _syncDots() {
        this._pageButtons.forEach((dot, index) => {
            dot.checked = index === this._page;
        });
    }

    _setPage(index) {
        const page = Math.max(0, Math.min(this._pages.length - 1, index));
        if (page === this._page) return false;
        this._page = page;
        this._pager.remove_transition('translation-x');
        this._pager.ease({ translation_x: -page * this._pagerWidth, duration: PAGE_MS, mode: Clutter.AnimationMode.EASE_OUT_CUBIC });
        this._syncDots();
        return true;
    }

    _showPageOf(actor) {
        const index = this._pages.findIndex(page => page.contains(actor));
        if (index >= 0) this._setPage(index);
    }

    _onPagerScroll(event) {
        if (this._pages.length < 2) return Clutter.EVENT_PROPAGATE;
        const direction = event.get_scroll_direction();
        let step = 0;
        if (direction === Clutter.ScrollDirection.UP || direction === Clutter.ScrollDirection.LEFT) step = -1;
        else if (direction === Clutter.ScrollDirection.DOWN || direction === Clutter.ScrollDirection.RIGHT) step = 1;
        else if (direction === Clutter.ScrollDirection.SMOOTH) {
            const [dx, dy] = event.get_scroll_delta();
            step = Math.sign(Math.abs(dx) > Math.abs(dy) ? dx : dy);
        }
        if (step === 0) return Clutter.EVENT_PROPAGATE;
        this._setPage(this._page + step);
        return Clutter.EVENT_STOP;
    }

    _showSessionMenu(actor) {
        const actions = this._systemActions;
        const data = this._menu.data;
        const items = [
            [actions.can_switch_user, _('Trocar de usuário'), 'system-switch-user-symbolic', () => actions.activateSwitchUser()],
            [actions.can_suspend, _('Suspender'), 'media-playback-pause-symbolic', () => actions.activateSuspend()],
            [data.canHibernate, _('Hibernar'), 'document-save-symbolic', () => data.hibernate()],
            [actions.can_restart, _('Reiniciar'), 'system-reboot-symbolic', () => actions.activateRestart()],
            [actions.can_power_off, _('Desligar'), 'system-shutdown-symbolic', () => actions.activatePowerOff()],
            [actions.can_logout, _('Sair'), 'system-log-out-symbolic', () => actions.activateLogout()],
            [actions.can_lock_screen, _('Bloquear'), 'system-lock-screen-symbolic', () => actions.activateLockScreen()],
        ].filter(([available]) => available).map(([, text, icon, run]) => ({ text, icon, run: () => this._runAction(run) }));

        const [x, y] = actor.get_transformed_position();
        const [width, height] = actor.get_transformed_size();
        this._menu.showContextMenu(items, x + width / 2, y + height / 2);
    }

    _runAction(run) {
        this._menu.close();
        run();
    }

    focusFirst() {
        /* O menu Windows 7 esconde a busca do topo: o foco precisa ir para o
           campo dentro do painel, senão digitar não fazia nada ao abrir. */
        if (isActorAlive(this._win7Entry)) {
            this._win7Entry.grab_key_focus();
            this._win7Entry.clutter_text.set_cursor_position(-1);
            return;
        }
        if (this._style === 'gnome' && this._pages.length > 0) {
            const first = this._pages[0].get_first_child();
            if (first) {
                first.navigate_focus(null, St.DirectionType.TAB_FORWARD, false);
                return;
            }
        }
        /* O Windows 10 também não tem a busca do topo: o foco precisa entrar
           na lista, senão o menu fica sem teclado nenhum. */
        this.actor.navigate_focus(null, St.DirectionType.TAB_FORWARD, false);
    }

    /* ArcMenu manda teclas imprimíveis para o campo de busca mesmo com uma
       linha focada, então digitar em qualquer lugar do menu pesquisa. */
    handleKeyPress(event) {
        if (!isActorAlive(this._win7Entry) || this._win7EntryHasFocus()) return false;

        const symbol = event.get_key_symbol();
        if (symbol === Clutter.KEY_BackSpace) {
            if (!this._win7Entry.text) return false;
            this._win7Entry.grab_key_focus();
            const text = this._win7Entry.text.slice(0, -1);
            this._win7SetSearchText(text);
            this._filterWin7(text.trim().toLocaleLowerCase());
            return true;
        }
        if (symbol === Clutter.KEY_Up) {
            this._win7Entry.grab_key_focus();
            return true;
        }

        const state = event.get_state();
        const blocked = Clutter.ModifierType.CONTROL_MASK | Clutter.ModifierType.ALT_MASK | Clutter.ModifierType.SUPER_MASK;
        if (state & blocked) return false;
        if (Clutter.keysym_to_unicode(symbol) === 0) return false;

        this._win7Entry.grab_key_focus();
        return this._win7Entry.clutter_text.event(event, false);
    }

    /* Setas dentro da lista: ArcMenu navega pela caixa de aplicativos. */
    handleNavigation(event) {
        if (!isActorAlive(this._win7Body)) return false;

        const symbol = event.get_key_symbol();
        const directions = new Map([
            [Clutter.KEY_Up, St.DirectionType.UP],
            [Clutter.KEY_Down, St.DirectionType.DOWN],
            [Clutter.KEY_Left, St.DirectionType.LEFT],
            [Clutter.KEY_Right, St.DirectionType.RIGHT],
        ]);
        const direction = directions.get(symbol);
        if (direction === undefined) return false;

        const focus = global.stage.key_focus;
        if (!focus || !this._win7Body.contains(focus)) {
            if (symbol === Clutter.KEY_Down) {
                this._win7FocusList();
                return true;
            }
            return false;
        }

        this._win7Body.navigate_focus(focus, direction, true);
        return true;
    }

    destroy() {
        this._timers.destroy();
        this._timers = null;
        if (this._pagerView) this._pagerView.disconnectObject(this);
        if (this._win7Entry) this._win7Entry.clutter_text.disconnectObject(this);
        if (this._user) this._user.disconnectObject(this);
        this._user = null;
        if (isActorAlive(this.actor)) this.actor.destroy();
        this.actor = null;
    }
}
