import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';

import { AppMenu } from './appMenu.js';
import { resolveLanguage, t } from './i18n.js';
import { IconProvider } from './icons.js';
import { box as createBox, setVertical } from './layout.js';
import { Popup } from './popup.js';
import { launchTerminal, openSettings, openUri, powerAction } from './power.js';
import { accentColor, backgroundCss } from './theme.js';

const UUID = 'pad2ps-dock@rbtswift';
const PANEL_BUTTON_NAME = 'pad2ps-dock-menu';
const PREVIEW_DELAY = 420;

/**
 * One dock actor per selected monitor. Every bar owns its widgets, item list
 * and indicator state, while menus, previews and timers stay shared. This keeps
 * a dock opened on a secondary screen anchored to that screen.
 */
export class Dock {
    constructor(extension, settings) {
        this._extension = extension;
        this._settings = settings;
        this._icons = new IconProvider(settings);
        this._appSystem = Shell.AppSystem.get_default();
        this._windowTracker = Shell.WindowTracker.get_default();
        this._shellSettings = new Gio.Settings({ schema_id: 'org.gnome.shell' });

        this._layout = Main.layoutManager;
        this._bars = [];
        this._panelButton = null;
        this._panelIcon = null;
        this._menu = new AppMenu(extension, settings, this._icons);
        this._quickMenu = null;
        this._powerMenu = null;
        this._preview = null;
        this._previewApp = null;
        this._previewTimeout = 0;
        this._appsSyncId = 0;
        this._clockId = 0;
        this._intellihideId = 0;
        this._fullscreenCheckId = 0;
        this._signals = [];
        this._iconUnsubscribe = null;
        this._lang = resolveLanguage(settings);
    }

    enable() {
        this._buildPanelButton();
        this._syncBars();
        this._connectSignals();
        this._sync();
        this._startClock();
        this._startIntellihide();
    }

    // ------------------------------------------------------------ monitors

    _monitors() {
        return this._layout.monitors ?? (this._layout.primaryMonitor ? [this._layout.primaryMonitor] : []);
    }

    _primaryIndex() {
        const monitors = this._monitors();
        const index = this._layout.primaryIndex ?? 0;
        if (monitors[index])
            return index;
        const primary = this._layout.primaryMonitor;
        const found = primary ? monitors.indexOf(primary) : -1;
        return found >= 0 ? found : 0;
    }

    /**
     * Resolves which monitors should host a dock from the settings:
     * primary, a specific monitor index, or every connected monitor.
     */
    _targets() {
        const monitors = this._monitors();
        if (!monitors.length)
            return [];

        const mode = this._settings.get_string('monitor-mode');
        if (mode === 'all')
            return monitors.map((monitor, index) => ({ monitor, index }));

        if (mode === 'specific') {
            const requested = this._settings.get_int('monitor-index');
            const index = Math.min(Math.max(requested, 0), monitors.length - 1);
            return [{ monitor: monitors[index], index }];
        }

        const index = this._primaryIndex();
        return [{ monitor: monitors[index], index }];
    }

    _syncBars() {
        const targets = this._targets();
        const next = targets.map((target) => target.index).join(',');
        const current = this._bars.map((bar) => bar.monitorIndex).join(',');

        if (next === current) {
            for (const bar of this._bars) {
                const target = targets.find((entry) => entry.index === bar.monitorIndex);
                if (target)
                    bar.monitor = target.monitor;
            }
            return;
        }

        this._destroyBars();
        for (const target of targets)
            this._bars.push(this._createBar(target));
    }

    _destroyBars() {
        this._menu?.close();
        this._quickMenu?.destroy();
        this._quickMenu = null;
        this._powerMenu?.destroy();
        this._powerMenu = null;
        this._closePreview();

        for (const bar of this._bars) {
            if (bar.chromeAdded) {
                try {
                    this._layout.removeChrome(bar.actor);
                } catch {
                    // Chrome may already be gone during Shell shutdown
                }
                bar.chromeAdded = false;
            }
            bar.actor?.destroy();
        }
        this._bars = [];
    }

    // ------------------------------------------------------------ construction

