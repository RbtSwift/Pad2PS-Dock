// Dock principal — porta do dde-dock para o GNOME Shell 51.
//
// Composição, como no dde-dock original:
//   [ launcher | multitarefa | apps fixados/abertos ]  ...espaçador...
//   [ bandeja compacta | energia | relógio | filete de área de trabalho ]
//
// Regra de posicionamento: a dock é sempre ancorada na borda do monitor.
// A posição é recalculada após cada mudança de tamanho (notify::width /
// notify::height), após reconstruir os módulos e em monitors-changed.

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {DDE} from '../core/settings.js';
import {addBlurEffect} from '../core/theme.js';
import {showDesktop, toggleOverview} from '../core/actions.js';

import {AppButton} from './appItem.js';
import {ClockButton} from './clock.js';
import {SystemMonitorButton} from './systemMonitor.js';
import {ClipboardButton} from './clipboard.js';
import {
    BatteryIndicator,
    KeyboardLayoutIndicator,
    NotificationIndicator,
    QuickToggles,
    TrashIndicator,
} from './indicators.js';
import {Intellihide} from './intellihide.js';

/**
 * Ícone do launcher Deepin: 3×3 pontos circulares, o glifo do dde-launcher.
 * Substitui a grade genérica view-app-grid-symbolic do GNOME.
 */
function buildLauncherGlyph() {
    const glyph = new St.Widget({
        style_class: 'pad2ps-launcher-glyph',
        layout_manager: new Clutter.GridLayout({column_spacing: 2, row_spacing: 2}),
        width: 16,
        height: 16,
        x_align: Clutter.ActorAlign.CENTER,
        y_align: Clutter.ActorAlign.CENTER,
    });

    const layout = glyph.layout_manager;
    for (let row = 0; row < 3; row++) {
        for (let column = 0; column < 3; column++) {
            layout.attach(new St.Widget({
                style_class: 'pad2ps-launcher-glyph-dot',
                width: 4,
                height: 4,
                x_align: Clutter.ActorAlign.CENTER,
                y_align: Clutter.ActorAlign.CENTER,
            }), column, row, 1, 1);
        }
    }
    return glyph;
}

/** Visão geral: duas janelas sobrepostas, não uma segunda grade de pontos. */
function buildMultitaskGlyph() {
    const glyph = new St.Widget({
        style_class: 'pad2ps-multitask-glyph',
        layout_manager: new Clutter.BinLayout(),
        width: 18,
        height: 16,
        x_align: Clutter.ActorAlign.CENTER,
        y_align: Clutter.ActorAlign.CENTER,
    });

    glyph.add_child(new St.Widget({
        style_class: 'pad2ps-multitask-window-back',
        width: 12,
        height: 9,
        x_align: Clutter.ActorAlign.START,
        y_align: Clutter.ActorAlign.START,
    }));
    glyph.add_child(new St.Widget({
        style_class: 'pad2ps-multitask-window-front',
        width: 12,
        height: 9,
        x_align: Clutter.ActorAlign.END,
        y_align: Clutter.ActorAlign.END,
    }));
    return glyph;
}

export class Dock {
    constructor({settings, theme, catalog, monitorIndex, launcher, powerOverlay}) {
        this._settings = settings;
        this._theme = theme;
        this._catalog = catalog;
        this._monitorIndex = monitorIndex;
        this._launcher = launcher;
        this._powerOverlay = powerOverlay;

        this._apps = new Map();
        this._signals = [];
        this._blurEffect = null;
        this._layoutId = 0;
        this._updatingGeometry = false;
        this._intellihide = null;
        this._chromeAdded = false;
        this._destroyed = false;

        this.actor = new St.BoxLayout({
            name: 'pad2ps-dock',
            style_class: 'pad2ps-dock',
            reactive: true,
            track_hover: true,
        });
        this.actor.add_style_class_name(settings.dockMode === 'fashion'
            ? 'pad2ps-fashion'
            : 'pad2ps-efficient');
        this._theme.apply(this.actor);

        this._build();
        this._addChrome();
        this._setupIntellihide();
        this._connectSignals();
        this._scheduleGeometry();

        this._themeListener = (theme) => {
            theme.apply(this.actor);
            this._applyGlass();
            this._applyBlur();
        };
        this._theme.connect(this._themeListener);
        this._applyGlass();
        this._applyBlur();
    }

