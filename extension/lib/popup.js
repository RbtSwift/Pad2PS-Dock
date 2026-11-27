import Clutter from 'gi://Clutter';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import { box as createBox } from './layout.js';

/**
 * Returns the monitor that contains the anchor, so menus and previews opened
 * from a dock on a secondary screen stay on that screen instead of jumping to
 * the primary monitor.
 */
export function monitorForActor(actor) {
    const layout = Main.layoutManager;
    const monitors = layout.monitors ?? [];
    const fallback = layout.primaryMonitor ?? monitors[0] ?? null;
    if (!actor || !monitors.length)
        return fallback;

    try {
        const [x, y] = actor.get_transformed_position();
        const width = actor.width ?? 0;
        const height = actor.height ?? 0;
        const cx = x + width / 2;
        const cy = y + height / 2;
        return monitors.find((monitor) =>
            cx >= monitor.x && cx < monitor.x + monitor.width &&
            cy >= monitor.y && cy < monitor.y + monitor.height) ?? fallback;
    } catch {
        return fallback;
    }
}

/**
 * Lightweight popup surface used by the applications menu, the dock previews
 * and the quick menu. It draws a dismiss layer over the monitor, grabs input
 * when the Shell allows it and closes on Escape or on an outside click.
 */
export class Popup {
    constructor({ styleClass = 'pad2ps-dock-popup', onClose = null, autoDestroy = false } = {}) {
        this._onClose = onClose;
        this._autoDestroy = autoDestroy;
        this._destroyed = false;
        this._opened = false;
        this._modal = false;
        this._keyId = 0;

        this._dismiss = new St.Widget({
            reactive: true,
            can_focus: false,
            style_class: 'pad2ps-dock-dismiss',
        });
        this._dismiss.hide();
        this._dismiss.connect('button-press-event', () => {
            this.close();
            return Clutter.EVENT_STOP;
        });

        this.actor = createBox({
            vertical: true,
            reactive: true,
            can_focus: true,
            style_class: styleClass,
            clip_to_allocation: false,
        });
        this.actor.hide();
        this.actor.connect('key-press-event', (actor, event) => {
            if (event.get_key_symbol() === Clutter.KEY_Escape) {
                this.close();
                return Clutter.EVENT_STOP;
            }
            return Clutter.EVENT_PROPAGATE;
        });

        Main.uiGroup.add_child(this._dismiss);
        Main.uiGroup.add_child(this.actor);
    }

    get isOpen() {
        return this._opened;
    }

    setContent(child) {
        this.actor.destroy_all_children();
        if (!child)
            return;

        // The content must fill the explicit popup allocation; otherwise inner
        // scroll views and grids report a near-zero preferred width and the
        // whole menu collapses into a thin vertical strip.
        child.x_expand = true;
        child.y_expand = true;
        this.actor.add_child(child);
    }

