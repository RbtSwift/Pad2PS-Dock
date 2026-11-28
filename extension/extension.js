/*
 * Pad2PS Dock — ponto de entrada da extensão.
 *
 * Reconstruída do zero sobre uma arquitetura inspirada no DDE (Deepin):
 * dde-dock para a dock, dde-launchpad/dde-launcher para o menu de aplicativos.
 *
 * GPL-3.0-or-later.
 */

import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js';

import { AppCatalog } from './src/core/catalog.js';
import { CleanupBag } from './src/core/lifecycle.js';
import { DockSettings } from './src/core/settings.js';
import { Dock } from './src/dock/dock.js';

export default class Pad2PSDockExtension extends Extension {
    enable() {
        this._bag = new CleanupBag();
        this._settings = new DockSettings(this);
        this._settings.migrate(this.metadata['version-name']);
        this._catalog = new AppCatalog();

        this._dock = new Dock({
            settings: this._settings,
            catalog: this._catalog,
            bag: this._bag,
            path: this.path,
            openPreferences: () => this.openPreferences(),
        });
        this._dock.enable();
    }

    disable() {
        this._dock?.destroy();
        this._dock = null;

        this._bag?.destroy();
        this._bag = null;

        this._catalog = null;
        this._settings = null;
    }
}
