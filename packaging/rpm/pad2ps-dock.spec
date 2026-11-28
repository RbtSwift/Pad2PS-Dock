%global uuid pad2ps-dock@rbtswift
%global debug_package %{nil}

Name:           pad2ps-dock
Version:        %{pad2ps_version}
Release:        1%{?dist}
Summary:        Pad2PS Dock for GNOME Shell (based on the Dhruva engine)
License:        GPL-3.0-or-later
URL:            https://pad2ps.com.br/dock
Source0:        %{name}-%{version}.tar.gz
BuildArch:      noarch
Requires:       gnome-shell >= 45
Requires:       glib2 >= 2.76

%description
Modular dock for GNOME Shell with floating and full-bar modes, four
applications-menu presets (Windows 7, Windows 10, Windows 11 and GNOME/iOS),
active icon theme resolution and native support for Reversal Icon Theme.

%prep
%setup -q

%build
glib-compile-schemas extension/schemas

%install
mkdir -p %{buildroot}%{_datadir}/gnome-shell/extensions/%{uuid}
cp -R extension/. %{buildroot}%{_datadir}/gnome-shell/extensions/%{uuid}/
mkdir -p %{buildroot}%{_datadir}/icons/hicolor/scalable/apps
install -m644 assets/pad2ps-dock.svg %{buildroot}%{_datadir}/icons/hicolor/scalable/apps/pad2ps-dock.svg
install -m644 assets/pad2ps-dock-symbolic.svg %{buildroot}%{_datadir}/icons/hicolor/scalable/apps/pad2ps-dock-symbolic.svg
mkdir -p %{buildroot}%{_licensedir}/%{name}
install -m644 LICENSE %{buildroot}%{_licensedir}/%{name}/LICENSE

%post
glib-compile-schemas %{_datadir}/gnome-shell/extensions/%{uuid}/schemas || :

%postun
glib-compile-schemas %{_datadir}/gnome-shell/extensions/%{uuid}/schemas || :

%files
%doc README.md
%license LICENSE
%{_datadir}/gnome-shell/extensions/%{uuid}
%{_datadir}/icons/hicolor/scalable/apps/pad2ps-dock.svg
%{_datadir}/icons/hicolor/scalable/apps/pad2ps-dock-symbolic.svg

%changelog
* Fri Nov 27 2026 Pad2PS (Ravi Rosa) <pad2ps@eusolravi.com.br> - 1.1.0-1
- Rebuilt on the complete Dhruva engine (GPL-3.0, by NarkAgni): native search
  focus, hover zoom, window previews, multi-monitor docks and fullscreen
  hiding, renamed to the Pad2PS UUID/schema.
- Pad2PS identity over the engine: official logo on the app button, right-click
  ecosystem quick menu (Controller, Launcher, Connect, Dock and GNOME settings),
  solid #16161f surface with magenta/purple accents by default.
- Applications menu styles: Windows 7 (two columns), Windows 10 (list + tiles),
  Windows 11 (pinned + recommended) and GNOME (paginated with category pills).
  "All apps" always switches inside the panel, never opens the GNOME overview.
- GPL-3.0 attribution preserved in every inherited file, with the Pad2PS
  modification notice added above the original Dhruva copyright.

* Fri Nov 27 2026 Pad2PS (Ravi Rosa) <pad2ps@eusolravi.com.br> - 1.0.3-1
- Visual rework of the dock and the four applications-menu presets, using the
  Dhruva dock as a technical reference: solid #16161f surface by default, 18px
  capsule, bare 40px icons with a magenta pill indicator, 46px full bar with a
  two-line clock and quick actions, fluid edge-pivot hover zoom, clean menus
  without resting icon boxes, thin scrollbars, focus rings and per-monitor
  fullscreen detection.

* Fri Nov 27 2026 Pad2PS (Ravi Rosa) <pad2ps@eusolravi.com.br> - 1.0.2-1
- Applications menu: explicit preset geometry clamped to the monitor (no more
  collapsed strip) and dismissal without a modal grab, so the dock/panel button
  toggles the menu closed.

* Fri Nov 27 2026 Pad2PS (Ravi Rosa) <pad2ps@eusolravi.com.br> - 1.0.1-1
- GNOME Shell 51 compatibility (St.BoxLayout orientation, PanelMenu.Button panel
  indicator, current addChrome parameters) and multi-monitor support.

* Thu Nov 27 2025 Pad2PS (Ravi Rosa) <pad2ps@eusolravi.com.br> - 1.0.0-1
- Initial release: floating and full bar modes, four menu presets, Reversal support.
