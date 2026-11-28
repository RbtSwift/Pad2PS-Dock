UUID := pad2ps-dock@rbtswift
VERSION := $(shell jq -r '."version-name"' extension/metadata.json)

.PHONY: all build resources install uninstall pack packages check clean

all: build

build: resources
	glib-compile-schemas extension/schemas
	gnome-extensions pack extension \
		--schema=schemas/org.gnome.shell.extensions.pad2ps-dock.gschema.xml \
		--extra-source=src --extra-source=ui --extra-source=data --extra-source=assets \
		--out-dir=dist --force
	mv dist/$(UUID).shell-extension.zip dist/pad2ps-dock-$(VERSION).zip

resources:
	glib-compile-resources --sourcedir=extension/data \
		--target=extension/data/resources.gresource \
		extension/data/resources.gresource.xml

install:
	bash scripts/install-local.sh

uninstall:
	bash scripts/uninstall-local.sh

packages:
	bash scripts/build-packages.sh

check:
	glib-compile-schemas --strict --dry-run extension/schemas
	python3 scripts/check-extension.py

clean:
	rm -rf dist build extension/schemas/gschemas.compiled \
		extension/data/resources.gresource