    /**
     * @param {St.Widget} anchor actor the popup should be attached to
     * @param {{side?: string, gap?: number, alignStart?: boolean,
     *          width?: number, height?: number, minWidth?: number}} options
     *   side: 'above' | 'below' | 'left' | 'right'
     *   width/height: explicit size in CSS pixels (clamped to the monitor)
     */
    open(anchor, { side = 'below', gap = 8, alignStart = true, width = null, height = null, minWidth = 0 } = {}) {
        if (this._opened)
            this.close();
        if (!anchor)
            return;

        const monitor = monitorForActor(anchor) ?? Main.layoutManager.currentMonitor;
        if (!monitor)
            return;

        const [ax, ay] = anchor.get_transformed_position();
        const aw = anchor.width ?? 0;
        const ah = anchor.height ?? 0;

        this._dismiss.set_position(monitor.x, monitor.y);
        this._dismiss.set_size(monitor.width, monitor.height);
        this._dismiss.show();

        const maxWidth = Math.max(240, monitor.width - 24);
        const maxHeight = Math.max(180, monitor.height - 48);

        // Preferred sizes cannot be trusted while the actor is hidden (scroll
        // views report ~0), so callers pass explicit geometry and the floor
        // guarantees the surface never collapses.
        let targetWidth = Number.isFinite(width) && width > 0
            ? width
            : this.actor.get_preferred_width(-1)[1];
        let targetHeight = Number.isFinite(height) && height > 0
            ? height
            : this.actor.get_preferred_height(-1)[1];
        targetWidth = Math.min(Math.max(targetWidth, minWidth || 240), maxWidth);
        targetHeight = Math.min(Math.max(targetHeight, 180), maxHeight);

        const widthPx = Math.round(targetWidth);
        const heightPx = Math.round(targetHeight);

        let x;
        let y;
        if (side === 'above') {
            x = ax + aw / 2 - widthPx / 2;
            y = ay - heightPx - gap;
        } else if (side === 'left') {
            x = ax - widthPx - gap;
            y = ay + ah / 2 - heightPx / 2;
        } else if (side === 'right') {
            x = ax + aw + gap;
            y = ay + ah / 2 - heightPx / 2;
        } else {
            x = alignStart ? ax : ax + aw / 2 - widthPx / 2;
            y = ay + ah + gap;
        }

        const margin = 8;
        x = Math.round(Math.min(Math.max(x, monitor.x + margin), monitor.x + monitor.width - widthPx - margin));
        y = Math.round(Math.min(Math.max(y, monitor.y + margin), monitor.y + monitor.height - heightPx - margin));

        this.actor.set_position(x, y);
        this.actor.set_size(widthPx, heightPx);
        this.actor.show();
        this.actor.queue_relayout();

        // Dhruva-style menu entrance: the bubble fades in while growing from
        // the edge it is anchored to, which keeps the opening feeling attached
        // to the clicked button instead of popping into place.
        this.actor.set_pivot_point(0.5, side === 'above' ? 1.0 : 0.0);
        this.actor.set_scale(0.985, 0.985);
        this.actor.opacity = 0;
        this.actor.ease({
            opacity: 255,
            scale_x: 1,
            scale_y: 1,
            duration: 160,
            mode: Clutter.AnimationMode.EASE_OUT_QUAD,
        });

        // No Main.pushModal()/stage grab here on purpose. A modal grab redirects
        // every button press to the popup, so the dock/panel button that opened
        // the menu never received the second click and the menu stayed stuck
        // open. The full-monitor dismiss layer below the popup covers the dock:
        // pressing the trigger again (or anywhere outside) lands on the dismiss
        // layer, which closes the menu without swallowing a reopen click.
        this._modal = false;

        try {
            Main.uiGroup.set_child_above_sibling(this._dismiss, null);
            Main.uiGroup.set_child_above_sibling(this.actor, this._dismiss);
        } catch {
            // Actor already in uiGroup on this Shell version
        }

        try {
            this.actor.grab_key_focus();
        } catch {
            // Key focus is best effort
        }

        this._keyId = global.stage.connect('key-press-event', (actor, event) => {
            if (event.get_key_symbol() === Clutter.KEY_Escape) {
                this.close();
                return Clutter.EVENT_STOP;
            }
            return Clutter.EVENT_PROPAGATE;
        });
        this._opened = true;

        if (this._onOpen)
            this._onOpen();
    }

    close() {
        if (!this._opened)
            return;

        this._opened = false;
        this._dismiss.hide();
        this.actor.hide();
        this.actor.opacity = 255;
        this.actor.set_scale(1, 1);

        if (this._modal) {
            try {
                Main.popModal(this.actor);
            } catch {
                // Ignore stale modal grabs
            }
            this._modal = false;
        }

        if (this._keyId) {
            global.stage.disconnect(this._keyId);
            this._keyId = 0;
        }

        if (this._onClose)
            this._onClose();

        if (this._autoDestroy)
            this.destroy();
    }

    destroy() {
        if (this._destroyed)
            return;
        this._destroyed = true;
        this.close();
        this._dismiss.destroy();
        this.actor.destroy();
        this._onClose = null;
    }
}
