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
import GLib from 'gi://GLib';
import { _, ngettext } from '../../i18n.js';

import { onSettingChanged } from '../SettingsSignals.js';
import {
    fmt, addGroup, addSwitchRow, addSliderRow, addSegmentedRow, addColorRow, addChoiceCards, showWhen,
} from '../PrefsWidgets.js';


const WEB_SEARCH_URL_KEY = 'start-menu-web-search-url';
const CUSTOM_GRID_ICON_KEY = 'custom-grid-icon';
const DEFAULT_WEB_SEARCH = 'https://duckduckgo.com/?q=%s';

const WEB_SEARCH_PROVIDERS = () => [
    { name: 'Google', url: 'https://www.google.com/search?q=%s' },
    { name: 'DuckDuckGo', url: 'https://duckduckgo.com/?q=%s' },
    { name: 'Bing', url: 'https://www.bing.com/search?q=%s' },
    { name: 'Brave Search', url: 'https://search.brave.com/search?q=%s' },
    { name: 'Startpage', url: 'https://www.startpage.com/sp/search?query=%s' },
    { name: 'Perplexity', url: 'https://www.perplexity.ai/search?q=%s' },
    { name: 'Kagi', url: 'https://kagi.com/search?q=%s' },
    { name: 'Ecosia', url: 'https://www.ecosia.org/search?q=%s' },
    { name: 'Yahoo', url: 'https://search.yahoo.com/search?p=%s' },
    { name: 'Yandex', url: 'https://yandex.com/search/?text=%s' },
    { name: 'Qwant', url: 'https://www.qwant.com/?q=%s' },
    { name: _('Personalizado'), url: null },
];

const isMenuAvailable = settings =>
    settings.get_boolean('independent-dock') || settings.get_boolean('start-menu') ||
    settings.get_boolean('hybrid-panel-mode');


function addWebSearchRow(group, settings) {
    const providers = WEB_SEARCH_PROVIDERS();
    const customIndex = providers.length - 1;

    const row = new Adw.ComboRow({
        title: _('Provedor'),
        model: Gtk.StringList.new(providers.map(provider => provider.name)),
    });
    group.add(row);

    const customRow = new Adw.EntryRow({
        title: _('Endereço da busca, com %s no lugar do texto'),
        show_apply_button: true,
    });
    group.add(customRow);

    const current = () => settings.get_string(WEB_SEARCH_URL_KEY);
    let syncing = false;

    const providerIndex = () => {
        const url = current();
        const index = providers.findIndex(provider => provider.url === url);
        return index >= 0 ? index : customIndex;
    };

    const sync = () => {
        syncing = true;
        const index = providerIndex();
        if (row.get_selected() !== index) row.set_selected(index);
        customRow.set_text(current());
        customRow.visible = index === customIndex;
        syncing = false;
    };

    row.connect('notify::selected', () => {
        if (syncing) return;
        const provider = providers[row.get_selected()];
        if (provider && provider.url) settings.set_string(WEB_SEARCH_URL_KEY, provider.url);
        else sync();
    });

    customRow.connect('apply', () => {
        const value = customRow.get_text().trim();
        settings.set_string(WEB_SEARCH_URL_KEY, value || DEFAULT_WEB_SEARCH);
        sync();
    });

    onSettingChanged(settings, WEB_SEARCH_URL_KEY, sync);
    sync();
    return row;
}


function buildStyleSection(page, settings) {
    const group = addGroup(page, _('Estilo do menu'),
        _('Cada estilo mantém as proporções reais do seu sistema, repintadas na paleta Pad2PS'));

    addChoiceCards(group, settings, 'start-menu-style', [
        {
            value: 'windows11',
            title: _('Windows 11'),
            description: _('Busca em pílula, fixados em grade e recentes em duas colunas. 760 × 560'),
            icon: 'view-app-grid-symbolic',
        },
        {
            value: 'windows10',
            title: _('Windows 10 · Live Tiles'),
            description: _('Rail lateral, lista A–Z e tiles coloridos por grupo. 780 × 520'),
            icon: 'view-grid-symbolic',
        },
        {
            value: 'windows7',
            title: _('Windows 7 · Clássico'),
            description: _('Duas colunas, categorias com a lista de apps e busca na base. 600 × 530'),
            icon: 'view-list-symbolic',
        },
        {
            value: 'gnome',
            title: _('GNOME · iOS'),
            description: _('Busca centralizada, pílulas de categoria e grade 6 × 4. 820 × 580'),
            icon: 'view-paged-symbolic',
        },
    ]);
}

