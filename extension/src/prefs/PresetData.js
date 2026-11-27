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


export const PRESET_BASE = {
    'dock-position': 'BOTTOM',
    'full-width': false,
    'icon-alignment': 'CENTER',
    'hybrid-panel-mode': false,
    'dynamic-panel': false,
    'dynamic-panel-position': 'CENTER',
    'icon-size': 32,
    'icon-spacing': 6,
    'dock-height': 8,
    'dock-margin': 0,
    'dock-padding': 0,
    'border-radius': 18,
    'dock-theme': 'default',
    'background-opacity': 75,
    'blur-enabled': false,
    'show-running-indicators': true,
    'indicator-style': 'dot',
    'indicator-glow': false,
    'hover-zoom': false,
    'hover-zoom-style': 'fluid',
    'hover-zoom-factor': 2.0,
    'hover-animation': false,
    'click-effect': 'none',
    'minimize-effect': 'none',
    'minimized-thumbnails': false,
    'hide-mode': 'none',
    'show-apps-preview': false,
    'peek-effect': false,
    'show-grid-button': true,
    'grid-button-position': 'START',
    'show-desktop-button': false,
    'show-music-pill': false,
    'start-menu': true,
    'start-menu-style': 'windows11',
};

export const presetList = (translate = s => s) => [
    {
        id: 'fresh',
        name: translate('Pad2PS Barra Completa (Padrão)'),
        description: translate('Barra completa na borda inferior, com menu Iniciar, bandeja e relógio no estilo Pad2PS'),
        values: {
            'hybrid-panel-mode': true,
            'full-width': true,
            'icon-size': 28,
            'dock-theme': 'carbon',
            'background-opacity': 95,
            'indicator-style': 'windows',
            'show-apps-preview': true,
            'start-menu-style': 'windows11',
        },
    },
    {
        id: 'gnome',
        name: translate('GNOME Clássico+'),
        description: translate('Parece o dash do GNOME, sem nada extra'),
        values: {
            'icon-size': 44,
            'dock-margin': 8,
            'border-radius': 22,
            'grid-button-position': 'END',
        },
    },
    {
        id: 'macos',
        name: translate('Dock macOS'),
        description: translate('Dock leve que amplia sob o ponteiro e quica ao clicar'),
        values: {
            'icon-size': 48,
            'dock-margin': 6,
            'border-radius': 20,
            'dock-theme': 'ash',
            'hover-zoom': true,
            'hover-zoom-factor': 1.6,
            'click-effect': 'bounce',
            'minimize-effect': 'magic-lamp',
            'minimized-thumbnails': true,
            'hide-mode': 'intelligent',
            'indicator-color-mode': 'dominant',
        },
    },
    {
        id: 'windows11',
        name: translate('Barra Windows 11'),
        description: translate('Uma barra escura com apps centralizados, menu Iniciar, bandeja e relógio'),
        values: {
            'hybrid-panel-mode': true,
            'icon-size': 28,
            'dock-theme': 'carbon',
            'background-opacity': 90,
            'indicator-style': 'windows',
            'show-apps-preview': true,
            'peek-effect': true,
            'show-desktop-button': true,
        },
    },
    {
        id: 'classic',
        name: translate('Barra Clássica'),
        description: translate('Barra sólida de ponta a ponta com apps começando à esquerda'),
        values: {
            'full-width': true,
            'icon-alignment': 'START',
            'icon-size': 30,
            'border-radius': 0,
            'dock-theme': 'carbon',
            'background-opacity': 95,
            'indicator-style': 'line',
            'show-apps-preview': true,
        },
    },
    {
        id: 'island',
        name: translate('Pad2PS Deepin Flutuante'),
        description: translate('Painel compacto que flutua no centro, acima das janelas'),
        values: {
            'hybrid-panel-mode': true,
            'dynamic-panel': true,
            'icon-size': 28,
            'border-radius': 22,
            'dock-theme': 'carbon',
            'background-opacity': 85,
            'indicator-style': 'dash',
            'show-music-pill': true,
        },
    },
    {
        id: 'ubuntu',
        name: translate('Dock Lateral Ubuntu'),
        description: translate('Dock de altura total fixa no lado esquerdo da tela'),
        values: {
            'dock-position': 'LEFT',
            'full-width': true,
            'icon-size': 44,
            'border-radius': 0,
            'dock-theme': 'carbon',
            'background-opacity': 70,
            'grid-button-position': 'END',
        },
    },
    {
        id: 'minimal',
        name: translate('Painel Minimalista'),
        description: translate('Ícones pequenos e nada mais'),
        values: {
            'icon-size': 28,
            'icon-spacing': 4,
            'dock-height': 6,
            'dock-margin': 8,
            'border-radius': 14,
            'show-grid-button': false,
        },
    },
    {
        id: 'showcase',
        name: translate('Vitrine de Efeitos'),
        description: translate('Todos os efeitos no máximo, com cores do seu papel de parede'),
        values: {
            'icon-size': 46,
            'dock-margin': 10,
            'border-radius': 24,
            'dock-theme': 'chameleon',
            'indicator-glow': true,
            'hover-zoom': true,
            'hover-zoom-style': 'coverflow',
            'click-effect': 'jelly',
            'minimize-effect': 'jelly',
            'show-apps-preview': true,
            'peek-effect': true,
            'show-music-pill': true,
        },
    },
];
