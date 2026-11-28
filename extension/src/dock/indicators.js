// Indicadores rápidos da dock: layout de teclado, bateria (UPower),
// notificações, lixeira e os toggles de rede/volume/energia.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {emptyTrash, openTrash} from '../core/actions.js';

function makeButton(styleClass, child) {
    const button = new St.Button({style_class: `pad2ps-indicator ${styleClass}`, can_focus: true});
    button.set_child(child);
    return button;
}

/* --------------------------------------------------------------- teclado */
export const KeyboardLayoutIndicator = GObject.registerClass(class KeyboardLayoutIndicator extends St.Button {
    constructor(settings) {
        super({style_class: 'pad2ps-indicator pad2ps-keyboard', can_focus: true});
        this._settings = settings;
        this._iface = new Gio.Settings({schema_id: 'org.gnome.desktop.input-sources'});
        this._label = new St.Label({text: '—', style_class: 'pad2ps-keyboard-label'});
        this.set_child(this._label);

        this._ids = [
            this._iface.connect('changed::mru-sources', () => this._update()),
            this._iface.connect('changed::sources', () => this._update()),
        ];
        this._update();
        this.connect('clicked', () => this._cycle());
    }

    _sources() {
        return this._iface.get_value('sources').deepUnpack().map(entry => [entry[0], entry[1]]);
    }

    _activeIndex() {
        const mru = this._iface.get_value('mru-sources').deepUnpack();
        const sources = this._sources();
        for (const candidate of mru) {
            const index = sources.findIndex(source =>
                source[0] === candidate[0] && source[1] === candidate[1]);
            if (index >= 0)
                return index;
        }
        return 0;
    }

    _label_for(source) {
        if (!source)
            return '—';
        const [, id] = source;
        const text = String(id);
        if (text.includes('('))
            return text.slice(text.indexOf('(') + 1, text.indexOf(')')).slice(0, 3);
        return text.slice(0, 3);
    }

    _update() {
        const sources = this._sources();
        if (sources.length <= 1) {
            this.hide();
            return;
        }
        this.show();
        this._label.text = this._label_for(sources[this._activeIndex()]);
    }

    _cycle() {
        const sources = this._sources();
        if (sources.length < 2)
            return;
        const current = this._activeIndex();
        const next = sources[(current + 1) % sources.length];
        const rest = sources.filter((source, index) => index !== (current + 1) % sources.length);
        const mru = [next, ...this._iface.get_value('mru-sources').deepUnpack()
            .filter(entry => !(entry[0] === next[0] && entry[1] === next[1]))];
        try {
            this._iface.set_value('mru-sources', new GLib.Variant('a(sas)', mru));
        } catch (e) {
            logError(e, 'Pad2PS: não foi possível trocar o layout de teclado');
        }
        void rest;
        this._update();
    }

    destroy() {
        for (const id of this._ids) {
            try {
                this._iface.disconnect(id);
            } catch (e) {
                /* ignore */
            }
        }
        this._ids = [];
        super.destroy();
    }
});

