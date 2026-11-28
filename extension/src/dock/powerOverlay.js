/*
 * Pad2PS Dock — overlay de energia.
 *
 * Modal translúcido no estilo do dde-session-ui: botões circulares grandes,
 * realçados em #f86999 no hover e no foco de teclado, para desligar, reiniciar,
 * suspender, bloquear e encerrar a sessão. Esc fecha, ← → movem o foco.
 *
 * GPL-3.0-or-later.
 */

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import { lock, logout, powerOff, reboot, suspend } from '../core/actions.js';

const ACTIONS = [
    { icon: 'system-shutdown-symbolic', label: 'Desligar', run: () => powerOff() },
    { icon: 'system-reboot-symbolic', label: 'Reiniciar', run: () => reboot() },
    { icon: 'weather-clear-night-symbolic', label: 'Suspender', run: () => suspend() },
    { icon: 'changes-prevent-symbolic', label: 'Bloquear', run: () => lock() },
    { icon: 'system-log-out-symbolic', label: 'Sair', run: () => logout() },
];

let singleton = null;

export class PowerOverlay {
    static open() {
        singleton ??= new PowerOverlay();
        singleton._open();
    }

    static close() {
        singleton?._close();
    }

    static isOpen() {
        return Boolean(singleton?._overlay);
    }

    constructor() {
        this._overlay = null;
        this._panel = null;
        this._buttons = [];
        this._focused = 0;
        this._idleId = 0;
    }

    _open() {
        if (this._overlay)
            return;

        const monitor = Main.layoutManager.primaryMonitor;
        if (!monitor)
            return;

        const overlay = new St.Widget({
            style_class: 'pad2ps-power-overlay',
            reactive: true,
            layout_manager: new Clutter.BinLayout(),
            opacity: 0,
        });
        overlay.set_position(monitor.x, monitor.y);
        overlay.set_size(monitor.width, monitor.height);

        const panel = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            style_class: 'pad2ps-power-panel',
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER,
        });

        panel.add_child(new St.Label({
            text: 'Sessão',
            style_class: 'pad2ps-power-title',
            x_align: Clutter.ActorAlign.CENTER,
        }));
        panel.add_child(new St.Label({
            text: GLib.get_user_name(),
            style_class: 'pad2ps-power-subtitle',
            x_align: Clutter.ActorAlign.CENTER,
        }));

        const row = new St.BoxLayout({ style_class: 'pad2ps-power-grid' });
        this._buttons = [];

        for (const [index, action] of ACTIONS.entries()) {
            const button = new St.Button({
                style_class: 'pad2ps-power-circle-button',
                can_focus: true,
                reactive: true,
                track_hover: true,
            });

            const box = new St.BoxLayout({
                orientation: Clutter.Orientation.VERTICAL,
                style_class: 'pad2ps-power-circle-box',
                x_align: Clutter.ActorAlign.CENTER,
            });
            box.add_child(new St.Bin({
                style_class: 'pad2ps-power-circle',
                x_align: Clutter.ActorAlign.CENTER,
                child: new St.Icon({ icon_name: action.icon, icon_size: 34 }),
            }));
            box.add_child(new St.Label({
                text: action.label,
                style_class: 'pad2ps-power-circle-label',
                x_align: Clutter.ActorAlign.CENTER,
            }));

            button.set_child(box);
            button.connect('clicked', () => {
                this._close();
                action.run();
            });
            button.connect('key-focus-in', () => {
                this._focused = index;
                this._syncFocus();
            });
            button.connect('notify::hover', () => {
                if (button.hover) {
                    this._focused = index;
                    button.grab_key_focus();
                }
            });

            this._buttons.push(button);
            row.add_child(button);
        }

        panel.add_child(row);
        overlay.add_child(panel);

        overlay.connect('button-press-event', (actor, event) => {
            const [x, y] = event.get_coords();
            const [panelX, panelY] = panel.get_transformed_position();
            const inside = x >= panelX && x <= panelX + panel.width &&
                y >= panelY && y <= panelY + panel.height;
            if (!inside && event.get_button() === 1) {
                this._close();
                return Clutter.EVENT_STOP;
            }
            return Clutter.EVENT_PROPAGATE;
        });
        overlay.connect('key-press-event', (actor, event) => this._onKey(event));

        Main.uiGroup.add_child(overlay);
        Main.uiGroup.set_child_above_sibling(overlay, null);

        overlay.ease({ opacity: 255, duration: 160, mode: Clutter.AnimationMode.EASE_OUT_QUAD });

        this._overlay = overlay;
        this._panel = panel;
        this._focused = 0;
        this._syncFocus();

        this._idleId = GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
            this._idleId = 0;
            if (this._overlay)
                this._buttons[0]?.grab_key_focus();
            return GLib.SOURCE_REMOVE;
        });
    }

    _syncFocus() {
        this._buttons.forEach((button, index) => {
            if (index === this._focused)
                button.add_style_class_name('pad2ps-power-circle-active');
            else
                button.remove_style_class_name('pad2ps-power-circle-active');
        });
    }

    _onKey(event) {
        if (event.type() !== Clutter.EventType.KEY_PRESS)
            return Clutter.EVENT_PROPAGATE;

        switch (event.get_key_symbol()) {
        case Clutter.KEY_Escape:
            this._close();
            return Clutter.EVENT_STOP;
        case Clutter.KEY_Left:
            this._focused = (this._focused - 1 + this._buttons.length) % this._buttons.length;
            this._buttons[this._focused]?.grab_key_focus();
            this._syncFocus();
            return Clutter.EVENT_STOP;
        case Clutter.KEY_Right:
            this._focused = (this._focused + 1) % this._buttons.length;
            this._buttons[this._focused]?.grab_key_focus();
            this._syncFocus();
            return Clutter.EVENT_STOP;
        case Clutter.KEY_Return:
        case Clutter.KEY_KP_Enter:
        case Clutter.KEY_space:
            this._buttons[this._focused]?.emit('clicked');
            return Clutter.EVENT_STOP;
        default:
            return Clutter.EVENT_PROPAGATE;
        }
    }

    _close() {
        if (this._idleId) {
            GLib.source_remove(this._idleId);
            this._idleId = 0;
        }

        const overlay = this._overlay;
        this._overlay = null;
        this._buttons = [];
        this._panel = null;

        if (!overlay)
            return;

        overlay.ease({
            opacity: 0,
            duration: 140,
            mode: Clutter.AnimationMode.EASE_OUT_QUAD,
            onComplete: () => {
                try {
                    overlay.destroy();
                } catch {
                    /* já destruído */
                }
            },
        });
    }
}
