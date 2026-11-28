/*
* Pad2PS Dock — modification by the Pad2PS team (RbtSwift), 2026.
*
* This program is free software: you can redistribute it and/or modify
* it under the terms of the GNU General Public License as published by
* the Free Software Foundation, either version 3 of the License, or
* any later version.
*/

import St from 'gi://St';
import GLib from 'gi://GLib';
import Pango from 'gi://Pango';
import Clutter from 'gi://Clutter';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import { _, ngettext } from '../../i18n.js';
import { Settings } from '../../core/SettingsManager.js';
import { isActorAlive, setBoxVertical } from '../../core/Utils.js';


const CARD_MAX_HEIGHT = 132;
const CARD_MIN_HEIGHT = 64;
const MAX_VISIBLE_CARDS = 3;
const CARD_SPACING = 10;
const DOCK_GAP = 12;
const CLOSE_DELAY_MS = 220;

function cardWidth() {
    const size = Settings.contextMenuSize || 200;
    return Math.max(150, Math.min(220, size - 10));
}


/* Prévia das janelas ao passar o ponteiro, como o show-window-previews do
   Zorin Taskbar: cartões com miniatura ao vivo, clique ativa a janela e
   botão do meio fecha. Fica na camada de chrome, sem pegar foco de teclado
   nem pausar o zoom da dock. */
export class WindowPreviewPopup {
    constructor(dockUI) {
        this._dockUI = dockUI;
        this._box = null;
        this._app = null;
        this._windows = [];
        this._closeId = 0;
    }

    get visible() {
        return isActorAlive(this._box) && this._box.visible;
    }

    _ensureBox() {
        if (isActorAlive(this._box)) return this._box;

        this._box = new St.BoxLayout({
            style_class: 'pad2ps-window-preview',
            reactive: true,
            visible: false,
            track_hover: true,
            x_align: Clutter.ActorAlign.START,
            y_align: Clutter.ActorAlign.START,
        });
        setBoxVertical(this._box, true);
        this._box.set_style(`spacing: 8px;`);
        this._box.connect('enter-event', () => {
            this._cancelClose();
            return Clutter.EVENT_PROPAGATE;
        });
        this._box.connect('leave-event', () => {
            this.scheduleClose();
            return Clutter.EVENT_PROPAGATE;
        });
        this._box.connect('destroy', () => {
            this._cancelClose();
            this._box = null;
        });
        Main.layoutManager.addChrome(this._box, { affectsStruts: false });
        return this._box;
    }

    openFor(app, anchor) {
        if (!Settings.showAppsPreview || !app || !isActorAlive(anchor)) return;
        const windows = this._appWindows(app);
        if (windows.length === 0) {
            this.close();
            return;
        }

        this._cancelClose();
        if (this._app && this._app !== app) this._app.disconnectObject(this);
        this._app = app;
        this._anchor = anchor;
        app.connectObject('windows-changed', () => this._refresh(), this);

        const box = this._ensureBox();
        this._render(windows);

        box.show();
        this._reposition();
    }

    _appWindows(app) {
        try {
            return (app.get_windows() || []).filter(win => win && !win.is_skip_taskbar?.());
        } catch {
            return [];
        }
    }

    _render(windows) {
        this._windows = windows;
        const box = this._ensureBox();
        box.destroy_all_children();

        const header = new St.BoxLayout({ style: `spacing: 8px;`, x_expand: true });
        setBoxVertical(header, false);
        const appIcon = this._app.get_icon ? this._app.get_icon() : null;
        header.add_child(new St.Icon(appIcon
            ? { gicon: appIcon, icon_size: 18, y_align: Clutter.ActorAlign.CENTER }
            : { icon_name: 'application-x-executable', icon_size: 18, y_align: Clutter.ActorAlign.CENTER }));
        header.add_child(new St.Label({
            text: this._app.get_name ? this._app.get_name() : '',
            style_class: 'pad2ps-window-preview-app-name',
            x_expand: true,
            y_align: Clutter.ActorAlign.CENTER,
        }));
        header.add_child(new St.Label({
            text: ngettext('%d janela', '%d janelas', windows.length).format(windows.length),
            style_class: 'pad2ps-window-preview-count',
            y_align: Clutter.ActorAlign.CENTER,
        }));
        box.add_child(header);

        const row = new St.BoxLayout({ style: `spacing: ${CARD_SPACING}px;` });
        setBoxVertical(row, false);
        windows.forEach(win => row.add_child(this._createCard(win)));

        const width = cardWidth();
        const maxWidth = width * MAX_VISIBLE_CARDS + CARD_SPACING * (MAX_VISIBLE_CARDS - 1);
        const isScrollable = windows.length > MAX_VISIBLE_CARDS;
        const scroll = new St.ScrollView({
            hscrollbar_policy: isScrollable ? St.PolicyType.AUTOMATIC : St.PolicyType.NEVER,
            vscrollbar_policy: St.PolicyType.NEVER,
            overlay_scrollbars: true,
            enable_mouse_scrolling: true,
            style: isScrollable ? `max-width: ${maxWidth}px;` : '',
        });
        scroll.set_child(row);
        box.add_child(scroll);
    }

