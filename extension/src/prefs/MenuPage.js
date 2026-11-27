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
import Gio from 'gi://Gio';
import { gettext as _ } from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import { hostPage, addGroup, addSwitchRow, addSliderRow, addChoiceCards, showWhen } from './PrefsWidgets.js';
import { addWebSearchRows } from './PanelPage.js';


const isPanel = settings => settings.get_boolean('hybrid-panel-mode');
const isIndependent = settings => settings.get_boolean('independent-dock');
const isStartMenu = settings => isIndependent(settings) || settings.get_boolean('start-menu');


export function buildMenuPage(window, settings, host = null) {
    const page = hostPage(window, host, _('Menu de apps'), 'view-app-grid-symbolic');

    const layoutGroup = addGroup(page, _('Layout do menu'),
        _('Cada layout mantém as proporções reais do seu sistema, repintadas na paleta Pad2PS'));
    addChoiceCards(layoutGroup, settings, 'start-menu-style', [
        { value: 'windows11', title: _('Windows 11'), description: _('Busca em pílula, grade de fixados e recentes em duas colunas'), icon: 'view-app-grid-symbolic' },
        { value: 'windows10', title: _('Windows 10 · Live Tiles'), description: _('Rail de navegação, lista A–Z e tiles coloridos'), icon: 'view-grid-symbolic' },
        { value: 'windows7', title: _('Windows 7 · Clássico'), description: _('Duas colunas, árvore Todos os programas e busca na base'), icon: 'view-list-symbolic' },
        { value: 'gnome', title: _('GNOME · Gaveta de apps'), description: _('Pílulas de categoria e grade paginada de ícones grandes'), icon: 'view-paged-symbolic' },
    ]);

    const contentGroup = addGroup(page, _('Conteúdo'),
        _('O que o menu mostra além da lista de apps'));
    const startRow = addSwitchRow(contentGroup, settings, 'start-menu', _('Menu Iniciar Pad2PS'),
        _('Desative para abrir a grade de apps do GNOME'));
    const recentAppsRow = addSwitchRow(contentGroup, settings, 'start-menu-recent-apps', _('Apps recentes'),
        _('Apps que você mais usa, abaixo dos fixados'));
    const continueRow = addSwitchRow(contentGroup, settings, 'start-menu-continue', _('Continuar de onde você parou'),
        _('Arquivos abertos recentemente. Desativado por padrão'));
    const recentRow = addSliderRow(contentGroup, settings, 'start-menu-recent-files', _('Arquivos recentes'),
        _('Quantos arquivos a linha de recentes mostra'), { lower: 1, upper: 50, step: 1 }, value => `${Math.round(value)}`);

    const searchGroup = addGroup(page, _('Buscar'));
    const providersRow = addSwitchRow(searchGroup, settings, 'start-menu-search-providers', _('Provedores de busca'),
        _('Resultados de apps como Caracteres, Calendário e Calculadora'));
    const webRow = addSwitchRow(searchGroup, settings, 'start-menu-web-search', _('Busca na web'),
        _('Oferecer busca na web para o que você digitar'));
    const webProviderRow = addWebSearchRows(searchGroup, settings);
    addSwitchRow(searchGroup, settings, 'start-menu-show-all-apps', _('Atalho "Todos os apps"'),
        _('Manter a entrada “Todos os apps” ao lado dos apps fixados'));

    const keys = ['start-menu', 'independent-dock'];
    showWhen(startRow, settings, ['independent-dock'], () => !isIndependent(settings));
    showWhen(layoutGroup, settings, [...keys, 'hybrid-panel-mode'], () => isStartMenu(settings) || isPanel(settings));
    showWhen(recentAppsRow, settings, keys, () => isStartMenu(settings));
    showWhen(continueRow, settings, keys, () => isStartMenu(settings));
    showWhen(recentRow, settings, [...keys, 'start-menu-continue'], () => isStartMenu(settings) && settings.get_boolean('start-menu-continue'));
    showWhen(providersRow, settings, keys, () => isStartMenu(settings));
    showWhen(webRow, settings, keys, () => isStartMenu(settings));
    showWhen(webProviderRow, settings, [...keys, 'start-menu-web-search'], () => isStartMenu(settings) && settings.get_boolean('start-menu-web-search'));

    if (!host) window.add(page);
    return page;
}
