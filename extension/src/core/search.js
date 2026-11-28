// Busca unificada no estilo dde-grand-search: seções agrupadas.

import {readRecentFiles} from './catalog.js';

export const SETTINGS_PANELS = [
    {id: 'wifi', name: 'Wi-Fi', panel: 'wifi'},
    {id: 'bluetooth', name: 'Bluetooth', panel: 'bluetooth'},
    {id: 'background', name: 'Aparência', panel: 'background'},
    {id: 'notifications', name: 'Notificações', panel: 'notifications'},
    {id: 'power', name: 'Energia', panel: 'power'},
    {id: 'display', name: 'Monitores', panel: 'display'},
    {id: 'sound', name: 'Som', panel: 'sound'},
    {id: 'keyboard', name: 'Teclado', panel: 'keyboard'},
    {id: 'mouse', name: 'Mouse e touchpad', panel: 'mouse'},
    {id: 'printers', name: 'Impressoras', panel: 'printers'},
    {id: 'region', name: 'Região e idioma', panel: 'region'},
    {id: 'universal-access', name: 'Acessibilidade', panel: 'universal-access'},
    {id: 'network', name: 'Rede', panel: 'network'},
    {id: 'sharing', name: 'Compartilhamento', panel: 'sharing'},
    {id: 'users', name: 'Usuários', panel: 'user-accounts'},
    {id: 'privacy', name: 'Privacidade', panel: 'privacy'},
    {id: 'applications', name: 'Aplicativos padrão', panel: 'applications'},
];

const MATH_TOKEN = /^\s*[-+*/%^().,\d\s]+$/;

/** Avaliador aritmético seguro (shunting-yard, sem eval). */
export function evaluateExpression(expression) {
    const text = String(expression).replace(/\s+/g, '');
    if (!text || !MATH_TOKEN.test(text) || !/[+\-*/%^]/.test(text))
        return null;
    if (!/\d/.test(text))
        return null;

    const tokens = text.match(/\d+\.?\d*|[+\-*/%^()]/g);
    if (!tokens)
        return null;

    const output = [];
    const operators = [];
    const precedence = {'+': 1, '-': 1, '*': 2, '/': 2, '%': 2, '^': 3};

    let previous = null;
    for (const token of tokens) {
        if (/^\d/.test(token)) {
            output.push(Number(token));
        } else if (token === '(') {
            operators.push(token);
        } else if (token === ')') {
            while (operators.length && operators[operators.length - 1] !== '(')
                output.push(operators.pop());
            if (!operators.length)
                return null;
            operators.pop();
        } else {
            // Menos unário
            if (token === '-' && (previous === null || previous === '(' ||
                (typeof previous === 'string' && previous !== ')'))) {
                output.push(0);
            }
            while (operators.length) {
                const top = operators[operators.length - 1];
                if (top === '(')
                    break;
                const topPrec = precedence[top] ?? 0;
                const tokenPrec = precedence[token] ?? 0;
                if (topPrec > tokenPrec || (topPrec === tokenPrec && token !== '^'))
                    output.push(operators.pop());
                else
                    break;
            }
            operators.push(token);
        }
        previous = token;
    }
    while (operators.length) {
        const op = operators.pop();
        if (op === '(')
            return null;
        output.push(op);
    }

    const stack = [];
    for (const item of output) {
        if (typeof item === 'number') {
            stack.push(item);
            continue;
        }
        const b = stack.pop();
        const a = stack.pop();
        if (a === undefined || b === undefined)
            return null;
        let value;
        switch (item) {
        case '+': value = a + b; break;
        case '-': value = a - b; break;
        case '*': value = a * b; break;
        case '/': value = b === 0 ? NaN : a / b; break;
        case '%': value = b === 0 ? NaN : a % b; break;
        case '^': value = a ** b; break;
        default: return null;
        }
        if (!Number.isFinite(value))
            return null;
        stack.push(value);
    }
    if (stack.length !== 1)
        return null;
    return Math.round(stack[0] * 1e6) / 1e6;
}

export class UnifiedSearch {
    constructor(settings, catalog) {
        this._settings = settings;
        this._catalog = catalog;
        this._recents = [];
        this._recentsLoaded = false;
    }

    get recents() {
        return this._recents;
    }

    loadRecents() {
        if (!this._settings.searchRecentFiles)
            return;
        readRecentFiles(entries => {
            this._recents = entries;
            this._recentsLoaded = true;
        });
    }

    search(query) {
        const text = query.trim();
        const groups = [];
        if (!text)
            return groups;

        const apps = this._catalog.find(text).slice(0, 8).map(app => ({
            kind: 'app',
            title: app.name,
            subtitle: app.description || 'Aplicativo',
            app,
        }));
        if (apps.length)
            groups.push({id: 'apps', title: 'Aplicativos', items: apps});

        if (this._settings.searchRecentFiles && this._recentsLoaded) {
            const needle = text.toLowerCase();
            const files = this._recents
                .filter(entry => entry.name.toLowerCase().includes(needle))
                .slice(0, 6)
                .map(entry => ({
                    kind: 'file',
                    title: entry.name,
                    subtitle: entry.uri.replace('file://', ''),
                    uri: entry.uri,
                }));
            if (files.length)
                groups.push({id: 'files', title: 'Arquivos recentes', items: files});
        }

        if (this._settings.searchSettings) {
            const needle = text.toLowerCase();
            const panels = SETTINGS_PANELS
                .filter(panel => panel.name.toLowerCase().includes(needle))
                .slice(0, 5)
                .map(panel => ({
                    kind: 'settings',
                    title: panel.name,
                    subtitle: 'Configurações do sistema',
                    panel: panel.panel,
                }));
            if (panels.length)
                groups.push({id: 'settings', title: 'Configurações', items: panels});
        }

        const value = evaluateExpression(text);
        if (value !== null) {
            groups.push({
                id: 'calc',
                title: 'Cálculo',
                items: [{
                    kind: 'calc',
                    title: `${value}`.replace('.', ','),
                    subtitle: `${text} =`,
                    expression: text,
                    value,
                }],
            });
        }

        if (this._settings.searchWeb && !value) {
            groups.push({
                id: 'web',
                title: 'Web',
                items: [{
                    kind: 'web',
                    title: `Pesquisar “${text}” na web`,
                    subtitle: 'Abrir no navegador padrão',
                    query: text,
                }],
            });
        }

        return groups;
    }

    flatten(groups) {
        return groups.flatMap(group => group.items);
    }
}