/* --------------------------------------------------------------- bateria */
export const BatteryIndicator = GObject.registerClass(class BatteryIndicator extends St.Button {
    constructor(settings) {
        super({style_class: 'pad2ps-indicator pad2ps-battery', can_focus: true});
        this._settings = settings;
        this._box = new St.BoxLayout({
            orientation: Clutter.Orientation.HORIZONTAL,
            style_class: 'pad2ps-battery-box',
        });
        this._icon = new St.Icon({icon_name: 'battery-good-symbolic', icon_size: 16});
        this._label = new St.Label({text: '', style_class: 'pad2ps-battery-label'});
        this._box.add_child(this._icon);
        this._box.add_child(this._label);
        this.set_child(this._box);
        this.hide();

        this._proxy = null;
        this._propsId = 0;
        this._load();
    }

    _load() {
        Gio.DBusProxy.new_for_bus(
            Gio.BusType.SYSTEM, Gio.DBusProxyFlags.NONE, null,
            'org.freedesktop.UPower', '/org/freedesktop/UPower/devices/DisplayDevice',
            'org.freedesktop.UPower.Device', null,
            (source, result) => {
                try {
                    this._proxy = source.new_for_bus_finish(result);
                    this._propsId = this._proxy.connect('g-properties-changed', () => this._update());
                    this._update();
                } catch (e) {
                    this.hide();
                }
            });
    }

    _value(name, fallback) {
        try {
            const variant = this._proxy?.get_cached_property(name);
            return variant ? variant.deepUnpack() : fallback;
        } catch (e) {
            return fallback;
        }
    }

    _update() {
        const present = Boolean(this._value('IsPresent', false));
        if (!present) {
            this.hide();
            return;
        }
        const percent = Math.round(this._value('Percentage', 0));
        const state = this._value('State', 0);
        const charging = state === 1 || state === 2;
        this._label.text = `${percent}%`;
        this._icon.icon_name = charging
            ? 'battery-good-charging-symbolic'
            : percent <= 20 ? 'battery-caution-symbolic'
            : percent <= 60 ? 'battery-good-symbolic'
            : 'battery-full-symbolic';
        this.show();
    }

    destroy() {
        try {
            this._proxy?.disconnect(this._propsId);
        } catch (e) {
            /* ignore */
        }
        this._proxy = null;
        super.destroy();
    }
});

/* ---------------------------------------------------------- notificações */
export const NotificationIndicator = GObject.registerClass(class NotificationIndicator extends St.Button {
    constructor(settings) {
        super({style_class: 'pad2ps-indicator pad2ps-notifications', can_focus: true});
        this._settings = settings;
        this._box = new St.BoxLayout({
            orientation: Clutter.Orientation.HORIZONTAL,
            style_class: 'pad2ps-notification-box',
        });
        this._icon = new St.Icon({icon_name: 'preferences-system-notifications-symbolic', icon_size: 16});
        this._count = new St.Label({text: '0', style_class: 'pad2ps-notification-count'});
        this._box.add_child(this._icon);
        this._box.add_child(this._count);
        this.set_child(this._box);

        this._timer = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 2, () => {
            this._update();
            return GLib.SOURCE_CONTINUE;
        });
        this._update();

        this.connect('clicked', () => {
            try {
                if (Main.messageTray?.toggle)
                    Main.messageTray.toggle();
                else
                    Main.panel.statusArea.dateMenu?.menu?.toggle();
            } catch (e) {
                /* bandeja indisponível */
            }
        });
    }

    _update() {
        let count = 0;
        try {
            const sources = Main.messageTray?._sources ?? [];
            for (const source of sources)
                count += source?.notifications?.length ?? 0;
        } catch (e) {
            count = 0;
        }
        this._count.text = count > 99 ? '99+' : String(count);
        this.remove_style_class_name('has-notifications');
        if (count > 0)
            this.add_style_class_name('has-notifications');
    }

    destroy() {
        if (this._timer) {
            GLib.source_remove(this._timer);
            this._timer = 0;
        }
        super.destroy();
    }
});

