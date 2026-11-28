#!/usr/bin/env python3
"""Pad2PS Dock — validates that the preferences window exposes every setting.

Every key declared in the GSettings schema must appear as a string literal in
the prefs sources (extension/prefs.js or extension/src/prefs/**). Keys that the
interface wires through a helper still show up, because the key names live in
explicit arrays next to the helper call.

Exit status is 1 and the missing keys are printed when something is uncovered.
"""

import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
EXT = ROOT / 'extension'
SCHEMA = EXT / 'schemas/org.gnome.shell.extensions.pad2ps-dock.gschema.xml'

KEY_RE = re.compile(r'<key name="([^"]+)" type="([^"]+)"')


def schema_keys():
    return [(name, kind) for name, kind in KEY_RE.findall(SCHEMA.read_text(encoding='utf-8'))]


def prefs_sources():
    files = [EXT / 'prefs.js']
    files += sorted((EXT / 'src/prefs').rglob('*.js'))
    return files


def main():
    keys = schema_keys()
    sources = prefs_sources()
    blob = '\n'.join(path.read_text(encoding='utf-8') for path in sources)

    missing = [f'{name} ({kind})' for name, kind in keys if f"'{name}'" not in blob and f'"{name}"' not in blob]

    print(f'chaves no schema: {len(keys)}')
    print(f'arquivos de preferências: {len(sources)}')

    if missing:
        print(f'\nfaltando controle para {len(missing)} chave(s):')
        for entry in missing:
            print(f'  - {entry}')
        return 1

    print('cobertura: 100% das chaves do schema têm controle na interface')
    return 0


if __name__ == '__main__':
    sys.exit(main())
