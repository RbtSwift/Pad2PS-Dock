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

import { onSettingChanged } from '../SettingsSignals.js';
import {
    fmt, addGroup, addGroupReset, addSwitchRow, addSliderRow, addComboRow, addSegmentedRow,
    addColorRow, addToggleExpander, showWhen,
} from '../PrefsWidgets.js';


const THEMES = () => [
    { name: _('Cor personalizada'), value: 'default' },
    { name: _('Cor do papel de parede'), value: 'chameleon' },
    { name: _('Carbono'), value: 'carbon' },
    { name: _('Nord'), value: 'nord' },
    { name: _('Catppuccin Mocha'), value: 'catppuccin' },
    { name: _('Gruvbox Escuro'), value: 'gruvbox' },
    { name: _('Vidro Cinza'), value: 'ash' },
    { name: _('Dracula'), value: 'dracula' },
    { name: _('Noite de Tóquio'), value: 'tokyo-night' },
    { name: _('Aurora'), value: 'aurora' },
    { name: _('Pôr do sol'), value: 'sunset' },
    { name: _('Oceano de Ardósia'), value: 'slate-ocean' },
];

const BLUR_MODES = () => [
    { name: _('Dinâmico (papel de parede)'), value: 'dynamic' },
    { name: _('Estático (imagem fixa)'), value: 'static' },
];

const BLUR_SOURCES = () => [
    { name: _('Imagem da coleção'), value: 'preset' },
    { name: _('Minha foto'), value: 'custom' },
];

const BLUR_PRESETS = () => [
    { name: _('Escuro Abstrato'), value: 'abstract-dark' },
    { name: _('Aurora Boreal'), value: 'aurora' },
    { name: _('Brilho do pôr do sol'), value: 'sunset' },
    { name: _('Neon Cyberpunk'), value: 'cyberpunk' },
    { name: _('Ardósia Minimalista'), value: 'minimal' },
];

const THEME_KEYS = ['dock-theme', 'background-color'];
const BACKGROUND_KEYS = [
    'dock-theme', 'background-color', 'use-gradient', 'background-gradient-color',
    'gradient-direction', 'background-opacity', 'context-menu-opacity',
];
const SHAPE_KEYS = ['border-radius', 'stroke-width', 'stroke-color', 'stroke-opacity'];
const MATERIAL_KEYS = ['blur-tint-color', 'blur-intensity', 'blur-vibrancy', 'blur-brightness', 'blur-tint-opacity'];
const LIGHT_KEYS = ['blur-border-glow', 'blur-highlight-angle'];

const APP_SEPARATOR_KEYS = ['running-separator-width', 'running-separator-height', 'running-separator-color', 'running-separator-opacity'];
const MODULE_SEPARATOR_KEYS = ['separator-width', 'separator-height', 'separator-color', 'separator-opacity'];


function buildSurfaceSection(page, settings) {
    const group = addGroup(page, _('Superfície'), _('A cor de fundo da dock e dos menus'));
    addGroupReset(group, settings, BACKGROUND_KEYS);

    addComboRow(group, settings, 'dock-theme', _('Tema'), _('Uma paleta pronta ou suas próprias cores'), THEMES());

    const colorRow = addColorRow(group, settings, 'background-color', _('Cor'));
    const gradientRow = addSwitchRow(group, settings, 'use-gradient', _('Gradiente'), _('Misturar com uma segunda cor'));
    const secondColorRow = addColorRow(group, settings, 'background-gradient-color', _('Segunda cor'));
    const directionRow = addSegmentedRow(group, settings, 'gradient-direction', _('Direção'), null, [
        { name: _('Vertical'), value: 'vertical' },
        { name: _('Horizontal'), value: 'horizontal' },
    ]);

    const isCustomTheme = () => settings.get_string('dock-theme') === 'default';
    const hasGradient = () => isCustomTheme() && settings.get_boolean('use-gradient');

    showWhen(colorRow, settings, THEME_KEYS, isCustomTheme);
    showWhen(gradientRow, settings, THEME_KEYS, isCustomTheme);
    showWhen(secondColorRow, settings, ['dock-theme', 'use-gradient'], hasGradient);
    showWhen(directionRow, settings, ['dock-theme', 'use-gradient'], hasGradient);

    addSliderRow(group, settings, 'background-opacity', _('Opacidade da dock'),
        _('Quanto do fundo aparece atrás dos ícones'), { lower: 0, upper: 100, step: 5 }, fmt.percent);
    addSliderRow(group, settings, 'context-menu-opacity', _('Opacidade de menus e popups'),
        _('Opacidade do fundo de menus de contexto, pastas, bandeja e popups'),
        { lower: 0, upper: 100, step: 5 }, fmt.percent);
}

function buildShapeSection(page, settings) {
    const group = addGroup(page, _('Cantos e bordas'));
    addGroupReset(group, settings, SHAPE_KEYS);

    addSliderRow(group, settings, 'border-radius', _('Raio dos cantos'), null, { lower: 0, upper: 50, step: 1 }, fmt.px);
    addSliderRow(group, settings, 'stroke-width', _('Contorno'), _('Linha ao redor da dock, 0 a oculta'),
        { lower: 0, upper: 6, step: 1 }, fmt.px);
    addColorRow(group, settings, 'stroke-color', _('Cor do contorno'));
    addSliderRow(group, settings, 'stroke-opacity', _('Opacidade do contorno'), null,
        { lower: 0, upper: 100, step: 5 }, fmt.percent);
}

