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
import Pango from 'gi://Pango';

import { buildLogoImage, buildLogoPicture } from './src/logos.js';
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
const SIDEBAR_WIDTH = 244;
const APP_NAME = 'Pad2PS Dock';
const FALLBACK_ICON = 'preferences-other-symbolic';

/* Nine categories, in the order a new user meets them. Each page owns one kind
   of setting, so no group is repeated across the sidebar. Every icon is a
   symbolic name that ships with the Adwaita icon theme. */
const PAGES = () => [
    { title: _('Estilos & Idioma'), icon: 'starred-symbolic', build: buildStylesPage },
    { title: _('Layout & Monitores'), icon: 'video-display-symbolic', build: buildLayoutPage },
    { title: _('Ícones, Pastas & Zoom'), icon: 'applications-graphics-symbolic', build: buildIconsPage },
    { title: _('Painel & Módulos'), icon: 'preferences-system-symbolic', build: buildPanelModulesPage },
    { title: _('Pílula de Música'), icon: 'audio-x-generic-symbolic', build: buildMusicPillPage },
    { title: _('Menu de Apps'), icon: 'view-app-grid-symbolic', build: buildMenuPage },
    { title: _('Aparência & Desfoque'), icon: 'preferences-desktop-appearance-symbolic', build: buildAppearancePage },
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


/* A missing symbolic name renders as the broken-image glyph, so fall back to a
   name the active theme always carries. */
function symbolicName(name) {
    const display = Gdk.Display.get_default();
    if (!display) return name;
    const theme = Gtk.IconTheme.get_for_display(display);
    return theme.has_icon(name) ? name : FALLBACK_ICON;
}


function buildSidebarHeader(path) {
    const titleBox = new Gtk.Box({
        orientation: Gtk.Orientation.HORIZONTAL,
        spacing: 8,
        valign: Gtk.Align.CENTER,
    });

    const logo = buildLogoImage(path, 22);
    if (logo) titleBox.append(logo);

    titleBox.append(new Gtk.Label({
        label: APP_NAME,
        css_classes: ['pad2ps-prefs-title'],
        valign: Gtk.Align.CENTER,
    }));

    return new Adw.HeaderBar({
        show_start_title_buttons: false,
        show_end_title_buttons: false,
        title_widget: titleBox,
    });
}


function buildSidebarRow(spec) {
    const box = new Gtk.Box({
        orientation: Gtk.Orientation.HORIZONTAL,
        spacing: 12,
    });

    box.append(new Gtk.Image({
        icon_name: symbolicName(spec.icon),
        pixel_size: 16,
        valign: Gtk.Align.CENTER,
    }));

    /* Names wrap instead of being clipped, so no category is ever cut short. */
    box.append(new Gtk.Label({
        label: spec.title,
        xalign: 0,
        hexpand: true,
        wrap: true,
        wrap_mode: Pango.WrapMode.WORD_CHAR,
        valign: Gtk.Align.CENTER,
        css_classes: ['pad2ps-sidebar-title'],
    }));

    return new Gtk.ListBoxRow({
        child: box,
        activatable: true,
        tooltip_text: spec.title,
    });
}


export default class Pad2PSDockPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        migrateSettings(settings, this.metadata['version-name']);
        loadPrefsCss(this.path);
        bindSettings(settings);

        window.set_default_size(WINDOW_WIDTH, WINDOW_HEIGHT);
        window.set_title(APP_NAME);
        window.set_search_enabled(false);

        const pages = [];
        let specs = PAGES();
        let currentIndex = 0;
        let reloadId = 0;

        const stack = new Gtk.Stack({
            transition_type: Gtk.StackTransitionType.CROSSFADE,
            transition_duration: 160,
            hexpand: true,
            vexpand: true,
        });

        const pageTitle = new Adw.WindowTitle({ title: specs[0].title });
        const contentHeader = new Adw.HeaderBar({ title_widget: pageTitle });

        const toolbar = new Adw.ToolbarView();
        toolbar.add_top_bar(contentHeader);
        toolbar.set_content(stack);

        const listBox = new Gtk.ListBox({
            css_classes: ['navigation-sidebar'],
            selection_mode: Gtk.SelectionMode.SINGLE,
            activate_on_single_click: true,
        });

        const sidebar = new Gtk.Box({
            orientation: Gtk.Orientation.VERTICAL,
            width_request: SIDEBAR_WIDTH,
        });
        sidebar.append(buildSidebarHeader(this.path));
        sidebar.append(new Gtk.ScrolledWindow({
            child: listBox,
            hscrollbar_policy: Gtk.PolicyType.NEVER,
            vexpand: true,
        }));

        const splitView = new Adw.NavigationSplitView({
            min_sidebar_width: SIDEBAR_WIDTH,
            max_sidebar_width: SIDEBAR_WIDTH,
        });
        splitView.set_sidebar(new Adw.NavigationPage({ child: sidebar, title: APP_NAME }));
        splitView.set_content(new Adw.NavigationPage({ child: toolbar, title: APP_NAME }));

        const showPage = index => {
            const spec = specs[index];
            const page = pages[index];
            if (!spec || !page) return;

            currentIndex = index;
            stack.set_visible_child(page);
            pageTitle.set_title(spec.title);
            window.set_title(spec.title);
        };

        listBox.connect('row-selected', (_box, row) => {
            if (row) showPage(row.get_index());
        });

        const render = () => {
            disconnectSettingSignals();
            for (const page of pages.splice(0)) stack.remove(page);

            let row;
            while ((row = listBox.get_row_at_index(0))) listBox.remove(row);

            specs = PAGES();

            specs.forEach((spec, index) => {
                const page = new Adw.PreferencesPage({
                    title: spec.title,
                    icon_name: symbolicName(spec.icon),
                });
                spec.build(this, window, settings, page);
                stack.add_named(page, `page-${index}`);
                pages.push(page);
                listBox.append(buildSidebarRow(spec));
            });

            listBox.select_row(listBox.get_row_at_index(currentIndex));
            showPage(currentIndex);
        };

        window.set_content(splitView);
        render();
        setupHeaderBar(this, window, settings, contentHeader);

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
