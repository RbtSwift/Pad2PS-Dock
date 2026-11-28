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
import { _, ngettext } from '../../i18n.js';

import { onSettingChanged } from '../SettingsSignals.js';
import {
    fmt, addGroup, addGroupReset, addSwitchRow, addSliderRow, addComboRow, addSegmentedRow,
    addColorRow, addToggleExpander, showWhen,
} from '../PrefsWidgets.js';


const INDICATOR_KEYS = ['indicator-style', 'indicator-color-mode', 'indicator-color', 'indicator-size', 'indicator-glow'];
const BADGE_KEYS = ['notification-badge-color-mode', 'notification-badge-color'];
const ZOOM_KEYS = ['hover-zoom-factor', 'hover-zoom-smoothness', 'hover-zoom-radius', 'hover-zoom-rise', 'hover-zoom-gap-factor'];
const TWEAK_KEYS = [
    'hover-zoom-domino-tilt', 'hover-zoom-cylinder-angle', 'hover-zoom-magnetic-strength',
    'hover-zoom-jelly-stretch', 'hover-zoom-jelly-squish', 'hover-zoom-coverflow-angle',
];

const CLICK_EFFECTS = () => [
    { name: _('Nenhum'), value: 'none' },
    { name: _('Quicar'), value: 'bounce' },
    { name: _('Pular'), value: 'jump' },
    { name: _('Batida'), value: 'heartbeat' },
    { name: _('Girar'), value: 'spin' },
    { name: _('Virar'), value: 'flip' },
    { name: _('Comprimir'), value: 'squeeze' },
    { name: _('Brilho'), value: 'glow' },
    { name: _('Sacudir'), value: 'shake' },
    { name: _('Gelatina'), value: 'jelly' },
    { name: _('Tcharã'), value: 'tada' },
    { name: _('Balançar'), value: 'swing' },
    { name: _('Escurecer'), value: 'dim' },
    { name: _('Mover para cima'), value: 'move_up' },
    { name: _('Mover para baixo'), value: 'move_down' },
    { name: _('Mover para a esquerda'), value: 'move_left' },
    { name: _('Mover para a direita'), value: 'move_right' },
    { name: _('Ampliar'), value: 'enlarge' },
    { name: _('Encolher'), value: 'shrink' },
    { name: _('Rolar (roda)'), value: 'roll' },
    { name: _('Amassar (queda)'), value: 'squish' },
    { name: _('Desvanecer no zoom (fantasma)'), value: 'zoom_fade' },
    { name: _('Giro 3D (moeda)'), value: 'spin_3d' },
];

const MINIMIZE_EFFECTS = () => [
    { name: _('Lâmpada mágica'), value: 'magic-lamp' },
    { name: _('Serpente'), value: 'snake' },
    { name: _('Vórtice (buraco negro)'), value: 'crt' },
    { name: _('Origami (dobra 3D)'), value: 'origami' },
    { name: _('Gelatina (achatar e esticar)'), value: 'jelly' },
    { name: _('Nenhum'), value: 'none' },
];

const ZOOM_STYLES = () => [
    { name: _('Fluido'), value: 'fluid' },
    { name: _('Dominó'), value: 'domino' },
    { name: _('Cilindro'), value: 'cylinder' },
    { name: _('Magnético'), value: 'magnetic' },
    { name: _('Gelatina'), value: 'jelly' },
    { name: _('Coverflow'), value: 'coverflow' },
];


function buildSizeSection(page, settings) {
    const group = addGroup(page, _('Tamanho dos ícones'), _('O tamanho base dos apps na dock'));

    addSliderRow(group, settings, 'icon-size', _('Tamanho'), null, { lower: 16, upper: 128, step: 2 }, fmt.px);
}

