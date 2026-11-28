/*
* Pad2PS Dock — modification by the Pad2PS team (RbtSwift), 2026.
* Based on the Dhruva engine <https://github.com/NarkAgni/dhruva>.
*
* Dhruva GNOME Extension
* Copyright (C) 2026 NarkAgni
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


import St from 'gi://St';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Clutter from 'gi://Clutter';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import { _ } from '../../i18n.js';

import { applyIconFilter } from '../DragDrop.js';
import { showPad2PSQuickMenu } from '../pad2ps/QuickMenu.js';
import { Settings } from '../../core/SettingsManager.js';
import { isStartMenuEnabled } from '../../core/LayoutMode.js';
import { getOverviewStateAdjustment, resetOverviewSearch } from '../../core/Compat.js';
import { animateIconClick } from '../effects/IconClickEffect.js';
import { getHoverBgRadius, hoverBgStyle, setHoverBgLength, scaleHoverBg, getPreviewBoxOpacity, previewBoxColor, attachCrispIcon } from '../dock/DockButtonBase.js';


const OVERVIEW_APPS_EASE_DURATION_MS = 250;

export function buildAppGridModule(dockUI, iconSize, actualMaxZoom) {
    const hoverZoom = Settings.hoverZoom;

    const customIconPath = Settings.customGridIcon;
    const hasCustomIcon = customIconPath && GLib.file_test(customIconPath, GLib.FileTest.EXISTS);
    const useOldIcon = Settings.useOldGridIcon;

    const moduleFile = Gio.File.new_for_uri(import.meta.url);
    const rootDir = moduleFile.get_parent().get_parent().get_parent().get_parent();
    const iconsDir = rootDir.get_child('icons');
    /* The new Pad2PS Dock house logo, resolved to an absolute path inside the
       installed extension so the dock button never falls back to a stale copy. */
    const logoPath = ['pad2ps-dock.svg', 'logo.svg']
        .map(name => iconsDir.get_child(name).get_path())
        .find(candidate => GLib.file_test(candidate, GLib.FileTest.EXISTS)) ??
        iconsDir.get_child('pad2ps-dock.svg').get_path();
    const hasLogo = GLib.file_test(logoPath, GLib.FileTest.EXISTS);

    /* The size slider applies to every variant: the Pad2PS logo, a custom icon
       and the classic symbolic grid. */
    const scaleMultiplier = () => {
        const userScale = Math.max(0.2, (Settings.customGridIconScale || 100) / 100.0);
        const base = hasCustomIcon ? 1.0 : (useOldIcon || !hasLogo ? 1.25 : 0.90);
        return base * userScale;
    };

    const gridIconSize = Math.max(8, Math.floor(iconSize * scaleMultiplier()));
    const gridRenderSize = Math.ceil(gridIconSize * actualMaxZoom);
    const gridColor = Settings.gridIconColor || '#ffffff';

    let gridIcon;
    if (hasCustomIcon) {
        const gfile = Gio.File.new_for_path(customIconPath);
        gridIcon = new St.Icon({
            gicon: new Gio.FileIcon({ file: gfile }),
            icon_size: gridIconSize,
            style_class: 'dock-grid-icon'
        });
    } else if (useOldIcon || !hasLogo) {
        gridIcon = new St.Icon({
            icon_name: 'view-app-grid-symbolic',
            icon_size: gridIconSize,
            style_class: 'dock-grid-icon'
        });
    } else {
        const gfile = Gio.File.new_for_path(logoPath);
        gridIcon = new St.Icon({
            gicon: new Gio.FileIcon({ file: gfile }),
            icon_size: gridIconSize,
            style_class: 'dock-grid-icon'
        });
    }

    if (useOldIcon || (!hasCustomIcon && !hasLogo)) {
        gridIcon.set_style('color: ' + gridColor + ';');
    }

    gridIcon.set_pivot_point(0.5, 0.5);
    gridIcon.set_size(gridIconSize, gridIconSize);

    const isLogoActive = !hasCustomIcon && !useOldIcon && hasLogo;
    const gridPos = Settings.gridButtonPosition || 'END';
    const isStartPos = gridPos === 'START';
    const shouldFlip = isLogoActive && isStartPos;

    gridIcon._baseScaleX = shouldFlip ? -1.0 : 1.0;
    gridIcon.scale_x = shouldFlip ? -1.0 : 1.0;

    const gridIconBin = new St.Bin({
        child: gridIcon,
        width: iconSize,
        height: iconSize,
        x_align: Clutter.ActorAlign.CENTER,
        y_align: Clutter.ActorAlign.CENTER
    });
    gridIconBin.set_pivot_point(0.5, 0.5);
    gridIconBin._baseScaleX = shouldFlip ? -1.0 : 1.0;

    const gridIndProps = dockUI.getIndicatorProps();
    gridIconBin.translation_x = gridIndProps.iconTx;
    gridIconBin.translation_y = gridIndProps.iconTy;
    gridIconBin._baseTx = gridIndProps.iconTx;
    gridIconBin._baseTy = gridIndProps.iconTy;

    const appBox = new St.Widget({
        layout_manager: new Clutter.BinLayout(),
        clip_to_allocation: false,
        x_expand: true,
        y_expand: true
    });
    appBox.set_pivot_point(0.5, 0.5);

    const isVerticalDock = dockUI.dockPosition === 'LEFT' || dockUI.dockPosition === 'RIGHT';
    const compactExpanded = iconSize + 4;
    const compactCollapsed = iconSize;
    const tightCross = iconSize + 4;
    const radius = getHoverBgRadius(iconSize);

    const targetW = isVerticalDock ? tightCross : compactCollapsed;
    const targetH = isVerticalDock ? compactCollapsed : tightCross;

    const hoverBg = new St.Widget({
        style_class: 'dock-hover-bg',
        reactive: false,
        clip_to_allocation: false
    });

    hoverBg._isHoverBg = true;
    hoverBg.set_pivot_point(0.5, 0.5);
    scaleHoverBg(hoverBg);
    hoverBg.set_size(targetW, targetH);
    hoverBg.set_x_align(Clutter.ActorAlign.CENTER);
    hoverBg.set_y_align(Clutter.ActorAlign.CENTER);
    hoverBg.set_style(hoverBgStyle('transparent', radius));

    appBox.insert_child_at_index(hoverBg, 0);
    appBox.add_child(gridIconBin);

    const gridModule = new St.Bin({
        child: appBox,
        style_class: 'dock-app-button',
        reactive: true,
        track_hover: true,
        can_focus: false,
        x_align: Clutter.ActorAlign.FILL,
        y_align: Clutter.ActorAlign.FILL
    });

    gridModule.set_pivot_point(0.5, 0.5);
    gridModule._hasRunningIndicator = false;
    gridModule._isGridBtn = true;
    attachCrispIcon(gridModule, gridIcon, gridIconSize, gridRenderSize);
    gridModule.set_style('background-color: transparent;');

    /* Resize in place: the preferences slider writes the setting and the dock
       button follows immediately, without waiting for a full dock rebuild. */
    gridIcon._p2psIconSize = gridIconSize;
    const resizeGridIcon = () => {
        const next = Math.max(8, Math.floor(iconSize * scaleMultiplier()));
        if (next === gridIcon._p2psIconSize) return;
        gridIcon._p2psIconSize = next;
        const nextRender = Math.ceil(next * actualMaxZoom);
        gridIcon.set_icon_size(next);
        gridIcon.set_size(next, next);
        gridModule._crispIcon = gridIcon;
        gridModule._crispRestSize = next;
        gridModule._crispZoomSize = nextRender;
        if (gridModule._crispHiRes) gridIcon.set_icon_size(nextRender);
        if (dockUI.updateLayout) dockUI.updateLayout();
    };
    dockUI.settings.connectObject('changed::custom-grid-icon-scale', resizeGridIcon, gridModule);

    gridModule.connectObject('notify::hover', () => {
        if (Settings.hoverZoom) return;

        if (Settings.hoverAnimation) {
            setHoverBgLength(hoverBg, isVerticalDock, gridModule.hover ? compactExpanded : compactCollapsed);
        }

        const curRadius = getHoverBgRadius(iconSize);
        if (gridModule.hover) {
            hoverBg.set_style(hoverBgStyle(previewBoxColor('#ffffff', getPreviewBoxOpacity() * 0.75), curRadius));
        } else {
            hoverBg.set_style(hoverBgStyle('transparent', curRadius));
        }
    }, gridModule);

    if (hoverZoom) applyIconFilter(gridModule);

    const resetGridHoverBg = () => {
        const curRadius = getHoverBgRadius(iconSize);
        hoverBg.remove_all_transitions();
        if (isVerticalDock) {
            hoverBg.set_height(compactCollapsed);
        } else {
            hoverBg.set_width(compactCollapsed);
        }
        hoverBg.set_style(
            'background-color: transparent; ' +
            'border-radius: ' + curRadius + 'px; ' +
            'transition-duration: 0ms;'
        );
    };

    gridModule._activateCallback = (buttonNum, state = 0) => {
        resetGridHoverBg();

        if (buttonNum === 1) {
            animateIconClick(gridIconBin, Settings.clickEffect);

            if (isStartMenuEnabled()) {
                dockUI.toggleStartMenu();
                if (dockUI.actor) dockUI.actor._suppressZoom = true;
                return;
            }

            const stateAdjustment = getOverviewStateAdjustment();

            if (!Main.overview.visible) {
                Main.overview.showApps();
            } else if (stateAdjustment) {
                const currentState = Math.round(stateAdjustment.value);
                if (currentState !== 2) {
                    resetOverviewSearch();
                    stateAdjustment.ease(2, {
                        duration: OVERVIEW_APPS_EASE_DURATION_MS,
                        mode: Clutter.AnimationMode.EASE_OUT_QUAD,
                    });
                } else {
                    Main.overview.hide();
                }
            } else {
                Main.overview.hide();
            }

            if (dockUI.actor) dockUI.actor._suppressZoom = true;
        } else if (buttonNum === 3) {
            if (dockUI.activeContextMenu) dockUI.activeContextMenu.hide();
            if (Date.now() - (dockUI._pad2psQuickClosedAt || 0) < 250) return;
            showPad2PSQuickMenu(dockUI, gridModule);
        }
    };

    gridModule.connectObject('button-press-event', () => {
        resetGridHoverBg();
        if (dockUI.activeContextMenu) return Clutter.EVENT_STOP;
        return Clutter.EVENT_PROPAGATE;
    }, gridModule);

    gridModule.connectObject('button-release-event', (_actor, event) => {
        resetGridHoverBg();
        if (dockUI.activeContextMenu) {
            dockUI.activeContextMenu.hide();
            return Clutter.EVENT_STOP;
        }

        const button = event.get_button();
        const state = event.get_state();

        if (button === 1) {
            if (dockUI.actor && dockUI.actor._lastIconClickTime !== undefined) {
                dockUI.actor._lastIconClickTime = Date.now();
            }
            gridModule._activateCallback(1, state);
            return Clutter.EVENT_STOP;
        } else if (button === 3) {
            gridModule._activateCallback(3, state);
            return Clutter.EVENT_STOP;
        }
        return Clutter.EVENT_PROPAGATE;
    }, gridModule);

    gridModule._delegate = {
        app: {
            is_module: true,
            get_id: () => 'pad2ps-grid-button',
            get_name: () => Settings.showAppGridLabel ? _('Aplicativos') : '',
            get_state: () => 0,
            get_windows: () => []
        }
    };

    return gridModule;
}