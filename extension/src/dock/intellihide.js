/*
 * Pad2PS Dock — ocultação inteligente.
 *
 * Três modos, como no dde-dock:
 *  · always      → sempre visível;
 *  · intelligent → some enquanto uma janela em foco cobrir a área da dock;
 *  · autohide    → some também, mas reaparece quando o ponteiro chega na borda.
 *
 * A checagem roda num único timer curto: é mais barato e mais confiável do que
 * reconectar `position-changed` em cada janela do sistema.
 *
 * GPL-3.0-or-later.
 */

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import { INTELLIHIDE_MODES } from '../core/settings.js';

const POLL_MS = 200;
const EDGE_PX = 3;
const OVERLAP_MARGIN = 6;
const ANIMATION_MS = 170;

export class Intellihide {
    constructor({ actor, settings, bag }) {
        this._actor = actor;
        this._settings = settings;
        this._mode = settings.intellihideMode;
        this._rect = null;
        this._hidden = false;
        this._animating = false;

        bag.interval(POLL_MS, () => {
            this._update();
            return GLib.SOURCE_CONTINUE;
        });

        this._apply();
    }

    get rect() {
        return this._rect;
    }

    /** Área ocupada pela dock, em coordenadas de palco. */
    updateGeometry(rect) {
        this._rect = rect;
    }

    setMode(mode) {
        this._mode = INTELLIHIDE_MODES.includes(mode) ? mode : 'always';
        this._apply();
    }

    _apply() {
        if (this._mode === 'always')
            this._show();
    }

    _update() {
        if (!this._actor || !this._rect)
            return;

        if (this._animating)
            return;

        if (this._mode === 'always') {
            if (this._hidden)
                this._show();
            return;
        }

        if (this._mode === 'autohide' && this._pointerAtEdge()) {
            this._show();
            return;
        }

        if (this._actor.hover) {
            this._show();
            return;
        }

        if (this._windowOverlaps())
            this._hide();
        else
            this._show();
    }

    _monitor() {
        return Main.layoutManager.primaryMonitor;
    }

    _pointerAtEdge() {
        const monitor = this._monitor();
        if (!monitor)
            return false;

        const [, pointerY] = global.get_pointer();
        const bottom = monitor.y + monitor.height;
        return pointerY >= bottom - EDGE_PX;
    }

    _windowOverlaps() {
        const window = global.display.focus_window;
        if (!window)
            return false;

        try {
            if (window.is_skip_taskbar() || window.minimized)
                return false;
            if (window.get_window_type() !== Meta.WindowType.NORMAL)
                return false;
        } catch {
            return false;
        }

        let frame;
        try {
            frame = window.get_frame_rect();
        } catch {
            return false;
        }

        const dock = this._rect;
        return frame.x < dock.x + dock.width + OVERLAP_MARGIN &&
            frame.x + frame.width > dock.x - OVERLAP_MARGIN &&
            frame.y < dock.y + dock.height + OVERLAP_MARGIN &&
            frame.y + frame.height > dock.y - OVERLAP_MARGIN;
    }

    _show() {
        if (!this._hidden || !this._actor)
            return;

        this._hidden = false;
        this._animating = true;
        this._actor.show();
        this._actor.reactive = true;
        this._actor.ease({
            translation_y: 0,
            opacity: 255,
            duration: ANIMATION_MS,
            mode: Clutter.AnimationMode.EASE_OUT_QUAD,
            onComplete: () => {
                this._animating = false;
            },
        });
    }

    _hide() {
        if (this._hidden || !this._actor)
            return;

        this._hidden = true;
        this._animating = true;
        this._actor.reactive = false;
        this._actor.ease({
            translation_y: (this._actor.height || 64) + 12,
            opacity: 0,
            duration: ANIMATION_MS,
            mode: Clutter.AnimationMode.EASE_OUT_QUAD,
            onComplete: () => {
                this._animating = false;
                if (this._hidden && this._actor)
                    this._actor.hide();
            },
        });
    }
}
