/*
 * Pad2PS Dock — busca unificada estilo Grand Search.
 *
 * A pesquisa do launcher deixa de olhar só aplicativos: agrupa resultados em
 * Aplicativos, Arquivos recentes (recently-used.xbel), Configurações, Cálculos
 * rápidos e Pesquisa na web, como o dde-grand-search.
 *
 * GPL-3.0-or-later.
 */

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import { fold } from './catalog.js';
import { launchDesktopId, openPath, openUri } from './actions.js';

const RECENT_PATH = GLib.build_filenamev([GLib.get_home_dir(), '.local', 'share', 'recently-used.xbel']);
const MAX_APPS = 8;
const MAX_RECENT = 5;
const MAX_SETTINGS = 4;

/** Painéis do gnome-control-center que valem um resultado de busca. */
const SETTINGS_PANELS = [
    ['wifi', 'Wi-Fi', 'Redes sem fio e pontos de acesso'],
    ['network', 'Rede', 'Conexões cabeadas, proxy e VPN'],
    ['bluetooth', 'Bluetooth', 'Dispositivos pareados e visibilidade'],
    ['power', 'Energia', 'Bateria, suspensão e economia'],
    ['display', 'Telas', 'Resolução, escala e múltiplos monitores'],
    ['sound', 'Som', 'Saída, entrada e volume'],
    ['keyboard', 'Teclado', 'Repetição de teclas e atalhos'],
    ['mouse', 'Mouse e touchpad', 'Velocidade e rolagem'],
    ['printers', 'Impressoras', 'Filas e impressoras de rede'],
    ['region', 'Região e idioma', 'Idioma, formato de data e teclado'],
    ['users', 'Usuários', 'Contas e desbloqueio automático'],
    ['privacy', 'Privacidade', 'Tela, localização e histórico'],
    ['about', 'Sobre o sistema', 'Hardware, memória e versão do GNOME'],
    ['applications', 'Aplicativos padrão', 'Programas padrão por tipo de arquivo'],
    ['notifications', 'Notificações', 'Avisos e não perturbe'],
    ['multitasking', 'Multitarefa', 'Áreas de trabalho e janelas'],
    ['datetime', 'Data e hora', 'Fuso, formato e relógio'],
    ['universal-access', 'Acessibilidade', 'Zoom, contraste e leitor de tela'],
    ['color', 'Gerenciamento de cor', 'Perfis de cor das telas'],
    ['sharing', 'Compartilhamento', 'Mídia, tela remota e arquivos'],
    ['online-accounts', 'Contas online', 'Contas conectadas ao sistema'],
    ['background', 'Papel de parede', 'Fundo da área de trabalho'],
];

function decodeEntities(text) {
    return String(text)
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}

function fileNameFromUri(uri) {
    try {
        return Gio.File.new_for_uri(uri).get_basename() ?? uri;
    } catch {
        return uri;
    }
}

/* ------------------------------------------------------------ calculadora */

/**
 * Avaliador aritmético sem `eval`: descida recursiva com + - * / % ^ e
 * parênteses. Devolve null quando o texto não é uma conta.
 */
export function evaluateExpression(input) {
    const text = String(input).replace(/,/g, '.').replace(/\s+/g, '');
    if (!text || !/^[0-9.+\-*/%^()]+$/.test(text))
        return null;
    if (!/[0-9]/.test(text) || !/[+\-*/%^]/.test(text))
        return null;

    const tokens = text.match(/\d+\.?\d*|\.\d+|[+\-*/%^()]/g);
    if (!tokens || tokens.join('') !== text)
        return null;

    let index = 0;
    const peek = () => tokens[index];
    const next = () => tokens[index++];

    const parseExpression = () => {
        let value = parseTerm();
        while (peek() === '+' || peek() === '-') {
            const operator = next();
            const right = parseTerm();
            value = operator === '+' ? value + right : value - right;
        }
        return value;
    };

    const parseTerm = () => {
        let value = parsePower();
        while (peek() === '*' || peek() === '/' || peek() === '%') {
            const operator = next();
            const right = parsePower();
            if (operator === '*')
                value *= right;
            else if (operator === '/')
                value = right === 0 ? Number.NaN : value / right;
            else
                value = right === 0 ? Number.NaN : value % right;
        }
        return value;
    };

    const parsePower = () => {
        let value = parseUnary();
        while (peek() === '^') {
            next();
            value = Math.pow(value, parseUnary());
        }
        return value;
    };

    const parseUnary = () => {
        if (peek() === '-') {
            next();
            return -parseUnary();
        }
        if (peek() === '+') {
            next();
            return parseUnary();
        }
        return parseAtom();
    };

    const parseAtom = () => {
        const token = next();
        if (token === '(') {
            const value = parseExpression();
            if (next() !== ')')
                throw new Error('parêntese não fechado');
            return value;
        }
        const number = Number(token);
        if (!Number.isFinite(number))
            throw new Error(`token inválido: ${token}`);
        return number;
    };

    try {
        const result = parseExpression();
        if (index !== tokens.length || !Number.isFinite(result))
            return null;
        return result;
    } catch {
        return null;
    }
}

