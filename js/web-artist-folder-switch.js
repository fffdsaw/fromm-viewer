/* The settings switches and sliders are the liquid-glass library's Switch and RangeSlider (WebGL,
 * vendor/liquid-glass-webgl). The page's own input or button keeps the behaviour; these faces draw
 * the glass. Without WebGL2 (or with glass off) the plain CSS look stays. */
import { mountGlassSwitch, mountGlassRange } from '../vendor/liquid-glass-webgl/controls.js?v=webgl-20261211';

function color(context, token, fallback, styles) {
    context.clearRect(0, 0, 1, 1);
    context.fillStyle = fallback;
    context.fillStyle = styles.getPropertyValue(token).trim() || fallback;
    context.fillRect(0, 0, 1, 1);
    return Array.from(context.getImageData(0, 0, 1, 1).data.slice(0, 3));
}
/** `fromm.webglGlass.v1` = 'off': no WebGL faces, the plain CSS switches and ranges stay. */
const webglOff = () => { if (typeof IntersectionObserver !== 'function') return true; try { return localStorage.getItem('fromm.webglGlass.v1') === 'off'; } catch { return false; } };
const hex = rgb => '#' + rgb.map(v => v.toString(16).padStart(2, '0')).join('');
const swatch = () => { const c = document.createElement('canvas'); c.width = c.height = 1; return c.getContext('2d', { willReadFrequently: true }); };
/** The colour the glass refracts where nothing is drawn beneath it: the first painted background up the tree. */
function surfaceOf(element, context) {
    for (let el = element; el; el = el.parentElement) {
        const bg = getComputedStyle(el).backgroundColor;
        if (bg && !/rgba\(.*,\s*0\)$|transparent/.test(bg)) {
            context.clearRect(0, 0, 1, 1); context.fillStyle = bg; context.fillRect(0, 0, 1, 1);
            const d = context.getImageData(0, 0, 1, 1).data;
            if (d[3] > 200) return hex([d[0], d[1], d[2]]);
        }
    }
    return '#ffffff';
}

export function mountLiquidGlassSwitch(button, { input, onToggle, effectsEnabled = () => true, canRender = () => true } = {}) {
    const canvas = button.querySelector('canvas');
    const colorContext = swatch();
    const transparency = matchMedia('(prefers-reduced-transparency: reduce)'), contrast = matchMedia('(forced-colors: active)');
    const available = () => effectsEnabled() && !transparency.matches && !contrast.matches;
    let target = Boolean(input ? input.checked : button.getAttribute('aria-checked') === 'true');
    let colors = { track: '#c6c5c9', accent: '#3291FF' };
    let face = null, failed = false, rail = 0;

    // Read where the button sits now: its tokens come from the dialog it is placed in.
    function readColors() {
        if (!colorContext) return;
        const styles = getComputedStyle(button);
        colors = {
            track: `rgb(${color(colorContext, '--fromm-switch-track-off', '#c6c5c9', styles).join(',')})`,
            accent: `rgb(${color(colorContext, '--fromm-switch-track-on', '#3291FF', styles).join(',')})`,
        };
        canvas?.style.setProperty('--glass-surface', surfaceOf(button.parentElement, colorContext));
    }

    function refreshTheme() {
        readColors();
        resize();
        face?.invalidate();
    }

    function release() {
        face?.dispose();
        face = null;
        if (canvas) delete canvas.glassFace;
        delete button.dataset.glassReady;
    }

    function resize() {
        if (!canvas || failed || webglOff()) return;
        const rect = canRender() && available() ? button.getBoundingClientRect() : null;
        if (!rect?.width || !rect.height) return release();
        const width = parseFloat(getComputedStyle(button).getPropertyValue('--settings-switch-rail')) || 40;
        if (face && width === rail) return;
        release();
        rail = width;
        readColors();
        const mounted = face = mountGlassSwitch(canvas, { checked: target, trackWidth: width, colors: () => colors });
        canvas.glassFace = mounted; // read by the browser tests
        mounted.ready.then(() => { if (face === mounted) button.dataset.glassReady = ''; }, () => { failed = true; release(); });
    }

    function setChecked(checked, { animate = true } = {}) {
        target = Boolean(checked);
        if (!input) button.setAttribute('aria-checked', String(target));
        face?.setChecked(target, { animate });
    }

    const activate = () => onToggle?.(!target);
    const down = event => { if (event.button === 0) face?.press(true); };
    const up = () => face?.press(false);
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
    if (!input) button.addEventListener('click', activate);
    button.addEventListener('pointerdown', down);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    transparency.addEventListener('change', refreshTheme); contrast.addEventListener('change', refreshTheme);
    window.addEventListener('resize', resize);
    refreshTheme();
    observer?.observe(button);

    return {
        setChecked,
        refreshTheme,
        /** The glass face, for tests: { settled, state }. */
        get glass() { return face; },
        destroy() {
            release();
            observer?.disconnect();
            button.removeEventListener('click', activate);
            button.removeEventListener('pointerdown', down);
            window.removeEventListener('pointerup', up);
            window.removeEventListener('pointercancel', up);
            transparency.removeEventListener('change', refreshTheme); contrast.removeEventListener('change', refreshTheme);
            window.removeEventListener('resize', resize);
        },
    };
}

