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
import Shell from 'gi://Shell';
import Clutter from 'gi://Clutter';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as Util from 'resource:///org/gnome/shell/misc/util.js';
import { _, ngettext } from '../../i18n.js';

import { HomeView } from './HomeView.js';
import { SearchView } from './SearchView.js';
import { GridReorder } from './GridReorder.js';
import { AllAppsView } from './AllAppsView.js';
import { PresetHomeView, resetMenuTreeCache } from './PresetHomeView.js';
import { BlurPanel } from '../blur/BlurPanel.js';
import { StartMenuData } from './StartMenuData.js';
import { isActorAlive } from '../../core/Utils.js';
import { TimeoutTracker } from '../../core/TimeoutTracker.js';
import { HYBRID_PANEL_CONFIG } from '../../core/PanelConfig.js';
import { getAlternateLaunchGpu } from '../../core/GpuLaunch.js';
import { resolvePopupBubbleColors } from '../dock/DockThemeResolver.js';
import { setMagnifierPauseState } from '../magnifier/MagnifierState.js';
import {
    vbox, hbox, label, iconButton, button, appIcon, onSecondaryClick, preloadPreviews, isKeyboardEvent, CONTENT_WIDTH, EDGE_PADDING,
    NameTooltip,
} from './StartMenuWidgets.js';


const PAUSE_KEY = 'start-menu';
const MENU_RADIUS = 26;
/* Each style keeps the real proportions of its system. The Windows layouts are
   full bleed, so their columns can fill the whole surface; the others keep an
   even margin around the content. */
const STYLE_SIZES = {
    windows11: { width: 760, height: 560, search: true, padding: EDGE_PADDING, radius: MENU_RADIUS },
    windows10: { width: 780, height: 520, search: false, padding: 0, radius: 12 },
    windows7: { width: 600, height: 530, search: false, padding: 0, radius: 16 },
    gnome: { width: 820, height: 580, search: true, padding: EDGE_PADDING, radius: MENU_RADIUS },
};
const MENU_SCREEN_RATIO = 0.82;
const MENU_BORDER_WIDTH = 2;
const MENU_SURFACE = 'rgba(20, 20, 30, 0.97)';
const MENU_BORDER = 'rgba(255, 255, 255, 0.12)';
const GNOME_SEARCH_WIDTH = 520;
const CONTENT_SPACING = 14;
const VIEW_MIN_HEIGHT = 200;
const BLUR_BASE_PAD = 2;
const SCREEN_EDGE_MARGIN = 8;
const CONTEXT_MARGIN = 8;
/* Prévia das janelas abertas: cartões com a miniatura ao vivo, como no
   show-window-previews do Zorin Taskbar. */
const PREVIEW_CARD_WIDTH = 200;
const PREVIEW_THUMB_MAX = 132;
const PREVIEW_VISIBLE_CARDS = 3;
const FOLDER_COLUMNS = 4;
const FOLDER_CELL_WIDTH = 116;
const FOLDER_ICON_SIZE = 48;
const VIEW_TYPES = { home: HomeView, search: SearchView, all: AllAppsView };
const NAV_DIRECTIONS = new Map([
    [Clutter.KEY_Up, St.DirectionType.UP],
    [Clutter.KEY_Down, St.DirectionType.DOWN],
    [Clutter.KEY_Left, St.DirectionType.LEFT],
    [Clutter.KEY_Right, St.DirectionType.RIGHT],
    [Clutter.KEY_Tab, St.DirectionType.TAB_FORWARD],
    [Clutter.KEY_ISO_Left_Tab, St.DirectionType.TAB_BACKWARD],
]);
const OPEN_MS = 200;
const OPEN_SLIDE = 12;
const OPEN_OFFSETS = { BOTTOM: [0, OPEN_SLIDE], TOP: [0, -OPEN_SLIDE], LEFT: [-OPEN_SLIDE, 0], RIGHT: [OPEN_SLIDE, 0] };
const FADE_OUT_MS = 160;
const FADE_IN_MS = 280;
const FADE_DELAY_MS = 60;
const PUSH_MS = 520;
const PREWARM_DELAY_MS = OPEN_MS + 100;
const CALCULATOR_PROGRAM = 'gnome-calculator';
const TERMINAL_SCHEMA = 'org.gnome.desktop.default-applications.terminal';
const TERMINALS = [
    ['ptyxis', ['--']],
    ['kgx', ['--']],
    ['gnome-terminal', ['--']],
    ['xdg-terminal-exec', []],
    ['konsole', ['-e']],
    ['xfce4-terminal', ['-x']],
    ['alacritty', ['-e']],
    ['kitty', []],
    ['foot', []],
    ['wezterm', ['start', '--']],
    ['xterm', ['-e']],
    ['x-terminal-emulator', ['-e']],
];


function preferredTerminal() {
    const schema = Gio.SettingsSchemaSource.get_default().lookup(TERMINAL_SCHEMA, true);
    if (!schema) return null;
    const exec = new Gio.Settings({ settings_schema: schema }).get_string('exec');
    return TERMINALS.find(([name]) => name === GLib.path_get_basename(exec)) || null;
}


function findTerminal() {
    const preferred = preferredTerminal();
    const candidates = preferred ? [preferred, ...TERMINALS] : TERMINALS;
    const found = candidates.find(([name]) => GLib.find_program_in_path(name));
    return found ? [GLib.find_program_in_path(found[0]), ...found[1]] : null;
}


function containsActor(parent, actor) {
    return Boolean(actor) && parent.contains(actor);
}


function navDirection(event) {
    const symbol = event.get_key_symbol();
    const isShift = (event.get_state() & Clutter.ModifierType.SHIFT_MASK) !== 0;
    if (symbol === Clutter.KEY_Tab && isShift) return St.DirectionType.TAB_BACKWARD;
    return NAV_DIRECTIONS.get(symbol);
}