    get monitorIndex() {
        return this._monitorIndex;
    }

    get launcherButton() {
        return this._launcherButton;
    }

    get arrowSide() {
        return this._arrowSide();
    }

    get monitor() {
        return Main.layoutManager.monitors[this._monitorIndex]
            ?? Main.layoutManager.primaryMonitor;
    }

    get position() {
        return this._settings.dockPosition;
    }

    get isHorizontal() {
        return this.position === 'bottom' || this.position === 'top';
    }

    get iconSize() {
        return Math.max(DDE.iconSizeMin,
            Math.min(DDE.iconSizeMax, this._settings.dockIconSize));
    }

    /* ------------------------------------------------------------- build */
    _build() {
        this.actor.orientation = this.isHorizontal
            ? Clutter.Orientation.HORIZONTAL
            : Clutter.Orientation.VERTICAL;
        this.actor.add_style_class_name(this.isHorizontal
            ? 'pad2ps-horizontal'
            : 'pad2ps-vertical');

        const horizontal = this.isHorizontal;

        // Grupo esquerdo (início): launcher, multitarefa e aplicativos.
        this._leftBox = new St.BoxLayout({
            name: 'pad2ps-dock-left',
            style_class: 'pad2ps-dock-left',
            orientation: this.actor.orientation,
            x_align: horizontal ? Clutter.ActorAlign.START : Clutter.ActorAlign.CENTER,
            y_align: horizontal ? Clutter.ActorAlign.CENTER : Clutter.ActorAlign.START,
        });

        this._launcherButton = new St.Button({
            style_class: 'pad2ps-launcher-button',
            can_focus: true,
            child: buildLauncherGlyph(),
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER,
        });
        this._launcherButton.connect('clicked', () => this._launcher?.toggle(this));
        this._leftBox.add_child(this._launcherButton);

        if (this._settings.showMultitask) {
            this._multitaskButton = new St.Button({
                style_class: 'pad2ps-multitask-button',
                can_focus: true,
                child: buildMultitaskGlyph(),
                x_align: Clutter.ActorAlign.CENTER,
                y_align: Clutter.ActorAlign.CENTER,
            });
            this._multitaskButton.connect('clicked', () => toggleOverview());
            this._leftBox.add_child(this._multitaskButton);
        }

        this._appsBox = new St.BoxLayout({
            orientation: this.actor.orientation,
            style_class: 'pad2ps-apps',
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER,
        });
        this._leftBox.add_child(this._appsBox);
        this._syncApps();

        // Espaçador expansível: joga a bandeja para a extrema direita no modo
        // Efficient e colapsa para 0 no Fashion (largura natural da cápsula).
        this._spacer = new St.Widget({
            name: 'pad2ps-dock-spacer',
            style_class: 'pad2ps-dock-spacer',
            x_expand: horizontal,
            y_expand: !horizontal,
            x_align: Clutter.ActorAlign.FILL,
            y_align: Clutter.ActorAlign.FILL,
        });

        // Grupo direito (fim): bandeja, relógio e filete de área de trabalho.
        this._rightBox = new St.BoxLayout({
            name: 'pad2ps-dock-right',
            style_class: 'pad2ps-dock-right',
            orientation: this.actor.orientation,
            x_align: horizontal ? Clutter.ActorAlign.END : Clutter.ActorAlign.CENTER,
            y_align: horizontal ? Clutter.ActorAlign.CENTER : Clutter.ActorAlign.END,
        });

        this._trayBox = new St.BoxLayout({
            orientation: this.actor.orientation,
            style_class: 'pad2ps-tray',
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER,
        });
        this._rightBox.add_child(this._trayBox);
        this._buildTray();

        if (this._settings.showDesktop) {
            this._showDesktopButton = new St.Button({
                name: 'pad2ps-show-desktop',
                style_class: 'pad2ps-show-desktop',
                can_focus: true,
                reactive: true,
                x_expand: false,
                y_expand: false,
                x_align: Clutter.ActorAlign.END,
                y_align: Clutter.ActorAlign.FILL,
            });
            this._showDesktopButton.connect('clicked', () => showDesktop());
            this._rightBox.add_child(this._showDesktopButton);
        }

        this.actor.add_child(this._leftBox);
        this.actor.add_child(this._spacer);
        this.actor.add_child(this._rightBox);
    }

