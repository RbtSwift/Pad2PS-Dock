/*
 * Pad2PS Dock — dock principal.
 *
 * Dois modos, como no dde-dock:
 *  · fashion    → cápsula flutuante, cantos arredondados, margem da borda;
 *  · efficient  → barra contínua de ponta a ponta, com pílula de áreas de
 *                 trabalho, bandeja, relógio e botão de área de trabalho.
 *
 * A geometria é recalculada a cada `monitors-changed` e o ator é registrado no
 * chrome do Shell com `trackFullscreen`, então a dock desaparece sozinha sobre
 * apps em tela cheia.
 *
 * GPL-3.0-or-later.
 */

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as AppFavorites from 'resource:///org/gnome/shell/ui/appFavorites.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import { rgba } from '../core/settings.js';
import { Launcher } from '../launcher/launcher.js';
import {
    BatteryIndicator,
    KeyboardLayoutIndicator,
    NotificationIndicator,
    PowerButton,
    TrashIndicator,
} from './indicators.js';
import { Intellihide } from './intellihide.js';
import { DockItem } from './item.js';
import { ClockModule, DesktopButton, TrayButton, WorkspacePill, createSeparator } from './modules.js';
import { SystemMonitorModule } from './systemMonitor.js';

const REBUILD_DEBOUNCE_MS = 60;

/** Fatores de ampliação por distância do ícone sob o cursor. */
const HOVER_FALLOFF = [1, 0.55, 0.22];

export class Dock {
    constructor({ settings, catalog, bag, path, openPreferences }) {
        this._settings = settings;
        this._catalog = catalog;
        this._bag = bag;
        this._path = path;
        this._openPreferences = openPreferences;

        this._items = [];
        this._hovered = null;
        this._rebuildId = 0;
        this._container = null;
        this._box = null;
        this._modules = [];
        this._intellihide = null;
    }

    /* ------------------------------------------------------------ ciclo */

    enable() {
        this._launcher = new Launcher({
            settings: this._settings,
            catalog: this._catalog,
            openPreferences: this._openPreferences,
        });

        this._container = new St.Widget({
            reactive: false,
            layout_manager: new Clutter.BinLayout(),
        });
        Main.layoutManager.addChrome(this._container, { trackFullscreen: true });

        this._box = new St.BoxLayout({
            style_class: 'pad2ps-dock',
            reactive: true,
            track_hover: true,
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.END,
        });
        this._container.add_child(this._box);

        this._intellihide = new Intellihide({
            actor: this._box,
            settings: this._settings,
            bag: this._bag,
        });

        this._buildContent();
        this._applyStyle();
        this._syncGeometry();
        this._connectSignals();
    }

    destroy() {
        if (this._rebuildId) {
            GLib.source_remove(this._rebuildId);
            this._rebuildId = 0;
        }

        this._launcher?.destroy();
        this._launcher = null;

        this._destroyItems();
        this._destroyModules();
        this._intellihide = null;

        if (this._container) {
            Main.layoutManager.removeChrome(this._container);
            this._container.destroy();
            this._container = null;
        }
        this._box = null;
        this._items = [];
    }

    /* ---------------------------------------------------------- estrutura */

    _buildContent() {
        this._destroyItems();
        this._destroyModules();

        let child;
        while ((child = this._box.get_first_child()))
            child.destroy();

        const efficient = this._settings.isEfficient;

        this._launcherButton = this._buildLauncherButton();
        this._box.add_child(this._launcherButton);

        if (efficient && this._settings.showWorkspacePill) {
            this._workspacePill = new WorkspacePill(this._bag);
            this._box.add_child(this._workspacePill.actor);
            this._box.add_child(createSeparator('pad2ps-dock-separator'));
        }

        this._appsBox = new St.BoxLayout({
            style_class: 'pad2ps-dock-apps',
            reactive: true,
            y_align: Clutter.ActorAlign.END,
            x_align: Clutter.ActorAlign.CENTER,
        });
        this._appsBox.x_expand = efficient;
        this._box.add_child(this._appsBox);

        this._rebuildApps();

        this._modulesBox = new St.BoxLayout({
            style_class: 'pad2ps-dock-modules',
            reactive: false,
            y_align: Clutter.ActorAlign.END,
            x_align: Clutter.ActorAlign.END,
        });

        if (this._settings.showSystemMonitor) {
            this._monitor = new SystemMonitorModule(this._settings, this._bag);
            this._addModule(this._monitor);
        }
        if (this._settings.showKeyboardLayout) {
            this._layout = new KeyboardLayoutIndicator();
            this._addModule(this._layout);
        }
        if (this._settings.showBattery) {
            this._battery = new BatteryIndicator();
            this._addModule(this._battery);
        }
        if (this._settings.showNotifications) {
            this._notifications = new NotificationIndicator();
            this._addModule(this._notifications);
        }
        if (this._settings.showTrash) {
            this._trash = new TrashIndicator();
            this._addModule(this._trash);
        }
        if (this._settings.showClock) {
            this._clock = new ClockModule(this._settings, { onClick: () => this._toggleCalendar() });
            this._addModule(this._clock);
        }
        if (this._settings.showTray) {
            this._tray = new TrayButton();
            this._addModule(this._tray);
        }
        if (this._settings.showPowerButton) {
            this._power = new PowerButton();
            this._addModule(this._power);
        }
        if (this._settings.showDesktopButton) {
            this._desktop = new DesktopButton();
            this._addModule(this._desktop);
        }

        if (this._modulesBox.get_n_children() > 0) {
            this._box.add_child(createSeparator('pad2ps-dock-separator'));
            this._box.add_child(this._modulesBox);
        }

        this._applyStyle();
    }