export class StartMenu {
    constructor(dockUI) {
        this._dockUI = dockUI;
        this._views = {};
        this._activeView = null;
        this._focusIdleId = 0;
        this._refreshIdleId = 0;
        this._repositionIdleId = 0;
        this._prewarmId = 0;
        this._switchTracker = {};
        this._recoverIdleId = 0;
        this._contextReturnFocus = null;
        this._previewReturnFocus = null;
        this._folderReturnFocus = null;
        this._terminal = undefined;
        this._folderKey = null;
        this._folderReorder = null;
        this._isOpen = false;
        this._grab = null;
        this._blur = null;
        this._timers = new TimeoutTracker();

        this.data = new StartMenuData(dockUI.settings, dockUI.appManager);
        this._preloadRecent();
        this.data.ensureIndex();

        this._overlay = new St.Widget({ style_class: 'pad2ps-start-overlay', reactive: true, visible: false });
        this._box = new St.Bin({ style_class: 'pad2ps-start-menu-box', reactive: true, clip_to_allocation: true });
        this._overlay.add_child(this._box);
        Main.uiGroup.add_child(this._overlay);

        this._buildContent();
        this.tooltip = new NameTooltip();
        this._box.set_child(this._root);
        global.focus_manager.add_group(this._box);
        this._box.connectObject(
            'notify::allocation', () => {
                if (this._isOpen && this._blur) this._blur.syncGeometry();
            },
            'notify::height', () => this._queueReposition(),
            this
        );

        this._overlay.connectObject(
            'captured-event', (_actor, event) => this._onOverlayCapturedEvent(event),
            'key-press-event', (_actor, event) => this._onOverlayKeyPress(event),
            this
        );

        dockUI.settings.connectObject(
            'changed::start-menu-pinned', () => this._queuePinnedRefresh(),
            'changed::start-menu-folders', () => this._queuePinnedRefresh(),
            this
        );
        Main.overview.connectObject('showing', () => this.close(), this);
        Main.sessionMode.connectObject('updated', () => this.close(), this);
        global.stage.connectObject('notify::key-focus', () => this._onKeyFocusChanged(), this);
    }

    get isOpen() {
        return this._isOpen;
    }

    get settings() {
        return this._dockUI.settings;
    }

    toggle() {
        if (this._isOpen) this.close();
        else this.open();
    }

    _onOverlayCapturedEvent(event) {
        const type = event.type();
        const isPress = type === Clutter.EventType.BUTTON_PRESS || type === Clutter.EventType.TOUCH_BEGIN;
        const isRelease = type === Clutter.EventType.BUTTON_RELEASE || type === Clutter.EventType.TOUCH_END;
        if (!isPress && !isRelease) return Clutter.EVENT_PROPAGATE;

        if (isRelease && this._dismissedOnPress) {
            this._dismissedOnPress = false;
            return Clutter.EVENT_STOP;
        }

        const target = global.stage.get_event_actor(event);

        if (this._contextLayer.visible) {
            if (!containsActor(this._contextBox, target)) {
                if (isPress) {
                    this._dismissedOnPress = true;
                    this.hideContextMenu();
                }
                return Clutter.EVENT_STOP;
            }
            return Clutter.EVENT_PROPAGATE;
        }

        if (this._previewLayer.visible) {
            if (!containsActor(this._previewBox, target)) {
                if (isPress) {
                    this._dismissedOnPress = true;
                    this.hidePreviews();
                }
                return Clutter.EVENT_STOP;
            }
            return Clutter.EVENT_PROPAGATE;
        }

        if (this._folderLayer.visible) {
            if (!containsActor(this._folderBox, target)) {
                if (isPress) {
                    this._dismissedOnPress = true;
                    this.hideFolder();
                }
                return Clutter.EVENT_STOP;
            }
            return Clutter.EVENT_PROPAGATE;
        }

        if (!containsActor(this._box, target)) {
            if (isRelease) this.close();
            return Clutter.EVENT_STOP;
        }

        return Clutter.EVENT_PROPAGATE;
    }

    _onOverlayKeyPress(event) {
        const view = this._views[this._activeView];
        if (view && view.handleKeyPress && view.handleKeyPress(event)) return Clutter.EVENT_STOP;
        if (event.get_key_symbol() !== Clutter.KEY_Escape) return Clutter.EVENT_PROPAGATE;
        if (this._contextLayer.visible) this.hideContextMenu();
        else if (this._previewLayer.visible) this.hidePreviews();
        else if (this._folderLayer.visible) this.hideFolder();
        else this.close();
        return Clutter.EVENT_STOP;
    }

    _reposition() {
        const bgActor = this._dockUI.bgActor;
        if (!this._isOpen || !isActorAlive(bgActor) || !isActorAlive(this._box)) return;

        const scale = St.ThemeContext.get_for_stage(global.stage).scale_factor;
        const [dx, dy] = bgActor.get_transformed_position();
        const [dw, dh] = bgActor.get_transformed_size();
        const [, bw] = this._box.get_preferred_width(-1);
        const [, bh] = this._box.get_preferred_height(bw);
        const gap = HYBRID_PANEL_CONFIG.POPUP_BOX_GAP * scale;
        const margin = SCREEN_EDGE_MARGIN * scale;
        const monitor = Main.layoutManager.findMonitorForActor(bgActor) || Main.layoutManager.primaryMonitor;

        let x = dx + dw / 2 - bw / 2;
        let y = dy + dh / 2 - bh / 2;
        switch (this._dockUI.dockPosition) {
            case 'TOP': y = dy + dh + gap; break;
            case 'LEFT': x = dx + dw + gap; break;
            case 'RIGHT': x = dx - bw - gap; break;
            default: y = dy - bh - gap; break;
        }

        if (monitor) {
            x = Math.min(Math.max(x, monitor.x + margin), monitor.x + monitor.width - margin - bw);
            y = Math.min(Math.max(y, monitor.y + margin), monitor.y + monitor.height - margin - bh);
        }
        this._box.set_position(Math.round(x), Math.round(y));
    }

    _queueReposition() {
        if (this._repositionIdleId) return;
        this._repositionIdleId = this._timers.addIdle(GLib.PRIORITY_DEFAULT, () => {
            this._repositionIdleId = 0;
            this._fitViews();
            this._reposition();
            return GLib.SOURCE_REMOVE;
        });
    }

    _queuePinnedRefresh() {
        if (this._refreshIdleId) return;
        this._refreshIdleId = this._timers.addIdle(GLib.PRIORITY_DEFAULT, () => {
            this._refreshIdleId = 0;
            if (this._views.home) this._views.home.refreshPinned();
            if (this._folderKey) this.showFolder(this._folderKey);
            return GLib.SOURCE_REMOVE;
        });
    }

