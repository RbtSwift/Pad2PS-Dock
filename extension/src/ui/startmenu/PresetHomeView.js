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
import Clutter from 'gi://Clutter';
import AccountsService from 'gi://AccountsService';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as SystemActions from 'resource:///org/gnome/shell/misc/systemActions.js';
import * as UserWidget from 'resource:///org/gnome/shell/ui/userWidget.js';
import { gettext as _ } from 'resource:///org/gnome/shell/extensions/extension.js';

import { isActorAlive } from '../../core/Utils.js';
import { TimeoutTracker } from '../../core/TimeoutTracker.js';
import {
    vbox, hbox, label, button, iconButton, pillButton, sectionLabel, sectionHeader,
    appIcon, folderIcon, onSecondaryClick, edgeScrollView, AutoHideScrollbar, isKeyboardEvent,
    CONTENT_WIDTH, EDGE_PADDING,
} from './StartMenuWidgets.js';


const ROW_ICON_SIZE = 26;
const TILE_ICON_SIZE = 32;
const GNOME_ICON_SIZE = 54;
const GNOME_COLUMNS = 6;
const GNOME_PAGE_SIZE = GNOME_COLUMNS * 4;
const GNOME_SPACING = 4;
const PAGE_MS = 260;
const SIDE_COLUMN_WIDTH = 216;
const LIST_COLUMN_WIDTH = 320;
const SETTINGS_APP_ID = 'org.gnome.Settings.desktop';

const CATEGORY_RULES = [
    { id: 'internet', name: 'Internet', match: ['Network', 'WebBrowser', 'Email', 'Chat', 'InstantMessaging', 'FileTransfer', 'RemoteAccess', 'Feed'] },
    { id: 'office', name: 'Office', match: ['Office', 'WordProcessor', 'Spreadsheet', 'Presentation', 'Database', 'ProjectManagement'] },
    { id: 'media', name: 'Multimedia', match: ['AudioVideo', 'Audio', 'Video', 'Player', 'Music', 'TV', 'Recorder'] },
    { id: 'graphics', name: 'Graphics', match: ['Graphics', 'Photography', 'Publishing', 'Scanning', '2DGraphics', 'VectorGraphics', 'RasterGraphics'] },
    { id: 'development', name: 'Development', match: ['Development', 'IDE', 'Debugger', 'RevisionControl', 'Building', 'GUIDesigner', 'Profiling', 'Translation'] },
    { id: 'games', name: 'Games', match: ['Game', 'Emulator'] },
    { id: 'system', name: 'System', match: ['System', 'Settings', 'PackageManager', 'Security', 'Monitor', 'HardwareSettings', 'Screensaver'] },
    { id: 'utilities', name: 'Utilities', match: ['Utility', 'FileManager', 'Calculator', 'TextEditor', 'TerminalEmulator', 'Compression', 'Archiving', 'Accessibility', 'FileTools', 'Core'] },
];


function bodyHeight() {
    const monitor = Main.layoutManager.primaryMonitor;
    const height = monitor ? monitor.height : 720;
    return Math.round(Math.min(430, Math.max(260, height * 0.54)));
}

function letterOf(name) {
    const first = (name || '').trim().charAt(0).toUpperCase();
    return first || '#';
}

function sortedApps(apps) {
    return [...apps].sort((a, b) => a.get_name().localeCompare(b.get_name()));
}


export class PresetHomeView {
    constructor(menu) {
        this._menu = menu;
        this._style = menu.settings.get_string('start-menu-style');
        this._timers = new TimeoutTracker();
        this._scrollbars = [];
        this._systemActions = SystemActions.getDefault();
        this._user = null;
        this._pages = [];
        this._page = 0;
        this._pageButtons = [];
        this._activeCategory = 'all';
        this._apps = sortedApps(menu.data.installedApps());

        this.actor = vbox('spacing: 14px;', { x_expand: true, y_expand: true });

        if (this._style === 'windows7') this._buildWindows7();
        else if (this._style === 'windows10') this._buildWindows10();
        else this._buildGnome();

        this.actor.add_child(this._buildFooter());
    }

    get style() {
        return this._style;
    }

    _pinnedItems() {
        return this._menu.data.pinnedItems();
    }

    _appRow(app) {
        const content = hbox('spacing: 10px;', { x_expand: true, x_align: Clutter.ActorAlign.START });
        content.add_child(appIcon(app, ROW_ICON_SIZE));
        content.add_child(label(app.get_name(), 'pad2ps-start-app-name', { x_align: Clutter.ActorAlign.START, x_expand: true }));
        const row = button('pad2ps-start-row', content, () => this._menu.launchApp(app), this, {
            x_expand: true, x_align: Clutter.ActorAlign.FILL,
        });
        onSecondaryClick(row, (x, y) => this._menu.showContextMenu(this._menu.appMenuItems(app), x, y), this);
        return row;
    }

