/*
 * Pad2PS Dock — preferences shell.
 *
 * Adw.PreferencesWindow no longer renders a page list by itself (libadwaita
 * shows a horizontal switcher that overflows), so the unified window is built
 * here: sidebar navigation on the left with symbolic icons, and an
 * Adw.PreferencesPage per category on the right, kept inside a real
 * Adw.NavigationView so that ArcMenu and Dash to Panel subpages keep working.
 *
 * The ported preference code talks to this host object instead of the window:
 * it exposes add(), set_visible_page_name(), get_visible_page(),
 * push_subpage() and pop_subpage(), the same calls the two upstream projects
 * make on an Adw.PreferencesWindow.
 */

import Adw from 'gi://Adw'
import Gtk from 'gi://Gtk'

import { gettext as _ } from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js'

/* Page name (Adw.PreferencesPage.name) → sidebar category. */
const PAGE_CATEGORY = {
  GeneralPage: 'menu',
  MenuPage: 'menu',
  MenuButtonPage: 'button',
  position: 'position',
  style: 'style',
  behavior: 'behavior',
  action: 'actions',
  finetune: 'actions',
  Pad2PSAboutPage: 'about',
}

function categoryDefinitions() {
  return [
    {
      id: 'menu',
      title: _('Application menu'),
      icon: 'view-app-grid-symbolic',
    },
    {
      id: 'button',
      title: _('Start button'),
      icon: 'go-home-symbolic',
    },
    {
      id: 'position',
      title: _('Taskbar — Position'),
      icon: 'video-display-symbolic',
    },
    {
      id: 'style',
      title: _('Taskbar — Style'),
      icon: 'applications-graphics-symbolic',
    },
    {
      id: 'behavior',
      title: _('Taskbar — Behavior'),
      icon: 'input-mouse-symbolic',
    },
    {
      id: 'actions',
      title: _('Taskbar — Actions & Fine Tuning'),
      icon: 'preferences-other-symbolic',
    },
    {
      id: 'about',
      title: _('About & Credits'),
      icon: 'help-about-symbolic',
    },
  ]
}

function sidebarRow(iconName, label) {
  const box = new Gtk.Box({
    orientation: Gtk.Orientation.HORIZONTAL,
    spacing: 12,
    margin_top: 8,
    margin_bottom: 8,
    margin_start: 6,
    margin_end: 6,
  })

  box.append(new Gtk.Image({ icon_name: iconName, pixel_size: 16 }))
  box.append(new Gtk.Label({ label, xalign: 0, hexpand: true }))

  return box
}

export class PreferencesHost {
  constructor(window) {
    this._window = window
    this._pages = new Map()
    this._categories = new Map()
    this._currentPage = null
    this._building = false

    this._build()
  }

  /* ------------------------------------------------------------- layout */

  _build() {
    const sidebarList = new Gtk.ListBox({
      css_classes: ['navigation-sidebar'],
      selection_mode: Gtk.SelectionMode.SINGLE,
      activate_on_single_click: true,
    })

    this._list = sidebarList

    this._stack = new Gtk.Stack({
      transition_type: Gtk.StackTransitionType.CROSSFADE,
      hexpand: true,
      vexpand: true,
    })

    for (const definition of categoryDefinitions()) {
      const container = new Gtk.Box({
        orientation: Gtk.Orientation.VERTICAL,
        hexpand: true,
        vexpand: true,
      })

      if (definition.id === 'menu') {
        // Two ArcMenu pages live in this category: the general behaviour and
        // the layout/grid/search options.
        this._menuStack = new Adw.ViewStack({
          hexpand: true,
          vexpand: true,
          vhomogeneous: false,
        })

        const switcherBox = new Gtk.Box({
          halign: Gtk.Align.CENTER,
          margin_top: 12,
          margin_bottom: 0,
        })

        switcherBox.append(
          new Adw.ViewSwitcher({
            policy: Adw.ViewSwitcherPolicy.NARROW,
            stack: this._menuStack,
            halign: Gtk.Align.CENTER,
          }),
        )

        container.append(switcherBox)
        container.append(this._menuStack)
      }

      const row = new Gtk.ListBoxRow({
        child: sidebarRow(definition.icon, definition.title),
        activatable: true,
      })

      sidebarList.append(row)
      this._stack.add_named(container, definition.id)
      this._categories.set(definition.id, { ...definition, row, container })
    }

    this._title = new Adw.WindowTitle({ title: 'Pad2PS Dock' })

    const contentView = new Adw.ToolbarView({ content: this._stack })
    contentView.add_top_bar(new Adw.HeaderBar({ title_widget: this._title }))

    this._nav = new Adw.NavigationView({ hexpand: true, vexpand: true })
    this._nav.push(
      new Adw.NavigationPage({ child: contentView, title: 'Pad2PS Dock' }),
    )

    const sidebarScrolled = new Gtk.ScrolledWindow({
      hscrollbar_policy: Gtk.PolicyType.NEVER,
      vexpand: true,
    })
    sidebarScrolled.set_child(sidebarList)

    const sidebarView = new Adw.ToolbarView({ content: sidebarScrolled })
    sidebarView.add_top_bar(
      new Adw.HeaderBar({
        title_widget: new Adw.WindowTitle({
          title: 'Pad2PS Dock',
          subtitle: _('Preferences'),
        }),
      }),
    )

    this._split = new Adw.NavigationSplitView({
      sidebar: new Adw.NavigationPage({
        child: sidebarView,
        title: 'Pad2PS Dock',
      }),
      content: new Adw.NavigationPage({ child: this._nav, title: 'Pad2PS Dock' }),
    })

    this._window.set_content(this._split)

    // gnome-shell's prefs dialog requires window.visible_page to be non-null
    // ("Extension did not provide any UI"). The real pages live in our own
    // stack, so an empty anchor page keeps that contract without being shown.
    this._anchor = new Adw.PreferencesPage({
      name: 'pad2ps-dock-preferences',
      title: 'Pad2PS Dock',
    })
    this._window.add(this._anchor)

    sidebarList.connect('row-selected', (_list, row) => {
      if (!row || this._building) return

      for (const [id, category] of this._categories) {
        if (category.row === row) {
          this._select(id)
          break
        }
      }
    })

    this._select('menu')
  }