    get contentWidth() {
        return this._styleSize().width;
    }

    _styleSize() {
        const style = this.settings.get_string('start-menu-style');
        return STYLE_SIZES[style] ?? STYLE_SIZES.windows11;
    }

    get contentHeight() {
        return this._contentHeight();
    }

    _menuHeight() {
        const height = this._styleSize().height;
        const dockActor = this._dockUI ? this._dockUI.bgActor : null;
        const monitor = (isActorAlive(dockActor) && Main.layoutManager.findMonitorForActor(dockActor)) ||
            Main.layoutManager.primaryMonitor;
        if (!monitor) return height;
        return Math.round(Math.min(height, monitor.height * MENU_SCREEN_RATIO));
    }

    _contentHeight() {
        const size = this._styleSize();
        const chrome = this._searchRow.visible
            ? this._searchRow.get_preferred_height(size.width)[1] + CONTENT_SPACING
            : 0;
        return Math.max(VIEW_MIN_HEIGHT, Math.round(this._menuHeight() - 2 * size.padding - MENU_BORDER_WIDTH - chrome));
    }

    _fitViews() {
        if (!isActorAlive(this._viewArea)) return;
        const height = this._contentHeight();
        if (Math.abs(this._viewArea.height - height) > 1) this._viewArea.set_height(height);
    }

    _applyTheme() {
        const colors = resolvePopupBubbleColors(this._dockUI);
        const strokeWidth = Math.max(1, colors.strokeWidth);
        const size = this._styleSize();
        const style = this.settings.get_string('start-menu-style');
        this._searchRow.visible = size.search;
        this._content.width = size.width;
        /* ArcMenu pinta uma única superfície arredondada e deixa os painéis do
           layout como tintas transparentes por cima. Aqui é igual: antes o box
           ficava transparente e os painéis do Windows 7 desenhavam as metades,
           o que deixava cantos quadrados e o fundo da dock aparecendo na borda. */
        this._content.set_style(`spacing: ${size.search ? CONTENT_SPACING : 0}px;`);
        this._surface.set_style('background-color: transparent; border: none;');
        this._box.set_style(`background-color: ${MENU_SURFACE}; border: 1px solid ${MENU_BORDER}; color: #ffffff; ` +
            `box-shadow: 0 18px 60px rgba(0, 0, 0, 0.62); ` +
            `border-radius: ${size.radius}px; ` +
            `padding: ${size.padding}px;`);
        this._box.set_size(size.width + 2 * size.padding + MENU_BORDER_WIDTH, this._menuHeight());
        this._layoutSearchRow(style);
        this._entry.set_style(`background-color: rgba(255, 255, 255, 0.06); border: 1px solid rgba(255, 255, 255, 0.1); border-radius: 14px;`);
        this._backButton.set_style(`border: 1px solid rgba(255, 255, 255, 0.1); border-radius: 14px;`);
        this._folderBox.set_style(`background-color: #171725; border: ${strokeWidth}px solid ${MENU_BORDER}; border-radius: ${MENU_RADIUS}px;`);
        this._contextBox.set_style(`background-color: #171725; border: ${strokeWidth}px solid ${MENU_BORDER};`);
    }

    _layoutSearchRow(style) {
        const centered = style === 'gnome';
        this._brand.visible = !centered;
        this._entry.x_align = centered ? Clutter.ActorAlign.CENTER : Clutter.ActorAlign.FILL;
        this._entry.width = centered ? GNOME_SEARCH_WIDTH : -1;
        this._entry.x_expand = true;
    }

    _syncBlur() {
        const isEnabled = this.settings.get_boolean('blur-enabled');
        if (isEnabled && !this._blur) {
            const insets = { top: BLUR_BASE_PAD, bottom: BLUR_BASE_PAD, left: BLUR_BASE_PAD, right: BLUR_BASE_PAD };
            const radius = this._styleSize().radius - BLUR_BASE_PAD;
            this._blur = new BlurPanel(this._box, this.settings, radius, this._box, insets);
        } else if (!isEnabled && this._blur) {
            this._blur.destroy();
            this._blur = null;
        } else if (this._blur) {
            this._blur.syncSettings();
        }
    }

    appMenuItems(app) {
        const items = [{ text: _('Abrir'), icon: 'media-playback-start-symbolic', run: () => this.launchApp(app) }];
        if (app.can_open_new_window()) items.push({ text: _('Nova janela'), icon: 'window-new-symbolic', run: () => this.launchApp(app, true) });
        const windows = app.get_windows();
        if (windows.length > 0) {
            items.push({
                text: ngettext('Ver prévia da janela aberta', 'Ver prévias das %d janelas abertas', windows.length).format(windows.length),
                icon: 'view-reveal-symbolic',
                run: () => this.showAppPreviews(app),
            });
        }
        items.push(...this.appActionItems(app));
        const gpu = getAlternateLaunchGpu(app, global.get_switcheroo_control(), Shell);
        if (gpu !== null) {
            items.push({
                text: gpu === Shell.AppLaunchGpu.DEFAULT
                    ? _('Abrir com a placa de vídeo integrada')
                    : _('Abrir com a placa de vídeo dedicada'),
                icon: 'system-run-symbolic',
                run: () => this.launchAppOnAlternateGpu(app),
            });
        }
        items.push({
            text: this.data.isPinned(app) ? _('Desafixar do Iniciar') : _('Fixar no Iniciar'),
            icon: 'view-pin-symbolic',
            run: () => this.data.togglePinned(app),
        });

        items.push(this.dockPinItem(app));
        const details = this.appDetailsItem(app);
        if (details) items.push(details);
        return items;
    }

    /* Caminho para a loja, como o "App Details" do ArcMenu. Só aparece quando
       o GNOME Software está instalado, senão viraria um item morto. */
    appDetailsItem(app) {
        const id = app.get_id();
        if (!id || !GLib.find_program_in_path('gnome-software')) return null;
        return {
            text: _('Ver detalhes na loja'),
            icon: 'system-software-install-symbolic',
            run: () => this.showAppDetails(id),
        };
    }

    showAppDetails(appId) {
        this.close();
        try {
            Util.spawn(['gnome-software', `--details=${appId}`]);
        } catch (e) {
            console.error('[Pad2PS Dock] Could not open the app details:', e.message);
        }
    }

