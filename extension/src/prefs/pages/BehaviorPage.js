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
import GLib from 'gi://GLib';
import { _ } from '../../i18n.js';

import { onSettingChanged } from '../SettingsSignals.js';
import {
    fmt, addGroup, addGroupReset, addSwitchRow, addSliderRow, addComboRow, showWhen,
} from '../PrefsWidgets.js';
import { addShortcutRow } from './Common.js';


const HIDE_TIMING_KEYS = ['hide-delay', 'unhide-delay', 'edge-dwell-delay', 'autohide-animation-speed'];
const QUICK_LAUNCH_KEYS = [
    'quick-launch-accel-1', 'quick-launch-accel-2', 'quick-launch-accel-3',
    'quick-launch-accel-4', 'quick-launch-accel-5', 'quick-launch-accel-6',
    'quick-launch-accel-7', 'quick-launch-accel-8', 'quick-launch-accel-9',
];

const HIDE_MODES = () => [
    { name: _('Nunca'), value: 'none', hint: _('A dock está sempre visível, só se esconde em tela cheia') },
    { name: _('Inteligente'), value: 'intelligent', hint: _('Oculta quando a janela ativa toca a dock') },
    { name: _('Desviar das janelas'), value: 'dodge-all', hint: _('Oculta quando qualquer janela toca a dock') },
    { name: _('Maximizado'), value: 'maximized', hint: _('Oculta quando uma janela é maximizada') },
    { name: _('Sempre'), value: 'always', hint: _('Fica oculta até você alcançar a borda da tela') },
];

const FULLSCREEN_MODES = () => [
    { name: _('Mostrar'), value: 'show', hint: _('Aparece na borda da tela como na área de trabalho') },
    { name: _('Com atraso'), value: 'delayed', hint: _('Precisa de um empurrão mais longo na borda da tela') },
    { name: _('Oculto'), value: 'hidden', hint: _('Fica oculta até o app sair da tela cheia') },
];

const NEW_WINDOW_ACTIONS = () => [
    { name: _('Ctrl + clique'), value: 'ctrl-click' },
    { name: _('Clique do meio'), value: 'middle-click' },
    { name: _('Ambos'), value: 'both' },
];


function buildVisibilitySection(page, settings) {
    const group = addGroup(page, _('Visibilidade'), _('Quando a dock sai do caminho'));

    const bindHint = (row, key, modes) => {
        const syncHint = () => {
            const mode = modes().find(entry => entry.value === settings.get_string(key));
            row.subtitle = mode ? mode.hint : '';
        };
        syncHint();
        onSettingChanged(settings, key, syncHint);
    };

    const hideRow = addComboRow(group, settings, 'hide-mode', _('Modo de visibilidade'), null, HIDE_MODES());
    bindHint(hideRow, 'hide-mode', HIDE_MODES);

    const isAutoHide = () => settings.get_string('hide-mode') !== 'none';
    const isSmartHide = () => settings.get_string('hide-mode') === 'intelligent';

    const peekRow = addSliderRow(group, settings, 'autohide-peek', _('Sensibilidade da borda'),
        _('Parte da dock que fica na tela ao ocultar'), { lower: 0, upper: 24, step: 1 }, fmt.px);
    showWhen(peekRow, settings, ['hide-mode'], isAutoHide);

    const fullscreenRow = addComboRow(group, settings, 'fullscreen-mode', _('Em tela cheia'), null, FULLSCREEN_MODES());
    bindHint(fullscreenRow, 'fullscreen-mode', FULLSCREEN_MODES);

    const fullscreenDelayRow = addSliderRow(group, settings, 'fullscreen-reveal-delay',
        _('Empurrão na borda em tela cheia'), _('Nunca menor que o empurrão normal da borda'),
        { lower: 300, upper: 1500, step: 50 }, fmt.ms);
    showWhen(fullscreenDelayRow, settings, ['hide-mode', 'fullscreen-mode'],
        () => isSmartHide() && settings.get_string('fullscreen-mode') === 'delayed');

    const pointerRow = new Adw.ActionRow({
        title: _('Jogos e ponteiros ocultos'),
        subtitle: _('Apps que ocultam o ponteiro, como a maioria dos jogos e players de vídeo, não trazem a dock. Para jogos com ponteiro próprio, escolha Oculto em Tela cheia'),
    });
    group.add(pointerRow);
    showWhen(pointerRow, settings, ['hide-mode'], isAutoHide);

    const timingGroup = addGroup(page, _('Atrasos'), _('Quanto tempo a dock espera antes de aparecer ou sumir'));
    addGroupReset(timingGroup, settings, HIDE_TIMING_KEYS);
    addSliderRow(timingGroup, settings, 'hide-delay', _('Ocultar depois de'), null, { lower: 0, upper: 2000, step: 50 }, fmt.ms);
    addSliderRow(timingGroup, settings, 'unhide-delay', _('Mostrar depois de'), null, { lower: 0, upper: 2000, step: 50 }, fmt.ms);
    addSliderRow(timingGroup, settings, 'edge-dwell-delay', _('Empurrão na borda'),
        _('Quanto tempo manter o ponteiro na borda'), { lower: 0, upper: 1500, step: 50 }, fmt.ms);
    addSliderRow(timingGroup, settings, 'autohide-animation-speed', _('Duração do deslize'), null,
        { lower: 50, upper: 1000, step: 25 }, fmt.ms);
    showWhen(timingGroup, settings, ['hide-mode'], isAutoHide);
}

