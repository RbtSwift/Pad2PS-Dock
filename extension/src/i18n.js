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


import GLib from 'gi://GLib';

import ENGLISH from './i18n/dictionary.js';


/* gjs 1.90 dropped the String.format() helper, and every translated string in
   the UI ("%s", "%d") still relies on it. Restoring it here keeps the dock and
   the preferences window rendering instead of throwing while building labels. */
if (typeof String.prototype.format !== 'function') {
    String.prototype.format = function (...args) {
        let index = 0;
        return String(this).replace(/%(%|(?:\.\d+)?[sdifoxX])/g, (match, spec) => {
            if (spec === '%') return '%';
            if (index >= args.length) return match;

            const value = args[index++];
            const precision = spec.match(/\.(\d+)/);
            const digits = precision ? Number(precision[1]) : 6;

            switch (spec.slice(-1)) {
            case 'd':
            case 'i': return String(Math.trunc(Number(value)));
            case 'f': return Number(value).toFixed(digits);
            case 'x': return Math.trunc(Number(value)).toString(16);
            case 'X': return Math.trunc(Number(value)).toString(16).toUpperCase();
            case 'o': return Math.trunc(Number(value)).toString(8);
            default: return String(value);
            }
        });
    };
}

export const LANGUAGE_KEY = 'ui-language';
export const SYSTEM_LANGUAGE = 'auto';
export const PORTUGUESE = 'pt_BR';
export const ENGLISH_LANGUAGE = 'en';

let _language = PORTUGUESE;
let _settings = null;
let _settingsId = 0;


function normalize(language) {
    return language === ENGLISH_LANGUAGE ? ENGLISH_LANGUAGE : PORTUGUESE;
}

export function systemLanguage() {
    for (const name of GLib.get_language_names()) {
        if (name.toLowerCase().replace('-', '_').startsWith('pt'))
            return PORTUGUESE;
        if (name.toLowerCase().replace('-', '_').startsWith('en'))
            return ENGLISH_LANGUAGE;
    }
    return PORTUGUESE;
}

export function resolveLanguage(preference) {
    if (preference === PORTUGUESE || preference === ENGLISH_LANGUAGE)
        return preference;
    return systemLanguage();
}

export function setLanguage(language) {
    _language = normalize(language);
}

export function getLanguage() {
    return _language;
}

export function isEnglish() {
    return _language === ENGLISH_LANGUAGE;
}

/** Follows the ui-language key of the extension settings. */
export function bindSettings(settings) {
    unbindSettings();
    _settings = settings;
    setLanguage(resolveLanguage(settings.get_string(LANGUAGE_KEY)));
    _settingsId = settings.connect(`changed::${LANGUAGE_KEY}`, () => {
        setLanguage(resolveLanguage(settings.get_string(LANGUAGE_KEY)));
    });
}

export function unbindSettings() {
    if (_settings && _settingsId) {
        _settings.disconnect(_settingsId);
        _settingsId = 0;
    }
    _settings = null;
}

/** Translates a Portuguese source string to the active interface language. */
export function _(text) {
    if (_language !== ENGLISH_LANGUAGE) return text;
    const translated = ENGLISH[text];
    return translated === undefined ? text : translated;
}

export function ngettext(singular, plural, count) {
    return _((count === 1) ? singular : plural);
}
