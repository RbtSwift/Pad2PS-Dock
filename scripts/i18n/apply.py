#!/usr/bin/env python3
"""Pad2PS Dock — turns the English UI strings of the sources into their pt_BR
counterparts, using scripts/i18n/pt_BR.tsv as the single source of truth, and
generates the English catalogue (locale/en) from the same table."""

import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
EXT = ROOT / 'extension'
TSV = ROOT / 'scripts/i18n/pt_BR.tsv'
DOMAIN = 'pad2ps-dock@rbtswift'

PLURALS = {
    ('%d window', '%d windows'): ('%d janela', '%d janelas'),
    ('%d hour ago', '%d hours ago'): ('%d hora atrás', '%d horas atrás'),
    ('%d day ago', '%d days ago'): ('%d dia atrás', '%d dias atrás'),
}


def load_map():
    table = {}
    for line in TSV.read_text(encoding='utf-8').splitlines():
        if not line or line.startswith('#') or '\t' not in line:
            continue
        en, pt = line.split('\t', 1)
        table[en] = pt
    return table


def js_literal(text, quote):
    return quote + text.replace(quote, '\\' + quote) + quote


def source_files():
    files = [EXT / 'prefs.js']
    files += sorted((EXT / 'src').rglob('*.js'))
    return files


def apply_translations(table):
    touched = 0
    for path in source_files():
        src = path.read_text(encoding='utf-8')
        original = src
        for (en_s, en_p), (pt_s, pt_p) in PLURALS.items():
            for quote in ("'", '"'):
                for single in (en_s, pt_s):
                    needle = f'{quote}{single}{quote}, {quote}{en_p}{quote}'
                    src = src.replace(needle, f'{quote}{pt_s}{quote}, {quote}{pt_p}{quote}')
        for en, pt in table.items():
            for quote in ("'", '"'):
                needle = js_literal(en, quote)
                if needle not in src:
                    continue
                src = src.replace(needle, js_literal(pt, quote))
        if src != original:
            path.write_text(src, encoding='utf-8')
            touched += 1
    return touched


def po_string(text):
    return '"' + text.replace('"', '\\"') + '"'


def build_english_po(table):
    lines = [
        '# English translations for Pad2PS Dock',
        '# Generated from scripts/i18n/pt_BR.tsv — do not edit by hand.',
        'msgid ""',
        'msgstr ""',
        '"Project-Id-Version: Pad2PS Dock\\n"',
        '"MIME-Version: 1.0\\n"',
        '"Content-Type: text/plain; charset=UTF-8\\n"',
        '"Content-Transfer-Encoding: 8bit\\n"',
        '"Language: en\\n"',
        '"Plural-Forms: nplurals=2; plural=(n != 1);\\n"',
        '',
    ]
    reverse = {}
    for en, pt in table.items():
        reverse.setdefault(pt, en)
    for pt, en in sorted(reverse.items()):
        lines.append(f'msgid {po_string(pt)}')
        lines.append(f'msgstr {po_string(en)}')
        lines.append('')
    po = EXT / 'po/en.po'
    po.parent.mkdir(parents=True, exist_ok=True)
    po.write_text('\n'.join(lines), encoding='utf-8')

    out = EXT / 'locale/en/LC_MESSAGES'
    out.mkdir(parents=True, exist_ok=True)
    subprocess.run(['msgfmt', '-o', str(out / f'{DOMAIN}.mo'), str(po)], check=True)
    return po


def remaining_english(table, limit=12):
    pattern = re.compile(r"""_\('((?:[^'\\]|\\.)*)'\)""")
    leftovers = []
    for path in source_files():
        for match in pattern.finditer(path.read_text(encoding='utf-8')):
            text = match.group(1)
            if text in table and table[text] != text:
                leftovers.append(f'{path.relative_to(ROOT)}: {text}')
    return leftovers[:limit]


if __name__ == '__main__':
    table = load_map()
    count = apply_translations(table)
    po = build_english_po(table)
    leftovers = remaining_english(table)
    print(f'arquivos atualizados: {count}')
    print(f'catalogo ingles: {po.relative_to(ROOT)}')
    print(f'strings ainda em ingles: {len(leftovers)}')
    for item in leftovers:
        print('  -', item)
    sys.exit(1 if leftovers else 0)
