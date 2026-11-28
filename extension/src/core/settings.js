// Pad2PS Dock 3.0.0 — Deepin Edition
// Resolução de schema + acesso tipado a todas as chaves do GSettings.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

export const SCHEMA_ID = 'org.gnome.shell.extensions.pad2ps-dock';

export const DOCK_MODES = ['fashion', 'efficient'];
export const DOCK_POSITIONS = ['bottom', 'top', 'left', 'right'];
export const MONITOR_MODES = ['primary', 'all'];
export const HIDE_MODES = ['always', 'intellihide', 'autohide'];
export const LAUNCHER_MODES = ['fullscreen', 'windowed'];
export const THEMES = ['auto', 'light', 'dark'];

// Proporções originais do DDE (dde-dock / dde-launcher / dde-launchpad).
export const DDE = Object.freeze({
    // dde-dock: barra Efficient contínua de 40px.
    effectiveHeight: 40,
    // dde-dock: cápsula Fashion com 54px de altura e 12px de padding lateral.
    fashionThickness: 54,
    fashionRadius: 18,
    fashionPadding: 12,
    fashionMargin: 10,
    itemSpacing: 8,
    separatorMargin: 6,
    traySpacing: 10,
    iconSizeMin: 16,
    iconSizeMax: 64,
    // dde-launchpad: card 640×500, grade 5×3 com ícones de 48px.
    windowedWidth: 640,
    windowedHeight: 500,
    windowedColumns: 5,
    windowedRows: 3,
    windowedIconSize: 48,
    // dde-launcher: DEFAULT_COLUMNS = 7, quatro linhas visíveis por página.
    launcherRows: 4,
    // Cores nativas do vidro Deepin (sem paleta customizada).
    glassLight: 'rgba(242, 244, 248, 0.78)',
    glassDark: 'rgba(30, 33, 40, 0.78)',
    glassBorder: 'rgba(255, 255, 255, 0.30)',
    accent: '#0081ff',
    danger: '#e64545',
});

function schemasDirectory() {
    try {
        const [file] = GLib.filename_from_uri(import.meta.url);
        return GLib.build_filenamev([GLib.path_get_dirname(file), '..', 'schemas']);
    } catch (e) {
        return null;
    }
}

function localSource() {
    const dir = schemasDirectory();
    if (!dir)
        return null;
    try {
        return Gio.SettingsSchemaSource.new_from_directory(
            dir, Gio.SettingsSchemaSource.get_default(), false);
    } catch (e) {
        logError(e, 'Pad2PS: não foi possível ler o schema local');
        return null;
    }
}

function settingsFromSource(source, schemaId) {
    if (!source)
        return null;
    try {
        const schema = source.lookup(schemaId, true);
        return schema ? new Gio.Settings({settings_schema: schema}) : null;
    } catch (e) {
        logError(e, `Pad2PS: schema ${schemaId} indisponível`);
        return null;
    }
}

/**
 * Usa o getSettings() nativo do Extension/ExtensionPreferences e só cai para
 * o diretório schemas/ local quando o schema não está instalado no sistema.
 */
export function resolveSettings(provider, schemaId = SCHEMA_ID) {
    try {
        if (provider && typeof provider.getSettings === 'function')
            return provider.getSettings();
    } catch (e) {
        logError(e, 'Pad2PS: getSettings() nativo falhou, usando schema local');
    }
    return settingsFromSource(localSource(), schemaId)
        ?? settingsFromSource(Gio.SettingsSchemaSource.get_default(), schemaId)
        ?? new Gio.Settings({schema_id: schemaId});
}

/** Configurações de outros schemas do sistema (interface, sessão). */
export function systemSettings(schemaId) {
    try {
        return new Gio.Settings({schema_id: schemaId});
    } catch (e) {
        return null;
    }
}

export class DockSettings {
    constructor(provider) {
        this._settings = resolveSettings(provider);
        this._iface = systemSettings('org.gnome.desktop.interface');
        this._signalIds = [];
    }

    get settings() {
        return this._settings;
    }

    /* ------------------------------------------------------------- dock */
    get dockMode() {
        return this._settings.get_string('dock-mode');
    }

