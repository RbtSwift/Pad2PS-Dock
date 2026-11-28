// Histórico da área de transferência (dde-clipboard) em popover.
// Coleta texto e links com St.Clipboard; itens podem ser fixados, copiados
// de volta e removidos.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import GLib from 'gi://GLib';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

const MAX_ITEMS = 20;
const POLL_MS = 900;

let storeInstance = null;

export class ClipboardStore {
    static getDefault() {
        if (!storeInstance)
            storeInstance = new ClipboardStore();
        return storeInstance;
    }

    constructor() {
        this._items = [];
        this._listeners = new Set();
        this._timer = 0;
        this._last = '';
        this._refs = 0;
    }

    acquire() {
        this._refs++;
        if (this._timer)
            return;
        this._poll();
        this._timer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, POLL_MS, () => {
            this._poll();
            return GLib.SOURCE_CONTINUE;
        });
    }

    release() {
        this._refs = Math.max(0, this._refs - 1);
        if (this._refs === 0)
            this._stop();
    }

    _stop() {
        if (this._timer) {
            GLib.source_remove(this._timer);
            this._timer = 0;
        }
    }

    get items() {
        return this._items;
    }

    connect(callback) {
        this._listeners.add(callback);
        return callback;
    }

    disconnect(callback) {
        this._listeners.delete(callback);
    }

    _emit() {
        for (const listener of this._listeners) {
            try {
                listener(this._items);
            } catch (e) {
                logError(e, 'Pad2PS: falha ao atualizar o histórico da área de transferência');
            }
        }
    }

    _poll() {
        let text = '';
        try {
            text = St.Clipboard.get_default().get_text(St.ClipboardType.CLIPBOARD) ?? '';
        } catch (e) {
            return;
        }
        if (!text || text === this._last)
            return;
        this._last = text;
        if (this._items.some(item => item.text === text))
            return;
        this._items.unshift({
            id: `${Date.now()}`,
            text,
            link: /^https?:\/\/\S+$/.test(text.trim()),
            pinned: false,
        });
        while (this._items.length > MAX_ITEMS) {
            const index = this._items.map(item => item.pinned).lastIndexOf(false);
            if (index < 0)
                break;
            this._items.splice(index, 1);
        }
        this._emit();
    }

    copy(item) {
        try {
            St.Clipboard.get_default().set_text(St.ClipboardType.CLIPBOARD, item.text);
            this._last = item.text;
            return true;
        } catch (e) {
            return false;
        }
    }

    togglePin(item) {
        item.pinned = !item.pinned;
        this._items.sort((a, b) => Number(b.pinned) - Number(a.pinned));
        this._emit();
    }

    remove(item) {
        this._items = this._items.filter(entry => entry !== item);
        this._emit();
    }

    clear() {
        this._items = [];
        this._emit();
    }

    destroy() {
        this._refs = 0;
        this._stop();
        this._items = [];
        this._listeners.clear();
        storeInstance = null;
    }
}

export const ClipboardButton = GObject.registerClass(class ClipboardButton extends St.Button {
    constructor(settings, {arrowSide}) {
        super({style_class: 'pad2ps-indicator pad2ps-clipboard', can_focus: true});
        this._settings = settings;
        this._arrowSide = arrowSide;
        this._menu = null;

        this.set_child(new St.Icon({
            icon_name: 'edit-paste-symbolic',
            icon_size: 16,
        }));

        this._store = ClipboardStore.getDefault();
        this._store.acquire();
        this._storeListener = this._store.connect(() => this._refreshBadge());
        this._refreshBadge();

        this.connect('clicked', () => this._toggle());
    }

    _refreshBadge() {
        const count = this._store.items.length;
        this.remove_style_class_name('has-items');
        if (count > 0)
            this.add_style_class_name('has-items');
    }

    _toggle() {
        if (!this._menu) {
            this._menu = new PopupMenu.PopupMenu(this, 0.5, this._arrowSide);
            Main.uiGroup.add_child(this._menu.actor);
            this._menu.actor.add_style_class_name('pad2ps-clipboard-menu');
            this._menu.box.add_style_class_name('pad2ps-clipboard-box');
            this._menu.box.set_width(340);
            this._menu.connect('open-state-changed', (menu, open) => {
                if (!open) {
                    this._menu?.destroy();
                    this._menu = null;
                }
            });
            this._render();
        }
        this._menu.toggle();
    }

    _render() {
        const box = this._menu.box;
        box.add_child(new St.Label({
            text: 'Área de Transferência',
            style_class: 'pad2ps-clipboard-title',
        }));

        const list = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            style_class: 'pad2ps-clipboard-list',
        });

        if (this._store.items.length === 0) {
            list.add_child(new St.Label({
                text: 'Nada copiado ainda',
                style_class: 'pad2ps-clipboard-empty',
            }));
        }

        for (const item of this._store.items.slice(0, 8)) {
            const row = new St.BoxLayout({
                orientation: Clutter.Orientation.HORIZONTAL,
                style_class: 'pad2ps-clipboard-row',
            });

            const label = new St.Label({
                text: item.text.trim().slice(0, 120),
                style_class: 'pad2ps-clipboard-text',
                x_expand: true,
            });
            label.clutter_text.line_wrap = true;
            label.clutter_text.ellipsize = 3;
            row.add_child(label);

            const pin = new St.Button({
                style_class: 'pad2ps-clipboard-action',
                can_focus: true,
                child: new St.Icon({
                    icon_name: item.pinned ? 'starred-symbolic' : 'non-starred-symbolic',
                    icon_size: 14,
                }),
            });
            pin.connect('clicked', () => {
                this._store.togglePin(item);
                this._rebuild();
            });
            row.add_child(pin);

            const remove = new St.Button({
                style_class: 'pad2ps-clipboard-action',
                can_focus: true,
                child: new St.Icon({icon_name: 'edit-delete-symbolic', icon_size: 14}),
            });
            remove.connect('clicked', () => {
                this._store.remove(item);
                this._rebuild();
            });
            row.add_child(remove);

            row.connect('button-press-event', (actor, event) => {
                if (event.get_button() === 1 && this._store.copy(item)) {
                    this._menu?.close();
                    return Clutter.EVENT_STOP;
                }
                return Clutter.EVENT_PROPAGATE;
            });
            list.add_child(row);
        }

        box.add_child(list);

        const footer = new St.BoxLayout({
            orientation: Clutter.Orientation.HORIZONTAL,
            style_class: 'pad2ps-clipboard-footer',
        });
        const clear = new St.Button({
            label: 'Limpar tudo',
            style_class: 'pad2ps-clipboard-clear',
            can_focus: true,
        });
        clear.connect('clicked', () => {
            this._store.clear();
            this._rebuild();
        });
        footer.add_child(clear);
        box.add_child(footer);
    }

    _rebuild() {
        if (!this._menu)
            return;
        while (this._menu.box.get_first_child())
            this._menu.box.remove_child(this._menu.box.get_first_child());
        this._render();
    }

    destroy() {
        this._store.disconnect(this._storeListener);
        this._store.release();
        this._menu?.destroy();
        this._menu = null;
        super.destroy();
    }
});
