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
import { _ } from '../../i18n.js';

import { onSettingChanged } from '../SettingsSignals.js';
import {
    fmt, addGroup, addGroupReset, addSwitchRow, addSliderRow, addSegmentedRow, addComboRow,
    addColorRow, addToggleExpander, showWhen,
} from '../PrefsWidgets.js';


const INTERFACE_SCHEMA = 'org.gnome.desktop.interface';
const CUSTOM_FOLDERS_KEY = 'custom-folders';
const PANEL_SEPARATOR_KEYS = ['panel-separator-width', 'panel-separator-height', 'panel-separator-color', 'panel-separator-opacity'];

const DATE_FORMATS = () => [
    { name: _('Padrão do sistema'), value: '%x' },
    { name: 'DD/MM/YYYY', value: '%d/%m/%Y' },
    { name: 'MM/DD/YYYY', value: '%m/%d/%Y' },
    { name: 'YYYY/MM/DD', value: '%Y/%m/%d' },
    { name: 'YYYY-MM-DD (ISO 8601)', value: '%Y-%m-%d' },
    { name: 'DD-MM-YYYY', value: '%d-%m-%Y' },
    { name: 'DD.MM.YYYY', value: '%d.%m.%Y' },
    { name: 'DD/MM', value: '%d/%m' },
    { name: 'DD Mon YYYY', value: '%d %b %Y' },
    { name: 'Weekday, DD Month YYYY', value: '%A, %d %B %Y' },
];

const FOLDER_ICONS = () => [
    { name: _('Pasta do sistema (padrão)'), value: 'folder' },
    { name: _('Pasta pessoal'), value: 'user-home' },
    { name: _('Downloads'), value: 'folder-download' },
    { name: _('Documentos'), value: 'folder-documents' },
    { name: _('Imagens'), value: 'folder-pictures' },
    { name: _('Vídeos'), value: 'folder-videos' },
    { name: _('Músicas'), value: 'folder-music' },
    { name: _('Pasta pública'), value: 'folder-publicshare' },
    { name: _('Modelos'), value: 'folder-templates' },
    { name: _('Área de trabalho'), value: 'user-desktop' },
    { name: _('Projetos / Código'), value: 'folder-development' },
    { name: _('Nuvem / Remoto'), value: 'folder-remote' },
];

const PLACES = [
    ['show-home', 'Pasta pessoal', null],
    ['show-downloads', 'Downloads', null],
    ['show-documents', 'Documentos', null],
    ['show-pictures', 'Imagens', null],
    ['show-videos', 'Vídeos', null],
    ['show-music', 'Músicas', null],
    ['show-mounts', 'USB e outras unidades', 'Aparecer enquanto estiverem conectados'],
    ['show-trash', 'Lixeira', null],
];

const isPanel = settings => settings.get_boolean('hybrid-panel-mode');


function interfaceSettings() {
    const source = Gio.SettingsSchemaSource.get_default();
    const schema = source ? source.lookup(INTERFACE_SCHEMA, true) : null;
    return schema ? new Gio.Settings({ settings_schema: schema }) : null;
}

function addInterfaceSwitch(group, iface, key, title, subtitle = '') {
    if (!iface || !iface.settings_schema.has_key(key)) return null;
    const row = new Adw.SwitchRow({ title, subtitle });
    iface.bind(key, row, 'active', Gio.SettingsBindFlags.DEFAULT);
    group.add(row);
    return row;
}


function buildWorkspaceSection(page, settings) {
    const group = addGroup(page, _('Barra do painel'), _('Só aparece no modo painel'));

    addSwitchRow(group, settings, 'panel-workspace-indicator', _('Espaços de trabalho'),
        _('Mostrar quantas áreas de trabalho existem e em qual você está'));
    addSwitchRow(group, settings, 'show-app-grid-label', _('Mostrar rótulo "Aplicativos" na barra'),
        _('Nome do botão da grade ao lado dos espaços de trabalho. Desligado, a barra fica só com os ícones'));
    addSegmentedRow(group, settings, 'panel-icon-alignment', _('Alinhamento dos ícones'), null, [
        { name: _('Início'), value: 'START' },
        { name: _('Centro'), value: 'CENTER' },
        { name: _('Fim'), value: 'END' },
    ]);

    showWhen(group, settings, ['hybrid-panel-mode'], () => isPanel(settings));
}

