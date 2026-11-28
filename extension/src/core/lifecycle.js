/*
 * Pad2PS Dock — higiene de ciclo de vida.
 *
 * Tudo o que a extensão conecta (sinais, timeouts, atores) passa por aqui, de
 * modo que `disable()` nunca deixa callbacks apontando para objetos mortos.
 *
 * GPL-3.0-or-later.
 */

import GLib from 'gi://GLib';

export class CleanupBag {
    constructor() {
        this._signals = [];
        this._sources = [];
        this._actors = [];
        this._destroyed = false;
    }

    /** Conecta um sinal e guarda o handler para desconectar depois. */
    signal(object, signalName, handler) {
        if (!object || this._destroyed)
            return 0;

        const id = object.connect(signalName, handler);
        this._signals.push({ object, id });
        return id;
    }

    /** Registra um GSource já criado (ex.: vindo de outro módulo). */
    source(id) {
        if (id)
            this._sources.push(id);
        return id;
    }

    /** GLib.timeout_add com remoção automática ao disparar. */
    timeout(ms, handler) {
        const id = GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
            this._forget(id);
            return handler();
        });
        this._sources.push(id);
        return id;
    }

    /** Timeout repetido; o handler devolve SOURCE_CONTINUE para continuar. */
    interval(ms, handler) {
        const id = GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
            const keep = handler();
            if (keep === GLib.SOURCE_REMOVE)
                this._forget(id);
            return keep;
        });
        this._sources.push(id);
        return id;
    }

    idle(handler) {
        const id = GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
            this._forget(id);
            return handler();
        });
        this._sources.push(id);
        return id;
    }

    removeSource(id) {
        if (!id)
            return;
        this._forget(id);
        try {
            GLib.source_remove(id);
        } catch {
            /* já removido */
        }
    }

    /** Guarda um ator para destruir no fim. */
    actor(actor) {
        if (actor)
            this._actors.push(actor);
        return actor;
    }

    _forget(id) {
        const index = this._sources.indexOf(id);
        if (index >= 0)
            this._sources.splice(index, 1);
    }

    destroy() {
        if (this._destroyed)
            return;
        this._destroyed = true;

        for (const { object, id } of this._signals) {
            try {
                object.disconnect(id);
            } catch {
                /* objeto já destruído */
            }
        }
        this._signals = [];

        for (const id of this._sources) {
            try {
                GLib.source_remove(id);
            } catch {
                /* fonte já removida */
            }
        }
        this._sources = [];

        for (const actor of this._actors) {
            try {
                actor.destroy();
            } catch {
                /* ator já destruído */
            }
        }
        this._actors = [];
    }
}