export function mountLiquidGlassRange(input) {
    const range = input.parentElement;
    const canvas = range.querySelector('canvas');
    const colorContext = swatch();
    if (!canvas || !colorContext || typeof ResizeObserver !== 'function') return null;
    const fractionOf = () => { const min = Number(input.min || 0), max = Number(input.max || 100); return max > min ? (Number(input.value) - min) / (max - min) : 0; };
    let colors = { track: '#c6c5c9', accent: '#3291FF' };
    let face = null, failed = false, pressed = null, pulse = 0, width = 0;

    function readColors() {
        const styles = getComputedStyle(range);
        colors = {
            track: `rgb(${color(colorContext, '--theme-selected', '#c9e9da', styles).join(',')})`,
            accent: `rgb(${color(colorContext, '--theme-accent', '#167b65', styles).join(',')})`,
        };
        canvas.style.setProperty('--glass-surface', surfaceOf(range.parentElement, colorContext));
    }

    function refreshTheme() {
        readColors();
        face?.invalidate();
    }

    function release() {
        face?.dispose();
        face = null;
        delete canvas.glassFace;
        width = 0;
        delete range.dataset.glassReady;
    }

    function resize() {
        if (failed || webglOff()) return;
        const visible = getComputedStyle(canvas).display !== 'none' && range.offsetWidth > 0;
        if (!visible) return release();
        if (face && range.offsetWidth === width) return;
        if (face) { width = range.offsetWidth; face.resize(); return; }
        width = range.offsetWidth;
        readColors();
        const mounted = face = mountGlassRange(canvas, range, { fraction: fractionOf(), colors: () => colors });
        canvas.glassFace = mounted; // read by the browser tests
        mounted.ready.then(() => { if (face === mounted) range.dataset.glassReady = ''; }, () => { failed = true; release(); });
    }

    function stop() {
        pressed = null;
        clearTimeout(pulse);
        pulse = 0;
        face?.press(false);
    }
    input.addEventListener('pointerdown', event => {
        if (event.button !== 0) return;
        pressed = event.pointerId;
        face?.press(true);
    });
    const releasePointer = event => { if (event.pointerId === pressed) stop(); };
    window.addEventListener('pointerup', releasePointer);
    window.addEventListener('pointercancel', releasePointer);
    window.addEventListener('blur', stop);
    input.addEventListener('blur', stop);
    refreshTheme();
    new ResizeObserver(resize).observe(range);
    new ResizeObserver(resize).observe(canvas);
    resize();

    return {
        update(value) { face?.setFraction(value); },
        pulse() {
            if (pressed !== null || !face) return;
            clearTimeout(pulse);
            face.press(true);
            pulse = setTimeout(stop, 160);
        },
        refreshTheme,
        stop,
        /** The glass face, for tests: { settled, state }. */
        get glass() { return face; },
    };
}