    /* Miniaturas ao vivo das janelas do app, no mesmo espírito do
       WindowPreview do Zorin Taskbar: clique ativa a janela, botão do meio
       fecha e Esc/fora fecha a prévia. */
    showAppPreviews(app) {
        if (!isActorAlive(this._previewBox)) return;
        const windows = app.get_windows();
        if (windows.length === 0) return;

        this.hideContextMenu();
        this._previewBox.destroy_all_children();

        const head = hbox('spacing: 10px;', { x_expand: true });
        const icon = appIcon(app, 24);
        icon.y_align = Clutter.ActorAlign.CENTER;
        head.add_child(icon);
        head.add_child(label(app.get_name(), 'pad2ps-start-title', {
            x_expand: true, x_align: Clutter.ActorAlign.START, y_align: Clutter.ActorAlign.CENTER,
        }));
        head.add_child(label(ngettext('%d janela', '%d janelas', windows.length).format(windows.length),
            'pad2ps-start-meta', { y_align: Clutter.ActorAlign.CENTER }));
        this._previewBox.add_child(head);

        const row = hbox('spacing: 10px;');
        windows.forEach(win => row.add_child(this._previewCard(win)));

        const isScrollable = windows.length > PREVIEW_VISIBLE_CARDS;
        const maxWidth = PREVIEW_CARD_WIDTH * PREVIEW_VISIBLE_CARDS + 10 * (PREVIEW_VISIBLE_CARDS - 1);
        const scroll = new St.ScrollView({
            hscrollbar_policy: isScrollable ? St.PolicyType.AUTOMATIC : St.PolicyType.NEVER,
            vscrollbar_policy: St.PolicyType.NEVER,
            overlay_scrollbars: true,
            enable_mouse_scrolling: true,
            style: isScrollable ? `max-width: ${maxWidth}px;` : '',
        });
        scroll.set_child(row);
        this._previewBox.add_child(scroll);
        this._previewLayer.show();

        if (isKeyboardEvent()) {
            this._previewReturnFocus = global.stage.key_focus;
            this._previewBox.navigate_focus(null, St.DirectionType.TAB_FORWARD, false);
        }
    }

    _previewCard(win) {
        const frame = typeof win.get_frame_rect === 'function' ? win.get_frame_rect() : null;
        const ratio = frame && frame.width > 0 ? frame.height / frame.width : 0.62;
        const thumbHeight = Math.max(72, Math.min(PREVIEW_THUMB_MAX, Math.round(PREVIEW_CARD_WIDTH * ratio)));

        const thumb = new St.Bin({
            style_class: 'pad2ps-start-preview-thumb',
            width: PREVIEW_CARD_WIDTH,
            height: thumbHeight,
            clip_to_allocation: true,
        });
        const comp = win.get_compositor_private();
        if (comp) {
            const clone = new Clutter.Clone({ source: comp, reactive: false });
            clone.set_size(PREVIEW_CARD_WIDTH, thumbHeight);
            thumb.set_child(clone);
        }

        const content = vbox('spacing: 8px;', { x_expand: true });
        content.add_child(thumb);
        content.add_child(label(win.get_title() || _('Janela'), 'pad2ps-start-preview-title', {
            x_align: Clutter.ActorAlign.START,
        }));

        const card = button('pad2ps-start-preview-card', content, () => this._activateWindow(win), this,
            { width: PREVIEW_CARD_WIDTH });
        card.connectObject('button-release-event', (_actor, event) => {
            if (event.get_button() !== 2) return Clutter.EVENT_PROPAGATE;
            win.delete(global.get_current_time());
            this.hidePreviews();
            return Clutter.EVENT_STOP;
        }, this);
        return card;
    }

    _activateWindow(win) {
        const time = global.get_current_time();
        this.hidePreviews();
        this.close();
        win.activate(time);
        Main.activateWindow(win);
    }

    hidePreviews() {
        if (!isActorAlive(this._previewLayer)) return;
        this._previewLayer.hide();
        this._previewBox.destroy_all_children();
        this._restoreFocus(this._previewReturnFocus);
        this._previewReturnFocus = null;
    }

    appActionItems(app) {
        const info = app.get_app_info();
        if (!info) return [];
        return info.list_actions()
            .filter(action => action.replace(/[^a-z]/gi, '').toLowerCase() !== 'newwindow')
            .map(action => ({ text: info.get_action_name(action), icon: 'system-run-symbolic', run: () => this.launchAppAction(app, action) }));
    }

    dockPinItem(app) {
        const appManager = this._dockUI.appManager;
        const isOnDock = appManager.hasApp(app);
        const labels = this._dockLabels();
        return {
            text: isOnDock ? labels.unpin : labels.pin,
            icon: isOnDock ? 'list-remove-symbolic' : 'list-add-symbolic',
            run: () => {
                if (isOnDock) appManager.removeApp(app);
                else appManager.addApp(app);
                this._dockUI.queueRender('incremental');
            },
        };
    }

    _dockLabels() {
        const settings = this._dockUI.settings;
        if (!settings.get_boolean('hybrid-panel-mode')) return { pin: _('Fixar na dock'), unpin: _('Desafixar da dock') };
        if (settings.get_boolean('dynamic-panel')) return { pin: _('Fixar no painel dinâmico'), unpin: _('Desafixar do painel dinâmico') };
        return { pin: _('Fixar no painel'), unpin: _('Desafixar do painel') };
    }

    fileMenuItems(entry) {
        return [
            { text: _('Abrir'), icon: 'document-open-symbolic', run: () => this.openFile(entry) },
            { text: _('Mostrar nos arquivos'), icon: 'folder-open-symbolic', run: () => this.showInFiles(entry) },
        ];
    }

    showInFiles(entry) {
        this.close();
        Gio.DBus.session.call(
            'org.freedesktop.FileManager1',
            '/org/freedesktop/FileManager1',
            'org.freedesktop.FileManager1',
            'ShowItems',
            new GLib.Variant('(ass)', [[entry.uri], '']),
            null,
            Gio.DBusCallFlags.NONE,
            -1,
            null,
            null
        );
    }