    _pinnedRow(item) {
        if (item.folder) {
            const content = hbox('spacing: 10px;', { x_expand: true, x_align: Clutter.ActorAlign.START });
            content.add_child(folderIcon(item.apps, ROW_ICON_SIZE));
            content.add_child(label(item.folder.name, 'pad2ps-start-app-name', { x_align: Clutter.ActorAlign.START, x_expand: true }));
            return button('pad2ps-start-row', content, () => this._menu.showFolder(item.key), this, {
                x_expand: true, x_align: Clutter.ActorAlign.FILL,
            });
        }
        return this._appRow(item.app);
    }

    _letteredList(apps) {
        const list = vbox('spacing: 1px;', { x_expand: true, x_align: Clutter.ActorAlign.START });
        let currentLetter = null;
        for (const app of apps) {
            const letter = letterOf(app.get_name());
            if (letter !== currentLetter) {
                currentLetter = letter;
                list.add_child(label(letter, 'pad2ps-start-letter', { x_align: Clutter.ActorAlign.START }));
            }
            list.add_child(this._appRow(app));
        }
        if (apps.length === 0) {
            list.add_child(label(_('No apps found'), 'pad2ps-start-empty', { x_align: Clutter.ActorAlign.START }));
        }
        return list;
    }

    _scrollBody(child, padding = EDGE_PADDING) {
        const view = edgeScrollView(child, padding);
        view.set_height(bodyHeight());
        this._scrollbars.push(new AutoHideScrollbar(view));
        return view;
    }

    _buildWindows7() {
        this.actor.add_child(sectionHeader(_('All apps'),
            pillButton(_('All apps'), 'go-next-symbolic', () => this._menu.showAllApps(), this, true)));

        const body = hbox('spacing: 18px;', { x_expand: true, y_expand: true });
        body.add_child(this._scrollBody(this._letteredList(this._apps), 12));

        const side = vbox(`spacing: 4px; width: ${SIDE_COLUMN_WIDTH}px;`, {
            x_align: Clutter.ActorAlign.START,
            x_expand: false,
        });
        side.add_child(sectionLabel(_('Pinned')));
        const pinned = this._pinnedItems();
        if (pinned.length === 0) {
            side.add_child(label(_('Pin apps from the All apps list'), 'pad2ps-start-meta', { x_align: Clutter.ActorAlign.START }));
        }
        pinned.slice(0, 8).forEach(item => side.add_child(this._pinnedRow(item)));

        side.add_child(sectionLabel(_('Places')));
        [
            [_('Documents'), 'folder-documents-symbolic', GLib.UserDirectory.DIRECTORY_DOCUMENTS],
            [_('Downloads'), 'folder-download-symbolic', GLib.UserDirectory.DIRECTORY_DOWNLOADS],
            [_('Pictures'), 'folder-pictures-symbolic', GLib.UserDirectory.DIRECTORY_PICTURES],
            [_('Music'), 'folder-music-symbolic', GLib.UserDirectory.DIRECTORY_MUSIC],
        ].forEach(([name, icon, dir]) => side.add_child(this._placeRow(name, icon, dir)));
        side.add_child(this._placeRow(_('Settings'), 'emblem-system-symbolic', null, SETTINGS_APP_ID));

        body.add_child(this._scrollBody(side, 4));
        this.actor.add_child(body);
    }

    _placeRow(name, icon, directory, appId = null) {
        const content = hbox('spacing: 10px;', { x_expand: true, x_align: Clutter.ActorAlign.START });
        content.add_child(new St.Icon({ icon_name: icon, icon_size: 18, x_align: Clutter.ActorAlign.START }));
        content.add_child(label(name, 'pad2ps-start-app-name', { x_align: Clutter.ActorAlign.START, x_expand: true }));
        return button('pad2ps-start-row', content, () => {
            if (appId) {
                this._menu.launchAppId(appId);
                return;
            }
            const path = GLib.get_user_special_dir(directory);
            if (path) this._menu.openUri(Gio.File.new_for_path(path).get_uri());
        }, this, { x_expand: true, x_align: Clutter.ActorAlign.FILL });
    }

