// Indicador de CPU/RAM da dock com popover de desempenho e processos,
// inspirado no plugin do deepin-system-monitor.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {SystemMetrics, formatBytes, killProcess} from './metrics.js';

function percentBar(styleClass) {
    const track = new St.Widget({
        style_class: `pad2ps-bar-track ${styleClass}`,
        height: 6,
        x_expand: true,
        y_align: Clutter.ActorAlign.CENTER,
    });
    const fill = new St.Widget({
        style_class: 'pad2ps-bar-fill',
        height: 6,
        width: 0,
        x_align: Clutter.ActorAlign.START,
    });
    track.add_child(fill);
    return {track, fill};
}

export const SystemMonitorButton = GObject.registerClass(class SystemMonitorButton extends St.Button {
    constructor(settings, {arrowSide}) {
        super({style_class: 'pad2ps-monitor', can_focus: true});
        this._settings = settings;
        this._arrowSide = arrowSide;
        this._menu = null;
        this._rows = [];

        this._box = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            style_class: 'pad2ps-monitor-labels',
        });
        this._cpuLabel = new St.Label({text: 'CPU  0%', style_class: 'pad2ps-monitor-label'});
        this._ramLabel = new St.Label({text: 'RAM  0%', style_class: 'pad2ps-monitor-label dim'});
        this._box.add_child(this._cpuLabel);
        this._box.add_child(this._ramLabel);
        this.set_child(this._box);

        this._metrics = new SystemMetrics(settings.monitorInterval);
        this._metrics.start();

        this._refreshId = settings.connect('monitor-interval', () => {
            this._metrics.stop();
            this._metrics = new SystemMetrics(settings.monitorInterval);
            this._metrics.start();
        });

        this._tickId = 0;
        this._startTicker();
        this.connect('clicked', () => this._togglePopover());
    }

    _startTicker() {
        this._tickId = setInterval(() => {
            const latest = this._metrics.latest;
            const ramPercent = latest.ramTotal > 0
                ? Math.round((latest.ramUsed / latest.ramTotal) * 100)
                : 0;
            this._cpuLabel.text = `CPU  ${latest.cpu}%`;
            this._ramLabel.text = `RAM  ${ramPercent}%`;
            if (this._menu)
                this._renderPopover(latest);
        }, 1000);
    }

    _togglePopover() {
        if (!this._menu) {
            this._menu = new PopupMenu.PopupMenu(this, 0.5, this._arrowSide);
            Main.uiGroup.add_child(this._menu.actor);
            this._menu.actor.add_style_class_name('pad2ps-monitor-menu');
            this._menu.box.add_style_class_name('pad2ps-monitor-box');
            this._buildPopover();
            this._metrics.sample(true);
            this._menu.connect('open-state-changed', (menu, open) => {
                if (!open) {
                    this._menu?.destroy();
                    this._menu = null;
                }
            });
        }
        this._menu.toggle();
    }

    _buildPopover() {
        const box = this._menu.box;

        box.add_child(new St.Label({
            text: 'Monitor do Sistema',
            style_class: 'pad2ps-monitor-title',
        }));

        this._cpuBar = percentBar('cpu');
        this._ramBar = percentBar('ram');

        const cpuRow = new St.BoxLayout({style_class: 'pad2ps-monitor-row'});
        cpuRow.add_child(new St.Label({text: 'CPU', style_class: 'pad2ps-monitor-row-label'}));
        cpuRow.add_child(this._cpuBar.track);
        this._cpuValue = new St.Label({text: '0%', style_class: 'pad2ps-monitor-row-value'});
        cpuRow.add_child(this._cpuValue);
        box.add_child(cpuRow);

        const ramRow = new St.BoxLayout({style_class: 'pad2ps-monitor-row'});
        ramRow.add_child(new St.Label({text: 'RAM', style_class: 'pad2ps-monitor-row-label'}));
        ramRow.add_child(this._ramBar.track);
        this._ramValue = new St.Label({text: '0%', style_class: 'pad2ps-monitor-row-value'});
        ramRow.add_child(this._ramValue);
        box.add_child(ramRow);

        this._ramDetail = new St.Label({text: '', style_class: 'pad2ps-monitor-detail'});
        box.add_child(this._ramDetail);

        this._loadLabel = new St.Label({text: '', style_class: 'pad2ps-monitor-detail'});
        box.add_child(this._loadLabel);

        box.add_child(new St.Label({text: 'Processos', style_class: 'pad2ps-monitor-section'}));

        this._processList = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            style_class: 'pad2ps-process-list',
        });
        box.add_child(this._processList);

        this._menu.box.set_width(340);

        this._renderPopover(this._metrics.latest);
    }

    _renderPopover(latest) {
        if (!this._menu)
            return;

        const ramPercent = latest.ramTotal > 0
            ? Math.round((latest.ramUsed / latest.ramTotal) * 100)
            : 0;

        this._cpuValue.text = `${latest.cpu}%`;
        this._ramValue.text = `${ramPercent}%`;
        this._setBar(this._cpuBar.fill, latest.cpu);
        this._setBar(this._ramBar.fill, ramPercent);
        this._ramDetail.text = `${formatBytes(latest.ramUsed)} de ${formatBytes(latest.ramTotal)}`;
        this._loadLabel.text = `Carga média: ${latest.load.map(v => v.toFixed(2)).join('  ')}`;

        while (this._processList.get_first_child())
            this._processList.remove_child(this._processList.get_first_child());

        for (const process of latest.processes.slice(0, 6)) {
            const row = new St.BoxLayout({
                orientation: Clutter.Orientation.HORIZONTAL,
                style_class: 'pad2ps-process-row',
            });
            row.add_child(new St.Label({
                text: process.name,
                style_class: 'pad2ps-process-name',
                x_expand: true,
            }));
            row.add_child(new St.Label({
                text: `PID ${process.pid}`,
                style_class: 'pad2ps-process-pid',
            }));
            const kill = new St.Button({
                style_class: 'pad2ps-process-kill',
                can_focus: true,
                child: new St.Icon({icon_name: 'process-stop-symbolic', icon_size: 12}),
            });
            kill.connect('clicked', () => {
                killProcess(process.pid);
                row.opacity = 120;
            });
            row.add_child(kill);
            this._processList.add_child(row);
        }
    }

    _setBar(fill, percent) {
        const track = fill.get_parent();
        if (!track)
            return;
        const width = Math.max(0, Math.round((track.width - 2) * percent / 100));
        fill.width = width;
    }

    destroy() {
        if (this._tickId) {
            clearInterval(this._tickId);
            this._tickId = 0;
        }
        this._settings.disconnectSignal(this._refreshId);
        this._metrics.stop();
        this._menu?.destroy();
        this._menu = null;
        super.destroy();
    }
});