    showContextMenu(items, stageX, stageY) {
        this._contextBox.destroy_all_children();
        for (const item of items) {
            const content = hbox('spacing: 10px;');
            content.add_child(new St.Icon({ icon_name: item.icon, icon_size: 16, y_align: Clutter.ActorAlign.CENTER }));
            content.add_child(new St.Label({ text: item.text, y_align: Clutter.ActorAlign.CENTER }));
            this._contextBox.add_child(button('pad2ps-start-context-item', content, () => {
                this.hideContextMenu();
                item.run();
            }, this, { x_expand: true, x_align: Clutter.ActorAlign.FILL }));
        }

        this._contextLayer.show();
        const [, localX, localY] = this._root.transform_stage_point(stageX, stageY);
        const [, width] = this._contextBox.get_preferred_width(-1);
        const [, height] = this._contextBox.get_preferred_height(width);
        const x = Math.min(localX, this._root.width - width - CONTEXT_MARGIN);
        const y = Math.min(localY, this._root.height - height - CONTEXT_MARGIN);
        this._contextBox.set_position(Math.max(CONTEXT_MARGIN, Math.round(x)), Math.max(CONTEXT_MARGIN, Math.round(y)));

        if (isKeyboardEvent()) {
            this._contextReturnFocus = global.stage.key_focus;
            this._contextBox.navigate_focus(null, St.DirectionType.TAB_FORWARD, false);
        }
    }

    showFolder(key) {
        const item = this.data.pinnedItems().find(entry => entry.key === key);
        if (!item || !item.folder) {
            this.hideFolder();
            return;
        }

        const focus = global.stage.key_focus;
        const hadFocus = Boolean(focus) && this._folderBox.contains(focus);
        const isFirstShow = !this._folderLayer.visible;
        if (isFirstShow && isKeyboardEvent()) this._folderReturnFocus = focus;

        this._folderKey = key;
        this._destroyFolderReorder();
        this._folderBox.destroy_all_children();

        const header = hbox('spacing: 8px;', { x_expand: true });
        header.add_child(new St.Widget({ width: 36 }));
        this._folderTitle = label(item.folder.name, 'pad2ps-start-folder-title', { x_expand: true, x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER });
        header.add_child(this._folderTitle);
        header.add_child(item.isStartFolder
            ? iconButton('document-edit-symbolic', _('Renomear'), () => this._startRename(item, header), this)
            : new St.Widget({ width: 36 }));
        this._folderBox.add_child(header);

        const order = item.apps.map(app => app.get_id());
        const cells = new Map();
        if (item.isStartFolder) {
            this._folderReorder = new GridReorder({
                order: () => order,
                cell: id => cells.get(id),
                commit: newOrder => this.data.setFolderApps(item.folder.id, newOrder),
            });
        }

        const grid = vbox('spacing: 4px;');
        let row = null;
        item.apps.forEach((app, index) => {
            if (index % FOLDER_COLUMNS === 0) {
                row = hbox('spacing: 4px;');
                grid.add_child(row);
            }
            const cell = this._folderAppCell(app, item);
            cells.set(app.get_id(), cell);
            row.add_child(cell);
        });
        if (this._folderReorder) grid._delegate = this._folderReorder.areaDelegate;
        this._folderBox.add_child(grid);
        this._folderLayer.show();

        if (hadFocus || (isFirstShow && this._folderReturnFocus)) grid.navigate_focus(null, St.DirectionType.TAB_FORWARD, false);
    }

    _destroyFolderReorder() {
        if (this._folderReorder) this._folderReorder.destroy();
        this._folderReorder = null;
    }

    _folderAppCell(app, item) {
        const icon = appIcon(app, FOLDER_ICON_SIZE);
        const content = vbox('spacing: 8px;', { x_expand: true });
        content.add_child(icon);
        content.add_child(label(app.get_name(), 'pad2ps-start-cell-label', { x_align: Clutter.ActorAlign.CENTER }));
        const cell = button('pad2ps-start-item', content, () => this.launchApp(app), this, { width: FOLDER_CELL_WIDTH });
        onSecondaryClick(cell, (x, y) => {
            const items = this.appMenuItems(app);
            if (item.isStartFolder) {
                items.push({ text: _('Remover da pasta'), icon: 'list-remove-symbolic', run: () => this.data.removeFromFolder(item.folder.id, app.get_id()) });
            }
            this.showContextMenu(items, x, y);
        }, this);
        if (this._folderReorder) this._folderReorder.makeDraggable(cell, app.get_id(), () => appIcon(app, FOLDER_ICON_SIZE), icon);
        return cell;
    }

    _startRename(item, header) {
        const entry = new St.Entry({
            style_class: 'pad2ps-start-rename',
            text: item.folder.name,
            can_focus: true,
            x_expand: true,
        });
        const finish = isSaved => {
            if (!isActorAlive(entry)) return;
            const name = entry.text;
            entry.clutter_text.disconnectObject(this);
            if (isSaved) this.data.renameFolder(item.folder.id, name);
            else if (this._folderKey) this.showFolder(this._folderKey);
        };
        entry.clutter_text.connectObject(
            'activate', () => finish(true),
            'key-focus-out', () => finish(true),
            'key-press-event', (_actor, event) => {
                if (event.get_key_symbol() !== Clutter.KEY_Escape) return Clutter.EVENT_PROPAGATE;
                finish(false);
                return Clutter.EVENT_STOP;
            },
            this
        );
        header.replace_child(this._folderTitle, entry);
        this._folderTitle = entry;
        entry.grab_key_focus();
        entry.clutter_text.set_selection(0, -1);
    }

    hideFolder() {
        this._folderKey = null;
        this._destroyFolderReorder();
        this._folderLayer.hide();
        this._folderBox.destroy_all_children();
        this._restoreFocus(this._folderReturnFocus);
        this._folderReturnFocus = null;
    }

    hideContextMenu() {
        this._contextLayer.hide();
        this._contextBox.destroy_all_children();
        this._restoreFocus(this._contextReturnFocus);
        this._contextReturnFocus = null;
    }

    _restoreFocus(actor) {
        if (actor && isActorAlive(actor) && actor.is_mapped()) actor.grab_key_focus();
    }

    focusSearch() {
        /* set_key_focus é o caminho do Shell; grab_key_focus fica como reforço
           para quando o ator ainda não está mapeado no primeiro idle. */
        global.stage.set_key_focus(this._entry);
        this._entry.grab_key_focus();
        this._entry.clutter_text.set_cursor_position(-1);
    }