function buildButtonSection(page, settings, window) {
    const group = addGroup(page, _('Botão de aplicativos'), _('O botão que abre a lista de apps'));
    const available = () => isMenuAvailable(settings);

    const showRow = addSwitchRow(group, settings, 'show-grid-button', _('Mostrar o botão da grade'),
        _('Desative para deixar a dock só com os apps'));
    const positionRow = addSegmentedRow(group, settings, 'grid-button-position', _('Posição'), null, [
        { name: _('Início'), value: 'START' },
        { name: _('Fim'), value: 'END' },
    ]);

    const iconRow = new Adw.ActionRow({
        title: _('Ícone personalizado'),
        subtitle: settings.get_string(CUSTOM_GRID_ICON_KEY) || _('Logo do Pad2PS Dock'),
    });
    const chooseButton = new Gtk.Button({ label: _('Escolher…'), valign: Gtk.Align.CENTER });
    const clearButton = new Gtk.Button({
        icon_name: 'edit-clear-symbolic',
        tooltip_text: _('Usar o ícone padrão'),
        valign: Gtk.Align.CENTER,
        css_classes: ['flat', 'circular'],
    });
    chooseButton.connect('clicked', () => {
        const filter = new Gtk.FileFilter();
        filter.set_name(_('Imagens'));
        filter.add_mime_type('image/*');
        const filters = Gio.ListStore.new(Gtk.FileFilter);
        filters.append(filter);

        const dialog = new Gtk.FileDialog({ title: _('Escolher o ícone da grade'), filters });
        dialog.open(window, null, (dlg, result) => {
            let file;
            try {
                file = dlg.open_finish(result);
            } catch (_e) {
                return;
            }
            const path = file.get_path();
            if (path) settings.set_string(CUSTOM_GRID_ICON_KEY, path);
        });
    });
    clearButton.connect('clicked', () => settings.set_string(CUSTOM_GRID_ICON_KEY, ''));
    iconRow.add_suffix(chooseButton);
    iconRow.add_suffix(clearButton);
    group.add(iconRow);

    const syncIcon = () => {
        const path = settings.get_string(CUSTOM_GRID_ICON_KEY);
        iconRow.subtitle = path || _('Logo do Pad2PS Dock');
        clearButton.set_visible(Boolean(path));
    };
    onSettingChanged(settings, CUSTOM_GRID_ICON_KEY, syncIcon);
    syncIcon();

    const scaleRow = addSliderRow(group, settings, 'custom-grid-icon-scale', _('Tamanho do ícone'),
        _('Vale para a logo padrão, para o ícone personalizado e para a grade clássica'),
        { lower: 50, upper: 300, step: 5 }, fmt.percent);
    const oldIconRow = addSwitchRow(group, settings, 'use-old-grid-icon', _('Ícone clássico da grade'),
        _('Grade pontilhada em vez da logo do Pad2PS Dock'));
    const colorRow = addColorRow(group, settings, 'grid-icon-color', _('Cor do ícone da grade'));

    const hasCustomIcon = () => Boolean(settings.get_string(CUSTOM_GRID_ICON_KEY));
    showWhen(oldIconRow, settings, [CUSTOM_GRID_ICON_KEY], () => !hasCustomIcon());
    showWhen(colorRow, settings, [CUSTOM_GRID_ICON_KEY, 'use-old-grid-icon'],
        () => !hasCustomIcon() && settings.get_boolean('use-old-grid-icon'));

    for (const row of [showRow, positionRow, iconRow, scaleRow, oldIconRow, colorRow])
        showWhen(row, settings, ['hybrid-panel-mode', 'independent-dock', 'start-menu'], available);
}

