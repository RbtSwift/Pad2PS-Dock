/*
 * Pad2PS Dock — janela de preferências.
 *
 * Layout reciclado da versão anterior (sidebar lateral + Adw.NavigationSplitView),
 * agora com apenas as páginas que a dock reconstruída realmente usa.
 *
 * GPL-3.0-or-later.
 */

import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';
import Pango from 'gi://Pango';

import { ExtensionPreferences } from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import { DockSettings } from './src/core/settings.js';
import { Bindings, clockFormatRow, colorRow, comboRow, spinDoubleRow, spinRow, switchRow } from './src/prefs/widgets.js';

const APP_NAME = 'Pad2PS Dock';
const WINDOW_WIDTH = 980;
const WINDOW_HEIGHT = 780;
const SIDEBAR_WIDTH = 240;
const FALLBACK_ICON = 'preferences-other-symbolic';

/* --------------------------------------------------------------- páginas */

function buildDockPage(settings, bindings, page) {
    const gsettings = settings.gsettings;

    const appearance = new Adw.PreferencesGroup({
        title: 'Aparência da dock',
        description: 'Os dois modos vêm do DDE: Fashion flutua, Efficient ocupa a borda.',
    });
    page.add(appearance);

    comboRow(bindings, appearance, gsettings, 'dock-mode', {
        title: 'Modo da dock',
        subtitle: 'Fashion: cápsula flutuante com cantos arredondados. Efficient: barra contínua.',
        options: [
            { value: 'fashion', label: 'Deepin Fashion (flutuante)' },
            { value: 'efficient', label: 'Deepin Efficient (barra completa)' },
        ],
    });

    spinRow(bindings, appearance, gsettings, 'icon-size', {
        title: 'Tamanho dos ícones',
        subtitle: 'Lado do ícone na dock, em pixels.',
        min: 24,
        max: 96,
        step: 2,
    });

    spinRow(bindings, appearance, gsettings, 'icon-spacing', {
        title: 'Espaçamento entre ícones',
        min: 0,
        max: 32,
    });

    spinRow(bindings, appearance, gsettings, 'dock-margin', {
        title: 'Margem da borda',
        subtitle: 'Distância da cápsula até a borda inferior (ignorada no modo Efficient).',
        min: 0,
        max: 64,
    });

    spinRow(bindings, appearance, gsettings, 'border-radius', {
        title: 'Raio dos cantos',
        subtitle: 'Aplicado apenas no modo Fashion.',
        min: 0,
        max: 40,
    });

    colorRow(bindings, appearance, gsettings, 'background-color', {
        title: 'Cor de fundo',
    });

    spinRow(bindings, appearance, gsettings, 'background-opacity', {
        title: 'Opacidade do fundo (%)',
        min: 20,
        max: 100,
        step: 5,
    });

    colorRow(bindings, appearance, gsettings, 'accent-color', {
        title: 'Cor de destaque',
        subtitle: 'Indicadores de janela, foco e realces (padrão #f86999).',
    });

    const behavior = new Adw.PreferencesGroup({ title: 'Comportamento' });
    page.add(behavior);

    switchRow(bindings, behavior, gsettings, 'hover-zoom', {
        title: 'Ampliar ícones ao passar o mouse',
        subtitle: 'Zoom suave com os vizinhos acompanhando, como no dde-dock.',
    });

    spinDoubleRow(bindings, behavior, gsettings, 'hover-zoom-factor', {
        title: 'Fator de ampliação',
        min: 1,
        max: 2,
        step: 0.05,
    });

    comboRow(bindings, behavior, gsettings, 'indicator-style', {
        title: 'Indicador de janela aberta',
        options: [
            { value: 'dash', label: 'Traço' },
            { value: 'dot', label: 'Ponto' },
            { value: 'line', label: 'Linha vertical' },
            { value: 'none', label: 'Nenhum' },
        ],
    });

    switchRow(bindings, behavior, gsettings, 'show-pinned-running-separator', {
        title: 'Separador entre fixados e abertos',
    });

    switchRow(bindings, behavior, gsettings, 'show-running-apps', {
        title: 'Mostrar aplicativos abertos não fixados',
    });
}

function buildMenuPage(settings, bindings, page) {
    const gsettings = settings.gsettings;

    const menu = new Adw.PreferencesGroup({
        title: 'Menu de aplicativos',
        description: 'Categorias lidas de verdade do applications.menu (GMenu) e busca instantânea.',
    });
    page.add(menu);

    comboRow(bindings, menu, gsettings, 'app-menu-style', {
        title: 'Estilo do menu',
        options: [
            { value: 'launchpad', label: 'Deepin Launchpad (compacto)' },
            { value: 'fullscreen', label: 'Deepin Fullscreen (tela cheia)' },
            { value: 'windows7', label: 'Windows 7 / Zorin (duas colunas)' },
        ],
    });

    spinRow(bindings, menu, gsettings, 'app-menu-icon-size', {
        title: 'Tamanho dos ícones do menu',
        min: 32,
        max: 96,
        step: 4,
    });

    const button = new Adw.PreferencesGroup({ title: 'Botão do menu' });
    page.add(button);

    spinRow(bindings, button, gsettings, 'launcher-icon-size', {
        title: 'Tamanho da logo',
        subtitle: 'Aplicado em tempo real na dock.',
        min: 16,
        max: 64,
    });

    switchRow(bindings, button, gsettings, 'show-apps-label', {
        title: 'Mostrar o rótulo "Aplicativos"',
        subtitle: 'Desligado por padrão: só a logo aparece.',
    });
}

