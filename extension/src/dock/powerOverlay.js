// Overlay de energia no estilo dde-session-ui: modal translúcido com botões
// circulares para desligar, reiniciar, suspender, bloquear e encerrar sessão.

import Clutter from 'gi://Clutter';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {lockSession, logout, powerOff, reboot, suspend} from '../core/actions.js';

const ACTIONS = [
    {id: 'poweroff', label: 'Desligar', icon: 'system-shutdown-symbolic', run: powerOff},
    {id: 'reboot', label: 'Reiniciar', icon: 'system-reboot-symbolic', run: reboot},
    {id: 'suspend', label: 'Suspender', icon: 'media-playback-pause-symbolic', run: suspend},
    {id: 'lock', label: 'Bloquear', icon: 'changes-prevent-symbolic', run: lockSession},
    {id: 'logout', label: 'Encerrar sessão', icon: 'system-log-out-symbolic', run: logout},
];

export class PowerOverlay {
    constructor(theme) {
        this._theme = theme;
        this._overlay = null;
        this._grab = null;
        this._destroyed = false;
    }

    get visible() {
        return this._overlay != null;
    }

    toggle() {
        if (this._overlay)
            this.hide();
        else
            this.show();
    }

    show() {
        if (this._overlay)
            return;

        const monitor = Main.layoutManager.primaryMonitor;
        const overlay = new St.Widget({
            style_class: 'pad2ps-power-overlay',
            reactive: true,
            can_focus: true,
            layout_manager: new Clutter.BinLayout(),
            x: monitor.x,
            y: monitor.y,
            width: monitor.width,
            height: monitor.height,
        });

        const box = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            style_class: 'pad2ps-power-box',
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER,
        });

        const title = new St.Label({
            text: 'Saída do sistema',
            style_class: 'pad2ps-power-title',
        });
        box.add_child(title);

        const row = new St.BoxLayout({
            orientation: Clutter.Orientation.HORIZONTAL,
            style_class: 'pad2ps-power-row',
        });

        for (const action of ACTIONS) {
            const button = new St.Button({style_class: 'pad2ps-power-button', can_focus: true});
            const content = new St.BoxLayout({
                orientation: Clutter.Orientation.VERTICAL,
                style_class: 'pad2ps-power-content',
            });
            content.add_child(new St.Icon({
                icon_name: action.icon,
                icon_size: 32,
                style_class: 'pad2ps-power-icon',
            }));
            content.add_child(new St.Label({
                text: action.label,
                style_class: 'pad2ps-power-label',
            }));
            button.set_child(content);
            button.connect('clicked', () => {
                this.hide();
                action.run();
            });
            row.add_child(button);
        }

        box.add_child(row);

        const cancel = new St.Button({
            label: 'Cancelar',
            style_class: 'pad2ps-power-cancel',
            can_focus: true,
        });
        cancel.connect('clicked', () => this.hide());
        box.add_child(cancel);

        overlay.add_child(box);
        this._theme.apply(overlay);
        Main.uiGroup.add_child(overlay);

        overlay.connect('button-press-event', () => {
            this.hide();
            return Clutter.EVENT_STOP;
        });
        overlay.connect('key-press-event', (actor, event) => {
            const symbol = event.get_key_symbol();
            if (symbol === Clutter.KEY_Escape) {
                this.hide();
                return Clutter.EVENT_STOP;
            }
            return Clutter.EVENT_PROPAGATE;
        });

        try {
            this._grab = Main.pushModal(overlay, {actionMode: Shell.ActionMode.SYSTEM_MODAL});
        } catch (e) {
            this._grab = null;
        }
        overlay.grab_key_focus();
        overlay.opacity = 0;
        overlay.ease_property('opacity', 255, {
            duration: 160,
            mode: Clutter.AnimationMode.EASE_OUT_QUAD,
        });
        this._overlay = overlay;
    }

    hide() {
        const overlay = this._overlay;
        if (!overlay)
            return;
        this._overlay = null;
        if (this._grab) {
            try {
                Main.popModal(this._grab);
            } catch (e) {
                /* grab já liberado */
            }
            this._grab = null;
        }
        try {
            overlay.destroy();
        } catch (e) {
            /* já destruído */
        }
    }

    destroy() {
        this.hide();
        this._destroyed = true;
        this._theme = null;
    }
}
