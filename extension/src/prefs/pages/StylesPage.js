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
import { PresetPreview } from '../PresetPreview.js';
import {
    PRESETS, PRESET_KEYS, presetValues, applyValues, savedPreset, isCustomized,
} from '../Presets.js';
import { addGroup, addComboRow } from '../PrefsWidgets.js';


const PREVIEW_HEIGHT = 200;
const DEFAULT_PRESET_ID = 'fresh';

const LANGUAGE_OPTIONS = () => [
    { name: _('Automático (idioma do sistema)'), value: 'auto' },
    { name: _('Português (Brasil)'), value: 'pt_BR' },
    { name: 'English', value: 'en' },
];


function buildLanguageSection(page, settings, window) {
    const group = addGroup(page, _('Idioma da interface'),
        _('A mudança vale na hora para a dock, o menu de apps, o menu rápido e esta janela'));
    addComboRow(group, settings, 'ui-language', _('Idioma'),
        _('Automático segue o idioma do sistema'), LANGUAGE_OPTIONS());

    if (window) window.set_title(_('Configurações do Pad2PS Dock'));
}


function buildPresetSection(page, settings) {
    const group = addGroup(page, _('Estilo da dock'),
        _('Escolha um estilo pronto para ver aqui e depois aplicar. Você ainda pode mudar qualquer ajuste nas outras abas'));

    const choices = PRESETS();
    const preview = new PresetPreview(settings, PREVIEW_HEIGHT);

    const previewRow = new Adw.ActionRow();
    const holder = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, margin_top: 12, margin_bottom: 12 });
    holder.append(preview.widget);
    previewRow.set_child(holder);
    group.add(previewRow);

    const flow = new Gtk.FlowBox({
        selection_mode: Gtk.SelectionMode.NONE,
        homogeneous: true,
        min_children_per_line: 2,
        max_children_per_line: 3,
        column_spacing: 8,
        row_spacing: 8,
    });
    group.add(flow);

    const buttons = new Map();
    let selected = savedPreset(settings);

    const statusRow = new Adw.ActionRow({ title: _('Estilo atual') });
    const applyButton = new Gtk.Button({
        label: _('Aplicar'),
        valign: Gtk.Align.CENTER,
        css_classes: ['suggested-action'],
    });
    statusRow.add_suffix(applyButton);
    group.add(statusRow);

    const resetButton = new Gtk.Button({ label: _('Restaurar predefinição'), valign: Gtk.Align.CENTER });
    const resetRow = new Adw.ActionRow({
        title: _('Voltar ao estilo de fábrica'),
        subtitle: _('Aplica o Pad2PS Barra Completa com todos os ajustes de fábrica'),
    });
    resetRow.add_suffix(resetButton);
    group.add(resetRow);

    let group_ = null;
    for (const choice of choices) {
        const button = new Gtk.ToggleButton({
            label: choice.name,
            tooltip_text: choice.description,
            hexpand: true,
        });
        if (group_) button.set_group(group_);
        else group_ = button;
        button.connect('toggled', () => {
            if (!button.get_active()) return;
            selected = choice;
            sync();
        });
        buttons.set(choice.id, button);
        flow.append(button);
    }

    let syncing = false;
    let syncId = 0;

    const sync = () => {
        if (syncing) return;
        syncing = true;

        const current = savedPreset(settings);
        const isOther = selected !== null && selected.id !== current.id;
        const customized = isCustomized(settings, current);

        for (const [id, button] of buttons) {
            const active = id === current.id;
            if (button.get_active() !== active) button.set_active(active);
        }

        statusRow.subtitle = customized
            ? _('Estilo atual: %s, com suas alterações').format(current.name)
            : _('Estilo atual: %s').format(current.name);
        applyButton.sensitive = selected !== null && (isOther || customized);
        applyButton.label = !isOther && customized ? _('Restaurar preset') : _('Aplicar');
        preview.setOverride(isOther ? presetValues(settings, selected) : null);

        syncing = false;
    };

    applyButton.connect('clicked', () => {
        if (!selected) return;
        applyValues(settings, presetValues(settings, selected), selected.id);
    });

    resetButton.connect('clicked', () => {
        const factory = choices.find(choice => choice.id === DEFAULT_PRESET_ID) || choices[0];
        selected = factory;
        applyValues(settings, presetValues(settings, factory), factory.id);
    });

    const queueSync = () => {
        if (syncId) return;
        syncId = GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
            syncId = 0;
            sync();
            return GLib.SOURCE_REMOVE;
        });
    };
    for (const key of [...PRESET_KEYS, 'background-color', 'active-preset']) {
        if (settings.settings_schema.has_key(key)) onSettingChanged(settings, key, queueSync);
    }

    sync();
}


export function buildStylesPage(_prefs, window, settings, page) {
    buildLanguageSection(page, settings, window);
    buildPresetSection(page, settings);
}