    _createBar({ monitor, index }) {
        const actor = createBox({
            name: 'pad2psDock',
            style_class: 'pad2ps-dock-bar',
            reactive: true,
            track_hover: true,
            vertical: false,
        });

        const bar = {
            monitor,
            monitorIndex: index,
            actor,
            appsBox: null,
            items: [],
            logoButton: null,
            logoIcon: null,
            clockButton: null,
            clockBox: null,
            clockTime: null,
            clockDate: null,
            quickBox: null,
            leadSpacer: null,
            separator: null,
            spacer: null,
            styleBase: '',
            vertical: false,
            chromeAdded: false,
            struts: false,
            hovered: false,
            revealed: true,
            fullscreen: this._monitorFullscreen(index),
        };

        actor.connect('enter-event', () => {
            bar.hovered = true;
            this._revealBar(bar);
            return Clutter.EVENT_PROPAGATE;
        });
        actor.connect('leave-event', () => {
            bar.hovered = false;
            return Clutter.EVENT_PROPAGATE;
        });

        // 38x38 logo capsule on the left, followed by a hairline divider.
        bar.logoButton = new St.Button({
            style_class: 'pad2ps-dock-logo',
            can_focus: true,
            track_hover: true,
        });
        bar.logoButton.set_size(38, 38);
        bar.logoIcon = new St.Icon({
            gicon: Gio.icon_new_for_string(`${this._extension.path}/icons/pad2ps-dock.svg`),
            icon_size: 26,
            style_class: 'pad2ps-dock-logo-icon',
        });
        bar.logoButton.child = bar.logoIcon;
        bar.logoButton.accessible_name = 'Pad2PS Dock';
        bar.logoButton.connect('clicked', () => this._toggleAppMenu(bar));
        bar.logoButton.connect('button-press-event', (widget, event) => {
            if (event.get_button() === 3) {
                this._openQuickMenu(bar.logoButton);
                return Clutter.EVENT_STOP;
            }
            return Clutter.EVENT_PROPAGATE;
        });

        bar.appsBox = createBox({
            style_class: 'pad2ps-dock-apps',
            reactive: true,
            vertical: false,
        });

        // Two-line clock: bold time on top, short date underneath.
        bar.clockBox = createBox({ vertical: true, style_class: 'pad2ps-dock-clock-box' });
        bar.clockTime = new St.Label({ text: '', style_class: 'pad2ps-dock-clock-time' });
        bar.clockDate = new St.Label({ text: '', style_class: 'pad2ps-dock-clock-date' });
        bar.clockTime.x_align = Clutter.ActorAlign.CENTER;
        bar.clockDate.x_align = Clutter.ActorAlign.CENTER;
        bar.clockBox.add_child(bar.clockTime);
        bar.clockBox.add_child(bar.clockDate);
        bar.clockButton = new St.Button({
            style_class: 'pad2ps-dock-clock',
            can_focus: true,
            track_hover: true,
            child: bar.clockBox,
        });
        bar.clockButton.accessible_name = t(this._lang, 'dock.quickSettings');
        bar.clockButton.connect('clicked', () => this._toggleDateMenu());

        // Quick actions on the right edge of the full bar.
        bar.quickBox = createBox({ vertical: false, style_class: 'pad2ps-dock-quick-box' });
        const quickButton = (iconName, label, callback) => {
            const button = new St.Button({
                style_class: 'pad2ps-dock-quick',
                can_focus: true,
                track_hover: true,
                child: new St.Icon({
                    icon_name: iconName,
                    icon_size: 16,
                    style_class: 'pad2ps-dock-quick-icon',
                }),
            });
            button.accessible_name = label;
            button.connect('clicked', callback);
            return button;
        };
        bar.quickBox.add_child(quickButton('network-wireless-symbolic', t(this._lang, 'menu.quickNetwork'), () => this._toggleQuickSettings()));
        bar.quickBox.add_child(quickButton('audio-volume-high-symbolic', t(this._lang, 'menu.quickSound'), () => this._toggleQuickSettings()));
        const powerButton = quickButton('system-shutdown-symbolic', t(this._lang, 'menu.power'), () => this._openPowerMenu(powerButton));
        bar.quickBox.add_child(powerButton);

        bar.separator = new St.Widget({ style_class: 'pad2ps-dock-separator' });
        bar.spacer = new St.Widget({ x_expand: true, y_expand: false, style_class: 'pad2ps-dock-spacer' });
        bar.leadSpacer = new St.Widget({ x_expand: false, y_expand: false });

        actor.add_child(bar.leadSpacer);
        actor.add_child(bar.logoButton);
        actor.add_child(bar.separator);
        actor.add_child(bar.appsBox);
        actor.add_child(bar.spacer);
        actor.add_child(bar.clockButton);
        actor.add_child(bar.quickBox);

        this._addChrome(bar);

        // Cold start on a fullscreen monitor: stay hidden until the fullscreen
        // window leaves, exactly like the runtime transitions.
        if (bar.fullscreen) {
            bar.revealed = false;
            bar.actor.reactive = false;
            bar.actor.hide();
        }

        return bar;
    }

    _buildPanelButton() {
        // GNOME Shell 51 requires an actual PanelMenu.Button in the status area;
        // a plain St.Button is rejected by addToStatusArea().
        this._panelButton = new PanelMenu.Button(0.5, 'Pad2PS Dock', true);
        this._panelButton.add_style_class_name('pad2ps-panel-button');
        this._panelIcon = new St.Icon({
            gicon: Gio.icon_new_for_string(`${this._extension.path}/icons/pad2ps-dock.svg`),
            icon_size: 20,
            style_class: 'pad2ps-panel-icon',
        });
        this._panelButton.add_child(this._panelIcon);
        this._panelButton.accessible_name = 'Pad2PS Dock';
        this._panelButton.connect('button-press-event', (widget, event) => {
            if (event.get_button() === 3) {
                this._openQuickMenu(this._panelButton);
                return Clutter.EVENT_STOP;
            }
            if (event.get_button() === 1) {
                this._menu.toggle(this._panelButton, { side: 'below' });
                return Clutter.EVENT_STOP;
            }
            return Clutter.EVENT_PROPAGATE;
        });

        Main.panel.addToStatusArea(PANEL_BUTTON_NAME, this._panelButton, 0, 'left');
        this._syncPanelVisibility();
    }

    // --------------------------------------------------------------- signals

    _connectSignals() {
        this._signals.push([this._settings, this._settings.connect('changed', () => this._onSettingsChanged())]);
        this._signals.push([this._shellSettings, this._shellSettings.connect('changed::favorite-apps', () => this._syncAppsAll())]);
        this._signals.push([this._appSystem, this._appSystem.connect('app-state-changed', () => this._queueAppsSync())]);
        this._signals.push([this._appSystem, this._appSystem.connect('installed-changed', () => this._queueAppsSync())]);
        this._signals.push([this._windowTracker, this._windowTracker.connect('notify::focus-app', () => this._updateIndicators())]);

        try {
            this._signals.push([this._layout, this._layout.connect('monitors-changed', () => this._sync())]);
        } catch {
            // Older shells may not expose monitors-changed
        }

        try {
            this._signals.push([Main.overview, Main.overview.connect('showing', () => {
                for (const bar of this._bars)
                    bar.actor?.hide();
            })]);
            this._signals.push([Main.overview, Main.overview.connect('hidden', () => this._syncBars())]);
        } catch {
            // Overview signals are optional
        }

        this._iconUnsubscribe = this._icons.connect(() => this._syncAppsAll());
        this._connectFullscreenSignals();
    }