function buildPreviewSection(page, settings) {
    const group = addGroup(page, _('Pré-visualizações de janelas'),
        _('Miniaturas que aparecem ao passar o ponteiro num app aberto'));

    addSwitchRow(group, settings, 'show-apps-preview', _('Prévia ao passar o ponteiro'),
        _('Miniaturas de janelas acima do ícone'));
    addSwitchRow(group, settings, 'click-window-picker', _('Escolher janela ao clicar'),
        _('Clique num app com várias janelas para escolher qual abrir'));
    addSliderRow(group, settings, 'context-menu-size', _('Largura das miniaturas'), null,
        { lower: 100, upper: 500, step: 10 }, fmt.px);
    addSliderRow(group, settings, 'big-preview-size', _('Prévia grande'), _('Fração da tela para a prévia grande'),
        { lower: 20, upper: 100, step: 5 }, fmt.percent);
    addSwitchRow(group, settings, 'peek-effect', _('Espiar'),
        _('Desbotar as outras janelas ao passar o ponteiro em uma miniatura'));
    const peekSpeedRow = addSliderRow(group, settings, 'peek-animation-speed', _('Desvanecer ao espiar'), null,
        { lower: 200, upper: 3000, step: 50 }, fmt.ms);
    showWhen(peekSpeedRow, settings, ['peek-effect'], () => settings.get_boolean('peek-effect'));
}

function buildPointerSection(page, settings) {
    const group = addGroup(page, _('Cliques e rolagem'));

    addComboRow(group, settings, 'new-window-action', _('Nova janela'),
        _('Abrir outra janela de um app'), NEW_WINDOW_ACTIONS());
    addSwitchRow(group, settings, 'enable-context-menu', _('Menu de contexto do clique direito'),
        _('Mostrar o menu de contexto ao clicar com o botão direito nos ícones da dock. O botão da grade de apps sempre mantém o menu'));
    addSwitchRow(group, settings, 'scroll-action-dock', _('Rolar na dock'), _('Trocar de área de trabalho'));
    addSwitchRow(group, settings, 'scroll-action-app', _('Rolar no ícone'), _('Alternar entre as janelas desse app'));

    const appsGroup = addGroup(page, _('Apps na dock'));
    addSwitchRow(appsGroup, settings, 'show-unpinned-apps', _('Apps abertos'),
        _('Mostrar também apps abertos que não estão fixados'));
    addSwitchRow(appsGroup, settings, 'isolate-workspaces', _('Apenas esta área de trabalho'),
        _('Mostrar apenas apps abertos na área de trabalho atual'));
    addSwitchRow(appsGroup, settings, 'lock-icons', _('Travar ordem'), _('Impedir que os ícones sejam arrastados'));
}

function buildShortcutSection(page, settings, window) {
    const group = addGroup(page, _('Atalhos'), _('Launcher de teclado para a dock'));

    addSwitchRow(group, settings, 'quick-launch-enabled', _('Lançamento rápido'),
        _('Super + 1–9 abre os nove primeiros apps da dock. Desative para usar essas teclas nos atalhos do GNOME'));

    const launchRow = new Adw.ActionRow({
        title: _('Teclas do lançamento rápido'),
        subtitle: _('Super + 1 até Super + 9, na ordem em que os apps aparecem'),
    });
    const launchReset = new Gtk.Button({ label: _('Restaurar'), valign: Gtk.Align.CENTER });
    launchReset.connect('clicked', () => {
        for (const key of QUICK_LAUNCH_KEYS) {
            settings.reset(key);
        }
    });
    const syncLaunch = () => {
        launchReset.set_sensitive(QUICK_LAUNCH_KEYS.some(key =>
            settings.get_strv(key).join() !== settings.get_default_value(key).deep_unpack().join()));
    };
    for (const key of QUICK_LAUNCH_KEYS) onSettingChanged(settings, key, syncLaunch);
    syncLaunch();
    launchRow.add_suffix(launchReset);
    group.add(launchRow);

    addShortcutRow(group, window, settings);
}


export function buildBehaviorPage(_prefs, window, settings, page) {
    buildVisibilitySection(page, settings);
    buildPreviewSection(page, settings);
    buildPointerSection(page, settings);
    buildShortcutSection(page, settings, window);
}
