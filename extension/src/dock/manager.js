// Ciclo de vida da Pad2PS Dock 3.0.0: cria uma dock por monitor conforme a
// configuração, compartilha catálogo/tema/launcher e restaura o painel do
// GNOME no disable().

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {AppCatalog} from '../core/catalog.js';
import {DockSettings} from '../core/settings.js';
import {DeepinTheme} from '../core/theme.js';
import {Launcher} from '../launcher/launcher.js';

import {Dock} from './dock.js';
import {PowerOverlay} from './powerOverlay.js';

export class DockManager {
    constructor(extension) {
        this._settings = new DockSettings(extension);
        this._theme = new DeepinTheme(this._settings);
        this._catalog = new AppCatalog();
        this._powerOverlay = new PowerOverlay(this._theme);
        this._launcher = new Launcher({
            settings: this._settings,
            theme: this._theme,
            catalog: this._catalog,
            powerOverlay: this._powerOverlay,
        });

        this._docks = [];
        this._signals = [];
        this._layoutSignalId = 0;
        this._panelWasVisible = false;
        this._destroyed = false;
    }

    enable() {
        this._hidePanel();
        this._createDocks();
        this._connectSignals();
    }

    /* ---------------------------------------------------------- monitores */
    _monitorIndexes() {
        const monitors = Main.layoutManager.monitors;
        if (!monitors.length)
            return [0];
        if (this._settings.dockMonitors === 'all')
            return monitors.map((_, index) => index);
        const primary = Main.layoutManager.primaryIndex ?? 0;
        return [primary];
    }

    _createDocks() {
        this._destroyDocks();
        for (const index of this._monitorIndexes()) {
            const dock = new Dock({
                settings: this._settings,
                theme: this._theme,
                catalog: this._catalog,
                monitorIndex: index,
                launcher: this._launcher,
                powerOverlay: this._powerOverlay,
            });
            this._docks.push(dock);
        }
    }

    _destroyDocks() {
        for (const dock of this._docks) {
            try {
                dock.destroy();
            } catch (e) {
                logError(e, 'Pad2PS: falha ao destruir a dock');
            }
        }
        this._docks = [];
    }

    /* ------------------------------------------------------------ painel */
    _hidePanel() {
        if (!this._settings.hideGnomePanel)
            return;
        const panel = Main.layoutManager.panelBox;
        this._panelWasVisible = panel.visible;
        panel.hide();
    }

    _restorePanel() {
        const panel = Main.layoutManager.panelBox;
        if (panel)
            panel.show();
    }

    /* ----------------------------------------------------------- sinais */
    _connectSignals() {
        const rebuildKeys = [
            'show-system-monitor', 'show-clipboard', 'show-multitask',
            'show-keyboard-layout', 'show-battery', 'show-notifications',
            'show-trash', 'show-clock', 'show-power-button', 'show-desktop',
            'quick-toggles',
        ];
        for (const key of rebuildKeys) {
            this._signals.push(this._settings.connect(key, () => {
                for (const dock of this._docks)
                    dock.rebuild();
            }));
        }

        this._signals.push(this._settings.connect('dock-mode', () => {
            this._safeDocks(dock => dock.setMode());
        }));
        this._signals.push(this._settings.connect('dock-position', () => {
            this._safeDocks(dock => dock.setPosition());
        }));
        this._signals.push(this._settings.connect('dock-monitors', () => {
            this._createDocks();
        }));
        this._signals.push(this._settings.connect('hide-gnome-panel', () => {
            if (this._settings.hideGnomePanel)
                this._hidePanel();
            else
                this._restorePanel();
        }));

        this._layoutSignalId = Main.layoutManager.connect('monitors-changed', () => {
            this._destroyDocks();
            this._createDocks();
        });
    }

    _safeDocks(callback) {
        for (const dock of this._docks) {
            try {
                callback(dock);
            } catch (e) {
                logError(e, 'Pad2PS: falha ao atualizar a dock');
            }
        }
    }

    destroy() {
        if (this._destroyed)
            return;
        this._destroyed = true;
        for (const id of this._signals) {
            try {
                this._settings.settings.disconnect(id);
            } catch (e) {
                /* ignore */
            }
        }
        this._signals = [];
        if (this._layoutSignalId) {
            try {
                Main.layoutManager.disconnect(this._layoutSignalId);
            } catch (e) {
                /* ignore */
            }
            this._layoutSignalId = 0;
        }

        this._launcher?.destroy();
        this._launcher = null;
        this._powerOverlay?.destroy();
        this._powerOverlay = null;
        this._destroyDocks();
        this._restorePanel();
        this._theme?.destroy();
        this._theme = null;
        this._catalog = null;
        this._settings?.destroy();
        this._settings = null;
    }
}