    _queueAppsSync() {
        if (this._appsSyncId) {
            GLib.source_remove(this._appsSyncId);
            this._appsSyncId = 0;
        }
        this._appsSyncId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 120, () => {
            this._appsSyncId = 0;
            this._syncAppsAll();
            return GLib.SOURCE_REMOVE;
        });
    }

    _onSettingsChanged() {
        this._sync();
    }

    // ------------------------------------------------------------------ sync

    _sync() {
        this._lang = resolveLanguage(this._settings);
        this._syncBars();

        for (const bar of this._bars) {
            this._applyStyle(bar);
            this._updateExtras(bar);
            this._syncApps(bar);
            this._updateGeometry(bar);
            this._updateChromeMode(bar);
        }

        this._syncFullscreen();
        this._syncPanelIcon();
        this._syncPanelVisibility();
    }

    _applyStyle(bar) {
        const mode = this._settings.get_string('bar-mode');
        const floating = mode !== 'full';
        const radius = floating ? this._settings.get_int('corner-radius') : 0;
        const vertical = !['bottom', 'top'].includes(this._settings.get_string('bar-position'));
        const spacing = this._settings.get_int('spacing');
        const centered = this._settings.get_string('bar-alignment') === 'center';

        bar.vertical = vertical;
        setVertical(bar.actor, vertical);
        setVertical(bar.appsBox, vertical);
        bar.spacer.x_expand = !vertical;
        bar.spacer.y_expand = vertical;
        bar.leadSpacer.x_expand = !vertical && !floating && centered;
        bar.leadSpacer.y_expand = vertical && !floating && centered;

        // Solid, well-defined surface by default; the opacity preference is
        // still honoured by backgroundCss() for translucent setups.
        bar.styleBase = [
            `background: ${backgroundCss(this._settings)};`,
            `border-radius: ${radius}px;`,
            floating
                ? 'border: 1px solid rgba(255, 255, 255, 0.12);'
                : 'border: none; border-top: 1px solid rgba(255, 255, 255, 0.10);',
            floating
                ? 'box-shadow: 0 8px 28px rgba(0, 0, 0, 0.55);'
                : 'box-shadow: 0 6px 18px rgba(0, 0, 0, 0.42);',
            `spacing: ${spacing}px;`,
        ].join(' ');
        bar.actor.style = bar.styleBase;
        bar.appsBox.style = `spacing: ${spacing}px;`;

        // Keep the content vertically centred inside the fixed 46px full bar.
        for (const child of [bar.logoButton, bar.separator, bar.appsBox, bar.clockButton, bar.quickBox]) {
            if (!child)
                continue;
            child.x_align = vertical ? Clutter.ActorAlign.CENTER : Clutter.ActorAlign.FILL;
            child.y_align = Clutter.ActorAlign.CENTER;
        }

        bar.separator.style_class = 'pad2ps-dock-separator';
        bar.separator.add_style_class_name(vertical ? 'pad2ps-dock-separator-horizontal' : 'pad2ps-dock-separator-vertical');

        bar.actor.remove_style_class_name('pad2ps-dock-floating');
        bar.actor.remove_style_class_name('pad2ps-dock-full');
        bar.actor.add_style_class_name(floating ? 'pad2ps-dock-floating' : 'pad2ps-dock-full');
    }

    _syncPanelIcon() {
        if (!this._panelIcon)
            return;

        const symbolic = this._settings.get_string('panel-icon-style') === 'symbolic';
        this._panelIcon.icon_size = 20;

        if (symbolic) {
            this._panelIcon.gicon = null;
            this._panelIcon.icon_name = 'pad2ps-dock-symbolic';
        } else {
            this._panelIcon.icon_name = null;
            this._panelIcon.gicon = Gio.icon_new_for_string(`${this._extension.path}/icons/pad2ps-dock.svg`);
        }
    }

    _syncPanelVisibility() {
        if (!this._panelButton)
            return;
        this._panelButton.visible = this._settings.get_boolean('panel-button');
    }

    _syncAppsAll() {
        for (const bar of this._bars)
            this._syncApps(bar);
    }

    _syncApps(bar) {
        if (!bar.appsBox)
            return;

        const configured = this._settings.get_int('icon-size');
        // The full bar is 46px tall, so its icons are capped to keep the pill
        // indicator visible without stretching the surface.
        const iconSize = this._settings.get_string('bar-mode') === 'full'
            ? Math.min(configured, 30)
            : configured;
        const favorites = [];
        for (const id of this._shellSettings.get_strv('favorite-apps')) {
            const app = this._appSystem.lookup_app(id);
            if (app && !favorites.includes(app))
                favorites.push(app);
        }

        const running = this._appSystem.get_running()
            .slice()
            .sort((a, b) => a.get_name().localeCompare(b.get_name()));
        const extra = running.filter((app) => !favorites.includes(app));

        bar.appsBox.destroy_all_children();
        bar.items = [];

        for (const app of favorites)
            bar.appsBox.add_child(this._createAppItem(bar, app, iconSize));

        if (extra.length && this._settings.get_boolean('show-separator'))
            bar.appsBox.add_child(this._createInnerSeparator(bar));

        for (const app of extra)
            bar.appsBox.add_child(this._createAppItem(bar, app, iconSize));

        this._updateIndicators();
        this._updateGeometry(bar);
    }

    _createInnerSeparator(bar) {
        const line = new St.Widget({ style_class: 'pad2ps-dock-inner-separator' });
        line.add_style_class_name(bar.vertical
            ? 'pad2ps-dock-inner-separator-horizontal'
            : 'pad2ps-dock-inner-separator-vertical');
        return line;
    }

    _createAppItem(bar, app, iconSize) {
        const button = new St.Button({
            style_class: 'pad2ps-dock-item',
            can_focus: true,
            track_hover: true,
            y_align: Clutter.ActorAlign.CENTER,
        });

        const content = createBox({ vertical: true, style_class: 'pad2ps-dock-item-box' });
        const icon = this._icons.createAppIcon(app, iconSize);
        // Grows from the dock edge like Dhruva's magnifier, so the zoom reads as
        // the icon lifting out of the bar instead of expanding around its middle.
        icon.set_pivot_point(0.5, 1.0);
        content.add_child(icon);

        // Pill under the icon: 4x4 dim dot when idle, 14x3 magenta pill while
        // the application is running, 20x3 when it holds the focus.
        const indicator = new St.Widget({ style_class: 'pad2ps-dock-indicator' });
        indicator.set_size(4, 4);
        content.add_child(indicator);

        button.child = content;
        button.accessible_name = app.get_name();

        const item = { app, button, indicator, windows: [] };
        bar.items.push(item);

        button.connect('clicked', () => this._onAppClicked(app, button));
        button.connect('button-press-event', (widget, event) => {
            if (event.get_button() === 3) {
                this._openAppMenu(app, button);
                return Clutter.EVENT_STOP;
            }
            return Clutter.EVENT_PROPAGATE;
        });
        button.connect('enter-event', () => {
            bar.hovered = true;
            this._revealBar(bar);
            icon.ease({
                scale_x: 1.2,
                scale_y: 1.2,
                translation_y: -4,
                duration: 180,
                mode: Clutter.AnimationMode.EASE_OUT_BACK,
            });
            this._schedulePreview(item);
            return Clutter.EVENT_PROPAGATE;
        });
        button.connect('leave-event', () => {
            bar.hovered = false;
            icon.ease({
                scale_x: 1,
                scale_y: 1,
                translation_y: 0,
                duration: 150,
                mode: Clutter.AnimationMode.EASE_OUT_QUAD,
            });
            this._cancelPreview();
            return Clutter.EVENT_PROPAGATE;
        });

        return button;
    }

    _updateIndicators() {
        const full = this._settings.get_string('bar-mode') === 'full';
        const accent = accentColor(this._settings);

        for (const bar of this._bars) {
            for (const item of bar.items) {
                let windows = [];
                try {
                    windows = item.app.get_windows().filter((win) => !win.is_skip_taskbar());
                } catch {
                    windows = [];
                }
                const count = windows.length;
                item.windows = windows;

                const focused = this._windowTracker.focus_app === item.app;
                const indicator = item.indicator;

                if (count === 0) {
                    indicator.set_size(4, 4);
                    indicator.style = 'background-color: rgba(255, 255, 255, 0.38);';
                } else if (focused) {
                    indicator.set_size(full ? 20 : 16, 3);
                    indicator.style = `background-color: ${accent};`;
                } else {
                    indicator.set_size(14, 3);
                    indicator.style = `background-color: ${accent};`;
                }
                if (focused)
                    item.button.add_style_class_name('pad2ps-dock-item-focused');
                else
                    item.button.remove_style_class_name('pad2ps-dock-item-focused');

                if (count > 0) {
                    item.button.add_style_class_name('pad2ps-dock-item-running');
                    item.button.remove_style_class_name('pad2ps-dock-item-idle');
                } else {
                    item.button.add_style_class_name('pad2ps-dock-item-idle');
                    item.button.remove_style_class_name('pad2ps-dock-item-running');
                }
            }
        }
    }

    _activateApp(app) {
        Main.overview.hide();
        try {
            app.open_new_window(-1);
        } catch (error) {
            logError(error, 'Pad2PS Dock: could not launch application');
        }
    }

    _onAppClicked(app, button) {
        const windows = app.get_windows().filter((win) => !win.is_skip_taskbar());

        if (!windows.length) {
            this._activateApp(app);
            return;
        }

        if (windows.length === 1) {
            this._activateWindow(windows[0]);
            return;
        }

        if (this._settings.get_boolean('group-windows'))
            this._showPreview(app, button);
        else
            this._activateWindow(windows[0]);
    }

    _activateWindow(metaWindow) {
        this._closePreview();
        Main.activateWindow(metaWindow, global.get_current_time());
    }

    _openAppMenu(app, button) {
        this._closePreview();
        const popup = new Popup({ styleClass: 'pad2ps-dock-context', autoDestroy: true });
        const content = createBox({ vertical: true, style_class: 'pad2ps-dock-context-content' });

        content.add_child(this._contextRow('window-new-symbolic', t(this._lang, 'dock.newWindow'), () => {
            popup.close();
            this._activateApp(app);
        }));

        const windows = app.get_windows().filter((win) => !win.is_skip_taskbar());
        if (windows.length) {
            content.add_child(new St.Widget({ style_class: 'pad2ps-dock-divider' }));
            content.add_child(new St.Label({
                text: t(this._lang, 'dock.windows'),
                style_class: 'pad2ps-dock-section-label',
            }));
            for (const win of windows.slice(0, 6)) {
                content.add_child(this._contextRow('window-restore-symbolic', win.get_title() || app.get_name(), () => {
                    popup.close();
                    this._activateWindow(win);
                }));
            }
            content.add_child(this._contextRow('window-close-symbolic', t(this._lang, 'dock.closeWindows'), () => {
                popup.close();
                for (const win of windows)
                    win.delete(global.get_current_time());
            }));
        }

        popup.setContent(content);
        popup.open(button, {
            side: this._settings.get_string('bar-position') === 'top' ? 'below' : 'above',
        });
    }

    _contextRow(iconName, label, callback) {
        const content = createBox({ vertical: false, style_class: 'pad2ps-dock-link-row-box' });
        content.add_child(new St.Icon({ icon_name: iconName, icon_size: 16, style_class: 'pad2ps-dock-link-icon' }));
        content.add_child(new St.Label({
            text: label,
            style_class: 'pad2ps-dock-link-label',
            x_expand: true,
            x_align: Clutter.ActorAlign.START,
        }));
        const button = new St.Button({
            style_class: 'pad2ps-dock-row-button',
            can_focus: true,
            track_hover: true,
            x_expand: true,
            child: content,
        });
        button.connect('clicked', callback);
        return button;
    }

    // ------------------------------------------------------------- previews

    _schedulePreview(item) {
        if (!this._settings.get_boolean('show-window-previews'))
            return;
        this._cancelPreview();
        this._previewTimeout = GLib.timeout_add(GLib.PRIORITY_DEFAULT, PREVIEW_DELAY, () => {
            this._previewTimeout = 0;
            if (item.button?.mapped)
                this._showPreview(item.app, item.button);
            return GLib.SOURCE_REMOVE;
        });
    }

    _cancelPreview() {
        if (this._previewTimeout) {
            GLib.source_remove(this._previewTimeout);
            this._previewTimeout = 0;
        }
    }

    _showPreview(app, anchor) {
        if (this._preview?.isOpen) {
            if (this._previewApp === app)
                return;
            this._closePreview();
        }

        const windows = app.get_windows().filter((win) => !win.is_skip_taskbar());
        if (!windows.length)
            return;

        const content = createBox({ vertical: true, style_class: 'pad2ps-dock-preview-content' });
        content.add_child(new St.Label({
            text: app.get_name(),
            style_class: 'pad2ps-dock-preview-title',
            x_align: Clutter.ActorAlign.START,
        }));

        const row = createBox({ vertical: false, style_class: 'pad2ps-dock-preview-row' });
        for (const win of windows.slice(0, 4)) {
            const card = new St.Button({
                style_class: 'pad2ps-dock-preview-card',
                can_focus: true,
                track_hover: true,
            });
            const cardContent = createBox({ vertical: true, style_class: 'pad2ps-dock-preview-card-box' });

            const thumb = new St.Bin({ style_class: 'pad2ps-dock-thumbnail' });
            thumb.set_size(196, 112);
            thumb.clip_to_allocation = true;
            try {
                const source = win.get_compositor_private();
                if (source)
                    thumb.child = new Clutter.Clone({ source });
                else
                    thumb.child = app.create_icon_texture(48);
            } catch {
                thumb.child = app.create_icon_texture(40);
            }
            cardContent.add_child(thumb);
            cardContent.add_child(new St.Label({
                text: win.get_title() || app.get_name(),
                style_class: 'pad2ps-dock-preview-caption',
            }));

            card.child = cardContent;
            card.connect('clicked', () => this._activateWindow(win));
            row.add_child(card);
        }
        content.add_child(row);

        const popup = new Popup({
            styleClass: 'pad2ps-dock-preview',
            autoDestroy: true,
            onClose: () => {
                if (this._preview === popup)
                    this._preview = null;
            },
        });
        popup.setContent(content);
        popup.open(anchor, {
            side: ['top', 'left', 'right'].includes(this._settings.get_string('bar-position')) ? 'below' : 'above',
        });

        this._preview = popup;
        this._previewApp = app;
    }

    _closePreview() {
        const preview = this._preview;
        this._preview = null;
        this._previewApp = null;
        preview?.destroy();
    }

    // ---------------------------------------------------------------- clock

    _startClock() {
        this._updateClock();
        this._clockId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 5, () => {
            this._updateClock();
            return GLib.SOURCE_CONTINUE;
        });
    }

    _updateClock() {
        const now = GLib.DateTime.new_now_local();
        const time = now.format('%H:%M');
        const date = now.format('%a %e %b');
        for (const bar of this._bars) {
            if (bar.clockTime)
                bar.clockTime.text = time;
            if (bar.clockDate)
                bar.clockDate.text = date;
        }
    }

    _updateExtras(bar) {
        if (!bar.actor)
            return;
        const full = this._settings.get_string('bar-mode') === 'full';
        bar.clockButton.visible = full && this._settings.get_boolean('show-clock');
        bar.quickBox.visible = full && this._settings.get_boolean('show-quick-settings');

        bar.actor.remove_style_class_name('pad2ps-dock-with-extras');
        if (bar.clockButton.visible || bar.quickBox.visible)
            bar.actor.add_style_class_name('pad2ps-dock-with-extras');
    }

    _toggleDateMenu() {
        try {
            Main.panel.statusArea.dateMenu?.menu?.toggle();
        } catch {
            Main.notify('Pad2PS Dock', t(this._lang, 'dock.quickSettings'));
        }
    }

    _toggleQuickSettings() {
        try {
            const target = Main.panel.statusArea.quickSettings ?? Main.panel.statusArea.aggregateMenu;
            target?.menu?.toggle();
        } catch {
            // Ignore menu failures on custom shells
        }
    }

    _openPowerMenu(anchor) {
        if (this._powerMenu?.isOpen) {
            this._powerMenu.close();
            return;
        }

        this._powerMenu?.destroy();
        const popup = new Popup({
            styleClass: 'pad2ps-dock-context',
            autoDestroy: true,
            onClose: () => {
                if (this._powerMenu === popup)
                    this._powerMenu = null;
            },
        });
        const content = createBox({ vertical: true, style_class: 'pad2ps-dock-context-content' });
        for (const [action, icon] of [
            ['lock', 'system-lock-screen-symbolic'],
            ['logout', 'system-log-out-symbolic'],
            ['suspend', 'system-suspend-symbolic'],
            ['restart', 'system-reboot-symbolic'],
            ['shutdown', 'system-shutdown-symbolic'],
        ]) {
            const label = t(this._lang, `power.${action}`);
            content.add_child(this._contextRow(icon, label, () => {
                popup.close();
                powerAction(action);
            }));
        }
        popup.setContent(content);
        popup.open(anchor, {
            side: this._settings.get_string('bar-position') === 'top' ? 'below' : 'above',
            gap: 8,
        });
        this._powerMenu = popup;
    }

    // -------------------------------------------------------------- geometry

    _updateGeometry(bar) {
        if (!bar.actor || !bar.monitor)
            return;

        const monitor = bar.monitor;
        const full = this._settings.get_string('bar-mode') === 'full';
        const position = this._settings.get_string('bar-position');
        const alignment = this._settings.get_string('bar-alignment');
        const margin = this._settings.get_int('margin');
        const panelHeight = bar.monitorIndex === this._primaryIndex()
            ? (this._layout.panelBox?.height ?? 0)
            : 0;
        const horizontal = position === 'bottom' || position === 'top';

        // Floating: capsule padding (6px 10px). Full bar: taskbar edge padding
        // and the fixed 46px height required by the design.
        const padding = full
            ? (horizontal ? '0 14px' : '14px 0')
            : (horizontal ? '6px 10px' : '10px 6px');
        bar.actor.style = `${bar.styleBase} padding: ${padding};`;

        const [, naturalWidth] = bar.actor.get_preferred_width(-1);
        const [, naturalHeight] = bar.actor.get_preferred_height(-1);

        let width;
        let height;
        let x;
        let y;

        if (horizontal) {
            const available = Math.max(160, monitor.width - 2 * margin);
            width = full ? monitor.width : Math.min(naturalWidth, available);
            height = full ? 46 : naturalHeight;
            x = full || alignment === 'center'
                ? monitor.x + Math.round((monitor.width - width) / 2)
                : monitor.x + margin;

            if (position === 'bottom')
                y = monitor.y + monitor.height - height - (full ? 0 : margin);
            else
                y = monitor.y + panelHeight + (full ? 0 : margin);
        } else {
            const available = Math.max(160, monitor.height - panelHeight - 2 * margin);
            width = full ? 46 : naturalWidth;
            height = full ? monitor.height - panelHeight : Math.min(naturalHeight, available);
            x = position === 'left'
                ? monitor.x + (full ? 0 : margin)
                : monitor.x + monitor.width - width - (full ? 0 : margin);
            y = full
                ? monitor.y + panelHeight
                : monitor.y + panelHeight + Math.max(0, Math.round((available - height) / 2)) + margin;
        }

        bar.actor.set_position(Math.round(x), Math.round(y));
        bar.actor.set_size(Math.max(1, Math.round(width)), Math.max(1, Math.round(height)));
        bar.separator.visible = bar.items.length > 0;
    }

    _addChrome(bar) {
        if (bar.chromeAdded || !bar.actor)
            return;
        // Struts are suspended while a window is fullscreen on this monitor so
        // games, videos and VMs do not keep an empty reserved strip.
        bar.struts = this._settings.get_string('bar-mode') === 'full' && !bar.fullscreen;
        // GNOME Shell 51 dropped `affectsInputRegion`; the dock is reactive, so
        // the default input region already covers it on every supported version.
        // `trackFullscreen` is not relied upon (it fails for strut bars), so the
        // dock hides itself per monitor through the fullscreen listeners below.
        this._layout.addChrome(bar.actor, {
            affectsStruts: bar.struts,
            trackFullscreen: false,
        });
        bar.chromeAdded = true;
    }

    _updateChromeMode(bar) {
        const wantsStruts = this._settings.get_string('bar-mode') === 'full' && !bar.fullscreen;
        if (bar.chromeAdded && wantsStruts !== bar.struts) {
            this._layout.removeChrome(bar.actor);
            bar.chromeAdded = false;
            this._addChrome(bar);
            this._updateGeometry(bar);
        }
    }

    // ------------------------------------------------------------- fullscreen

    /** True when any window is fullscreen on the given monitor index. */
    _monitorFullscreen(index) {
        try {
            // A monitor unplug can leave the remembered index outside the
            // compositor range for a frame; Mutter asserts on that.
            if (index >= 0 && index < global.display.get_n_monitors() &&
                global.display.get_monitor_in_fullscreen(index))
                return true;
        } catch {
            // Fall through to the window scan below
        }

        // Same safety net Dhruva uses: some games and VMs never flip the
        // display-level flag, so the visible windows of that monitor are
        // checked as well. Only NORMAL windows are considered.
        try {
            const workspace = global.workspace_manager.get_active_workspace();
            for (const win of global.display.get_tab_list(Meta.TabList.NORMAL, workspace)) {
                if (win.minimized || win.is_skip_taskbar())
                    continue;
                if (win.get_monitor() === index && win.is_fullscreen())
                    return true;
            }
        } catch {
            return false;
        }
        return false;
    }

    _connectFullscreenSignals() {
        const refresh = () => this._queueFullscreenCheck();

        // Meta.Display reports fullscreen, focus and restack changes; the layout
        // manager reports monitor hotplug. Every connect is guarded because older
        // Mutter versions do not expose every signal.
        for (const signal of ['in-fullscreen-changed', 'notify::focus-window', 'restacked']) {
            try {
                this._signals.push([global.display, global.display.connect(signal, refresh)]);
            } catch {
                // Signal not available on this Mutter version
            }
        }

        try {
            this._signals.push([global.display, global.display.connect('window-created', (display, win) => {
                this._watchWindow(win);
                refresh();
            })]);
        } catch {
            // Window tracking is best effort
        }

        try {
            this._signals.push([this._layout, this._layout.connect('monitors-changed', refresh)]);
        } catch {
            // monitors-changed is optional
        }

        for (const actor of global.get_window_actors())
            this._watchWindow(actor.meta_window);
    }

    _watchWindow(win) {
        if (!win)
            return;
        try {
            this._signals.push([win, win.connect('notify::fullscreen', () => this._queueFullscreenCheck())]);
        } catch {
            // The window may already be gone
        }
    }

    _queueFullscreenCheck() {
        if (this._fullscreenCheckId)
            return;
        this._fullscreenCheckId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 40, () => {
            this._fullscreenCheckId = 0;
            this._syncFullscreen();
            return GLib.SOURCE_REMOVE;
        });
    }

    _syncFullscreen() {
        for (const bar of this._bars) {
            if (!bar.actor)
                continue;
            this._applyFullscreen(bar, this._monitorFullscreen(bar.monitorIndex));
        }
    }

    /**
     * Hides the dock completely (and releases its struts) while the monitor has
     * a fullscreen window, restoring the always-visible dock when it leaves.
     */
    _applyFullscreen(bar, fullscreen) {
        if (bar.fullscreen === fullscreen)
            return;

        bar.fullscreen = fullscreen;

        if (fullscreen) {
            if (this._menu?.isOpen)
                this._menu.close();
            this._quickMenu?.close();
            this._closePreview();
            this._updateChromeMode(bar);
            bar.revealed = false;
            bar.actor.reactive = false;
            bar.actor.opacity = 255;
            bar.actor.hide();
            return;
        }

        this._updateChromeMode(bar);
        bar.revealed = true;
        bar.actor.reactive = true;
        bar.actor.opacity = 255;
        this._updateGeometry(bar);
        bar.actor.show();
    }

    // ------------------------------------------------------------ intellihide

    _startIntellihide() {
        this._intellihideId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 250, () => {
            // Polling is the safety net: even if a Mutter signal is missing, the
            // per-monitor fullscreen state is re-read four times a second.
            this._syncFullscreen();
            this._checkIntellihide();
            return GLib.SOURCE_CONTINUE;
        });
    }

    _checkIntellihide() {
        if (!this._bars.length)
            return;

        const enabled = this._settings.get_boolean('intellihide');
        const menuOpen = Boolean(this._menu?.isOpen || this._quickMenu?.isOpen || this._preview?.isOpen);
        const [px, py] = global.get_pointer();

        for (const bar of this._bars) {
            if (!bar.actor)
                continue;

            // Fullscreen wins over everything: the dock stays completely hidden
            // while a game, video or VM is fullscreen on that monitor.
            if (bar.fullscreen) {
                if (bar.actor.visible)
                    bar.actor.hide();
                continue;
            }

            if (!enabled || menuOpen || bar.hovered) {
                this._revealBar(bar);
                continue;
            }

            const monitor = bar.monitor;
            const zone = 6;
            const onMonitor = px >= monitor.x && px < monitor.x + monitor.width &&
                py >= monitor.y && py < monitor.y + monitor.height;
            const position = this._settings.get_string('bar-position');
            let inTrigger = false;

            if (onMonitor) {
                if (position === 'bottom')
                    inTrigger = py >= monitor.y + monitor.height - zone;
                else if (position === 'top')
                    inTrigger = py <= monitor.y + zone;
                else if (position === 'left')
                    inTrigger = px <= monitor.x + zone;
                else
                    inTrigger = px >= monitor.x + monitor.width - zone;
            }

            const [bx, by] = bar.actor.get_transformed_position();
            const insideBar = onMonitor && px >= bx && px <= bx + bar.actor.width &&
                py >= by && py <= by + bar.actor.height;

            if (inTrigger || insideBar) {
                this._revealBar(bar);
                continue;
            }

            if (this._windowOverlaps({ x: bx, y: by, width: bar.actor.width, height: bar.actor.height }))
                this._concealBar(bar);
            else
                this._revealBar(bar);
        }
    }

    _windowOverlaps(rect) {
        try {
            for (const actor of global.get_window_actors()) {
                const window = actor.meta_window;
                if (!window || window.get_window_type() !== Meta.WindowType.NORMAL)
                    continue;
                if (window.is_skip_taskbar() || window.minimized)
                    continue;
                const frame = window.get_frame_rect();
                const overlaps = frame.x < rect.x + rect.width &&
                    frame.x + frame.width > rect.x &&
                    frame.y < rect.y + rect.height &&
                    frame.y + frame.height > rect.y;
                if (overlaps)
                    return true;
            }
        } catch {
            return false;
        }
        return false;
    }

    _revealBar(bar) {
        if (!bar.actor || bar.fullscreen)
            return;
        bar.revealed = true;
        bar.actor.reactive = true;
        if (bar.actor.opacity < 255) {
            bar.actor.ease({
                opacity: 255,
                duration: 160,
                mode: Clutter.AnimationMode.EASE_OUT_QUAD,
            });
        }
        bar.actor.show();
    }

    _concealBar(bar) {
        if (!bar.actor || bar.actor.opacity === 0)
            return;
        bar.revealed = false;
        bar.actor.reactive = false;
        bar.actor.ease({
            opacity: 0,
            duration: 180,
            mode: Clutter.AnimationMode.EASE_OUT_QUAD,
            onComplete: () => {
                if (!bar.revealed)
                    bar.actor.hide();
            },
        });
    }

    // -------------------------------------------------------------- menus

    _toggleAppMenu(bar) {
        const position = this._settings.get_string('bar-position');
        const side = position === 'top' ? 'below' : position === 'bottom' ? 'above' : position === 'left' ? 'right' : 'left';
        this._menu.toggle(bar.logoButton, {
            side,
            alignStart: position === 'top' || position === 'bottom',
        });
    }

    _openQuickMenu(anchor) {
        if (this._quickMenu?.isOpen) {
            this._quickMenu.close();
            return;
        }

        this._quickMenu?.destroy();
        this._quickMenu = new Popup({ styleClass: 'pad2ps-dock-quick-menu', autoDestroy: true });
        const content = createBox({ vertical: true, style_class: 'pad2ps-dock-quick-content' });

        const header = createBox({ vertical: false, style_class: 'pad2ps-dock-quick-header' });
        header.add_child(new St.Icon({
            gicon: Gio.icon_new_for_string(`${this._extension.path}/icons/pad2ps-dock.svg`),
            icon_size: 24,
        }));
        header.add_child(new St.Label({
            text: 'Pad2PS Dock',
            style_class: 'pad2ps-dock-quick-title',
            x_expand: true,
            x_align: Clutter.ActorAlign.START,
        }));
        content.add_child(header);

        content.add_child(this._contextRow('preferences-other-symbolic', t(this._lang, 'menu.dockSettings'), () => {
            this._quickMenu.close();
            this._extension.openPreferences();
        }));
        content.add_child(this._contextRow('applications-system-symbolic', t(this._lang, 'menu.gnomeSettings'), () => {
            this._quickMenu.close();
            openSettings();
        }));
        content.add_child(this._contextRow('utilities-terminal-symbolic', t(this._lang, 'menu.terminal'), () => {
            this._quickMenu.close();
            launchTerminal();
        }));

        content.add_child(new St.Widget({ style_class: 'pad2ps-dock-divider' }));
        content.add_child(new St.Label({ text: t(this._lang, 'menu.pad2ps'), style_class: 'pad2ps-dock-section-label' }));

        const pad2psApps = [];
        try {
            for (const info of Gio.AppInfo.get_all()) {
                if (!info.should_show() || !(info.get_id() ?? '').toLowerCase().includes('pad2ps'))
                    continue;
                const app = this._appSystem.lookup_app(info.get_id());
                if (app && !pad2psApps.includes(app))
                    pad2psApps.push(app);
            }
        } catch {
            // Ignore app enumeration failures
        }

        for (const app of pad2psApps) {
            content.add_child(this._contextRow('application-x-executable-symbolic', app.get_name(), () => {
                this._quickMenu.close();
                app.open_new_window(-1);
            }));
        }

        content.add_child(this._contextRow('web-browser-symbolic', t(this._lang, 'menu.portal'), () => {
            this._quickMenu.close();
            openUri('https://pad2ps.com.br');
        }));
        content.add_child(this._contextRow('system-software-install-symbolic', t(this._lang, 'menu.controller'), () => {
            this._quickMenu.close();
            openUri('https://pad2ps.com.br/controller');
        }));
        content.add_child(this._contextRow('applications-games-symbolic', t(this._lang, 'menu.launcher'), () => {
            this._quickMenu.close();
            openUri('https://pad2ps.com.br/launcher');
        }));
        content.add_child(this._contextRow('phone-symbolic', t(this._lang, 'menu.connect'), () => {
            this._quickMenu.close();
            openUri('https://pad2ps.com.br/connect');
        }));

        content.add_child(new St.Widget({ style_class: 'pad2ps-dock-divider' }));
        const power = createBox({ vertical: false, style_class: 'pad2ps-dock-power' });
        for (const [action, icon] of [
            ['lock', 'system-lock-screen-symbolic'],
            ['logout', 'system-log-out-symbolic'],
            ['suspend', 'system-suspend-symbolic'],
            ['restart', 'system-reboot-symbolic'],
            ['shutdown', 'system-shutdown-symbolic'],
        ]) {
            const button = new St.Button({
                style_class: 'pad2ps-dock-power-button',
                can_focus: true,
                child: new St.Icon({ icon_name: icon, icon_size: 16 }),
            });
            button.accessible_name = t(this._lang, `power.${action}`);
            button.connect('clicked', () => {
                this._quickMenu.close();
                powerAction(action);
            });
            power.add_child(button);
        }
        content.add_child(power);

        this._quickMenu.setContent(content);
        const fallback = this._bars[0]?.logoButton ?? this._panelButton;
        this._quickMenu.open(anchor ?? fallback, {
            side: 'below',
            alignStart: true,
        });
    }

    // --------------------------------------------------------------- teardown

    destroy() {
        this._destroyBars();
        this._menu?.destroy();
        this._menu = null;
        this._powerMenu?.destroy();
        this._powerMenu = null;

        for (const id of [this._appsSyncId, this._previewTimeout, this._clockId, this._intellihideId, this._fullscreenCheckId]) {
            if (!id)
                continue;
            try {
                GLib.source_remove(id);
            } catch {
                // Already removed
            }
        }
        this._appsSyncId = 0;
        this._previewTimeout = 0;
        this._clockId = 0;
        this._intellihideId = 0;
        this._fullscreenCheckId = 0;

        if (this._iconUnsubscribe) {
            this._iconUnsubscribe();
            this._iconUnsubscribe = null;
        }

        for (const [object, id] of this._signals) {
            try {
                object.disconnect(id);
            } catch {
                // Object may already be gone
            }
        }
        this._signals = [];

        this._panelButton?.destroy();
        this._panelButton = null;
        this._panelIcon = null;
        this._icons?.destroy();
        this._icons = null;
        this._settings = null;
        this._extension = null;
    }
}

export { UUID };
