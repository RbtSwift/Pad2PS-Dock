/*
 * Pad2PS Dock — monitor de sistema embutido.
 *
 * Indicador compacto com CPU e RAM em tempo real; ao clicar, um popover com
 * barras de CPU, memória e rede mais os processos que mais consomem, cada um
 * com botão de encerrar. Inspirado no linuxdeepin/deepin-system-monitor, mas
 * vivendo dentro da dock — sem aplicativo separado.
 *
 * GPL-3.0-or-later.
 */

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Pango from 'gi://Pango';
import St from 'gi://St';

import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import { launchDesktopId } from '../core/actions.js';
import { SystemSampler, terminateProcess } from './metrics.js';

const BAR_WIDTH = 190;
const POPUP_INTERVAL_MS = 1000;
const PROCESS_EVERY = 3;

function formatSpeed(bytesPerSecond) {
    if (!Number.isFinite(bytesPerSecond) || bytesPerSecond <= 0)
        return '0 B/s';
    if (bytesPerSecond >= 1024 * 1024)
        return `${(bytesPerSecond / (1024 * 1024)).toFixed(1)} MB/s`;
    if (bytesPerSecond >= 1024)
        return `${(bytesPerSecond / 1024).toFixed(0)} kB/s`;
    return `${Math.round(bytesPerSecond)} B/s`;
}

/** Barra horizontal de uma métrica, com rótulo e valor. */
class MetricBar {
    constructor(label) {
        this.actor = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            style_class: 'pad2ps-metric',
            x_expand: true,
        });

        const head = new St.BoxLayout({ style_class: 'pad2ps-metric-head', x_expand: true });
        head.add_child(new St.Label({
            text: label,
            style_class: 'pad2ps-metric-name',
            x_expand: true,
            x_align: Clutter.ActorAlign.START,
        }));

        this._value = new St.Label({ style_class: 'pad2ps-metric-value', x_align: Clutter.ActorAlign.END });
        head.add_child(this._value);

        const track = new St.Widget({
            style_class: 'pad2ps-metric-track',
            width: BAR_WIDTH,
            height: 6,
            x_expand: false,
        });

        this._fill = new St.Widget({
            style_class: 'pad2ps-metric-fill',
            width: 0,
            height: 6,
        });
        track.add_child(this._fill);

        this.actor.add_child(head);
        this.actor.add_child(track);
    }

    set(percent, text, color = null) {
        const clamped = Math.max(0, Math.min(100, percent));
        this._value.set_text(text);
        this._fill.set_width(Math.round((BAR_WIDTH * clamped) / 100));
        this._fill.set_style(`background-color: ${color ?? '#f86999'}; border-radius: 3px;`);
    }
}

