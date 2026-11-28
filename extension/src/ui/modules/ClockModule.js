/*
* Pad2PS Dock — modification by the Pad2PS team (RbtSwift), 2026.
* Based on the Dhruva engine <https://github.com/NarkAgni/dhruva>.
*
* Dhruva GNOME Extension
* Copyright (C) 2026 NarkAgni
*
* This program is free software: you can redistribute it and/or modify
* it under the terms of the GNU General Public License as published by
* the Free Software Foundation, either version 3 of the License, or
* any later version.
*
* This program is distributed in the hope that it will be useful,
* but WITHOUT ANY WARRANTY; without even the implied warranty of
* MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
* GNU General Public License for more details.
*
* You should have received a copy of the GNU General Public License
* along with this program. If not, see <https://www.gnu.org/licenses/>.
*/


import St from 'gi://St';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Pango from 'gi://Pango';
import Clutter from 'gi://Clutter';
import PangoCairo from 'gi://PangoCairo';
import { _ } from '../../i18n.js';

import { Settings } from '../../core/SettingsManager.js';
import { TimeoutTracker } from '../../core/TimeoutTracker.js';


const CLOCK_TICK_INTERVAL_MS = 1000;
const GNOME_INTERFACE_SCHEMA = 'org.gnome.desktop.interface';


/* The panel reads org.gnome.desktop.interface, so the dock reads it too and the
   two never disagree. Guarded because the schema is absent in minimal sessions. */
function gnomeInterface() {
    const source = Gio.SettingsSchemaSource.get_default();
    if (!source || !source.lookup(GNOME_INTERFACE_SCHEMA, true)) return null;
    return new Gio.Settings({ schema_id: GNOME_INTERFACE_SCHEMA });
}


function clockFormat(iface) {
    const use12h = iface
        ? iface.get_string('clock-format') === '12h'
        : !Settings.use24hClock;
    const showSeconds = iface ? iface.get_boolean('clock-show-seconds') : false;

    if (use12h) return showSeconds ? '%-l:%M:%S %p' : '%-l:%M %p';
    return showSeconds ? '%H:%M:%S' : '%H:%M';
}


export function buildClockModule(dockUI) {
    const isVertical = dockUI.dockPosition === 'LEFT' || dockUI.dockPosition === 'RIGHT';

    if (!Settings.showClock || isVertical) {
        return null;
    }

    const fontSize = Settings.clockFontSize || 15;
    const iface = gnomeInterface();

    let timeFormat = clockFormat(iface);
    let currentTimeString = GLib.DateTime.new_now_local().format(timeFormat);

    const clockLabel = new St.DrawingArea({
        y_align: Clutter.ActorAlign.CENTER,
        style_class: 'dock-clock-label'
    });

    const layout = clockLabel.create_pango_layout(currentTimeString);
    const desc = Pango.FontDescription.from_string(`Sans Bold ${fontSize}px`);
    layout.set_font_description(desc);

    const updateDimensions = () => {
        layout.set_text(currentTimeString, -1);
        const [textWidth, textHeight] = layout.get_pixel_size();
        clockLabel.set_size(textWidth + 8, textHeight + 4);
    };
    updateDimensions();

    clockLabel.connectObject('repaint', (area) => {
        const cr = area.get_context();
        const [width, height] = area.get_surface_size();
        const [textWidth, textHeight] = layout.get_pixel_size();

        const x = (width - textWidth) / 2;
        const y = (height - textHeight) / 2;

        cr.setSourceRGBA(0, 0, 0, 0.7);
        cr.moveTo(x, y + 1);
        PangoCairo.show_layout(cr, layout);

        cr.setSourceRGBA(1, 1, 1, 0.9);
        cr.moveTo(x, y);
        PangoCairo.show_layout(cr, layout);

        cr.$dispose();
    }, clockLabel);

    const clockBtn = new St.Bin({
        child: clockLabel,
        style_class: 'dock-app-button clock-module',
        reactive: true,
        track_hover: false,
        can_focus: false
    });
    clockBtn.set_pivot_point(0.5, 0.5);

    clockBtn.ease = function (props) {
        const newProps = Object.assign({}, props);
        delete newProps.scale_x;
        delete newProps.scale_y;
        Clutter.Actor.prototype.ease.call(this, newProps);
    };

    const origScale = clockBtn.set_scale.bind(clockBtn);
    clockBtn.set_scale = (sx, sy) => {
        if (sx === 1 && sy === 1) origScale(sx, sy);
    };

    clockBtn._delegate = {
        app: {
            get_name: () => _('Data e hora'),
            get_state: () => 0,
            get_windows: () => []
        }
    };

    clockBtn.timers = new TimeoutTracker();
    clockBtn._timeoutId = 0;

    const refresh = force => {
        const next = GLib.DateTime.new_now_local().format(timeFormat);
        if (!force && next === currentTimeString) return;
        currentTimeString = next;
        updateDimensions();
        clockLabel.queue_repaint();
    };

    const updateClock = () => {
        refresh(false);
        return GLib.SOURCE_CONTINUE;
    };

    /* Format changes (24h/12h and seconds) repaint right away instead of
       waiting for the next tick or a Shell restart. */
    if (!iface && dockUI.settings) {
        dockUI.settings.connectObject('changed::use-24h-clock', () => {
            timeFormat = clockFormat(null);
            refresh(true);
        }, clockBtn);
    }

    if (iface) {
        iface.connectObject(
            'changed::clock-format', () => {
                timeFormat = clockFormat(iface);
                refresh(true);
            },
            'changed::clock-show-seconds', () => {
                timeFormat = clockFormat(iface);
                refresh(true);
            },
            clockBtn
        );
    }

    if (clockBtn._timeoutId) {
        clockBtn.timers.remove(clockBtn._timeoutId);
        clockBtn._timeoutId = 0;
    }
    clockBtn._timeoutId = clockBtn.timers.addTimeout(GLib.PRIORITY_DEFAULT, CLOCK_TICK_INTERVAL_MS, updateClock);

    clockBtn.connectObject('destroy', () => {
        if (iface) iface.disconnectObject(clockBtn);
        if (clockBtn._timeoutId) {
            clockBtn.timers.remove(clockBtn._timeoutId);
            clockBtn._timeoutId = 0;
        }
        clockBtn.timers.destroy();
    }, clockBtn);

    return clockBtn;
}
