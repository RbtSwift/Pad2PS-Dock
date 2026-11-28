%global uuid pad2ps-dock@rbtswift
%global debug_package %{nil}

Name:           pad2ps-dock
Version:        %{pad2ps_version}
Release:        1%{?dist}
Summary:        Faithful Deepin DDE port for GNOME Shell (dock, launcher, overlays)
License:        GPL-3.0-or-later
URL:            https://pad2ps.com.br/dock
Source0:        %{name}-%{version}.tar.gz
BuildArch:      noarch
Requires:       gnome-shell >= 45
Requires:       glib2 >= 2.76

%description
Faithful port of the Deepin Desktop Environment (DDE) to GNOME Shell 45-51:
the dde-dock Fashion capsule and Efficient bar anchored to the screen edge,
multi-monitor support, the dde-launcher fullscreen and dde-launchpad compact
app menus with GMenu categories, dde-grand-search unified search, the
wide preview of dde-file-manager, the deepin-system-monitor indicator,
dde-clipboard history, dde-calendar popover and the dde-session-ui power
overlay, all with the original Deepin glass colours.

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
* Sat Nov 28 2026 Pad2PS (Ravi Rosa) <pad2ps@eusolravi.com.br> - 3.0.0-1
- Complete rebuild from the official Deepin sources: dde-dock, dde-launcher,
  dde-launchpad, deepin-system-monitor, dde-grand-search, dde-session-ui,
  dde-clipboard, dde-file-manager, dde-calendar and dde-network-core.
- Every dock is registered through addChrome and positioned explicitly on the
  monitor edge (Fashion 18px capsule with a 10px margin, Efficient 40px bar),
  recomputed on size changes and monitors-changed; one dock per monitor or the
  primary monitor only.
- Original Deepin glass palette only (rgba(240,242,245,.80) / rgba(30,32,38,.80),
  1px rgba(255,255,255,.22) border, #0081ff accent), following the system
  light/dark scheme.
- New 31-key schema, Adw.PreferencesWindow with Dock, Launcher, Appearance and
  Modules pages, and GObject-registered widgets for GNOME Shell 51.

* Sat Nov 28 2026 Pad2PS (Ravi Rosa) <pad2ps@eusolravi.com.br> - 2.0.0-1
- Complete rebuild: the inherited Dhruva JS/CSS base was dropped and the
  extension was rewritten in plain GJS after the Deepin DDE reference.
- dde-dock inspired modes: Fashion (floating rounded capsule, hover zoom,
  window indicators, pinned/running separator) and Efficient (full bar with
  workspace pill, tray, clock and show-desktop button).
- dde-launchpad/dde-launcher inspired app menu: Launchpad, Fullscreen and
  Windows 7 two-column styles, real applications.menu categories via GMenu,
  back button, keyboard navigation and automatic search focus.
- Clock reads org.gnome.desktop.interface clock-format, updating live, and the
  preferences switch writes to the same system key.
- Lifecycle hardened with a single CleanupBag; schema reduced from 177 to 21
  keys, each typed in one place.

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
