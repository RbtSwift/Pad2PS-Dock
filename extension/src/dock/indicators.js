/*
 * Pad2PS Dock — indicadores rápidos da dock.
 *
 * Os applets do dde-dock que faltavam: layout de teclado, bateria (UPower),
 * contador de notificações, lixeira com contagem e botão de energia. Cada
 * indicador tem o próprio CleanupBag, então reconstruir a dock não deixa
 * sinais ou timeouts apontando para atores mortos.
 *
 * GPL-3.0-or-later.
 */

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import { emptyTrash, openTrash } from '../core/actions.js';
import { CleanupBag } from '../core/lifecycle.js';
import { systemSettings } from '../core/settings.js';
import { PowerOverlay } from './powerOverlay.js';

const INPUT_SCHEMA_ID = 'org.gnome.desktop.input-sources';
const TRASH_URI = 'trash:///';
const TRASH_POLL_MS = 4000;
const NOTIFICATION_POLL_MS = 1500;

const UPOWER = {
    name: 'org.freedesktop.UPower',
    path: '/org/freedesktop/UPower/devices/DisplayDevice',
    iface: 'org.freedesktop.UPower.Device',
};

/* ------------------------------------------------------------------ apoio */

function baseButton(styleClass) {
    return new St.Bin({
        style_class: `pad2ps-indicator ${styleClass}`,
        reactive: true,
        track_hover: true,
        x_align: Clutter.ActorAlign.CENTER,
        y_align: Clutter.ActorAlign.CENTER,
    });
}

function symbolicOr(name, fallback) {
    try {
        const theme = St.IconTheme.get_default();
        if (theme?.has_icon(name))
            return name;
    } catch {
        /* tema sem consulta disponível */
    }
    return fallback;
}

function keyOf(source) {
    return JSON.stringify(source ?? null);
}

/* ------------------------------------------------------- layout de teclado */