function buildClockPage(settings, bindings, page) {
    const gsettings = settings.gsettings;

    const clock = new Adw.PreferencesGroup({
        title: 'Relógio',
        description: 'O formato vem de org.gnome.desktop.interface e vale para o sistema inteiro.',
    });
    page.add(clock);

    switchRow(bindings, clock, gsettings, 'show-clock', {
        title: 'Mostrar relógio',
    });

    clockFormatRow(bindings, clock, settings, {
        title: 'Formato 24 horas',
        subtitle: 'Grava o formato em Configurações do GNOME › Relógio e calendário.',
    });

    const modules = new Adw.PreferencesGroup({ title: 'Módulos da extremidade' });
    page.add(modules);

    switchRow(bindings, modules, gsettings, 'show-workspace-pill', {
        title: 'Pílula de áreas de trabalho',
        subtitle: 'Aparece à esquerda dos aplicativos no modo Efficient.',
    });

    switchRow(bindings, modules, gsettings, 'show-tray', {
        title: 'Bandeja do sistema',
        subtitle: 'Botão que abre as Configurações Rápidas do GNOME.',
    });

    switchRow(bindings, modules, gsettings, 'show-desktop-button', {
        title: 'Botão de mostrar área de trabalho',
        subtitle: 'Minimiza todas as janelas; clicar de novo restaura.',
    });
}

function buildAboutPage(extension, page) {
    const about = new Adw.PreferencesGroup();
    page.add(about);

    const header = new Adw.ActionRow({
        title: 'Pad2PS Dock',
        subtitle: `${extension.metadata['version-name']} · GNOME Shell 45–51`,
    });

    const picture = logoPicture(extension.path, 64);
    if (picture)
        header.add_prefix(picture);
    about.add(header);

    const inspiration = new Adw.PreferencesGroup({
        title: 'Inspiração',
        description: 'Reconstruída do zero a partir da arquitetura e das proporções do DDE (Deepin), em GJS puro.',
    });
    page.add(inspiration);

    for (const [title, subtitle] of [
        ['dde-dock', 'Modos Fashion (cápsula) e Efficient (barra), relógio, bandeja e botão de área de trabalho.'],
        ['dde-launchpad', 'Launchpad compacto com busca no topo, categorias e rodapé de energia.'],
        ['dde-launcher', 'Grade translúcida em tela cheia com categorias e busca instantânea.'],
    ]) {
        const row = new Adw.ActionRow({ title, subtitle });
        row.add_suffix(new Gtk.LinkButton({
            uri: `https://github.com/linuxdeepin/${title}`,
            label: 'Abrir',
            valign: Gtk.Align.CENTER,
        }));
        inspiration.add(row);
    }

    const credits = new Adw.PreferencesGroup({ title: 'Créditos & licença' });
    page.add(credits);

    credits.add(new Adw.ActionRow({
        title: 'Pad2PS (Ravi Rosa / RbtSwift)',
        subtitle: 'Identidade visual, paleta #14141e com acentos #f86999, empacotamento e documentação.',
    }));
    credits.add(new Adw.ActionRow({
        title: 'Linux Deepin',
        subtitle: 'dde-dock, dde-launcher e dde-launchpad são software livre sob GPL-3.0 e serviram de referência visual e arquitetural.',
    }));
    credits.add(new Adw.ActionRow({
        title: 'Licença',
        subtitle: 'GNU General Public License v3.0 ou posterior (GPL-3.0-or-later).',
    }));

    const links = new Adw.PreferencesGroup({ title: 'Links' });
    page.add(links);

    for (const [title, subtitle, uri] of [
        ['Repositório', 'github.com/RbtSwift/Pad2PS-Dock', 'https://github.com/RbtSwift/Pad2PS-Dock'],
        ['Discord do Pad2PS', 'discord.gg/TWfKNvGkcj', 'https://discord.gg/TWfKNvGkcj'],
        ['Portal Pad2PS', 'pad2ps.com.br', 'https://pad2ps.com.br'],
    ]) {
        const row = new Adw.ActionRow({ title, subtitle });
        row.add_suffix(new Gtk.LinkButton({ uri, label: 'Abrir', valign: Gtk.Align.CENTER }));
        links.add(row);
    }
}

const PAGES = [
    { title: 'Dock', icon: 'video-display-symbolic', build: buildDockPage },
    { title: 'Menu de Apps', icon: 'view-app-grid-symbolic', build: buildMenuPage },
    { title: 'Relógio & Módulos', icon: 'preferences-system-time-symbolic', build: buildClockPage },
    { title: 'Sobre & Créditos', icon: 'help-about-symbolic', build: buildAboutPage },
];

/* ---------------------------------------------------------------- apoio */

