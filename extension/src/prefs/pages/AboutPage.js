/*
* Pad2PS Dock — modification by the Pad2PS team (RbtSwift), 2026.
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
import { _ } from '../../i18n.js';

import { buildLogoPicture } from '../../logos.js';
import { onSettingChanged } from '../SettingsSignals.js';
import { addGroup } from '../PrefsWidgets.js';
import { exportConfig, importConfig, confirmResetAll } from '../Backup.js';


const REPO_URL = 'https://github.com/RbtSwift/Pad2PS-Dock';
const SITE_URL = 'https://pad2ps.com.br';
const UPSTREAM_URL = 'https://github.com/narkagni/dhruva';

const FEATURES = () => [
    ['view-app-grid-symbolic', _('Quatro menus de apps'),
        _('Windows 11, Windows 10 com live tiles, Windows 7 e GNOME · iOS, cada um com as proporções reais')],
    ['video-display-symbolic', _('Dock e barra completa'),
        _('Dock flutuante, painel híbrido e uma dock por monitor, com zoom e prévias de janelas')],
    ['preferences-desktop-theme-symbolic', _('Identidade Pad2PS'),
        _('Superfície sólida #14141e, borda fina, sombra profunda e acentos magenta e roxo')],
    ['preferences-desktop-locale-symbolic', _('Português e inglês'),
        _('A interface inteira em português do Brasil, com troca para inglês na primeira aba')],
];


function buildHero(prefs, page) {
    const group = new Adw.PreferencesGroup();
    page.add(group);

    const box = new Gtk.Box({
        orientation: Gtk.Orientation.VERTICAL,
        spacing: 10,
        halign: Gtk.Align.CENTER,
        margin_top: 24,
        margin_bottom: 12,
    });

    /* The new Pad2PS Dock house logo, straight from the installed extension. */
    const logo = buildLogoPicture(prefs.path, 112);
    if (logo) box.append(logo);

    box.append(new Gtk.Label({
        label: '<span size="xx-large" weight="bold">Pad2PS Dock</span>',
        use_markup: true,
        margin_top: 6,
    }));
    box.append(new Gtk.Label({
        label: _('A dock do ecossistema Pad2PS, com quatro menus de apps fiéis aos originais'),
        css_classes: ['dim-label'],
        justify: Gtk.Justification.CENTER,
    }));
    box.append(new Gtk.Label({
        label: `${_('Versão')} ${prefs.metadata['version-name']}  •  GPL-3.0`,
        css_classes: ['dim-label', 'caption'],
    }));

    const row = new Adw.ActionRow();
    row.set_child(box);
    group.add(row);
}

function buildFeatures(page) {
    const group = addGroup(page, _('O que está dentro'));
    for (const [icon, title, subtitle] of FEATURES())
        group.add(new Adw.ActionRow({ title, subtitle, icon_name: icon }));
}

function buildLinks(page, window) {
    const group = addGroup(page, _('Links do ecossistema'));
    const addLink = (title, subtitle, icon, url) => {
        const row = new Adw.ActionRow({ title, subtitle, icon_name: icon, activatable: true });
        row.add_suffix(new Gtk.Image({
            icon_name: 'adw-external-link-symbolic',
            valign: Gtk.Align.CENTER,
            css_classes: ['dim-label'],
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

function buildSavedData(page, settings) {
    const group = addGroup(page, _('Dados salvos'),
        _('O que o menu Iniciar guardou. Limpar não mexe nos seus ajustes'));

    const clearRow = (title, subtitle, key, isJson) => {
        const row = new Adw.ActionRow({ title, subtitle });
        const button = new Gtk.Button({ label: _('Limpar'), valign: Gtk.Align.CENTER });
        button.connect('clicked', () => {
            if (isJson) settings.set_string(key, '[]');
            else settings.set_strv(key, []);
        });
        const sync = () => {
            const empty = isJson
                ? ['[]', ''].includes(settings.get_string(key).trim())
                : settings.get_strv(key).length === 0;
            button.set_sensitive(!empty);
        };
        onSettingChanged(settings, key, sync);
        sync();
        row.add_suffix(button);
        group.add(row);
    };

    clearRow(_('Apps fixados no menu'), _('A lista de apps presos ao menu Iniciar'), 'start-menu-pinned', false);
    clearRow(_('Pastas do menu Iniciar'), _('Grupos de apps criados dentro do menu'), 'start-menu-folders', true);
    clearRow(_('Apps recentes do menu'), _('Histórico usado para a linha de recentes'), 'start-menu-recent-app-ids', false);

    group.add(new Adw.ActionRow({
        title: _('Versão dos seus ajustes'),
        subtitle: settings.get_string('settings-version') || _('Ainda não registrada'),
    }));
    group.add(new Adw.ActionRow({
        title: _('Padrões conhecidos'),
        subtitle: settings.get_string('settings-defaults') || _('Registrados na primeira execução'),
    }));
}

function addBackupGroup(prefs, window, settings, page) {
    const group = addGroup(page, _('Backup'), _('Seus ajustes, apps fixados e pastas em um arquivo'));

    const exportRow = new Adw.ActionRow({ title: _('Exportar'), subtitle: _('Salvar tudo em um arquivo') });
    const exportButton = new Gtk.Button({ label: _('Exportar…'), valign: Gtk.Align.CENTER });
    exportButton.connect('clicked', () => exportConfig(window, settings, prefs.uuid));
    exportRow.add_suffix(exportButton);
    group.add(exportRow);

    const importRow = new Adw.ActionRow({ title: _('Importar'), subtitle: _('Carregar um arquivo exportado antes') });
    const importButton = new Gtk.Button({ label: _('Importar…'), valign: Gtk.Align.CENTER });
    importButton.connect('clicked', () => importConfig(window, settings, prefs.uuid));
    importRow.add_suffix(importButton);
    group.add(importRow);
}

function buildResetGroup(window, settings, page) {
    const group = addGroup(page, null);
    const row = new Adw.ActionRow({
        title: _('Restaurar todas as configurações'),
        subtitle: _('O Pad2PS Dock volta a como era no primeiro dia'),
    });
    const button = new Gtk.Button({
        label: _('Restaurar tudo…'),
        valign: Gtk.Align.CENTER,
        css_classes: ['destructive-action'],
    });
    button.connect('clicked', () => confirmResetAll(window, settings));
    row.add_suffix(button);
    group.add(row);
}

function buildCredits(page) {
    const group = addGroup(page, _('Créditos'));
    group.add(new Adw.ActionRow({ title: 'Pad2PS', subtitle: _('Design, identidade e manutenção') }));
    group.add(new Adw.ActionRow({ title: 'Dhruva · NarkAgni', subtitle: _('Motor da dock em que este projeto se baseia') }));
    group.add(new Adw.ActionRow({ title: _('Licença'), subtitle: 'GNU General Public License v3.0' }));
}


export function buildAboutPage(prefs, window, settings, page) {
    buildHero(prefs, page);
    buildFeatures(page);
    buildLinks(page, window);
    buildSavedData(page, settings);
    addBackupGroup(prefs, window, settings, page);
    buildResetGroup(window, settings, page);
    buildCredits(page);
}