function sourceLabel(source) {
    if (!source || !Array.isArray(source))
        return '—';

    const [type, id] = source;
    if (type === 'xkb')
        return String(id ?? '').split(/[+(]/)[0].slice(0, 3).toUpperCase();

    const name = String(id ?? '').split('.').pop() ?? 'IBus';
    return name.slice(0, 4).toUpperCase();
}

/**
 * Layout ativo: `org.gnome.desktop.input-sources current` está depreciado e é
 * ignorado pelo Shell, então a ordem real vem de `mru-sources` (o primeiro que
 * ainda existir em `sources`). A troca reescreve exatamente essa lista.
 */
export class KeyboardLayoutIndicator {
    constructor() {
        this._bag = new CleanupBag();
        this._settings = systemSettings(INPUT_SCHEMA_ID);

        this.actor = baseButton('pad2ps-indicator-layout');
        this._label = new St.Label({
            style_class: 'pad2ps-indicator-label',
            y_align: Clutter.ActorAlign.CENTER,
        });
        this.actor.set_child(this._label);

        this._sync();

        if (this._settings) {
            for (const key of ['sources', 'mru-sources'])
                this._bag.signal(this._settings, `changed::${key}`, () => this._sync());
        }

        this.actor.connect('button-press-event', (actor, event) => {
            if (event.get_button() === 1) {
                this._next();
                return Clutter.EVENT_STOP;
            }
            return Clutter.EVENT_PROPAGATE;
        });
    }

    _sources() {
        if (!this._settings)
            return [];
        try {
            return this._settings.get_value('sources').deepUnpack();
        } catch {
            return [];
        }
    }

    _mru() {
        if (!this._settings)
            return [];
        try {
            return this._settings.get_value('mru-sources').deepUnpack();
        } catch {
            return [];
        }
    }

    _activeSource() {
        const sources = this._sources();
        for (const candidate of this._mru()) {
            const key = keyOf(candidate);
            if (sources.some(source => keyOf(source) === key))
                return candidate;
        }
        return sources[0] ?? null;
    }

    _sync() {
        const sources = this._sources();
        this._label.set_text(sourceLabel(this._activeSource()));
        this.actor.visible = sources.length > 1;
    }

    _next() {
        const sources = this._sources();
        if (!this._settings || sources.length < 2)
            return;

        const active = this._activeSource();
        const index = sources.findIndex(source => keyOf(source) === keyOf(active));
        const next = sources[(index + 1) % sources.length];
        const nextKey = keyOf(next);

        const mru = [next, ...this._mru().filter(source => keyOf(source) !== nextKey)];

        try {
            this._settings.set_value('mru-sources', new GLib.Variant('a(ss)', mru));
        } catch (error) {
            console.warn(`[Pad2PS Dock] trocar layout: ${error.message}`);
        }

        this._sync();
    }

    destroy() {
        this._bag.destroy();
        this.actor.destroy();
    }
}

/* -------------------------------------------------------------- bateria */

function batteryIconName(percentage, state) {
    const level = Math.max(0, Math.min(100, Math.round(percentage / 10) * 10));
    const padded = String(level).padStart(3, '0');
    const charging = state === 1;

    if (charging)
        return symbolicOr(`battery-level-${padded}-charging-symbolic`, 'battery-good-charging-symbolic');

    return symbolicOr(`battery-level-${padded}-symbolic`, `battery-${level <= 10 ? 'empty' : 'good'}-symbolic`);
}

/** Percentual e estado da bateria via UPower; some quando não há bateria. */
export class BatteryIndicator {
    constructor() {
        this._bag = new CleanupBag();
        this._proxy = null;

        this.actor = baseButton('pad2ps-indicator-battery');

        this._icon = new St.Icon({ icon_name: 'battery-good-symbolic', icon_size: 16 });
        this._label = new St.Label({
            style_class: 'pad2ps-indicator-label',
            y_align: Clutter.ActorAlign.CENTER,
        });

        const box = new St.BoxLayout({ style_class: 'pad2ps-indicator-box' });
        box.add_child(this._icon);
        box.add_child(this._label);
        this.actor.set_child(box);

        try {
            this._proxy = Gio.DBusProxy.new_for_bus_sync(
                Gio.BusType.SYSTEM,
                Gio.DBusProxyFlags.NONE,
                null,
                UPOWER.name,
                UPOWER.path,
                UPOWER.iface,
                null
            );
        } catch (error) {
            console.warn(`[Pad2PS Dock] UPower indisponível: ${error.message}`);
        }

        this._bag.signal(this._proxy, 'g-properties-changed', () => this._sync());
        this._sync();
    }

    _read(name) {
        try {
            const value = this._proxy?.get_cached_property(name);
            return value ? value.deepUnpack() : null;
        } catch {
            return null;
        }
    }

    _sync() {
        const present = this._read('IsPresent') === true;
        if (!present) {
            this.actor.hide();
            return;
        }

        const percentage = Number(this._read('Percentage') ?? 0);
        const state = Number(this._read('State') ?? 0);

        this.actor.show();
        this._icon.set_icon_name(batteryIconName(percentage, state));
        this._label.set_text(`${Math.round(percentage)}%`);
    }

    destroy() {
        this._bag.destroy();
        this._proxy = null;
        this.actor.destroy();
    }
}

/* -------------------------------------------------------- notificações */

/**
 * Conta as notificações pendentes. A API pública da MessageTray não expõe uma
 * contagem, então lemos `_sources` (com `_notificationQueue` como reserva) —
 * sempre dentro de try/catch, porque é estado interno do Shell.
 */
export class NotificationIndicator {
    constructor() {
        this._bag = new CleanupBag();

        this.actor = baseButton('pad2ps-indicator-notifications');
        this._icon = new St.Icon({
            icon_name: 'notifications-symbolic',
            icon_size: 16,
            y_align: Clutter.ActorAlign.CENTER,
        });
        this._badge = new St.Label({
            style_class: 'pad2ps-indicator-badge',
            y_align: Clutter.ActorAlign.CENTER,
        });

        const box = new St.BoxLayout({ style_class: 'pad2ps-indicator-box' });
        box.add_child(this._icon);
        box.add_child(this._badge);
        this.actor.set_child(box);

        this._sync();
        this._bag.interval(NOTIFICATION_POLL_MS, () => {
            this._sync();
            return GLib.SOURCE_CONTINUE;
        });

        this.actor.connect('button-press-event', (actor, event) => {
            if (event.get_button() === 1) {
                this._toggleTray();
                return Clutter.EVENT_STOP;
            }
            return Clutter.EVENT_PROPAGATE;
        });
    }

    _count() {
        const tray = Main.messageTray;
        if (!tray)
            return 0;

        let count = 0;
        try {
            const sources = tray._sources;
            if (Array.isArray(sources)) {
                for (const source of sources) {
                    if (Array.isArray(source?.notifications))
                        count += source.notifications.length;
                    else if (Number.isFinite(source?.unseenCount))
                        count += source.unseenCount;
                }
            }
        } catch {
            count = 0;
        }

        if (count === 0) {
            try {
                if (Array.isArray(tray._notificationQueue))
                    count = tray._notificationQueue.length;
            } catch {
                count = 0;
            }
        }

        return count;
    }

    _sync() {
        const count = this._count();
        this.actor.visible = count > 0;
        this._badge.set_text(count > 99 ? '99+' : String(count));
    }

    _toggleTray() {
        const tray = Main.messageTray;
        if (!tray)
            return;

        try {
            if (typeof tray.toggle === 'function')
                tray.toggle();
            else if (tray.visible)
                tray.hide();
            else
                tray.show();
        } catch (error) {
            console.warn(`[Pad2PS Dock] bandeja de notificações: ${error.message}`);
        }
    }

    destroy() {
        this._bag.destroy();
        this.actor.destroy();
    }
}

/* ---------------------------------------------------------------- lixeira */

function countTrash() {
    return new Promise(resolve => {
        let settled = false;
        const finish = value => {
            if (settled)
                return;
            settled = true;
            resolve(value);
        };

        Gio.File.new_for_uri(TRASH_URI).enumerate_children_async(
            'standard::name',
            Gio.FileQueryInfoFlags.NONE,
            GLib.PRIORITY_DEFAULT,
            null,
            (source, result) => {
                let enumerator;
                try {
                    enumerator = source.enumerate_children_finish(result);
                } catch {
                    finish(0);
                    return;
                }

                let count = 0;
                const step = () => {
                    enumerator.next_files_async(50, GLib.PRIORITY_DEFAULT, null, (src, res) => {
                        let files;
                        try {
                            files = src.next_files_finish(res);
                        } catch {
                            finish(count);
                            return;
                        }

                        if (!files.length) {
                            finish(count);
                            return;
                        }

                        count += files.length;
                        step();
                    });
                };

                step();
            }
        );
    });
}

/** Lixeira com contagem; clique abre, botão direito esvazia. */
export class TrashIndicator {
    constructor() {
        this._bag = new CleanupBag();
        this._count = 0;

        this.actor = baseButton('pad2ps-indicator-trash');
        this._icon = new St.Icon({
            icon_name: 'user-trash-symbolic',
            icon_size: 16,
            y_align: Clutter.ActorAlign.CENTER,
        });
        this._label = new St.Label({
            style_class: 'pad2ps-indicator-label',
            y_align: Clutter.ActorAlign.CENTER,
        });

        const box = new St.BoxLayout({ style_class: 'pad2ps-indicator-box' });
        box.add_child(this._icon);
        box.add_child(this._label);
        this.actor.set_child(box);

        this._refresh();
        this._bag.interval(TRASH_POLL_MS, () => {
            this._refresh();
            return GLib.SOURCE_CONTINUE;
        });

        this.actor.connect('button-press-event', (actor, event) => {
            const button = event.get_button();
            if (button === 1) {
                openTrash();
                return Clutter.EVENT_STOP;
            }
            if (button === 3) {
                emptyTrash();
                this._bag.timeout(1500, () => {
                    this._refresh();
                    return GLib.SOURCE_REMOVE;
                });
                return Clutter.EVENT_STOP;
            }
            return Clutter.EVENT_PROPAGATE;
        });
    }

    _refresh() {
        countTrash().then(count => {
            this._count = count;
            this._label.set_text(count > 99 ? '99+' : String(count));
            this._label.visible = count > 0;
            this._icon.set_icon_name(count > 0 ? 'user-trash-full-symbolic' : 'user-trash-symbolic');
        }).catch(error => {
            console.warn(`[Pad2PS Dock] lixeira: ${error.message}`);
        });
    }

    destroy() {
        this._bag.destroy();
        this.actor.destroy();
    }
}

/* ---------------------------------------------------------------- energia */

/** Botão que abre o overlay de energia no estilo dde-session-ui. */
export class PowerButton {
    constructor() {
        this.actor = baseButton('pad2ps-indicator-power');
        this.actor.set_child(new St.Icon({
            icon_name: 'system-shutdown-symbolic',
            icon_size: 16,
        }));

        this.actor.connect('button-press-event', (actor, event) => {
            if (event.get_button() === 1) {
                PowerOverlay.open();
                return Clutter.EVENT_STOP;
            }
            return Clutter.EVENT_PROPAGATE;
        });
    }

    destroy() {
        this.actor.destroy();
    }
}