function buildTraySection(page, settings) {
    const group = addGroup(page, _('Bandeja do sistema'),
        _('Ícones pequenos de outras extensões ficam atrás da seta. Os largos, como CPU ou velocidade da rede, ficam na barra'));

    addSwitchRow(group, settings, 'tray-inline', _('Mostrar ícones da bandeja na barra'),
        _('Mostrar os ícones da bandeja direto na barra em vez de recolhidos atrás da seta'));

    const trayKeys = ['tray-panel-indicators', 'tray-wide-indicators', 'tray-order', 'panel-applet-order'];
    const resetRow = new Adw.ActionRow({
        title: _('Organizar bandeja e applets'),
        subtitle: _('Desfazer cada movimento e reordenação feitos na barra'),
    });
    const resetButton = new Gtk.Button({ label: _('Restaurar'), valign: Gtk.Align.CENTER });
    resetButton.connect('clicked', () => {
        for (const key of trayKeys) settings.set_strv(key, []);
    });
    const syncReset = () => {
        resetButton.set_sensitive(trayKeys.some(key => settings.get_strv(key).length > 0));
    };
    for (const key of trayKeys) onSettingChanged(settings, key, syncReset);
    syncReset();
    resetRow.add_suffix(resetButton);
    group.add(resetRow);

    const hintRow = new Adw.ActionRow({
        title: _('Fixar um ícone na barra'),
        subtitle: _('Abra a bandeja pela seta para fixar, reordenar ou mover applets largos para ela'),
    });
    group.add(hintRow);

    const collapsed = () => !settings.get_boolean('tray-inline');
    showWhen(resetRow, settings, ['tray-inline'], collapsed);
    showWhen(hintRow, settings, ['tray-inline'], collapsed);
    showWhen(group, settings, ['hybrid-panel-mode'], () => isPanel(settings));
}

function buildDockClockSection(page, settings) {
    const group = addGroup(page, _('Relógio da dock'), _('Data e hora na dock. Oculto em docks laterais'));

    const switchBox = new Gtk.Switch({ valign: Gtk.Align.CENTER });
    settings.bind('show-clock', switchBox, 'active', Gio.SettingsBindFlags.DEFAULT);
    group.set_header_suffix(switchBox);
    addGroupReset(group, settings, ['clock-font-size']);

    const positionRow = addSegmentedRow(group, settings, 'clock-position', _('Posição'), null, [
        { name: _('Início'), value: 'START' },
        { name: _('Fim'), value: 'END' },
    ]);
    const sizeRow = addSliderRow(group, settings, 'clock-font-size', _('Tamanho do texto'), null,
        { lower: 10, upper: 36, step: 1 }, fmt.px);

    const isClock = () => settings.get_boolean('show-clock');
    showWhen(positionRow, settings, ['show-clock', 'full-width'],
        () => isClock() && !settings.get_boolean('full-width'));
    showWhen(sizeRow, settings, ['show-clock'], isClock);
}

function buildClockSection(page, settings) {
    const group = addGroup(page, _('Relógio e calendário'),
        _('Estes são os ajustes de relógio do próprio GNOME, então a tela de bloqueio também segue'));
    const iface = interfaceSettings();

    addInterfaceSwitch(group, iface, 'clock-show-date', _('Data'), _('Segunda linha abaixo da hora'));
    addComboRow(group, settings, 'panel-date-format', _('Formato da data'), null, DATE_FORMATS());
    addInterfaceSwitch(group, iface, 'clock-show-seconds', _('Segundos'));
    addGroupReset(group, settings, ['panel-date-format']);

    if (iface && iface.settings_schema.has_key('clock-format')) {
        addSegmentedRow(group, settings, 'use-24h-clock', _('Formato 24 horas'), null, [
            { name: '12 h', value: '12h' },
            { name: '24 h', value: '24h' },
        ]);
        const sync = () => {
            const is24 = settings.get_boolean('use-24h-clock');
            const wanted = is24 ? '24h' : '12h';
            if (iface.get_string('clock-format') !== wanted) iface.set_string('clock-format', wanted);
        };
        onSettingChanged(settings, 'use-24h-clock', sync);
        sync();
    }
}

