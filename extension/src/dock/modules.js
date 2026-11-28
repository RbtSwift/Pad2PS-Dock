/*
 * Pad2PS Dock — módulos da extremidade da dock (relógio, áreas de trabalho,
 * bandeja e botão de área de trabalho), inspirados nos applets do dde-dock.
 *
 * GPL-3.0-or-later.
 */

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import { CleanupBag } from '../core/lifecycle.js';

/** Divisor fino, usado entre módulos e entre fixados/abertos. */
export function createSeparator(styleClass = 'pad2ps-dock-separator') {
    return new St.Widget({
        style_class: styleClass,
        width: 1,
        height: 26,
        x_align: Clutter.ActorAlign.CENTER,
        y_align: Clutter.ActorAlign.CENTER,
        reactive: false,
    });
}

/**
 * Relógio sincronizado com `org.gnome.desktop.interface clock-format`.
 * 24h → `%H:%M`; 12h → `%l:%M %p`. A data aparece em letras menores embaixo.
 * Reage a mudanças de formato e, ao ser clicado, abre o calendário do GNOME.
 */
export class ClockModule {
    constructor(settings, { onClick = null } = {}) {
        this._settings = settings;
        this._onClick = onClick;
        this._bag = new CleanupBag();

        this.actor = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            style_class: 'pad2ps-clock',
            y_align: Clutter.ActorAlign.CENTER,
            reactive: true,
            track_hover: true,
        });

        this._time = new St.Label({
            style_class: 'pad2ps-clock-time',
            x_align: Clutter.ActorAlign.END,
        });
        this._date = new St.Label({
            style_class: 'pad2ps-clock-date',
            x_align: Clutter.ActorAlign.END,
        });

        this.actor.add_child(this._time);
        this.actor.add_child(this._date);

        this._update();
        this._bag.interval(1000, () => {
            this._update();
            return GLib.SOURCE_CONTINUE;
        });
        this._bag.signal(settings.interfaceSettings, 'changed::clock-format', () => this._update());

        this.actor.connect('button-press-event', (actor, event) => {
            if (event.get_button() === 1) {
                this._onClick?.();
                return Clutter.EVENT_STOP;
            }
            return Clutter.EVENT_PROPAGATE;
        });
    }

    _update() {
        const now = GLib.DateTime.new_now_local();

        const time = this._settings.clockFormat === '24h'
            ? now.format('%H:%M')
            : now.format('%l:%M %p').replace(/^\s+/, '');

        const date = now.format('%a, %d de %B');
        const prettyDate = date.charAt(0).toUpperCase() + date.slice(1);

        this._time.set_text(time);
        this._date.set_text(prettyDate);
    }

    destroy() {
        this._bag.destroy();
        this.actor.destroy();
    }
}

/** Pílula limpa com a área de trabalho ativa (sem o texto "Aplicativos"). */
export class WorkspacePill {
    constructor(bag) {
        this._manager = global.workspace_manager;

        this.actor = new St.BoxLayout({
            style_class: 'pad2ps-workspace-pill',
            reactive: true,
            track_hover: true,
            y_align: Clutter.ActorAlign.CENTER,
            x_align: Clutter.ActorAlign.CENTER,
        });

        this._label = new St.Label({
            style_class: 'pad2ps-workspace-label',
            y_align: Clutter.ActorAlign.CENTER,
        });
        this._arrow = new St.Icon({
            icon_name: 'pan-down-symbolic',
            icon_size: 10,
            style_class: 'pad2ps-workspace-arrow',
            y_align: Clutter.ActorAlign.CENTER,
        });

        this.actor.add_child(this._label);
        this.actor.add_child(this._arrow);

        this._sync();
        bag.signal(this._manager, 'active-workspace-changed', () => this._sync());
        bag.signal(this._manager, 'notify::n-workspaces', () => this._sync());

        this.actor.connect('button-press-event', (actor, event) => {
            if (event.get_button() === 1) {
                this._step(1);
                return Clutter.EVENT_STOP;
            }
            return Clutter.EVENT_PROPAGATE;
        });

        this.actor.connect('scroll-event', (actor, event) => {
            const direction = event.get_scroll_direction();
            if (direction === Clutter.ScrollDirection.UP)
                this._step(-1);
            else if (direction === Clutter.ScrollDirection.DOWN)
                this._step(1);
            return Clutter.EVENT_STOP;
        });
    }

    _index() {
        return this._manager.get_active_workspace_index();
    }

    _sync() {
        const total = this._manager.get_n_workspaces();
        this._label.set_text(`${this._index() + 1} / ${total}`);
    }

    _step(delta) {
        const total = this._manager.get_n_workspaces();
        if (total <= 1)
            return;

        const next = (this._index() + delta + total) % total;
        const workspace = this._manager.get_workspace_by_index(next);
        workspace?.activate(global.get_current_time());
    }

    destroy() {
        this.actor.destroy();
    }
}

/** Botão da bandeja: abre as Configurações Rápidas do GNOME. */
export class TrayButton {
    constructor() {
        this.actor = new St.Bin({
            style_class: 'pad2ps-dock-button',
            reactive: true,
            track_hover: true,
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER,
        });

        this.actor.set_child(new St.Icon({
            icon_name: 'preferences-system-symbolic',
            icon_size: 18,
            style_class: 'pad2ps-dock-button-icon',
        }));

        this.actor.connect('button-press-event', (actor, event) => {
            if (event.get_button() !== 1)
                return Clutter.EVENT_PROPAGATE;
            this._toggleQuickSettings();
            return Clutter.EVENT_STOP;
        });
    }

    _toggleQuickSettings() {
        try {
            const quickSettings = Main.panel.statusArea?.quickSettings;
            if (quickSettings?.menu) {
                quickSettings.menu.toggle();
                return;
            }
            Main.panel.statusArea?.aggregateMenu?.menu?.toggle();
        } catch (error) {
            console.warn(`[Pad2PS Dock] bandeja: ${error.message}`);
        }
    }

    destroy() {
        this.actor.destroy();
    }
}

/** Mostrar área de trabalho: minimiza tudo ou restaura o que foi minimizado. */
export class DesktopButton {
    constructor() {
        this._minimized = [];

        this.actor = new St.Bin({
            style_class: 'pad2ps-dock-button',
            reactive: true,
            track_hover: true,
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER,
        });

        this.actor.set_child(new St.Icon({
            icon_name: 'user-desktop-symbolic',
            icon_size: 18,
            style_class: 'pad2ps-dock-button-icon',
        }));

        this.actor.connect('button-press-event', (actor, event) => {
            if (event.get_button() !== 1)
                return Clutter.EVENT_PROPAGATE;
            this._toggle();
            return Clutter.EVENT_STOP;
        });
    }

    _windows() {
        return global.get_window_actors()
            .map(actor => actor.meta_window)
            .filter(window => window &&
                window.get_window_type() === Meta.WindowType.NORMAL &&
                !window.is_skip_taskbar() &&
                window.showing_on_its_workspace());
    }

    _toggle() {
        const windows = this._windows();
        const visible = windows.filter(window => !window.minimized);

        if (visible.length > 0) {
            this._minimized = visible;
            for (const window of visible) {
                try {
                    window.minimize();
                } catch {
                    /* janela já foi fechada */
                }
            }
            return;
        }

        for (const window of this._minimized) {
            try {
                if (window.minimized)
                    window.unminimize();
            } catch {
                /* janela já foi fechada */
            }
        }
        this._minimized = [];
    }

    destroy() {
        this.actor.destroy();
    }
}