    _separator() {
        return new St.Widget({style_class: 'pad2ps-separator'});
    }

    _buildTray() {
        const arrowSide = this._arrowSide();
        this._trayBox.add_child(this._separator());

        if (this._settings.showSystemMonitor) {
            this._systemMonitor = new SystemMonitorButton(this._settings, {arrowSide});
            this._trayBox.add_child(this._systemMonitor);
        }

        if (this._settings.showClipboard) {
            this._clipboard = new ClipboardButton(this._settings, {arrowSide});
            this._trayBox.add_child(this._clipboard);
        }

        if (this._settings.showKeyboardLayout) {
            this._keyboard = new KeyboardLayoutIndicator(this._settings);
            this._trayBox.add_child(this._keyboard);
        }

        if (this._settings.showBattery) {
            this._battery = new BatteryIndicator(this._settings);
            this._trayBox.add_child(this._battery);
        }

        if (this._settings.showNotifications) {
            this._notifications = new NotificationIndicator(this._settings);
            this._trayBox.add_child(this._notifications);
        }

        if (this._settings.showTrash) {
            this._trash = new TrashIndicator(this._settings, {arrowSide});
            this._trayBox.add_child(this._trash);
        }

        // Rede e som: os dois primeiros ícones da bandeja Deepin.
        if (this._settings.quickToggles) {
            this._quickToggles = new QuickToggles(this._settings);
            this._trayBox.add_child(this._quickToggles);
        }

        // Um único botão de energia, à esquerda do relógio.
        if (this._settings.showPowerButton) {
            this._powerButton = new St.Button({
                style_class: 'pad2ps-indicator pad2ps-power-button',
                can_focus: true,
                child: new St.Icon({icon_name: 'system-shutdown-symbolic', icon_size: 16}),
            });
            this._powerButton.connect('clicked', () => this._powerOverlay?.toggle());
            this._trayBox.add_child(this._powerButton);
        }

        if (this._settings.showClock) {
            this._clock = new ClockButton(this._settings, {arrowSide});
            this._trayBox.add_child(this._clock);
        }
    }

    _arrowSide() {
        switch (this.position) {
        case 'top':
            return St.Side.TOP;
        case 'left':
            return St.Side.LEFT;
        case 'right':
            return St.Side.RIGHT;
        case 'bottom':
        default:
            return St.Side.BOTTOM;
        }
    }