    _addModule(module) {
        if (!module)
            return;
        this._modules.push(module);
        this._modulesBox.add_child(module.actor);
    }

    _destroyModules() {
        for (const module of this._modules) {
            try {
                module.destroy();
            } catch (error) {
                console.warn(`[Pad2PS Dock] módulo: ${error.message}`);
            }
        }

        this._modules = [];
        this._monitor = null;
        this._layout = null;
        this._battery = null;
        this._notifications = null;
        this._trash = null;
        this._power = null;
        this._clock = null;
        this._workspacePill = null;
        this._tray = null;
        this._desktop = null;
    }

    _toggleCalendar() {
        try {
            Main.panel.statusArea?.dateMenu?.menu?.toggle();
        } catch (error) {
            console.warn(`[Pad2PS Dock] calendário: ${error.message}`);
        }
    }

    _buildLauncherButton() {
        const button = new St.BoxLayout({
            style_class: 'pad2ps-launcher-button',
            reactive: true,
            track_hover: true,
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER,
        });

        this._launcherIcon = new St.Icon({
            style_class: 'pad2ps-launcher-icon',
            icon_size: this._settings.launcherIconSize,
            y_align: Clutter.ActorAlign.CENTER,
        });

        const logo = this._logoGicon();
        if (logo)
            this._launcherIcon.set_gicon(logo);
        else
            this._launcherIcon.set_icon_name('view-app-grid-symbolic');

        this._launcherLabel = new St.Label({
            text: 'Aplicativos',
            style_class: 'pad2ps-launcher-label',
            visible: this._settings.showAppsLabel,
            y_align: Clutter.ActorAlign.CENTER,
        });

        button.add_child(this._launcherIcon);
        button.add_child(this._launcherLabel);

        button.connect('button-press-event', (actor, event) => {
            const mouseButton = event.get_button();
            if (mouseButton === 1) {
                this._launcher.toggle(button);
                return Clutter.EVENT_STOP;
            }
            if (mouseButton === 3) {
                this._openPreferences?.();
                return Clutter.EVENT_STOP;
            }
            return Clutter.EVENT_PROPAGATE;
        });

        return button;
    }

    _logoGicon() {
        const path = this._path ? `${this._path}/assets/pad2ps-dock.svg` : null;
        if (!path)
            return null;

        const file = Gio.File.new_for_path(path);
        return file.query_exists(null) ? new Gio.FileIcon({ file }) : null;
    }

    /* ------------------------------------------------------------- estilo */

    _applyStyle() {
        if (!this._box)
            return;

        const efficient = this._settings.isEfficient;
        this._box.set_style_class_name(`pad2ps-dock ${efficient ? 'pad2ps-dock-efficient' : 'pad2ps-dock-fashion'}`);

        const radius = efficient ? 0 : this._settings.borderRadius;
        const background = rgba(
            this._settings.backgroundColor,
            this._settings.backgroundOpacity / 100
        );

        this._box.set_style(`background-color: ${background}; border-radius: ${radius}px;`);

        if (this._appsBox)
            this._appsBox.set_style(`spacing: ${this._settings.iconSpacing}px;`);

        if (this._launcherIcon) {
            this._launcherIcon.icon_size = this._settings.launcherIconSize;
            this._launcherIcon.set_style(`color: ${this._settings.accentColor};`);
        }
        if (this._launcherLabel)
            this._launcherLabel.visible = this._settings.showAppsLabel;

        for (const item of this._items)
            item.refreshIndicator();
    }

    _syncGeometry() {
        if (!this._container)
            return;

        const monitor = Main.layoutManager.primaryMonitor;
        if (!monitor)
            return;

        const workArea = Main.layoutManager.getWorkAreaForMonitor(monitor.index);
        const efficient = this._settings.isEfficient;
        const margin = efficient ? 0 : Math.min(this._settings.margin, Math.max(0, workArea.height - 96));

        this._container.set_position(workArea.x, workArea.y);
        this._container.set_size(workArea.width, Math.max(56, workArea.height - margin));

        this._box.x_expand = efficient;
        this._box.x_align = efficient ? Clutter.ActorAlign.FILL : Clutter.ActorAlign.CENTER;

        const height = this._box.height || Math.max(56, this._settings.iconSize + 24);
        this._intellihide?.updateGeometry({
            x: workArea.x,
            y: workArea.y + workArea.height - height,
            width: workArea.width,
            height,
        });
    }

