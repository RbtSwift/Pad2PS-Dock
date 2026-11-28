// Pad2PS Dock 3.0.0 — Deepin Edition
// Extensão do GNOME Shell 45–51 (Fedora 45 / Wayland).

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

import {DockManager} from './src/dock/manager.js';

export default class Pad2PSDockExtension extends Extension {
    enable() {
        this._manager = new DockManager(this);
        this._manager.enable();
    }

    disable() {
        this._manager?.destroy();
        this._manager = null;
    }
}
