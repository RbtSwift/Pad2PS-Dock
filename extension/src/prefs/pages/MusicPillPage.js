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
import Gio from 'gi://Gio';
import { _ } from '../../i18n.js';

import {
    addGroup, addGroupReset, addSwitchRow, addComboRow, addChoiceCards, showWhen,
} from '../PrefsWidgets.js';


const MOUSE_KEYS = [
    'music-pill-click-action', 'music-pill-double-click-action', 'music-pill-middle-click-action',
    'music-pill-right-click-action', 'music-pill-scroll-action',
];

const CLICK_ACTIONS = () => [
    { name: _('Nada'), value: 'none' },
    { name: _('Reproduzir ou pausar'), value: 'play-pause' },
    { name: _('Próxima faixa'), value: 'next' },
    { name: _('Faixa anterior'), value: 'previous' },
    { name: _('Abrir player completo'), value: 'player' },
    { name: _('Mostrar ou ocultar player'), value: 'window' },
];


function buildPositionSection(page, settings) {
    const group = addGroup(page, _('Posição na barra'), _('Onde a pílula fica em relação aos apps'));

    const cards = addChoiceCards(group, settings, 'music-pill-position', [
        { value: 'START', icon: 'format-justify-left-symbolic', title: _('Antes dos apps'), description: _('No início da dock') },
        { value: 'END', icon: 'format-justify-right-symbolic', title: _('Depois dos apps'), description: _('No fim da dock') },
    ]);
    showWhen(cards, settings, ['show-music-pill'], () => settings.get_boolean('show-music-pill'));
}

function buildControlsSection(page, settings) {
    const group = addGroup(page, _('Controles de mídia'),
        _('O que aparece na pílula enquanto uma música toca'));

    addComboRow(group, settings, 'music-pill-progress', _('Progresso da faixa'),
        _('Onde a linha de progresso é desenhada'), [
            { name: _('Ao redor da pílula'), value: 'pill' },
            { name: _('Ao redor da capa'), value: 'art' },
            { name: _('Oculto'), value: 'none' },
        ]);
    addSwitchRow(group, settings, 'music-pill-show-prev', _('Botão anterior'), _('Aparece ao passar o ponteiro na pílula'));
    addSwitchRow(group, settings, 'music-pill-show-next', _('Botão próximo'), _('Aparece ao passar o ponteiro na pílula'));
    addSwitchRow(group, settings, 'music-pill-lyrics', _('Letras ao vivo'),
        _('Mostrar a letra da música na pílula enquanto toca. As letras vêm do lrclib.net'));

    showWhen(group, settings, ['show-music-pill'], () => settings.get_boolean('show-music-pill'));
}

function buildMouseSection(page, settings) {
    const group = addGroup(page, _('Mouse'), _('O que a pílula faz ao clicar ou rolar sobre ela'));
    addGroupReset(group, settings, MOUSE_KEYS);

    addComboRow(group, settings, 'music-pill-click-action', _('Clique'),
        _('Espera um instante para diferenciar do clique duplo, a menos que o clique duplo não faça nada'), CLICK_ACTIONS());
    addComboRow(group, settings, 'music-pill-double-click-action', _('Clique duplo'), null, CLICK_ACTIONS());
    addComboRow(group, settings, 'music-pill-middle-click-action', _('Clique do meio'), null, CLICK_ACTIONS());
    addComboRow(group, settings, 'music-pill-right-click-action', _('Clique direito'), null, CLICK_ACTIONS());
    addComboRow(group, settings, 'music-pill-scroll-action', _('Rolar'), null, [
        { name: _('Alterar volume'), value: 'volume' },
        { name: _('Avançar 5 segundos'), value: 'seek' },
        { name: _('Próxima ou faixa anterior'), value: 'track' },
        { name: _('Nada'), value: 'none' },
    ]);

    showWhen(group, settings, ['show-music-pill'], () => settings.get_boolean('show-music-pill'));
}


export function buildMusicPillPage(_prefs, _window, settings, page) {
    const group = addGroup(page, _('Pílula de música'),
        _('Tocando agora na dock: capa, controles e letras ao vivo. Funciona com Spotify, navegadores e outros tocadores'));

    const switchBox = new Gtk.Switch({ valign: Gtk.Align.CENTER });
    settings.bind('show-music-pill', switchBox, 'active', Gio.SettingsBindFlags.DEFAULT);
    group.set_header_suffix(switchBox);

    buildPositionSection(page, settings);
    buildControlsSection(page, settings);
    buildMouseSection(page, settings);
}
