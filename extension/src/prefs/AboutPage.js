/*
* Pad2PS Dock — built on the Dhruva engine
* Copyright (C) 2026 NarkAgni
* Copyright (C) 2026 Ravi Rosa (Pad2PS)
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


import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';
import Gio from 'gi://Gio';
import { gettext as _ } from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import { hostPage } from './PrefsWidgets.js';


const REPO_URL = 'https://github.com/RbtSwift/Pad2PS-Dock';
const SITE_URL = 'https://pad2ps.com.br';
const UPSTREAM_URL = 'https://github.com/narkagni/dhruva';

const FEATURES = () => [
    ['view-app-grid-symbolic', _('Four app menus'), _('Windows 11, Windows 10 with live tiles, Windows 7 and the GNOME drawer, each with its real proportions')],
    ['video-display-symbolic', _('Dock and full bar'), _('Floating dock, hybrid panel and one dock per monitor, with hover zoom and window previews')],
    ['preferences-desktop-theme-symbolic', _('Pad2PS identity'), _('Solid #14141e surface, thin border, deep shadow and magenta/purple accents')],
    ['preferences-desktop-locale-symbolic', _('Português do Brasil'), _('Every string is written in Brazilian Portuguese and the English catalogue ships alongside')],
];


export function buildAboutPage(prefs, window, host = null) {
    const page = hostPage(window, host, _('Sobre'), 'help-about-symbolic');
    if (!host) window.add(page);

    buildAboutHero(prefs, page);
    buildAboutFeatures(page);
    buildAboutLinks(page, window);
    buildAboutCredits(page);
}

function buildAboutHero(prefs, page) {
    const group = new Adw.PreferencesGroup();
    page.add(group);

    const heroBox = new Gtk.Box({
        orientation: Gtk.Orientation.VERTICAL,
        spacing: 12,
        halign: Gtk.Align.CENTER,
        margin_top: 24,
        margin_bottom: 12
    });

    const logo = Gtk.Image.new_from_file(`${prefs.path}/icons/logo.svg`);
    logo.set_pixel_size(128);
    heroBox.append(logo);

    heroBox.append(new Gtk.Label({
        label: '<span size="xx-large" weight="bold">Pad2PS Dock</span>',
        use_markup: true,
        margin_top: 8
    }));
    heroBox.append(new Gtk.Label({
        label: _('The dock of the Pad2PS ecosystem, with four app menus made to look like the real ones'),
        css_classes: ['dim-label'],
        margin_bottom: 4
    }));
    heroBox.append(new Gtk.Label({
        label: `${_('Version')} ${prefs.metadata['version-name']}  •  GPL-3.0`,
        css_classes: ['dim-label', 'caption']
    }));

    const row = new Adw.ActionRow();
    row.set_child(heroBox);
    group.add(row);
}

function buildAboutFeatures(page) {
    const group = new Adw.PreferencesGroup({ title: _('What is inside') });
    page.add(group);

    for (const [icon, title, subtitle] of FEATURES()) {
        group.add(new Adw.ActionRow({ title, subtitle, icon_name: icon }));
    }
}

function buildAboutLinks(page, window) {
    const group = new Adw.PreferencesGroup({ title: _('Links') });
    page.add(group);

    const addLink = (title, subtitle, icon, url) => {
        const row = new Adw.ActionRow({
            title,
            subtitle,
            icon_name: icon,
            activatable: true
        });
        row.add_suffix(new Gtk.Image({
            icon_name: 'adw-external-link-symbolic',
            valign: Gtk.Align.CENTER,
            css_classes: ['dim-label']
        }));

        row.connect('activated', () => {
            Gio.AppInfo.launch_default_for_uri(url, window.get_display().get_app_launch_context());
        });
        group.add(row);
    };

    addLink(_('Repositório no GitHub'), 'github.com/RbtSwift/Pad2PS-Dock', 'system-software-install-symbolic', REPO_URL);
    addLink(_('Site do Pad2PS'), 'pad2ps.com.br', 'web-browser-symbolic', SITE_URL);
    addLink(_('Motor de origem'), 'github.com/narkagni/dhruva', 'system-run-symbolic', UPSTREAM_URL);
}

function buildAboutCredits(page) {
    const group = new Adw.PreferencesGroup({ title: _('Créditos') });
    page.add(group);
    group.add(new Adw.ActionRow({
        title: 'Pad2PS',
        subtitle: _('Design, identidade e manutenção'),
        icon_name: 'avatar-default-symbolic'
    }));

    group.add(new Adw.ActionRow({
        title: 'NarkAgni',
        subtitle: _('Motor Dhruva, a base estrutural desta dock'),
        icon_name: 'avatar-default-symbolic'
    }));

    group.add(new Adw.ActionRow({
        title: _('Licença'),
        subtitle: _('GNU General Public License v3.0 ou posterior. Esta dock mantém os avisos do motor Dhruva e continua software livre.'),
        icon_name: 'security-high-symbolic'
    }));
}