function buildZoomSection(page, settings) {
    const group = addGroup(page, _('Zoom ao passar o ponteiro'),
        _('Os ícones crescem quando o ponteiro passa sobre eles'));

    addGroupReset(group, settings, ['hover-zoom-style', ...ZOOM_KEYS]);
    addSwitchRow(group, settings, 'hover-zoom', _('Ampliar ao passar o ponteiro'));
    const styleRow = addComboRow(group, settings, 'hover-zoom-style', _('Movimento'), _('A forma da onda'), ZOOM_STYLES());
    addSliderRow(group, settings, 'hover-zoom-factor', _('Escala'), _('Tamanho máximo que um ícone alcança'),
        { lower: 1.1, upper: 3, step: 0.1 }, fmt.times);
    addSliderRow(group, settings, 'hover-zoom-smoothness', _('Suavidade'), _('Quão suavemente os ícones seguem o ponteiro'),
        { lower: 0.1, upper: 0.5, step: 0.02 }, value => value.toFixed(2));
    addSliderRow(group, settings, 'hover-zoom-radius', _('Alcance'), _('Quantos vizinhos reagem'),
        { lower: 2, upper: 5.5, step: 0.25 }, value => value.toFixed(2));
    addSliderRow(group, settings, 'hover-zoom-rise', _('Elevar'), _('O quanto os ícones sobem em direção ao ponteiro'),
        { lower: 0, upper: 45, step: 2 }, fmt.px);
    addSwitchRow(group, settings, 'hover-zoom-width', _('Abrir espaço'), _('Os vizinhos se afastam para o ícone ampliado'));
    const gapRow = addSliderRow(group, settings, 'hover-zoom-gap-factor', _('Força do empurrão'), null,
        { lower: 1, upper: 4, step: 0.1 }, value => value.toFixed(1));
    addSwitchRow(group, settings, 'hover-animation', _('Animação ao passar o ponteiro'),
        _('Realce suave quando o zoom está desligado'));

    const isZoom = () => settings.get_boolean('hover-zoom');
    for (const row of [styleRow, gapRow]) showWhen(row, settings, ['hover-zoom'], isZoom);

    const tweakGroup = addGroup(page, _('Detalhes do movimento'),
        _('Ajustes finos que só aparecem no estilo escolhido'));
    addGroupReset(tweakGroup, settings, TWEAK_KEYS);

    const style = () => settings.get_string('hover-zoom-style');
    const tweaks = [
        ['domino', addSliderRow(tweakGroup, settings, 'hover-zoom-domino-tilt', _('Inclinar'), null,
            { lower: 2, upper: 40, step: 1 }, fmt.deg)],
        ['cylinder', addSliderRow(tweakGroup, settings, 'hover-zoom-cylinder-angle', _('Curva'), null,
            { lower: 10, upper: 60, step: 2 }, fmt.deg)],
        ['magnetic', addSliderRow(tweakGroup, settings, 'hover-zoom-magnetic-strength', _('Puxar'),
            _('Com que força os ícones se prendem ao ponteiro'), { lower: 0, upper: 40, step: 1 }, fmt.px)],
        ['jelly', addSliderRow(tweakGroup, settings, 'hover-zoom-jelly-stretch', _('Esticar'), null,
            { lower: 0.1, upper: 1.5, step: 0.05 }, fmt.fraction)],
        ['jelly', addSliderRow(tweakGroup, settings, 'hover-zoom-jelly-squish', _('Achatar'), null,
            { lower: 0.1, upper: 0.9, step: 0.05 }, fmt.fraction)],
        ['coverflow', addSliderRow(tweakGroup, settings, 'hover-zoom-coverflow-angle', _('Ângulo do cartão'), null,
            { lower: 15, upper: 65, step: 2 }, fmt.deg)],
    ];
    for (const [styleId, row] of tweaks) {
        showWhen(row, settings, ['hover-zoom', 'hover-zoom-style'], () => isZoom() && style() === styleId);
    }
}

function buildAnimationSection(page, settings) {
    const group = addGroup(page, _('Animações de abrir e minimizar'));

    addComboRow(group, settings, 'click-effect', _('Ao clicar'), _('Como o ícone reage ao clique'), CLICK_EFFECTS());
    addComboRow(group, settings, 'minimize-effect', _('Minimizar'), _('Como as janelas voam para a dock'), MINIMIZE_EFFECTS());
    const speedRow = addSliderRow(group, settings, 'window-effect-speed', _('Duração de minimizar'), null,
        { lower: 100, upper: 1500, step: 25 }, fmt.ms);
    addSwitchRow(group, settings, 'minimized-thumbnails', _('Minimizar em miniaturas'),
        _('Janelas minimizadas ganham prévia ao vivo na dock, ao lado da lixeira'));
    showWhen(speedRow, settings, ['minimize-effect'],
        () => settings.get_string('minimize-effect') !== 'none');
}

