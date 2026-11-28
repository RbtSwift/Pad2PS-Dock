/*
 * Pad2PS Dock — item de aplicativo da dock.
 *
 * Um item é uma coluna [ícone, indicador]. O slot cresce com o zoom (setHover)
 * e o ícone é escalado a partir da base, então nenhum vizinho é cortado e a
 * dock inteira sobe um pouco, como no dde-dock.
 *
 * GPL-3.0-or-later.
 */

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as AppFavorites from 'resource:///org/gnome/shell/ui/appFavorites.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

const HOVER_DURATION = 130;
const INDICATOR_HEIGHT = 8;

export class DockItem {
    /**
     * @param {Shell.App} app aplicativo representado
     * @param {object} settings DockSettings
     * @param {object} handlers { onHover, onLeave, onActivate }
     */
    constructor(app, settings, handlers = {}) {
        this._app = app;
        this._settings = settings;
        this._handlers = handlers;
        this._menu = null;
        this._menuDestroyId = 0;
        this._running = false;
        this._focused = false;

        this._size = Math.max(24, settings.iconSize);
        this._ratio = 1;

        this.actor = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            style_class: 'pad2ps-dock-item',
            reactive: true,
            track_hover: true,
            width: this._size,
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.END,
        });

        this._iconSlot = new St.Widget({
            layout_manager: new Clutter.BinLayout(),
            width: this._size,
            height: this._size,
        });

        this._icon = this._createIcon(this._size);
        this._icon.set_x_align(Clutter.ActorAlign.CENTER);
        this._icon.set_y_align(Clutter.ActorAlign.END);
        this._icon.set_pivot_point(0.5, 1.0);
        this._iconSlot.add_child(this._icon);

        this._indicator = new St.Widget({
            style_class: 'pad2ps-dock-indicator',
            width: 0,
            height: 3,
            x_align: Clutter.ActorAlign.CENTER,
        });

        const indicatorSlot = new St.Widget({
            layout_manager: new Clutter.BinLayout(),
            height: INDICATOR_HEIGHT,
            width: this._size,
        });
        indicatorSlot.add_child(this._indicator);
        this._indicatorSlot = indicatorSlot;

        this.actor.add_child(this._iconSlot);
        this.actor.add_child(this._indicatorSlot);

        this.actor.connect('enter-event', () => {
            this._handlers.onHover?.(this);
            return Clutter.EVENT_PROPAGATE;
        });
        this.actor.connect('leave-event', () => {
            this._handlers.onLeave?.(this);
            return Clutter.EVENT_PROPAGATE;
        });
        this.actor.connect('button-press-event', (actor, event) => this._onButtonPress(event));

        this.updateState(false, false);
    }

    get app() {
        return this._app;
    }

    _createIcon(size) {
        try {
            const icon = this._app.create_icon_texture(size);
            if (icon)
                return icon;
        } catch (error) {
            console.warn(`[Pad2PS Dock] ícone de ${this._app.get_id()}: ${error.message}`);
        }
        return new St.Icon({ icon_name: 'application-x-executable', icon_size: size });
    }

    /* ------------------------------------------------------------ zoom */

    /** Aplica o fator de ampliação (1 = repouso). */
    setHover(ratio, animate = true) {
        const target = Math.max(1, ratio);
        if (Math.abs(target - this._ratio) < 0.001 && animate)
            return;

        this._ratio = target;
        const slot = Math.round(this._size * target);
        const mode = Clutter.AnimationMode.EASE_OUT_QUAD;
        const duration = animate ? HOVER_DURATION : 0;

        if (!animate) {
            this.actor.set_width(slot);
            this._iconSlot.set_width(slot);
            this._iconSlot.set_height(slot);
            this._icon.set_scale(target, target);
            return;
        }

        this.actor.ease({ width: slot, duration, mode });
        this._iconSlot.ease({ width: slot, height: slot, duration, mode });
        this._icon.ease({ scale_x: target, scale_y: target, duration, mode });
    }

    /* ------------------------------------------------------- estado */

    /** Atualiza o indicador de janela aberta. */
    updateState(running, focused) {
        this._running = running;
        this._focused = focused;

        const accent = this._settings.accentColor;
        let width = 0;
        let height = 0;
        let radius = 0;

        switch (this._settings.indicatorStyle) {
        case 'dot':
            width = 6;
            height = 6;
            radius = 3;
            break;
        case 'line':
            width = 2;
            height = 12;
            radius = 1;
            break;
        case 'dash':
            width = Math.max(14, Math.round(this._size * 0.38));
            height = 3;
            radius = 2;
            break;
        default:
            width = 0;
            height = 0;
        }

        this._indicator.set_style(`background-color: ${accent}; border-radius: ${radius}px;`);
        this._indicator.set_width(running ? width : 0);
        this._indicator.set_height(running ? height : 0);
        this._indicator.set_opacity(!running ? 0 : focused ? 255 : 170);
    }

    /** Sincroniza o slot do indicador com um novo tamanho de ícone. */
    setIconSize(size) {
        this._size = Math.max(24, size);
        this.actor.set_width(Math.round(this._size * this._ratio));
        this._iconSlot.set_width(Math.round(this._size * this._ratio));
        this._iconSlot.set_height(Math.round(this._size * this._ratio));
        this._indicatorSlot.set_width(this._size);
        this._icon.set_size(this._size, this._size);
    }

    refreshIndicator() {
        this.updateState(this._running, this._focused);
    }

    /* --------------------------------------------------------- mouse */

    _onButtonPress(event) {
        const button = event.get_button();

        if (button === 1) {
            this._activate();
            return Clutter.EVENT_STOP;
        }
        if (button === 2) {
            this._openNewWindow();
            return Clutter.EVENT_STOP;
        }
        if (button === 3) {
            this._openMenu();
            return Clutter.EVENT_STOP;
        }
        return Clutter.EVENT_PROPAGATE;
    }

    _activate() {
        this._handlers.onActivate?.(this);
        try {
            this._app.activate();
        } catch (error) {
            console.warn(`[Pad2PS Dock] ativar ${this._app.get_id()}: ${error.message}`);
        }
    }

    _openNewWindow() {
        try {
            this._app.open_new_window(-1);
        } catch (error) {
            console.warn(`[Pad2PS Dock] nova janela: ${error.message}`);
        }
    }

    _windowCount() {
        try {
            return this._app.get_windows().filter(window => !window.is_skip_taskbar()).length;
        } catch {
            return 0;
        }
    }

    _openMenu() {
        if (this._menu) {
            this._menu.destroy();
            this._menu = null;
        }

        const menu = new PopupMenu.PopupMenu(this.actor, 0.5, St.Side.NONE);
        menu.box.add_style_class_name('pad2ps-menu-box');
        menu.actor.add_style_class_name('pad2ps-menu-actor');
        this._menu = menu;

        const title = new PopupMenu.PopupMenuItem(this._app.get_name(), { reactive: false, can_focus: false });
        title.add_style_class_name('pad2ps-menu-title');
        menu.addMenuItem(title);
        menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());

        menu.addAction('Nova janela', () => this._openNewWindow());

        const count = this._windowCount();
        if (count > 0) {
            menu.addAction(count === 1 ? 'Fechar janela' : `Fechar ${count} janelas`, () => {
                for (const window of this._app.get_windows()) {
                    if (!window.is_skip_taskbar())
                        window.delete(global.get_current_time());
                }
            });
        }

        menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());

        const favorites = AppFavorites.getAppFavorites();
        const id = this._app.get_id();
        const pinned = favorites.isFavorite(id);
        menu.addAction(pinned ? 'Remover dos favoritos' : 'Fixar na dock', () => {
            if (pinned)
                favorites.removeFavorite(id);
            else
                favorites.addFavorite(id);
        });

        menu.connect('open-state-changed', (actor, isOpen) => {
            if (isOpen)
                return;
            this._menu = null;
            this._menuDestroyId = GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
                this._menuDestroyId = 0;
                menu.destroy();
                return GLib.SOURCE_REMOVE;
            });
        });

        menu.open();
    }

    destroy() {
        if (this._menuDestroyId) {
            GLib.source_remove(this._menuDestroyId);
            this._menuDestroyId = 0;
        }
        this._menu?.destroy();
        this._menu = null;
        this.actor.destroy();
    }
}