    /* ------------------------------------------------------------- apps */
    _syncApps() {
        const pinned = this._settings.pinnedApps;
        const running = [];
        for (const app of this._catalog.apps) {
            if (!app.app)
                continue;
            let windows = [];
            try {
                windows = app.app.get_windows();
            } catch (e) {
                windows = [];
            }
            if (windows.length > 0 && !pinned.includes(app.id))
                running.push(app);
        }

        const entries = [];
        for (const id of pinned) {
            const entry = this._catalog.lookup(id);
            if (entry?.app)
                entries.push({entry, pinned: true});
        }
        for (const entry of running)
            entries.push({entry, pinned: false});

        const previous = new Map(this._apps);
        this._apps.clear();

        while (this._appsBox.get_first_child())
            this._appsBox.remove_child(this._appsBox.get_first_child());

        for (const {entry, pinned: isPinned} of entries) {
            const existing = previous.get(entry.id);
            if (existing) {
                existing.setPinned(isPinned);
                this._appsBox.add_child(existing);
                this._apps.set(entry.id, existing);
                previous.delete(entry.id);
                continue;
            }
            const button = new AppButton(entry, {
                settings: this._settings,
                iconSize: this.iconSize,
                orientation: this.actor.orientation,
                isPinned,
                onDragMove: (item, x, y) => this._onAppDragMove(item, x, y),
                onDragEnd: () => this._savePinnedOrder(),
            });
            this._appsBox.add_child(button);
            this._apps.set(entry.id, button);
        }

        for (const leftover of previous.values())
            leftover.destroy();

        this._scheduleGeometry();
    }

    _updateStates() {
        for (const button of this._apps.values())
            button.updateState();
    }

    _onAppDragMove(button, x, y) {
        const children = this._appsBox.get_children();
        const current = children.indexOf(button);
        if (current < 0)
            return;

        let target = current;
        for (let index = 0; index < children.length; index++) {
            const child = children[index];
            if (child === button)
                continue;
            const [childX, childY] = child.get_transformed_position();
            const middle = this.isHorizontal
                ? childX + child.width / 2
                : childY + child.height / 2;
            const value = this.isHorizontal ? x : y;
            if (value < middle) {
                target = index;
                break;
            }
            target = index;
        }
        if (target !== current)
            this._appsBox.set_child_at_index(button, target);
    }

    _savePinnedOrder() {
        const order = [];
        for (const child of this._appsBox.get_children()) {
            if (child instanceof AppButton && child.pinned)
                order.push(child.entry.id);
        }
        const current = this._settings.pinnedApps;
        if (order.length && order.join(',') !== current.join(','))
            this._settings.setPinnedApps(order);
    }

    /* --------------------------------------------------------- chrome */
    _addChrome() {
        if (this._chromeAdded)
            return;
        const efficient = this._settings.dockMode === 'efficient';
        Main.layoutManager.addChrome(this.actor, {
            affectsStruts: efficient,
            trackFullscreen: true,
        });
        this._chromeAdded = true;
    }

    _removeChrome() {
        if (!this._chromeAdded)
            return;
        try {
            Main.layoutManager.removeChrome(this.actor);
        } catch (e) {
            /* já removido */
        }
        this._chromeAdded = false;
    }

    /** Vidro fosco original do DDE: cor nativa + opacidade configurada. */
    _applyGlass() {
        const rgb = this._theme.isDark ? '30, 33, 40' : '242, 244, 248';
        const alpha = Math.max(0.30, Math.min(1.0, this._settings.dockOpacity));
        this.actor.set_style(
            `background-color: rgba(${rgb}, ${alpha}); ` +
            `border-width: 1px; border-style: solid; border-color: ${DDE.glassBorder};`);
    }

    _applyBlur() {
        if (this._blurEffect) {
            try {
                this.actor.remove_effect(this._blurEffect);
            } catch (e) {
                /* ignore */
            }
            this._blurEffect = null;
        }
        if (this._settings.dockBlur)
            this._blurEffect = addBlurEffect(this.actor, 28);
    }