    /* Layouts full bleed (Windows 7/10) escondem a busca do topo: nesses casos
       o foco vai para o campo do próprio layout, não para um widget invisível. */
    _focusOnOpen() {
        const view = this._views[this._activeView];
        if (!this._styleSize().search && view && view.focusFirst) {
            view.focusFirst();
            const focus = global.stage.key_focus;
            if (focus && focus !== global.stage) return;
        }
        if (this._entry.is_mapped()) {
            this.focusSearch();
            return;
        }
        if (view && view.focusFirst) view.focusFirst();
    }

    _overlayBox() {
        if (this._contextLayer.visible) return this._contextBox;
        if (this._previewLayer.visible) return this._previewBox;
        if (this._folderLayer.visible) return this._folderBox;
        return null;
    }

    _isUsable() {
        return this._isOpen && isActorAlive(this._entry) && isActorAlive(this._root);
    }

    _onKeyFocusChanged() {
        if (!this._isUsable()) return;
        const focus = global.stage.key_focus;

        if (!focus || focus === global.stage) {
            if (this._recoverIdleId) return;
            this._recoverIdleId = this._timers.addIdle(GLib.PRIORITY_DEFAULT, () => {
                this._recoverIdleId = 0;
                const current = global.stage.key_focus;
                if (this._isUsable() && (!current || current === global.stage)) this._focusOnOpen();
                return GLib.SOURCE_REMOVE;
            });
            return;
        }

        if (!this._root.contains(focus)) return;
        for (let actor = focus.get_parent(); actor && actor !== this._root; actor = actor.get_parent()) {
            if (actor._revealChild) actor._revealChild(focus);
        }
    }

    _onRootKeyPress(event) {
        const overlay = this._overlayBox();
        const direction = navDirection(event);
        if (!overlay) {
            const view = this._views[this._activeView];
            if (view && view.handleNavigation && view.handleNavigation(event)) return Clutter.EVENT_STOP;

            /* Presets sem handler próprio (Windows 11, busca e Todos os apps):
               as setas andam dentro da view ativa, como no ArcMenu. Tab fica
               com o focus manager do Clutter. */
            const isTab = direction === St.DirectionType.TAB_FORWARD || direction === St.DirectionType.TAB_BACKWARD;
            if (direction === undefined || isTab) return Clutter.EVENT_PROPAGATE;
            const actor = view ? view.actor : null;
            if (!isActorAlive(actor)) return Clutter.EVENT_PROPAGATE;
            const focus = global.stage.key_focus;
            if (!focus || !actor.contains(focus)) {
                const symbol = event.get_key_symbol();
                if (view.focusFirst && (symbol === Clutter.KEY_Down || symbol === Clutter.KEY_Right)) {
                    view.focusFirst();
                    return Clutter.EVENT_STOP;
                }
                return Clutter.EVENT_PROPAGATE;
            }
            actor.navigate_focus(focus, direction, true);
            return Clutter.EVENT_STOP;
        }
        if (direction === undefined) return Clutter.EVENT_PROPAGATE;

        const focus = global.stage.key_focus;
        const from = focus && overlay.contains(focus) ? focus : null;
        overlay.navigate_focus(from, direction, true);
        return Clutter.EVENT_STOP;
    }

    _animateOpen() {
        const [dx, dy] = OPEN_OFFSETS[this._dockUI.dockPosition];
        this._root.remove_all_transitions();
        this._root.set({ opacity: 0, translation_x: dx, translation_y: dy });
        this._root.ease({ opacity: 255, translation_x: 0, translation_y: 0, duration: OPEN_MS, mode: Clutter.AnimationMode.EASE_OUT_CUBIC });
    }

    _fadeView(from, to) {
        const incoming = this._views[to].actor;
        const outgoing = this._views[from].actor;
        incoming.opacity = 0;

        this._startSwitch(() => {
            outgoing.ease({ opacity: 0, duration: FADE_OUT_MS, mode: Clutter.AnimationMode.EASE_OUT_QUAD });
            incoming.ease({
                opacity: 255,
                delay: FADE_DELAY_MS,
                duration: FADE_IN_MS,
                mode: Clutter.AnimationMode.EASE_OUT_QUAD,
                onComplete: () => this._finishSwitch(from, to),
            });
        });
    }

    _pushView(from, to) {
        const isForward = to === 'all';
        const width = this.contentWidth + this._styleSize().padding;
        const allActor = this._views.all.actor;
        const otherActor = this._views[isForward ? from : to].actor;
        allActor.translation_x = isForward ? width : 0;
        otherActor.translation_x = isForward ? 0 : -width;

        this._startSwitch(() => {
            const params = { duration: PUSH_MS, mode: Clutter.AnimationMode.EASE_OUT_QUINT };
            allActor.ease({ ...params, translation_x: isForward ? 0 : width });
            otherActor.ease({ ...params, translation_x: isForward ? -width : 0, onComplete: () => this._finishSwitch(from, to) });
        });
    }

    _startSwitch(run) {
        global.stage.connectObject('after-paint', () => {
            this._cancelSwitch();
            run();
        }, this._switchTracker);
    }

    _cancelSwitch() {
        global.stage.disconnectObject(this._switchTracker);
    }

    _finishSwitch(from, to) {
        const actor = this._views[from].actor;
        actor.visible = false;
        actor.set({ translation_x: 0, opacity: 255 });
    }

    open() {
        if (this._isOpen || !isActorAlive(this._overlay)) return;

        this._overlay.set_position(0, 0);
        this._overlay.set_size(global.stage.width, global.stage.height);
        Main.uiGroup.set_child_above_sibling(this._overlay, null);
        this._overlay.show();

        this._grab = Main.pushModal(this._overlay, { actionMode: Shell.ActionMode.POPUP });
        this._isOpen = true;

        this.data.ensureIndex().then(() => this.refreshSearch());
        this._applyTheme();
        this._fitViews();
        this._syncBlur();
        this._entry.text = '';
        if (this._views.home && this._homeStyle !== this.settings.get_string('start-menu-style')) {
            this._views.home.destroy();
            delete this._views.home;
            this._activeView = null;
        }
        this.showHome();
        if (this.settings.get_boolean('start-menu-search-providers')) this.data.remoteProviders();

        this._reposition();
        this._dockUI.bgActor.connectObject('notify::allocation', () => this._reposition(), this);
        this._dockUI.actor.connectObject(
            'notify::translation-x', () => this._reposition(),
            'notify::translation-y', () => this._reposition(),
            this
        );

        this._animateOpen();
        this._onOpened();
    }

