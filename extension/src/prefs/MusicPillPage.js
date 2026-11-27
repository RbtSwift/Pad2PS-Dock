/*
* Pad2PS Dock — modification by the Pad2PS team (RbtSwift), 2026.
* Based on the Dhruva engine <https://github.com/NarkAgni/dhruva>.
*
* Dhruva GNOME Extension
* Copyright (C) 2026 NarkAgni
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

import { hostPage, addGroup, addGroupReset, addChoiceCards, addComboRow, addSwitchRow, showWhen } from './PrefsWidgets.js';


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


export function buildMusicPillPage(window, settings, host = null) {
    const page = hostPage(window, host, _('Pílula de música'), 'audio-x-generic-symbolic');

    const pillGroup = addGroup(page, _('Pílula de música'),
        _('Tocando agora na dock: capa, controles e letras ao vivo. Funciona com Spotify, navegadores e outros tocadores'));
    const enableSwitch = new Gtk.Switch({ valign: Gtk.Align.CENTER });
    settings.bind('show-music-pill', enableSwitch, 'active', Gio.SettingsBindFlags.DEFAULT);
    pillGroup.set_header_suffix(enableSwitch);

    const placeGroup = addGroup(page, _('Posição'));
    addChoiceCards(placeGroup, settings, 'music-pill-position', [
        { value: 'START', icon: 'format-justify-left-symbolic', title: _('Antes dos apps'), description: _('No início da dock') },
        { value: 'END', icon: 'format-justify-right-symbolic', title: _('Depois dos apps'), description: _('No fim da dock') },
    ]);
    showWhen(placeGroup, settings, ['show-music-pill'], () => settings.get_boolean('show-music-pill'));

    const lookGroup = addGroup(page, _('Aparência'));
    addComboRow(lookGroup, settings, 'music-pill-progress', _('Progresso da faixa'), _('Onde a linha de progresso é desenhada'), [
        { name: _('Ao redor da pílula'), value: 'pill' },
        { name: _('Ao redor da capa'), value: 'art' },
        { name: _('Oculto'), value: 'none' },
    ]);
    addSwitchRow(lookGroup, settings, 'music-pill-show-prev', _('Anterior'), _('Aparece ao passar o ponteiro na pílula'));
    addSwitchRow(lookGroup, settings, 'music-pill-show-next', _('Próximo'), _('Aparece ao passar o ponteiro na pílula'));
    addSwitchRow(lookGroup, settings, 'music-pill-lyrics', _('Letras ao vivo'), _('Mostrar a letra da música na pílula enquanto toca. As letras vêm do lrclib.net'));

    const mouseGroup = addGroup(page, _('Mouse'), _('O que a pílula faz ao clicar ou rolar sobre ela'));
    addGroupReset(mouseGroup, settings, MOUSE_KEYS);
    addComboRow(mouseGroup, settings, 'music-pill-click-action', _('Clique'),
        _('Espera um instante para diferenciar do clique duplo, a menos que o clique duplo não faça nada'), CLICK_ACTIONS());
    addComboRow(mouseGroup, settings, 'music-pill-double-click-action', _('Clique duplo'), null, CLICK_ACTIONS());
    addComboRow(mouseGroup, settings, 'music-pill-middle-click-action', _('Clique do meio'), null, CLICK_ACTIONS());
    addComboRow(mouseGroup, settings, 'music-pill-right-click-action', _('Clique direito'), null, CLICK_ACTIONS());
    addComboRow(mouseGroup, settings, 'music-pill-scroll-action', _('Rolar'), null, [
        { name: _('Alterar volume'), value: 'volume' },
        { name: _('Avançar 5 segundos'), value: 'seek' },
        { name: _('Próxima ou faixa anterior'), value: 'track' },
        { name: _('Nada'), value: 'none' },
    ]);

    for (const group of [lookGroup, mouseGroup])
        showWhen(group, settings, ['show-music-pill'], () => settings.get_boolean('show-music-pill'));

    if (!host) window.add(page);
}