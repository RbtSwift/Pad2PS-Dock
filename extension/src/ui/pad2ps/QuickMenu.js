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
import Shell from 'gi://Shell';
import Clutter from 'gi://Clutter';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import { _ } from '../../i18n.js';

import { hexToRgba, isActorAlive } from '../../core/Utils.js';


const MENU_WIDTH = 268;
const SCREEN_MARGIN = 8;
const ANIMATION_MS = 160;
const GNOME_SETTINGS_ID = 'org.gnome.Settings.desktop';

const PAD2PS_APPS = [
    { id: 'io.github.rbtswift.Pad2PS', name: 'Pad2PS Controller', fallback: 'input-gaming-symbolic' },
    { id: 'io.github.rbtswift.Pad2PSLauncher', name: 'Pad2PS Launcher', fallback: 'applications-utilities-symbolic' },
    { id: 'com.rbtswift.pad2psconnect', name: 'Pad2PS Connect', fallback: 'network-wireless-symbolic' },
];


function logoFile() {
    const iconsDir = Gio.File.new_for_uri(import.meta.url)
        .get_parent()
        .get_parent()
        .get_parent()
        .get_parent()
        .get_child('icons');
    for (const name of ['pad2ps-dock.svg', 'logo.svg']) {
        const file = iconsDir.get_child(name);
        if (file.query_exists(null)) return file;
    }
    return null;
}


export function showPad2PSQuickMenu(dockUI, sourceActor) {
    if (dockUI._pad2psQuickMenu && dockUI._pad2psQuickMenu.isOpen) {
        dockUI._pad2psQuickMenu.close();
        return;
    }
    const menu = new Pad2PSQuickMenu(dockUI, sourceActor);
    dockUI._pad2psQuickMenu = menu;
    menu.open();
}


class Pad2PSQuickMenu {
    constructor(dockUI, sourceActor) {
        this._dockUI = dockUI;
        this._source = sourceActor;
        this._grab = null;
        this._isOpen = false;

        this._overlay = new St.Widget({ style_class: 'pad2ps-quick-overlay', reactive: true, visible: false });
        this._box = new St.BoxLayout({
            style_class: 'pad2ps-quick-menu',
            reactive: true,
            vertical: true,
            style: `width: ${MENU_WIDTH}px;`,
        });
        this._overlay.add_child(this._box);
        Main.uiGroup.add_child(this._overlay);

        this._overlay.connectObject(
            'captured-event', (_actor, event) => this._onCapturedEvent(event),
            'key-press-event', (_actor, event) => this._onKeyPress(event),
            this
        );
        Main.overview.connectObject('showing', () => this.close(), this);
        Main.sessionMode.connectObject('updated', () => this.close(), this);
    }

    get isOpen() {
        return this._isOpen;
    }

    _onCapturedEvent(event) {
        const type = event.type();
        if (type !== Clutter.EventType.BUTTON_PRESS && type !== Clutter.EventType.TOUCH_BEGIN) {
            return Clutter.EVENT_PROPAGATE;
        }
        const target = global.stage.get_event_actor(event);
        if (target && this._box.contains(target)) return Clutter.EVENT_PROPAGATE;
        this.close();
        return Clutter.EVENT_STOP;
    }

    _onKeyPress(event) {
        if (event.get_key_symbol() !== Clutter.KEY_Escape) return Clutter.EVENT_PROPAGATE;
        this.close();
        return Clutter.EVENT_STOP;
    }

    _header() {
        const header = new St.BoxLayout({ style_class: 'pad2ps-quick-header', vertical: false });
        const file = logoFile();
        header.add_child(file
            ? new St.Icon({ gicon: new Gio.FileIcon({ file }), icon_size: 26, y_align: Clutter.ActorAlign.CENTER })
            : new St.Icon({ icon_name: 'applications-system-symbolic', icon_size: 22, y_align: Clutter.ActorAlign.CENTER }));

        const text = new St.BoxLayout({ vertical: true, x_expand: true });
        text.add_child(new St.Label({ text: 'Pad2PS', style_class: 'pad2ps-quick-title' }));
        text.add_child(new St.Label({ text: _('Ecossistema e ajustes da dock'), style_class: 'pad2ps-quick-meta' }));
        header.add_child(text);
        return header;
    }

    _item(iconName, gicon, text, onClick) {
        const content = new St.BoxLayout({ style_class: 'pad2ps-quick-item-content', vertical: false });
        content.add_child(gicon
            ? new St.Icon({ gicon, icon_size: 18, y_align: Clutter.ActorAlign.CENTER })
            : new St.Icon({ icon_name: iconName, icon_size: 18, y_align: Clutter.ActorAlign.CENTER }));
        content.add_child(new St.Label({ text, y_align: Clutter.ActorAlign.CENTER, x_expand: true }));

        const item = new St.Button({
            style_class: 'pad2ps-quick-item',
            child: content,
            can_focus: true,
            x_expand: true,
            x_align: Clutter.ActorAlign.FILL,
        });
        item.connectObject('clicked', () => {
            this.close();
            onClick();
        }, this);
        return item;
    }