    set dockMode(value) {
        this._settings.set_string('dock-mode', value);
    }

    get dockPosition() {
        return this._settings.get_string('dock-position');
    }

    get dockMonitors() {
        return this._settings.get_string('dock-monitors');
    }

    get dockHideMode() {
        return this._settings.get_string('dock-hide-mode');
    }

    get dockIconSize() {
        return this._settings.get_int('dock-icon-size');
    }

    get hideGnomePanel() {
        return this._settings.get_boolean('hide-gnome-panel');
    }

    /* --------------------------------------------------------- launcher */
    get launcherMode() {
        return this._settings.get_string('launcher-mode');
    }

    get launcherColumns() {
        return this._settings.get_int('launcher-columns');
    }

    get launcherIconSize() {
        return this._settings.get_int('launcher-icon-size');
    }

    get searchEnabled() {
        return this._settings.get_boolean('search-enabled');
    }

    get searchRecentFiles() {
        return this._settings.get_boolean('search-recent-files');
    }

    get searchSettings() {
        return this._settings.get_boolean('search-settings');
    }

    get searchWeb() {
        return this._settings.get_boolean('search-web');
    }

    get previewEnabled() {
        return this._settings.get_boolean('preview-enabled');
    }

    /* ------------------------------------------------------- appearance */
    get themeMode() {
        return this._settings.get_string('theme');
    }

    get dockOpacity() {
        return this._settings.get_double('dock-opacity');
    }

    get dockBlur() {
        return this._settings.get_boolean('dock-blur');
    }

    /* ---------------------------------------------------------- plugins */
    get pinnedApps() {
        return this._settings.get_strv('pinned-apps');
    }

    set pinnedApps(value) {
        this._settings.set_strv('pinned-apps', value);
    }

    setPinnedApps(value) {
        this._settings.set_strv('pinned-apps', value);
    }

    togglePinned(appId) {
        const pinned = this._settings.get_strv('pinned-apps');
        const next = pinned.includes(appId)
            ? pinned.filter(id => id !== appId)
            : [...pinned, appId];
        this._settings.set_strv('pinned-apps', next);
    }

    get showSystemMonitor() {
        return this._settings.get_boolean('show-system-monitor');
    }

    get monitorInterval() {
        return this._settings.get_int('monitor-interval');
    }

    get showClipboard() {
        return this._settings.get_boolean('show-clipboard');
    }

    get showMultitask() {
        return this._settings.get_boolean('show-multitask');
    }

    get showKeyboardLayout() {
        return this._settings.get_boolean('show-keyboard-layout');
    }

    get showBattery() {
        return this._settings.get_boolean('show-battery');
    }

    get showNotifications() {
        return this._settings.get_boolean('show-notifications');
    }

    get showTrash() {
        return this._settings.get_boolean('show-trash');
    }

    get showClock() {
        return this._settings.get_boolean('show-clock');
    }

    get showPowerButton() {
        return this._settings.get_boolean('show-power-button');
    }

    get showDesktop() {
        return this._settings.get_boolean('show-desktop');
    }

    get quickToggles() {
        return this._settings.get_boolean('quick-toggles');
    }

    /* ---------------------------------------------------------- runtime */
    get settingsVersion() {
        return this._settings.get_int('settings-version');
    }

    /** Formato de relógio do sistema: '24h' ou '12h'. */
    get clockFormat() {
        return this._iface ? this._iface.get_string('clock-format') : '24h';
    }

    connect(key, callback) {
        const id = this._settings.connect(`changed::${key}`, () => callback(this));
        this._signalIds.push(id);
        return id;
    }

    connectIface(key, callback) {
        if (!this._iface)
            return 0;
        const id = this._iface.connect(`changed::${key}`, () => callback(this));
        this._signalIds.push(id);
        return id;
    }

    disconnectSignal(id) {
        if (!id)
            return;
        try {
            this._settings.disconnect(id);
        } catch (e) {
            /* já desconectado */
        }
    }

    destroy() {
        for (const id of this._signalIds) {
            try {
                this._settings.disconnect(id);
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
        this._signalIds = [];
        this._settings = null;
        this._iface = null;
    }
}