function buildDesktopSection(page, settings) {
    const group = addGroup(page, _('Mostrar área de trabalho'), _('Um clique oculta todas as janelas'));

    const switchBox = new Gtk.Switch({ valign: Gtk.Align.CENTER });
    settings.bind('show-desktop-button', switchBox, 'active', Gio.SettingsBindFlags.DEFAULT);
    group.set_header_suffix(switchBox);

    const rows = [
        addSliderRow(group, settings, 'desktop-btn-width', _('Largura da faixa'), _('A faixa fina no fim da barra'),
            { lower: 4, upper: 48, step: 1 }, fmt.px),
        addColorRow(group, settings, 'desktop-btn-color', _('Cor da faixa')),
        addSliderRow(group, settings, 'desktop-btn-opacity', _('Opacidade da faixa'), null,
            { lower: 0, upper: 100, step: 5 }, fmt.percent),
    ];

    const isFullBar = () => settings.get_boolean('full-width') || isPanel(settings);
    for (const row of rows) {
        showWhen(row, settings, ['show-desktop-button', 'full-width', 'hybrid-panel-mode'],
            () => settings.get_boolean('show-desktop-button') && isFullBar());
    }
}

function buildPlacesSection(page, settings) {
    const group = addGroup(page, _('Locais'), _('Atalhos que abrem no seu gerenciador de arquivos'));
    for (const [key, title, subtitle] of PLACES)
        addSwitchRow(group, settings, key, _(title), subtitle ? _(subtitle) : '');
}

function iconWidget(icon, size = 24) {
    if (!icon) return new Gtk.Image({ icon_name: 'folder', pixel_size: size });
    if (icon.startsWith('emoji:')) return new Gtk.Label({ label: icon.slice(6), css_classes: ['title-3'] });
    if (icon.startsWith('/')) return new Gtk.Image({ gicon: Gio.FileIcon.new(Gio.File.new_for_path(icon)), pixel_size: size });
    return new Gtk.Image({ icon_name: icon, pixel_size: size });
}

function openFolderDialog(window, settings, folders, index, refresh) {
    const editing = index >= 0;
    const folder = editing ? folders[index] : null;
    const isAlert = Boolean(Adw.AlertDialog);
    const heading = editing ? _('Editar pasta rápida') : _('Adicionar pasta rápida');

    const dialog = isAlert
        ? new Adw.AlertDialog({ heading })
        : new Adw.MessageDialog({ heading, transient_for: window, modal: true });

    dialog.add_response('cancel', _('Cancelar'));
    dialog.add_response('confirm', editing ? _('Atualizar') : _('Adicionar'));
    dialog.set_response_appearance('confirm', Adw.ResponseAppearance.SUGGESTED);

    const box = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 12 });

    const nameRow = new Adw.EntryRow({ title: _('Nome da pasta (ex.: Trabalho)') });
    nameRow.set_text(folder ? folder.name : '');

    const pathRow = new Adw.EntryRow({ title: _('Caminho da pasta') });
    pathRow.set_text(folder ? folder.path : GLib.get_home_dir());
    const picker = new Gtk.Button({
        icon_name: 'folder-open-symbolic',
        tooltip_text: _('Escolher pasta'),
        valign: Gtk.Align.CENTER,
        css_classes: ['flat'],
    });
    picker.connect('clicked', () => {
        const folderDialog = new Gtk.FileDialog({ title: _('Escolher pasta') });
        folderDialog.select_folder(window, null, (dlg, result) => {
            let file;
            try {
                file = dlg.select_folder_finish(result);
            } catch (_e) {
                return;
            }
            const path = file.get_path();
            if (!path) return;
            pathRow.set_text(path);
            if (!nameRow.get_text().trim()) nameRow.set_text(GLib.path_get_basename(path));
        });
    });
    pathRow.add_suffix(picker);

    const icons = FOLDER_ICONS();
    const iconRow = new Adw.ComboRow({ title: _('Ícone'), model: Gtk.StringList.new(icons.map(entry => entry.name)) });
    const currentIndex = folder ? icons.findIndex(entry => entry.value === folder.icon) : 0;
    iconRow.set_selected(currentIndex >= 0 ? currentIndex : 0);

    const emojiRow = new Adw.EntryRow({ title: _('Emoji (opcional, um só)') });
    if (folder && folder.icon.startsWith('emoji:')) emojiRow.set_text(folder.icon.slice(6));

    box.append(nameRow);
    box.append(pathRow);
    box.append(iconRow);
    box.append(emojiRow);
    dialog.set_extra_child(box);

    dialog.connect('response', (dlg, response) => {
        if (response === 'confirm') {
            const emoji = emojiRow.get_text().trim();
            const item = {
                name: nameRow.get_text().trim() || _('Pasta personalizada'),
                path: pathRow.get_text().trim() || GLib.get_home_dir(),
                icon: emoji ? `emoji:${emoji}` : icons[iconRow.get_selected()].value,
            };
            if (editing) folders[index] = item;
            else folders.push(item);
            settings.set_string(CUSTOM_FOLDERS_KEY, JSON.stringify(folders));
            refresh();
        }
        if (!isAlert) dlg.close();
    });

    if (isAlert) dialog.present(window);
    else dialog.present();
}

