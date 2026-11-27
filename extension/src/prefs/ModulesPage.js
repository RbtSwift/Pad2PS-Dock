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
import GLib from 'gi://GLib';
import { gettext as _ } from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import { onSettingChanged } from './SettingsSignals.js';
import { userDataDir } from '../core/DataPaths.js';
import {
    fmt, addGroup, addGroupReset, showWhen, addSwitchRow, addSliderRow, addSegmentedRow, addColorRow,
    hostPage,
} from './PrefsWidgets.js';


function getGraphemeCount(str) {
    if (!str) return 0;
    const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' });
    return Array.from(segmenter.segment(str)).length;
}

function presentDialog(window, dialog, isGnome45) {
    if (isGnome45) dialog.present();
    else dialog.present(window);
}

function replaceGridIcon(settings, sourceFile, iconDir, cancellable = null) {
    if (cancellable && cancellable.is_cancelled()) return;
    const ext = sourceFile.get_basename().split('.').pop().toLowerCase();
    if (!['png', 'svg', 'ico'].includes(ext)) return;

    GLib.mkdir_with_parents(iconDir, 0o755);
    const destPath = GLib.build_filenamev([iconDir, `custom_grid_icon_${Date.now()}.${ext}`]);
    sourceFile.copy(Gio.File.new_for_path(destPath), Gio.FileCopyFlags.OVERWRITE, cancellable, null);

    const oldPath = settings.get_string('custom-grid-icon');
    settings.set_string('custom-grid-icon', destPath);
    if (oldPath && oldPath.startsWith(`${iconDir}/`))
        Gio.File.new_for_path(oldPath).delete_async(GLib.PRIORITY_DEFAULT, cancellable, () => {});
}

function addGridIconRow(group, window, settings, iconDir, cancellable = null) {
    const row = new Adw.ActionRow({
        title: _('Seu próprio ícone'),
        subtitle: _('Imagem quadrada, 256 ou 512 px (.png, .svg, .ico)'),
    });
    const thumb = new Gtk.Image({ pixel_size: 32, valign: Gtk.Align.CENTER });
    row.add_prefix(thumb);

    const chooseBtn = new Gtk.Button({ label: _('Escolher…'), valign: Gtk.Align.CENTER });
    const clearBtn = new Gtk.Button({
        icon_name: 'edit-clear-symbolic',
        tooltip_text: _('Voltar ao ícone padrão'),
        valign: Gtk.Align.CENTER,
        css_classes: ['flat', 'circular'],
    });
    row.add_suffix(chooseBtn);
    row.add_suffix(clearBtn);

    chooseBtn.connect('clicked', () => {
        if (cancellable && cancellable.is_cancelled()) return;
        const filter = new Gtk.FileFilter();
        filter.set_name(_('Imagens'));
        for (const mime of ['image/png', 'image/svg+xml', 'image/x-icon', 'image/vnd.microsoft.icon']) filter.add_mime_type(mime);
        const filters = Gio.ListStore.new(Gtk.FileFilter);
        filters.append(filter);

        new Gtk.FileDialog({ title: _('Escolher um ícone do lançador'), filters }).open(window, cancellable, (dlg, res) => {
            let file;
            try {
                file = dlg.open_finish(res);
            } catch (_e) {
                return;
            }
            replaceGridIcon(settings, file, iconDir, cancellable);
        });
    });

    clearBtn.connect('clicked', () => {
        const oldPath = settings.get_string('custom-grid-icon');
        settings.set_string('custom-grid-icon', '');
        if (oldPath.startsWith(`${iconDir}/`))
            Gio.File.new_for_path(oldPath).delete_async(GLib.PRIORITY_DEFAULT, cancellable, () => {});
    });

    const sync = () => {
        const path = settings.get_string('custom-grid-icon');
        const hasIcon = path !== '';
        thumb.set_from_file(hasIcon ? path : null);
        thumb.set_visible(hasIcon);
        clearBtn.set_visible(hasIcon);
    };
    onSettingChanged(settings, 'custom-grid-icon', sync);
    sync();

    group.add(row);
    return row;
}


