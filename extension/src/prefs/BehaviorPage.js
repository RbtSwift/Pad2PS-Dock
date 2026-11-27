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
import { gettext as _ } from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import { onSettingChanged } from './SettingsSignals.js';
import {
    fmt, addGroup, addGroupReset, showWhen, addSwitchRow, addSliderRow, addComboRow,
    hostPage,
} from './PrefsWidgets.js';


const HIDE_TIMING_KEYS = ['hide-delay', 'unhide-delay', 'edge-dwell-delay', 'autohide-animation-speed'];
const ZOOM_KEYS = ['hover-zoom-factor', 'hover-zoom-smoothness', 'hover-zoom-radius', 'hover-zoom-rise', 'hover-zoom-gap-factor'];
const TWEAK_KEYS = [
    'hover-zoom-domino-tilt', 'hover-zoom-cylinder-angle', 'hover-zoom-magnetic-strength',
    'hover-zoom-jelly-stretch', 'hover-zoom-jelly-squish', 'hover-zoom-coverflow-angle',
];

const HIDE_MODES = () => [
    { name: _('Inteligente'), value: 'intelligent', hint: _('Oculta quando a janela ativa toca a dock') },
    { name: _('Desviar das janelas'), value: 'dodge-all', hint: _('Oculta quando qualquer janela toca a dock') },
    { name: _('Maximizado'), value: 'maximized', hint: _('Oculta quando uma janela é maximizada') },
    { name: _('Sempre'), value: 'always', hint: _('Fica oculta até você alcançar a borda da tela') },
    { name: _('Nunca'), value: 'none', hint: _('A dock está sempre visível') },
];

const FULLSCREEN_MODES = () => [
    { name: _('Mostrar'), value: 'show', hint: _('Aparece na borda da tela como na área de trabalho') },
    { name: _('Com atraso'), value: 'delayed', hint: _('Precisa de um empurrão mais longo na borda da tela') },
    { name: _('Oculto'), value: 'hidden', hint: _('Fica oculta até o app sair da tela cheia') },
];