    /* ------------------------------------------------------ geometry */
    _scheduleGeometry() {
        if (this._layoutId)
            return;
        this._layoutId = GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
            this._layoutId = 0;
            this._updateGeometry();
            return GLib.SOURCE_REMOVE;
        });
    }

    _updateGeometry() {
        if (this._destroyed || this._updatingGeometry)
            return;
        const monitor = this.monitor;
        if (!monitor)
            return;

        this._updatingGeometry = true;
        try {
            const fashion = this._settings.dockMode === 'fashion';
            const horizontal = this.isHorizontal;
            const thickness = fashion
                ? Math.max(DDE.fashionThickness, this.iconSize + 22)
                : DDE.effectiveHeight;
            const margin = fashion ? DDE.fashionMargin : 0;

            // Tamanho primeiro: a posição depende dele.
            if (horizontal) {
                this.actor.set_height(thickness);
                if (fashion) {
                    const natural = this.actor.get_preferred_width(-1)[1];
                    this.actor.set_width(Math.max(natural, 120));
                } else {
                    this.actor.set_width(monitor.width);
                }
            } else {
                this.actor.set_width(thickness);
                if (fashion) {
                    const natural = this.actor.get_preferred_height(-1)[1];
                    this.actor.set_height(Math.max(natural, 120));
                } else {
                    this.actor.set_height(monitor.height);
                }
            }

            const width = this.actor.width;
            const height = this.actor.height;
            let x = monitor.x;
            let y = monitor.y;

            switch (this.position) {
            case 'top':
                x = monitor.x + Math.round((monitor.width - width) / 2);
                y = monitor.y + margin;
                break;
            case 'left':
                x = monitor.x + margin;
                y = monitor.y + Math.round((monitor.height - height) / 2);
                break;
            case 'right':
                x = monitor.x + monitor.width - width - margin;
                y = monitor.y + Math.round((monitor.height - height) / 2);
                break;
            case 'bottom':
            default:
                x = monitor.x + Math.round((monitor.width - width) / 2);
                y = monitor.y + monitor.height - height - margin;
                break;
            }

            // Nunca permite sair do monitor.
            x = Math.max(monitor.x, Math.min(x, monitor.x + monitor.width - width));
            y = Math.max(monitor.y, Math.min(y, monitor.y + monitor.height - height));
            this.actor.set_position(x, y);
        } finally {
            this._updatingGeometry = false;
        }
    }

    geometry() {
        const [x, y] = this.actor.get_transformed_position();
        return {x, y, width: this.actor.width, height: this.actor.height};
    }

    _setupIntellihide() {
        this._intellihide = new Intellihide({
            actor: this.actor,
            monitorIndex: this._monitorIndex,
            getGeometry: () => this.geometry(),
            getPosition: () => this.position,
        });
        this._intellihide.setMode(this._settings.dockHideMode);
    }

    /* --------------------------------------------------------- signals */
    _connectSignals() {
        const shellAppSystem = Shell.AppSystem.get_default();
        this._signals.push({
            source: shellAppSystem,
            id: shellAppSystem.connect('app-state-changed', () => {
                this._syncApps();
                this._updateStates();
            }),
        });

        this._signals.push({
            source: this.actor,
            id: this.actor.connect('notify::width', () => this._scheduleGeometry()),
        });
        this._signals.push({
            source: this.actor,
            id: this.actor.connect('notify::height', () => this._scheduleGeometry()),
        });
        this._signals.push({
            source: Main.layoutManager,
            id: Main.layoutManager.connect('monitors-changed', () => this._scheduleGeometry()),
        });

        const keys = [
            'dock-hide-mode', 'show-desktop', 'dock-icon-size',
            'dock-opacity', 'dock-blur', 'pinned-apps',
        ];
        for (const key of keys) {
            this._signals.push({
                source: this._settings,
                id: this._settings.connect(key, () => this._onSettingChanged(key)),
            });
        }
    }

    _onSettingChanged(key) {
        switch (key) {
        case 'dock-hide-mode':
            this._intellihide?.setMode(this._settings.dockHideMode);
            break;
        case 'dock-icon-size':
            for (const button of this._apps.values())
                button.setIconSize(this.iconSize);
            this._scheduleGeometry();
            break;
        case 'dock-opacity':
        case 'dock-blur':
            this._applyBlur();
            this._updateOpacity();
            break;
        case 'pinned-apps':
            this._syncApps();
            break;
        default:
            break;
        }
    }

    _updateOpacity() {
        this._applyGlass();
    }

    /* --------------------------------------------------------- refresh */
    setMode() {
        const fashion = this._settings.dockMode === 'fashion';
        this.actor.remove_style_class_name('pad2ps-fashion');
        this.actor.remove_style_class_name('pad2ps-efficient');
        this.actor.add_style_class_name(fashion ? 'pad2ps-fashion' : 'pad2ps-efficient');
        this._removeChrome();
        this._addChrome();
        this._scheduleGeometry();
    }

    setPosition() {
        this.actor.orientation = this.isHorizontal
            ? Clutter.Orientation.HORIZONTAL
            : Clutter.Orientation.VERTICAL;
        this.actor.remove_style_class_name('pad2ps-horizontal');
        this.actor.remove_style_class_name('pad2ps-vertical');
        this.actor.add_style_class_name(this.isHorizontal
            ? 'pad2ps-horizontal'
            : 'pad2ps-vertical');

        this._appsBox.orientation = this.actor.orientation;
        this._trayBox.orientation = this.actor.orientation;

        this._leftBox.orientation = this.actor.orientation;
        this._leftBox.x_align = this.isHorizontal
            ? Clutter.ActorAlign.START
            : Clutter.ActorAlign.CENTER;
        this._leftBox.y_align = this.isHorizontal
            ? Clutter.ActorAlign.CENTER
            : Clutter.ActorAlign.START;

        this._rightBox.orientation = this.actor.orientation;
        this._rightBox.x_align = this.isHorizontal
            ? Clutter.ActorAlign.END
            : Clutter.ActorAlign.CENTER;
        this._rightBox.y_align = this.isHorizontal
            ? Clutter.ActorAlign.CENTER
            : Clutter.ActorAlign.END;

        this._spacer.x_expand = this.isHorizontal;
        this._spacer.y_expand = !this.isHorizontal;

        if (this._showDesktopButton) {
            this._showDesktopButton.y_align = this.isHorizontal
                ? Clutter.ActorAlign.FILL
                : Clutter.ActorAlign.END;
            this._showDesktopButton.x_align = this.isHorizontal
                ? Clutter.ActorAlign.END
                : Clutter.ActorAlign.FILL;
        }

        this._scheduleGeometry();
    }

    setMonitor(index) {
        this._monitorIndex = index;
        this._intellihide?.setMonitor(index);
        this._scheduleGeometry();
    }

    rebuild() {
        this._removeChrome();
        for (const child of [...this.actor.get_children()]) {
            this.actor.remove_child(child);
            child.destroy();
        }
        this._apps.clear();
        this._leftBox = null;
        this._rightBox = null;
        this._spacer = null;
        this._systemMonitor = null;
        this._clipboard = null;
        this._keyboard = null;
        this._battery = null;
        this._notifications = null;
        this._trash = null;
        this._quickToggles = null;
        this._clock = null;
        this._powerButton = null;
        this._multitaskButton = null;
        this._showDesktopButton = null;
        this._build();
        this._addChrome();
        this._applyGlass();
        this._applyBlur();
        this._scheduleGeometry();
    }

    destroy() {
        this._destroyed = true;
        if (this._layoutId) {
            GLib.source_remove(this._layoutId);
            this._layoutId = 0;
        }
        for (const {source, id} of this._signals) {
            try {
                source.disconnect(id);
            } catch (e) {
                /* ignore */
            }
        }
        this._signals = [];
        this._theme.disconnect(this._themeListener);
        this._intellihide?.destroy();
        this._intellihide = null;
        this._removeChrome();
        for (const child of [...this.actor.get_children()]) {
            this.actor.remove_child(child);
            child.destroy();
        }
        this._apps.clear();
        this.actor.destroy();
        this.actor = null;
    }
}