export function buildModulesPage(prefs, window, settings, host = null) {
    const page = hostPage(window, host, _('Módulos'), 'application-x-addon-symbolic');

    let cancellable = new Gio.Cancellable();
    window.connect('close-request', () => {
        if (cancellable) {
            cancellable.cancel();
            cancellable = null;
        }
        return false;
    });

    const uuid = prefs.metadata.uuid;
    const iconDir = userDataDir('icon');
    const isFullBar = () => settings.get_boolean('full-width') || settings.get_boolean('hybrid-panel-mode');

    const gridGroup = addGroup(page, _('Lançador de apps'), _('Abre sua lista de aplicativos'));
    const gridSwitch = new Gtk.Switch({ valign: Gtk.Align.CENTER });
    settings.bind('show-grid-button', gridSwitch, 'active', Gio.SettingsBindFlags.DEFAULT);
    gridGroup.set_header_suffix(gridSwitch);

    const hasCustomIcon = () => settings.get_string('custom-grid-icon') !== '';
    const gridRows = [
        addSegmentedRow(gridGroup, settings, 'grid-button-position', _('Posição'), null, [
            { name: _('Borda externa'), value: 'LEFT_EDGE' },
            { name: _('Início'), value: 'START' },
            { name: _('Fim'), value: 'END' },
        ]),
        addGridIconRow(gridGroup, window, settings, iconDir, cancellable),
    ];
    for (const row of gridRows) showWhen(row, settings, ['show-grid-button'], () => settings.get_boolean('show-grid-button'));

    const showGrid = () => settings.get_boolean('show-grid-button');
    const scaleRow = addSliderRow(gridGroup, settings, 'custom-grid-icon-scale', _('Tamanho dos ícones'), null,
        { lower: 50, upper: 300, step: 5 }, fmt.percent);
    const oldIconRow = addSwitchRow(gridGroup, settings, 'use-old-grid-icon', _('Ícone clássico da grade'),
        _('Grade pontilhada em vez da logo do Pad2PS Dock'));
    const gridColorRow = addColorRow(gridGroup, settings, 'grid-icon-color', _('Cor do ícone da grade'));
    showWhen(scaleRow, settings, ['show-grid-button', 'custom-grid-icon'], () => showGrid() && hasCustomIcon());
    showWhen(oldIconRow, settings, ['show-grid-button', 'custom-grid-icon'], () => showGrid() && !hasCustomIcon());
    showWhen(gridColorRow, settings, ['show-grid-button', 'custom-grid-icon', 'use-old-grid-icon'],
        () => showGrid() && !hasCustomIcon() && settings.get_boolean('use-old-grid-icon'));

    const desktopGroup = addGroup(page, _('Mostrar área de trabalho'), _('Um clique oculta todas as janelas'));
    const desktopSwitch = new Gtk.Switch({ valign: Gtk.Align.CENTER });
    settings.bind('show-desktop-button', desktopSwitch, 'active', Gio.SettingsBindFlags.DEFAULT);
    desktopGroup.set_header_suffix(desktopSwitch);

    const stripRows = [
        addSliderRow(desktopGroup, settings, 'desktop-btn-width', _('Largura da faixa'), _('A faixa fina no fim da barra'),
            { lower: 4, upper: 48, step: 1 }, fmt.px),
        addColorRow(desktopGroup, settings, 'desktop-btn-color', _('Cor da faixa')),
        addSliderRow(desktopGroup, settings, 'desktop-btn-opacity', _('Opacidade da faixa'), null,
            { lower: 0, upper: 100, step: 5 }, fmt.percent),
    ];
    for (const row of stripRows) {
        showWhen(row, settings, ['show-desktop-button', 'full-width', 'hybrid-panel-mode'],
            () => settings.get_boolean('show-desktop-button') && isFullBar());
    }

    const placesGroup = addGroup(page, _('Locais'), _('Atalhos que abrem no seu gerenciador de arquivos'));
    addSwitchRow(placesGroup, settings, 'show-home', _('Pasta pessoal'));
    addSwitchRow(placesGroup, settings, 'show-downloads', _('Downloads'));
    addSwitchRow(placesGroup, settings, 'show-documents', _('Documentos'));
    addSwitchRow(placesGroup, settings, 'show-pictures', _('Imagens'));
    addSwitchRow(placesGroup, settings, 'show-videos', _('Vídeos'));
    addSwitchRow(placesGroup, settings, 'show-music', _('Músicas'));
    addSwitchRow(placesGroup, settings, 'show-mounts', _('USB e outras unidades'), _('Aparecer enquanto estiverem conectados'));
    addSwitchRow(placesGroup, settings, 'show-trash', _('Lixeira'));

    const customFoldersGroup = addGroup(page, _('Suas pastas'), _('Qualquer pasta, com nome e ícone próprios'));

    const folderListBox = new Gtk.ListBox({
        selection_mode: Gtk.SelectionMode.NONE,
        css_classes: ['boxed-list']
    });
    customFoldersGroup.add(folderListBox);

    let customFolders = [];
    customFolders = JSON.parse(settings.get_string('custom-folders') || '[]');

    const iconOptions = [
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
        { name: _('Nuvem / Remoto'), value: 'folder-remote' }
    ];

    const openFolderDialog = (editIndex) => {
        const isEditing = (Number.isFinite(editIndex) && editIndex >= 0);
        const folderToEdit = isEditing ? customFolders[editIndex] : null;

        const isGnome45 = !Adw.AlertDialog;
        let dialog;

        const headingTitle = isEditing ? _('Editar pasta rápida') : _('Adicionar pasta rápida');
        const actionLabel = isEditing ? _('Atualizar') : _('Adicionar');

        if (isGnome45) {
            dialog = new Adw.MessageDialog({
                heading: headingTitle,
                transient_for: window,
                modal: true
            });
        } else {
            dialog = new Adw.AlertDialog({
                heading: headingTitle
            });
        }

        dialog.add_response('cancel', _('Cancelar'));
        dialog.add_response('confirm', actionLabel);
        dialog.set_response_appearance('confirm', Adw.ResponseAppearance.SUGGESTED);

        const vbox = new Gtk.Box({
            orientation: Gtk.Orientation.VERTICAL,
            spacing: 12
        });
        const inputGrp = new Adw.PreferencesGroup();

        const nameInput = new Adw.EntryRow({
            title: _('Nome da pasta (ex.: Trabalho)')
        });
        if (folderToEdit && folderToEdit.name) {
            nameInput.set_text(folderToEdit.name);
        }

        const pathInput = new Adw.EntryRow({
            title: _('Caminho da pasta')
        });
        if (folderToEdit && folderToEdit.path) {
            pathInput.set_text(folderToEdit.path);
        }

        const browseFolderBtn = new Gtk.Button({
            icon_name: 'folder-open-symbolic',
            valign: Gtk.Align.CENTER,
            css_classes: ['flat'],
            tooltip_text: _('Procurar pasta...')
        });

        browseFolderBtn.connect('clicked', () => {
            if (!cancellable || cancellable.is_cancelled()) return;
            const fileDialog = new Gtk.FileDialog({
                title: _('Selecionar pasta')
            });
            fileDialog.select_folder(window, cancellable, (dlg, res) => {
                let folder;
                try {
                    folder = dlg.select_folder_finish(res);
                } catch (e) {
                    return;
                }
                if (folder) {
                    const p = folder.get_path();
                    if (p) {
                        pathInput.set_text(p);
                        if (!nameInput.get_text()) {
                            nameInput.set_text(folder.get_basename());
                        }
                    }
                }
            });
        });
        pathInput.add_suffix(browseFolderBtn);

        const modeModel = Gtk.StringList.new([
            _('Ícone do sistema (predefinição)'),
            _('Arquivo de imagem personalizado'),
            _('Emoji personalizado')
        ]);

        const modeRow = new Adw.ComboRow({
            title: _('Tipo de ícone'),
            model: modeModel
        });

        const iconModel = Gtk.StringList.new(iconOptions.map(opt => opt.name));
        const iconInput = new Adw.ComboRow({
            title: _('Selecionar ícone predefinido'),
            model: iconModel
        });

        const customImageRow = new Adw.ActionRow({
            title: _('Selecionar arquivo de imagem'),
            subtitle: _('Formato PNG, SVG, ICO')
        });

        let customPickedImagePath = (folderToEdit && folderToEdit.icon && folderToEdit.icon.startsWith('/')) ? folderToEdit.icon : '';

        const customImgBox = new Gtk.Box({
            orientation: Gtk.Orientation.HORIZONTAL,
            spacing: 8,
            valign: Gtk.Align.CENTER
        });

        const initialImgLabel = customPickedImagePath ? customPickedImagePath.split('/').pop() : _('Nenhum');
        const customImgLabel = new Gtk.Label({
            label: initialImgLabel,
            css_classes: ['dim-label'],
            ellipsize: 3,
            max_width_chars: 14
        });

        const browseImgBtn = new Gtk.Button({
            label: _('Procurar...')
        });

        browseImgBtn.connect('clicked', () => {
            if (!cancellable || cancellable.is_cancelled()) return;
            const imgDialog = new Gtk.FileDialog({
                title: _('Selecionar imagem do ícone da pasta')
            });
            const filter = new Gtk.FileFilter();
            filter.set_name(_('Imagens (.png, .svg, .ico)'));
            filter.add_mime_type('image/png');
            filter.add_mime_type('image/svg+xml');
            filter.add_mime_type('image/x-icon');
            filter.add_mime_type('image/vnd.microsoft.icon');

            const filterList = Gio.ListStore.new(Gtk.FileFilter);
            filterList.append(filter);
            imgDialog.set_filters(filterList);

            imgDialog.open(window, cancellable, (dlg, res) => {
                let file;
                try {
                    file = dlg.open_finish(res);
                } catch (e) {
                    return;
                }
                if (!cancellable || cancellable.is_cancelled()) return;
                if (file) {
                    const ext = file.get_basename().split('.').pop().toLowerCase();
                    if (!['png', 'svg', 'ico'].includes(ext)) {
                        return;
                    }

                    const iconsDir = userDataDir('folder_icons');
                    GLib.mkdir_with_parents(iconsDir, 0o755);

                    const timestamp = Date.now();
                    const destPath = GLib.build_filenamev([iconsDir, `custom_folder_${timestamp}.${ext}`]);
                    const destFile = Gio.File.new_for_path(destPath);

                    try {
                        file.copy(destFile, Gio.FileCopyFlags.OVERWRITE, cancellable, null);
                        customPickedImagePath = destPath;
                        customImgLabel.set_text(file.get_basename());
                    } catch (err) {
                        console.error(`[Pad2PS Dock] Failed to copy folder icon: ${err.message}`);
                    }
                }
            });
        });

        customImgBox.append(customImgLabel);
        customImgBox.append(browseImgBtn);
        customImageRow.add_suffix(customImgBox);

        const emojiInput = new Adw.EntryRow({
            title: _('Digite o emoji (apenas 1 permitido)')
        });

        const errorLabel = new Gtk.Label({
            label: _('Apenas 1 emoji é permitido. Vários emojis não são suportados.'),
            css_classes: ['error'],
            visible: false,
            halign: Gtk.Align.START,
            margin_start: 12,
            margin_top: 4
        });

        emojiInput.connect('changed', () => {
            const val = emojiInput.get_text().replace(/^emoji:/, '').trim();
            const count = getGraphemeCount(val);
            if (count > 1) {
                emojiInput.add_css_class('error');
                errorLabel.set_visible(true);
            } else {
                emojiInput.remove_css_class('error');
                errorLabel.set_visible(false);
            }
        });

        let initialMode = 0;
        if (folderToEdit && folderToEdit.icon) {
            if (folderToEdit.icon.startsWith('emoji:')) {
                initialMode = 2;
                emojiInput.set_text(folderToEdit.icon.replace('emoji:', ''));
            } else if (folderToEdit.icon.startsWith('/')) {
                initialMode = 1;
            } else {
                initialMode = 0;
                const foundIdx = iconOptions.findIndex(opt => opt.value === folderToEdit.icon);
                if (foundIdx >= 0) {
                    iconInput.set_selected(foundIdx);
                }
            }
        }

        const syncModeVisibility = () => {
            const selected = modeRow.get_selected();
            iconInput.set_visible(selected === 0);
            customImageRow.set_visible(selected === 1);
            emojiInput.set_visible(selected === 2);
            if (selected !== 2) {
                errorLabel.set_visible(false);
                emojiInput.remove_css_class('error');
            } else {
                const val = emojiInput.get_text().replace(/^emoji:/, '').trim();
                const isErr = getGraphemeCount(val) > 1;
                errorLabel.set_visible(isErr);
                if (isErr) emojiInput.add_css_class('error');
            }
        };

        modeRow.connect('notify::selected', syncModeVisibility);
        modeRow.set_selected(initialMode);
        syncModeVisibility();

        inputGrp.add(nameInput);
        inputGrp.add(pathInput);
        inputGrp.add(modeRow);
        inputGrp.add(iconInput);
        inputGrp.add(customImageRow);
        inputGrp.add(emojiInput);
        vbox.append(inputGrp);
        vbox.append(errorLabel);
        dialog.set_extra_child(vbox);

        dialog.connect('response', (dlg, response) => {
            if (response === 'confirm') {
                const activeMode = modeRow.get_selected();

                if (activeMode === 2) {
                    const rawEmoji = emojiInput.get_text().replace(/^emoji:/, '').trim();
                    const emojiCount = getGraphemeCount(rawEmoji);

                    if (emojiCount > 1) {
                        emojiInput.add_css_class('error');
                        errorLabel.set_visible(true);
                        if (isGnome45) {
                            dialog.present();
                        } else {
                            dialog.present(window);
                        }
                        return;
                    }
                }

                const folderPath = pathInput.get_text().trim() || GLib.get_home_dir();
                const folderName = nameInput.get_text().trim() || _('Pasta personalizada');

                let finalIcon = 'folder';

                if (activeMode === 0) {
                    finalIcon = iconOptions[iconInput.get_selected()].value || 'folder';
                } else if (activeMode === 1) {
                    finalIcon = customPickedImagePath || 'folder';
                } else if (activeMode === 2) {
                    const rawEmoji = emojiInput.get_text().replace(/^emoji:/, '').trim();
                    finalIcon = rawEmoji ? `emoji:${rawEmoji}` : 'folder';
                }

                const itemData = {
                    name: folderName,
                    path: folderPath,
                    icon: finalIcon
                };

                if (isEditing) {
                    customFolders[editIndex] = itemData;
                } else {
                    customFolders.push(itemData);
                }

                settings.set_string('custom-folders', JSON.stringify(customFolders));
                buildFolderList();
            }

            if (isGnome45) dlg.close();
        });

        if (isGnome45) {
            dialog.present();
        } else {
            dialog.present(window);
        }
    };

    const buildFolderList = () => {
        let child = folderListBox.get_first_child();
        while (child) {
            const next = child.get_next_sibling();
            folderListBox.remove(child);
            child = next;
        }

        customFolders.forEach((f, idx) => {
            const row = new Adw.ActionRow({
                title: f.name,
                subtitle: f.path
            });

            const iconVal = f.icon || 'folder';

            if (iconVal.startsWith('emoji:')) {
                const cleanEmoji = iconVal.replace('emoji:', '');
                const emojiLabel = new Gtk.Label({
                    label: cleanEmoji,
                    css_classes: ['title-2'],
                    valign: Gtk.Align.CENTER
                });
                row.add_prefix(emojiLabel);
            } else if (iconVal.startsWith('/')) {
                const gfile = Gio.File.new_for_path(iconVal);
                if (gfile.query_exists(cancellable)) {
                    const img = Gtk.Image.new_from_gicon(Gio.FileIcon.new(gfile));
                    img.set_pixel_size(24);
                    row.add_prefix(img);
                } else {
                    row.set_icon_name('folder');
                }
            } else {
                row.set_icon_name(iconVal);
            }

            const actionsBox = new Gtk.Box({
                orientation: Gtk.Orientation.HORIZONTAL,
                spacing: 6,
                valign: Gtk.Align.CENTER
            });

            const editBtn = new Gtk.Button({
                icon_name: 'document-edit-symbolic',
                valign: Gtk.Align.CENTER,
                css_classes: ['flat', 'circular'],
                tooltip_text: _('Editar pasta')
            });

            editBtn.connect('clicked', () => {
                openFolderDialog(idx);
            });

            const delBtn = new Gtk.Button({
                icon_name: 'user-trash-symbolic',
                valign: Gtk.Align.CENTER,
                css_classes: ['flat', 'circular', 'destructive-action'],
                tooltip_text: _('Remover pasta')
            });

            delBtn.connect('clicked', () => {
                customFolders.splice(idx, 1);
                settings.set_string('custom-folders', JSON.stringify(customFolders));
                buildFolderList();
            });

            actionsBox.append(editBtn);
            actionsBox.append(delBtn);
            row.add_suffix(actionsBox);

            folderListBox.append(row);
        });

        const addRow = new Adw.ActionRow();
        addRow.set_activatable(true);
        const centerLabel = new Gtk.Label({
            label: `<b>+ ${_('Adicionar pasta rápida')}</b>`,
            use_markup: true,
            halign: Gtk.Align.CENTER,
            margin_top: 14,
            margin_bottom: 14,
            css_classes: ['accent']
        });
        addRow.set_child(centerLabel);

        addRow.connect('activated', () => openFolderDialog(-1));
        folderListBox.append(addRow);
    };

    buildFolderList();

    const clockGroup = addGroup(page, _('Relógio'), _('Data e hora na dock. Oculto em docks laterais'));
    const clockSwitch = new Gtk.Switch({ valign: Gtk.Align.CENTER });
    settings.bind('show-clock', clockSwitch, 'active', Gio.SettingsBindFlags.DEFAULT);

    addGroupReset(clockGroup, settings, ['clock-font-size']);
    const clockReset = clockGroup.get_header_suffix();
    const clockSuffix = new Gtk.Box({ spacing: 12, valign: Gtk.Align.CENTER });
    clockGroup.set_header_suffix(clockSuffix);
    clockSuffix.append(clockReset);
    clockSuffix.append(clockSwitch);

    const syncClockPosition = () => {
        const isFullWidth = settings.get_boolean('full-width');
        const position = settings.get_string('clock-position');
        if (!isFullWidth && position === 'RIGHT_END') settings.set_string('clock-position', 'END');
        else if (isFullWidth && position !== 'RIGHT_END') settings.set_string('clock-position', 'RIGHT_END');
    };
    onSettingChanged(settings, 'full-width', syncClockPosition);
    syncClockPosition();

    const clockRows = [
        addSegmentedRow(clockGroup, settings, 'clock-position', _('Posição'), null, [
            { name: _('Início'), value: 'START' },
            { name: _('Fim'), value: 'END' },
        ]),
        addSwitchRow(clockGroup, settings, 'use-24h-clock', _('Formato 24 horas')),
        addSliderRow(clockGroup, settings, 'clock-font-size', _('Tamanho do texto'), null, { lower: 10, upper: 36, step: 1 }, fmt.px),
    ];
    showWhen(clockRows[0], settings, ['show-clock', 'full-width'],
        () => settings.get_boolean('show-clock') && !settings.get_boolean('full-width'));
    for (const row of clockRows.slice(1)) showWhen(row, settings, ['show-clock'], () => settings.get_boolean('show-clock'));

    const backupGroup = addGroup(page, _('Backup'), _('Seus ajustes, apps fixados e pastas em um arquivo'));
    const exportRow = new Adw.ActionRow({ title: _('Exportar'), subtitle: _('Salvar tudo em um arquivo') });
    const exportBtn = new Gtk.Button({ label: _('Exportar…'), valign: Gtk.Align.CENTER });
    exportRow.add_suffix(exportBtn);
    exportBtn.connect('clicked', () => exportConfig(window, settings, uuid, cancellable));
    backupGroup.add(exportRow);

    const importRow = new Adw.ActionRow({ title: _('Importar'), subtitle: _('Carregar um arquivo exportado antes') });
    const importBtn = new Gtk.Button({ label: _('Importar…'), valign: Gtk.Align.CENTER });
    importRow.add_suffix(importBtn);
    importBtn.connect('clicked', () => importConfig(window, settings, uuid, cancellable));
    backupGroup.add(importRow);

    const resetGroup = addGroup(page, null);
    const resetRow = new Adw.ActionRow({
        title: _('Recomeçar'),
        subtitle: _('Voltar todos os ajustes do Pad2PS Dock ao padrão'),
    });
    const resetBtn = new Gtk.Button({ label: _('Restaurar tudo…'), valign: Gtk.Align.CENTER, css_classes: ['destructive-action'] });
    resetBtn.connect('clicked', () => confirmResetAll(window, settings));
    resetRow.add_suffix(resetBtn);
    resetGroup.add(resetRow);

    if (!host) window.add(page);
}


