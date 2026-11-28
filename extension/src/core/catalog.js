/*
 * Pad2PS Dock — catálogo de aplicativos e categorias.
 *
 * As categorias vêm do `applications.menu` de verdade (gi://GMenu), como no
 * dde-launchpad. Se o GMenu não estiver disponível na máquina, montamos as
 * categorias a partir de `X-GNOME-Categories`/`Categories` dos .desktop, para a
 * interface nunca aparecer vazia.
 *
 * GPL-3.0-or-later.
 */

import Gio from 'gi://Gio';
import GMenu from 'gi://GMenu';
import Shell from 'gi://Shell';

const ITEM_ENTRY = GMenu.TreeItemType?.ENTRY ?? 0;
const ITEM_DIRECTORY = GMenu.TreeItemType?.DIRECTORY ?? 1;
const ITEM_INVALID = GMenu.TreeItemType?.INVALID ?? -1;

/** Nomes amigáveis para o modo de emergência (sem GMenu). */
const CATEGORY_FALLBACK_NAMES = {
    AudioVideo: 'Som e vídeo',
    Audio: 'Som',
    Video: 'Vídeo',
    Development: 'Desenvolvimento',
    Education: 'Educação',
    Game: 'Jogos',
    Graphics: 'Gráficos',
    Network: 'Internet',
    Office: 'Escritório',
    Science: 'Ciência',
    System: 'Sistema',
    Settings: 'Configurações',
    Utility: 'Utilitários',
};

/** Remove acentos e caixa para buscas tolerantes ("video" acha "Vídeo"). */
export function fold(text) {
    return String(text ?? '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();
}

function appName(app) {
    try {
        return app.get_name() ?? '';
    } catch {
        return '';
    }
}

export class AppCatalog {
    constructor() {
        this._apps = null;
        this._categories = null;
    }

    invalidate() {
        this._apps = null;
        this._categories = null;
    }

    /** Aplicativos instalados e visíveis, em ordem alfabética. */
    get apps() {
        if (this._apps)
            return this._apps;

        const seen = new Set();
        const result = [];
        for (const app of this._installed()) {
            const id = app.get_id();
            if (!id || seen.has(id))
                continue;
            seen.add(id);
            result.push(app);
        }

        result.sort((a, b) => appName(a).localeCompare(appName(b), 'pt_BR', { sensitivity: 'base' }));
        this._apps = result;
        return result;
    }

    _installed() {
        const system = Shell.AppSystem.get_default();
        try {
            const apps = system.get_installed();
            if (apps?.length)
                return apps.filter(app => this._isVisible(app));
        } catch (error) {
            console.warn(`[Pad2PS Dock] get_installed falhou: ${error.message}`);
        }

        const fallback = [];
        for (const info of Gio.AppInfo.get_all()) {
            if (!info.should_show())
                continue;
            const app = system.lookup_app(info.get_id());
            if (app && this._isVisible(app))
                fallback.push(app);
        }
        return fallback;
    }

    _isVisible(app) {
        try {
            if (app.is_window_backed())
                return false;
            const info = app.get_app_info();
            return info ? info.should_show() : true;
        } catch {
            return false;
        }
    }

    lookup(id) {
        return Shell.AppSystem.get_default().lookup_app(id);
    }

    /** Busca por nome, palavras-chave e executável. */
    search(text) {
        const query = fold(text);
        if (!query)
            return this.apps;

        return this.apps.filter(app => {
            if (fold(appName(app)).includes(query))
                return true;

            try {
                const info = app.get_app_info();
                const keywords = info?.get_keywords?.() ?? [];
                if (keywords.some(keyword => fold(keyword).includes(query)))
                    return true;

                const executable = info?.get_executable?.() ?? '';
                return fold(executable).includes(query);
            } catch {
                return false;
            }
        });
    }

    /**
     * Categorias reais: [{ name, apps }].
     * Sempre devolve uma lista nova; cacheada até `invalidate()`.
     */
    get categories() {
        if (this._categories)
            return this._categories;

        this._categories = this._fromGMenu() ?? this._fromDesktopFiles();
        this._categories = this._categories
            .filter(category => category.apps.length > 0)
            .sort((a, b) => a.name.localeCompare(b.name, 'pt_BR', { sensitivity: 'base' }));
        return this._categories;
    }

    _fromGMenu() {
        let tree;
        try {
            tree = GMenu.Tree.new('applications.menu', 0);
            tree.load_sync();
        } catch (error) {
            console.warn(`[Pad2PS Dock] GMenu indisponível: ${error.message}`);
            return null;
        }

        const known = new Map(this.apps.map(app => [app.get_id(), app]));
        const categories = [];

        let root;
        try {
            root = tree.get_root_directory();
        } catch {
            return null;
        }

        let guard = 0;
        const iter = root.iter();
        let type;
        while ((type = iter.next()) !== ITEM_INVALID && guard++ < 256) {
            if (type !== ITEM_DIRECTORY)
                continue;

            let directory;
            try {
                directory = iter.get_directory();
            } catch {
                continue;
            }

            const apps = [];
            const seen = new Set();
            const walk = dir => {
                let inner = 0;
                const sub = dir.iter();
                let subType;
                while ((subType = sub.next()) !== ITEM_INVALID && inner++ < 1024) {
                    if (subType === ITEM_ENTRY) {
                        let id;
                        try {
                            id = sub.get_entry().get_desktop_file_id();
                        } catch {
                            continue;
                        }
                        const app = known.get(id);
                        if (app && !seen.has(id)) {
                            seen.add(id);
                            apps.push(app);
                        }
                    } else if (subType === ITEM_DIRECTORY) {
                        try {
                            walk(sub.get_directory());
                        } catch {
                            /* diretório ilegível */
                        }
                    }
                }
            };
            walk(directory);

            let name = '';
            try {
                name = directory.get_name() ?? '';
            } catch {
                name = '';
            }
            if (name && apps.length)
                categories.push({ name, apps });
        }

        return categories.length ? categories : null;
    }

    _fromDesktopFiles() {
        const groups = new Map();
        for (const app of this.apps) {
            let main = 'Outros';
            try {
                const raw = app.get_app_info()?.get_categories?.() ?? '';
                const first = raw.split(';').find(Boolean);
                if (first)
                    main = CATEGORY_FALLBACK_NAMES[first] ?? first;
            } catch {
                /* sem categorias */
            }
            if (!groups.has(main))
                groups.set(main, []);
            groups.get(main).push(app);
        }
        return [...groups].map(([name, apps]) => ({ name, apps }));
    }

    /** Apps em uma categoria pelo nome; lista vazia se não existir. */
    appsInCategory(name) {
        return this.categories.find(category => category.name === name)?.apps ?? [];
    }
}
