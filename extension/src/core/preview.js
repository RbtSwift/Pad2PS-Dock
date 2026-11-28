// Pré-visualização rápida inspirada no dde-file-manager: miniatura de imagem,
// trecho de texto, metadados e botões Abrir / Abrir Pasta.

import Gio from 'gi://Gio';
import GObject from 'gi://GObject';
import GLib from 'gi://GLib';
import St from 'gi://St';
import Clutter from 'gi://Clutter';

import {openUri} from './actions.js';
import {parentUri} from './catalog.js';

const TEXT_MAX_BYTES = 128 * 1024;
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml'];

function formatBytes(bytes) {
    if (bytes >= 1024 * 1024 * 1024)
        return `${(bytes / (1024 ** 3)).toFixed(1)} GB`;
    if (bytes >= 1024 * 1024)
        return `${(bytes / (1024 ** 2)).toFixed(1)} MB`;
    if (bytes >= 1024)
        return `${Math.round(bytes / 1024)} KB`;
    return `${bytes} B`;
}

function formatDate(timeval) {
    try {
        const date = GLib.DateTime.new_from_unix_local(timeval);
        return date.format('%d/%m/%Y %H:%M');
    } catch (e) {
        return '';
    }
}

export const QuickLook = GObject.registerClass(class QuickLook extends St.BoxLayout {
    constructor() {
        super({
            orientation: Clutter.Orientation.VERTICAL,
            style_class: 'pad2ps-quicklook',
            x_expand: true,
        });
        this._uri = '';
        this._cancellable = null;

        this._preview = new St.Bin({
            style_class: 'pad2ps-quicklook-preview',
            x_expand: true,
            y_expand: true,
        });
        this.add_child(this._preview);

        this._title = new St.Label({style_class: 'pad2ps-quicklook-title'});
        this._meta = new St.Label({style_class: 'pad2ps-quicklook-meta'});
        this._excerpt = new St.Label({
            style_class: 'pad2ps-quicklook-excerpt',
            y_expand: true,
        });
        this._excerpt.clutter_text.line_wrap = true;
        this._excerpt.clutter_text.ellipsize = 3; // END
        this.add_child(this._title);
        this.add_child(this._meta);
        this.add_child(this._excerpt);

        this._actions = new St.BoxLayout({
            orientation: Clutter.Orientation.HORIZONTAL,
            style_class: 'pad2ps-quicklook-actions',
        });
        this._openButton = new St.Button({
            label: 'Abrir',
            style_class: 'pad2ps-quicklook-button',
            can_focus: true,
        });
        this._openButton.connect('clicked', () => this._open());
        this._folderButton = new St.Button({
            label: 'Abrir Pasta',
            style_class: 'pad2ps-quicklook-button',
            can_focus: true,
        });
        this._folderButton.connect('clicked', () => {
            if (this._uri)
                openUri(parentUri(this._uri));
        });
        this._actions.add_child(this._openButton);
        this._actions.add_child(this._folderButton);
        this.add_child(this._actions);
    }

    _open() {
        if (this._uri)
            openUri(this._uri);
    }

    clear() {
        this._uri = '';
        if (this._cancellable) {
            this._cancellable.cancel();
            this._cancellable = null;
        }
        this._preview.set_child(null);
        this._title.text = '';
        this._meta.text = '';
        this._excerpt.text = '';
    }

    showFile(uri) {
        this.clear();
        this._uri = uri;
        this._cancellable = new Gio.Cancellable();
        const file = Gio.File.new_for_uri(uri);
        this._title.text = decodeURIComponent(file.get_basename() ?? '');

        file.query_info_async(
            'standard::size,standard::content-type,standard::type,time::modified,standard::display-name',
            Gio.FileQueryInfoFlags.NONE, GLib.PRIORITY_DEFAULT, this._cancellable,
            (source, result) => {
                try {
                    const info = source.query_info_finish(result);
                    this._renderInfo(file, info);
                } catch (e) {
                    this._meta.text = 'Arquivo indisponível';
                }
            });
    }

    _renderInfo(file, info) {
        const size = info.get_size();
        const contentType = info.get_content_type() ?? '';
        const modified = info.get_attribute_uint64('time::modified');
        const kind = info.get_file_type() === Gio.FileType.DIRECTORY ? 'Pasta' : contentType;
        this._meta.text = `${kind} · ${formatBytes(size)} · ${formatDate(modified)}`;

        if (IMAGE_TYPES.includes(contentType))
            this._renderImage(file);
        else if (contentType.startsWith('text/') || contentType === 'application/json')
            this._renderText(file, size);
        else
            this._renderIcon(info);
    }

    _renderImage(file) {
        try {
            const cache = St.TextureCache.get_default();
            const texture = cache.load_uri_async(
                file.get_uri(), 320, 200);
            if (texture) {
                texture.set_style?.('border-radius: 8px;');
                this._preview.set_child(texture);
                return;
            }
        } catch (e) {
            /* cai para o ícone */
        }
        this._renderIcon(null);
    }

    _renderIcon(info) {
        let gicon = null;
        if (info) {
            try {
                gicon = info.get_icon();
            } catch (e) {
                gicon = null;
            }
        }
        const icon = new St.Icon({
            icon_size: 96,
            style_class: 'pad2ps-quicklook-icon',
        });
        if (gicon)
            icon.gicon = gicon;
        else
            icon.icon_name = 'text-x-generic-symbolic';
        this._preview.set_child(icon);
    }

    _renderText(file, size) {
        if (size > TEXT_MAX_BYTES) {
            this._excerpt.text = 'Arquivo grande — abra para visualizar o conteúdo.';
            return;
        }
        file.load_contents_async(this._cancellable, (source, result) => {
            try {
                const [, contents] = source.load_contents_finish(result);
                let text = new TextDecoder('utf-8').decode(contents.slice(0, 4096));
                text = text.split('\n').slice(0, 12).join('\n');
                this._excerpt.text = text;
            } catch (e) {
                this._excerpt.text = '';
            }
        });
    }

    destroy() {
        if (this._cancellable) {
            this._cancellable.cancel();
            this._cancellable = null;
        }
        super.destroy();
    }
});