function loadPrefsCss(path) {
    const provider = new Gtk.CssProvider();
    try {
        provider.load_from_path(`${path}/prefs.css`);
    } catch (error) {
        console.warn(`[Pad2PS Dock] prefs.css: ${error.message}`);
        return;
    }
    Gtk.StyleContext.add_provider_for_display(
        Gdk.Display.get_default(),
        provider,
        Gtk.STYLE_PROVIDER_PRIORITY_USER
    );
}

function logoPicture(path, size) {
    const file = Gio.File.new_for_path(`${path}/assets/pad2ps-dock.svg`);
    if (!file.query_exists(null))
        return null;

    return new Gtk.Picture({
        file,
        width_request: size,
        height_request: size,
        content_fit: Gtk.ContentFit.CONTAIN,
        can_shrink: true,
    });
}

function symbolicName(name) {
    const display = Gdk.Display.get_default();
    if (!display)
        return name;

    const theme = Gtk.IconTheme.get_for_display(display);
    return theme.has_icon(name) ? name : FALLBACK_ICON;
}

function buildSidebarHeader(path) {
    const box = new Gtk.Box({
        orientation: Gtk.Orientation.HORIZONTAL,
        spacing: 8,
        valign: Gtk.Align.CENTER,
    });

    const logo = logoPicture(path, 22);
    if (logo)
        box.append(logo);

    box.append(new Gtk.Label({
        label: APP_NAME,
        css_classes: ['pad2ps-prefs-title'],
        valign: Gtk.Align.CENTER,
    }));

    return new Adw.HeaderBar({
        show_start_title_buttons: false,
        show_end_title_buttons: false,
        title_widget: box,
    });
}

function buildSidebarRow(spec) {
    const box = new Gtk.Box({ orientation: Gtk.Orientation.HORIZONTAL, spacing: 12 });

    box.append(new Gtk.Image({
        icon_name: symbolicName(spec.icon),
        pixel_size: 16,
        valign: Gtk.Align.CENTER,
    }));

    box.append(new Gtk.Label({
        label: spec.title,
        xalign: 0,
        hexpand: true,
        wrap: true,
        wrap_mode: Pango.WrapMode.WORD_CHAR,
        valign: Gtk.Align.CENTER,
        css_classes: ['pad2ps-sidebar-title'],
    }));

    return new Gtk.ListBoxRow({ child: box, activatable: true, tooltip_text: spec.title });
}

/* --------------------------------------------------------------- janela */

export default class Pad2PSDockPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = new DockSettings();
        const bindings = new Bindings();

        loadPrefsCss(this.path);

        window.set_default_size(WINDOW_WIDTH, WINDOW_HEIGHT);
        window.set_title(APP_NAME);
        window.set_search_enabled(false);

        const stack = new Gtk.Stack({
            transition_type: Gtk.StackTransitionType.CROSSFADE,
            transition_duration: 160,
            hexpand: true,
            vexpand: true,
        });

        const pageTitle = new Adw.WindowTitle({ title: PAGES[0].title });
        const contentHeader = new Adw.HeaderBar({ title_widget: pageTitle });

        const toolbar = new Adw.ToolbarView();
        toolbar.add_top_bar(contentHeader);
        toolbar.set_content(stack);

        const listBox = new Gtk.ListBox({
            css_classes: ['navigation-sidebar'],
            selection_mode: Gtk.SelectionMode.SINGLE,
            activate_on_single_click: true,
        });

        const sidebar = new Gtk.Box({
            orientation: Gtk.Orientation.VERTICAL,
            width_request: SIDEBAR_WIDTH,
        });
        sidebar.append(buildSidebarHeader(this.path));
        sidebar.append(new Gtk.ScrolledWindow({
            child: listBox,
            hscrollbar_policy: Gtk.PolicyType.NEVER,
            vexpand: true,
        }));

        const splitView = new Adw.NavigationSplitView({
            min_sidebar_width: SIDEBAR_WIDTH,
            max_sidebar_width: SIDEBAR_WIDTH,
        });
        splitView.set_sidebar(new Adw.NavigationPage({ child: sidebar, title: APP_NAME }));
        splitView.set_content(new Adw.NavigationPage({ child: toolbar, title: APP_NAME }));

        const pages = [];
        for (const [index, spec] of PAGES.entries()) {
            const page = new Adw.PreferencesPage({
                title: spec.title,
                icon_name: symbolicName(spec.icon),
            });
            spec.build(this, settings, bindings, page);
            stack.add_named(page, `page-${index}`);
            pages.push(page);
            listBox.append(buildSidebarRow(spec));
        }

        const showPage = index => {
            const spec = PAGES[index];
            const page = pages[index];
            if (!spec || !page)
                return;
            stack.set_visible_child(page);
            pageTitle.set_title(spec.title);
        };

        listBox.connect('row-selected', (box, row) => {
            if (row)
                showPage(row.get_index());
        });

        listBox.select_row(listBox.get_row_at_index(0));
        showPage(0);

        window.set_content(splitView);

        window.connect('close-request', () => {
            bindings.clear();
            return false;
        });
    }
}
