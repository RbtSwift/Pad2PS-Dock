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
import Adw from 'gi://Adw';

import { buildMenuPage } from './src/prefs/MenuPage.js';
import { buildBlurPage } from './src/prefs/BlurPage.js';
import { buildPresetsPage } from './src/prefs/PresetsPage.js';
import { buildPanelPage } from './src/prefs/PanelPage.js';
import { buildAboutPage } from './src/prefs/AboutPage.js';
import { setupHeaderBar } from './src/prefs/HeaderBar.js';
import { buildLayoutPage } from './src/prefs/LayoutPage.js';
import { buildModulesPage } from './src/prefs/ModulesPage.js';
import { buildBehaviorPage } from './src/prefs/BehaviorPage.js';
import { migrateSettings } from './src/core/SettingsMigration.js';
import { buildMusicPillPage } from './src/prefs/MusicPillPage.js';
import { buildAppearancePage } from './src/prefs/AppearancePage.js';
import { disconnectSettingSignals } from './src/prefs/SettingsSignals.js';
import { ExtensionPreferences, gettext as _ } from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';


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

        window.set_title(_('Configurações do Pad2PS Dock'));

        const styles = new Adw.PreferencesPage({
            title: _('Estilos e Presets'),
            icon_name: 'starred-symbolic',
        });
        const dock = new Adw.PreferencesPage({
            title: _('Dock e monitores'),
            icon_name: 'video-display-symbolic',
        });
        const menu = new Adw.PreferencesPage({
            title: _('Menu de apps'),
            icon_name: 'view-app-grid-symbolic',
        });
        const look = new Adw.PreferencesPage({
            title: _('Aparência e Sobre'),
            icon_name: 'applications-graphics-symbolic',
        });

        window.add(styles);
        window.add(dock);
        window.add(menu);
        window.add(look);

        buildPresetsPage(window, settings, styles);
        buildLayoutPage(window, settings, styles);
        buildPanelPage(window, settings, dock);
        buildBehaviorPage(window, settings, dock);
        buildMenuPage(window, settings, menu);
        buildAppearancePage(window, settings, look);
        buildBlurPage(window, settings, look);
        buildModulesPage(this, window, settings, look);
        buildMusicPillPage(window, settings, look);
        buildAboutPage(this, window, look);
        setupHeaderBar(this, window, settings);

        window.connect('close-request', () => {
            disconnectSettingSignals();
            return false;
        });
    }
}
