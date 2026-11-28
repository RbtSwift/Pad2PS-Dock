/*
* Pad2PS Dock — modification by the Pad2PS team (RbtSwift), 2026.
* Based on the Dhruva engine <https://github.com/NarkAgni/dhruva>.
*
* This program is free software: you can redistribute it and/or modify
* it under the terms of the GNU General Public License as published by
* the Free Software Foundation, either version 3 of the License, or
* any later version.
*
* This program is distributed in the hope that it will be useful,
* but WITHOUT ANY WARRANTY; without even the implied warranty of
* MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
* GNU General Public License for more details.
*
* You should have received a copy of the GNU General Public License
* along with this program. If not, see <https://www.gnu.org/licenses/>.
*/


import Gtk from 'gi://Gtk';
import Gdk from 'gi://Gdk';
import GLib from 'gi://GLib';
import Adw from 'gi://Adw';

import { _ } from './src/i18n.js';
import { bindSettings, unbindSettings, LANGUAGE_KEY } from './src/i18n.js';
import { setupHeaderBar } from './src/prefs/HeaderBar.js';
import { migrateSettings } from './src/core/SettingsMigration.js';
import { disconnectSettingSignals } from './src/prefs/SettingsSignals.js';
import { buildMenuPage } from './src/prefs/pages/MenuPage.js';
import { buildAboutPage } from './src/prefs/pages/AboutPage.js';
import { buildIconsPage } from './src/prefs/pages/IconsPage.js';
import { buildLayoutPage } from './src/prefs/pages/LayoutPage.js';
import { buildStylesPage } from './src/prefs/pages/StylesPage.js';
import { buildBehaviorPage } from './src/prefs/pages/BehaviorPage.js';
import { buildAppearancePage } from './src/prefs/pages/AppearancePage.js';
import { buildMusicPillPage } from './src/prefs/pages/MusicPillPage.js';
import { buildPanelModulesPage } from './src/prefs/pages/PanelModulesPage.js';
import { ExtensionPreferences } from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';


const WINDOW_WIDTH = 1020;
const WINDOW_HEIGHT = 800;

/* Nine categories, in the order a new user meets them. Each page owns one kind
   of setting, so no group is repeated across the sidebar. */
const PAGES = () => [
    { title: _('Estilos & Idioma'), icon: 'starred-symbolic', build: buildStylesPage },
    { title: _('Layout & Monitores'), icon: 'video-display-symbolic', build: buildLayoutPage },
    { title: _('Ícones, Pastas & Zoom'), icon: 'applications-graphics-symbolic', build: buildIconsPage },
    { title: _('Painel & Módulos'), icon: 'preferences-system-symbolic', build: buildPanelModulesPage },
    { title: _('Pílula de Música'), icon: 'audio-x-generic-symbolic', build: buildMusicPillPage },
    { title: _('Menu de Apps'), icon: 'view-app-grid-symbolic', build: buildMenuPage },
    { title: _('Aparência & Desfoque'), icon: 'preferences-desktop-theme-symbolic', build: buildAppearancePage },
    { title: _('Comportamento & Prévias'), icon: 'preferences-other-symbolic', build: buildBehaviorPage },
    { title: _('Sobre & Créditos'), icon: 'help-about-symbolic', build: buildAboutPage },
];


function loadPrefsCss(path) {
    const provider = new Gtk.CssProvider();
    try {
        provider.load_from_path(`${path}/prefs.css`);
    } catch (error) {
        console.warn(`[Pad2PS Dock] Could not load prefs.css: ${error.message}`);
        return;
    }
    Gtk.StyleContext.add_provider_for_display(
        Gdk.Display.get_default(),
        provider,
        Gtk.STYLE_PROVIDER_PRIORITY_USER
    );
}


export default class Pad2PSDockPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        migrateSettings(settings, this.metadata['version-name']);
        loadPrefsCss(this.path);
        bindSettings(settings);

        window.set_default_size(WINDOW_WIDTH, WINDOW_HEIGHT);
        window.set_search_enabled(true);

        const pages = [];
        let reloadId = 0;

        const render = () => {
            disconnectSettingSignals();
            for (const page of pages.splice(0)) window.remove(page);

            window.set_title(_('Configurações do Pad2PS Dock'));

            for (const spec of PAGES()) {
                const page = new Adw.PreferencesPage({ title: spec.title, icon_name: spec.icon });
                spec.build(this, window, settings, page);
                window.add(page);
                pages.push(page);
            }
        };

        render();
        setupHeaderBar(this, window, settings);

        const languageId = settings.connect(`changed::${LANGUAGE_KEY}`, () => {
            if (reloadId) return;
            reloadId = GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
                reloadId = 0;
                render();
                return GLib.SOURCE_REMOVE;
            });
        });

        window.connect('close-request', () => {
            if (reloadId) {
                GLib.source_remove(reloadId);
                reloadId = 0;
            }
            settings.disconnect(languageId);
            disconnectSettingSignals();
            unbindSettings();
            return false;
        });
    }
}