    _buildWindows10() {
        this.actor.add_child(sectionHeader(_('Pinned'),
            pillButton(_('All apps'), 'go-next-symbolic', () => this._menu.showAllApps(), this, true)));

        const body = hbox('spacing: 18px;', { x_expand: true, y_expand: true });

        const listColumn = vbox(`spacing: 4px; width: ${LIST_COLUMN_WIDTH}px;`, { x_expand: false });
        listColumn.add_child(sectionLabel(_('All apps')));
        listColumn.add_child(this._scrollBody(this._letteredList(this._apps), 10));
        body.add_child(listColumn);

        const right = vbox('spacing: 10px;', { x_expand: true, x_align: Clutter.ActorAlign.FILL });
        right.add_child(sectionLabel(_('Tiles')));
        right.add_child(this._tileGrid(this._pinnedItems()));
        right.add_child(sectionHeader(_('Recent apps')));
        right.add_child(this._recentTiles());
        body.add_child(right);

        this.actor.add_child(body);
    }

    _tileGrid(items) {
        const grid = vbox('spacing: 6px;', { x_expand: true, x_align: Clutter.ActorAlign.START });
        const columns = 3;
        const width = Math.floor((CONTENT_WIDTH - LIST_COLUMN_WIDTH - 18 - 10 * (columns - 1)) / columns);
        let row = null;
        items.forEach((item, index) => {
            if (index % columns === 0) {
                row = hbox('spacing: 10px;', { x_align: Clutter.ActorAlign.START });
                grid.add_child(row);
            }
            const app = item.app;
            const content = hbox('spacing: 10px;', { x_expand: true, x_align: Clutter.ActorAlign.START });
            content.add_child(app ? appIcon(app, TILE_ICON_SIZE) : folderIcon(item.apps, TILE_ICON_SIZE));
            content.add_child(label(app ? app.get_name() : item.folder.name, 'pad2ps-start-cell-label', {
                x_expand: true, x_align: Clutter.ActorAlign.START,
            }));
            const tile = button('pad2ps-start-tile', content, () => {
                if (app) this._menu.launchApp(app);
                else this._menu.showFolder(item.key);
            }, this, { width });
            if (app) {
                onSecondaryClick(tile, (x, y) => this._menu.showContextMenu(this._menu.appMenuItems(app), x, y), this);
            }
            row.add_child(tile);
        });
        if (items.length === 0) {
            grid.add_child(label(_('Pin apps from the All apps list'), 'pad2ps-start-meta', { x_align: Clutter.ActorAlign.START }));
        }
        return grid;
    }

    _recentTiles() {
        const apps = this._menu.data.recentApps(6);
        if (apps.length === 0) return label(_('No recent apps yet'), 'pad2ps-start-meta', { x_align: Clutter.ActorAlign.START });
        const grid = vbox('spacing: 4px;', { x_expand: true, x_align: Clutter.ActorAlign.START });
        apps.forEach(app => grid.add_child(this._appRow(app)));
        return grid;
    }

