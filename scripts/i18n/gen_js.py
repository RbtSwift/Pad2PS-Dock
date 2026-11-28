#!/usr/bin/env python3
"""Pad2PS Dock — generates extension/src/i18n/dictionary.js.

The sources are written in Brazilian Portuguese and scripts/i18n/pt_BR.tsv maps
the English wording to the Portuguese one. The interface language switch needs
the opposite direction at runtime, so this script reverses that table and emits
a plain JavaScript module that both the shell process and the preferences
window can import.
"""

import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
TSV = ROOT / 'scripts/i18n/pt_BR.tsv'
OUT = ROOT / 'extension/src/i18n/dictionary.js'

HEADER = """/*
* Pad2PS Dock — generated file, do not edit by hand.
*
* Portuguese (source) to English dictionary used by src/i18n.js when the
* interface language is set to English. Regenerate with:
*   python3 scripts/i18n/gen_js.py
*/
"""


def load_pairs():
    pairs = {}
    for line in TSV.read_text(encoding='utf-8').splitlines():
        if not line or line.startswith('#') or '\t' not in line:
            continue
        english, portuguese = line.split('\t', 1)
        if not english.strip() or not portuguese.strip():
            continue
        pairs.setdefault(portuguese, english)
    return pairs


def main():
    pairs = load_pairs()
    lines = [HEADER, 'export default {']
    for portuguese in sorted(pairs):
        lines.append(f'    {json.dumps(portuguese, ensure_ascii=False)}: {json.dumps(pairs[portuguese], ensure_ascii=False)},')
    lines.append('};')
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text('\n'.join(lines) + '\n', encoding='utf-8')
    print(f'{OUT.relative_to(ROOT)}: {len(pairs)} entries')
    return 0


if __name__ == '__main__':
    sys.exit(main())