  _select(id) {
    const category = this._categories.get(id)
    if (!category) return

    this._current = id

    this._building = true
    this._list.select_row(category.row)
    this._building = false

    this._stack.set_visible_child_name(id)
    this._title.title = category.title

    // a category change always returns to the category root
    while (this._nav.get_navigation_stack().length > 1) this._nav.pop()
  }

  /* --------------------------------------------------------- pages API */

  add(page) {
    const name = page.name || page.title || `page-${this._pages.size}`
    this._pages.set(name, page)

    const categoryId = PAGE_CATEGORY[name] ?? 'actions'
    const category = this._categories.get(categoryId)

    if (categoryId === 'menu' && category) {
      this._menuStack.add_titled(page, name, page.title ?? name)

      if (this._menuPageCount() === 1)
        this._menuStack.set_visible_child_name(name)
    } else if (category) {
      category.container.append(page)
    }

    this._currentPage = page

    return page
  }

  remove(page) {
    if (page.get_parent()) page.unparent()

    for (const [name, candidate] of this._pages) {
      if (candidate === page) this._pages.delete(name)
    }
  }

  get pages() {
    return [...this._pages.values()]
  }

  set_visible_page_name(name) {
    const categoryId = PAGE_CATEGORY[name]

    if (!categoryId) return false

    this._select(categoryId)

    if (categoryId === 'menu' && this._hasMenuPage(name))
      this._menuStack.set_visible_child_name(name)

    this._currentPage = this._pages.get(name) ?? this._currentPage

    return true
  }

  get_visible_page() {
    return this._currentPage
  }

  get visible_page() {
    return this._currentPage
  }

  /* ---------------------------------------------------- navigation API */

  push_subpage(page) {
    const title = page.title ?? ''

    const view = new Adw.ToolbarView({ content: page })
    view.add_top_bar(
      new Adw.HeaderBar({ title_widget: new Adw.WindowTitle({ title }) }),
    )

    const navPage = new Adw.NavigationPage({ child: view, title })
    this._nav.push(navPage)

    return navPage
  }

  pop_subpage() {
    if (this._nav.get_navigation_stack().length > 1) this._nav.pop()
  }

  /* ------------------------------------------------- window passthrough */

  set_search_enabled() {
    // the sidebar replaces the stock page switcher and its search field
    this._window.set_search_enabled?.(false)
  }

  set_default_size(width, height) {
    this._window.set_default_size(width, height)
  }

  get_root() {
    return this._window
  }

  connect(...args) {
    return this._window.connect(...args)
  }

  disconnect(...args) {
    return this._window.disconnect(...args)
  }

  _menuPageCount() {
    try {
      return this._menuStack.get_pages().get_n_items()
    } catch {
      return this._menuStack.get_children().length
    }
  }

  _hasMenuPage(name) {
    try {
      return this._menuStack.get_page(name) !== null
    } catch {
      return this._pages.has(name)
    }
  }
}