function exportConfig(window, settings, uuid, cancellable = null) {
    if (cancellable && cancellable.is_cancelled()) return;
    const dialog = new Gtk.FileDialog({ title: _('Exportar configurações do Pad2PS Dock'), initial_name: 'pad2ps-dock-config.json' });
    dialog.save(window, cancellable, (dlg, res) => {
        let file;
        try {
            file = dlg.save_finish(res);
        } catch (_e) {
            return;
        }
        if (cancellable && cancellable.is_cancelled()) return;

        const isIndependent = settings.get_boolean('independent-dock');
        const configDir = GLib.build_filenamev([GLib.get_user_config_dir(), uuid]);
        const config = { settings: {}, favorites: [], pinnedApps: null, folders: null };

        for (const key of settings.list_keys()) {
            if (isIndependent && key === 'app-folders') continue;
            config.settings[key] = settings.get_value(key).deep_unpack();
        }

        const readJson = name => {
            try {
                const [, contents] = GLib.file_get_contents(GLib.build_filenamev([configDir, name]));
                return JSON.parse(new TextDecoder().decode(contents));
            } catch (_e) {
                return [];
            }
        };

        if (isIndependent) {
            config.pinnedApps = readJson('pad2ps-apps.json');
            config.folders = readJson('pad2ps-folders.json');
        } else {
            config.favorites = new Gio.Settings({ schema_id: 'org.gnome.shell' }).get_strv('favorite-apps');
        }

        const path = file.get_path();
        if (path) GLib.file_set_contents(path, JSON.stringify(config, null, 2));
    });
}