    close() {
        if (!this._isOpen) return;
        this._isOpen = false;

        if (isActorAlive(this._dockUI.bgActor)) this._dockUI.bgActor.disconnectObject(this);
        if (isActorAlive(this._dockUI.actor)) this._dockUI.actor.disconnectObject(this);

        if (this._grab) {
            Main.popModal(this._grab);
            this._grab = null;
        }
        this._root.remove_all_transitions();
        this._overlay.hide();
        this._onClosed();
    }

    _preloadRecent() {
        this.data.loadRecentFiles().then(files => preloadPreviews(files.slice(0, this.data.recentFilesCount)));
    }

    _onOpened() {
        if (this._dockUI.autoHideManager) this._dockUI.autoHideManager.show();
        setMagnifierPauseState(this._dockUI.actor, PAUSE_KEY, true);

        if (this._focusIdleId) this._timers.remove(this._focusIdleId);
        this._focusIdleId = this._timers.addIdle(GLib.PRIORITY_DEFAULT, () => {
            this._focusIdleId = 0;
            if (this._isOpen) this._focusOnOpen();
            return GLib.SOURCE_REMOVE;
        });

        if (this._prewarmId) this._timers.remove(this._prewarmId);
        this._prewarmId = this._timers.addTimeout(GLib.PRIORITY_LOW, PREWARM_DELAY_MS, () => {
            this._prewarmId = 0;
            if (this._isOpen) this._ensureView('all');
            return GLib.SOURCE_REMOVE;
        });
    }

    _onClosed() {
        this.hideContextMenu();
        this.hidePreviews();
        this.hideFolder();
        this.tooltip.hide();
        setMagnifierPauseState(this._dockUI.actor, PAUSE_KEY, false);
        if (this._dockUI.autoHideManager) this._dockUI.autoHideManager.scheduleCheck(100);
        this._destroyViews();
        this._preloadRecent();
    }

    showHome() {
        this._setView('home');
    }

    showAllApps() {
        this._setView('all');
    }

    refreshSearch() {
        if (this._activeView === 'search') this._views.search.setQuery(this._entry.text.trim());
    }

    applySearch(text) {
        const style = this.settings.get_string('start-menu-style');
        if (style === 'windows7' || style === 'windows10') {
            const view = this._views.home;
            if (view && view.filter) view.filter(text);
            return;
        }
        this.data.ensureIndex();
        if (this._entry.text === text) this._onSearchChanged();
        else this._entry.text = text;
    }

    _createHomeView() {
        this._homeStyle = this.settings.get_string('start-menu-style');
        return this._homeStyle === 'windows11' ? new HomeView(this) : new PresetHomeView(this);
    }

    _ensureView(name) {
        if (this._views[name]) return;
        const view = name === 'home' ? this._createHomeView() : new VIEW_TYPES[name](this);
        view.actor.visible = false;
        this._viewArea.add_child(view.actor);
        view.actor.ensure_style();
        view.actor.get_preferred_height(this._viewArea.width);
        this._views[name] = view;
    }

    _setView(name) {
        this._cancelSwitch();
        this._ensureView(name);
        const previous = this._activeView;
        const isSwitch = Boolean(previous) && previous !== name;

        for (const [key, view] of Object.entries(this._views)) {
            view.actor.remove_all_transitions();
            view.actor.set({ translation_x: 0, opacity: 255 });
            view.actor.visible = key === name || (isSwitch && key === previous);
        }
        this._activeView = name;
        this._backButton.visible = name !== 'home';
        this._fitViews();
        if (!isSwitch) return;
        if (name === 'all' || previous === 'all') this._pushView(previous, name);
        else this._fadeView(previous, name);
    }

    _destroyViews() {
        this._cancelSwitch();
        for (const view of Object.values(this._views)) view.destroy();
        this._views = {};
        this._activeView = null;
    }

    _onSearchChanged() {
        const text = this._entry.text.trim();
        if (text) {
            this._setView('search');
            this._views.search.setQuery(text);
        } else if (this._activeView === 'search') {
            this.showHome();
        }
    }

    launchApp(app, newWindow = false) {
        this.close();
        if (newWindow) app.open_new_window(-1);
        else app.activate();
    }

    launchAppOnAlternateGpu(app) {
        const gpu = getAlternateLaunchGpu(app, global.get_switcheroo_control(), Shell);
        this.close();
        if (gpu === null) return;
        try {
            app.launch(0, -1, gpu);
            Main.overview.hide();
        } catch (e) {
            console.warn('[Pad2PS Dock] GPU launch failed:', e.message);
            Main.notifyError(_('Não foi possível abrir o app'), e.message);
        }
    }

    launchAppAction(app, action) {
        this.close();
        app.launch_action(action, global.get_current_time(), -1);
    }

    launchAppId(appId) {
        const app = Shell.AppSystem.get_default().lookup_app(appId);
        if (app) this.launchApp(app);
    }

    launchAppInfo(info) {
        this.close();
        try {
            info.launch([], global.create_app_launch_context(0, -1));
        } catch (e) {
            console.error('[Pad2PS Dock] Could not open settings panel:', e.message);
        }
    }

    openFile(entry) {
        this.openUri(entry.uri);
    }

    openUri(uri) {
        this.close();
        Gio.AppInfo.launch_default_for_uri_async(uri, global.create_app_launch_context(0, -1), null, (_source, res) => {
            try {
                Gio.AppInfo.launch_default_for_uri_finish(res);
            } catch (e) {
                console.error('[Pad2PS Dock] Could not open link:', e.message);
            }
        });
    }

    get hasTerminal() {
        if (this._terminal === undefined) this._terminal = findTerminal();
        return this._terminal !== null;
    }

    runCommand(command) {
        this.close();
        Util.trySpawnCommandLine(command);
    }

    runInTerminal(command) {
        this.close();
        const shell = GLib.getenv('SHELL') || '/bin/bash';
        Util.spawn([...this._terminal, shell, '-c', `${command}\nexec ${GLib.shell_quote(shell)}`]);
    }

