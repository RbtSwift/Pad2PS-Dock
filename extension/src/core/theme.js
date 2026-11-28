// Tema Deepin nativo: segue o esquema claro/escuro do sistema ou escolha manual.
// Nenhuma paleta customizada — apenas as cores originais do vidro DDE.

import St from 'gi://St';

import {systemSettings} from './settings.js';

const LIGHT_CLASS = 'pad2ps-light';
const DARK_CLASS = 'pad2ps-dark';

export class DeepinTheme {
    constructor(settings) {
        this._settings = settings;
        this._iface = systemSettings('org.gnome.desktop.interface');
        this._listeners = new Set();
        this._ids = [];

        this._ids.push(settings.connect('theme', () => this._emit()));
        if (this._iface)
            this._ids.push(this._iface.connect('changed::color-scheme', () => this._emit()));
    }

    get isDark() {
        const mode = this._settings.themeMode;
        if (mode === 'dark')
            return true;
        if (mode === 'light')
            return false;
        if (!this._iface)
            return false;
        const scheme = this._iface.get_string('color-scheme');
        return scheme === 'prefer-dark';
    }

    get styleClass() {
        return this.isDark ? DARK_CLASS : LIGHT_CLASS;
    }

    connect(callback) {
        this._listeners.add(callback);
        return callback;
    }

    disconnect(callback) {
        this._listeners.delete(callback);
    }

    _emit() {
        for (const callback of this._listeners) {
            try {
                callback(this);
            } catch (e) {
                logError(e, 'Pad2PS: falha ao aplicar o tema');
            }
        }
    }

    /** Aplica a classe clara/escura em qualquer ator St. */
    apply(actor) {
        if (!actor)
            return;
        actor.remove_style_class_name(LIGHT_CLASS);
        actor.remove_style_class_name(DARK_CLASS);
        actor.add_style_class_name(this.styleClass);
    }

    /** Reaplica em uma lista de atores (docks, popovers, launcher). */
    applyAll(actors) {
        for (const actor of actors) {
            try {
                this.apply(actor);
            } catch (e) {
                /* ator já destruído */
            }
        }
    }

    destroy() {
        for (const id of this._ids) {
            try {
                this._settings.settings.disconnect(id);
            } catch (e) {
                /* já desconectado */
            }
            if (this._iface) {
                try {
                    this._iface.disconnect(id);
                } catch (e) {
                    /* pertence ao schema principal */
                }
            }
        }
        this._ids = [];
        this._listeners.clear();
        this._iface = null;
    }
}

/** Efeito de vidro fosco (usado quando dock-blur está ativo). */
export function addBlurEffect(actor, radius = 24) {
    try {
        const effect = new St.BlurEffect({radius});
        actor.add_effect(effect);
        return effect;
    } catch (e) {
        // O Shell pode não expor BlurEffect em todas as builds.
        return null;
    }
}
