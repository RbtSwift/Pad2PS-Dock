/*
 * Pad2PS Dock — camada de configurações.
 *
 * Um único lugar traduz as chaves do GSettings em valores já validados. Assim
 * nenhum módulo precisa lembrar o tipo de uma chave (foi exatamente esse tipo de
 * descuido que quebrou o relógio de 24h nas versões antigas).
 *
 * GPL-3.0-or-later.
 */

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

export const SCHEMA_ID = 'org.gnome.shell.extensions.pad2ps-dock';

/** org.gnome.desktop.interface guarda o formato de relógio do sistema. */
export const INTERFACE_SCHEMA_ID = 'org.gnome.desktop.interface';

/**
 * Caminho da pasta `schemas/` desta extensão.
 *
 * `import.meta.url` aponta para `<extensão>/src/core/settings.js`, então subir
 * três níveis chega na raiz da extensão — a mesma pasta onde o `install-local.sh`
 * deixa o `gschemas.compiled`.
 */
export function schemasDirectory() {
    try {
        const [here] = GLib.filename_from_uri(import.meta.url);
        const extensionRoot = GLib.path_get_dirname(GLib.path_get_dirname(GLib.path_get_dirname(here)));
        return GLib.build_filenamev([extensionRoot, 'schemas']);
    } catch (error) {
        console.warn(`[Pad2PS Dock] schemasDirectory: ${error.message}`);
        return null;
    }
}

/** Abre um schema compilado direto da pasta local da extensão. */
function fromLocalDirectory(schemaId) {
    const directory = schemasDirectory();
    if (!directory)
        return null;

    try {
        const source = Gio.SettingsSchemaSource.new_from_directory(
            directory,
            Gio.SettingsSchemaSource.get_default(),
            false
        );
        const schema = source?.lookup(schemaId, true);
        return schema ? new Gio.Settings({ settings_schema: schema }) : null;
    } catch (error) {
        console.warn(`[Pad2PS Dock] schema local '${schemaId}' em ${directory}: ${error.message}`);
        return null;
    }
}

/**
 * Resolve um schema na ordem que funciona em todos os contextos:
 *
 *  1. `Extension#getSettings()` / `ExtensionPreferences#getSettings()` — é o
 *     caminho oficial e o único que o GNOME Shell instala no `Gio` global;
 *  2. pasta `schemas/` da própria extensão (import.meta.url);
 *  3. schema do sistema.
 *
 * O passo 2 é o que faltava na 2.0.0: instanciar `new Gio.Settings({schema_id})`
 * sem instalar o schema abortava a extensão com "GSettings schema … not found".
 */
export function resolveSettings(provider, schemaId = SCHEMA_ID) {
    if (provider instanceof Gio.Settings)
        return provider;

    if (provider && typeof provider.getSettings === 'function') {
        try {
            const settings = provider.getSettings(schemaId);
            if (settings)
                return settings;
        } catch (error) {
            console.warn(`[Pad2PS Dock] getSettings('${schemaId}') indisponível: ${error.message}`);
        }
    }

    return fromLocalDirectory(schemaId) ?? new Gio.Settings({ schema_id: schemaId });
}

/** Settings de outro schema (org.gnome.desktop.interface e afins). */
export function systemSettings(schemaId) {
    try {
        return new Gio.Settings({ schema_id: schemaId });
    } catch (error) {
        const local = fromLocalDirectory(schemaId);
        if (local)
            return local;
        console.warn(`[Pad2PS Dock] schema '${schemaId}' indisponível: ${error.message}`);
        return null;
    }
}

/**
 * Todas as chaves controladas pelo usuário. A lista é explícita (o GJS deste
 * Shell não expõe `settings.props`), e o script de cobertura confere que ela
 * bate exatamente com o .gschema.xml.
 */
export const SETTINGS_KEYS = [
    'dock-mode',
    'icon-size',
    'icon-spacing',
    'dock-margin',
    'border-radius',
    'background-color',
    'background-opacity',
    'accent-color',
    'hover-zoom',
    'hover-zoom-factor',
    'indicator-style',
    'show-pinned-running-separator',
    'show-clock',
    'show-workspace-pill',
    'show-tray',
    'show-desktop-button',
    'show-apps-label',
    'launcher-icon-size',
    'app-menu-style',
    'app-menu-icon-size',
    'show-running-apps',
    'show-system-monitor',
    'monitor-interval',
    'show-battery',
    'show-keyboard-layout',
    'show-notifications',
    'show-trash',
    'show-power-button',
    'intellihide-mode',
    'search-recent-files',
    'search-settings',
    'search-web',
];

export const DOCK_MODES = ['fashion', 'efficient'];
export const INTELLIHIDE_MODES = ['always', 'intelligent', 'autohide'];
export const INDICATOR_STYLES = ['dot', 'dash', 'line', 'none'];
export const MENU_STYLES = ['launchpad', 'fullscreen', 'windows7'];

function pick(value, allowed, fallback) {
    return allowed.includes(value) ? value : fallback;
}

export class DockSettings {
    /**
     * @param {object|null} provider a instância de `Extension` (dock) ou de
     *   `ExtensionPreferences` (preferências). Também aceita um `Gio.Settings`
     *   já aberto, o que mantém os testes em gjs triviais.
     */
    constructor(provider = null) {
        this._settings = resolveSettings(provider, SCHEMA_ID);
        this._interface = systemSettings(INTERFACE_SCHEMA_ID);
    }

