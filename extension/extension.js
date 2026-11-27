import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js';

import { Dock } from './lib/dock.js';

export default class Pad2PSDockExtension extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._dock = new Dock(this, this._settings);
        this._dock.enable();
    }

    disable() {
        this._dock?.destroy();
        this._dock = null;
        this._settings = null;
    }
}