/* --------------------------------------------------------------- lixeira */
export const TrashIndicator = GObject.registerClass(class TrashIndicator extends St.Button {
    constructor(settings, {arrowSide}) {
        super({style_class: 'pad2ps-indicator pad2ps-trash', can_focus: true});
        this._settings = settings;
        this._arrowSide = arrowSide;
        this._menu = null;

        this._box = new St.BoxLayout({
            orientation: Clutter.Orientation.HORIZONTAL,
            style_class: 'pad2ps-trash-box',
        });
        this._icon = new St.Icon({icon_name: 'user-trash-symbolic', icon_size: 16});
        this._count = new St.Label({text: '', style_class: 'pad2ps-trash-count'});
        this._box.add_child(this._icon);
        this._box.add_child(this._count);
        this.set_child(this._box);

        this._timer = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 5, () => {
            this._update();
            return GLib.SOURCE_CONTINUE;
        });
        this._update();

        this.connect('clicked', () => openTrash());
        this.connect('button-press-event', (actor, event) => {
            if (event.get_button() !== 3)
                return Clutter.EVENT_PROPAGATE;
            this._openMenu();
            return Clutter.EVENT_STOP;
        });
    }

    _countItems() {
        try {
            const trash = Gio.File.new_for_uri('trash:///');
            const enumerator = trash.enumerate_children('standard::name',
                Gio.FileQueryInfoFlags.NONE, null);
            let count = 0;
            while (count < 100) {
                const info = enumerator.next_file(null);
                if (!info)
                    break;
                count++;
            }
            enumerator.close(null);
            return count;
        } catch (e) {
            return 0;
        }
    }

    _update() {
        const count = this._countItems();
        this._count.text = count === 0 ? '' : String(count);
        this._icon.icon_name = count === 0 ? 'user-trash-symbolic' : 'user-trash-full-symbolic';
    }

    _openMenu() {
        if (this._menu) {
            this._menu.destroy();
            this._menu = null;
        }
        const menu = new PopupMenu.PopupMenu(this, 0.5, this._arrowSide);
        menu.actor.add_style_class_name('pad2ps-context-menu');
        Main.uiGroup.add_child(menu.actor);
        const open = new PopupMenu.PopupMenuItem('Abrir lixeira');
        open.connect('activate', () => {
            openTrash();
            menu.close();
        });
        menu.addMenuItem(open);
        const empty = new PopupMenu.PopupMenuItem('Esvaziar lixeira');
        empty.connect('activate', () => {
            emptyTrash();
            menu.close();
        });
        menu.addMenuItem(empty);
        menu.connect('open-state-changed', (popup, isOpen) => {
            if (!isOpen) {
                popup.destroy();
                if (this._menu === popup)
                    this._menu = null;
            }
        });
        this._menu = menu;
        menu.open();
    }

    destroy() {
        if (this._timer) {
            GLib.source_remove(this._timer);
            this._timer = 0;
        }
        this._menu?.destroy();
        this._menu = null;
        super.destroy();
    }
});

/* ------------------------------------------- rede / volume / energia */
export const QuickToggles = GObject.registerClass(class QuickToggles extends St.BoxLayout {
    constructor(settings, {onPower}) {
        super({
            orientation: Clutter.Orientation.HORIZONTAL,
            style_class: 'pad2ps-quick-toggles',
        });
        this._settings = settings;

        this._network = makeButton('pad2ps-network', new St.Icon({
            icon_name: 'network-wireless-symbolic',
            icon_size: 16,
        }));
        this._network.connect('clicked', () => this._openQuickSettings());
        this.add_child(this._network);

        this._volume = makeButton('pad2ps-volume', new St.Icon({
            icon_name: 'audio-volume-high-symbolic',
            icon_size: 16,
        }));
        this._volume.connect('clicked', () => this._openQuickSettings());
        this.add_child(this._volume);

        this._power = makeButton('pad2ps-power-toggle', new St.Icon({
            icon_name: 'system-shutdown-symbolic',
            icon_size: 16,
        }));
        this._power.connect('clicked', () => onPower?.());
        this.add_child(this._power);

        this._monitor = Gio.NetworkMonitor.get_default();
        this._networkId = this._monitor.connect('network-changed', () => this._updateNetwork());
        this._updateNetwork();
    }

    _openQuickSettings() {
        try {
            if (Main.panel.statusArea.quickSettings?.menu?.toggle)
                Main.panel.statusArea.quickSettings.menu.toggle();
            else
                Main.panel.statusArea.aggregateMenu?.menu?.toggle();
        } catch (e) {
            /* quick settings indisponível */
        }
    }

    _updateNetwork() {
        const available = this._monitor.get_network_available();
        this._network.child.icon_name = available
            ? 'network-wireless-symbolic'
            : 'network-offline-symbolic';
    }

    destroy() {
        try {
            this._monitor.disconnect(this._networkId);
        } catch (e) {
            /* ignore */
        }
        super.destroy();
    }
});