    _createCard(win) {
        const rect = typeof win.get_frame_rect === 'function' ? win.get_frame_rect() : null;
        const ratio = rect && rect.width > 0 ? rect.height / rect.width : 0.625;
        const width = cardWidth();
        const height = Math.max(CARD_MIN_HEIGHT, Math.min(CARD_MAX_HEIGHT, Math.round(width * ratio)));

        const thumb = new St.Widget({
            style_class: 'pad2ps-window-preview-thumb',
            layout_manager: new Clutter.BinLayout(),
            width,
            height,
            clip_to_allocation: true,
        });
        const cloneSource = win.get_compositor_private ? win.get_compositor_private() : null;
        if (cloneSource) {
            const clone = new Clutter.Clone({ source: cloneSource, reactive: false });
            clone.set_size(width, height);
            thumb.add_child(clone);
        } else {
            thumb.add_child(new St.Icon({
                icon_name: 'window-new-symbolic',
                icon_size: 28,
                x_align: Clutter.ActorAlign.CENTER,
                y_align: Clutter.ActorAlign.CENTER,
                style_class: 'pad2ps-window-preview-fallback',
            }));
        }

        const content = new St.BoxLayout({ style: 'spacing: 6px;', x_expand: true });
        setBoxVertical(content, true);
        content.add_child(thumb);
        const title = new St.Label({
            text: win.get_title() || _('Janela'),
            style_class: 'pad2ps-window-preview-title',
            x_align: Clutter.ActorAlign.START,
            width,
        });
        title.clutter_text.ellipsize = Pango.EllipsizeMode.END;
        content.add_child(title);

        const card = new St.Button({
            style_class: 'pad2ps-window-preview-card',
            child: content,
            reactive: true,
            can_focus: false,
            width: width + 16,
        });
        card.connect('clicked', () => this._activate(win));
        card.connect('button-release-event', (_actor, event) => {
            if (event.get_button() !== 2) return Clutter.EVENT_PROPAGATE;
            this._closeWindow(win);
            return Clutter.EVENT_STOP;
        });
        return card;
    }

    _activate(win) {
        this.close();
        const time = global.get_current_time();
        win.activate(time);
        Main.activateWindow(win);
    }

    _closeWindow(win) {
        win.delete(global.get_current_time());
        GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
            this._refresh();
            return GLib.SOURCE_REMOVE;
        });
    }

    _refresh() {
        if (!this.visible || !this._app) return;
        const windows = this._appWindows(this._app);
        if (windows.length === 0) {
            this.close();
            return;
        }
        this._render(windows);
        this._reposition();
    }

    _reposition() {
        if (!isActorAlive(this._box) || !isActorAlive(this._anchor)) return;

        const [ax, ay] = this._anchor.get_transformed_position();
        const [aw, ah] = this._anchor.get_transformed_size();
        const [, width] = this._box.get_preferred_width(-1);
        const [, height] = this._box.get_preferred_height(width);
        const monitor = Main.layoutManager.findMonitorForActor(this._anchor) || Main.layoutManager.primaryMonitor;
        const area = monitor ? Main.layoutManager.getWorkAreaForMonitor(monitor.index) : null;
        const dockPosition = this._dockUI?.dockPosition || 'BOTTOM';

        let x = ax + aw / 2 - width / 2;
        let y = ay - height - DOCK_GAP;

        if (dockPosition === 'TOP') {
            y = ay + ah + DOCK_GAP;
        } else if (dockPosition === 'LEFT') {
            x = ax + aw + DOCK_GAP;
            y = ay + ah / 2 - height / 2;
        } else if (dockPosition === 'RIGHT') {
            x = ax - width - DOCK_GAP;
            y = ay + ah / 2 - height / 2;
        }

        if (area) {
            x = Math.max(area.x + 4, Math.min(x, area.x + area.width - width - 4));
            y = Math.max(area.y + 4, Math.min(y, area.y + area.height - height - 4));
        }

        this._box.set_position(Math.round(x), Math.round(y));
    }

    scheduleClose(delay = CLOSE_DELAY_MS) {
        this._cancelClose();
        this._closeId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, delay, () => {
            this._closeId = 0;
            this.close();
            return GLib.SOURCE_REMOVE;
        });
    }

    _cancelClose() {
        if (!this._closeId) return;
        GLib.source_remove(this._closeId);
        this._closeId = 0;
    }

    close() {
        this._cancelClose();
        if (this._app) this._app.disconnectObject(this);
        this._app = null;
        this._windows = [];
        if (isActorAlive(this._box)) {
            this._box.hide();
            this._box.destroy_all_children();
        }
    }

    destroy() {
        this.close();
        if (isActorAlive(this._box)) this._box.destroy();
        this._box = null;
        this._dockUI = null;
    }
}