function importConfig(window, settings, uuid, cancellable = null) {
    if (cancellable && cancellable.is_cancelled()) return;
    const filter = new Gtk.FileFilter();
    filter.set_name(_('Configurações do Pad2PS Dock (JSON)'));
    filter.add_mime_type('application/json');
    const filters = Gio.ListStore.new(Gtk.FileFilter);
    filters.append(filter);

    new Gtk.FileDialog({ title: _('Importar configurações do Pad2PS Dock'), filters }).open(window, cancellable, (dlg, res) => {
        let file;
        try {
            file = dlg.open_finish(res);
        } catch (_e) {
            return;
        }
        if (cancellable && cancellable.is_cancelled()) return;

        file.load_contents_async(cancellable, (f, r) => {
            let config;
            try {
                const [, contents] = f.load_contents_finish(r);
                config = JSON.parse(new TextDecoder().decode(contents));
            } catch (_e) {
                return;
            }

            const schema = settings.settings_schema;
            for (const [key, value] of Object.entries(config.settings || {})) {
                if (!schema.has_key(key)) continue;
                const type = schema.get_key(key).get_value_type().dup_string();
                settings.set_value(key, new GLib.Variant(type, value));
            }

            const configDir = GLib.build_filenamev([GLib.get_user_config_dir(), uuid]);
            const writeJson = (name, data) => {
                GLib.mkdir_with_parents(configDir, 0o755);
                GLib.file_set_contents(GLib.build_filenamev([configDir, name]), JSON.stringify(data, null, 2));
            };

            if (settings.get_boolean('independent-dock')) {
                if (Array.isArray(config.pinnedApps)) writeJson('pad2ps-apps.json', config.pinnedApps);
                if (Array.isArray(config.folders)) writeJson('pad2ps-folders.json', config.folders);
            } else if (Array.isArray(config.favorites)) {
                new Gio.Settings({ schema_id: 'org.gnome.shell' }).set_strv('favorite-apps', config.favorites);
            }
        });
    });
}

function confirmResetAll(window, settings) {
    const isGnome45 = !Adw.AlertDialog;
    const heading = _('Restaurar todos os ajustes?');
    const body = _('O Pad2PS Dock volta a como era no primeiro dia. Isso não pode ser desfeito.');
    const dialog = isGnome45
        ? new Adw.MessageDialog({ heading, body, transient_for: window, modal: true })
        : new Adw.AlertDialog({ heading, body });

    dialog.add_response('cancel', _('Cancelar'));
    dialog.add_response('reset', _('Restaurar'));
    dialog.set_response_appearance('reset', Adw.ResponseAppearance.DESTRUCTIVE);
    dialog.connect('response', (dlg, response) => {
        if (response === 'reset') settings.list_keys().forEach(key => settings.reset(key));
        if (isGnome45) dlg.close();
    });
    presentDialog(window, dialog, isGnome45);
}