import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import { AppMenu } from './appMenu.js';
import { resolveLanguage, t } from './i18n.js';
import { IconProvider } from './icons.js';
import { Popup } from './popup.js';
import { launchTerminal, openSettings, openUri, powerAction } from './power.js';
import { accentColor, backgroundCss, rgba } from './theme.js';

const UUID = 'pad2ps-dock@rbtswift';
const PANEL_BUTTON_NAME = 'pad2ps-dock-menu';
const PREVIEW_DELAY = 420;

export class Dock {
    constructor(extension, settings) {
        this._extension = extension;
        this._settings = settings;
        this._icons = new IconProvider(settings);
        this._appSystem = Shell.AppSystem.get_default();
        this._windowTracker = Shell.WindowTracker.get_default();
        this._shellSettings = new Gio.Settings({ schema_id: 'org.gnome.shell' });

        this._bar = null;
        this._appsBox = null;
        this._items = [];
        this._clockButton = null;
        this._clockLabel = null;
        this._quickButton = null;
        this._panelButton = null;
        this._panelIcon = null;
        this._menu = new AppMenu(extension, settings, this._icons);
        this._quickMenu = null;
        this._preview = null;
        this._signals = [];
        this._timeouts = new Set();
        this._iconUnsubscribe = null;
        this._hovering = false;
        this._revealed = true;
        this._chromeAdded = false;
        this._struts = null;
        this._styleBase = '';
        this._lang = resolveLanguage(settings);
    }

    enable() {
        this._buildPanelButton();
        this._buildBar();
        this._connectSignals();
        this._sync();
        this._addChrome();
        this._startClock();
        this._startIntellihide();
    }

    // ------------------------------------------------------------ construction

    _buildBar() {
        this._bar = new St.BoxLayout({
            name: 'pad2psDock',
            style_class: 'pad2ps-dock-bar',
            reactive: true,
            track_hover: true,
            vertical: false,
        });
        this._bar.connect('enter-event', () => {
            this._hovering = true;
            this._reveal();
            return Clutter.EVENT_PROPAGATE;
        });
        this._bar.connect('leave-event', () => {
            this._hovering = false;
            return Clutter.EVENT_PROPAGATE;
        });

        this._logoButton = new St.Button({
            style_class: 'pad2ps-dock-logo',
            can_focus: true,
            track_hover: true,
        });
        this._logoIcon = new St.Icon({
            gicon: Gio.icon_new_for_string(`${this._extension.path}/icons/pad2ps-dock.svg`),
            icon_size: 28,
            style_class: 'pad2ps-dock-logo-icon',
        });
        this._logoButton.child = this._logoIcon;
        this._logoButton.accessible_name = 'Pad2PS Dock';
        this._logoButton.connect('clicked', () => this._toggleAppMenu());
        this._logoButton.connect('button-press-event', (actor, event) => {
            if (event.get_button() === 3) {
                this._openQuickMenu();
                return Clutter.EVENT_STOP;
            }
            return Clutter.EVENT_PROPAGATE;
        });

        this._appsBox = new St.BoxLayout({
            style_class: 'pad2ps-dock-apps',
            reactive: true,
        });

        this._clockButton = new St.Button({
            style_class: 'pad2ps-dock-clock',
            can_focus: true,
            track_hover: true,
        });
        this._clockLabel = new St.Label({ text: '', style_class: 'pad2ps-dock-clock-label' });
        this._clockButton.child = this._clockLabel;
        this._clockButton.accessible_name = t(this._lang, 'dock.quickSettings');
        this._clockButton.connect('clicked', () => this._toggleDateMenu());

        this._quickButton = new St.Button({
            style_class: 'pad2ps-dock-quick',
            can_focus: true,
            track_hover: true,
        });
        this._quickButton.child = new St.Icon({
            icon_name: 'preferences-system-symbolic',
            icon_size: 16,
            style_class: 'pad2ps-dock-quick-icon',
        });
        this._quickButton.accessible_name = t(this._lang, 'dock.quickSettings');
        this._quickButton.connect('clicked', () => this._toggleQuickSettings());

        this._separator = new St.Widget({ style_class: 'pad2ps-dock-separator' });

        this._bar.add_child(this._logoButton);
        this._bar.add_child(this._separator);
        this._bar.add_child(this._appsBox);
        this._spacer = new St.Widget({ x_expand: true, y_expand: false, style_class: 'pad2ps-dock-spacer' });
        this._bar.add_child(this._spacer);
        this._bar.add_child(this._clockButton);
        this._bar.add_child(this._quickButton);
    }

