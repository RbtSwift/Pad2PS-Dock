/*
 * Pad2PS Dock — unified preferences window.
 *
 * One Adw.PreferencesWindow built from the real preferences of both projects:
 * the ArcMenu pages (menu layouts, button, search, theme) and the Dash to Panel
 * pages (position, style, behaviour, actions, fine tuning), plus a single
 * Pad2PS Dock "About & Credits" page with the official logo.
 */

import Adw from 'gi://Adw'
import GLib from 'gi://GLib'

import { gettext as _ } from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js'

import { MENU_SCHEMA, PANEL_SCHEMA } from './src/core/schemas.js'
import { AboutPage } from './src/aboutPage.js'
import ArcMenuPrefs from './src/menu/prefs.js'
import { GeneralPage } from './src/menu/settings/generalPage.js'
import { MenuButtonPage } from './src/menu/settings/menuButtonPage.js'
import { MenuPage } from './src/menu/settings/menuPage.js'
import { Preferences as PanelPreferences } from './src/panel/prefs.js'

export default class Pad2PSDockPreferences extends ArcMenuPrefs {
  fillPreferencesWindow(window) {
    const menuSettings = this.getSettings(MENU_SCHEMA)
    const panelSettings = this.getSettings(PANEL_SCHEMA)

    window.set_search_enabled(true)
    window.set_default_size(1020, 840)

    // --- ArcMenu: the application menu -------------------------------
    const generalPage = new GeneralPage(this, menuSettings, window)
    generalPage.title = _('Menu')
    window.add(generalPage)

    window.add(new MenuPage(this, menuSettings, window))
    window.add(new MenuButtonPage(this, menuSettings))

    // --- Dash to Panel: the taskbar ----------------------------------
    // Its pages arrive already titled "Taskbar · ..." from src/panel/prefs.js
    new PanelPreferences(window, panelSettings, this.path)

    // --- Pad2PS Dock: about and credits ------------------------------
    window.add(new AboutPage(this.metadata, this.path))

    // Deep links from the menu button page ("Customize menu", "Button
    // appearance", ...) request a page through this key.
    let pageChangedId = menuSettings.connect('changed::prefs-visible-page', () =>
      this._setVisiblePage(window, menuSettings),
    )

    window.connect('close-request', () => {
      if (pageChangedId) {
        menuSettings.disconnect(pageChangedId)
        pageChangedId = 0
      }
    })

    GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
      this._setVisiblePage(window, menuSettings)
      return GLib.SOURCE_REMOVE
    })
  }
}