    /**
     * Reseta todas as chaves para os padrões na primeira execução de uma nova
     * versão. Sem isso, valores herdados da base antiga (a 1.x usava os mesmos
     * nomes de chave com outro significado) continuariam ditando o layout.
     */
    migrate(version) {
        if (this._settings.get_string('settings-version') === version)
            return;

        for (const key of SETTINGS_KEYS)
            this._settings.reset(key);

        this._settings.set_string('settings-version', version);
    }

    /** Objeto bruto, usado pelas preferências para bind e sinais `changed::`. */
    get gsettings() {
        return this._settings;
    }

    get interfaceSettings() {
        return this._interface;
    }

    /* ------------------------------------------------------------- dock */
    get mode() {
        return pick(this._settings.get_string('dock-mode'), DOCK_MODES, 'fashion');
    }

    get isEfficient() {
        return this.mode === 'efficient';
    }

    get iconSize() {
        return this._settings.get_int('icon-size');
    }

    get iconSpacing() {
        return this._settings.get_int('icon-spacing');
    }

    get margin() {
        return this._settings.get_int('dock-margin');
    }

    get borderRadius() {
        return this._settings.get_int('border-radius');
    }

    get backgroundColor() {
        return this._settings.get_string('background-color');
    }

    get backgroundOpacity() {
        return this._settings.get_int('background-opacity');
    }

    get accentColor() {
        return this._settings.get_string('accent-color');
    }

    get hoverZoom() {
        return this._settings.get_boolean('hover-zoom');
    }

    get hoverZoomFactor() {
        return this._settings.get_double('hover-zoom-factor');
    }

    get indicatorStyle() {
        return pick(this._settings.get_string('indicator-style'), INDICATOR_STYLES, 'dash');
    }

    get showPinnedRunningSeparator() {
        return this._settings.get_boolean('show-pinned-running-separator');
    }

    get showRunningApps() {
        return this._settings.get_boolean('show-running-apps');
    }

    /* ---------------------------------------------------------- módulos */
    get showClock() {
        return this._settings.get_boolean('show-clock');
    }

    get showWorkspacePill() {
        return this._settings.get_boolean('show-workspace-pill');
    }

    get showTray() {
        return this._settings.get_boolean('show-tray');
    }

    get showDesktopButton() {
        return this._settings.get_boolean('show-desktop-button');
    }

    /* ----------------------------------------------- monitor e indicadores */
    get showSystemMonitor() {
        return this._settings.get_boolean('show-system-monitor');
    }

    get monitorInterval() {
        return this._settings.get_int('monitor-interval');
    }

    get showBattery() {
        return this._settings.get_boolean('show-battery');
    }

    get showKeyboardLayout() {
        return this._settings.get_boolean('show-keyboard-layout');
    }

    get showNotifications() {
        return this._settings.get_boolean('show-notifications');
    }

    get showTrash() {
        return this._settings.get_boolean('show-trash');
    }

    get showPowerButton() {
        return this._settings.get_boolean('show-power-button');
    }

    get intellihideMode() {
        return pick(this._settings.get_string('intellihide-mode'), INTELLIHIDE_MODES, 'always');
    }

    /* --------------------------------------------------------------- busca */
    get searchRecentFiles() {
        return this._settings.get_boolean('search-recent-files');
    }

    get searchSettings() {
        return this._settings.get_boolean('search-settings');
    }

    get searchWeb() {
        return this._settings.get_boolean('search-web');
    }

    /* ---------------------------------------------------------- launcher */
    get showAppsLabel() {
        return this._settings.get_boolean('show-apps-label');
    }

    get launcherIconSize() {
        return this._settings.get_int('launcher-icon-size');
    }

    get menuStyle() {
        return pick(this._settings.get_string('app-menu-style'), MENU_STYLES, 'launchpad');
    }

    get menuIconSize() {
        return this._settings.get_int('app-menu-icon-size');
    }

    /* ------------------------------------------------------------ relógio */
    /** Formato efetivo do sistema: '24h' ou '12h'. */
    get clockFormat() {
        return this._interface?.get_string('clock-format') === '12h' ? '12h' : '24h';
    }

    /** Grava o formato no sistema, que é a fonte da verdade. */
    setClockFormat(format) {
        const value = format === '12h' ? '12h' : '24h';
        if (this._interface && this._interface.get_string('clock-format') !== value)
            this._interface.set_string('clock-format', value);
    }
}

/** Converte '#rrggbb' em componentes 0-255; devolve null se não for uma cor. */
export function hexToRgb(value) {
  if (typeof value !== 'string')
    return null;

  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value.trim());
  if (!match)
    return null;

  let hex = match[1];
  if (hex.length === 3)
    hex = hex.split('').map(char => char + char).join('');

  return [
    parseInt(hex.slice(0, 2), 16),
    parseInt(hex.slice(2, 4), 16),
    parseInt(hex.slice(4, 6), 16),
  ];
}

/** Devolve `rgba(...)` seguro para o CSS do St, com fallback na paleta Pad2PS. */
export function rgba(value, alpha, fallback = '#14141e') {
  const [r, g, b] = hexToRgb(value) ?? hexToRgb(fallback);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