function buildIndicatorSection(page, settings) {
    const group = addGroup(page, _('Indicadores de apps abertos'), _('Como a dock mostra o que está rodando'));

    const indicator = addToggleExpander(group, settings, 'show-running-indicators', _('Indicador de app aberto'),
        _('Uma marca embaixo de cada app com janelas'));
    addComboRow(indicator, settings, 'indicator-style', _('Estilo'), null, [
        { name: _('Ponto'), value: 'dot' },
        { name: _('Dash'), value: 'dash' },
        { name: _('Linha'), value: 'line' },
        { name: _('Quadrado'), value: 'square' },
        { name: _('Dinâmico'), value: 'windows' },
    ]);
    addSegmentedRow(indicator, settings, 'indicator-color-mode', _('Cor'), null, [
        { name: _('Do ícone'), value: 'dominant' },
        { name: _('Personalizado'), value: 'custom' },
    ]);

    const colorRow = addColorRow(indicator, settings, 'indicator-color', _('Cor personalizada'));
    showWhen(colorRow, settings, ['indicator-color-mode'],
        () => settings.get_string('indicator-color-mode') === 'custom');
    addSliderRow(indicator, settings, 'indicator-size', _('Tamanho do indicador'), null,
        { lower: 2, upper: 12, step: 1 }, fmt.px);
    addSwitchRow(indicator, settings, 'indicator-glow', _('Brilho'), _('Uma luz suave ao redor do indicador'));

    const badge = addToggleExpander(group, settings, 'show-notification-badges', _('Avisos de notificação'),
        _('Um ponto colorido quando o app tem notificações novas'));
    addSegmentedRow(badge, settings, 'notification-badge-color-mode', _('Cor do aviso'), null, [
        { name: _('Destaque'), value: 'accent' },
        { name: _('Personalizado'), value: 'custom' },
    ]);
    const badgeColorRow = addColorRow(badge, settings, 'notification-badge-color', _('Cor personalizada'));
    showWhen(badgeColorRow, settings, ['notification-badge-color-mode'],
        () => settings.get_string('notification-badge-color-mode') === 'custom');

    addSliderRow(group, settings, 'tooltip-opacity', _('Opacidade da caixa de prévia'),
        _('Fundo do nome e da prévia que aparecem ao passar o ponteiro'),
        { lower: 0, upper: 100, step: 5 }, fmt.percent);

    const resetRow = new Adw.ActionRow({
        title: _('Voltar ao indicador padrão'),
        subtitle: _('Restaura estilo, cor e tamanho do indicador'),
    });
    const resetButton = new Gtk.Button({ label: _('Restaurar'), valign: Gtk.Align.CENTER });
    resetButton.connect('clicked', () => {
        for (const key of [...INDICATOR_KEYS, ...BADGE_KEYS]) settings.reset(key);
    });
    resetRow.add_suffix(resetButton);
    group.add(resetRow);
}

function buildFoldersSection(page, settings) {
    const group = addGroup(page, _('Pastas de aplicativos na dock'),
        _('Pastas criadas ao arrastar um app sobre outro. O conteúdo é editado na própria dock'));

    const row = new Adw.ActionRow({
        title: _('Pastas na dock'),
        subtitle: _('Nenhuma pasta criada'),
    });
    const clearButton = new Gtk.Button({
        label: _('Limpar pastas'),
        valign: Gtk.Align.CENTER,
        css_classes: ['destructive-action'],
    });
    clearButton.connect('clicked', () => settings.set_string('app-folders', '[]'));
    row.add_suffix(clearButton);
    group.add(row);

    const sync = () => {
        let folders = [];
        try {
            folders = JSON.parse(settings.get_string('app-folders') || '[]');
        } catch (_e) {
            folders = [];
        }
        const count = Array.isArray(folders) ? folders.length : 0;
        row.subtitle = count === 0
            ? _('Nenhuma pasta criada')
            : ngettext('%d pasta criada', '%d pastas criadas', count).format(count);
        clearButton.sensitive = count > 0;
    };
    onSettingChanged(settings, 'app-folders', sync);
    sync();
}


export function buildIconsPage(_prefs, _window, settings, page) {
    buildSizeSection(page, settings);
    buildZoomSection(page, settings);
    buildAnimationSection(page, settings);
    buildIndicatorSection(page, settings);
    buildFoldersSection(page, settings);
}
