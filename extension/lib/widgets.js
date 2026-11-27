import Clutter from 'gi://Clutter';
import Pango from 'gi://Pango';
import St from 'gi://St';

import { box as createBox } from './layout.js';

export function sectionLabel(text, styleClass = 'pad2ps-dock-section-label') {
    return new St.Label({
        text,
        style_class: styleClass,
        x_align: Clutter.ActorAlign.START,
    });
}

/**
 * Label that wraps to at most two lines and ellipsizes the last one, used by
 * the application tiles so long names stay inside the grid cell.
 */
export function wrapLabel(text, styleClass, { center = true } = {}) {
    const label = new St.Label({
        text,
        style_class: styleClass,
        x_align: center ? Clutter.ActorAlign.CENTER : Clutter.ActorAlign.START,
    });
    try {
        label.clutter_text.line_wrap = true;
        label.clutter_text.line_wrap_mode = Pango.WrapMode.WORD_CHAR;
        label.clutter_text.ellipsize = Pango.EllipsizeMode.END;
    } catch {
        // Older Clutter builds expose wrapping through Clutter.Text only
    }
    return label;
}

export function divider({ vertical = false } = {}) {
    return new St.Widget({
        style_class: vertical ? 'pad2ps-dock-divider-vertical' : 'pad2ps-dock-divider',
        x_expand: !vertical,
        y_expand: vertical,
    });
}

export function scrollArea(child, { hscroll = false, style = null } = {}) {
    const view = new St.ScrollView({
        style_class: 'pad2ps-dock-scroll',
        hscrollbar_policy: hscroll ? St.PolicyType.AUTOMATIC : St.PolicyType.NEVER,
        vscrollbar_policy: St.PolicyType.AUTOMATIC,
        x_expand: true,
        y_expand: true,
        overlay_scrollbars: true,
    });
    if (style)
        view.style = style;
    if (typeof view.set_child === 'function')
        view.set_child(child);
    else if (typeof view.add_actor === 'function')
        view.add_actor(child);
    else
        view.add_child(child);
    return view;
}

export function iconButton({ iconName = null, gicon = null, size = 18, label = null, styleClass = 'pad2ps-dock-icon-button' } = {}) {
    const boxLayout = createBox({ vertical: label !== null, style_class: 'pad2ps-dock-icon-button-box' });
    const icon = iconName
        ? new St.Icon({ icon_name: iconName, icon_size: size, style_class: 'pad2ps-dock-icon' })
        : new St.Icon({ gicon, icon_size: size, style_class: 'pad2ps-dock-icon' });
    boxLayout.add_child(icon);

    if (label !== null)
        boxLayout.add_child(new St.Label({ text: label, style_class: 'pad2ps-dock-icon-button-label' }));

    const button = new St.Button({
        style_class: styleClass,
        can_focus: true,
        track_hover: true,
        child: boxLayout,
    });
    button.accessible_name = label ?? iconName ?? '';
    return button;
}

/**
 * Horizontal application row: bare icon on the left plus the name, with the
 * hover highlight painted by CSS on the button itself. No plate, no border.
 */
export function appRow(app, icons, { size = 24, subtitle = null, styleClass = 'pad2ps-dock-row-button' } = {}) {
    const boxLayout = createBox({ vertical: false, style_class: 'pad2ps-dock-app-row-box' });
    boxLayout.add_child(icons.createAppIcon(app, size));

    const text = createBox({ vertical: true, x_expand: true, style_class: 'pad2ps-dock-app-row-text' });
    text.add_child(new St.Label({
        text: app.get_name(),
        style_class: 'pad2ps-dock-app-row-title',
        x_align: Clutter.ActorAlign.START,
    }));
    if (subtitle) {
        text.add_child(new St.Label({
            text: subtitle,
            style_class: 'pad2ps-dock-app-row-subtitle',
            x_align: Clutter.ActorAlign.START,
        }));
    }
    boxLayout.add_child(text);

    const button = new St.Button({
        style_class: styleClass,
        can_focus: true,
        track_hover: true,
        x_expand: true,
        child: boxLayout,
    });
    button.accessible_name = app.get_name();
    return button;
}

/**
 * Clean grid tile: floating icon above a centered two-line name. The button is
 * transparent at rest and only receives the soft 0.08 white highlight on hover.
 */
export function appTile(app, icons, { size = 44, width = 96, height = 80, styleClass = 'pad2ps-dock-app-tile' } = {}) {
    const boxLayout = createBox({ vertical: true, style_class: 'pad2ps-dock-tile-box' });
    const icon = icons.createAppIcon(app, size);
    icon.x_align = Clutter.ActorAlign.CENTER;
    boxLayout.add_child(icon);
    boxLayout.add_child(wrapLabel(app.get_name(), 'pad2ps-dock-tile-label'));

    const button = new St.Button({
        style_class: styleClass,
        can_focus: true,
        track_hover: true,
        child: boxLayout,
    });
    button.set_size(width, height);
    button.accessible_name = app.get_name();
    return button;
}

/** Metro-style tile: solid block, centered icon and the name in the corner. */
export function metroTile(app, icons, { size = 32, width = 96, height = 96, accent = false } = {}) {
    const boxLayout = createBox({ vertical: true, style_class: 'pad2ps-dock-metro-box' });
    const icon = icons.createAppIcon(app, size);
    icon.x_align = Clutter.ActorAlign.CENTER;
    icon.y_align = Clutter.ActorAlign.CENTER;
    icon.y_expand = true;
    boxLayout.add_child(icon);
    boxLayout.add_child(wrapLabel(app.get_name(), 'pad2ps-dock-metro-label', { center: false }));

    const button = new St.Button({
        style_class: accent ? 'pad2ps-dock-metro pad2ps-dock-metro-accent' : 'pad2ps-dock-metro',
        can_focus: true,
        track_hover: true,
        child: boxLayout,
    });
    button.set_size(width, height);
    button.accessible_name = app.get_name();
    return button;
}

/** Round user badge used by the Windows 7 and Windows 11 footers. */
export function avatar(size = 36) {
    const bin = new St.Bin({
        style_class: 'pad2ps-dock-avatar',
        x_align: Clutter.ActorAlign.CENTER,
        y_align: Clutter.ActorAlign.CENTER,
    });
    bin.set_size(size, size);
    bin.child = new St.Icon({
        icon_name: 'avatar-default-symbolic',
        icon_size: Math.round(size * 0.55),
        style_class: 'pad2ps-dock-avatar-icon',
    });
    return bin;
}

export function grid(children, columns, { gap = 8 } = {}) {
    const container = createBox({ vertical: true, style_class: 'pad2ps-dock-grid', spacing: gap });
    for (let index = 0; index < children.length; index += columns) {
        const row = createBox({ vertical: false, style_class: 'pad2ps-dock-grid-row', spacing: gap });
        for (const child of children.slice(index, index + columns))
            row.add_child(child);
        container.add_child(row);
    }
    return container;
}
