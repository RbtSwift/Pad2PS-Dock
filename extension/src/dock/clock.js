// Relógio Deepin: HH:mm em 24h (ou 12h conforme o sistema) com popover de
// calendário mensal no estilo dde-calendar.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import GLib from 'gi://GLib';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

const WEEKDAYS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

export class CalendarPopover {
    constructor(sourceActor, arrowSide) {
        this._menu = new PopupMenu.PopupMenu(sourceActor, 0.5, arrowSide);
        Main.uiGroup.add_child(this._menu.actor);
        this._menu.actor.add_style_class_name('pad2ps-calendar-menu');
        this._menu.box.add_style_class_name('pad2ps-calendar-box');

        const today = GLib.DateTime.new_now_local();
        this._year = today.get_year();
        this._month = today.get_month();
        this._today = today;

        this._root = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            style_class: 'pad2ps-calendar',
        });
        this._menu.box.add_child(this._root);

        this._header = new St.BoxLayout({
            orientation: Clutter.Orientation.HORIZONTAL,
            style_class: 'pad2ps-calendar-header',
        });
        this._prev = new St.Button({style_class: 'pad2ps-calendar-nav', can_focus: true,
            child: new St.Icon({icon_name: 'go-previous-symbolic', icon_size: 16})});
        this._title = new St.Label({style_class: 'pad2ps-calendar-title', x_expand: true});
        this._next = new St.Button({style_class: 'pad2ps-calendar-nav', can_focus: true,
            child: new St.Icon({icon_name: 'go-next-symbolic', icon_size: 16})});
        this._header.add_child(this._prev);
        this._header.add_child(this._title);
        this._header.add_child(this._next);
        this._root.add_child(this._header);

        this._weekdays = new St.BoxLayout({
            orientation: Clutter.Orientation.HORIZONTAL,
            style_class: 'pad2ps-calendar-weekdays',
        });
        for (const day of WEEKDAYS)
            this._weekdays.add_child(new St.Label({text: day, style_class: 'pad2ps-calendar-weekday'}));
        this._root.add_child(this._weekdays);

        this._grid = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            style_class: 'pad2ps-calendar-grid',
        });
        this._root.add_child(this._grid);

        this._footer = new St.BoxLayout({
            orientation: Clutter.Orientation.HORIZONTAL,
            style_class: 'pad2ps-calendar-footer',
        });
        this._todayLabel = new St.Label({style_class: 'pad2ps-calendar-today', x_expand: true});
        const todayButton = new St.Button({
            label: 'Hoje',
            style_class: 'pad2ps-calendar-today-button',
            can_focus: true,
        });
        todayButton.connect('clicked', () => {
            const now = GLib.DateTime.new_now_local();
            this._year = now.get_year();
            this._month = now.get_month();
            this._render();
        });
        this._footer.add_child(this._todayLabel);
        this._footer.add_child(todayButton);
        this._root.add_child(this._footer);

        this._prev.connect('clicked', () => this._shiftMonth(-1));
        this._next.connect('clicked', () => this._shiftMonth(1));

        this._render();
    }

    get actor() {
        return this._menu.actor;
    }

    get menu() {
        return this._menu;
    }

    _shiftMonth(delta) {
        let month = this._month + delta;
        let year = this._year;
        if (month < 1) {
            month = 12;
            year -= 1;
        } else if (month > 12) {
            month = 1;
            year += 1;
        }
        this._month = month;
        this._year = year;
        this._render();
    }

    _render() {
        while (this._grid.get_first_child())
            this._grid.remove_child(this._grid.get_first_child());

        const first = GLib.DateTime.new_local(this._year, this._month, 1, 0, 0, 0);
        const monthName = first.format('%B %Y');
        this._title.text = monthName.charAt(0).toUpperCase() + monthName.slice(1);

        const daysInMonth = new Date(Date.UTC(this._year, this._month, 0)).getUTCDate();
        const startWeekday = first.get_day_of_week() % 7; // domingo = 0
        const today = GLib.DateTime.new_now_local();

        let day = 1;
        for (let week = 0; week < 6; week++) {
            const row = new St.BoxLayout({
                orientation: Clutter.Orientation.HORIZONTAL,
                style_class: 'pad2ps-calendar-week',
            });
            for (let column = 0; column < 7; column++) {
                const cellIndex = week * 7 + column;
                if (cellIndex < startWeekday || day > daysInMonth) {
                    row.add_child(new St.Widget({style_class: 'pad2ps-calendar-day empty'}));
                    continue;
                }
                const cell = new St.Label({
                    text: String(day),
                    style_class: 'pad2ps-calendar-day',
                    x_expand: true,
                });
                if (day === today.get_day_of_month() &&
                    this._month === today.get_month() &&
                    this._year === today.get_year())
                    cell.add_style_class_name('today');
                row.add_child(cell);
                day++;
            }
            this._grid.add_child(row);
            if (day > daysInMonth)
                break;
        }

        const todayName = today.format('%A, %d de %B');
        this._todayLabel.text = todayName.charAt(0).toUpperCase() + todayName.slice(1);
    }

    open() {
        this._menu.open();
    }

    destroy() {
        this._menu.destroy();
    }
}

export const ClockButton = GObject.registerClass(class ClockButton extends St.Button {
    constructor(settings, {arrowSide}) {
        super({style_class: 'pad2ps-clock', can_focus: true});
        this._settings = settings;
        this._arrowSide = arrowSide;
        this._popover = null;

        // Duas linhas centralizadas, como no relógio do dde-dock:
        // HH:mm em 13px negrito e a data em 10px.
        this._box = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            style_class: 'pad2ps-clock-lines',
            x_align: Clutter.ActorAlign.CENTER,
        });
        this._timeLabel = new St.Label({
            style_class: 'pad2ps-clock-time',
            x_align: Clutter.ActorAlign.CENTER,
        });
        this._dateLabel = new St.Label({
            style_class: 'pad2ps-clock-date',
            x_align: Clutter.ActorAlign.CENTER,
        });
        this._box.add_child(this._timeLabel);
        this._box.add_child(this._dateLabel);
        this.set_child(this._box);

        this._settingsChangedId = settings.connect('clock-format', () => this._update());
        this._ifaceId = settings.connectIface('clock-format', () => this._update());

        this._update();
        this._timer = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 10, () => {
            this._update();
            return GLib.SOURCE_CONTINUE;
        });

        this.connect('clicked', () => {
            if (!this._popover) {
                this._popover = new CalendarPopover(this, this._arrowSide);
                this._popover.menu.connect('open-state-changed', (menu, open) => {
                    if (!open) {
                        this._popover?.destroy();
                        this._popover = null;
                    }
                });
            }
            this._popover.open();
        });
    }

    _update() {
        const now = GLib.DateTime.new_now_local();
        const format = this._settings.clockFormat === '12h' ? '%I:%M %p' : '%H:%M';
        this._timeLabel.text = now.format(format);
        this._dateLabel.text = now.format('%d/%m');
    }

    destroy() {
        if (this._timer) {
            GLib.source_remove(this._timer);
            this._timer = 0;
        }
        this._popover?.destroy();
        this._popover = null;
        super.destroy();
    }
});
