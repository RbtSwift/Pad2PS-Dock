// Preferências da Pad2PS Dock 3.0.0 — páginas no estilo Deepin Control Center.

import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';

import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {DockSettings} from './src/core/settings.js';
import {comboRow, group, page, spinRow, switchRow} from './src/prefs/widgets.js';

export default class Pad2PSDockPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = new DockSettings(this);

        window.set_default_size(820, 760);
        window.add(this._dockPage(settings));
        window.add(this._launcherPage(settings));
        window.add(this._appearancePage(settings));
        window.add(this._modulesPage(settings));

        window.connect('destroy', () => settings.destroy());
    }

    _dockPage(settings) {
        return page({
            title: 'Dock',
            iconName: 'preferences-desktop-dock-symbolic',
            groups: [
                group('Modo e posição', [
                    comboRow({
                        title: 'Modo da dock',
                        subtitle: 'Fashion é a cápsula flutuante do Deepin; Efficient é a barra contínua.',
                        key: 'dock-mode',
                        settings,
                        options: [
                            {value: 'fashion', label: 'Deepin Fashion (flutuante)'},
                            {value: 'efficient', label: 'Deepin Efficient (barra)'},
                        ],
                    }),
                    comboRow({
                        title: 'Posição na tela',
                        subtitle: 'Borda onde a dock é ancorada.',
                        key: 'dock-position',
                        settings,
                        options: [
                            {value: 'bottom', label: 'Inferior'},
                            {value: 'top', label: 'Superior'},
                            {value: 'left', label: 'Esquerda'},
                            {value: 'right', label: 'Direita'},
                        ],
                    }),
                    comboRow({
                        title: 'Múltiplos monitores',
                        subtitle: 'Uma dock por monitor, criadas dinamicamente.',
                        key: 'dock-monitors',
                        settings,
                        options: [
                            {value: 'primary', label: 'Apenas o monitor principal'},
                            {value: 'all', label: 'Todos os monitores'},
                        ],
                    }),
                ]),
                group('Comportamento', [
                    comboRow({
                        title: 'Ocultação',
                        subtitle: 'Mesmos modos do dde-dock: sempre visível, inteligente e auto-ocultar.',
                        key: 'dock-hide-mode',
                        settings,
                        options: [
                            {value: 'always', label: 'Sempre visível'},
                            {value: 'intellihide', label: 'Ocultação inteligente'},
                            {value: 'autohide', label: 'Auto-ocultar'},
                        ],
                    }),
                    spinRow({
                        title: 'Tamanho dos ícones',
                        subtitle: 'Pixels lógicos dos ícones de aplicativos.',
                        key: 'dock-icon-size',
                        settings,
                        min: 16,
                        max: 64,
                        step: 2,
                    }),
                    switchRow({
                        title: 'Ocultar a barra superior do GNOME',
                        subtitle: 'Experiência Deepin pura; a barra é restaurada ao desativar.',
                        key: 'hide-gnome-panel',
                        settings,
                    }),
                    switchRow({
                        title: 'Desfoque de fundo',
                        subtitle: 'Vidro fosco atrás da dock.',
                        key: 'dock-blur',
                        settings,
                    }),
                ]),
            ],
        });
    }

    _launcherPage(settings) {
        return page({
            title: 'Menu de aplicativos',
            iconName: 'view-app-grid-symbolic',
            groups: [
                group('Estilo', [
                    comboRow({
                        title: 'Modo do launcher',
                        subtitle: 'Tela cheia do dde-launcher ou janela compacta do dde-launchpad.',
                        key: 'launcher-mode',
                        settings,
                        options: [
                            {value: 'fullscreen', label: 'Deepin Tela Cheia'},
                            {value: 'windowed', label: 'Deepin Janela Compacta'},
                        ],
                    }),
                    spinRow({
                        title: 'Colunas da grade',
                        subtitle: 'O dde-launcher usa 7 colunas por 4 linhas.',
                        key: 'launcher-columns',
                        settings,
                        min: 4,
                        max: 10,
                        step: 1,
                    }),
                    spinRow({
                        title: 'Tamanho dos ícones',
                        subtitle: 'Ícones das grades de aplicativos.',
                        key: 'launcher-icon-size',
                        settings,
                        min: 32,
                        max: 96,
                        step: 4,
                    }),
                ]),
                group('Busca unificada (Grand Search)', [
                    switchRow({
                        title: 'Busca unificada',
                        subtitle: 'Pesquisa agrupada por seções no topo do launcher.',
                        key: 'search-enabled',
                        settings,
                    }),
                    switchRow({
                        title: 'Arquivos recentes',
                        subtitle: 'Inclui os arquivos recentes do sistema.',
                        key: 'search-recent-files',
                        settings,
                    }),
                    switchRow({
                        title: 'Configurações do sistema',
                        subtitle: 'Abre painéis do gnome-control-center.',
                        key: 'search-settings',
                        settings,
                    }),
                    switchRow({
                        title: 'Pesquisa na web',
                        subtitle: 'Última seção quando nada local corresponde.',
                        key: 'search-web',
                        settings,
                    }),
                ]),
                group('Pré-visualização rápida', [
                    switchRow({
                        title: 'Quick Look',
                        subtitle: 'Miniatura, trecho de texto e metadados ao selecionar um arquivo.',
                        key: 'preview-enabled',
                        settings,
                    }),
                ]),
            ],
        });
    }

    _appearancePage(settings) {
        return page({
            title: 'Aparência',
            iconName: 'preferences-desktop-theme-symbolic',
            groups: [
                group('Tema Deepin', [
                    comboRow({
                        title: 'Esquema de cores',
                        subtitle: 'Sem paletas customizadas: apenas o claro/escuro nativo do Deepin.',
                        key: 'theme',
                        settings,
                        options: [
                            {value: 'auto', label: 'Seguir o sistema'},
                            {value: 'light', label: 'Deepin Claro'},
                            {value: 'dark', label: 'Deepin Escuro'},
                        ],
                    }),
                    spinRow({
                        title: 'Transparência',
                        subtitle: 'Opacidade do vidro da dock (0,30 a 1,00).',
                        key: 'dock-opacity',
                        settings,
                        min: 0.3,
                        max: 1.0,
                        step: 0.05,
                        digits: 2,
                    }),
                ]),
            ],
        });
    }

    _modulesPage(settings) {
        const pinnedReset = new Adw.ActionRow({
            title: 'Aplicativos fixados',
            subtitle: 'Restaura a lista padrão de fixados na dock.',
        });
        const resetButton = new Gtk.Button({
            label: 'Restaurar',
            valign: Gtk.Align.CENTER,
        });
        resetButton.add_css_class('flat');
        resetButton.connect('clicked', () => settings.settings.reset('pinned-apps'));
        pinnedReset.add_suffix(resetButton);

        return page({
            title: 'Módulos da dock',
            iconName: 'applications-system-symbolic',
            groups: [
                group('Plugins DDE', [
                    switchRow({
                        title: 'Monitor do sistema (CPU/RAM)',
                        subtitle: 'Indicador compacto com popover de processos.',
                        key: 'show-system-monitor',
                        settings,
                    }),
                    spinRow({
                        title: 'Intervalo de amostragem',
                        subtitle: 'Segundos entre leituras de /proc.',
                        key: 'monitor-interval',
                        settings,
                        min: 1,
                        max: 10,
                        step: 1,
                    }),
                    switchRow({
                        title: 'Área de transferência',
                        subtitle: 'Histórico de textos e links copiados.',
                        key: 'show-clipboard',
                        settings,
                    }),
                    switchRow({
                        title: 'Multitarefa',
                        subtitle: 'Botão de visão geral ao lado do launcher.',
                        key: 'show-multitask',
                        settings,
                    }),
                    switchRow({
                        title: 'Layout de teclado',
                        key: 'show-keyboard-layout',
                        settings,
                    }),
                    switchRow({
                        title: 'Bateria',
                        subtitle: 'Oculto automaticamente quando não há bateria.',
                        key: 'show-battery',
                        settings,
                    }),
                    switchRow({
                        title: 'Notificações',
                        key: 'show-notifications',
                        settings,
                    }),
                    switchRow({
                        title: 'Lixeira',
                        subtitle: 'Com contagem e menu para esvaziar.',
                        key: 'show-trash',
                        settings,
                    }),
                    switchRow({
                        title: 'Relógio e calendário',
                        subtitle: 'HH:mm em 24h com popover de calendário.',
                        key: 'show-clock',
                        settings,
                    }),
                    switchRow({
                        title: 'Botão de energia',
                        subtitle: 'Abre o overlay de sessão do Deepin.',
                        key: 'show-power-button',
                        settings,
                    }),
                    switchRow({
                        title: 'Mostrar área de trabalho',
                        subtitle: 'Filete lateral no canto extremo da dock.',
                        key: 'show-desktop',
                        settings,
                    }),
                    switchRow({
                        title: 'Rede, volume e energia',
                        subtitle: 'Ícones simbólicos que abrem o painel rápido.',
                        key: 'quick-toggles',
                        settings,
                    }),
                ]),
                group('Fixados', [pinnedReset]),
            ],
        });
    }
}
