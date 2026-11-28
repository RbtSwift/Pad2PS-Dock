// Ocultação da dock: sempre visível, inteligente (só esconde quando uma janela
// cobre a dock) e auto-ocultar. Mesma semântica do dde-dock
// (KeepShowing / SmartHide / KeepHidden).

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';

const TIMER_MS = 200;
const REVEAL_MARGIN = 2;
const ANIMATION_MS = 180;

export class Intellihide {
    constructor({actor, monitorIndex, getGeometry, getPosition}) {
        this._actor = actor;
        this._monitorIndex = monitorIndex;
        this._getGeometry = getGeometry;
        this._getPosition = getPosition;
        this._mode = 'always';
        this._timer = 0;
        this._hidden = false;
        this._hover = false;

        this._enterId = actor.connect('enter-event', () => {
            this._hover = true;
            this._show();
            return Clutter.EVENT_PROPAGATE;
        });
        this._leaveId = actor.connect('leave-event', () => {
            this._hover = false;
            return Clutter.EVENT_PROPAGATE;
        });
    }

    setMode(mode) {
        this._mode = mode;
        if (mode === 'always') {
            this._stopTimer();
            this._show(true);
        } else {
            this._startTimer();
        }
    }

    setMonitor(index) {
        this._monitorIndex = index;
    }

    _startTimer() {
        if (this._timer)
            return;
        this._timer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, TIMER_MS, () => {
            this._tick();
            return GLib.SOURCE_CONTINUE;
        });
    }

    _stopTimer() {
        if (this._timer) {
            GLib.source_remove(this._timer);
            this._timer = 0;
        }
    }

    _tick() {
        if (!this._actor?.get_stage())
            return;

        if (this._hover || this._pointerNearEdge()) {
            this._show();
            return;
        }

        if (this._mode === 'autohide') {
            this._hide();
            return;
        }

        if (this._mode === 'intellihide')
            this._windowCovers() ? this._hide() : this._show();
    }

    _pointerNearEdge() {
        const [x, y] = global.get_pointer();
        const rect = this._getGeometry();
        if (!rect)
            return false;
        const expanded = {
            x: rect.x - REVEAL_MARGIN,
            y: rect.y - REVEAL_MARGIN,
            width: rect.width + REVEAL_MARGIN * 2,
            height: rect.height + REVEAL_MARGIN * 2,
        };
        return x >= expanded.x && x <= expanded.x + expanded.width &&
            y >= expanded.y && y <= expanded.y + expanded.height;
    }

    _windowCovers() {
        const rect = this._getGeometry();
        if (!rect)
            return false;
        const monitor = Main.layoutManager.monitors[this._monitorIndex];
        if (!monitor)
            return false;

        for (const actor of global.get_window_actors()) {
            const window = actor.meta_window;
            if (!window || window.minimized || !window.showing_on_its_workspace())
                continue;
            if (window.get_monitor() !== this._monitorIndex)
                continue;
            const frame = window.get_frame_rect();
            const overlapsX = frame.x < rect.x + rect.width && frame.x + frame.width > rect.x;
            const overlapsY = frame.y < rect.y + rect.height && frame.y + frame.height > rect.y;
            if (overlapsX && overlapsY)
                return true;
        }
        return false;
    }

    _hide() {
        if (this._hidden)
            return;
        this._hidden = true;
        this._actor.reactive = false;
        this._actor.ease_property('opacity', 0, {
            duration: ANIMATION_MS,
            mode: Clutter.AnimationMode.EASE_OUT_QUAD,
        });
        const offset = this._offscreenOffset();
        this._actor.ease_property('translation-y', offset.y, {
            duration: ANIMATION_MS,
            mode: Clutter.AnimationMode.EASE_OUT_QUAD,
        });
        this._actor.ease_property('translation-x', offset.x, {
            duration: ANIMATION_MS,
            mode: Clutter.AnimationMode.EASE_OUT_QUAD,
        });
    }

    _show(immediate = false) {
        if (!this._hidden && !immediate)
            return;
        this._hidden = false;
        this._actor.reactive = true;
        if (immediate) {
            this._actor.opacity = 255;
            this._actor.translation_x = 0;
            this._actor.translation_y = 0;
            return;
        }
        this._actor.ease_property('opacity', 255, {
            duration: ANIMATION_MS,
            mode: Clutter.AnimationMode.EASE_OUT_QUAD,
        });
        this._actor.ease_property('translation-y', 0, {
            duration: ANIMATION_MS,
            mode: Clutter.AnimationMode.EASE_OUT_QUAD,
        });
        this._actor.ease_property('translation-x', 0, {
            duration: ANIMATION_MS,
            mode: Clutter.AnimationMode.EASE_OUT_QUAD,
        });
    }

    _offscreenOffset() {
        const rect = this._getGeometry();
        const monitor = Main.layoutManager.monitors[this._monitorIndex];
        if (!rect || !monitor)
            return {x: 0, y: 0};
        switch (this._getPosition()) {
        case 'top':
            return {x: 0, y: -(rect.y - monitor.y + rect.height)};
        case 'left':
            return {x: -(rect.x - monitor.x + rect.width), y: 0};
        case 'right':
            return {x: monitor.x + monitor.width - rect.x, y: 0};
        case 'bottom':
        default:
            return {x: 0, y: monitor.y + monitor.height - rect.y};
        }
    }

    destroy() {
        this._stopTimer();
        try {
            this._actor.disconnect(this._enterId);
            this._actor.disconnect(this._leaveId);
        } catch (e) {
            /* ator destruído */
        }
        this._actor = null;
    }
}
