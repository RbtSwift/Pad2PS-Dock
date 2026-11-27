import Clutter from 'gi://Clutter';
import St from 'gi://St';

import { box as createBox } from './layout.js';

export function sectionLabel(text, styleClass = 'pad2ps-dock-section-label') {
    return new St.Label({
        text,
        style_class: styleClass,
        x_align: Clutter.ActorAlign.START,
    });
}

export function divider({ vertical = false } = {}) {
    return new St.Widget({
        style_class: vertical ? 'pad2ps-dock-divider-vertical' : 'pad2ps-dock-divider',
        x_expand: !vertical,
        y_expand: vertical,
    });
}

export function scrollArea(child, { hscroll = false } = {}) {
    const view = new St.ScrollView({
        style_class: 'pad2ps-dock-scroll',
        hscrollbar_policy: hscroll ? St.PolicyType.AUTOMATIC : St.PolicyType.NEVER,
        vscrollbar_policy: St.PolicyType.AUTOMATIC,
        x_expand: true,
        y_expand: true,
        overlay_scrollbars: true,
    });
    if (typeof view.set_child === 'function')
        view.set_child(child);
    else if (typeof view.add_actor === 'function')
        view.add_actor(child);
    else
        view.add_child(child);
    return view;
}

export function iconButton({ iconName = null, gicon = null, size = 18, label = null, styleClass = 'pad2ps-dock-icon-button' } = {}) {
    const box = createBox({ vertical: label !== null, style_class: 'pad2ps-dock-icon-button-box' });
    const icon = iconName
        ? new St.Icon({ icon_name: iconName, icon_size: size, style_class: 'pad2ps-dock-icon' })
        : new St.Icon({ gicon, icon_size: size, style_class: 'pad2ps-dock-icon' });
    box.add_child(icon);

    if (label !== null) {
        box.add_child(new St.Label({ text: label, style_class: 'pad2ps-dock-icon-button-label' }));
    }

    const button = new St.Button({
        style_class: styleClass,
        can_focus: true,
        track_hover: true,
        child: box,
    });
    button.accessible_name = label ?? iconName ?? '';
    return button;
}

export function appRow(app, icons, { size = 28, subtitle = null } = {}) {
    const box = createBox({ vertical: false, style_class: 'pad2ps-dock-app-row-box' });
    box.add_child(icons.createAppIcon(app, size));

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
    box.add_child(text);

    return new St.Button({
        style_class: 'pad2ps-dock-row-button',
        can_focus: true,
        track_hover: true,
        x_expand: true,
        child: box,
    });
}

export function appTile(app, icons, { size = 40, label = true, width = 96, height = 96 } = {}) {
    const box = createBox({
        vertical: true,
        style_class: 'pad2ps-dock-tile-box',
        x_align: Clutter.ActorAlign.CENTER,
    });
    box.add_child(icons.createAppIcon(app, size));

    if (label) {
        const name = new St.Label({
            text: app.get_name(),
            style_class: 'pad2ps-dock-tile-label',
            x_align: Clutter.ActorAlign.CENTER,
        });
        try {
            name.clutter_text.ellipsize = 3;
        } catch {
            // Older Clutter exposes ellipsize differently
        }
        box.add_child(name);
    }

    const button = new St.Button({
        style_class: 'pad2ps-dock-tile',
        can_focus: true,
        track_hover: true,
        child: box,
    });
    button.set_size(width, height);
    button.accessible_name = app.get_name();
    return button;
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
