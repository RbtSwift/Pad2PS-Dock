import Clutter from 'gi://Clutter';
import St from 'gi://St';

/**
 * GNOME Shell 48 deprecated `St.BoxLayout:vertical` and GNOME Shell 51 removed
 * it entirely, so extensions must use `orientation` there. Older releases
 * (45–47) only expose `vertical`. The probe below runs once per process and
 * lets the same build work across the whole supported range.
 *
 * `spacing` is not a GObject property of StBoxLayout at all: it is a CSS
 * property read by the theme node. Setting `actor.spacing` throws, so spacing
 * is always applied through the actor style.
 */
let orientationSupported = null;

function supportsOrientation() {
    if (orientationSupported === null) {
        try {
            const probe = new St.BoxLayout({
                orientation: Clutter.Orientation.HORIZONTAL,
            });
            probe.destroy();
            orientationSupported = true;
        } catch {
            orientationSupported = false;
        }
    }
    return orientationSupported;
}

export function orientationFor(vertical) {
    return vertical ? Clutter.Orientation.VERTICAL : Clutter.Orientation.HORIZONTAL;
}

function mergeStyle(style, spacing) {
    const base = typeof style === 'string' ? style.trim() : '';
    if (spacing === null || spacing === undefined)
        return base;

    const separator = base.length && !base.endsWith(';') ? '; ' : '';
    return `${base}${separator}spacing: ${Math.max(0, Math.round(spacing))}px;`;
}

/**
 * Creates an St.BoxLayout with a single cross-version API.
 *
 * @param {{vertical?: boolean, spacing?: number|null, style?: string}} options
 */
export function box({ vertical = false, spacing = null, style = '', ...params } = {}) {
    const mergedStyle = mergeStyle(style, spacing);

    if (supportsOrientation()) {
        return new St.BoxLayout({
            ...params,
            style: mergedStyle,
            orientation: orientationFor(vertical),
        });
    }

    return new St.BoxLayout({
        ...params,
        style: mergedStyle,
        vertical,
    });
}

/** Changes the orientation of an existing St.BoxLayout on any Shell version. */
export function setVertical(actor, vertical) {
    if (!actor)
        return;

    if (supportsOrientation())
        actor.orientation = orientationFor(vertical);
    else
        actor.vertical = vertical;
}

/** Applies spacing through CSS, the only supported path on every version. */
export function setSpacing(actor, spacing) {
    if (!actor)
        return;
    actor.style = mergeStyle(actor.style ?? '', spacing);
}
