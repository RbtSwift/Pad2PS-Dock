// Ícone de aplicativo da dock: indicador DDE, menu de contexto e DND.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

export const AppButton = GObject.registerClass(class AppButton extends St.Button {
    constructor(entry, {settings, iconSize, orientation, onDragMove, onDragEnd, isPinned}) {
        super({
            style_class: 'pad2ps-app',
            can_focus: true,
            reactive: true,
            track_hover: true,
        });
        this._entry = entry;
        this._settings = settings;
        this._app = entry.app;
        this._onDragMove = onDragMove;
        this._onDragEnd = onDragEnd;
        this._pinned = isPinned;
        this._signalIds = [];

        this._inner = new St.BoxLayout({
            orientation: orientation === Clutter.Orientation.HORIZONTAL
                ? Clutter.Orientation.VERTICAL
                : Clutter.Orientation.HORIZONTAL,
            style_class: 'pad2ps-app-inner',
        });
        this.set_child(this._inner);

        this._icon = new St.Icon({
            gicon: entry.icon,
            icon_size: iconSize,
            style_class: 'pad2ps-app-icon',
            fallback_icon_name: 'application-x-executable',
        });
        this._indicator = new St.Widget({
            style_class: 'pad2ps-app-indicator',
            y_align: Clutter.ActorAlign.CENTER,
            x_align: Clutter.ActorAlign.CENTER,
        });
        this._inner.add_child(this._icon);
        this._inner.add_child(this._indicator);

        this.connect('clicked', () => this.activate());
        this.connect('button-press-event', (actor, event) => this._onButtonPress(event));

        // DND manual: Clutter.DragAction não existe mais no Clutter do Shell 51.
        this._pressed = false;
        this._dragging = false;
        this._pressX = 0;
        this._pressY = 0;
        this.connect('motion-event', (actor, event) => {
            if (!this._pressed)
                return Clutter.EVENT_PROPAGATE;
            const [x, y] = event.get_coords();
            if (!this._dragging && Math.hypot(x - this._pressX, y - this._pressY) > 10)
                this._dragging = true;
            if (this._dragging) {
                this._onDragMove?.(this, x, y);
                return Clutter.EVENT_STOP;
            }
            return Clutter.EVENT_PROPAGATE;
        });
        this.connect('button-release-event', () => {
            this._pressed = false;
            if (this._dragging) {
                this._dragging = false;
                this._onDragEnd?.(this);
                return Clutter.EVENT_STOP;
            }
            return Clutter.EVENT_PROPAGATE;
        });

        this._menu = null;
        this.updateState();
    }

    get entry() {
        return this._entry;
    }

    get pinned() {
        return this._pinned;
    }

    setPinned(value) {
        this._pinned = value;
    }

    setIconSize(size) {
        this._icon.icon_size = size;
    }

    activate() {
        if (!this._app)
            return;
        try {
            this._app.activate();
        } catch (e) {
            logError(e, `Pad2PS: não foi possível ativar ${this._entry.id}`);
        }
    }

    _onButtonPress(event) {
        const button = event.get_button();
        if (button === 1) {
            const [x, y] = event.get_coords();
            this._pressed = true;
            this._dragging = false;
            this._pressX = x;
            this._pressY = y;
            return Clutter.EVENT_PROPAGATE;
        }
        if (button === 2) {
            this._app?.open_new_window(-1);
            return Clutter.EVENT_STOP;
        }
        if (button === 3) {
            this.openMenu();
            return Clutter.EVENT_STOP;
        }
        return Clutter.EVENT_PROPAGATE;
    }

    openMenu() {
        if (this._menu) {
            this._menu.destroy();
            this._menu = null;
        }
        const menu = new PopupMenu.PopupMenu(this, 0.5, St.Side.BOTTOM);
        menu.actor.add_style_class_name('pad2ps-context-menu');
        Main.uiGroup.add_child(menu.actor);
        menu.actor.hide();
        menu.connect('open-state-changed', (popup, open) => {
            if (!open) {
                popup.destroy();
                if (this._menu === popup)
                    this._menu = null;
            }
        });

        const pinItem = new PopupMenu.PopupMenuItem(
            this._pinned ? 'Desafixar da dock' : 'Fixar na dock');
        pinItem.connect('activate', () => {
            this._settings.togglePinned(this._entry.id);
            menu.close();
        });
        menu.addMenuItem(pinItem);

        const newWindow = new PopupMenu.PopupMenuItem('Nova janela');
        newWindow.setSensitive(this._app != null);
        newWindow.connect('activate', () => {
            this._app?.open_new_window(-1);
            menu.close();
        });
        menu.addMenuItem(newWindow);

        if (this._app && this._app.get_windows().length > 0) {
            const quit = new PopupMenu.PopupMenuItem('Encerrar');
            quit.connect('activate', () => {
                this._app.request_quit();
                menu.close();
            });
            menu.addMenuItem(quit);
        }

        this._menu = menu;
        menu.open();
    }

    updateState() {
        let running = false;
        let focused = false;
        try {
            const windows = this._app?.get_windows() ?? [];
            running = windows.length > 0;
            const focus = global.display.focus_window;
            focused = Boolean(focus && focus.get_gtk_application_id() === this._entry.id);
        } catch (e) {
            running = false;
        }

        this._indicator.remove_style_class_name('running');
        this._indicator.remove_style_class_name('focused');
        if (running)
            this._indicator.add_style_class_name('running');
        if (focused)
            this._indicator.add_style_class_name('focused');

        this.remove_style_class_name('pad2ps-app-running');
        if (running)
            this.add_style_class_name('pad2ps-app-running');
    }

    destroy() {
        this._menu?.destroy();
        this._menu = null;
        for (const id of this._signalIds) {
            try {
                this._app?.disconnect(id);
            } catch (e) {
                /* ignore */
            }
        }
        this._signalIds = [];
        super.destroy();
    }
});
