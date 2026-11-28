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


import Gtk from 'gi://Gtk';
import { _ } from '../../i18n.js';

import {
    fmt, addGroup, addGroupReset, addSwitchRow, addSliderRow, addSegmentedRow, addChoiceCards, showWhen,
} from '../PrefsWidgets.js';
import { addMonitorRow, addShortcutRow, edgeArt } from './Common.js';


const SIZE_KEYS = ['icon-spacing', 'dock-height', 'dock-padding', 'dock-margin'];


function buildPositionSection(page, settings) {
    const group = addGroup(page, _('Posição na borda'), _('Onde a dock aparece na tela'));

    addChoiceCards(group, settings, 'dock-position', [
        { value: 'BOTTOM', title: _('Inferior'), art: edgeArt('BOTTOM') },
        { value: 'LEFT', title: _('Esquerda'), art: edgeArt('LEFT') },
        { value: 'RIGHT', title: _('Direita'), art: edgeArt('RIGHT') },
        { value: 'TOP', title: _('Superior'), art: edgeArt('TOP') },
    ]);
}

function buildModeSection(page, settings, window) {
    const group = addGroup(page, _('Modo'), _('Dock flutuante, barra completa ou painel dinâmico'));

    addSwitchRow(group, settings, 'hybrid-panel-mode', _('Modo painel'),
        _('Barra colada na borda, com área de trabalho, bandeja e relógio'));
    const dynamicRow = addSwitchRow(group, settings, 'dynamic-panel', _('Painel dinâmico'),
        _('A barra cresce conforme os apps abrem, em vez de ocupar a borda inteira'));
    const lengthRow = addSliderRow(group, settings, 'dynamic-panel-length', _('Comprimento do painel'),
        _('0 deixa o tamanho seguir os ícones'), { lower: 0, upper: 100, step: 5 }, fmt.percent);
    const positionRow = addSegmentedRow(group, settings, 'dynamic-panel-position', _('Posição do painel'), null, [
        { name: _('Início'), value: 'START' },
        { name: _('Centro'), value: 'CENTER' },
        { name: _('Fim'), value: 'END' },
    ]);

    const isDynamic = () => settings.get_boolean('hybrid-panel-mode') && settings.get_boolean('dynamic-panel');
    showWhen(dynamicRow, settings, ['hybrid-panel-mode'], () => settings.get_boolean('hybrid-panel-mode'));
    showWhen(lengthRow, settings, ['hybrid-panel-mode', 'dynamic-panel'], isDynamic);
    showWhen(positionRow, settings, ['hybrid-panel-mode', 'dynamic-panel'], isDynamic);

    const independentRow = addSwitchRow(group, settings, 'independent-dock', _('Dock independente'),
        _('Apps fixados e lançador próprios, separados dos favoritos do GNOME'));
    const overviewRow = addSwitchRow(group, settings, 'show-independent-in-overview', _('Mostrar na visão geral'),
        _('Manter a dock à esquerda durante a visão geral'));
    showWhen(independentRow, settings, ['hybrid-panel-mode'], () => !settings.get_boolean('hybrid-panel-mode'));
    showWhen(overviewRow, settings, ['hybrid-panel-mode', 'independent-dock'], () =>
        !settings.get_boolean('hybrid-panel-mode') && settings.get_boolean('independent-dock'));

    addShortcutRow(group, window, settings);
}

function buildShapeSection(page, settings) {
    const group = addGroup(page, _('Forma e alinhamento'), _('Dock flutuante ou barra de ponta a ponta'));

    addSwitchRow(group, settings, 'full-width', _('Largura total'), _('Esticar a dock de ponta a ponta'));
    const alignRow = addSegmentedRow(group, settings, 'icon-alignment', _('Alinhamento dos ícones'),
        _('Onde os ícones ficam ao longo da barra de largura total'), [
            { name: _('Início'), value: 'START' },
            { name: _('Centro'), value: 'CENTER' },
            { name: _('Fim'), value: 'END' },
        ]);
    showWhen(alignRow, settings, ['full-width'], () => settings.get_boolean('full-width'));
}

function buildSizeSection(page, settings) {
    const group = addGroup(page, _('Margens e espaçamento'), _('Quanto espaço a dock ocupa ao redor dos ícones'));
    addGroupReset(group, settings, SIZE_KEYS);

    addSliderRow(group, settings, 'icon-spacing', _('Espaço entre ícones'), null, { lower: 0, upper: 30, step: 1 }, fmt.px);
    addSliderRow(group, settings, 'dock-height', _('Espessura'), _('Espaço extra acima e abaixo dos ícones'),
        { lower: 0, upper: 100, step: 2 }, fmt.px);

    const paddingRow = addSliderRow(group, settings, 'dock-padding', _('Margem final'),
        _('Espaço nas duas pontas da dock'), { lower: 0, upper: 150, step: 2 }, fmt.px);
    const marginRow = addSliderRow(group, settings, 'dock-margin', _('Margem da borda'),
        _('Distância até a borda da tela'), { lower: 0, upper: 50, step: 1 }, fmt.px);

    const isPanel = () => settings.get_boolean('hybrid-panel-mode');
    const isFullBar = () => settings.get_boolean('full-width') || isPanel();
    showWhen(paddingRow, settings, ['full-width', 'hybrid-panel-mode'], () => !isFullBar());
    showWhen(marginRow, settings, ['hybrid-panel-mode'], () => !isPanel());
}

function buildMonitorSection(page, settings) {
    const group = addGroup(page, _('Multi-monitor'), _('Em quais telas a dock aparece'));

    const monitorRow = addMonitorRow(group, settings);
    addSwitchRow(group, settings, 'show-on-all-monitors', _('Em todos os monitores'),
        _('Mostrar uma dock em cada tela conectada'));
    const isolateRow = addSwitchRow(group, settings, 'isolate-monitors', _('Apps por monitor'),
        _('Cada dock mostra apenas os apps abertos na sua própria tela'));

    const onAllScreens = () => settings.get_boolean('show-on-all-monitors');
    showWhen(monitorRow, settings, ['show-on-all-monitors'], () => !onAllScreens());
    showWhen(isolateRow, settings, ['show-on-all-monitors'], onAllScreens);

    const hint = new Gtk.Label({
        label: _('Sem monitores extras, a dock usa a tela principal'),
        css_classes: ['dim-label', 'caption'],
        xalign: 0,
        margin_top: 6,
    });
    group.add(hint);
}


export function buildLayoutPage(_prefs, window, settings, page) {
    buildPositionSection(page, settings);
    buildModeSection(page, settings, window);
    buildShapeSection(page, settings);
    buildSizeSection(page, settings);
    buildMonitorSection(page, settings);
}