    _buildGnome() {
        this._pillRow = hbox('spacing: 6px;', { x_expand: true, x_align: Clutter.ActorAlign.CENTER });
        this._categoryPills = [];
        this.actor.add_child(this._pillRow);

        this._pagerView = new St.Widget({
            layout_manager: new Clutter.BinLayout(),
            clip_to_allocation: true,
            reactive: true,
            x_expand: true,
            x_align: Clutter.ActorAlign.FILL,
            width: CONTENT_WIDTH,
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
    }

    _buildPills() {
        this._pillRow.destroy_all_children();
        this._categoryPills = [];
        const entries = [{ id: 'all', name: _('All') }, ...this._categoryGroups().map(group => ({ id: group.id, name: group.name }))];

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
            const categories = (app.get_categories() || '').split(';').filter(Boolean);
            const assigned = CATEGORY_RULES.find(rule => rule.match.some(name => categories.includes(name))) || null;
            const id = assigned ? assigned.id : 'other';
            const name = assigned ? _(assigned.name) : _('Other');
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
        const cellWidth = Math.floor((CONTENT_WIDTH - GNOME_SPACING * (GNOME_COLUMNS - 1)) / GNOME_COLUMNS);

        for (let pageIndex = 0; pageIndex < pageCount; pageIndex++) {
            const page = vbox(`spacing: ${GNOME_SPACING}px;`, { width: CONTENT_WIDTH });
            const slice = apps.slice(pageIndex * GNOME_PAGE_SIZE, (pageIndex + 1) * GNOME_PAGE_SIZE);
            for (let start = 0; start < slice.length; start += GNOME_COLUMNS) {
                const row = hbox(`spacing: ${GNOME_SPACING}px;`, { x_align: Clutter.ActorAlign.CENTER });
                slice.slice(start, start + GNOME_COLUMNS).forEach(app => row.add_child(this._gnomeCell(app, cellWidth)));
                page.add_child(row);
            }
            if (slice.length === 0) page.add_child(label(_('No apps found'), 'pad2ps-start-empty'));
            this._pager.add_child(page);
            this._pages.push(page);
        }

        this._page = Math.min(this._page, pageCount - 1);
        this._pager.translation_x = -this._page * CONTENT_WIDTH;
        this._buildDots();
    }

    _gnomeCell(app, width) {
        const content = vbox('spacing: 6px; padding: 10px 4px 8px;', { x_expand: true });
        content.add_child(appIcon(app, GNOME_ICON_SIZE));
        content.add_child(label(app.get_name(), 'pad2ps-start-cell-label', { x_align: Clutter.ActorAlign.CENTER }));
        const cell = button('pad2ps-start-item', content, () => this._menu.launchApp(app), this, { width });
        onSecondaryClick(cell, (x, y) => this._menu.showContextMenu(this._menu.appMenuItems(app), x, y), this);
        return cell;
    }

    _buildDots() {
        this._dots.destroy_all_children();
        this._dots.visible = this._pages.length > 1;
        this._pageButtons = this._pages.map((_page, index) => {
            const dot = new St.Button({
                style_class: 'pad2ps-start-page-dot',
                can_focus: false,
                accessible_name: _('Page %d').format(index + 1),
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
        this._pager.ease({ translation_x: -page * CONTENT_WIDTH, duration: PAGE_MS, mode: Clutter.AnimationMode.EASE_OUT_CUBIC });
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

    _buildFooter() {
        const footer = hbox(`spacing: 8px; padding-top: 6px; margin-right: ${EDGE_PADDING}px;`);

        const user = AccountsService.UserManager.get_default().get_user(GLib.get_user_name());
        this._user = user;
        this._avatar = new UserWidget.Avatar(user, { styleClass: 'pad2ps-start-avatar', iconSize: 36 });
        this._avatar.y_align = Clutter.ActorAlign.CENTER;
        this._userName = label('', 'pad2ps-start-user', { y_align: Clutter.ActorAlign.CENTER, x_expand: true });

        const syncUser = () => {
            this._avatar.update();
            this._userName.text = user.get_real_name() || user.get_user_name() || GLib.get_user_name();
        };
        user.connectObject('notify::is-loaded', syncUser, 'changed', syncUser, this);
        syncUser();

        footer.add_child(this._avatar);
        footer.add_child(this._userName);
        footer.add_child(iconButton('emblem-system-symbolic', _('Settings'), () => this._menu.launchAppId(SETTINGS_APP_ID), this));
        footer.add_child(iconButton('system-lock-screen-symbolic', _('Lock'), () => this._runAction(() => this._systemActions.activateLockScreen()), this));
        const power = iconButton('system-shutdown-symbolic', _('Power Off / Log Out'), () => this._showSessionMenu(power), this);
        power.add_style_class_name('pad2ps-start-power');
        footer.add_child(power);
        return footer;
    }

    _showSessionMenu(actor) {
        const actions = this._systemActions;
        const data = this._menu.data;
        const items = [
            [actions.can_switch_user, _('Switch User'), 'system-switch-user-symbolic', () => actions.activateSwitchUser()],
            [actions.can_suspend, _('Suspend'), 'media-playback-pause-symbolic', () => actions.activateSuspend()],
            [data.canHibernate, _('Hibernate'), 'document-save-symbolic', () => data.hibernate()],
            [actions.can_restart, _('Restart'), 'system-reboot-symbolic', () => actions.activateRestart()],
            [actions.can_power_off, _('Power Off'), 'system-shutdown-symbolic', () => actions.activatePowerOff()],
            [actions.can_logout, _('Log Out'), 'system-log-out-symbolic', () => actions.activateLogout()],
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
        if (this._style === 'gnome' && this._pages.length > 0) {
            const first = this._pages[0].get_first_child();
            if (first) {
                first.navigate_focus(null, St.DirectionType.TAB_FORWARD, false);
                return;
            }
        }
        if (isKeyboardEvent()) this.actor.navigate_focus(null, St.DirectionType.TAB_FORWARD, false);
    }

    destroy() {
        this._timers.destroy();
        this._timers = null;
        this._scrollbars.forEach(scrollbar => scrollbar.destroy());
        this._scrollbars = [];
        if (this._pagerView) this._pagerView.disconnectObject(this);
        if (this._user) this._user.disconnectObject(this);
        this._user = null;
        if (isActorAlive(this.actor)) this.actor.destroy();
        this.actor = null;
    }
}