function buildFoldersSection(page, settings, window) {
    const group = addGroup(page, _('Suas pastas'), _('Qualquer pasta, com nome e ícone próprios'));
    const list = new Gtk.ListBox({ selection_mode: Gtk.SelectionMode.NONE, css_classes: ['boxed-list'] });
    group.add(list);

    let folders = [];

    const load = () => {
        try {
            folders = JSON.parse(settings.get_string(CUSTOM_FOLDERS_KEY) || '[]');
        } catch (_e) {
            folders = [];
        }
        if (!Array.isArray(folders)) folders = [];
    };

    const build = () => {
        list.remove_all();
        load();

        folders.forEach((folder, index) => {
            const row = new Adw.ActionRow({ title: folder.name || _('Pasta personalizada'), subtitle: folder.path || '' });
            row.add_prefix(iconWidget(folder.icon));

            const edit = new Gtk.Button({
                icon_name: 'document-edit-symbolic',
                tooltip_text: _('Editar pasta'),
                valign: Gtk.Align.CENTER,
                css_classes: ['flat', 'circular'],
            });
            edit.connect('clicked', () => openFolderDialog(window, settings, folders, index, build));

            const remove = new Gtk.Button({
                icon_name: 'user-trash-symbolic',
                tooltip_text: _('Remover pasta'),
                valign: Gtk.Align.CENTER,
                css_classes: ['flat', 'circular'],
            });
            remove.connect('clicked', () => {
                folders.splice(index, 1);
                settings.set_string(CUSTOM_FOLDERS_KEY, JSON.stringify(folders));
                build();
            });

            row.add_suffix(edit);
            row.add_suffix(remove);
            list.append(row);
        });

        const addRow = new Adw.ActionRow({ activatable: true });
        addRow.set_child(new Gtk.Label({
            label: `+ ${_('Adicionar pasta rápida')}`,
            halign: Gtk.Align.CENTER,
            margin_top: 12,
            margin_bottom: 12,
            css_classes: ['accent'],
        }));
        addRow.connect('activated', () => openFolderDialog(window, settings, folders, -1, build));
        list.append(addRow);
    };

    onSettingChanged(settings, CUSTOM_FOLDERS_KEY, build);
    build();
}

function buildSeparatorSection(page, settings) {
    /* An expander row lives inside a group, never straight on the page. */
    const expanderGroup = addGroup(page, null);
    const expander = addToggleExpander(expanderGroup, settings, 'show-panel-separator', _('Separador do painel'),
        _('Entre a área de apps e a bandeja'));

    const [width, height, color, opacity] = PANEL_SEPARATOR_KEYS;
    addSliderRow(expander, settings, width, _('Espessura'), null, { lower: 0, upper: 10, step: 1 }, fmt.px);
    addSliderRow(expander, settings, height, _('Comprimento'), _('Fração da altura da barra'),
        { lower: 10, upper: 100, step: 5 }, fmt.percent);
    addColorRow(expander, settings, color, _('Cor'));
    addSliderRow(expander, settings, opacity, _('Opacidade'), null, { lower: 0, upper: 100, step: 5 }, fmt.percent);
}


export function buildPanelModulesPage(_prefs, window, settings, page) {
    buildWorkspaceSection(page, settings);
    buildTraySection(page, settings);
    buildDockClockSection(page, settings);
    buildClockSection(page, settings);
    buildDesktopSection(page, settings);
    buildPlacesSection(page, settings);
    buildFoldersSection(page, settings, window);
    buildSeparatorSection(page, settings);
}