/* O mapa app → categoria é editado pelo botão direito no menu; aqui só
   mostramos quantos apps foram classificados à mão e oferecemos o reset. */
function buildCategorySection(page, settings) {
    const group = addGroup(page, _('Categorias do menu Windows 7'),
        _('Clique com o botão direito num app do menu para escolher a categoria dele'));

    const readOverrides = () => {
        const map = settings.get_value('win7-app-categories').deepUnpack();
        return map && typeof map === 'object' ? map : {};
    };

    const row = new Adw.ActionRow({ title: _('Categorias escolhidas à mão') });
    const reset = new Gtk.Button({ label: _('Restaurar'), valign: Gtk.Align.CENTER });
    reset.connect('clicked', () =>
        settings.set_value('win7-app-categories', new GLib.Variant('a{ss}', {})));
    row.add_suffix(reset);
    group.add(row);

    const sync = () => {
        const total = Object.keys(readOverrides()).length;
        row.subtitle = total === 0
            ? _('Todos os apps seguem a categoria do desktop file')
            : ngettext('%d app com categoria escolhida à mão', '%d apps com categoria escolhida à mão', total).format(total);
        reset.set_visible(total > 0);
    };
    onSettingChanged(settings, 'win7-app-categories', sync);
    sync();

    showWhen(group, settings, ['start-menu-style'],
        () => settings.get_string('start-menu-style') === 'windows7');
}

function buildContentSection(page, settings) {
    const group = addGroup(page, _('Conteúdo'), _('O que o menu mostra além da lista de apps'));

    const startRow = addSwitchRow(group, settings, 'start-menu', _('Menu Iniciar Pad2PS'),
        _('Desative para abrir a grade de apps do GNOME'));
    addSwitchRow(group, settings, 'start-menu-recent-apps', _('Apps recentes'),
        _('Apps que você mais usa, abaixo dos fixados'));
    const continueRow = addSwitchRow(group, settings, 'start-menu-continue', _('Continuar de onde você parou'),
        _('Arquivos abertos recentemente. Desativado por padrão'));
    const recentRow = addSliderRow(group, settings, 'start-menu-recent-files', _('Arquivos recentes'),
        _('Quantos arquivos a linha de recentes mostra'), { lower: 1, upper: 50, step: 1 },
        value => `${Math.round(value)}`);
    addSwitchRow(group, settings, 'start-menu-all-apps-grid', _('Todos os apps em grade'),
        _('Mostrar a lista completa como grade de ícones em vez de lista'));

    const available = () => isMenuAvailable(settings);
    showWhen(startRow, settings, ['independent-dock', 'hybrid-panel-mode'],
        () => !settings.get_boolean('independent-dock') || settings.get_boolean('hybrid-panel-mode'));
    showWhen(continueRow, settings, ['start-menu', 'independent-dock', 'hybrid-panel-mode'], available);
    showWhen(recentRow, settings, ['start-menu', 'start-menu-continue', 'independent-dock', 'hybrid-panel-mode'],
        () => available() && settings.get_boolean('start-menu-continue'));
}

function buildSearchSection(page, settings) {
    const group = addGroup(page, _('Buscar'), _('O que aparece enquanto você digita no menu'));

    const providerRow = addWebSearchRow(group, settings);
    addSwitchRow(group, settings, 'start-menu-search-providers', _('Provedores de busca do GNOME'),
        _('Resultados de apps como Caracteres, Calendário e Calculadora'));
    addSwitchRow(group, settings, 'start-menu-web-search', _('Busca na web'),
        _('Oferecer busca na web para o que você digitar'));

    const available = () => isMenuAvailable(settings);
    showWhen(providerRow, settings, ['start-menu', 'start-menu-web-search', 'independent-dock', 'hybrid-panel-mode'],
        () => available() && settings.get_boolean('start-menu-web-search'));
}


export function buildMenuPage(_prefs, window, settings, page) {
    buildStyleSection(page, settings);
    buildCategorySection(page, settings);
    buildButtonSection(page, settings, window);
    buildContentSection(page, settings);
    buildSearchSection(page, settings);
}
