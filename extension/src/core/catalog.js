// Catálogo de aplicativos via GMenu (applications.menu) + Shell.AppSystem,
// com categorias originais do menu e lista de arquivos recentes.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GMenu from 'gi://GMenu';
import Shell from 'gi://Shell';

const RECENT_MAX = 24;

function humanizeMenuId(menuId) {
    const slug = String(menuId || '').split('.').pop().split('-').pop();
    if (!slug)
        return 'Outros';
    return slug.charAt(0).toUpperCase() + slug.slice(1);
}

function decodeEntities(text) {
    return text
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'");
}

export class AppCatalog {
    constructor() {
        this._appSystem = Shell.AppSystem.get_default();
        this._apps = [];
        this._categories = [];
        this._byId = new Map();
        this._loadedFromMenu = false;
        this.reload();
    }

    get apps() {
        return this._apps;
    }

    get categories() {
        return this._categories;
    }

    get loadedFromMenu() {
        return this._loadedFromMenu;
    }

    lookup(appId) {
        return this._byId.get(appId) ?? null;
    }

    reload() {
        this._apps = [];
        this._byId.clear();
        this._categories = [];

        if (this._loadFromMenu())
            this._loadedFromMenu = true;
        else
            this._loadFromAppInfo();
    }

    _entry(appInfo, category) {
        const id = appInfo.get_id();
        if (!id || this._byId.has(id))
            return;
        const app = this._appSystem.lookup_app(id);
        const entry = {
            id,
            name: app ? app.get_name() : appInfo.get_name(),
            description: appInfo.get_description() ?? '',
            keywords: (appInfo.get_keywords?.() ?? []).join(' '),
            icon: appInfo.get_icon(),
            app,
            category,
        };
        this._apps.push(entry);
        this._byId.set(id, entry);
    }

    _loadFromMenu() {
        let tree;
        try {
            tree = GMenu.Tree.new('applications.menu', GMenu.TreeFlags.SORT_DISPLAY_NAME);
            tree.load_sync();
        } catch (e) {
            log('Pad2PS: GMenu indisponível, usando Gio.AppInfo');
            return false;
        }

        const root = tree.get_root_directory();
        const buckets = new Map();

        const walk = (directory, category) => {
            const iter = directory.iter();
            let type = GMenu.TreeItemType.INVALID;
            while ((type = iter.next()) !== GMenu.TreeItemType.INVALID) {
                if (type === GMenu.TreeItemType.ENTRY) {
                    const entry = iter.get_entry();
                    const info = entry?.get_app_info?.() ?? entry?.get_app?.();
                    if (info)
                        this._entry(info, category);
                } else if (type === GMenu.TreeItemType.DIRECTORY) {
                    const sub = iter.get_directory();
                    if (!sub)
                        continue;
                    const label = sub.get_name?.() || humanizeMenuId(sub.get_menu_id());
                    walk(sub, label);
                }
            }
        };

        walk(root, 'Todos');

        for (const app of this._apps) {
            const list = buckets.get(app.category) ?? [];
            list.push(app);
            buckets.set(app.category, list);
        }
        this._categories = [...buckets.entries()]
            .map(([name, apps]) => ({name, apps}))
            .sort((a, b) => {
                if (a.name === 'Todos')
                    return -1;
                if (b.name === 'Todos')
                    return 1;
                return a.name.localeCompare(b.name);
            });

        this._apps.sort((a, b) => a.name.localeCompare(b.name));
        return this._apps.length > 0;
    }

    _loadFromAppInfo() {
        for (const info of Gio.AppInfo.get_all()) {
            if (!info.should_show())
                continue;
            this._entry(info, 'Todos');
        }
        this._apps.sort((a, b) => a.name.localeCompare(b.name));
        this._categories = [{name: 'Todos', apps: this._apps}];
    }

    /** Filtro por nome, descrição, palavras-chave e id. */
    find(query) {
        const needle = query.trim().toLowerCase();
        if (!needle)
            return this._apps;
        const terms = needle.split(/\s+/);
        return this._apps.filter(app => {
            const haystack = `${app.name} ${app.description} ${app.keywords} ${app.id}`.toLowerCase();
            return terms.every(term => haystack.includes(term));
        });
    }
}

/** Arquivos recentes do XBEL (~/.local/share/recently-used.xbel). */
export function readRecentFiles(callback) {
    const path = GLib.build_filenamev([GLib.get_user_data_dir(), 'recently-used.xbel']);
    const file = Gio.File.new_for_path(path);

    file.load_contents_async(null, (source, result) => {
        let entries = [];
        try {
            const [, contents] = source.load_contents_finish(result);
            const text = new TextDecoder('utf-8').decode(contents);
            const regex = /<bookmark href="([^"]+)"([^>]*)>/g;
            let match;
            while ((match = regex.exec(text)) !== null && entries.length < RECENT_MAX) {
                const uri = decodeEntities(match[1]);
                if (!uri.startsWith('file://'))
                    continue;
                const modified = /modified="([^"]+)"/.exec(match[2]);
                entries.push({
                    uri,
                    name: decodeURIComponent(uri.split('/').pop() || uri),
                    modified: modified ? modified[1] : '',
                });
            }
        } catch (e) {
            // Sem histórico recente ou arquivo ilegível: segue vazio.
        }
        callback(entries);
    });
}

export function parentUri(uri) {
    const index = uri.lastIndexOf('/');
    return index > 7 ? uri.slice(0, index) : uri;
}