const CLICK_EFFECTS = () => [
    { name: _('Nenhum'), value: 'none' },
    { name: _('Quicar'), value: 'bounce' },
    { name: _('Pular'), value: 'jump' },
    { name: _('Batida'), value: 'heartbeat' },
    { name: _('Girar'), value: 'spin' },
    { name: _('Girar'), value: 'flip' },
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


export function buildBehaviorPage(window, settings, host = null) {
    const page = hostPage(window, host, _('Comportamento'), 'applications-engineering-symbolic');

    const bindModeHint = (row, key, modes) => {
        const syncHint = () => {
            const mode = modes().find(m => m.value === settings.get_string(key));
            row.subtitle = mode ? mode.hint : '';
        };
        syncHint();
        onSettingChanged(settings, key, syncHint);
    };

    const isSmartHide = () => settings.get_string('hide-mode') === 'intelligent';

    const hideGroup = addGroup(page, _('Ocultar automaticamente'), _('Quando a dock sai do caminho'));
    const hideRow = addComboRow(hideGroup, settings, 'hide-mode', _('Ocultar'), null, HIDE_MODES());
    bindModeHint(hideRow, 'hide-mode', HIDE_MODES);

    const isAutoHide = () => settings.get_string('hide-mode') !== 'none';

    const peekRow = addSliderRow(hideGroup, settings, 'autohide-peek', _('Permanece visível'),
        _('Parte da dock que fica na tela ao ocultar'), { lower: 0, upper: 24, step: 1 }, fmt.px);
    showWhen(peekRow, settings, ['hide-mode'], isAutoHide);

    const fullscreenRow = addComboRow(hideGroup, settings, 'fullscreen-mode', _('Em tela cheia'), null, FULLSCREEN_MODES());
    bindModeHint(fullscreenRow, 'fullscreen-mode', FULLSCREEN_MODES);
    showWhen(fullscreenRow, settings, ['hide-mode'], isSmartHide);

    const fullscreenDelayRow = addSliderRow(hideGroup, settings, 'fullscreen-reveal-delay', _('Empurrão na borda em tela cheia'),
        _('Nunca menor que o empurrão normal da borda'), { lower: 300, upper: 1500, step: 50 }, fmt.ms);
    showWhen(fullscreenDelayRow, settings, ['hide-mode', 'fullscreen-mode'],
        () => isSmartHide() && settings.get_string('fullscreen-mode') === 'delayed');

    const pointerRow = new Adw.ActionRow({
        title: _('Jogos e ponteiros ocultos'),
        subtitle: _('Apps que ocultam o ponteiro, como a maioria dos jogos e players de vídeo, não trazem a dock. Para jogos com ponteiro próprio, escolha Oculto em Tela cheia'),
    });
    hideGroup.add(pointerRow);
    showWhen(pointerRow, settings, ['hide-mode'], isAutoHide);

    const timingGroup = addGroup(page, _('Tempo de ocultação'));
    addGroupReset(timingGroup, settings, HIDE_TIMING_KEYS);
    addSliderRow(timingGroup, settings, 'hide-delay', _('Ocultar depois de'), null, { lower: 0, upper: 2000, step: 50 }, fmt.ms);
    addSliderRow(timingGroup, settings, 'unhide-delay', _('Mostrar depois de'), null, { lower: 0, upper: 2000, step: 50 }, fmt.ms);
    addSliderRow(timingGroup, settings, 'edge-dwell-delay', _('Empurrão na borda'), _('Quanto tempo manter o ponteiro na borda'),
        { lower: 0, upper: 1500, step: 50 }, fmt.ms);
    addSliderRow(timingGroup, settings, 'autohide-animation-speed', _('Duração do deslize'), null,
        { lower: 50, upper: 1000, step: 25 }, fmt.ms);
    showWhen(timingGroup, settings, ['hide-mode'], isAutoHide);

    const animGroup = addGroup(page, _('Animações'));
    addComboRow(animGroup, settings, 'click-effect', _('Ao clicar'), _('Como o ícone reage ao clique'), CLICK_EFFECTS());
    addComboRow(animGroup, settings, 'minimize-effect', _('Minimizar'), _('Como as janelas voam para a dock'), [
        { name: _('Lâmpada mágica'), value: 'magic-lamp' },
        { name: _('Serpente'), value: 'snake' },
        { name: _('Vórtice (buraco negro)'), value: 'crt' },
        { name: _('Origami (dobra 3D)'), value: 'origami' },
        { name: _('Gelatina (achatar e esticar)'), value: 'jelly' },
        { name: _('Nenhum'), value: 'none' },
    ]);
    const minimizeSpeedRow = addSliderRow(animGroup, settings, 'window-effect-speed', _('Duração de minimizar'), null,
        { lower: 100, upper: 1500, step: 25 }, fmt.ms);
    showWhen(minimizeSpeedRow, settings, ['minimize-effect'], () => settings.get_string('minimize-effect') !== 'none');
    addSwitchRow(animGroup, settings, 'minimized-thumbnails', _('Minimizar em miniaturas'),
        _('Janelas minimizadas ganham prévia ao vivo na dock, ao lado da lixeira'));

    const isZoom = () => settings.get_boolean('hover-zoom');
    const zoomStyle = () => settings.get_string('hover-zoom-style');
    const zoomSwitchKeys = ['hover-zoom'];

    const highlightRow = addSwitchRow(animGroup, settings, 'hover-animation', _('Animação ao passar o ponteiro'),
        _('Animar o fundo do ícone sob o ponteiro'));
    showWhen(highlightRow, settings, zoomSwitchKeys, () => !isZoom());

    const zoomGroup = addGroup(page, _('Zoom ao passar o ponteiro'), _('Os ícones crescem quando o ponteiro passa sobre eles'));
    addSwitchRow(zoomGroup, settings, 'hover-zoom', _('Ampliar ao passar o ponteiro'));
    addGroupReset(zoomGroup, settings, ['hover-zoom-style', ...ZOOM_KEYS]);

    const zoomRows = [
        addComboRow(zoomGroup, settings, 'hover-zoom-style', _('Movimento'), _('A forma da onda'), [
            { name: _('Fluido'), value: 'fluid' },
            { name: _('Dominó'), value: 'domino' },
            { name: _('Cilindro'), value: 'cylinder' },
            { name: _('Magnético'), value: 'magnetic' },
            { name: _('Gelatina'), value: 'jelly' },
            { name: _('Coverflow'), value: 'coverflow' },
        ]),
        addSliderRow(zoomGroup, settings, 'hover-zoom-factor', _('Zoom'), _('Tamanho máximo que um ícone alcança'),
            { lower: 1.1, upper: 3, step: 0.1 }, fmt.times),
        addSliderRow(zoomGroup, settings, 'hover-zoom-smoothness', _('Suavidade'), _('Quão suavemente os ícones seguem o ponteiro'),
            { lower: 0.1, upper: 0.5, step: 0.02 }, value => value.toFixed(2)),
        addSliderRow(zoomGroup, settings, 'hover-zoom-radius', _('Espalhar'), _('Quantos vizinhos reagem'),
            { lower: 2, upper: 5.5, step: 0.25 }, value => value.toFixed(2)),
        addSliderRow(zoomGroup, settings, 'hover-zoom-rise', _('Elevar'), _('O quanto os ícones sobem em direção ao ponteiro'),
            { lower: 0, upper: 45, step: 2 }, fmt.px),
        addSwitchRow(zoomGroup, settings, 'hover-zoom-width', _('Abrir espaço'), _('Os vizinhos se afastam para o ícone ampliado')),
    ];
    for (const row of zoomRows) showWhen(row, settings, zoomSwitchKeys, isZoom);

    const gapRow = addSliderRow(zoomGroup, settings, 'hover-zoom-gap-factor', _('Força do empurrão'), null,
        { lower: 1, upper: 3, step: 0.1 }, fmt.times);
    showWhen(gapRow, settings, [...zoomSwitchKeys, 'hover-zoom-width'],
        () => isZoom() && settings.get_boolean('hover-zoom-width'));

    const tweakGroup = addGroup(page, _('Detalhes do movimento'));
    addGroupReset(tweakGroup, settings, TWEAK_KEYS);
    const tweaks = [
        ['domino', addSliderRow(tweakGroup, settings, 'hover-zoom-domino-tilt', _('Inclinar'), null, { lower: 2, upper: 40, step: 1 }, fmt.deg)],
        ['cylinder', addSliderRow(tweakGroup, settings, 'hover-zoom-cylinder-angle', _('Curva'), null, { lower: 10, upper: 60, step: 2 }, fmt.deg)],
        ['magnetic', addSliderRow(tweakGroup, settings, 'hover-zoom-magnetic-strength', _('Puxar'), _('Com que força os ícones se prendem ao ponteiro'),
            { lower: 2, upper: 30, step: 1 }, fmt.px)],
        ['jelly', addSliderRow(tweakGroup, settings, 'hover-zoom-jelly-stretch', _('Esticar'), null, { lower: 0.1, upper: 1.5, step: 0.05 }, fmt.fraction)],
        ['jelly', addSliderRow(tweakGroup, settings, 'hover-zoom-jelly-squish', _('Achatar'), null, { lower: 0.1, upper: 0.9, step: 0.05 }, fmt.fraction)],
        ['coverflow', addSliderRow(tweakGroup, settings, 'hover-zoom-coverflow-angle', _('Ângulo do cartão'), null, { lower: 15, upper: 65, step: 2 }, fmt.deg)],
    ];
    const zoomKeys = [...zoomSwitchKeys, 'hover-zoom-style'];
    for (const [style, row] of tweaks) showWhen(row, settings, zoomKeys, () => isZoom() && zoomStyle() === style);
    showWhen(tweakGroup, settings, zoomKeys, () => isZoom() && tweaks.some(([style]) => style === zoomStyle()));

    const previewGroup = addGroup(page, _('Prévias de janelas'));
    addSwitchRow(previewGroup, settings, 'show-apps-preview', _('Prévia ao passar o ponteiro'), _('Miniaturas de janelas acima do ícone'));
    addSwitchRow(previewGroup, settings, 'click-window-picker', _('Escolher janela ao clicar'),
        _('Clicar em um app com várias janelas mostra as prévias para escolher'));
    addSliderRow(previewGroup, settings, 'context-menu-size', _('Largura das miniaturas'), null, { lower: 100, upper: 500, step: 10 }, fmt.px);
    addSliderRow(previewGroup, settings, 'big-preview-size', _('Prévia grande'), _('Fração da tela para a prévia grande'),
        { lower: 40, upper: 95, step: 5 }, fmt.percent);
    addSwitchRow(previewGroup, settings, 'peek-effect', _('Espiar'), _('Desbotar as outras janelas ao passar o ponteiro em uma miniatura'));
    const peekSpeedRow = addSliderRow(previewGroup, settings, 'peek-animation-speed', _('Desvanecer ao espiar'), null,
        { lower: 200, upper: 3000, step: 50 }, fmt.ms);
    showWhen(peekSpeedRow, settings, ['peek-effect'], () => settings.get_boolean('peek-effect'));

    const utilGroup = addGroup(page, _('Mouse e teclado'));
    addComboRow(utilGroup, settings, 'new-window-action', _('Nova janela'), _('Abrir outra janela de um app'), [
        { name: _('Ctrl + clique'), value: 'ctrl-click' },
        { name: _('Clique do meio'), value: 'middle-click' },
        { name: _('Ambos'), value: 'both' },
    ]);
    addSwitchRow(utilGroup, settings, 'enable-context-menu', _('Menu de contexto do clique direito'),
        _('Mostrar o menu de contexto ao clicar com o botão direito nos ícones da dock. O botão da grade de apps sempre mantém o menu'));
    addSwitchRow(utilGroup, settings, 'scroll-action-dock', _('Rolar na dock'), _('Trocar de área de trabalho'));
    addSwitchRow(utilGroup, settings, 'scroll-action-app', _('Rolar no ícone'), _('Alternar entre as janelas desse app'));
    addSwitchRow(utilGroup, settings, 'quick-launch-enabled', _('Lançamento rápido'),
        _('Super + 1–9 abre os nove primeiros apps da dock. Desative para usar essas teclas nos atalhos do GNOME'));

    const appsGroup = addGroup(page, _('Apps na dock'));
    addSwitchRow(appsGroup, settings, 'show-unpinned-apps', _('Apps abertos'), _('Mostrar também apps abertos que não estão fixados'));
    addSwitchRow(appsGroup, settings, 'isolate-workspaces', _('Apenas esta área de trabalho'), _('Mostrar apenas apps abertos na área de trabalho atual'));
    addSwitchRow(appsGroup, settings, 'lock-icons', _('Travar ordem'), _('Impedir que os ícones sejam arrastados'));

    if (!host) window.add(page);
}