function addPhotoRow(parent, settings, window) {
    const current = () => settings.get_string('blur-custom-photo');
    const row = new Adw.ActionRow({ title: _('Foto personalizada'), subtitle: current() || _('Nenhuma foto escolhida') });
    const button = new Gtk.Button({ label: _('Escolher…'), valign: Gtk.Align.CENTER });

    button.connect('clicked', () => {
        const filter = new Gtk.FileFilter();
        filter.set_name(_('Imagens'));
        filter.add_mime_type('image/*');
        const filters = Gio.ListStore.new(Gtk.FileFilter);
        filters.append(filter);

        const dialog = new Gtk.FileDialog({ title: _('Escolher uma foto'), filters });
        dialog.open(window, null, (dlg, result) => {
            let file;
            try {
                file = dlg.open_finish(result);
            } catch (_e) {
                return;
            }
            const path = file.get_path();
            if (path) settings.set_string('blur-custom-photo', path);
        });
    });

    row.add_suffix(button);
    onSettingChanged(settings, 'blur-custom-photo', () => {
        row.subtitle = current() || _('Nenhuma foto escolhida');
    });
    /* The row goes into a group, or into an expander row when nested. */
    if (parent.add_row) parent.add_row(row);
    else parent.add(row);
    return row;
}

function buildBlurSection(page, settings, window) {
    /* An expander row lives inside a group, never straight on the page. */
    const expanderGroup = addGroup(page, null);
    const expander = addToggleExpander(expanderGroup, settings, 'blur-enabled', _('Desfoque (vidro)'),
        _('Vidro fosco atrás da dock, dos menus e dos painéis'));

    addComboRow(expander, settings, 'blur-mode', _('Modo'), null, BLUR_MODES());

    const sourceRow = addComboRow(expander, settings, 'blur-static-source', _('Origem da imagem'), null, BLUR_SOURCES());
    const presetRow = addComboRow(expander, settings, 'blur-static-preset', _('Imagem'), null, BLUR_PRESETS());
    const photoRow = addPhotoRow(expander, settings, window);

    const isStatic = () => settings.get_string('blur-mode') === 'static';
    const isCustomPhoto = () => settings.get_string('blur-static-source') === 'custom';
    showWhen(sourceRow, settings, ['blur-mode'], isStatic);
    showWhen(presetRow, settings, ['blur-mode', 'blur-static-source'], () => isStatic() && !isCustomPhoto());
    showWhen(photoRow, settings, ['blur-mode', 'blur-static-source'], () => isStatic() && isCustomPhoto());

    addColorRow(expander, settings, 'blur-tint-color', _('Tonalidade'), _('Cor aplicada sobre o vidro'));
    addSliderRow(expander, settings, 'blur-tint-opacity', _('Intensidade da tonalidade'),
        _('Quanto da tonalidade aparece'), { lower: 0, upper: 1, step: 0.05 }, fmt.fraction);
    addSliderRow(expander, settings, 'blur-intensity', _('Desfoque'), _('Quão suave o fundo fica'),
        { lower: 0, upper: 60, step: 1 }, value => `${Math.round(value)}`);
    addSliderRow(expander, settings, 'blur-vibrancy', _('Vibração'), _('Saturação da cor vista através do vidro'),
        { lower: 0.5, upper: 2.5, step: 0.05 }, value => value.toFixed(2));
    addSliderRow(expander, settings, 'blur-brightness', _('Brilho'), _('Vidro mais escuro à esquerda e mais claro à direita'),
        { lower: 0, upper: 1, step: 0.05 }, fmt.fraction);
    addSliderRow(expander, settings, 'blur-border-glow', _('Brilho da borda'), _('Intensidade do realce da borda'),
        { lower: 0, upper: 1, step: 0.05 }, fmt.fraction);
    addSliderRow(expander, settings, 'blur-highlight-angle', _('Direção da luz'), _('De onde a luz vem'),
        { lower: 0, upper: 360, step: 5 }, fmt.deg);

    const restore = new Adw.ActionRow({
        title: _('Restaurar o vidro'),
        subtitle: _('Volta a desfoque, tonalidade e luz ao padrão'),
    });
    const restoreButton = new Gtk.Button({ label: _('Restaurar'), valign: Gtk.Align.CENTER });
    restoreButton.connect('clicked', () => {
        for (const key of [...MATERIAL_KEYS, ...LIGHT_KEYS, 'blur-intensity', 'blur-vibrancy', 'blur-brightness'])
            settings.reset(key);
    });
    restore.add_suffix(restoreButton);
    expander.add_row(restore);
}

function addSeparatorRows(expander, settings, keys) {
    const [width, height, color, opacity] = keys;
    addSliderRow(expander, settings, width, _('Espessura'), null, { lower: 0, upper: 10, step: 1 }, fmt.px);
    addSliderRow(expander, settings, height, _('Comprimento'), _('Fração da altura da dock'),
        { lower: 10, upper: 100, step: 5 }, fmt.percent);
    addColorRow(expander, settings, color, _('Cor'));
    addSliderRow(expander, settings, opacity, _('Opacidade'), null, { lower: 0, upper: 100, step: 5 }, fmt.percent);
}

function buildSeparatorSection(page, settings) {
    const group = addGroup(page, _('Separadores'), _('Linhas finas que dividem partes da barra'));

    addSeparatorRows(addToggleExpander(group, settings, 'show-app-separator', _('Fixados e apps abertos'),
        _('Entre os apps fixados e os que estão abertos')), settings, APP_SEPARATOR_KEYS);
    addSeparatorRows(addToggleExpander(group, settings, 'show-module-separator', _('Ícones e módulos'),
        _('Antes do relógio, da lixeira e dos outros módulos')), settings, MODULE_SEPARATOR_KEYS);
}


export function buildAppearancePage(_prefs, window, settings, page) {
    buildSurfaceSection(page, settings);
    buildShapeSection(page, settings);
    buildBlurSection(page, settings, window);
    buildSeparatorSection(page, settings);
}