export class SystemMonitorModule {
    constructor(settings, bag) {
        this._settings = settings;
        this._bag = bag;
        this._sampler = new SystemSampler();

        this._menu = null;
        this._menuClosedId = 0;
        this._popupTimer = 0;
        this._tick = 0;
        this._bars = null;
        this._processBox = null;

        this.actor = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            style_class: 'pad2ps-monitor',
            reactive: true,
            track_hover: true,
            y_align: Clutter.ActorAlign.CENTER,
            x_align: Clutter.ActorAlign.CENTER,
        });

        this._cpuLabel = new St.Label({
            style_class: 'pad2ps-monitor-line',
            x_align: Clutter.ActorAlign.END,
        });
        this._memLabel = new St.Label({
            style_class: 'pad2ps-monitor-line pad2ps-monitor-dim',
            x_align: Clutter.ActorAlign.END,
        });

        this._cpuLabel.set_text('CPU —');
        this._memLabel.set_text('RAM —');

        this.actor.add_child(this._cpuLabel);
        this.actor.add_child(this._memLabel);

        this.actor.connect('button-press-event', (actor, event) => {
            if (event.get_button() === 1) {
                this._toggle();
                return Clutter.EVENT_STOP;
            }
            return Clutter.EVENT_PROPAGATE;
        });

        this._poll();
        bag.interval(Math.max(1000, this._settings.monitorInterval), () => {
            this._poll();
            return GLib.SOURCE_CONTINUE;
        });
    }

    _poll() {
        this._sampler.sample({
            onDone: sampler => {
                this._cpuLabel.set_text(`CPU ${Math.round(sampler.cpu)}%`);
                this._memLabel.set_text(`RAM ${Math.round(sampler.memory)}%`);
                if (this._menu)
                    this._updatePopup(sampler, true);
            },
        });
    }

    /* ------------------------------------------------------------- popover */

    _toggle() {
        if (this._menu) {
            this._menu.close();
            return;
        }
        this._open();
    }

    _open() {
        const content = this._buildContent();

        const menu = new PopupMenu.PopupMenu(this.actor, 0.5, St.Side.NONE);
        menu.box.add_style_class_name('pad2ps-popover-box');
        menu.actor.add_style_class_name('pad2ps-popover-actor');

        const item = new PopupMenu.PopupBaseMenuItem({ reactive: false, can_focus: false });
        item.add_style_class_name('pad2ps-popover-item');
        item.add_child(content);

        menu.addMenuItem(item);
        menu.connect('open-state-changed', (self, isOpen) => {
            if (isOpen)
                return;
            this._onMenuClosed(self);
        });

        this._menu = menu;
        menu.open();

        this._sampler.sample({
            processes: true,
            onDone: sampler => this._updatePopup(sampler, true),
        });

        this._startPopupTimer();
    }

    _startPopupTimer() {
        this._stopPopupTimer();
        this._tick = 0;
        this._popupTimer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, POPUP_INTERVAL_MS, () => {
            this._tick++;
            this._sampler.sample({
                processes: this._tick % PROCESS_EVERY === 0,
                onDone: sampler => this._updatePopup(sampler, this._tick % PROCESS_EVERY === 0),
            });
            return GLib.SOURCE_CONTINUE;
        });
    }

    _stopPopupTimer() {
        if (!this._popupTimer)
            return;
        GLib.source_remove(this._popupTimer);
        this._popupTimer = 0;
    }

    _buildContent() {
        const root = new St.BoxLayout({ orientation: Clutter.Orientation.VERTICAL, style_class: 'pad2ps-monitor-popover' });

        const header = new St.BoxLayout({ style_class: 'pad2ps-popover-header', x_expand: true });
        header.add_child(new St.Label({
            text: 'Monitor do sistema',
            style_class: 'pad2ps-popover-title',
            x_expand: true,
            x_align: Clutter.ActorAlign.START,
        }));
        root.add_child(header);

        this._bars = {
            cpu: new MetricBar('CPU'),
            memory: new MetricBar('Memória'),
            network: new MetricBar('Rede'),
        };

        for (const bar of Object.values(this._bars))
            root.add_child(bar.actor);

        this._processBox = new St.BoxLayout({ orientation: Clutter.Orientation.VERTICAL, style_class: 'pad2ps-process-list' });
        root.add_child(this._processBox);

        const footer = new St.BoxLayout({ style_class: 'pad2ps-popover-footer', x_expand: true });
        footer.add_child(new St.Label({
            text: this._settings.monitorInterval / 1000 + 's · /proc',
            style_class: 'pad2ps-popover-hint',
            x_expand: true,
            x_align: Clutter.ActorAlign.START,
        }));

        const openApp = new St.Button({
            style_class: 'pad2ps-popover-action',
            label: 'Monitor completo',
            can_focus: false,
            reactive: true,
            track_hover: true,
        });
        openApp.connect('clicked', () => {
            launchDesktopId('org.gnome.SystemMonitor.desktop') ||
                launchDesktopId('gnome-system-monitor.desktop');
            this._menu?.close();
        });
        footer.add_child(openApp);

        root.add_child(footer);
        return root;
    }

    _updatePopup(sampler, withProcesses) {
        if (!this._bars)
            return;

        const accent = this._settings.accentColor;
        const warm = sampler.cpu > 85 || sampler.memory > 85 ? '#ff6b6b' : accent;

        this._bars.cpu.set(sampler.cpu, `${Math.round(sampler.cpu)}%`, warm);
        this._bars.memory.set(
            sampler.memory,
            `${Math.round(sampler.memory)}% · ${Math.round(sampler.memoryUsedMb)} de ${Math.round(sampler.memoryTotalMb)} MB`,
            warm
        );

        const networkTotal = sampler.download + sampler.upload;
        const networkPercent = Math.min(100, (networkTotal / (1024 * 1024)) * 100);
        this._bars.network.set(
            networkPercent,
            `↓ ${formatSpeed(sampler.download)} · ↑ ${formatSpeed(sampler.upload)}`,
            '#7ad4c8'
        );

        if (withProcesses)
            this._rebuildProcesses(sampler.processes);
    }

    _rebuildProcesses(processes) {
        if (!this._processBox)
            return;

        let child;
        while ((child = this._processBox.get_first_child()))
            child.destroy();

        this._processBox.add_child(new St.Label({
            text: 'Processos',
            style_class: 'pad2ps-process-title',
            x_align: Clutter.ActorAlign.START,
        }));

        if (!processes.length) {
            this._processBox.add_child(new St.Label({
                text: 'Nenhum processo legível em /proc.',
                style_class: 'pad2ps-popover-hint',
            }));
            return;
        }

        for (const process of processes)
            this._processBox.add_child(this._processRow(process));
    }

    _processRow(process) {
        const row = new St.BoxLayout({ style_class: 'pad2ps-process-row', x_expand: true });

        const name = new St.Label({
            text: process.name,
            style_class: 'pad2ps-process-name',
            x_expand: true,
            x_align: Clutter.ActorAlign.START,
            y_align: Clutter.ActorAlign.CENTER,
        });
        name.clutter_text.set_ellipsize(Pango.EllipsizeMode.END);
        name.set_width(140);
        row.add_child(name);

        row.add_child(new St.Label({
            text: `${process.cpu.toFixed(1)}%`,
            style_class: 'pad2ps-process-value',
            width: 52,
            x_align: Clutter.ActorAlign.END,
            y_align: Clutter.ActorAlign.CENTER,
        }));

        row.add_child(new St.Label({
            text: `${Math.round(process.memory)} MB`,
            style_class: 'pad2ps-process-value pad2ps-monitor-dim',
            width: 62,
            x_align: Clutter.ActorAlign.END,
            y_align: Clutter.ActorAlign.CENTER,
        }));

        const kill = new St.Button({
            style_class: 'pad2ps-process-kill',
            can_focus: false,
            reactive: true,
            track_hover: true,
            y_align: Clutter.ActorAlign.CENTER,
            child: new St.Icon({ icon_name: 'window-close-symbolic', icon_size: 12 }),
        });
        kill.connect('clicked', () => {
            if (!process.owned) {
                console.warn(`[Pad2PS Dock] ${process.name} (${process.pid}) pertence a outro usuário`);
                return;
            }
            terminateProcess(process.pid);
        });
        row.add_child(kill);

        return row;
    }

    _onMenuClosed(menu) {
        if (this._menu !== menu)
            return;

        this._menu = null;
        this._bars = null;
        this._processBox = null;
        this._stopPopupTimer();

        this._menuClosedId = GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
            this._menuClosedId = 0;
            try {
                menu.destroy();
            } catch {
                /* já destruído */
            }
            return GLib.SOURCE_REMOVE;
        });
    }

    destroy() {
        this._stopPopupTimer();
        if (this._menuClosedId) {
            GLib.source_remove(this._menuClosedId);
            this._menuClosedId = 0;
        }

        this._menu?.destroy();
        this._menu = null;
        this._bars = null;
        this._processBox = null;

        this.actor.destroy();
    }
}
