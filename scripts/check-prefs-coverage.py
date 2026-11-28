#!/usr/bin/env python3
"""Confere a saúde do schema do Pad2PS Dock.

1. toda chave do .gschema.xml é lida em `src/core/settings.js`;
2. toda chave é exposta na janela de preferências;
3. nenhum `get_/set_` usa um tipo diferente do declarado (o bug clássico do
   relógio de 24h, que era booleano e foi lido como string).
"""

import pathlib
import re
import sys
import xml.etree.ElementTree as ET

ROOT = pathlib.Path(__file__).resolve().parent.parent
SCHEMA = ROOT / "extension/schemas/org.gnome.shell.extensions.pad2ps-dock.gschema.xml"
SETTINGS = ROOT / "extension/src/core/settings.js"
PREFS_FILES = [ROOT / "extension/prefs.js", *sorted((ROOT / "extension/src/prefs").glob("*.js"))]

# Chaves de outros schemas (org.gnome.desktop.interface), lidas por settings.js.
EXTERNAL_KEYS = {"clock-format"}

# Chaves internas: usadas pelo código, mas sem controle nas preferências.
INTERNAL_KEYS = {"settings-version"}

TYPE_BY_GETTER = {
    "get_string": "s",
    "set_string": "s",
    "get_boolean": "b",
    "set_boolean": "b",
    "get_int": "i",
    "set_int": "i",
    "get_double": "d",
    "set_double": "d",
    "get_strv": "as",
    "set_strv": "as",
}


def main() -> int:
    tree = ET.parse(SCHEMA)
    declared = {}
    for key in tree.getroot().iter("key"):
        declared[key.get("name")] = key.get("type")

    settings_src = SETTINGS.read_text(encoding="utf-8")
    prefs_src = "\n".join(path.read_text(encoding="utf-8") for path in PREFS_FILES)

    problems = []

    for name, gtype in declared.items():
        if f"'{name}'" not in settings_src:
            problems.append(f"settings.js não lê a chave '{name}'")
        if name not in INTERNAL_KEYS and f"'{name}'" not in prefs_src:
            problems.append(f"preferências não expõem a chave '{name}'")

    accessors = re.findall(
        r"\.(get_|set_)(string|boolean|int|double|strv)\(\s*'([^']+)'",
        settings_src + prefs_src,
    )
    for _, kind, name in accessors:
        getter = f"get_{kind}"
        expected = TYPE_BY_GETTER.get(getter)
        if name in EXTERNAL_KEYS:
            continue
        if name not in declared:
            problems.append(f"chave '{name}' usada no código mas ausente do schema")
        elif expected and declared[name] != expected:
            problems.append(
                f"chave '{name}' é '{declared[name]}' no schema mas é acessada como '{expected}'"
            )

    used = {name for _, _, name in accessors}
    for name in declared:
        if name not in used:
            problems.append(f"chave '{name}' declarada mas nunca acessada")

    if problems:
        print("Falhas encontradas:")
        for problem in problems:
            print(f"  - {problem}")
        return 1

    print(f"Schema saudável: {len(declared)} chaves, tipos conferidos e cobertura de preferências de 100%.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
