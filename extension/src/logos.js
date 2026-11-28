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


import Gtk from 'gi://Gtk';
import GLib from 'gi://GLib';


/* The new Pad2PS Dock house logo lives inside the extension folder, so both the
   preferences window and the dock always draw the identity that is installed. */
export const LOGO_FILES = ['pad2ps-dock.svg', 'pad2ps-dock.png'];

export function logoFile(path, names = LOGO_FILES) {
    for (const name of names) {
        const file = GLib.build_filenamev([path, 'icons', name]);
        if (GLib.file_test(file, GLib.FileTest.EXISTS)) return file;
    }
    return null;
}

export function buildLogoPicture(path, size) {
    const file = logoFile(path);
    if (!file) return null;

    try {
        const picture = Gtk.Picture.new_for_filename(file);
        picture.set_content_fit(Gtk.ContentFit.CONTAIN);
        picture.set_can_shrink(true);
        picture.set_halign(Gtk.Align.CENTER);
        picture.set_size_request(size, size);
        return picture;
    } catch (error) {
        console.warn(`[Pad2PS Dock] Could not load ${file}: ${error.message}`);
        const image = Gtk.Image.new_from_file(file);
        image.set_pixel_size(size);
        return image;
    }
}

export function buildLogoImage(path, size) {
    const file = logoFile(path, ['pad2ps-dock.png', 'pad2ps-dock.svg']);
    if (!file) return null;

    const image = Gtk.Image.new_from_file(file);
    image.set_pixel_size(size);
    image.set_valign(Gtk.Align.CENTER);
    return image;
}
