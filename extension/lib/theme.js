export function normalizeHex(value, fallback) {
    const match = /^#?([0-9a-f]{6})$/i.exec(String(value ?? '').trim());
    return match ? `#${match[1].toLowerCase()}` : fallback;
}

export function hexToRgb(hex, fallback = [18, 18, 24]) {
    const normalized = normalizeHex(hex, null);
    if (!normalized)
        return fallback;
    return [
        parseInt(normalized.slice(1, 3), 16),
        parseInt(normalized.slice(3, 5), 16),
        parseInt(normalized.slice(5, 7), 16),
    ];
}

export function rgba(hex, alpha) {
    const [r, g, b] = hexToRgb(hex);
    const clamped = Math.min(1, Math.max(0, Number(alpha)));
    return `rgba(${r}, ${g}, ${b}, ${clamped.toFixed(2)})`;
}

export function mixHex(hex, targetHex, amount) {
    const [r1, g1, b1] = hexToRgb(hex);
    const [r2, g2, b2] = hexToRgb(targetHex);
    const ratio = Math.min(1, Math.max(0, amount));
    const channel = (a, b) => Math.round(a + (b - a) * ratio);
    return `#${[channel(r1, r2), channel(g1, g2), channel(b1, b2)]
        .map((value) => value.toString(16).padStart(2, '0'))
        .join('')}`;
}

/**
 * Builds the background declaration for the dock from user settings.
 * The official Pad2PS preset layers the magenta accent over the dark plate,
 * matching the portal palette without depending on a blur effect.
 */
export function backgroundCss(settings) {
    const style = settings.get_string('background-style');
    const base = normalizeHex(settings.get_string('background-color'), '#121218');
    const accent = normalizeHex(settings.get_string('accent-color'), '#ec4899');
    const opacity = settings.get_double('opacity');

    if (style === 'solid')
        return rgba(base, opacity);

    if (style === 'gradient') {
        const top = mixHex(base, accent, 0.18);
        return `linear-gradient(135deg, ${rgba(top, opacity)}, ${rgba(base, Math.min(1, opacity + 0.04))})`;
    }

    const top = mixHex(accent, '#121218', 0.42);
    return `linear-gradient(140deg, ${rgba(top, Math.min(1, opacity + 0.05))} 0%, ${rgba(base, opacity)} 38%, ${rgba('#0b0b10', Math.min(1, opacity + 0.06))} 100%)`;
}

export function accentColor(settings) {
    return normalizeHex(settings.get_string('accent-color'), '#ec4899');
}