    _buildPanelButton() {
        this._panelButton = new St.Button({
            style_class: 'pad2ps-panel-button',
            can_focus: true,
            track_hover: true,
            reactive: true,
        });
        this._panelIcon = new St.Icon({
            gicon: Gio.icon_new_for_string(`${this._extension.path}/icons/pad2ps-dock.svg`),
            icon_size: 20,
            style_class: 'pad2ps-panel-icon',
        });
        this._panelButton.child = this._panelIcon;
        this._panelButton.accessible_name = 'Pad2PS Dock';
        this._panelButton.connect('clicked', () => this._menu.toggle(this._panelButton, { side: 'below' }));
        this._panelButton.connect('button-press-event', (actor, event) => {
            if (event.get_button() === 3) {
                this._openQuickMenu();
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
        this._signals.push([this._shellSettings, this._shellSettings.connect('changed::favorite-apps', () => this._syncApps())]);
        this._signals.push([this._appSystem, this._appSystem.connect('app-state-changed', () => this._queueAppsSync())]);
        this._signals.push([this._appSystem, this._appSystem.connect('installed-changed', () => this._queueAppsSync())]);
        this._signals.push([this._windowTracker, this._windowTracker.connect('notify::focus-app', () => this._updateIndicators())]);

        try {
            this._signals.push([Main.layoutManager, Main.layoutManager.connect('monitors-changed', () => this._updateGeometry())]);
        } catch {
            // Older shells may not expose monitors-changed
        }

        try {
            this._signals.push([Main.overview, Main.overview.connect('showing', () => this._bar?.hide())]);
            this._signals.push([Main.overview, Main.overview.connect('hidden', () => this._reveal())]);
        } catch {
            // Overview signals are optional
        }

        this._iconUnsubscribe = this._icons.connect(() => this._syncApps());
    }

    _queueAppsSync() {
        if (this._appsSyncId) {
            GLib.source_remove(this._appsSyncId);
            this._appsSyncId = 0;
        }
        this._appsSyncId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 120, () => {
            this._appsSyncId = 0;
            this._syncApps();
            return GLib.SOURCE_REMOVE;
        });
    }

    _onSettingsChanged() {
        this._sync();
    }

    // ------------------------------------------------------------------ sync

    _sync() {
        this._lang = resolveLanguage(this._settings);
        this._applyStyle();
        this._syncPanelIcon();
        this._syncPanelVisibility();
        this._updateExtras();
        this._syncApps();
        this._updateGeometry();
        this._updateChromeMode();
    }

    _applyStyle() {
        const mode = this._settings.get_string('bar-mode');
        const floating = mode === 'floating';
        const radius = floating ? this._settings.get_int('corner-radius') : 0;
        const accent = accentColor(this._settings);
        const vertical = !['bottom', 'top'].includes(this._settings.get_string('bar-position'));
        const spacing = this._settings.get_int('spacing');

        this._bar.vertical = vertical;
        this._bar.spacing = spacing;
        this._appsBox.vertical = vertical;
        this._appsBox.spacing = spacing;
        this._spacer.x_expand = !vertical;
        this._spacer.y_expand = vertical;

        this._styleBase = [
            `background: ${backgroundCss(this._settings)};`,
            `border-radius: ${radius}px;`,
            `border: 1px solid ${rgba(accent, floating ? 0.26 : 0.14)};`,
            `box-shadow: 0 ${floating ? 12 : 3}px ${floating ? 32 : 12}px rgba(0, 0, 0, ${floating ? 0.5 : 0.35});`,
        ].join(' ');
        this._bar.style = this._styleBase;

        this._separator.style_class = 'pad2ps-dock-separator';
        this._separator.add_style_class_name(vertical ? 'pad2ps-dock-separator-horizontal' : 'pad2ps-dock-separator-vertical');

        this._bar.remove_style_class_name('pad2ps-dock-floating');
        this._bar.remove_style_class_name('pad2ps-dock-full');
        this._bar.add_style_class_name(floating ? 'pad2ps-dock-floating' : 'pad2ps-dock-full');
    }

    _syncPanelIcon() {
        if (!this._panelIcon)
            return;

        const symbolic = this._settings.get_string('panel-icon-style') === 'symbolic';
        const size = 20;
        this._panelIcon.icon_size = size;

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

    _syncApps() {
        if (!this._appsBox)
            return;

        const iconSize = this._settings.get_int('icon-size');
        const accent = accentColor(this._settings);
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

        this._appsBox.destroy_all_children();
        this._items = [];

        for (const app of favorites)
            this._appsBox.add_child(this._createAppItem(app, iconSize, accent));

        if (extra.length && this._settings.get_boolean('show-separator'))
            this._appsBox.add_child(this._createInnerSeparator());

        for (const app of extra)
            this._appsBox.add_child(this._createAppItem(app, iconSize, accent));

        this._updateIndicators();
        this._updateGeometry();
    }

    _createInnerSeparator() {
        const line = new St.Widget({ style_class: 'pad2ps-dock-inner-separator' });
        const vertical = this._bar.vertical;
        line.add_style_class_name(vertical ? 'pad2ps-dock-inner-separator-horizontal' : 'pad2ps-dock-inner-separator-vertical');
        return line;
    }

    _createAppItem(app, iconSize, accent) {
        const button = new St.Button({
            style_class: 'pad2ps-dock-item',
            can_focus: true,
            track_hover: true,
        });

        const box = new St.BoxLayout({ vertical: true, style_class: 'pad2ps-dock-item-box' });
        const icon = this._icons.createAppIcon(app, iconSize);
        box.add_child(icon);

        const indicator = new St.Widget({ style_class: 'pad2ps-dock-indicator' });
        indicator.set_size(4, 4);
        indicator.style = `background-color: ${accent};`;
        indicator.visible = false;
        box.add_child(indicator);

        button.child = box;
        button.accessible_name = app.get_name();

        const item = { app, button, indicator };
        this._items.push(item);

        button.connect('clicked', () => this._onAppClicked(app, button));
        button.connect('button-press-event', (actor, event) => {
            if (event.get_button() === 3) {
                this._openAppMenu(app, button);
                return Clutter.EVENT_STOP;
            }
            return Clutter.EVENT_PROPAGATE;
        });
        button.connect('enter-event', () => {
            this._hovering = true;
            icon.ease({
                scale_x: 1.12,
                scale_y: 1.12,
                duration: 130,
                mode: Clutter.AnimationMode.EASE_OUT_QUAD,
            });
            this._schedulePreview(item);
            return Clutter.EVENT_PROPAGATE;
        });
        button.connect('leave-event', () => {
            this._hovering = false;
            icon.ease({
                scale_x: 1,
                scale_y: 1,
                duration: 130,
                mode: Clutter.AnimationMode.EASE_OUT_QUAD,
            });
            this._cancelPreview();
            return Clutter.EVENT_PROPAGATE;
        });

        return button;
    }

    _updateIndicators() {
        for (const item of this._items) {
            let windows = [];
            try {
                windows = item.app.get_windows().filter((win) => !win.is_skip_taskbar());
            } catch {
                windows = [];
            }
            const count = windows.length;
            item.windows = windows;
            item.indicator.visible = count > 0;
            item.indicator.set_size(count > 1 ? 12 : 4, 4);

            const focused = this._windowTracker.focus_app === item.app;
            if (focused)
                item.button.add_style_class_name('pad2ps-dock-item-focused');
            else
                item.button.remove_style_class_name('pad2ps-dock-item-focused');

            item.button.add_style_class_name(count > 0 ? 'pad2ps-dock-item-running' : 'pad2ps-dock-item-idle');
            if (count > 0)
                item.button.remove_style_class_name('pad2ps-dock-item-idle');
            else
                item.button.remove_style_class_name('pad2ps-dock-item-running');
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
        const content = new St.BoxLayout({ vertical: true, style_class: 'pad2ps-dock-context-content' });

        const newWindow = this._contextRow('window-new-symbolic', t(this._lang, 'dock.newWindow'), () => {
            popup.close();
            this._activateApp(app);
        });
        content.add_child(newWindow);

        const windows = app.get_windows().filter((win) => !win.is_skip_taskbar());
        if (windows.length) {
            content.add_child(new St.Widget({ style_class: 'pad2ps-dock-divider' }));
            const label = new St.Label({
                text: t(this._lang, 'dock.windows'),
                style_class: 'pad2ps-dock-section-label',
            });
            content.add_child(label);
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
        const box = new St.BoxLayout({ vertical: false, style_class: 'pad2ps-dock-link-row-box' });
        box.add_child(new St.Icon({ icon_name: iconName, icon_size: 16, style_class: 'pad2ps-dock-link-icon' }));
        box.add_child(new St.Label({ text: label, style_class: 'pad2ps-dock-link-label', x_expand: true, x_align: St.Align.START }));
        const button = new St.Button({
            style_class: 'pad2ps-dock-row-button',
            can_focus: true,
            track_hover: true,
            x_expand: true,
            child: box,
        });
        button.connect('clicked', callback);
        return button;
    }

    // ------------------------------------------------------------- previews

    _schedulePreview(item) {
        if (!this._settings.get_boolean('show-window-previews'))
            return;
        this._cancelPreview();
        const id = GLib.timeout_add(GLib.PRIORITY_DEFAULT, PREVIEW_DELAY, () => {
            this._previewTimeout = 0;
            if (this._hovering)
                this._showPreview(item.app, item.button);
            return GLib.SOURCE_REMOVE;
        });
        this._previewTimeout = id;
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

        const content = new St.BoxLayout({ vertical: true, style_class: 'pad2ps-dock-preview-content' });
        content.add_child(new St.Label({
            text: app.get_name(),
            style_class: 'pad2ps-dock-preview-title',
            x_align: St.Align.START,
        }));

        const row = new St.BoxLayout({ vertical: false, style_class: 'pad2ps-dock-preview-row' });
        for (const win of windows.slice(0, 4)) {
            const card = new St.Button({
                style_class: 'pad2ps-dock-preview-card',
                can_focus: true,
                track_hover: true,
            });
            const box = new St.BoxLayout({ vertical: true, style_class: 'pad2ps-dock-preview-card-box' });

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
            box.add_child(thumb);
            box.add_child(new St.Label({
                text: win.get_title() || app.get_name(),
                style_class: 'pad2ps-dock-preview-caption',
            }));

            card.child = box;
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
        this._timeouts.add(this._clockId);
    }

    _updateClock() {
        if (!this._clockLabel)
            return;
        const now = GLib.DateTime.new_now_local();
        this._clockLabel.text = now.format('%a %e %b · %H:%M');
    }

    _updateExtras() {
        if (!this._bar)
            return;
        const full = this._settings.get_string('bar-mode') === 'full';
        this._clockButton.visible = full && this._settings.get_boolean('show-clock');
        this._quickButton.visible = full && this._settings.get_boolean('show-quick-settings');

        // The floating island stays compact: no clock or tray.
        this._bar.remove_style_class_name('pad2ps-dock-with-extras');
        if (this._clockButton.visible || this._quickButton.visible)
            this._bar.add_style_class_name('pad2ps-dock-with-extras');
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

    // -------------------------------------------------------------- geometry

    _updateGeometry() {
        if (!this._bar)
            return;

        const monitor = Main.layoutManager.primaryMonitor ?? Main.layoutManager.currentMonitor;
        if (!monitor)
            return;

        const mode = this._settings.get_string('bar-mode');
        const position = this._settings.get_string('bar-position');
        const alignment = this._settings.get_string('bar-alignment');
        const margin = this._settings.get_int('margin');
        const panelHeight = Main.layoutManager.panelBox?.height ?? 0;
        const horizontal = position === 'bottom' || position === 'top';
        const padding = Math.max(6, Math.round(this._settings.get_int('spacing') * 0.9));

        this._bar.style = `${this._styleBase} padding: ${padding}px ${padding + 6}px;`;

        const [, naturalWidth] = this._bar.get_preferred_width(-1);
        const [, naturalHeight] = this._bar.get_preferred_height(-1);

        let width;
        let height;
        let x;
        let y;

        if (horizontal) {
            width = mode === 'full' ? monitor.width : Math.max(naturalWidth, this._settings.get_int('icon-size') * 2);
            height = naturalHeight;
            x = mode === 'full' || alignment === 'center'
                ? Math.round(monitor.x + (monitor.width - width) / 2)
                : monitor.x + margin;

            if (position === 'bottom') {
                y = monitor.y + monitor.height - height - (mode === 'floating' ? margin : 0);
            } else {
                y = monitor.y + panelHeight + (mode === 'floating' ? margin : 0);
            }
        } else {
            width = Math.max(naturalWidth, this._settings.get_int('icon-size') + 2 * padding + 12);
            height = mode === 'full' ? monitor.height - panelHeight : naturalHeight;
            x = position === 'left' ? monitor.x : monitor.x + monitor.width - width;
            y = monitor.y + panelHeight;
            if (mode === 'floating' && position === 'left')
                x += margin;
            if (mode === 'floating' && position === 'right')
                x -= margin;
        }

        this._bar.set_position(Math.round(x), Math.round(y));
        this._bar.set_size(Math.max(1, Math.round(width)), Math.max(1, Math.round(height)));

        const radius = mode === 'floating' ? this._settings.get_int('corner-radius') : 0;
        this._bar.style = `${this._styleBase} padding: ${padding}px ${padding + 6}px; border-radius: ${radius}px;`;
        this._separator.visible = this._items.length > 0;
    }

    _addChrome() {
        if (this._chromeAdded)
            return;
        this._struts = this._settings.get_string('bar-mode') === 'full';
        Main.layoutManager.addChrome(this._bar, {
            affectsInputRegion: true,
            affectsStruts: this._struts,
            trackFullscreen: true,
        });
        this._chromeAdded = true;
    }

    _updateChromeMode() {
        const wantsStruts = this._settings.get_string('bar-mode') === 'full';
        if (this._chromeAdded && this._struts !== null && wantsStruts !== this._struts) {
            Main.layoutManager.removeChrome(this._bar);
            this._chromeAdded = false;
            this._addChrome();
        }
    }

    // ------------------------------------------------------------ intellihide

    _startIntellihide() {
        this._intellihideId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 250, () => {
            this._checkIntellihide();
            return GLib.SOURCE_CONTINUE;
        });
        this._timeouts.add(this._intellihideId);
    }

    _checkIntellihide() {
        if (!this._bar)
            return;

        if (!this._settings.get_boolean('intellihide')) {
            this._reveal();
            return;
        }

        if (this._hovering || this._menu.isOpen || this._preview?.isOpen) {
            this._reveal();
            return;
        }

        const monitor = Main.layoutManager.primaryMonitor;
        if (!monitor)
            return;

        const [px, py] = global.get_pointer();
        const position = this._settings.get_string('bar-position');
        const zone = 6;
        let inTrigger = false;

        if (position === 'bottom')
            inTrigger = py >= monitor.y + monitor.height - zone;
        else if (position === 'top')
            inTrigger = py <= monitor.y + zone;
        else if (position === 'left')
            inTrigger = px <= monitor.x + zone;
        else
            inTrigger = px >= monitor.x + monitor.width - zone;

        const [bx, by] = this._bar.get_transformed_position();
        const insideBar = px >= bx && px <= bx + this._bar.width && py >= by && py <= by + this._bar.height;

        if (inTrigger || insideBar) {
            this._reveal();
            return;
        }

        if (this._windowOverlaps({ x: bx, y: by, width: this._bar.width, height: this._bar.height }))
            this._conceal();
        else
            this._reveal();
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

    _reveal() {
        if (!this._bar)
            return;
        this._revealed = true;
        this._bar.reactive = true;
        if (this._bar.opacity < 255)
            this._bar.ease({ opacity: 255, duration: 160, mode: Clutter.AnimationMode.EASE_OUT_QUAD });
        this._bar.show();
    }

    _conceal() {
        if (!this._bar || this._bar.opacity === 0)
            return;
        this._revealed = false;
        this._bar.reactive = false;
        this._bar.ease({
            opacity: 0,
            duration: 180,
            mode: Clutter.AnimationMode.EASE_OUT_QUAD,
            onComplete: () => {
                if (!this._revealed)
                    this._bar.hide();
            },
        });
    }

    // -------------------------------------------------------------- menus

    _toggleAppMenu() {
        const position = this._settings.get_string('bar-position');
        const side = position === 'top' ? 'below' : position === 'bottom' ? 'above' : position === 'left' ? 'right' : 'left';
        this._menu.toggle(this._logoButton, { side, alignStart: position === 'top' || position === 'bottom' });
    }

    _openQuickMenu() {
        if (this._quickMenu?.isOpen) {
            this._quickMenu.close();
            return;
        }

        this._quickMenu?.destroy();
        this._quickMenu = new Popup({ styleClass: 'pad2ps-dock-quick-menu', autoDestroy: true });
        const content = new St.BoxLayout({ vertical: true, style_class: 'pad2ps-dock-quick-content' });

        const header = new St.BoxLayout({ vertical: false, style_class: 'pad2ps-dock-quick-header' });
        header.add_child(new St.Icon({
            gicon: Gio.icon_new_for_string(`${this._extension.path}/icons/pad2ps-dock.svg`),
            icon_size: 24,
        }));
        header.add_child(new St.Label({ text: 'Pad2PS Dock', style_class: 'pad2ps-dock-quick-title', x_expand: true, x_align: St.Align.START }));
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
        const power = new St.BoxLayout({ vertical: false, style_class: 'pad2ps-dock-power' });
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
        const anchor = this._settings.get_boolean('panel-button') ? this._panelButton : this._logoButton;
        this._quickMenu.open(anchor ?? this._logoButton, {
            side: 'below',
            alignStart: true,
        });
    }

    // --------------------------------------------------------------- teardown

    destroy() {
        this._menu?.destroy();
        this._menu = null;
        this._quickMenu?.destroy();
        this._quickMenu = null;
        this._closePreview();

        if (this._appsSyncId) {
            GLib.source_remove(this._appsSyncId);
            this._appsSyncId = 0;
        }
        if (this._previewTimeout) {
            GLib.source_remove(this._previewTimeout);
            this._previewTimeout = 0;
        }
        for (const id of this._timeouts) {
            try {
                GLib.source_remove(id);
            } catch {
                // Already removed
            }
        }
        this._timeouts.clear();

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

        if (this._chromeAdded && this._bar) {
            Main.layoutManager.removeChrome(this._bar);
            this._chromeAdded = false;
        }

        this._bar?.destroy();
        this._bar = null;
        this._panelButton?.destroy();
        this._panelButton = null;
        this._panelIcon = null;
        this._icons.destroy();
        this._icons = null;
        this._items = [];
        this._settings = null;
        this._extension = null;
    }
}