function formatNumber(value) {
    if (!Number.isFinite(value))
        return '—';
    const rounded = Math.round(value * 1e6) / 1e6;
    return String(rounded).replace('.', ',');
}

/* ----------------------------------------------------------------- busca */

export class UnifiedSearch {
    constructor({ catalog, settings }) {
        this._catalog = catalog;
        this._settings = settings;
        this._recentCache = null;
        this._recentStamp = 0;
    }

    /**
     * @param {string} text consulta
     * @returns {{title: string, items: object[]}[]}
     */
    search(text) {
        const query = String(text ?? '').trim();
        if (!query)
            return [];

        const sections = [];

        const apps = this._apps(query);
        if (apps.length)
            sections.push({ title: 'Aplicativos', items: apps });

        const recent = this._settings.searchRecentFiles ? this._recent(query) : [];
        if (recent.length)
            sections.push({ title: 'Arquivos recentes', items: recent });

        const settings = this._settings.searchSettings ? this._settingsPanels(query) : [];
        if (settings.length)
            sections.push({ title: 'Configurações', items: settings });

        const calculation = this._calculation(query);
        if (calculation)
            sections.push({ title: 'Cálculo', items: [calculation] });

        const web = this._settings.searchWeb ? this._web(query) : [];
        if (web.length)
            sections.push({ title: 'Web', items: web });

        return sections;
    }

    _apps(query) {
        return this._catalog.search(query).slice(0, MAX_APPS).map(app => ({
            app,
            icon: null,
            title: app.get_name(),
            subtitle: 'Aplicativo',
            activate: () => {
                try {
                    app.activate();
                } catch (error) {
                    console.warn(`[Pad2PS Dock] abrir ${app.get_id()}: ${error.message}`);
                }
            },
        }));
    }

    _calculation(query) {
        const result = evaluateExpression(query);
        if (result === null)
            return null;

        return {
            icon: 'accessories-calculator-symbolic',
            title: `${formatNumber(result)}`,
            subtitle: `${query.replace(/\s+/g, ' ')} — copiado para a área de transferência`,
            activate: () => {
                try {
                    St.Clipboard.get_default().set_text(St.ClipboardType.CLIPBOARD, formatNumber(result));
                } catch (error) {
                    console.warn(`[Pad2PS Dock] cópia do cálculo: ${error.message}`);
                }
            },
        };
    }

    _web(query) {
        const uri = `https://duckduckgo.com/?q=${encodeURIComponent(query)}`;
        return [{
            icon: 'web-browser-symbolic',
            title: `Pesquisar “${query}” na web`,
            subtitle: 'DuckDuckGo',
            activate: () => openUri(uri),
        }];
    }

    _settingsPanels(query) {
        const folded = fold(query);
        const results = [];

        for (const [panel, label, subtitle] of SETTINGS_PANELS) {
            if (!fold(label).includes(folded) && !fold(subtitle).includes(folded))
                continue;

            results.push({
                icon: 'emblem-system-symbolic',
                title: label,
                subtitle: `Configurações · ${subtitle}`,
                activate: () => launchDesktopId('org.gnome.Settings.desktop', [panel]),
            });

            if (results.length >= MAX_SETTINGS)
                break;
        }

        return results;
    }

    /* ------------------------------------------------------ arquivos recentes */

    _readRecent() {
        const file = Gio.File.new_for_path(RECENT_PATH);

        let stamp = 0;
        try {
            const info = file.query_info('time::modified', Gio.FileQueryInfoFlags.NONE, null);
            stamp = info.get_attribute_uint64('time::modified');
        } catch {
            this._recentCache = [];
            return this._recentCache;
        }

        if (this._recentCache && stamp === this._recentStamp)
            return this._recentCache;

        let text = null;
        try {
            const [ok, bytes] = file.load_contents(null);
            if (ok)
                text = new TextDecoder('utf-8').decode(bytes);
        } catch (error) {
            console.warn(`[Pad2PS Dock] recentes: ${error.message}`);
        }

        if (!text) {
            this._recentCache = [];
            this._recentStamp = stamp;
            return this._recentCache;
        }

        const entries = [];
        const regex = /<bookmark\b([^>]*)>/g;
        let match;
        while ((match = regex.exec(text)) !== null) {
            const attributes = match[1];
            const href = /href="([^"]+)"/.exec(attributes);
            if (!href)
                continue;

            const modified = /modified="([^"]+)"/.exec(attributes);
            entries.push({
                uri: decodeEntities(href[1]),
                modified: modified ? modified[1] : '',
            });
        }

        entries.sort((a, b) => b.modified.localeCompare(a.modified));

        this._recentCache = entries;
        this._recentStamp = stamp;
        return entries;
    }

    _recent(query) {
        const folded = fold(query);
        const results = [];

        for (const entry of this._readRecent()) {
            const name = fileNameFromUri(entry.uri);
            if (!name || !fold(name).includes(folded))
                continue;

            results.push({
                icon: 'document-open-recent-symbolic',
                title: name,
                subtitle: entry.uri.startsWith('file://') ? 'Arquivo local' : 'Arquivo remoto',
                activate: () => openUri(entry.uri),
            });

            if (results.length >= MAX_RECENT)
                break;
        }

        return results;
    }
}

export { RECENT_PATH, formatNumber, fileNameFromUri };