    _separator() {
        return new St.Widget({ style_class: 'pad2ps-quick-sep', x_expand: true });
    }

    _populate() {
        this._box.destroy_all_children();
        this._box.add_child(this._header());
        this._box.add_child(this._separator());

        const appSystem = Shell.AppSystem.get_default();
        for (const entry of PAD2PS_APPS) {
            const app = appSystem.lookup_app(entry.id);
            if (app) {
                this._box.add_child(this._item(null, app.get_icon(), _(entry.name), () => app.activate()));
                continue;
            }
            const missing = this._item(entry.fallback, null, `${_(entry.name)} · ${_('não instalado')}`, () => {});
            missing.add_style_class_name('pad2ps-quick-item-missing');
            this._box.add_child(missing);
        }

        this._box.add_child(this._separator());
        this._box.add_child(this._item('preferences-system-symbolic', null, _('Configurações da dock'), () => {
            if (this._dockUI.openPrefsCallback) this._dockUI.openPrefsCallback();
        }));
        this._box.add_child(this._item('emblem-system-symbolic', null, _('Configurações do GNOME'), () => {
            const settingsApp = appSystem.lookup_app(GNOME_SETTINGS_ID);
            if (settingsApp) {
                settingsApp.activate();
                return;
            }
            try {
                GLib.spawn_command_line_async('gnome-control-center');
            } catch (e) {
                console.warn('[Pad2PS Dock] Could not open GNOME Settings:', e.message);
            }
        }));
    }

    _applyTheme() {
        const settings = this._dockUI.settings;
        if (!settings) return;
        const fill = settings.get_string('background-color') || '#16161f';
        const stroke = hexToRgba(settings.get_string('stroke-color') || '#ffffff', 0.12);
        this._box.set_style(
            `width: ${MENU_WIDTH}px; ` +
            `background-color: ${hexToRgba(fill, 0.98)}; ` +
            `border: 1px solid ${stroke}; ` +
            'border-radius: 18px; padding: 8px; spacing: 2px;'
        );
    }

    _reposition() {
        if (!isActorAlive(this._source) || !isActorAlive(this._box)) return;

        const [sx, sy] = this._source.get_transformed_position();
        const [sw, sh] = this._source.get_transformed_size();
        const [, bw] = this._box.get_preferred_width(-1);
        const [, bh] = this._box.get_preferred_height(bw);
        const gap = 12;
        const monitor = Main.layoutManager.findMonitorForActor(this._source) || Main.layoutManager.primaryMonitor;
        const dockPosition = this._dockUI.dockPosition;

        let x = sx + sw / 2 - bw / 2;
        let y = sy - bh - gap;
        if (dockPosition === 'TOP') y = sy + sh + gap;
        else if (dockPosition === 'LEFT') { x = sx + sw + gap; y = sy + sh / 2 - bh / 2; }
        else if (dockPosition === 'RIGHT') { x = sx - bw - gap; y = sy + sh / 2 - bh / 2; }

        if (monitor) {
            x = Math.min(Math.max(x, monitor.x + SCREEN_MARGIN), monitor.x + monitor.width - SCREEN_MARGIN - bw);
            y = Math.min(Math.max(y, monitor.y + SCREEN_MARGIN), monitor.y + monitor.height - SCREEN_MARGIN - bh);
        }
        this._box.set_position(Math.round(x), Math.round(y));
    }

    open() {
        if (this._isOpen || !isActorAlive(this._overlay)) return;
        this._isOpen = true;

        this._populate();
        this._applyTheme();
        this._overlay.set_position(0, 0);
        this._overlay.set_size(global.stage.width, global.stage.height);
        Main.uiGroup.set_child_above_sibling(this._overlay, null);
        this._overlay.show();
        this._grab = Main.pushModal(this._overlay, { actionMode: Shell.ActionMode.POPUP });

        this._reposition();
        this._box.remove_all_transitions();
        this._box.opacity = 0;
        this._box.ease({ opacity: 255, duration: ANIMATION_MS, mode: Clutter.AnimationMode.EASE_OUT_QUAD });
        global.stage.set_key_focus(this._box);
    }

    close() {
        if (!this._isOpen) return;
        this._isOpen = false;

        if (this._grab) {
            Main.popModal(this._grab);
            this._grab = null;
        }
        if (isActorAlive(this._overlay)) this._overlay.hide();
        if (this._dockUI) {
            this._dockUI._pad2psQuickClosedAt = Date.now();
            if (this._dockUI._pad2psQuickMenu === this) this._dockUI._pad2psQuickMenu = null;
        }
        this.destroy();
    }

    destroy() {
        if (!this._overlay) return;
        Main.overview.disconnectObject(this);
        Main.sessionMode.disconnectObject(this);
        this._overlay.disconnectObject(this);
        this._overlay.destroy();
        this._overlay = null;
        this._box = null;
        this._source = null;
    }
}
