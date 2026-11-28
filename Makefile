UUID := pad2ps-dock@rbtswift
VERSION := $(shell jq -r '."version-name"' extension/metadata.json)

.PHONY: all build install uninstall pack packages check clean

all: build

build:
	glib-compile-schemas extension/schemas
	gnome-extensions pack extension \
		--schema=schemas/org.gnome.shell.extensions.pad2ps-dock.gschema.xml \
		--extra-source=src --extra-source=assets --extra-source=prefs.css \
		--out-dir=dist --force
	mv dist/$(UUID).shell-extension.zip dist/pad2ps-dock-$(VERSION).zip

install:
	bash scripts/install-local.sh

uninstall:
	bash scripts/uninstall-local.sh

packages:
	bash scripts/build-packages.sh

check:
	glib-compile-schemas --strict --dry-run extension/schemas
	python3 scripts/check-prefs-coverage.py

clean:
	rm -rf dist build extension/schemas/gschemas.compiled