    /* ---------------------------------------------------------- aplicativos */

    _destroyItems() {
        for (const item of this._items)
            item.destroy();
        this._items = [];
        this._hovered = null;
    }

    _rebuildApps() {
        if (!this._appsBox)
            return;

        this._destroyItems();

        let child;
        while ((child = this._appsBox.get_first_child()))
            child.destroy();

        const favorites = AppFavorites.getAppFavorites();
        let pinned = [];
        try {
            pinned = favorites.getFavorites().filter(app => app !== null);
        } catch (error) {
            console.warn(`[Pad2PS Dock] favoritos: ${error.message}`);
        }

        const pinnedIds = new Set(pinned.map(app => app.get_id()));
        for (const app of pinned)
            this._addItem(app);

        let running = [];
        if (this._settings.showRunningApps) {
            running = this._catalog.apps.filter(app => {
                if (pinnedIds.has(app.get_id()))
                    return false;
                try {
                    return app.state === Shell.AppState.RUNNING;
                } catch {
                    return false;
                }
            });
        }

        if (pinned.length > 0 && running.length > 0 && this._settings.showPinnedRunningSeparator)
            this._appsBox.add_child(createSeparator('pad2ps-dock-apps-separator'));

        for (const app of running)
            this._addItem(app);

        this._syncIndicators();
    }

    _addItem(app) {
        const item = new DockItem(app, this._settings, {
            onHover: hovered => this._onItemHover(hovered),
            onLeave: () => this._resetHover(),
            onActivate: () => this._resetHover(),
        });
        this._items.push(item);
        this._appsBox.add_child(item.actor);
    }

    _syncIndicators() {
        for (const item of this._items) {
            let running = false;
            let focused = false;

            try {
                const windows = item.app.get_windows().filter(window => !window.is_skip_taskbar());
                running = windows.length > 0;
                focused = windows.some(window => window.has_focus());
            } catch {
                /* app sem janelas consultáveis */
            }

            item.updateState(running, focused);
        }
    }

    _scheduleRebuild() {
        if (this._rebuildId)
            return;

        this._rebuildId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, REBUILD_DEBOUNCE_MS, () => {
            this._rebuildId = 0;
            this._rebuildApps();
            return GLib.SOURCE_REMOVE;
        });
    }

    /* --------------------------------------------------------------- zoom */

    _onItemHover(item) {
        this._hovered = item;
        const index = this._items.indexOf(item);
        if (index < 0)
            return;

        const factor = this._settings.hoverZoom ? this._settings.hoverZoomFactor : 1;

        this._items.forEach((other, position) => {
            const distance = Math.abs(position - index);
            const influence = HOVER_FALLOFF[distance] ?? 0;
            other.setHover(1 + (factor - 1) * influence);
        });
    }

    _resetHover() {
        this._hovered = null;
        for (const item of this._items)
            item.setHover(1);
    }

    /* ------------------------------------------------------------- sinais */

    _connectSignals() {
        const settings = this._settings.gsettings;

        for (const key of ['dock-mode', 'show-clock', 'show-tray', 'show-desktop-button', 'show-workspace-pill',
            'show-system-monitor', 'monitor-interval', 'show-battery', 'show-keyboard-layout',
            'show-notifications', 'show-trash', 'show-power-button'])
            this._bag.signal(settings, `changed::${key}`, () => this._buildContent());

        this._bag.signal(settings, 'changed::intellihide-mode', () => {
            this._intellihide?.setMode(this._settings.intellihideMode);
        });

        for (const key of ['background-color', 'background-opacity', 'border-radius', 'accent-color',
            'icon-spacing', 'show-apps-label', 'launcher-icon-size'])
            this._bag.signal(settings, `changed::${key}`, () => this._applyStyle());

        this._bag.signal(settings, 'changed::icon-size', () => {
            for (const item of this._items)
                item.setIconSize(this._settings.iconSize);
            this._applyStyle();
            this._syncGeometry();
        });

        for (const key of ['indicator-style', 'show-pinned-running-separator', 'show-running-apps'])
            this._bag.signal(settings, `changed::${key}`, () => this._rebuildApps());

        this._bag.signal(Main.layoutManager, 'monitors-changed', () => this._syncGeometry());

        this._bag.signal(Main.overview, 'showing', () => this._container?.hide());
        this._bag.signal(Main.overview, 'hidden', () => this._container?.show());

        this._bag.signal(global.display, 'notify::focus-window', () => this._syncIndicators());

        const appSystem = Shell.AppSystem.get_default();
        this._bag.signal(appSystem, 'app-state-changed', () => this._scheduleRebuild());
        this._bag.signal(appSystem, 'installed-changed', () => {
            this._catalog.invalidate();
            this._scheduleRebuild();
        });

        this._bag.signal(AppFavorites.getAppFavorites(), 'changed', () => this._scheduleRebuild());
    }
}