    get hasCalculator() {
        return Boolean(GLib.find_program_in_path(CALCULATOR_PROGRAM));
    }

    openCalculator(expression) {
        this.close();
        Util.spawn([CALCULATOR_PROGRAM, `--equation=${expression}`]);
    }

    activateRemote(provider, id, terms) {
        this.close();
        provider.activateResult(id, terms);
    }

    _buildContent() {
        this._entry = new St.Entry({
            style_class: 'pad2ps-start-search',
            hint_text: _('Pesquisar aplicativos, arquivos e configurações'),
            can_focus: true,
            x_expand: true,
            primary_icon: new St.Icon({ icon_name: 'edit-find-symbolic', style_class: 'pad2ps-start-search-icon' }),
        });
        this._entry.clutter_text.connectObject(
            'text-changed', () => this._onSearchChanged(),
            'activate', () => {
                if (this._activeView === 'search') this._views.search.activateFirst();
            },
            'key-press-event', (_actor, event) => {
                const symbol = event.get_key_symbol();
                const isEnter = symbol === Clutter.KEY_Return || symbol === Clutter.KEY_KP_Enter;
                if (isEnter && (event.get_state() & Clutter.ModifierType.CONTROL_MASK) !== 0 && this._activeView === 'search') {
                    this._views.search.activateAlternate();
                    return Clutter.EVENT_STOP;
                }
                if (symbol === Clutter.KEY_Down && !this._overlayBox()) {
                    const view = this._views[this._activeView];
                    if (view) view.focusFirst();
                    return Clutter.EVENT_STOP;
                }
                if (symbol !== Clutter.KEY_Escape) return Clutter.EVENT_PROPAGATE;
                if (this._contextLayer.visible) this.hideContextMenu();
                else if (this._previewLayer.visible) this.hidePreviews();
                else if (this._folderLayer.visible) this.hideFolder();
                else if (this._entry.text) this._entry.text = '';
                else this.close();
                return Clutter.EVENT_STOP;
            },
            this
        );

        this._backButton = iconButton('go-previous-symbolic', _('Voltar'), () => {
            this._entry.text = '';
            this.showHome();
        }, this);
        this._backButton.add_style_class_name('pad2ps-start-back');

        const brand = new St.BoxLayout({ style_class: 'pad2ps-start-brand', y_align: Clutter.ActorAlign.CENTER });
        brand.add_child(new St.Label({ text: 'Pad2PS', y_align: Clutter.ActorAlign.CENTER }));
        this._brand = brand;

        const searchRow = hbox(`spacing: 10px; margin-right: ${EDGE_PADDING}px;`, { x_expand: true, y_expand: false });
        searchRow.add_child(this._backButton);
        searchRow.add_child(brand);
        searchRow.add_child(this._entry);
        this._searchRow = searchRow;

        this._viewArea = new St.Widget({
            layout_manager: new Clutter.BinLayout(),
            x_expand: true,
            y_expand: true,
            clip_to_allocation: true,
        });

        this._content = vbox(`spacing: ${CONTENT_SPACING}px;`, { x_expand: true, y_expand: true, width: CONTENT_WIDTH + EDGE_PADDING });
        this._content.add_child(searchRow);
        this._content.add_child(this._viewArea);

        this._contextBox = vbox('spacing: 2px;', { style_class: 'pad2ps-start-context', reactive: true });
        this._contextLayer = new St.Widget({
            reactive: true,
            visible: false,
            x_expand: true,
            y_expand: true,
            x_align: Clutter.ActorAlign.FILL,
            y_align: Clutter.ActorAlign.FILL,
        });
        this._contextLayer.add_child(this._contextBox);

        this._folderBox = vbox('spacing: 12px;', { style_class: 'pad2ps-start-folder-popup', reactive: true, x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER });
        this._folderLayer = new St.Widget({
            style_class: 'pad2ps-start-folder-layer',
            layout_manager: new Clutter.BinLayout(),
            reactive: true,
            visible: false,
            x_expand: true,
            y_expand: true,
            x_align: Clutter.ActorAlign.FILL,
            y_align: Clutter.ActorAlign.FILL,
        });
        this._folderLayer.add_child(this._folderBox);

        /* One rounded container for the whole menu; the full-bleed styles paint
           their own columns inside it, so nothing square shows behind the arcs. */
        this._surface = new St.Widget({
            layout_manager: new Clutter.BinLayout(),
            x_expand: true,
            y_expand: true,
            clip_to_allocation: true,
        });
        this._surface.add_child(this._content);

        this._previewBox = vbox('spacing: 12px;', {
            style_class: 'pad2ps-start-folder-popup pad2ps-start-preview',
            reactive: true,
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER,
        });
        this._previewLayer = new St.Widget({
            style_class: 'pad2ps-start-folder-layer',
            layout_manager: new Clutter.BinLayout(),
            reactive: true,
            visible: false,
            x_expand: true,
            y_expand: true,
            x_align: Clutter.ActorAlign.FILL,
            y_align: Clutter.ActorAlign.FILL,
        });
        this._previewLayer.add_child(this._previewBox);

        this._root = new St.Widget({ layout_manager: new Clutter.BinLayout(), x_expand: true });
        this._root.add_child(this._surface);
        this._root.add_child(this._previewLayer);
        this._root.add_child(this._folderLayer);
        this._root.add_child(this._contextLayer);
        this._root.connectObject('key-press-event', (_actor, event) => this._onRootKeyPress(event), this);
    }

    destroy() {
        global.stage.disconnectObject(this);
        this.close();
        this._timers.destroy();
        this._timers = null;
        this._destroyViews();
        this._dockUI.settings.disconnectObject(this);
        Main.overview.disconnectObject(this);
        Main.sessionMode.disconnectObject(this);
        this._root.disconnectObject(this);
        this._entry.clutter_text.disconnectObject(this);
        if (this.tooltip) {
            this.tooltip.destroy();
            this.tooltip = null;
        }
        if (this._blur) {
            this._blur.destroy();
            this._blur = null;
        }
        global.focus_manager.remove_group(this._box);
        this._box.disconnectObject(this);
        this._overlay.disconnectObject(this);
        this._overlay.destroy();
        this._overlay = null;
        this._box = null;
        this.data.destroy();
        this.data = null;
        resetMenuTreeCache();
        this._dockUI = null;
    }
}